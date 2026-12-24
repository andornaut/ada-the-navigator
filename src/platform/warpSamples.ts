// The swell and the jump of art/flight-sound.md "Warp voice", one sample at a time. Rendered here
// because building their Web Audio nodes takes longer than a frame. Hz and seconds.

/** The rate of the rendered samples, which a context of another rate resamples. */
export const WARP_RATE = 48000;

/** A value for each sample in turn, at its time. */
type Signal = (at: number) => number;

const TURN = 2 * Math.PI;
const smoothstep = (part: number) => part * part * (3 - 2 * part);
/** An exponential move from one value to another that holds at its end. */
const move =
  (from: number, to: number, seconds: number, progress: (part: number) => number): Signal =>
  (at) =>
    from * (to / from) ** progress(Math.min(1, at / seconds));

/** The cycles a varying pitch has run through before each sample. */
function cycles(): (pitch: number) => number {
  let run = 0;
  return (pitch) => {
    const before = run;
    run += pitch / WARP_RATE;
    return before;
  };
}

/** Sines at multiples of a pitch, each at its share of the gain. */
function sines(pitch: Signal, partials: readonly (readonly [number, number])[]): Signal {
  const run = cycles();
  return (at) => {
    const angle = TURN * run(pitch(at));
    let sum = 0;
    for (const [multiple, share] of partials) {
      sum += share * Math.sin(multiple * angle);
    }
    return sum;
  };
}

interface Decay {
  readonly attack: number;
  readonly decay: number;
  readonly duration: number;
  readonly gain: number;
  readonly release: number;
}
/** Rises to the gain, decays from it, and fades over the last stretch. */
const decaying =
  ({ attack, decay, duration, gain, release }: Decay): Signal =>
  (at) =>
    at >= duration
      ? 0
      : gain *
        Math.min(1, at / attack) *
        Math.exp(Math.min(0, attack - at) / decay) *
        Math.min(1, (duration - at) / release);

const FILTER = { high: 1050, low: 130, q: 1.6 };
const SECOND_TONE = 1.007;
const WAVE_POINTS = 4096;
/** One cycle of sines at 1 to 8 times the pitch, each at 1 / its number of the gain. */
const wave = Float32Array.from({ length: WAVE_POINTS + 1 }, (_, point) =>
  [1, 2, 3, 4, 5, 6, 7, 8].reduce(
    (sum, multiple) => sum + Math.sin((TURN * multiple * point) / WAVE_POINTS) / multiple,
    0,
  ),
);
function waveAt(run: number): number {
  const place = (run % 1) * WAVE_POINTS;
  const point = Math.floor(place);
  return wave[point]! + (wave[point + 1]! - wave[point]!) * (place - point);
}

interface Wow {
  readonly level: Signal;
  readonly pitch: Signal;
  /** The wobble's rate. */
  readonly rate: Signal;
  /** The part of a cycle the wobble starts at: a quarter is its high point. */
  readonly start: number;
  /** How far the wobble moves the pitch, as a share of it. */
  readonly wobble: number;
}
/** Two tones whose wobble moves both their pitch and the low-pass filter they share. */
function wow({ level, pitch, rate, start, wobble }: Wow): Signal {
  const [first, second, swung] = [cycles(), cycles(), cycles()];
  const middle = Math.sqrt(FILTER.low * FILTER.high);
  const reach = Math.sqrt(FILTER.high / FILTER.low);
  let [in1, in2, out1, out2] = [0, 0, 0, 0];
  return (at) => {
    const swing = Math.sin(TURN * (swung(rate(at)) + start));
    const now = pitch(at) * (1 + wobble * swing);
    const value = level(at) * (waveAt(first(now)) + waveAt(second(now * SECOND_TONE)));
    // Web Audio's low-pass, whose cutoff follows the wobble.
    const turn = (TURN * middle * reach ** swing) / WARP_RATE;
    const cosine = Math.cos(turn);
    const width = Math.sin(turn) / (2 * FILTER.q);
    const out =
      (((1 - cosine) / 2) * (value + 2 * in1 + in2) + 2 * cosine * out1 - (1 - width) * out2) /
      (1 + width);
    [in1, in2, out1, out2] = [value, in1, out, out1];
    return out;
  };
}

