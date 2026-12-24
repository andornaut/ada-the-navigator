import { FADE_OUT } from "./steppedNoise.ts";

/** The fades that keep a voice from clicking. */
export const EDGES = { attack: 0.001, release: FADE_OUT };

export interface Tone {
  /** The fade in, 1 ms unless set. */
  readonly attack?: number;
  readonly decay: number;
  readonly duration: number;
  readonly from: number;
  readonly gain: number;
  /** Each sine's multiple of the pitch and its share of the gain. */
  readonly harmonics: readonly (readonly [number, number])[];
  readonly pitchDecay: number;
  /** The last fade out, 10 ms unless set. */
  readonly release?: number;
  readonly to: number;
}

/**
 * A gain that rises to its peak, decays toward a share of it by a time constant, then fades to
 * silence once `hold` has passed.
 */
export function decayingGain(
  context: AudioContext,
  output: AudioNode,
  at: number,
  peak: number,
  {
    attack,
    decay,
    floor = 0,
    hold,
    release,
  }: { attack: number; decay: number; floor?: number; hold: number; release: number },
): GainNode {
  const node = context.createGain();
  const { gain } = node;
  // WebKit starts a decay whose earlier events have passed from the parameter's own value, which
  // is 1 unless set: a cue that starts a few milliseconds late would play at full scale.
  gain.value = peak;
  gain.setValueAtTime(0, at);
  gain.linearRampToValueAtTime(peak, at + attack);
  gain.setTargetAtTime(peak * floor, at + attack, decay);
  // The fade needs a set start: the level the decay has reached.
  const reached = floor + (1 - floor) * Math.exp((attack - hold) / decay);
  gain.setValueAtTime(peak * reached, at + hold);
  gain.linearRampToValueAtTime(0, at + hold + release);
  node.connect(output);
  return node;
}

/** A falling sine with its harmonics, so small speakers still carry a low one. */
export function playTone(context: AudioContext, output: AudioNode, at: number, tone: Tone): void {
  const release = tone.release ?? EDGES.release;
  const envelope = decayingGain(context, output, at, tone.gain, {
    attack: tone.attack ?? EDGES.attack,
    decay: tone.decay,
    hold: tone.duration - release,
    release,
  });
  const partials = tone.harmonics.map(([multiple, share]) => {
    const oscillator = context.createOscillator();
    oscillator.type = "sine";
    // Set for the same reason as the envelope's own value.
    oscillator.frequency.value = tone.from * multiple;
    oscillator.frequency.setValueAtTime(tone.from * multiple, at);
    oscillator.frequency.setTargetAtTime(tone.to * multiple, at, tone.pitchDecay);
    const level = context.createGain();
    level.gain.value = share;
    oscillator.connect(level).connect(envelope);
    oscillator.start(at);
    oscillator.stop(at + tone.duration);
    return { level, oscillator };
  });
  // The partials stop together, so the first one's end releases them all.
  partials[0]!.oscillator.onended = () => {
    for (const { level, oscillator } of partials) {
      oscillator.disconnect();
      level.disconnect();
    }
    envelope.disconnect();
  };
}
