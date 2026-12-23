import { lowpass, oscillator } from "./musicNodes.ts";
import { type MusicPlace, ORCHESTRA, pitch } from "./musicScores.ts";
import { whiteNoise } from "./steppedNoise.ts";

// The encounter layer's orchestra (art/music.md "Encounter layer"), rendered once a galaxy into
// loops: scheduling its notes live costs too much during a fight.

export type OrchestraPart = keyof typeof ORCHESTRA.parts;
export type OrchestraLoop = "boss" | "encounter";

export interface OrchestraNote {
  /** Seconds from the loop's start. */
  readonly at: number;
  readonly frequency: number;
  readonly gain: number;
  /** Seconds from the note's start to its release; the timpani has none. */
  readonly hold: number;
  readonly part: OrchestraPart;
}

const BAR = ORCHESTRA.step * ORCHESTRA.steps;

export const LOOP = {
  bar: BAR,
  /** The bars rendered before the loop, whose releases and hall its start carries. */
  lead: 2 * BAR,
  length: BAR * ORCHESTRA.bars.length,
  /** Half the usual output rate holds every part, and a step is 2370 whole samples. */
  sampleRate: 24016,
};

/** The rate at which the hall's squared samples sum to 1. */
const HALL_RATE = 44100;
/** The noise run whose bar levels match the approved hall at the loops' rate. */
const HALL_SEED = 165003;
/** A slice adds notes to a loop's graph on the main thread, so it stays short. */
const BUILD = {
  /** Seconds of the audio clock between slices. */
  gap: 0.03,
  /** The milliseconds after which a slice ends, */
  milliseconds: 1,
  /** and the notes after which it ends on a fast device. */
  notes: 12,
};
const CURVE_POINTS = 33;
/** Seconds between a horn curve's points. */
const HORN_CURVE_STEP = 0.002;

/**
 * One loop's notes. The boss loop holds only what a boss fight adds, so it plays over the
 * encounter loop.
 */
export function orchestraNotes(loop: OrchestraLoop, semitones: number): OrchestraNote[] {
  const { accents, bars, parts, step, steps, timpani } = ORCHESTRA;
  const tone = (note: string, octaves = 0) => pitch(note) * 2 ** (semitones / 12 + octaves);
  const notes: OrchestraNote[] = [];
  bars.forEach(({ chord, horns, root, run }, bar) => {
    const add = (part: OrchestraPart, at: number, frequency: number, gain: number, hold = 0) =>
      notes.push({ at: bar * BAR + (at - 1) * step, frequency, gain, hold, part });
    const drum = tone(root, -1) < timpani.floor ? tone(root) : tone(root, -1);
    const boss = loop === "boss";
    for (const [note, at, length] of horns) {
      const hold = length * step - parts.horns.holdLess;
      add(
        "horns",
        at,
        tone(note, boss ? 1 : 0),
        boss ? parts.horns.octaveGain : parts.horns.gain,
        hold,
      );
    }
    const { bossGain, bossSteps, gain } = parts.timpani;
    for (const [at, share] of parts.timpani.steps) {
      add("timpani", at, drum, (boss ? bossGain - gain : gain) * share);
    }
    if (boss) {
      for (const [at, share] of bossSteps) {
        add("timpani", at, drum, bossGain * share);
      }
      add("high", 1, tone(chord[2], 1), parts.high.gain, BAR - parts.high.holdLess);
      return;
    }
    for (const note of chord) {
      add("chord", 1, tone(note), parts.chord.gain, BAR - parts.chord.holdLess);
    }
    for (let at = 1; at <= steps; at++) {
      const accented = (accents as readonly number[]).includes(at);
      if (at % 2 === 1) {
        add("low", at, tone(root), accented ? parts.low.accent : parts.low.gain, parts.low.hold);
      }
      const level = accented ? parts.racing.accent : parts.racing.gain;
      add("racing", at, tone(run[(at - 1) % run.length]!), level, parts.racing.hold);
    }
  });
  return notes;
}

/** How long a note sounds, before the hall. */
export function noteLength({ hold, part }: OrchestraNote): number {
  return part === "timpani" ? ORCHESTRA.timpani.end : hold + ORCHESTRA.parts[part].release;
}

/** The hall's impulse: low-passed noise under a straight attack and an exponential decay. */
export function hallImpulse(sampleRate: number): Float32Array<ArrayBuffer> {
  const { attack, decay, length, lowpass: cutoff } = ORCHESTRA.hall;
  const samples = new Float32Array(Math.round(length * sampleRate));
  const angle = (2 * Math.PI * cutoff) / sampleRate;
  const alpha = Math.sin(angle) / (2 * 0.707);
  const b1 = (1 - Math.cos(angle)) / (1 + alpha);
  const a1 = (-2 * Math.cos(angle)) / (1 + alpha);
  const a2 = (1 - alpha) / (1 + alpha);
  const noise = whiteNoise(HALL_SEED);
  let [x1, x2, y1, y2, energy] = [0, 0, 0, 0, 0];
  for (let index = 0; index < samples.length; index++) {
    const x = noise();
    const y = (b1 / 2) * (x + x2) + b1 * x1 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    const time = index / sampleRate;
    const level = time < attack ? time / attack : Math.exp((attack - time) / decay);
    samples[index] = y * level;
    energy += samples[index]! ** 2;
  }
  // The same impulse sampled at a lower rate needs a larger sum to sound as loud.
  const scale = Math.sqrt(HALL_RATE / sampleRate / (energy || 1));
  return samples.map((sample) => sample * scale);
}

