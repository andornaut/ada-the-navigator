/** art/flight-sound.md "Output level": what every sound passes on its way to the speakers. */
export const OUTPUT = { gain: 15.8, knee: 0.7 };

/** The limiter's curve spans levels to plus or minus this, where its slope has all but ended. */
const REACH = 2;
/** Odd, so that the middle point keeps silence at exactly 0. */
const POINTS = 4097;
/** Sounds that are cut short fade over this time instead, so they do not click. */
export const CUT_FADE = 0.02;
/** A cut bus is released this long after, once its fade has surely played. */
const RELEASE_MS = 200;

/** Passes a level below the knee unchanged, and bends a higher one so that none passes 1. */
export function limit(level: number): number {
  const size = Math.abs(level);
  const room = 1 - OUTPUT.knee;
  return size <= OUTPUT.knee
    ? level
    : Math.sign(level) * (OUTPUT.knee + room * Math.tanh((size - OUTPUT.knee) / room));
}

const stages = new WeakMap<AudioContext, AudioNode>();

/** The context's one way to the speakers: its gain, then the limiter. */
export function outputStage(context: AudioContext): AudioNode {
  let stage = stages.get(context);
  if (!stage) {
    const gain = context.createGain();
    // A shaper clamps its input to plus or minus 1, so its curve is read at a share of the level.
    gain.gain.value = OUTPUT.gain / REACH;
    const limiter = context.createWaveShaper();
    limiter.curve = Float32Array.from({ length: POINTS }, (_, point) =>
      limit(REACH * ((2 * point) / (POINTS - 1) - 1)),
    );
    gain.connect(limiter).connect(context.destination);
    stage = gain;
    stages.set(context, stage);
  }
  return stage;
}

/** A gain that a group of sounds shares, so that they can be cut together. */
export function outputBus(context: AudioContext): GainNode {
  const bus = context.createGain();
  bus.connect(outputStage(context));
  return bus;
}

/** Cuts what a bus plays without a click. Audio that is not running has nothing to fade. */
export function cutBus(context: AudioContext | undefined, bus: GainNode | undefined): void {
  if (!bus) {
    return;
  }
  if (!context) {
    bus.disconnect();
    return;
  }
  const at = context.currentTime;
  bus.gain.setValueAtTime(1, at);
  bus.gain.linearRampToValueAtTime(0, at + CUT_FADE);
  setTimeout(() => bus.disconnect(), RELEASE_MS);
}
