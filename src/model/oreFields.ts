import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { galaxyLayout } from "./layout/index.ts";
import { fixedOreField, type OreField, oreFieldIn } from "./layout/oreFields.ts";
import {
  periodicWorldGrid,
  worldCell,
  type WorldCellContext,
  worldCellKey,
  worldCellsNear,
  wrappedDistance,
} from "./world/index.ts";
export type { OreField } from "./layout/oreFields.ts";

const distance = (context: WorldCellContext, a: Vec, b: Vec): number =>
  context.worldSide === undefined
    ? Math.hypot(a.x - b.x, a.y - b.y)
    : wrappedDistance(context.worldSide, a, b);

/** The role that marks an ordinary rock placed in an ore field. */
export const ORE_FIELD_ROLE = "ore-field";

/**
 * The ore field in one placement cell, or null. A whole layout holds the galaxy's drawn total, clear
 * of the flight start and stations; a fixed field near a station is left out where fields load, with
 * those near the hub or an arrival.
 */
export function worldOreFieldInCell(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  rawCell: Vec,
): OreField | null {
  const grid = periodicWorldGrid(context, ORE_FIELDS.cellSize);
  const cell = worldCell(grid, rawCell);
  if (context.whole) {
    return galaxyLayout(context, galaxy).oreFields().get(worldCellKey(grid, cell))?.read() ?? null;
  }
  const roll = fixedOreField(context, galaxy, grid, cell);
  return roll && oreFieldIn(grid, roll, cell);
}

const FIELD_ID = /^ore:(-?\d+),(-?\d+)$/u;

export const isOreFieldId = (id: string): boolean => FIELD_ID.test(id);

/** The id of the field an ore-field rock stands in, or null for any other object. */
export const oreFieldOfRock = ({ id, role }: { id: string; role?: string }): string | null =>
  role === ORE_FIELD_ROLE ? id.slice(0, id.lastIndexOf(":")) : null;

/** The ore field with `id`, wherever Ada is, or null. */
export function worldOreFieldById(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  id: string,
): OreField | null {
  const cell = FIELD_ID.exec(id);
  const field =
    cell && worldOreFieldInCell(context, galaxy, { x: Number(cell[1]), y: Number(cell[2]) });
  return field?.id === id ? field : null;
}

/** The radius around an ore field's centre that ordinary asteroids keep out of. */
export const ORE_FIELD_CLEAR_RADIUS = ORE_FIELDS.diameter / 2 + ORE_FIELDS.asteroidMargin;

/**
 * Whether an ordinary asteroid of `footprint` (its radius, plus its drift loop's) at a point
 * stays out of every seeded ore field's clear radius.
 */
export function worldClearOfOreFields(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  footprint: number,
  point: Vec,
): boolean {
  return (
    worldOreFieldsNear(context, galaxy, ORE_FIELD_CLEAR_RADIUS + footprint, point).length === 0
  );
}

/** Ore fields whose centres are within `radius` of a point. */
export function worldOreFieldsNear(
  context: WorldCellContext,
  galaxy: GalaxyNumber,
  radius: number,
  point: Vec,
): OreField[] {
  const grid = periodicWorldGrid(context, ORE_FIELDS.cellSize);
  const fields: OreField[] = [];
  for (const cell of worldCellsNear(grid, radius, point)) {
    const field = worldOreFieldInCell(context, galaxy, cell);
    if (field && distance(context, field, point) <= radius) {
      fields.push(field);
    }
  }
  return fields;
}

export function oreFieldInCell(galaxy: GalaxyNumber, cell: Vec): OreField | null {
  return worldOreFieldInCell({}, galaxy, cell);
}
export function clearOfOreFields(galaxy: GalaxyNumber, footprint: number, point: Vec): boolean {
  return worldClearOfOreFields({}, galaxy, footprint, point);
}
export function oreFieldsNear(galaxy: GalaxyNumber, radius: number, point: Vec): OreField[] {
  return worldOreFieldsNear({}, galaxy, radius, point);
}
