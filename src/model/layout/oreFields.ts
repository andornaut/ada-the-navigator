import { randomPick } from "@andornaut/game-kit/runtime/random";

import { ORE_FIELDS } from "../../data/galaxyFeatures.ts";
import { ORE_FIELD_LAYOUTS, oreFieldLayout } from "../../data/oreFieldLayouts.ts";
import type { GalaxyNumber, Vec } from "../../data/types.ts";
import { cellUnit } from "../../lib/index.ts";
import {
  periodicWorldGrid,
  worldCellChance,
  type WorldCellContext,
  worldCellOrigin,
  worldCellsNear,
  type WorldGrid,
  wrappedDistance,
} from "../world/index.ts";
import { drawTotal, fillCells, ownCellUnit } from "./cells.ts";
import { clearOf, type Obstacle } from "./clearance.ts";

/** One seeded ore field: its centre, rock positions and the edge point a platform guards it from. */
export interface OreField extends Vec {
  /** Where a platform stands when the field rolls one (flight.ts placeOreField). */
  platformSite: Vec;
  id: string;
  /** Each rock's asteroid shape and its start spin frame. */
  rocks: readonly (Vec & {
    asteroid: string;
    spinStart: number;
  })[];
  /** The angle its layout is turned about its centre, in radians. */
  turn: number;
  /** Recomputed from the placement cell; not stored in flight or save state. */
  variantId: string;
}

/** Reads one of a cell's rolls in [0, 1) by its salt. */
type CellRoll = (salt: number) => number;

/**
 * The centre of a placement cell's field, inside the cell's central band of side `jitter`, so that
 * fields in different cells are at least `cellSize - jitter` apart.
 */
export function oreFieldSite(grid: WorldGrid, roll: CellRoll, cell: Vec): Vec {
  const origin = worldCellOrigin(grid, cell);
  const { jitter } = ORE_FIELDS;
  const margin = (grid.pitch - jitter) / 2;
  return {
    x: origin.x + margin + roll(0x9e37) * jitter,
    y: origin.y + margin + roll(0x79b9) * jitter,
  };
}

/** The field a placement cell's rolls describe. */
export function oreFieldIn(grid: WorldGrid, roll: CellRoll, cell: Vec): OreField {
  const { count, diameter, guardGap } = ORE_FIELDS;
  const { x, y } = oreFieldSite(grid, roll, cell);
  const total = count[0] + Math.floor(roll(0x51ed) * (count[1] - count[0] + 1));
  // Art's layout for the count, turned about the field centre by the field's seed, which keeps
  // every footprint gap and the field radius.
  const turn = roll(0x2b3c) * Math.PI * 2;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const variant = randomPick(() => roll(0x8e13), ORE_FIELD_LAYOUTS.variants);
  const rocks = oreFieldLayout(variant.id, total).map((rock) => ({
    asteroid: rock.asteroid,
    spinStart: rock.frame,
    x: x + rock.position.x * cos - rock.position.y * sin,
    y: y + rock.position.x * sin + rock.position.y * cos,
  }));
  const angle = roll(0x3c6e) * Math.PI * 2;
  const reach = diameter / 2 + guardGap;
  const platformSite = { x: x + Math.cos(angle) * reach, y: y + Math.sin(angle) * reach };
  const id = `ore:${cell.x},${cell.y}`;
  return { id, platformSite, rocks, turn, variantId: variant.id, x, y };
}

const fixedDistance = (context: WorldCellContext, a: Vec, b: Vec): number =>
  context.worldSide === undefined
    ? Math.hypot(a.x - b.x, a.y - b.y)
    : wrappedDistance(context.worldSide, a, b);

/** Fixed seeds, for a layout that is not whole. */
const GALAXY_SEEDS: Readonly<Partial<Record<GalaxyNumber, number>>> = {
  1: 0x0e5e_0101,
  2: 0x0e5e_0202,
  3: 0x0e5e_0303,
};

/** The fixed field's rolls in a canonical cell, or null for a cell without one. */
export function fixedOreField(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  grid: WorldGrid,
  cell: Vec,
): ((salt: number) => number) | null {
  const seed = GALAXY_SEEDS[galaxy];
  if (seed === undefined || !ORE_FIELDS.galaxies.includes(galaxy)) {
    return null;
  }
  const roll = (salt: number) => cellUnit(seed ^ salt, cell.x, cell.y);
  const { chance, clearance, diameter } = ORE_FIELDS;
  return roll(0) < worldCellChance(grid, chance) &&
    fixedDistance(context, { x: 0, y: 0 }, oreFieldSite(grid, roll, cell)) >=
      clearance + diameter / 2
    ? roll
    : null;
}

/** The centres of the fixed ore fields within `radius` of a point. */
export function fixedOreFieldsNear(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): Vec[] {
  const grid = periodicWorldGrid(context, ORE_FIELDS.cellSize);
  return Array.from(worldCellsNear(grid, radius, point), (cell) => {
    const roll = fixedOreField(context, galaxy, grid, cell);
    return roll && oreFieldSite(grid, roll, cell);
  }).filter((site) => site !== null && fixedDistance(context, site, point) <= radius) as Vec[];
}

/** A whole layout's field: its centre, and its rocks built when first read. */
export interface PlacedOreField extends Vec {
  readonly read: () => OreField;
}

/** Sets a game's own ore fields apart from the other draws of its layout seed. */
const LAYOUT_SALT = 0x0e5e_0000;
/** Sets the roll that draws the total apart from the cells' rolls. */
const TOTAL_SALT = 0x70a1;

/** A game's own ore fields: the galaxy's drawn total, each clear of the obstacles. */
export function placeOreFields(
  worldSide: number,
  galaxy: GalaxyNumber,
  layoutSeed: number,
  standing: readonly Obstacle[],
): ReadonlyMap<string, PlacedOreField> {
  if (!ORE_FIELDS.galaxies.includes(galaxy)) {
    return new Map();
  }
  const seed = (layoutSeed ^ LAYOUT_SALT) >>> 0;
  const grid = { ...periodicWorldGrid({ worldSide }, ORE_FIELDS.cellSize), worldSide };
  return fillCells(
    grid,
    drawTotal(ORE_FIELDS.perGalaxy, seed ^ TOTAL_SALT),
    (cell) => ownCellUnit(seed, cell),
    (cell) => {
      const roll = (salt: number) => ownCellUnit(seed ^ salt, cell);
      const site = oreFieldSite(grid, roll, cell);
      let built: OreField | undefined;
      return clearOf(worldSide, standing, site)
        ? { ...site, read: () => (built ??= oreFieldIn(grid, roll, cell)) }
        : undefined;
    },
  );
}
