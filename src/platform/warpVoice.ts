import { lowpassQ } from "./musicNodes.ts";
import { decayingGain, playTone, type Tone } from "./tones.ts";

/**
 * A warp's sound, phase by phase (art/flight-sound.md "Warp voice"): the power-up holds until the
 * boom, and the wind-down follows a boom that ends at a flight.
 */
export type WarpPhase = "boom" | "cancel" | "powerUp" | "windDown";

const POINTS = 65;
const curve = (value: (part: number) => number): Float32Array<ArrayBuffer> =>
  Float32Array.from({ length: POINTS }, (_, index) => value(index / (POINTS - 1)));

interface Glide {
  readonly cents: Float32Array<ArrayBuffer>;
  readonly from: number;
  readonly over: number;
}
/** An exponential move that follows a smoothstep in time, as cents above its start. */
const glide = (from: number, to: number, over: number): Glide => ({
  cents: curve((part) => 1200 * Math.log2(to / from) * part * part * (3 - 2 * part)),
  from,
  over,
});

// Hz and seconds. The curves are made once, so a warp's frames make none.
const BUILD = 0.85;
/** A gain that builds from a share of its peak. */
const build = (gain: number, share: number) =>
  curve((part) => gain * (share + (1 - share) * part ** 1.7));
const powerUp = {
  fadeIn: 0.03,
  fadeOut: 0.05,
  noise: { glide: glide(140, 1100, BUILD), level: build(0.0213, 0.05), q: lowpassQ(0.9) },
  rumble: {
    glide: glide(44, 74, BUILD),
    harmonics: [
      [1, 1],
      [2, 0.7],
      [3, 0.5],
      [4, 0.3],
      [6, 0.15],
    ],
    level: build(0.0097, 0.1),
  },
  triangles: [
    { glide: glide(160, 640, BUILD), level: build(0.0027, 0) },
    { glide: glide(241, 965, BUILD), level: build(0.0019, 0) },
  ],
} as const;
const thud: Tone = {
  attack: 0.012,
  decay: 0.5,
  duration: 1.9,
  from: 130,
  gain: 0.0308,
  harmonics: [
    [1, 1],
    [2, 0.5],
    [3, 0.3],
    [4, 0.15],
  ],
  pitchDecay: 0.09,
  release: 0.1,
  to: 31,
};
const boomNoise = {
  envelope: { attack: 0.008, decay: 0.34, hold: 1.5, release: 0.3 },
  gain: 0.0293,
  glide: glide(2600, 110, 0.9),
  q: lowpassQ(0.75),
};
const windDown = {
  after: 0.17,
  envelope: { attack: 0.2, decay: 0.33, hold: 1, release: 0.2 },
  gain: 0.0123,
  glide: glide(1500, 220, 1),
  q: 1.2,
};
const CANCEL_FADE = 0.1;

export class WarpVoice {
  private bus: GainNode | undefined;
  /** This warp's sound, which a cancelled warp fades. */
  private output: GainNode | undefined;
  private hum:
    { readonly gain: GainNode; readonly sources: AudioScheduledSourceNode[] } | undefined;
  private boomAt: number | undefined;

  play(context: AudioContext, white: () => AudioBuffer, phase: WarpPhase): void {
    const at = context.currentTime;
    switch (phase) {
      case "boom":
        this.boom(context, white(), at);
        break;
      case "cancel":
        this.cancel(at);
        break;
      case "powerUp":
        // The last warp's boom rings on under a new warp, but not its power-up.
        if (this.hum) {
          this.cancel(at);
        }
        this.powerUp(context, white(), at);
        break;
      case "windDown":
        // A boom that did not sound has no wind-down.
        if (this.boomAt !== undefined) {
          this.windDown(context, white(), Math.max(at, this.boomAt + windDown.after));
        }
    }
  }

  /** Ends every sound at once. */
  silence(): void {
    this.hum?.sources.forEach((source) => source.stop());
    this.bus?.disconnect();
    this.bus = this.output = this.hum = this.boomAt = undefined;
  }

