import { modulo } from "@andornaut/game-kit/runtime/numbers";

import { TARGET_MARKER_RANGE } from "../data/targetMarkers.ts";
import type { Vec } from "../data/types.ts";
import { CHARTING_RADIUS, GALAXY_SIDE } from "../data/world.ts";
import { wrapCoordinate } from "./world/index.ts";

// A galaxy's explored area (gameplay/rules.md "Pause"): every point within the reveal radius of
// where Ada has flown. The record keeps the cells of a square grid over the whole wrapped galaxy
// that her flown path has crossed, run-length encoded; the explored area is the union of the
// reveal discs round those cells' centres. The drawn reveal and the mapped percentage sample that
// area at the cells' corners, the lattice half a cell off the flown centres, so a path along an
// axis covers as many samples as its exact band; either stays within a point of the exact area.

/** World units per cell side. */
export const EXPLORED_CELL = 250;
/** The longest move between two steps that counts as flown, not a Travel or jump. */
export const FLOWN_STEP = 1000;
/** The reveal radius: the shared sensing and marker range. */
export const EXPLORED_RADIUS = TARGET_MARKER_RANGE;
/** Cells per axis of the wrapped galaxy square. */
const AXIS = GALAXY_SIDE / EXPLORED_CELL;
const CELLS = AXIS * AXIS;
const HALF = GALAXY_SIDE / 2;
/** The charting circle; the mapped percentage is the share of it explored. */
export { CHARTING_RADIUS };

/** An empty record: no cell flown. */
export const NO_EXPLORED = "";

// Cell offsets whose corner samples lie within the reveal radius of a cell's centre: a cell's
// sample is its corner half a cell past its centre on both axes.
const REACH = Math.ceil(EXPLORED_RADIUS / EXPLORED_CELL);
const KERNEL: readonly (readonly [number, number])[] = (() => {
  const offsets: [number, number][] = [];
  const limit = (EXPLORED_RADIUS / EXPLORED_CELL) ** 2;
  for (let dy = -REACH - 1; dy <= REACH; dy++) {
    for (let dx = -REACH - 1; dx <= REACH; dx++) {
      if ((dx + 0.5) ** 2 + (dy + 0.5) ** 2 <= limit) {
        offsets.push([dx, dy]);
      }
    }
  }
  return offsets;
})();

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

/** A decoded record: its flown cells and the reveal they cover. */
export interface ExploredArea {
  readonly encoded: string;
  /** One byte per cell: 1 where Ada's path crossed it. */
  readonly flown: Uint8Array;
  /** The flown cells' indices, ascending: the record's runs without a scan of every cell. */
  readonly indices: readonly number[];
  /** One byte per cell: 1 where the cell's sample lies inside the explored area. */
  readonly covered: Uint8Array;
  /** Covered cells inside the charting circle. */
  readonly charted: number;
}

