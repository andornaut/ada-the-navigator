// The stones of a Scattershot pellet (art/weapons.md "Pebbles"), in logical px about its centre.

type Points = readonly (readonly [number, number])[];

/** One stone's outlines: its solid glow, the stone over it and the lit face on top. */
export interface Pebble {
  readonly face: Points;
  readonly glow: Points;
  readonly stone: Points;
}

const RADIUS = 2.3;
const GLOW = 1;
/** A stone is wider than it is tall. */
const STRETCH = [1.12, 0.92] as const;
const FACE = { share: 0.62, x: -0.4, y: -0.5 };

const round = (value: number) => Math.round(value * 1000) / 1000;

/** A stone from each corner's share of the radius, turned by an angle in degrees. */
export function pebble(corners: readonly number[], degrees: number): Pebble {
  const turn = (degrees * Math.PI) / 180;
  const outline = corners.map((share, index) => {
    const angle = (2 * Math.PI * index) / corners.length;
    const x = share * RADIUS * STRETCH[0] * Math.cos(angle);
    const y = share * RADIUS * STRETCH[1] * Math.sin(angle);
    return [x * Math.cos(turn) - y * Math.sin(turn), x * Math.sin(turn) + y * Math.cos(turn)];
  }) as [number, number][];
  const rounded = (place: (x: number, y: number) => readonly [number, number]): Points =>
    outline.map(([x, y]) => {
      const [atX, atY] = place(x, y);
      return [round(atX), round(atY)];
    });
  return {
    face: rounded((x, y) => [x * FACE.share + FACE.x, y * FACE.share + FACE.y]),
    glow: rounded((x, y) => {
      const grown = 1 + GLOW / Math.hypot(x, y);
      return [x * grown, y * grown];
    }),
    stone: rounded((x, y) => [x, y]),
  };
}

/** The stone a shot shows, the same for its whole flight. */
export const pebbleOf = <T>(stones: readonly T[], id: string): T =>
  stones[id.charCodeAt(id.length - 1) % stones.length]!;

/** A stone's size once its shot fades: it shrinks where other shots turn see-through. */
export const pebbleSize = (fade: number): number => 0.4 + 0.6 * fade;
