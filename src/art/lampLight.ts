import { asRecord, isFiniteNumber } from "@andornaut/game-kit/runtime/json";

/** One mark's corners in screen px from its lamp, for its fill and its rim: x0, y0 to x3, y3. */
export interface LampMark {
  readonly fill: readonly number[];
  readonly rim: readonly number[];
}

/** The edge of a lamp's light (art/andromeda.md "Edge of the light"), in screen px. */
export interface LampLight {
  readonly fill: string;
  readonly marks: readonly LampMark[];
  readonly rim: string;
}

/** Art's marks (`lamp-light.json`, version 1) on the projected ground, or undefined for none. */
export function readLampLight(value: unknown): LampLight | undefined {
  const root = asRecord(value);
  const marks = asRecord(root?.marks);
  const numbers = [root?.radius, marks?.count, marks?.edge, marks?.halfLength, marks?.halfWidth];
  if (
    root?.version !== 1 ||
    !marks ||
    typeof marks.fill !== "string" ||
    typeof marks.rim !== "string" ||
    !numbers.every(isFiniteNumber)
  ) {
    return undefined;
  }
  const [radius, count, edge, halfLength, halfWidth] = numbers as [
    number,
    number,
    number,
    number,
    number,
  ];
  const corners = (angle: number, grow: number) =>
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].flatMap(([along, across]) => {
      const out = radius + across! * (halfWidth + grow);
      const side = along! * (halfLength + grow);
      const x = Math.cos(angle) * out - Math.sin(angle) * side;
      const y = Math.sin(angle) * out + Math.cos(angle) * side;
      return [x - y, (x + y) / 2];
    });
  return {
    fill: marks.fill,
    marks: Array.from({ length: count }, (_, index) => {
      const angle = (2 * Math.PI * (index + 0.5)) / count;
      return { fill: corners(angle, 0), rim: corners(angle, edge) };
    }),
    rim: marks.rim,
  };
}
