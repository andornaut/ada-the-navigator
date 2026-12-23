import {
  BEDS,
  type BedScore,
  DECAY_FLOOR,
  DROP_CHANCE,
  ECHO,
  LAYER,
  LAYER_PARTS,
  type MelodyNote,
  type MusicPlace,
  PAD,
  pitch,
  SWITCHING,
} from "./musicScores.ts";

/** What the scene shows, as far as Music hears it. */
export interface MusicView {
  /** The galaxy boss while it lives: fighting Ada, or out of the fight. */
  readonly boss: "alive" | "engaged" | null;
  /** A card, dialogue or map covers flight. */
  readonly covered: boolean;
  readonly danger: boolean;
  /** The flight itself, so a restarted or loaded flight begins a new fight. */
  readonly flight: object | null;
  readonly hidden: boolean;
  readonly place: MusicPlace;
}

/** Notes start at most this far ahead of the audio clock. */
export const LOOKAHEAD = 1;
// The game loop sleeps on idle screens such as Start, so sounding music keeps its own timer.
const PUMP_MS = 250;
/** A chord joined after its start reaches its level over this time, without a click. */
const JOIN = 0.05;
const PAD_RAMPS = 12;
// A biquad low-pass takes its Q in decibels: 0.707 is Butterworth.
export const LOWPASS_Q = 20 * Math.log10(0.707);

/** A gain with linear fades whose level is known at any time. */
class Fader {
  readonly node: GainNode;
  private points: (readonly [at: number, level: number])[];

  constructor(context: AudioContext, output: AudioNode, level: number) {
    this.node = context.createGain();
    this.node.gain.value = level;
    this.node.connect(output);
    this.points = [[0, level]];
  }

  levelAt(at: number): number {
    const next = this.points.findIndex(([time]) => time > at);
    if (next === -1) {
      return this.points.at(-1)![1];
    }
    const [end, target] = this.points[next]!;
    const [start, level] = this.points[next - 1] ?? [end, target];
    return end === start ? target : level + ((target - level) * (at - start)) / (end - start);
  }

  /** Fades from the current level through each [seconds, level] in turn. */
  fade(now: number, ...legs: readonly (readonly [number, number])[]): void {
    const { gain } = this.node;
    const level = this.levelAt(now);
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(level, now);
    this.points = [[now, level]];
    let at = now;
    for (const [seconds, target] of legs) {
      at += seconds;
      gain.linearRampToValueAtTime(target, at);
      this.points.push([at, target]);
    }
  }
}

/** Sounding notes and the shared nodes they play through, all released once closed and silent. */
class Voices {
  private readonly live = new Map<AudioScheduledSourceNode, number>();
  private closed = false;
  private readonly shared: readonly AudioNode[];

  constructor(shared: readonly AudioNode[]) {
    this.shared = shared;
  }

  /** Plays the sources together and releases them, with their nodes, as they end. */
  play(
    sources: readonly AudioScheduledSourceNode[],
    nodes: readonly AudioNode[],
    at: number,
    end: number,
  ): void {
    let sounding = sources.length;
    for (const source of sources) {
      this.live.set(source, end);
      source.onended = () => {
        source.disconnect();
        this.live.delete(source);
        if (--sounding === 0) {
          nodes.forEach((node) => node.disconnect());
        }
        this.release();
      };
      source.start(at);
      source.stop(end);
    }
  }

  close(at: number): void {
    this.closed = true;
    this.live.forEach((end, source) => source.stop(Math.min(end, at)));
    this.release();
  }

  private release(): void {
    if (this.closed && this.live.size === 0) {
      this.shared.forEach((node) => node.disconnect());
    }
  }
}

function filter(
  context: AudioContext,
  output: AudioNode,
  type: "bandpass" | "lowpass",
  frequency: number,
): BiquadFilterNode {
  const node = context.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  if (type === "lowpass") {
    node.Q.value = LOWPASS_Q;
  }
  node.connect(output);
  return node;
}

function oscillator(
  context: AudioContext,
  output: AudioNode,
  wave: OscillatorType,
  frequency: number,
  detune = 0,
): OscillatorNode {
  const node = context.createOscillator();
  node.type = wave;
  node.frequency.value = frequency;
  node.detune.value = detune;
  node.connect(output);
  return node;
}

