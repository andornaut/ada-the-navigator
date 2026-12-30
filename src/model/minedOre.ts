import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import { oreFieldOfRock } from "./oreFields.ts";
import type { FlightState, GalaxyProgress, MinedOreField } from "./types.ts";

// The mined rocks of Cartwheel's ore fields (gameplay/rules.md "Mined ore fields"). They stay gone
// from flight to flight until Ada has mined out enough other fields.

/** Each flight's galaxy progress, which holds the record. */
const records = new WeakMap<FlightState, Pick<GalaxyProgress, "minedOre">>();

/** Lets a flight read and keep its galaxy's record. */
export function keepMinedOre(
  progress: Pick<GalaxyProgress, "minedOre">,
  flight: FlightState,
): void {
  records.set(flight, progress);
}

const minedField = (flight: FlightState, id: string): MinedOreField | undefined =>
  records.get(flight)?.minedOre?.find((field) => field.id === id);

/** Whether Ada has mined out the field, and it has yet to refill. */
export const oreFieldExhausted = (flight: FlightState, id: string): boolean =>
  minedField(flight, id)?.exhausted === true;

/** Whether any rock of the field is mined. */
export const oreFieldTouched = (flight: FlightState, id: string): boolean =>
  minedField(flight, id) !== undefined;

/** Whether the rock at `index` of the field is mined. */
export const oreRockMined = (flight: FlightState, id: string, index: number): boolean => {
  const field = minedField(flight, id);
  return field !== undefined && (field.exhausted === true || field.rocks.includes(index));
};

/** The fields Ada has mined out that have yet to refill. */
export const exhaustedOreFields = (flight: FlightState): ReadonlySet<string> =>
  new Set(records.get(flight)?.minedOre?.flatMap(({ exhausted, id }) => (exhausted ? [id] : [])));

/**
 * Records destroyed rocks by id; other rocks are ignored. A field with no rock left standing is
 * mined out, which counts toward refilling every other field on the record.
 */
export function recordMinedOre(flight: FlightState, rockIds: readonly string[]): void {
  const progress = records.get(flight);
  if (!progress) {
    return;
  }
  const touched = new Map<string, number[]>();
  for (const rock of rockIds) {
    const [, id, index] = /^(ore:-?\d+,-?\d+):(\d+)$/u.exec(rock) ?? [];
    if (id !== undefined) {
      touched.set(id, [...(touched.get(id) ?? []), Number(index)]);
    }
  }
  for (const [id, rocks] of touched) {
    const mined = (progress.minedOre ??= []);
    let field = mined.find((other) => other.id === id);
    if (!field) {
      field = { id, others: 0, rocks: [] };
      mined.push(field);
    }
    if (field.exhausted) {
      continue;
    }
    field.others = 0;
    field.rocks = [...new Set([...field.rocks, ...rocks])].sort((a, b) => a - b);
    if (flight.objects.some((object) => object.hp > 0 && oreFieldOfRock(object) === id)) {
      continue;
    }
    field.exhausted = true;
    for (const other of mined) {
      if (other !== field) {
        other.others++;
      }
    }
    progress.minedOre = mined.filter(({ others }) => others < ORE_FIELDS.refillAfter);
  }
}

/** Whether a saved record reads. */
export function validMinedOre(value: unknown): value is MinedOreField[] {
  return (
    Array.isArray(value) &&
    new Set(value.map((field: Partial<MinedOreField> | null) => field?.id)).size === value.length &&
    value.every(
      (field: Partial<MinedOreField> | null) =>
        typeof field?.id === "string" &&
        /^ore:-?\d+,-?\d+$/u.test(field.id) &&
        Number.isInteger(field.others) &&
        field.others! >= 0 &&
        field.others! < ORE_FIELDS.refillAfter &&
        (field.exhausted === undefined || field.exhausted === true) &&
        Array.isArray(field.rocks) &&
        field.rocks.length > 0 &&
        field.rocks.every(
          (index, at, all) => Number.isInteger(index) && index >= 0 && all.indexOf(index) === at,
        ),
    )
  );
}
