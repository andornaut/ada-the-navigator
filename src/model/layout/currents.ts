import { CURRENTS } from "../../data/galaxyFeatures.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import {
  periodicWorldGrid,
  worldCellCenter,
  worldCellOrigin,
  type WorldGrid,
} from "../world/index.ts";
import { drawTotal, fillCells, ownCellUnit } from "./cells.ts";
import { clearOf, type Obstacle, obstaclesNear } from "./clearance.ts";

/** One seeded current: a polyline path in flow order with its width and arc lengths. */
export interface Current {
  /** Whether the current carries a debris river. */
  debris: boolean;
  id: string;
  /** Total path length. */
  length: number;
  /** Path points in flow order. */
  points: readonly Vec[];
  /** Arc length from the start to each point. */
  stations: readonly number[];
  width: number;
}

/** A wave across the cell's inner band: `along` from 0 to `span`, `lateral` its offset. */
function wavePoints(span: number, amplitude: number, halfWaves: number, phase: number): Vec[] {
  return Array.from({ length: CURRENTS.samples + 1 }, (_, index) => {
    const t = index / CURRENTS.samples;
    // The envelope keeps both ends on the band's centre line, so they open into free space.
    const envelope = Math.sin(Math.PI * t);
    return { x: t * span, y: amplitude * envelope * Math.sin(halfWaves * Math.PI * t + phase) };
  });
}

function arcLengths(points: readonly Vec[]): number[] {
  const lengths = [0];
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1]!;
    const b = points[index]!;
    lengths.push(lengths[index - 1]! + Math.hypot(b.x - a.x, b.y - a.y));
  }
  return lengths;
}

/** Reads one of a cell's rolls in [0, 1) by its salt. */
type CellRoll = (salt: number) => number;

/**
 * The current a placement cell's rolls describe, inside the cell's inner band, so that currents in
 * different cells never overlap or join. `steps` halvings bring its length to the seeded target.
 */
export function currentIn(grid: WorldGrid, steps: number, roll: CellRoll, cell: Vec): Current {
  const { length, margin, width: widths } = CURRENTS;
  const width = widths[0] + roll(0x1d2c) * (widths[1] - widths[0]);
  const span = grid.pitch - 2 * margin;
  const maxAmplitude = span / 2 - width / 2;
  const target = length[0] + roll(0x3e4f) * (Math.min(length[1], span * 2.6) - length[0]);
  const halfWaves = 1 + Math.floor(roll(0x5a6b) * 2);
  const phase = roll(0x7c8d) * Math.PI;
  // Find the amplitude whose path length meets the seeded target, within the band.
  let low = 0;
  let high = maxAmplitude;
  for (let step = 0; step < steps; step++) {
    const middle = (low + high) / 2;
    const lengths = arcLengths(wavePoints(span, middle, halfWaves, phase));
    if (lengths.at(-1)! < target) {
      low = middle;
    } else {
      high = middle;
    }
  }
  const local = wavePoints(span, low, halfWaves, phase);
  // Each cell picks one of four directions across its band, and the flow's sense.
  const turn = Math.floor(roll(0x9eaf) * 4) * (Math.PI / 2);
  const origin = worldCellOrigin(grid, cell);
  const centre = { x: origin.x + grid.pitch / 2, y: origin.y + grid.pitch / 2 };
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  let points = local.map(({ x, y }) => {
    const dx = x - span / 2;
    return { x: centre.x + dx * cos - y * sin, y: centre.y + dx * sin + y * cos };
  });
  if (roll(0xb1c2) < 0.5) {
    points = points.toReversed();
  }
  const stations = arcLengths(points);
  return {
    debris: roll(0xd3e4) < CURRENTS.debrisShare,
    id: `current:${cell.x},${cell.y}`,
    length: stations.at(-1)!,
    points,
    stations,
    width,
  };
}

/** Sets a game's own currents apart from the other draws of its layout seed. */
const LAYOUT_SALT = 0xc0_4400;
/** Sets the roll that draws the total apart from the cells' rolls. */
const TOTAL_SALT = 0x70a1;
/** Halvings that bring a path within a world unit or so of its target length. */
const STEPS = 12;

/**
 * A game's own currents: the galaxy's drawn total, each clear of the obstacles. The total and which
 * cells hold one are chosen at once; a path that no obstacle could touch is built when first read.
 */
export function placeCurrents(
  worldSide: number,
  galaxy: GalaxyNumber,
  layoutSeed: number,
  standing: readonly Obstacle[],
): ReadonlyMap<string, () => Current> {
  if (!CURRENTS.galaxies.includes(galaxy)) {
    return new Map();
  }
  const seed = (layoutSeed ^ LAYOUT_SALT) >>> 0;
  const grid = { ...periodicWorldGrid({ worldSide }, CURRENTS.cellSize), worldSide };
  const reach = Math.SQRT2 * (grid.pitch / 2 - CURRENTS.margin) + CURRENTS.width[1] / 2;
  return fillCells(
    grid,
    drawTotal(CURRENTS.perGalaxy, seed ^ TOTAL_SALT),
    (cell) => ownCellUnit(seed, cell),
    (cell) => {
      let built: Current | undefined;
      const read = () =>
        (built ??= currentIn(grid, STEPS, (salt) => ownCellUnit(seed ^ salt, cell), cell));
      const near = obstaclesNear(worldSide, standing, reach, worldCellCenter(grid, cell));
      return near.length === 0 ||
        read().points.every((point) => clearOf(worldSide, near, point, read().width / 2))
        ? read
        : undefined;
    },
  );
}
