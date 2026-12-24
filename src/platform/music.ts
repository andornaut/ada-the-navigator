import { lowpass, oscillator } from "./musicNodes.ts";
import { hallImpulse, LOOP, type OfflineContext, OrchestraLoops } from "./musicOrchestra.ts";
import {
  BEDS,
  type BedScore,
  DECAY_FLOOR,
  DROP_CHANCE,
  ECHO,
  type MelodyNote,
  MUSIC_GAIN,
  type MusicPlace,
  ORCHESTRA,
  PAD,
  pitch,
  SWITCHING,
} from "./musicScores.ts";
import { outputBus } from "./outputStage.ts";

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
/** What a boss fight adds fades in or out over the step before the bar it changes at. */
const BOSS_FADE = ORCHESTRA.step;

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
    this.pad = lowpass(context, this.ease.node, this.score.padLowpass);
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

/** The encounter layer: a galaxy's rendered loops, playing from bar 1 at `origin`. */
class Layer {
  readonly fader: Fader;
  /** The fade-out's end once danger has ended. */
  endsAt: number | undefined;
  /** The level of what a boss fight adds. */
  private readonly adds: Fader;
  private readonly sources = new Set<AudioBufferSourceNode>();
  private boss = false;
  private readonly context: AudioContext;
  private readonly origin: number;

  constructor(context: AudioContext, output: AudioNode, loop: AudioBuffer, origin: number) {
    this.context = context;
    this.origin = origin;
    this.fader = new Fader(context, output, 0);
    this.adds = new Fader(context, this.fader.node, 0);
    this.play(loop, this.fader.node, origin);
  }

  /** Plays the boss loop over the encounter loop while `boss`, changing at the start of a bar. */
  follow(now: number, boss: boolean, loop: AudioBuffer | undefined): void {
    if (boss === this.boss || (boss && !loop)) {
      return;
    }
    this.boss = boss;
    if (boss && this.sources.size === 1) {
      this.play(loop!, this.adds.node, now);
    }
    if (now <= this.origin) {
      this.adds.fade(now, [0, 1]);
      return;
    }
    const bars = Math.ceil((now + BOSS_FADE - this.origin) / LOOP.bar);
    const from = this.origin + bars * LOOP.bar - BOSS_FADE;
    this.adds.fade(now, [from - now, this.adds.levelAt(now)], [BOSS_FADE, boss ? 1 : 0]);
  }

  close(at: number): void {
    this.sources.forEach((source) => source.stop(at));
  }

  private play(loop: AudioBuffer, output: AudioNode, at: number): void {
    const source = this.context.createBufferSource();
    source.buffer = loop;
    source.loop = true;
    source.loopStart = LOOP.lead;
    source.loopEnd = LOOP.lead + LOOP.length;
    source.connect(output);
    source.onended = () => {
      source.disconnect();
      this.sources.delete(source);
      if (this.sources.size === 0) {
        this.adds.node.disconnect();
        this.fader.node.disconnect();
      }
    };
    this.sources.add(source);
    source.start(at, LOOP.lead + ((at - this.origin) % LOOP.length));
  }
}

/** Ambient music (art/music.md) on its own output beside the sound cues. */
export class Music {
  private on = true;
  private view: MusicView | undefined;
  private output: Fader | undefined;
  private bed: Bed | undefined;
  private layer: Layer | undefined;
  /** The last galaxy's loops, kept until Ada enters another galaxy. */
  private loops: OrchestraLoops | undefined;
  private impulse: Float32Array | undefined;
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
  private readonly open: () => void;
  private readonly random: () => number;
  private readonly offline: OfflineContext;

  constructor(
    runningContext: () => AudioContext | undefined,
    open: () => void,
    random: () => number = Math.random,
    offline: OfflineContext = (length, sampleRate) =>
      new OfflineAudioContext(1, length, sampleRate),
  ) {
    this.runningContext = runningContext;
    this.open = open;
    this.random = random;
    this.offline = offline;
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
    if (this.loops && this.loops.place !== view.place && BEDS[view.place].encounter !== null) {
      this.loops.drop();
      this.loops = undefined;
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
    if (!this.output) {
      const level = outputBus(context);
      level.gain.value = MUSIC_GAIN;
      this.output = new Fader(context, level, 1);
    }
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
      // The hall's impulse is computed here, with the first bed, and not later in flight.
      this.impulse ??= hallImpulse(LOOP.sampleRate);
      this.bed.fader.fade(now, [this.heard === null ? on : change, 1]);
    }
    this.heard = place ?? null;
    if (this.bed) {
      const loops = this.prepare(this.bed.place, now, !view.danger);
      this.followDanger(context, this.bed, now, view.danger, loops);
      this.bed.schedule(now, now + LOOKAHEAD);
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
    this.loops?.drop();
    this.output = this.bed = this.layer = this.loops = this.view = undefined;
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

  /** A galaxy's loops, rendering in slices while its bed plays; nothing elsewhere. */
  private prepare(place: MusicPlace, now: number, calm: boolean): OrchestraLoops | undefined {
    const semitones = BEDS[place].encounter;
    if (semitones === null) {
      return undefined;
    }
    this.loops ??= new OrchestraLoops(place, semitones, this.offline, this.impulse!, Math.random);
    this.loops.work(now, calm);
    return this.loops;
  }

  private followDanger(
    context: AudioContext,
    bed: Bed,
    now: number,
    danger: boolean,
    loops: OrchestraLoops | undefined,
  ): void {
    const { dangerBedLevel, dangerHold, dangerIn, dangerOut } = SWITCHING;
    if (this.layer?.endsAt !== undefined && now >= this.layer.endsAt) {
      this.layer.close(now);
      this.layer = undefined;
    }
    // Until the encounter loop is ready, danger leaves the bed as it is.
    if (danger && (this.layer || loops?.encounter)) {
      const starting = !this.layer;
      this.layer ??= new Layer(context, this.output!.node, loops!.encounter!, now);
      if (starting || this.layer.endsAt !== undefined) {
        this.layer.endsAt = undefined;
        this.layer.fader.fade(now, [dangerIn, 1]);
        bed.ease.fade(now, [dangerIn, dangerBedLevel]);
      }
    } else if (this.layer && this.layer.endsAt === undefined) {
      this.layer.endsAt = now + dangerHold + dangerOut;
      this.layer.fader.fade(now, [dangerHold, this.layer.fader.levelAt(now)], [dangerOut, 0]);
      bed.ease.fade(now, [dangerHold, bed.ease.levelAt(now)], [dangerOut, 1]);
    }
    this.layer?.follow(now, this.boss, loops?.boss);
  }
}
