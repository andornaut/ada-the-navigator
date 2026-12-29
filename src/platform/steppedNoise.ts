// The noise voices of art/flight-sound.md that hold -1 or 1 at random for one tick, rendered once
// each because Web Audio has neither stepped noise nor a one-pole filter. Hz and seconds.

/** A resonant band-pass whose centre glides exponentially between two frequencies. */
interface GlidingBand {
  readonly from: number;
  readonly to: number;
  /** The time constant of the glide. */
  readonly glide: number;
  readonly q: number;
}

interface SteppedNoise {
  /** Comes before the one-pole filters. */
  readonly band?: GlidingBand;
  readonly duration: number;
  readonly fadeIn: number;
  /** One-pole filters, in the order the noise passes them, before the high-pass. */
  readonly lowpass: readonly number[];
  readonly highpass?: number;
  /** The ticks begun by a time. */
  readonly ticks: (at: number) => number;
  /** The share of the gain that enters the filters at a time. */
  readonly volume: (at: number) => number;
}

/** The last stretch of a voice fades to silence over this time. */
export const FADE_OUT = 0.01;

const rock = (duration: number, rate: number): SteppedNoise => ({
  duration,
  fadeIn: 0.001,
  lowpass: [110],
  ticks: (at) => at * rate,
  volume: (at) => 1 - Math.floor((at / duration) * 15) / 15,
});

/** A whoosh: noise in a band that sweeps up as the missile flies off. */
const missile = (
  duration: number,
  swell: number,
  decay: number,
  band: GlidingBand,
): SteppedNoise => ({
  band,
  duration,
  fadeIn: 0,
  lowpass: [band.to * 2],
  ticks: (at) => at * 12000,
  volume: (at) =>
    at < swell ? Math.sin((Math.PI / 2) * (at / swell)) ** 2 : Math.exp((swell - at) / decay),
});

const hitNoise = (
  duration: number,
  rate: number,
  decay: number,
  fadeIn: number,
  lowpass: readonly number[],
): SteppedNoise => ({
  duration,
  fadeIn,
  lowpass,
  ticks: (at) => at * rate,
  volume: (at) => Math.exp(-at / decay),
});

/** One beat of a defeat, whose tick rate closes on its end exponentially. */
const blast = (duration: number, from: number, to: number): SteppedNoise => {
  const fall = duration / 4;
  return {
    duration,
    fadeIn: 0.001,
    highpass: 120,
    lowpass: [1800],
    ticks: (at) => to * at + (from - to) * fall * (1 - Math.exp(-at / fall)),
    volume: (at) => Math.exp((-3.2 * at) / duration),
  };
};

export const STEPPED_NOISES = {
  bigRock: rock(0.8, 1000),
  heavyExplosion: hitNoise(0.32, 3000, 0.07, 0.012, [300, 300]),
  heavyMissile: missile(0.95, 0.12, 0.3, { from: 110, glide: 0.43, q: 2, to: 330 }),
  largeBeat: blast(0.3, 5500, 300),
  largeBlast: blast(1.12, 5500, 300),
  mediumBeat: blast(0.3, 7000, 450),
  mediumBlast: blast(0.82, 7000, 450),
  mediumRock: rock(0.75, 1190),
  rapidExplosion: hitNoise(0.2, 3000, 0.045, 0.012, [300, 300]),
  rapidMissile: missile(0.34, 0.05, 0.1, { from: 420, glide: 0.15, q: 2.2, to: 1250 }),
  rockHit: hitNoise(0.11, 3500, 0.028, 0.01, [380, 380]),
  smallBlast: blast(0.54, 9000, 700),
  smallRock: rock(0.7, 1410),
  weaponDestroyed: hitNoise(0.3, 5000, 0.08, 0.004, [900]),
};
export type SteppedVoice = keyof typeof STEPPED_NOISES;

/** The same run of values between -1 and 1 each time, so a cue always sounds alike. */
export function whiteNoise(start = 1): () => number {
  let seed = start;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  };
}

/**
 * Renders a voice at full gain. Each call of the result fills the samples up to an index, from
 * where the last call ended.
 */
export function steppedNoise(
  samples: Float32Array,
  sampleRate: number,
  { band, duration, fadeIn, highpass, lowpass, ticks, volume }: SteppedNoise,
): (end: number) => void {
  const pole = (frequency: number) => ({
    level: 0,
    smoothing: 1 - Math.exp((-2 * Math.PI * frequency) / sampleRate),
  });
  const poles = lowpass.map(pole);
  // A high-pass is what its low-pass leaves out.
  const removed = highpass === undefined ? undefined : pole(highpass);
  // A state-variable filter, whose band output is the band-pass.
  const swept = { band: 0, low: 0 };
  const next = whiteNoise();
  let tick = -1;
  let held = 0;
  let index = 0;
  return (end) => {
    for (; index < end; index++) {
      const at = index / sampleRate;
      const now = Math.floor(ticks(at));
      if (now > tick) {
        tick = now;
        held = next() < 0 ? -1 : 1;
      }
      let value = held * volume(at);
      if (band) {
        const centre = band.to + (band.from - band.to) * Math.exp(-at / band.glide);
        const step = 2 * Math.sin((Math.PI * centre) / sampleRate);
        swept.low += step * swept.band;
        swept.band += step * (value - swept.low - swept.band / band.q);
        value = swept.band;
      }
      for (const stage of poles) {
        value = stage.level += stage.smoothing * (value - stage.level);
      }
      if (removed) {
        removed.level += removed.smoothing * (value - removed.level);
        value -= removed.level;
      }
      const rise = at < fadeIn ? at / fadeIn : 1;
      samples[index] = value * rise * Math.min(1, Math.max(0, duration - at) / FADE_OUT);
    }
  };
}
