import { type Fill, finish, Slices } from "./slices.ts";
import { STEPPED_NOISES, steppedNoise, type SteppedVoice, whiteNoise } from "./steppedNoise.ts";

/** One run of white noise, in seconds, serves every cue that filters it, and loops unheard. */
const WHITE_SECONDS = 2;

type NoiseVoice = SteppedVoice | "white";
const VOICES: readonly NoiseVoice[] = ["white", ...(Object.keys(STEPPED_NOISES) as SteppedVoice[])];

interface NoiseRender extends Fill {
  readonly buffer: AudioBuffer;
}

/** Every noise a cue plays, rendered once, in slices that run between frames. */
export class NoiseBuffers {
  private readonly renders = new Map<NoiseVoice, NoiseRender>();
  private readonly slices = new Slices(() => this.entries());
  private readonly context: AudioContext;

  constructor(context: AudioContext) {
    this.context = context;
  }

  /** Renders ahead what no cue has needed yet. */
  prepare(): void {
    this.slices.prepare();
  }

  /** A cue that comes before its noise is ready renders the rest of it at once. */
  get(voice: NoiseVoice): AudioBuffer {
    const entry = this.entry(voice);
    finish(entry);
    return entry.buffer;
  }

  dispose(): void {
    this.slices.dispose();
  }

  /** Makes each voice's buffer only as its turn comes. */
  private *entries(): Iterable<NoiseRender> {
    for (const voice of VOICES) {
      yield this.entry(voice);
    }
  }

  private entry(voice: NoiseVoice): NoiseRender {
    let entry = this.renders.get(voice);
    if (!entry) {
      const { sampleRate } = this.context;
      const seconds = voice === "white" ? WHITE_SECONDS : STEPPED_NOISES[voice].duration;
      const length = Math.ceil(sampleRate * seconds);
      const buffer = this.context.createBuffer(1, length, sampleRate);
      const samples = buffer.getChannelData(0);
      const render =
        voice === "white"
          ? whiteRender(samples)
          : steppedNoise(samples, sampleRate, STEPPED_NOISES[voice]);
      entry = { buffer, done: 0, length, render };
      this.renders.set(voice, entry);
    }
    return entry;
  }
}

function whiteRender(samples: Float32Array): (end: number) => void {
  const next = whiteNoise();
  let index = 0;
  return (end) => {
    for (; index < end; index++) {
      samples[index] = next();
    }
  };
}
