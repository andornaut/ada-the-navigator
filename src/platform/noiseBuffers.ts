import { STEPPED_NOISES, steppedNoise, type SteppedVoice, whiteNoise } from "./steppedNoise.ts";

/** A slice renders this many samples between readings of the clock, */
const CHUNK = 512;
/** and ends after this many milliseconds, so it delays no frame on a phone. */
const SLICE_MS = 2;
/** One run of white noise, in seconds, serves every cue that filters it, and loops unheard. */
const WHITE_SECONDS = 2;

type NoiseVoice = SteppedVoice | "white";
const VOICES: readonly NoiseVoice[] = ["white", ...(Object.keys(STEPPED_NOISES) as SteppedVoice[])];

interface NoiseRender {
  readonly buffer: AudioBuffer;
  done: number;
  /** Renders the samples up to an index, from where the last call ended. */
  readonly render: (end: number) => void;
}

/** Every noise a cue plays, rendered once, in slices that run between frames. */
export class NoiseBuffers {
  private readonly renders = new Map<NoiseVoice, NoiseRender>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly context: AudioContext;

  constructor(context: AudioContext) {
    this.context = context;
  }

  /** Renders ahead what no cue has needed yet. */
  prepare(): void {
    this.timer ??= setTimeout(this.slice);
  }

  /** A cue that comes before its noise is ready renders the rest of it at once. */
  get(voice: NoiseVoice): AudioBuffer {
    const entry = this.entry(voice);
    this.advance(entry, entry.buffer.length);
    return entry.buffer;
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private readonly slice = (): void => {
    this.timer = undefined;
    const started = performance.now();
    for (const voice of VOICES) {
      const entry = this.entry(voice);
      while (entry.done < entry.buffer.length) {
        if (performance.now() - started >= SLICE_MS) {
          this.prepare();
          return;
        }
        this.advance(entry, entry.done + CHUNK);
      }
    }
  };

  private advance(entry: NoiseRender, end: number): void {
    if (entry.done < entry.buffer.length) {
      entry.done = Math.min(end, entry.buffer.length);
      entry.render(entry.done);
    }
  }

  private entry(voice: NoiseVoice): NoiseRender {
    let entry = this.renders.get(voice);
    if (!entry) {
      const { sampleRate } = this.context;
      const seconds = voice === "white" ? WHITE_SECONDS : STEPPED_NOISES[voice].duration;
      const buffer = this.context.createBuffer(1, Math.ceil(sampleRate * seconds), sampleRate);
      const samples = buffer.getChannelData(0);
      const render =
        voice === "white"
          ? whiteRender(samples)
          : steppedNoise(samples, sampleRate, STEPPED_NOISES[voice]);
      entry = { buffer, done: 0, render };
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
