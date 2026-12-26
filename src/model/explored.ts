import { modulo } from "@andornaut/game-kit/runtime/numbers";

import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS, GALAXY_SIDE } from "../data/world.ts";
import { wrapCoordinate } from "./world/index.ts";

// A galaxy's explored area (gameplay/rules.md "Pause"): every point within the reveal radius of
// where Ada has flown, her radar's points of interest range (data/ranges.ts radarRanges). The
// record keeps the cells of a square grid over the whole wrapped galaxy that her flown path has
// crossed, run-length encoded; the explored area is the union of the reveal discs round those
// cells' centres. The drawn reveal and the mapped percentage sample that area at the cells'
// corners, the lattice half a cell off the flown centres, so a path along an axis covers as many
// samples as its exact band; either stays within a point of the exact area.

/** World units per cell side. */
export const EXPLORED_CELL = 250;
/** The longest move between two steps that counts as flown, not a Travel or jump. */
export const FLOWN_STEP = 1000;
/** Cells per axis of the wrapped galaxy square. */
const AXIS = GALAXY_SIDE / EXPLORED_CELL;
const CELLS = AXIS * AXIS;
const HALF = GALAXY_SIDE / 2;
/** The charting circle; the mapped percentage is the share of it explored. */
export { CHARTING_RADIUS };

/** The least distance from Ada's path within which the map keeps a place she knows. */
const KNOWN_PLACES_LEAST = 3000;
/** How far from Ada's path the map keeps an identified or sensed place, at a reveal radius. */
export function knownPlacesRadius(revealRadius: number): number {
  return Math.max(revealRadius, KNOWN_PLACES_LEAST);
}

/** An empty record: no cell flown. */
export const NO_EXPLORED = "";

/** One row of a reveal disc: its rows from the flown cell's, and its cells to the right of it. */
type KernelRow = readonly [dy: number, reach: number];

/** Each reveal radius's rows, made when first read. */
const kernels = new Map<number, readonly KernelRow[]>();

/**
 * The rows of cells whose corner samples lie within `radius` of a cell's centre: a cell's sample is
 * its corner half a cell past its centre on both axes, so a row reaches one cell farther left.
 */
function kernelOf(radius: number): readonly KernelRow[] {
  const known = kernels.get(radius);
  if (known) {
    return known;
  }
  const rows: KernelRow[] = [];
  const limit = (radius / EXPLORED_CELL) ** 2;
  const most = Math.ceil(radius / EXPLORED_CELL);
  for (let dy = -most - 1; dy <= most; dy++) {
    let reach = most;
    while (reach >= 0 && (reach + 0.5) ** 2 + (dy + 0.5) ** 2 > limit) {
      reach--;
    }
    if (reach >= 0) {
      rows.push([dy, reach]);
    }
  }
  kernels.set(radius, rows);
  return rows;
}

/** The centre of cell index `index`, in canonical world coordinates. */
function centreOf(index: number): Vec {
  return {
    x: (index % AXIS) * EXPLORED_CELL - HALF + EXPLORED_CELL / 2,
    y: Math.floor(index / AXIS) * EXPLORED_CELL - HALF + EXPLORED_CELL / 2,
  };
}

/** The sample point of cell index `index`: its far corner, wrapped into canonical coordinates. */
function sampleOf(index: number): Vec {
  return {
    x: wrapCoordinate(GALAXY_SIDE, ((index % AXIS) + 1) * EXPLORED_CELL - HALF),
    y: wrapCoordinate(GALAXY_SIDE, (Math.floor(index / AXIS) + 1) * EXPLORED_CELL - HALF),
  };
}

const axisCell = (value: number) =>
  Math.min(AXIS - 1, Math.floor((wrapCoordinate(GALAXY_SIDE, value) + HALF) / EXPLORED_CELL));

/** The cell index holding a world point. */
export function exploredCell(point: Vec): number {
  return axisCell(point.y) * AXIS + axisCell(point.x);
}

// Cells whose samples lie inside the charting circle, the percentage's whole.
const IN_CIRCLE: Uint8Array = (() => {
  const mask = new Uint8Array(CELLS);
  for (let index = 0; index < CELLS; index++) {
    const { x, y } = sampleOf(index);
    mask[index] = x * x + y * y <= CHARTING_RADIUS * CHARTING_RADIUS ? 1 : 0;
  }
  return mask;
})();
const CIRCLE_CELLS = IN_CIRCLE.reduce((sum, value) => sum + value, 0);

/** A decoded record: its flown cells. */
interface FlownRecord {
  readonly encoded: string;
  /** One byte per cell: 1 where Ada's path crossed it. */
  readonly flown: Uint8Array;
  /** The flown cells' indices, ascending: the record's runs without a scan of every cell. */
  readonly indices: readonly number[];
  /** The area last read from it: one radius's, since only a new radar level changes the radius. */
  area?: ExploredArea;
}