  private open(context: AudioContext): GainNode {
    if (!this.bus) {
      this.bus = context.createGain();
      this.bus.connect(context.destination);
    }
    const output = context.createGain();
    output.connect(this.bus);
    return output;
  }

  private cancel(at: number): void {
    this.output?.gain.setValueAtTime(1, at);
    this.output?.gain.linearRampToValueAtTime(0, at + CANCEL_FADE);
    this.hum?.sources.forEach((source) => source.stop(at + CANCEL_FADE));
    this.output = this.hum = this.boomAt = undefined;
  }

  private powerUp(context: AudioContext, white: AudioBuffer, at: number): void {
    this.boomAt = undefined;
    this.output = this.open(context);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(1, at + powerUp.fadeIn);
    gain.connect(this.output);
    const nodes: AudioNode[] = [gain];
    const part = (level: Float32Array<ArrayBuffer>): GainNode => {
      const node = context.createGain();
      node.gain.setValueCurveAtTime(level, at, BUILD);
      node.connect(gain);
      nodes.push(node);
      return node;
    };
    const wave = (type: OscillatorType, output: AudioNode, multiple: number, move: Glide) => {
      const oscillator = context.createOscillator();
      oscillator.type = type;
      oscillator.frequency.value = move.from * multiple;
      oscillator.detune.setValueCurveAtTime(move.cents, at, move.over);
      oscillator.connect(output);
      return oscillator;
    };
    const { noise, rumble, triangles } = powerUp;
    const rumbleLevel = part(rumble.level);
    const source = context.createBufferSource();
    source.buffer = white;
    source.loop = true;
    const filter = glideFilter(context, part(noise.level), "lowpass", noise.q, noise.glide, at);
    source.connect(filter);
    nodes.push(filter);
    const sources = [
      ...rumble.harmonics.map(([multiple, share]) => {
        const level = context.createGain();
        level.gain.value = share;
        level.connect(rumbleLevel);
        nodes.push(level);
        return wave("sine", level, multiple, rumble.glide);
      }),
      ...triangles.map((triangle) => wave("triangle", part(triangle.level), 1, triangle.glide)),
      source,
    ];
    // The sources stop together, so the last one's end releases them all.
    source.onended = () => {
      for (const node of [...sources, ...nodes]) {
        node.disconnect();
      }
    };
    sources.forEach((each) => each.start(at));
    this.hum = { gain, sources };
  }

  private boom(context: AudioContext, white: AudioBuffer, at: number): void {
    this.output ??= this.open(context);
    const end = at + powerUp.fadeOut;
    this.hum?.gain.gain.setValueAtTime(1, at);
    this.hum?.gain.gain.linearRampToValueAtTime(0, end);
    this.hum?.sources.forEach((source) => source.stop(end));
    this.hum = undefined;
    this.boomAt = at;
    playTone(context, this.output, at, thud);
    playNoise(context, this.output, white, "lowpass", boomNoise, at);
  }

  private windDown(context: AudioContext, white: AudioBuffer, at: number): void {
    this.boomAt = undefined;
    playNoise(context, this.output!, white, "bandpass", windDown, at);
  }
}

function glideFilter(
  context: AudioContext,
  output: AudioNode,
  type: "bandpass" | "lowpass",
  q: number,
  { cents, from, over }: Glide,
  at: number,
): BiquadFilterNode {
  const filter = context.createBiquadFilter();
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.value = from;
  filter.detune.setValueCurveAtTime(cents, at, over);
  filter.connect(output);
  return filter;
}

function playNoise(
  context: AudioContext,
  output: AudioNode,
  white: AudioBuffer,
  type: "bandpass" | "lowpass",
  { envelope, gain, glide: move, q }: typeof boomNoise,
  at: number,
): void {
  const level = decayingGain(context, output, at, gain, envelope);
  const filter = glideFilter(context, level, type, q, move, at);
  const source = context.createBufferSource();
  source.buffer = white;
  source.connect(filter);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    level.disconnect();
  };
  source.start(at, 0, envelope.hold + envelope.release);
}
