import { PHASER_RATE, phaserSamples } from "./phaserSamples.ts";
import { type Fill, finish, Slices } from "./slices.ts";

/** The speed each side's sound plays at, which sets its pitch. */
const SPEEDS = { enemy: 0.8, player: 1 } as const;

/** The Phaser's dive (art/flight-sound.md "Phaser voice"), rendered once for both sides. */
export class PhaserVoice {
  private readonly dive: Fill & { readonly samples: Float32Array<ArrayBuffer> };
  private readonly slices = new Slices(() => [this.dive]);
  private buffer: AudioBuffer | undefined;

  constructor() {
    const { render, samples } = phaserSamples();
    this.dive = { done: 0, length: samples.length, render, samples };
  }

  /** Renders the sound ahead, in slices that run between frames. It needs no audio. */
  prepare(): void {
    this.slices.prepare();
  }

  dispose(): void {
    this.slices.dispose();
  }

  /** A shot that comes before the sound is ready renders the rest of it at once. */
  play(
    context: AudioContext,
    output: AudioNode,
    at: number,
    side: keyof typeof SPEEDS,
    level: number,
  ): void {
    if (!this.buffer) {
      finish(this.dive);
      this.buffer = context.createBuffer(1, this.dive.length, PHASER_RATE);
      this.buffer.getChannelData(0).set(this.dive.samples);
    }
    const source = context.createBufferSource();
    source.buffer = this.buffer;
    source.playbackRate.value = SPEEDS[side];
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, at);
    source.connect(gain).connect(output);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
    source.start(at);
  }
}