interface Envelope {
  readonly attack: number;
  readonly decay: number;
  readonly gain: number;
}

/** A gain that rises to its peak and decays from it; returns the gain and its end. */
function envelope(
  context: AudioContext,
  output: AudioNode,
  { attack, decay, gain }: Envelope,
  at: number,
): readonly [GainNode, number] {
  const node = context.createGain();
  const end = at + attack + decay;
  node.gain.setValueAtTime(0, at);
  node.gain.linearRampToValueAtTime(gain, at + attack);
  node.gain.exponentialRampToValueAtTime(gain * DECAY_FLOOR, end);
  node.connect(output);
  return [node, end];
}

/** One place's bed, looping from `origin` on the audio clock. */
class Bed {
  /** The encounter eases the bed below its own fade. */
  readonly ease: Fader;
  readonly fader: Fader;
  private readonly melody: AudioNode;
  private readonly pad: AudioNode;
  private readonly score: BedScore;
  private readonly voices: Voices;
  private nextChord = 0;
  private nextNote = 0;
  private dropped: ReadonlySet<MelodyNote | string> = new Set();
  readonly context: AudioContext;
  private readonly random: () => number;
  readonly place: MusicPlace;
  /** The audio time the first loop starts. */
  readonly origin: number;

  constructor(
    context: AudioContext,
    random: () => number,
    output: AudioNode,
    place: MusicPlace,
    origin: number,
  ) {
    this.context = context;
    this.random = random;
    this.place = place;
    this.origin = origin;
    this.score = BEDS[place];
    this.fader = new Fader(context, output, 0);
    this.ease = new Fader(context, this.fader.node, 1);
    this.pad = filter(context, this.ease.node, "lowpass", this.score.padLowpass);
    this.melody = context.createGain();
    this.melody.connect(this.ease.node);
    const shared = [this.fader.node, this.ease.node, this.pad, this.melody];
    let tap = this.melody;
    for (const level of ECHO.repeats) {
      const delay = context.createDelay(ECHO.delay);
      delay.delayTime.value = ECHO.delay;
      const gain = context.createGain();
      gain.gain.value = level;
      tap.connect(delay).connect(gain).connect(this.ease.node);
      shared.push(delay, gain);
      tap = delay;
    }
    this.voices = new Voices(shared);
  }

  /** Schedules what starts before `until`. Passed notes stay silent; a passed chord joins late. */
  schedule(now: number, until: number): void {
    const { chordLength, chords, melody } = this.score;
    for (;;) {
      const at = this.origin + this.nextChord * chordLength;
      if (at >= until) {
        break;
      }
      if (at + chordLength > now) {
        this.playChord(chords[this.nextChord % chords.length]!, at, now);
      }
      this.nextChord++;
    }
    const loopLength = chordLength * chords.length;
    for (;;) {
      const index = this.nextNote % melody.length;
      const loop = Math.floor(this.nextNote / melody.length);
      const note = melody[index]!;
      const at = this.origin + loop * loopLength + note.at;
      if (at >= until) {
        break;
      }
      if (index === 0 && loop > 0) {
        const phrases = new Set(melody.map((entry) => entry.phrase ?? entry));
        this.dropped = new Set([...phrases].filter(() => this.random() < DROP_CHANCE));
      }
      if (at >= now && !this.dropped.has(note.phrase ?? note)) {
        this.playNote(note.note, at);
      }
      this.nextNote++;
    }
  }

  close(at: number): void {
    this.voices.close(at);
  }

  private playNote(note: string, at: number): void {
    const { melodyAttack: attack, melodyGain: gain, melodyRelease: decay } = this.score;
    const [level, end] = envelope(this.context, this.melody, { attack, decay, gain }, at);
    const source = oscillator(this.context, level, "sine", pitch(note));
    this.voices.play([source], [level], at, end);
  }