/** The reveal a record's flown cells cover at a radius. */
export interface ExploredArea {
  readonly radius: number;
  readonly flown: Uint8Array;
  /** One byte per cell: 1 where the cell's sample lies inside the explored area. */
  readonly covered: Uint8Array;
  /** Covered cells inside the charting circle. */
  readonly charted: number;
}

/**
 * Adds the reveal round the flown cells `cells`, ascending, to `covered`; the charted cells that
 * gains. Cells side by side in a row reveal one span per kernel row.
 */
function cover(radius: number, covered: Uint8Array, cells: readonly number[]): number {
  const kernel = kernelOf(radius);
  let charted = 0;
  for (let at = 0; at < cells.length;) {
    const first = cells[at]!;
    const row = Math.floor(first / AXIS);
    let last = first;
    while (cells[++at] === last + 1 && last + 1 < (row + 1) * AXIS) {
      last++;
    }
    for (const [dy, reach] of kernel) {
      const start = modulo(AXIS, row + dy) * AXIS;
      const end = (last % AXIS) + reach;
      for (let x = (first % AXIS) - reach - 1; x <= end; x++) {
        const cell = start + modulo(AXIS, x);
        if (!covered[cell]) {
          covered[cell] = 1;
          charted += IN_CIRCLE[cell]!;
        }
      }
    }
  }
  return charted;
}

/** The record of the flown cells `indices`, ascending: alternate unflown and flown run lengths. */
function encode(indices: readonly number[]): string {
  const runs: string[] = [];
  let at = 0;
  for (let index = 0; index < indices.length;) {
    const start = indices[index]!;
    let end = start + 1;
    while (indices[++index] === end) {
      end++;
    }
    runs.push((start - at).toString(36), (end - start).toString(36));
    at = end;
  }
  return runs.join(".");
}

/** An encoded record's runs, alternately unflown and flown, or null when it is malformed. */
function runsOf(encoded: string): number[] | null {
  if (encoded === NO_EXPLORED) {
    return [];
  }
  const runs: number[] = [];
  let at = 0;
  for (const token of encoded.split(".")) {
    if (!/^[0-9a-z]{1,6}$/.test(token)) {
      return null;
    }
    const run = parseInt(token, 36);
    // Only the first run, of unflown cells, can be empty.
    if ((run === 0 && at > 0) || at + run > CELLS) {
      return null;
    }
    runs.push(run);
    at += run;
  }
  // A record ends on a flown run: trailing unflown cells are implicit.
  return runs.length % 2 === 0 ? runs : null;
}

/** Decode an encoded record's flown cells, or null when it is malformed. */
function decode(encoded: string): { flown: Uint8Array; indices: number[] } | null {
  const runs = runsOf(encoded);
  if (!runs) {
    return null;
  }
  const flown = new Uint8Array(CELLS);
  const indices: number[] = [];
  let at = 0;
  for (let index = 0; index < runs.length; index += 2) {
    at += runs[index]!;
    const end = at + runs[index + 1]!;
    flown.fill(1, at, end);
    for (; at < end; at++) {
      indices.push(at);
    }
  }
  return { flown, indices };
}

const cache = new Map<string, FlownRecord>();
function remember(record: FlownRecord): FlownRecord {
  cache.delete(record.encoded);
  cache.set(record.encoded, record);
  // A few recent records serve the flight, its Map and a save check without decoding again.
  while (cache.size > 8) {
    cache.delete(cache.keys().next().value!);
  }
  return record;
}

/** Whether a saved explored record is well formed. */
export function validExploredRecord(value: unknown): value is string {
  return typeof value === "string" && (cache.has(value) || runsOf(value) !== null);
}

/** A record's flown cells; a malformed record reads as empty. */
function flownRecord(encoded: string): FlownRecord {
  return remember(
    cache.get(encoded) ?? {
      ...(decode(encoded) ?? { flown: new Uint8Array(CELLS), indices: [] }),
      encoded,
    },
  );
}

/** The area a record's flown cells reveal at `radius`; a malformed record reveals nothing. */
export function exploredArea(radius: number, encoded: string): ExploredArea {
  const record = flownRecord(encoded);
  if (record.area?.radius !== radius) {
    const covered = new Uint8Array(CELLS);
    const charted = cover(radius, covered, record.indices);
    record.area = { charted, covered, flown: record.flown, radius };
  }
  return record.area;
}

/**
 * The record after Ada flies from `from` to `to`: every cell the segment crosses. The caller
 * passes only a flown step, never a Travel or jump.
 */