function cover(area: { covered: Uint8Array; charted: number }, index: number): number {
  const cx = index % AXIS;
  const cy = Math.floor(index / AXIS);
  let charted = area.charted;
  for (const [dx, dy] of KERNEL) {
    const cell = modulo(AXIS, cy + dy) * AXIS + modulo(AXIS, cx + dx);
    if (!area.covered[cell]) {
      area.covered[cell] = 1;
      charted += IN_CIRCLE[cell]!;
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

const cache = new Map<string, ExploredArea>();
function remember(area: ExploredArea): ExploredArea {
  cache.delete(area.encoded);
  cache.set(area.encoded, area);
  // A few recent records serve the flight, its Map and a save check without decoding again.
  while (cache.size > 8) {
    cache.delete(cache.keys().next().value!);
  }
  return area;
}

/** Whether a saved explored record is well formed. */
export function validExploredRecord(value: unknown): value is string {
  return typeof value === "string" && (cache.has(value) || runsOf(value) !== null);
}

/** The decoded area of a record; a malformed record reads as empty. */
export function exploredArea(encoded: string): ExploredArea {
  const known = cache.get(encoded);
  if (known) {
    return remember(known);
  }
  const { flown, indices } = decode(encoded) ?? { flown: new Uint8Array(CELLS), indices: [] };
  const area = { charted: 0, covered: new Uint8Array(CELLS), encoded, flown, indices };
  for (const index of indices) {
    area.charted = cover(area, index);
  }
  return remember(area);
}

/**
 * The record after Ada flies from `from` to `to`: every cell the segment crosses. The caller
 * passes only a flown step, never a Travel or jump.
 */
export function recordFlownPath(encoded: string, from: Vec, to: Vec): string {
  const area = exploredArea(encoded);
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (EXPLORED_CELL / 2)));
  const cells: number[] = [];
  for (let step = 0; step <= steps; step++) {
    const cell = exploredCell({ x: from.x + (dx * step) / steps, y: from.y + (dy * step) / steps });
    if (!area.flown[cell] && !cells.includes(cell)) {
      cells.push(cell);
    }
  }
  if (!cells.length) {
    return encoded;
  }
  const next = {
    charted: area.charted,
    covered: area.covered.slice(),
    encoded: "",
    flown: area.flown.slice(),
    indices: mergeAscending(
      area.indices,
      cells.sort((a, b) => a - b),
    ),
  };
  for (const cell of cells) {
    next.flown[cell] = 1;
    next.charted = cover(next, cell);
  }
  next.encoded = encode(next.indices);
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
export function exploredPercent(encoded: string): number {
  return Math.floor((100 * exploredArea(encoded).charted) / CIRCLE_CELLS);
}

/**
 * The reveal radius less half a cell's diagonal. The record keeps only the cells the path crossed,
 * so a point this close to a flown cell's centre lies within the reveal radius of the path itself.
 */
export const EXACT_RADIUS = EXPLORED_RADIUS - (EXPLORED_CELL * Math.SQRT2) / 2;

// Each area's answers by point and radius: the Map asks again for the same places every frame.
const insideAnswers = new WeakMap<ExploredArea, Map<string, boolean>>();
/** Points remembered per area before its answers start afresh. */
const INSIDE_ANSWERS = 4096;

function answer(encoded: string, point: Vec, radius: number): boolean {
  const area = exploredArea(encoded);
  let answers = insideAnswers.get(area);
  if (!answers || answers.size >= INSIDE_ANSWERS) {
    answers = new Map();
    insideAnswers.set(area, answers);
  }
  const key = `${radius},${point.x},${point.y}`;
  let inside = answers.get(key);
  if (inside === undefined) {
    inside = insideArea(area, point, radius);
    answers.set(key, inside);
  }
  return inside;
}

/** Whether a world point lies inside the explored area: within the reveal radius of a flown cell. */
export function insideExplored(encoded: string, point: Vec): boolean {
  return answer(encoded, point, EXPLORED_RADIUS);
}

/**
 * Whether a world point has certainly been within the reveal radius of Ada's flown path: within
 * EXACT_RADIUS of a flown cell's centre. A point in the explored area beyond that may lie just
 * past the reveal radius of the path.
 */
export function surelyExplored(encoded: string, point: Vec): boolean {
  return answer(encoded, point, EXACT_RADIUS);
}

function insideArea(area: ExploredArea, point: Vec, radius: number): boolean {
  const x = wrapCoordinate(GALAXY_SIDE, point.x);
  const y = wrapCoordinate(GALAXY_SIDE, point.y);
  const cx = axisCell(x);
  const cy = axisCell(y);
  const reach = REACH + 1;
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      const cell = modulo(AXIS, cy + dy) * AXIS + modulo(AXIS, cx + dx);
      if (!area.flown[cell]) {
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
const flownCentres = new WeakMap<ExploredArea, readonly Vec[]>();
export function exploredFlownCells(encoded: string): readonly Vec[] {
  const area = exploredArea(encoded);
  const known = flownCentres.get(area);
  if (known) {
    return known;
  }
  const list = area.indices.map((index) => centreOf(index));
  flownCentres.set(area, list);
  return list;
}

/** The covered sample points, the Map's light reveal, cached per record. */
const coveredSamples = new WeakMap<ExploredArea, readonly Vec[]>();
export function exploredCells(encoded: string): readonly Vec[] {
  const area = exploredArea(encoded);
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
