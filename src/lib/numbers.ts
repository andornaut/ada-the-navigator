/** `value` modulo `modulus`, with the sign of `modulus`: `-1` modulo 16 is 15. */
export function modulo(modulus: number, value: number): number {
  return ((value % modulus) + modulus) % modulus;
}

/**
 * The nearest of `count` equal headings to a direction: index `k` faces world angle
 * `k * 360 / count` degrees, and a tie rounds to the larger index.
 */
export function headingIndex(
  count: number,
  direction: { readonly x: number; readonly y: number },
): number {
  return modulo(count, Math.round(Math.atan2(direction.y, direction.x) / ((2 * Math.PI) / count)));
}
