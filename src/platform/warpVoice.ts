import { CUT_FADE, cutBus, outputBus } from "./outputStage.ts";
import { type Fill, finish, Slices } from "./slices.ts";
import { SWELL_LOOP, WARP_RATE, warpSamples } from "./warpSamples.ts";

/**
 * A warp's sound, phase by phase (art/flight-sound.md "Warp voice"): the swell holds until the
 * jump, which plays out after Ada arrives.
 */
export type WarpPhase = "cancel" | "jump" | "swell";

const SWELL_FADE = 0.04;
const CANCEL_FADE = 0.1;

interface WarpSound extends Fill {
  buffer?: AudioBuffer;
  readonly samples: Float32Array<ArrayBuffer>;
}
function warpSound(sound: "jump" | "swell"): WarpSound {
  const { render, samples } = warpSamples(sound);
  return { done: 0, length: samples.length, render, samples };
}

interface Voice {
  readonly output: GainNode;
  readonly source: AudioBufferSourceNode;
}

export class WarpVoice {
  private bus: GainNode | undefined;
  private swell: Voice | undefined;
  private jump: Voice | undefined;
  private readonly sounds = { jump: warpSound("jump"), swell: warpSound("swell") };
  private readonly slices = new Slices(() => [this.sounds.swell, this.sounds.jump]);

  /** Renders both sounds ahead. It needs no audio, so the press that opens audio can warp. */
  prepare(): void {
    this.slices.prepare();
  }

  play(context: AudioContext, phase: WarpPhase): void {
    const at = context.currentTime;
    fade(this.swell, at, phase === "jump" ? SWELL_FADE : CANCEL_FADE);
    this.swell = undefined;
    if (phase === "swell") {
      this.swell = this.start(context, "swell", at);
      return;
    }
    // The last jump rings under a new swell, but not under a new jump.
    fade(this.jump, at, CANCEL_FADE);
    this.jump = phase === "jump" ? this.start(context, "jump", at) : undefined;
  }

  /** Cuts every sound. Without a running context, they end at once. */
  silence(context: AudioContext | undefined): void {
    const end = context && context.currentTime + CUT_FADE;
    this.swell?.source.stop(end);
    this.jump?.source.stop(end);
    cutBus(context, this.bus);
    this.bus = this.swell = this.jump = undefined;
  }

  dispose(): void {
    this.slices.dispose();
  }

  private start(context: AudioContext, name: "jump" | "swell", at: number): Voice {
    this.bus ??= outputBus(context);
    const output = context.createGain();
    output.connect(this.bus);
    const source = context.createBufferSource();
    source.buffer = this.buffer(context, name);
    if (name === "swell") {
      source.loop = true;
      source.loopStart = SWELL_LOOP.start;
      source.loopEnd = SWELL_LOOP.end;
    }
    source.connect(output);
    source.onended = () => {
      source.disconnect();
      output.disconnect();
    };
    source.start(at);
    return { output, source };
  }

  /** A warp that comes before its sound is ready renders the rest of it at once. */
  private buffer(context: AudioContext, name: "jump" | "swell"): AudioBuffer {
    const sound = this.sounds[name];
    if (!sound.buffer) {
      finish(sound);
      sound.buffer = context.createBuffer(1, sound.length, WARP_RATE);
      sound.buffer.getChannelData(0).set(sound.samples);
    }
    return sound.buffer;
  }
}

function fade(voice: Voice | undefined, at: number, seconds: number): void {
  voice?.output.gain.setValueAtTime(1, at);
  voice?.output.gain.linearRampToValueAtTime(0, at + seconds);
  voice?.source.stop(at + seconds);
}
