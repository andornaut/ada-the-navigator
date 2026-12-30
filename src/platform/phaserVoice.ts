// art/flight-sound.md "Phaser voice", in Hz and seconds.

/** Each sawtooth's settled pitch and its share of the gain. Close pairs beat against each other. */
const PARTIALS = [
  [220, 0.6],
  [223.5, 0.6],
  [331, 0.5],
  [442, 0.6],
  [447, 0.5],
  [664, 0.35],
] as const;
/** Every pitch starts at this share of its own and rises to it by the time constant. */
const RISE = { decay: 0.035, from: 0.72 };
const BAND = { centre: 815, q: 0.53 };
const BUZZ = { depth: 0.22, rate: 58 };
const ENVELOPE = { attack: 0.015, decay: 0.05, end: 0.65, hold: 0.3 };

/** Each side's gain, and its share of the partials' pitches and the band's centre. */
const SIDES = {
  enemy: { gain: 0.00432, pitch: 0.8 },
  player: { gain: 0.0036, pitch: 1 },
} as const;

/** A buzzing hum that rises into its pitch, holds for the beam's time and fades. */
export function playPhaser(
  context: AudioContext,
  output: AudioNode,
  at: number,
  side: keyof typeof SIDES,
  level: number,
): void {
  const { gain, pitch } = SIDES[side];
  const peak = gain * level;
  const stop = at + ENVELOPE.end;
  const envelope = context.createGain();
  // Set for a cue that starts late, as decayingGain (tones.ts) explains.
  envelope.gain.value = peak;
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(peak, at + ENVELOPE.attack);
  envelope.gain.setTargetAtTime(0, at + ENVELOPE.hold, ENVELOPE.decay);
  envelope.connect(output);

  const buzz = context.createGain();
  buzz.connect(envelope);
  const depth = context.createGain();
  depth.gain.value = BUZZ.depth;
  depth.connect(buzz.gain);
  const wobble = context.createOscillator();
  wobble.type = "sine";
  wobble.frequency.value = BUZZ.rate;
  wobble.connect(depth);
  wobble.start(at);
  wobble.stop(stop);

  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = BAND.centre * pitch;
  band.Q.value = BAND.q;
  band.connect(buzz);
  const partials = PARTIALS.map(([settled, share]) => {
    const to = settled * pitch;
    const oscillator = context.createOscillator();
    oscillator.type = "sawtooth";
    oscillator.frequency.value = to * RISE.from;
    oscillator.frequency.setValueAtTime(to * RISE.from, at);
    oscillator.frequency.setTargetAtTime(to, at, RISE.decay);
    const mix = context.createGain();
    mix.gain.value = share;
    oscillator.connect(mix).connect(band);
    oscillator.start(at);
    oscillator.stop(stop);
    return [oscillator, mix];
  });
  // Every source stops together, so one end releases them all.
  wobble.onended = () => {
    for (const node of [wobble, depth, ...partials.flat(), band, buzz, envelope]) {
      node.disconnect();
    }
  };
}