  private playChord(notes: readonly string[], at: number, now: number): void {
    const { chordLength, padGain } = this.score;
    const node = this.context.createGain();
    node.connect(this.pad);
    const { gain } = node;
    // Equal power: a chord's sine rise meets the last chord's cosine fall.
    const rise = (part: number) => padGain * Math.sin((part * Math.PI) / 2);
    const start = Math.max(at, now);
    gain.setValueAtTime(0, start);
    if (start > at) {
      gain.linearRampToValueAtTime(rise(Math.min(1, (start + JOIN - at) / PAD.fade)), start + JOIN);
    }
    for (let index = 1; index <= PAD_RAMPS; index++) {
      const part = index / PAD_RAMPS;
      if (at + part * PAD.fade > start + JOIN) {
        gain.linearRampToValueAtTime(rise(part), at + part * PAD.fade);
      }
    }
    const falls = Math.max(at + chordLength, start + JOIN);
    gain.setValueAtTime(padGain, falls);
    for (let index = 1; index <= PAD_RAMPS; index++) {
      const part = index / PAD_RAMPS;
      gain.linearRampToValueAtTime(rise(1 - part), falls + part * PAD.fade);
    }
    const sources = notes.flatMap((note) =>
      [-PAD.detune, PAD.detune].map((cents) =>
        oscillator(this.context, node, "triangle", pitch(note), cents),
      ),
    );
    this.voices.play(sources, [node], start, falls + PAD.fade);
  }
}

/** The encounter layer, stepping from `origin` on the audio clock. */
class Layer {
  readonly fader: Fader;
  /** The fade-out's end once danger has ended. */
  endsAt: number | undefined;
  private readonly click: AudioNode;
  private readonly ostinato: AudioNode;
  private readonly shaker: AudioNode;
  private readonly stab: AudioNode;
  private readonly voices: Voices;
  private parts: (typeof LAYER_PARTS)[keyof typeof LAYER_PARTS] = LAYER_PARTS.encounter;
  private next = 0;
  private readonly context: AudioContext;
  private readonly noise: AudioBuffer;
  private readonly origin: number;
  /** What the bed's semitones multiply each note's frequency by. */
  private readonly shift: number;

  constructor(
    context: AudioContext,
    noise: AudioBuffer,
    output: AudioNode,
    origin: number,
    semitones: number,
  ) {
    this.context = context;
    this.noise = noise;
    this.origin = origin;
    this.shift = 2 ** (semitones / 12);
    this.fader = new Fader(context, output, 0);
    const { node } = this.fader;
    this.click = filter(context, node, "bandpass", LAYER.click.bandpass);
    this.ostinato = filter(context, node, "lowpass", LAYER.ostinato.lowpass);
    this.shaker = filter(context, node, "bandpass", LAYER.shaker.bandpass);
    this.stab = filter(context, node, "lowpass", LAYER.stab.lowpass);
    this.voices = new Voices([node, this.click, this.ostinato, this.shaker, this.stab]);
  }

  /** Schedules the steps before `until`; passed steps stay silent and the parts change at step 1. */
  schedule(now: number, until: number, boss: boolean): void {
    for (;;) {
      const at = this.origin + this.next * LAYER.step;
      if (at >= until) {
        return;
      }
      const step = (this.next % LAYER.steps) + 1;
      if (step === 1) {
        this.parts = LAYER_PARTS[boss ? "boss" : "encounter"];
      }
      if (at >= now) {
        this.playStep(step, at);
      }
      this.next++;
    }
  }

  close(at: number): void {
    this.voices.close(at);
  }

  private playStep(step: number, at: number): void {
    const { drum, ostinato, stab } = LAYER;
    const parts: Record<keyof typeof this.parts, readonly number[]> = this.parts;
    const accent = ostinato.accents.includes(step) ? 1 : ostinato.unaccented;
    const frequency = this.shift * pitch(ostinato.notes[(step - 1) % ostinato.notes.length]!);
    this.tone(this.ostinato, "triangle", [frequency], at, {
      ...ostinato,
      gain: ostinato.gain * accent,
    });
    this.tone(this.ostinato, "triangle", [frequency * 2], at, {
      ...ostinato,
      gain: ostinato.octaveGain * accent,
    });
    if (parts.drum.includes(step)) {
      const [source] = this.tone(this.fader.node, "sine", [drum.from], at, drum);
      source!.frequency.setValueAtTime(drum.from, at);
      source!.frequency.exponentialRampToValueAtTime(drum.to, at + drum.glide);
      this.burst(this.click, at, LAYER.click);
    }
    if (parts.shaker.includes(step)) {
      this.burst(this.shaker, at, LAYER.shaker);
    }
    if (parts.stab.includes(step)) {
      const chord = stab.notes.map((note) => this.shift * pitch(note));
      this.tone(this.stab, "triangle", chord, at, stab);
    }
  }

