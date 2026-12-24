/** A biquad low-pass takes its Q in decibels. */
export const lowpassQ = (ratio: number): number => 20 * Math.log10(ratio);
/** Butterworth. */
export const LOWPASS_Q = lowpassQ(0.707);

export function lowpass(
  context: BaseAudioContext,
  output: AudioNode,
  frequency: number,
): BiquadFilterNode {
  const node = context.createBiquadFilter();
  node.type = "lowpass";
  node.frequency.value = frequency;
  node.Q.value = LOWPASS_Q;
  node.connect(output);
  return node;
}

export function oscillator(
  context: BaseAudioContext,
  output: AudioNode,
  wave: OscillatorType,
  frequency: number,
  detune = 0,
): OscillatorNode {
  const node = context.createOscillator();
  node.type = wave;
  node.frequency.value = frequency;
  node.detune.value = detune;
  node.connect(output);
  return node;
}