const raised = (part: number) => (1 - Math.cos(Math.PI * part)) / 2;
const curves = new Map<string, Float32Array<ArrayBuffer>>();

function curve(key: string, make: () => Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  let values = curves.get(key);
  if (!values) {
    values = make();
    curves.set(key, values);
  }
  return values;
}

/** A raised cosine from silence to `peak`, or back. */
function fadeCurve(peak: number, rising: boolean): Float32Array<ArrayBuffer> {
  return curve(`${peak} ${rising}`, () =>
    Float32Array.from({ length: CURVE_POINTS }, (_, index) => {
      const part = index / (CURVE_POINTS - 1);
      return peak * raised(rising ? part : 1 - part);
    }),
  );
}

/** A horn note's whole level: its attack, its swell over the hold and its release. */
function hornCurve(gain: number, hold: number): Float32Array<ArrayBuffer> {
  const { attack, release } = ORCHESTRA.parts.horns;
  const { swell } = ORCHESTRA.horn;
  const length = hold + release;
  return curve(`horn ${gain} ${hold}`, () => {
    const points = Math.ceil(length / HORN_CURVE_STEP) + 1;
    return Float32Array.from({ length: points }, (_, index) => {
      const time = (index / (points - 1)) * length;
      const shape =
        time < attack ? raised(time / attack) : time < hold ? 1 : raised((length - time) / release);
      const swelled = time < hold ? 1 - Math.abs((2 * time) / hold - 1) : 0;
      return gain * shape * (swell + (1 - swell) * swelled);
    });
  });
}

/** A note placed in the render, with the phases its strings start at. */
interface Placed {
  readonly at: number;
  readonly note: OrchestraNote;
  readonly phases: readonly number[];
}

/** One loop's graph in an offline context, built a few notes at a time. */
class LoopGraph {
  readonly context: OfflineAudioContext;
  private readonly bus: GainNode;
  private readonly filters = new Map<OrchestraPart, AudioNode>();
  private readonly placed: Placed[] = [];
  private next = 0;

  constructor(
    context: OfflineAudioContext,
    notes: readonly OrchestraNote[],
    impulse: Float32Array,
    random: () => number,
  ) {
    this.context = context;
    this.bus = context.createGain();
    this.bus.connect(context.destination);
    const hall = context.createConvolver();
    // The impulse is already scaled.
    hall.normalize = false;
    const buffer = context.createBuffer(1, impulse.length, context.sampleRate);
    buffer.getChannelData(0).set(impulse);
    hall.buffer = buffer;
    const wet = context.createGain();
    wet.gain.value = ORCHESTRA.hall.level;
    this.bus.connect(hall).connect(wet).connect(context.destination);
    for (const note of notes) {
      // Both copies of a note start at the same phases, so the loop point joins them.
      const phases = ORCHESTRA.strings.detune.map(() => random());
      this.placed.push({ at: LOOP.lead + note.at, note, phases });
      const early = note.at - (LOOP.length - LOOP.lead);
      if (early > -ORCHESTRA.step / 2) {
        this.placed.push({ at: Math.max(0, early), note, phases });
      }
    }
  }

  /** Adds the next notes for one slice; true once every note is in the graph. */
  build(): boolean {
    const started = performance.now();
    const end = Math.min(this.placed.length, this.next + BUILD.notes);
    while (this.next < end) {
      const { at, note, phases } = this.placed[this.next++]!;
      if (note.part === "timpani") {
        this.timpani(note, at);
      } else if (note.part === "horns") {
        this.horn(note, at);
      } else {
        this.strings(note, note.part, at, phases);
      }
      if (performance.now() - started >= BUILD.milliseconds) {
        break;
      }
    }
    return this.next === this.placed.length;
  }

  private strings(
    { frequency, gain, hold }: OrchestraNote,
    part: Exclude<OrchestraPart, "horns" | "timpani">,
    at: number,
    phases: readonly number[],
  ): void {
    const { context } = this;
    const { attack, lowpass: cutoff, release } = ORCHESTRA.parts[part];
    const { detune, share, vibrato } = ORCHESTRA.strings;
    let filter = this.filters.get(part);
    if (!filter) {
      filter = lowpass(context, this.bus, cutoff);
      this.filters.set(part, filter);
    }
    const end = at + hold + release;
    const level = context.createGain();
    level.gain.value = 0;
    level.gain.setValueCurveAtTime(fadeCurve(gain * share, true), at, attack);
    level.gain.setValueCurveAtTime(fadeCurve(gain * share, false), at + hold, release);
    level.connect(filter);
    const sources = detune.map((cents, index) => {
      const source = oscillator(context, level, "sawtooth", frequency, cents);
      // An oscillator has no phase to set: it starts that share of a cycle before its note.
      source.start(Math.max(0, at - phases[index]! / frequency));
      source.stop(end);
      return source;
    });
    if (part === "chord" || part === "high") {
      const depth = context.createGain();
      depth.gain.value = 0;
      depth.gain.setValueAtTime(0, at + vibrato.from);
      depth.gain.linearRampToValueAtTime(vibrato.depth, at + vibrato.to);
      sources.forEach((source) => depth.connect(source.detune));
      const wobble = oscillator(context, depth, "sine", vibrato.rate);
      wobble.start(at);
      wobble.stop(end);
    }
  }