  private tone(
    output: AudioNode,
    wave: OscillatorType,
    frequencies: readonly number[],
    at: number,
    shape: Envelope,
  ): OscillatorNode[] {
    const [level, end] = envelope(this.context, output, shape, at);
    const sources = frequencies.map((frequency) =>
      oscillator(this.context, level, wave, frequency),
    );
    this.voices.play(sources, [level], at, end);
    return sources;
  }

  private burst(output: AudioNode, at: number, shape: Envelope): void {
    const [level, end] = envelope(this.context, output, shape, at);
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.connect(level);
    this.voices.play([source], [level], at, end);
  }
}

/** Ambient music (art/music.md) on its own output beside the sound cues. */
export class Music {
  private on = true;
  private view: MusicView | undefined;
  private output: Fader | undefined;
  private bed: Bed | undefined;
  private layer: Layer | undefined;
  /** Beds and layers fading out, with the time each falls silent. */
  private readonly fading = new Map<Bed | Layer, number>();
  /** The boss has joined this fight, which lasts until it falls, Ada is calm or the flight ends. */
  private boss = false;
  private covered = false;
  private cueUntil = -Infinity;
  /** The place last heard, or null when the next bed starts from a stop, not a place change. */
  private heard: MusicPlace | null = null;
  private resume: { readonly place: MusicPlace; readonly position: number } | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly runningContext: () => AudioContext | undefined;
  private readonly noise: (context: AudioContext) => AudioBuffer;
  private readonly open: () => void;
  private readonly random: () => number;

  constructor(
    runningContext: () => AudioContext | undefined,
    noise: (context: AudioContext) => AudioBuffer,
    open: () => void,
    random: () => number = Math.random,
  ) {
    this.runningContext = runningContext;
    this.noise = noise;
    this.open = open;
    this.random = random;
  }

  get enabled(): boolean {
    return this.on;
  }

  set enabled(value: boolean) {
    if (value !== this.on) {
      this.on = value;
      if (value) {
        this.open();
      }
      this.sync();
    }
  }

  /** Follows what the scene shows. Call it every frame and as the page hides. */
  update(view: MusicView): void {
    if (this.resume && this.resume.place !== view.place) {
      this.resume = undefined;
    }
    const over = !view.boss || view.flight !== this.view?.flight || (!view.danger && !this.layer);
    this.boss = (this.boss && !over) || (view.danger && view.boss === "engaged");
    this.view = view;
    this.sync();
  }

  /** Eases all music down under a cue of this length. */
  duck(seconds: number): void {
    const context = this.runningContext();
    if (!context || !this.output || !this.bed) {
      return;
    }
    const now = context.currentTime;
    const { coverLevel, cueIn, cueLevel, cueOut } = SWITCHING;
    this.cueUntil = now + seconds;
    this.output.fade(
      now,
      [cueIn, cueLevel],
      [seconds - cueIn, cueLevel],
      [cueOut, this.covered ? coverLevel : 1],
    );
  }