interface Echo {
  readonly apart: number;
  readonly level: number;
  readonly lowpass: number;
  readonly repeats: number;
}
/** A signal and its repeats, each the one before through a one-pole low-pass at a lower level. */
function echoing(input: Signal, { apart, level, lowpass, repeats }: Echo): Signal {
  const smoothing = 1 - Math.exp((-TURN * lowpass) / WARP_RATE);
  const delays = Array.from({ length: repeats }, () => ({
    line: new Float32Array(Math.round(apart * WARP_RATE)),
    passed: 0,
  }));
  let place = 0;
  return (at) => {
    let last = input(at);
    let sum = last;
    for (const delay of delays) {
      const before = delay.line[place]!;
      delay.line[place] = last;
      delay.passed += smoothing * (before - delay.passed);
      last = level * delay.passed;
      sum += last;
    }
    place = (place + 1) % delays[0]!.line.length;
    return sum;
  };
}

const swell = (): Signal =>
  wow({
    level: (at) => 0.0041 * Math.min(1, at / 0.06) * (0.25 + 0.75 * Math.min(1, at / 1.2) ** 1.2),
    pitch: move(58, 104, 1.25, (part) => part ** 1.2),
    rate: move(4, 8, 1.25, smoothstep),
    start: -0.25,
    wobble: 0.02,
  });

function jump(): Signal {
  const boom = sines(
    (at) => 38 + (130 - 38) * Math.exp(-at / 0.1),
    [
      [1, 1],
      [2, 0.45],
      [3, 0.25],
    ],
  );
  const boomLevel = decaying({
    attack: 0.004,
    decay: 0.42,
    duration: 1.3,
    gain: 0.0094,
    release: 0.1,
  });
  const twang = sines(
    (at) => 82 + 3718 / (1 + at / 0.012) ** 1.15,
    [
      [1, 1],
      [2.01, 0.5],
      [3.03, 0.25],
    ],
  );
  const twangLevel = decaying({
    attack: 0.001,
    decay: 0.24,
    duration: 1,
    gain: 0.0047,
    release: 0.1,
  });
  const cable = echoing((at) => twang(at) * twangLevel(at), {
    apart: 0.2,
    level: 0.4,
    lowpass: 2500,
    repeats: 3,
  });
  const sinking = echoing(
    wow({
      level: decaying({ attack: 0.01, decay: 0.6, duration: 2, gain: 0.0031, release: 0.35 }),
      pitch: move(110, 41, 1.6, (part) => smoothstep(part) ** 0.7),
      rate: move(5.5, 2.2, 1.7, (part) => part ** 0.8),
      start: 0.25,
      wobble: 0.045,
    }),
    { apart: 0.18, level: 0.3, lowpass: 1200, repeats: 2 },
  );
  return (at) => boom(at) * boomLevel(at) + cable(at) + sinking(at);
}

/**
 * The swell repeats once its moves have ended. The loop is 11 wobbles, 143 cycles of the first tone
 * and 144 of the second, so its ends meet.
 */
export const SWELL_LOOP = { end: 2.675, start: 1.3 };

const SOUNDS = {
  jump: { seconds: 2.4, signal: jump },
  swell: { seconds: SWELL_LOOP.end, signal: swell },
};

/** A sound's samples, and the function that renders them up to an index. */
export function warpSamples(sound: keyof typeof SOUNDS) {
  const { seconds, signal } = SOUNDS[sound];
  const samples = new Float32Array(Math.round(seconds * WARP_RATE));
  const next = signal();
  let index = 0;
  return {
    render: (end: number): void => {
      for (; index < end; index++) {
        samples[index] = next(index / WARP_RATE);
      }
    },
    samples,
  };
}
