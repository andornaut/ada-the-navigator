import { CARTWHEEL_FIELD_LABELS } from "../../../data/capitalBosses.ts";
import { ORE_FIELDS } from "../../../data/galaxyFeatures.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import { holdingFields, oreFieldClear } from "../../flight/index.ts";
import { oreFieldExhausted } from "../../minedOre.ts";
import {
  isOreFieldId,
  type OreField,
  oreFieldOfRock,
  worldOreFieldById,
  worldOreFieldsNear,
} from "../../oreFields.ts";
import { HUB_STATION } from "../../stations/index.ts";
import type { FlightState, GalaxyProgress } from "../../types.ts";
import {
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellKey,
  worldDistance,
} from "../../world/index.ts";

/** Whether a field loads where it is: clear of the hub, the stations and the jump arrivals. */
function fieldLoads(field: OreField, flight: FlightState): boolean {
  const hub = flight.world.notables[HUB_STATION];
  return (
    !(
      hub &&
      worldDistance(flightWorldContext(flight), hub, field) <
        ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2
    ) && oreFieldClear(field, flight)
  );
}

/** Whether a field is a place of its own: it loads where it is and Captain Claim does not hold it. */
function openField(field: OreField, flight: FlightState, progress: GalaxyProgress): boolean {
  const { claim } = progress;
  return (
    !(claim && claim.phase !== "resolved" && claim.fieldId === field.id) &&
    fieldLoads(field, flight)
  );
}

/**
 * The ore fields within `radius` of Ada to draw scenery round, the one Captain Claim holds too, and
 * the holding points.
 */
export function drawnOreFields(flight: FlightState, radius: number): OreField[] {
  const world = flightWorldContext(flight);
  return [
    ...worldOreFieldsNear(world, flight.galaxy, radius, flight.player).filter((field) =>
      fieldLoads(field, flight),
    ),
    ...holdingFields(flight).filter(
      (field) => worldDistance(world, field, flight.player) <= radius,
    ),
  ];
}

/** The ore field with `id`, a point of interest (gameplay/rules.md "Ore field labels"). */
export function oreFieldPlace(
  flight: FlightState,
  progress: GalaxyProgress,
  id: string,
): OreField | undefined {
  const field = isOreFieldId(id)
    ? worldOreFieldById(flightWorldContext(flight), flight.galaxy, id)
    : null;
  return field && openField(field, flight, progress) ? field : undefined;
}

/** The ore fields within `radius` of Ada that `unknown` admits. */
export function oreFieldPlacesNear(
  flight: FlightState,
  progress: GalaxyProgress,
  radius: number,
  unknown: (id: string) => boolean,
): OreField[] {
  return worldOreFieldsNear(
    flightWorldContext(flight),
    flight.galaxy,
    radius,
    flight.player,
  ).filter((field) => unknown(field.id) && openField(field, flight, progress));
}

/** Whether a rock of the field stands. */
export const oreFieldHasRock = (flight: FlightState, id: string): boolean =>
  flight.objects.some((object) => object.hp > 0 && oreFieldOfRock(object) === id);

/** Whether a field is mined out: on the record until it refills, or loaded with no rock left. */
export function oreFieldMinedOut(
  content: GameContent,
  flight: FlightState,
  field: Vec & { readonly id: string },
): boolean {
  if (oreFieldExhausted(flight, field.id)) {
    return true;
  }
  const grid = periodicWorldGrid(flightWorldContext(flight), content.tuning.chunkSize);
  return (
    flight.chunks.includes(worldCellKey(grid, worldCellAt(grid, field))) &&
    !oreFieldHasRock(flight, field.id)
  );
}

/** A field's label on the Local Map and its pin (gameplay/rules.md "Ore field labels"). */
export const oreFieldLabel = (minedOut: boolean): string =>
  minedOut ? CARTWHEEL_FIELD_LABELS.minedOut : CARTWHEEL_FIELD_LABELS.open;