  /** Applies the view, then schedules up to the lookahead. The timer and context call it too. */
  readonly sync = (): void => {
    const context = this.runningContext();
    const { view } = this;
    if (!context || !view) {
      this.halt();
      return;
    }
    const now = context.currentTime;
    this.output ??= new Fader(context, context.destination, 1);
    const audible = this.on && !view.hidden;
    const place = audible ? view.place : undefined;
    const { hide, layerPlaceOut, off, on, place: change } = SWITCHING;
    const out = view.hidden ? hide : this.on ? change : off;
    if (this.bed && this.bed.place !== place) {
      if (!audible) {
        this.resume = { place: this.bed.place, position: now - this.bed.origin };
      }
      this.fadeOut(this.bed, now, out);
      this.bed = undefined;
      if (this.layer) {
        this.fadeOut(this.layer, now, Math.min(out, layerPlaceOut));
        this.layer = undefined;
      }
    }
    for (const [part, silentAt] of this.fading) {
      if (silentAt <= now) {
        this.fading.delete(part);
      } else if (!audible && silentAt > now + out) {
        this.fadeOut(part, now, out);
      }
    }
    this.cover(now, view.covered);
    if (place && !this.bed) {
      const position = this.resume?.position ?? 0;
      this.resume = undefined;
      this.bed = new Bed(context, this.random, this.output.node, place, now - position);
      this.bed.fader.fade(now, [this.heard === null ? on : change, 1]);
    }
    this.heard = place ?? null;
    if (this.bed) {
      this.followDanger(context, this.bed, now, view);
      const until = now + LOOKAHEAD;
      this.bed.schedule(now, until);
      this.layer?.schedule(now, Math.min(until, this.layer.endsAt ?? until), this.boss);
    }
    this.setTimer(this.bed !== undefined);
  };

  /** Audio stopped under the music: end it at once, so its return always fades in. */
  private halt(): void {
    this.setTimer(false);
    if (this.bed) {
      const position = this.bed.context.currentTime - this.bed.origin;
      this.resume = { place: this.bed.place, position };
    }
    for (const part of [this.bed, this.layer, ...this.fading.keys()]) {
      part?.fader.node.disconnect();
      part?.close(0);
    }
    this.fading.clear();
    this.bed = this.layer = undefined;
    this.heard = null;
  }

  dispose(): void {
    this.setTimer(false);
    this.output?.node.disconnect();
    this.output = this.bed = this.layer = this.view = undefined;
  }

  private setTimer(on: boolean): void {
    if (on) {
      this.timer ??= setInterval(this.sync, PUMP_MS);
    } else {
      clearInterval(this.timer);
      this.timer = undefined;
    }
  }

  private fadeOut(part: Bed | Layer, now: number, seconds: number): void {
    part.fader.fade(now, [seconds, 0]);
    part.close(now + seconds);
    this.fading.set(part, now + seconds);
  }

  private cover(now: number, covered: boolean): void {
    if (covered === this.covered) {
      return;
    }
    this.covered = covered;
    const { coverIn, coverLevel, coverOut, cueLevel, cueOut } = SWITCHING;
    const level = covered ? coverLevel : 1;
    if (now < this.cueUntil) {
      this.output!.fade(now, [this.cueUntil - now, cueLevel], [cueOut, level]);
    } else {
      this.output!.fade(now, [covered ? coverIn : coverOut, level]);
    }
  }

  private followDanger(context: AudioContext, bed: Bed, now: number, view: MusicView): void {
    const { dangerBedLevel, dangerHold, dangerIn, dangerOut } = SWITCHING;
    if (this.layer?.endsAt !== undefined && now >= this.layer.endsAt) {
      this.layer.close(now);
      this.layer = undefined;
    }
    const semitones = BEDS[bed.place].encounter;
    if (view.danger && semitones !== null) {
      if (!this.layer) {
        // The layer's steps share the melody's grid: four fill one of its steps.
        const steps = Math.ceil((now - bed.origin) / LAYER.step);
        const origin = bed.origin + steps * LAYER.step;
        this.layer = new Layer(context, this.noise(context), this.output!.node, origin, semitones);
      } else if (this.layer.endsAt === undefined) {
        return;
      }
      this.layer.endsAt = undefined;
      this.layer.fader.fade(now, [dangerIn, 1]);
      bed.ease.fade(now, [dangerIn, dangerBedLevel]);
    } else if (this.layer && this.layer.endsAt === undefined) {
      this.layer.endsAt = now + dangerHold + dangerOut;
      this.layer.fader.fade(now, [dangerHold, this.layer.fader.levelAt(now)], [dangerOut, 0]);
      bed.ease.fade(now, [dangerHold, bed.ease.levelAt(now)], [dangerOut, 1]);
    }
  }
}
