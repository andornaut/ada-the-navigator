// The dive of art/flight-sound.md "Phaser voice", one sample at a time. Hz and seconds.
import { whiteNoise } from "./steppedNoise.ts";

/** The rate of the rendered samples, which a context of another rate resamples. */
export const PHASER_RATE = 32000;
export const PHASER_SECONDS = 1.5;

const TURN = 2 * Math.PI;
const GAIN = 0.00462;
/** The dry sound's length. After it only the room rings. */
const DIVE = 0.7;
const ROOM = { decay: 1.2, high: 4200, low: 250, reflections: 640, seconds: 0.8, wet: 0.42 };
const LAST_FADE = 0.1;

type Filter = (value: number) => number;
/** Web Audio's low-pass or band-pass at a fixed frequency. */
function filter(kind: "bandpass" | "lowpass", frequency: number, q: number): Filter {
  const turn = (TURN * frequency) / PHASER_RATE;
  const cosine = Math.cos(turn);
  const width = Math.sin(turn) / (2 * q);
  const [b0, b1, b2] =
    kind === "lowpass" ? [(1 - cosine) / 2, 1 - cosine, (1 - cosine) / 2] : [width, 0, -width];
  let [in1, in2, out1, out2] = [0, 0, 0, 0];
  return (value) => {
    const out =
      (b0 * value + b1 * in1 + b2 * in2 + 2 * cosine * out1 - (1 - width) * out2) / (1 + width);
    [in1, in2, out1, out2] = [value, in1, out, out1];
    return out;
  };
}

/** The screaming tone, the boom under it and the air around it. */
function dive(): (at: number) => number {
  const next = whiteNoise(7);
  const soften = filter("lowpass", 5000, Math.SQRT1_2);
  let scream = 0;
  let boom = 0;
  let low = 0;
  let band = 0;
  return (at) => {
    if (at >= DIVE) {
      return 0;
    }
    scream += (TURN * (180 + 1900 * Math.exp(-at / 0.16))) / PHASER_RATE;
    boom += (TURN * (60 + 110 * Math.exp(-at / 0.07))) / PHASER_RATE;
    const bent = scream + 2.2 * Math.exp(-at / 0.3) * Math.sin(1.41 * scream);
    const tone = Math.tanh(1.8 * (Math.sin(bent) + 0.5 * Math.sin(scream / 2)));
    // A state-variable band-pass whose centre falls with the tone.
    const step = 2 * Math.sin((Math.PI * (500 + 3500 * Math.exp(-at / 0.15))) / PHASER_RATE);
    low += step * band;
    band += step * (Math.sqrt(3) * next() - low - band / 3);
    const value =
      tone * Math.min(1, at / 0.004) * Math.exp(-at / 0.23) +
      1.3 * Math.sin(boom) * Math.exp(-at / 0.16) +
      0.5 * band * Math.exp(-at / 0.18);
    return soften(value) * Math.min(1, at / 0.001, (DIVE - at) / 0.02);
  };
}

/** A room as single reflections at random times, each up or down, that thin out to silence. */
function room(): Filter {
  const next = whiteNoise(11);
  const { decay, high, low, reflections, seconds } = ROOM;
  const gap = (seconds * PHASER_RATE) / reflections;
  const times = new Uint16Array(reflections);
  const levels = new Float32Array(reflections);
  let energy = 0;
  for (let index = 0; index < reflections; index++) {
    times[index] = Math.floor((index + (next() + 1) / 2) * gap);
    const level = Math.exp((-6.9 * times[index]!) / PHASER_RATE / decay);
    levels[index] = next() < 0 ? -level : level;
    energy += level ** 2;
  }
  const line = new Float32Array(2 ** 15);
  const mask = line.length - 1;
  const middle = Math.sqrt(low * high);
  const colour = filter("bandpass", middle, middle / (high - low));
  let place = 0;
  return (value) => {
    line[place] = value;
    let sum = 0;
    for (let index = 0; index < reflections; index++) {
      sum += levels[index]! * line[(place - times[index]!) & mask]!;
    }
    place = (place + 1) & mask;
    return colour(sum / Math.sqrt(energy));
  };
}

/** The sound's samples, and the function that renders them up to an index. */
export function phaserSamples() {
  const samples = new Float32Array(PHASER_SECONDS * PHASER_RATE);
  const dry = dive();
  const ring = room();
  let index = 0;
  return {
    render: (end: number): void => {
      for (; index < end; index++) {
        const at = index / PHASER_RATE;
        const value = dry(at);
        const mixed = (1 - ROOM.wet) * value + ROOM.wet * ring(value);
        samples[index] = GAIN * mixed * Math.min(1, (PHASER_SECONDS - at) / LAST_FADE);
      }
    },
    samples,
  };
}