  private horn({ frequency, gain, hold }: OrchestraNote, at: number): void {
    const { context } = this;
    const { lowpass: cutoff, release } = ORCHESTRA.parts.horns;
    const { saws, sine } = ORCHESTRA.horn;
    const length = hold + release;
    const level = context.createGain();
    level.gain.value = 0;
    level.gain.setValueCurveAtTime(hornCurve(gain, hold), at, length);
    level.connect(this.bus);
    const filter = lowpass(context, level, cutoff);
    const voice = (wave: OscillatorType, output: AudioNode, cents: number, share: number) => {
      const mix = context.createGain();
      mix.gain.value = share;
      mix.connect(output);
      const source = oscillator(context, mix, wave, frequency, cents);
      source.start(at);
      source.stop(at + length);
    };
    saws.forEach(([cents, share]) => voice("sawtooth", filter, cents, share));
    voice("sine", level, 0, sine);
  }

  private timpani({ frequency, gain }: OrchestraNote, at: number): void {
    const { context } = this;
    const { attack, end, fade, partials, settle, sharp } = ORCHESTRA.timpani;
    const ending = context.createGain();
    ending.gain.setValueAtTime(1, at + end - fade);
    ending.gain.linearRampToValueAtTime(0, at + end);
    ending.connect(this.bus);
    for (const [multiple, share, decay] of partials) {
      const level = context.createGain();
      level.gain.value = 0;
      level.gain.setValueAtTime(0, at);
      level.gain.linearRampToValueAtTime(gain * share, at + attack);
      level.gain.setTargetAtTime(0, at + attack, decay);
      level.connect(ending);
      const source = oscillator(context, level, "sine", frequency * multiple);
      source.frequency.setValueAtTime(frequency * multiple * sharp, at);
      source.frequency.exponentialRampToValueAtTime(frequency * multiple, at + settle);
      source.start(at);
      source.stop(at + end);
    }
  }
}

export type OfflineContext = (length: number, sampleRate: number) => OfflineAudioContext;

/**
 * One galaxy's loops, rendered in turn: the encounter loop, then what a boss fight adds. A loop
 * stays undefined while it is not ready, and for good once a render fails.
 */
export class OrchestraLoops {
  boss: AudioBuffer | undefined;
  encounter: AudioBuffer | undefined;
  readonly place: MusicPlace;
  private graph: LoopGraph | undefined;
  private rendering = false;
  private stopped = false;
  private workedAt = -Infinity;
  private readonly semitones: number;
  private readonly offline: OfflineContext;
  private readonly impulse: Float32Array;
  private readonly random: () => number;

  constructor(
    place: MusicPlace,
    semitones: number,
    offline: OfflineContext,
    impulse: Float32Array,
    random: () => number,
  ) {
    this.place = place;
    this.semitones = semitones;
    this.offline = offline;
    this.impulse = impulse;
    this.random = random;
  }

  /**
   * Does one slice of the work left, at most once a gap. `now` is the audio clock. A loop's first
   * slice sets up its hall, the one long step, so it waits until Ada is `calm`.
   */
  work(now: number, calm: boolean): void {
    // A new audio context starts its clock again.
    const waiting = now >= this.workedAt && now < this.workedAt + BUILD.gap;
    if (this.stopped || this.rendering || this.boss || waiting || (!this.graph && !calm)) {
      return;
    }
    this.workedAt = now;
    const loop = this.encounter ? "boss" : "encounter";
    try {
      if (!this.graph) {
        const length = Math.round((LOOP.lead + LOOP.length) * LOOP.sampleRate);
        const notes = orchestraNotes(loop, this.semitones);
        const context = this.offline(length, LOOP.sampleRate);
        this.graph = new LoopGraph(context, notes, this.impulse, this.random);
      } else if (this.graph.build()) {
        const { context } = this.graph;
        this.graph = undefined;
        this.rendering = true;
        void Promise.resolve(context.startRendering()).then(
          (buffer: AudioBuffer | undefined) => {
            this.rendering = false;
            if (!buffer) {
              this.stopped = true;
            } else if (!this.stopped) {
              this[loop] = buffer;
            }
          },
          () => {
            this.stopped = true;
          },
        );
      }
    } catch {
      // Without offline rendering the bed plays alone.
      this.stopped = true;
      this.graph = undefined;
    }
  }

  /** Releases the loops and discards a render still running. */
  drop(): void {
    this.stopped = true;
    this.boss = this.encounter = this.graph = undefined;
  }
}