export function recordFlownPath(encoded: string, from: Vec, to: Vec): string {
  const record = flownRecord(encoded);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (EXPLORED_CELL / 2)));
  const cells: number[] = [];
  for (let step = 0; step <= steps; step++) {
    const cell = exploredCell({ x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps });
    if (!record.flown[cell] && !cells.includes(cell)) {
      cells.push(cell);
    }
  }
  if (!cells.length) {
    return encoded;
  }
  cells.sort((a, b) => a - b);
  const flown = record.flown.slice();
  for (const cell of cells) {
    flown[cell] = 1;
  }
  const indices = mergeAscending(record.indices, cells);
  const next: FlownRecord = { encoded: encode(indices), flown, indices };
  // The area last read grows by the new cells alone.
  if (record.area) {
    const { charted, radius } = record.area;
    const covered = record.area.covered.slice();
    next.area = { charted: charted + cover(radius, covered, cells), covered, flown, radius };
  }
  return remember(next).encoded;
}

/** Two ascending index lists with no index in common, merged in ascending order. */
function mergeAscending(a: readonly number[], b: readonly number[]): number[] {
  const merged = new Array<number>(a.length + b.length);
  let i = 0;
  let j = 0;
  for (let at = 0; at < merged.length; at++) {
    merged[at] = j >= b.length || (i < a.length && a[i]! < b[j]!) ? a[i++]! : b[j++]!;
  }
  return merged;
}

/** The explored share of the charting circle, in whole percent rounded down. */
export function exploredPercent(radius: number, encoded: string): number {
  return Math.floor((100 * exploredArea(radius, encoded).charted) / CIRCLE_CELLS);
}

/**
 * Half a cell's diagonal. The record keeps only the cells the path crossed, so a point within the
 * reveal radius less this of a flown cell's centre lies within the reveal radius of the path itself.
 */
const HALF_DIAGONAL = (EXPLORED_CELL * Math.SQRT2) / 2;

// Each record's answers by point and radius: the Map asks again for the same places every frame.
const insideAnswers = new WeakMap<FlownRecord, Map<string, boolean>>();
/** Points remembered per record before its answers start afresh. */
const INSIDE_ANSWERS = 4096;

function answer(radius: number, encoded: string, point: Vec): boolean {
  const record = flownRecord(encoded);
  let answers = insideAnswers.get(record);
  if (!answers || answers.size >= INSIDE_ANSWERS) {
    answers = new Map();
    insideAnswers.set(record, answers);
  }
  const key = `${radius},${point.x},${point.y}`;
  let inside = answers.get(key);
  if (inside === undefined) {
    inside = nearFlown(radius, record, point);
    answers.set(key, inside);
  }
  return inside;
}

/** Whether a world point lies inside the explored area: within the reveal radius of a flown cell. */
export function insideExplored(radius: number, encoded: string, point: Vec): boolean {
  return answer(radius, encoded, point);
}

/**
 * Whether a world point has certainly been within the reveal radius of Ada's flown path. A point in
 * the explored area that has not may lie just past the reveal radius of the path.
 */
export function surelyExplored(radius: number, encoded: string, point: Vec): boolean {
  return answer(radius - HALF_DIAGONAL, encoded, point);
}

function nearFlown(radius: number, record: FlownRecord, point: Vec): boolean {
  const x = wrapCoordinate(GALAXY_SIDE, point.x);
  const y = wrapCoordinate(GALAXY_SIDE, point.y);
  const cx = axisCell(x);
  const cy = axisCell(y);
  const reach = Math.ceil(radius / EXPLORED_CELL) + 1;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const cell = modulo(AXIS, cy + dy) * AXIS + modulo(AXIS, cx + dx);
      if (!record.flown[cell]) {
        continue;
      }
      const centre = centreOf(cell);
      const ox = wrapCoordinate(GALAXY_SIDE, centre.x - x);
      const oy = wrapCoordinate(GALAXY_SIDE, centre.y - y);
      if (ox * ox + oy * oy <= radius * radius) {
        return true;
      }
    }
  }
  return false;
}

/** The centres of the flown cells, cached per record. */
const flownCentres = new WeakMap<FlownRecord, readonly Vec[]>();
export function exploredFlownCells(encoded: string): readonly Vec[] {
  const record = flownRecord(encoded);
  const known = flownCentres.get(record);
  if (known) {
    return known;
  }
  const list = record.indices.map((index) => centreOf(index));
  flownCentres.set(record, list);
  return list;
}

/** The covered sample points, the Map's light reveal, cached per area. */
const coveredSamples = new WeakMap<ExploredArea, readonly Vec[]>();
export function exploredCells(radius: number, encoded: string): readonly Vec[] {
  const area = exploredArea(radius, encoded);
  const known = coveredSamples.get(area);
  if (known) {
    return known;
  }
  const list: Vec[] = [];
  for (let index = 0; index < CELLS; index++) {
    if (area.covered[index]) {
      list.push(sampleOf(index));
    }
  }
  coveredSamples.set(area, list);
  return list;
}
