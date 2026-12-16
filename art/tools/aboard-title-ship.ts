/** The title ship inputs used to compute the hull and plume bounds on aboard pages. */
export function aboardTitleShip({
  frame,
  jetSpeed,
  jetLengthScale,
  jetMouths,
}: {
  frame: number;
  jetSpeed: number;
  jetLengthScale: number;
  jetMouths: unknown;
}) {
  return { frame, jetSpeed, jetLengthScale, jetMouths };
}
