import { expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog, enemyDefinition } from "../data/enemyCatalog.ts";
import { ORE_FIELDS } from "../data/galaxyFeatures.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import {
  CARTWHEEL_CLAIM_SEARCH_RADIUS,
  selectCartwheelClaimField,
} from "./cartwheel/claim/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { ORE_FIELD_ROLE, type OreField, worldOreFieldsNear } from "./oreFields.ts";
import { readRequiredRolePlan } from "./requiredRolePlans.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import { worldDistance } from "./world/index.ts";

function launchCartwheel(hubPoint?: { x: number; y: number }) {
  const seeds = [173, 301];
  const model = onFixedLayouts(new GameModel(CONTENT, () => seeds.shift()!, SAVE_RESTORE));
  model.state.unlocked = [1, 3, 4, 5, 2];
  model.state.prologueSeen = true;
  model.state.progress[2].opened = true;
  if (hubPoint) {
    model.state.progress[2].requiredSites = { hub: hubPoint };
  }
  model.startGalaxy(2);
  const flight = model.state.flight!;
  const hub = readRequiredRolePlan(flight, "hub")!.site;
  const definition = enemyDefinition(2, "capital");
  const hullRadius = enemyCatalog.capital.sizeRatio * CONTENT.tuning.flight.shipRadius;
  const context = {
    ...flightStationContext(flight),
    arrivals: flight.arrivals ?? [],
    canPlace: () => true,
    combatClearance: definition.perception + definition.pursuit.homeRadius + hullRadius,
    flightStart: { ...flight.player },
    hub,
    order: (fields: readonly OreField[]) => fields,
  };
  return { context, flight, model };
}

it("selects a seeded field that ordinary flight populates while leaving the hub guarded", () => {
  // A retained hub site with a real gap in the smaller chart's seeded ore grid.
  const { context, flight, model } = launchCartwheel({ x: -4975, y: -12010 });
  const before = model.save();
  const field = selectCartwheelClaimField(context)!;
  expect(field).not.toBeNull();
  expect(worldOreFieldsNear(context, 2, 3000, context.hub)).toEqual([]);
  expect(worldOreFieldsNear(context, 2, CARTWHEEL_CLAIM_SEARCH_RADIUS, context.hub)).toContainEqual(
    field,
  );
  expect(selectCartwheelClaimField(context)).toEqual(field);
  expect(model.save()).toBe(before);

  const clearance = ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2;
  expect(worldDistance(context, context.hub, field)).toBeGreaterThanOrEqual(clearance);
  expect(worldStationsNear(context, ECONOMY, 2, clearance, field)).toEqual([]);

  flight.player = { x: field.x, y: field.y };
  model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
  expect(
    flight.objects.some(({ id, role }) => id.startsWith(`${field.id}:`) && role === ORE_FIELD_ROLE),
  ).toBe(true);
  expect(stationPopulationObjects(flight).filter(({ id }) => id === "route:hub")).toHaveLength(1);
  expect(model.state.progress[2].known).not.toContain("hub");
});

it("skips fields that fail formation fit or are too close to a jump arrival", () => {
  const { context } = launchCartwheel();
  const first = selectCartwheelClaimField(context)!;
  expect(first).not.toBeNull();
  const rejected = selectCartwheelClaimField({
    ...context,
    canPlace: ({ id }) => id !== first.id,
  });
  const arrival = selectCartwheelClaimField({
    ...context,
    arrivals: [first],
  });
  expect(rejected).not.toBeNull();
  expect(rejected?.id).not.toBe(first.id);
  expect(arrival).toEqual(rejected);
  expect(worldDistance(context, first, arrival!)).toBeGreaterThanOrEqual(
    ORE_FIELDS.clearance + ORE_FIELDS.diameter / 2,
  );
  expect(selectCartwheelClaimField({ ...context, canPlace: () => false })).toBeNull();
});

it("takes a field between 7500 and 12000 from the hub when no nearer one fits", () => {
  const { context } = launchCartwheel();
  const away = (field: { x: number; y: number }) => worldDistance(context, context.hub, field);
  const field = selectCartwheelClaimField({ ...context, canPlace: (near) => away(near) > 7500 })!;
  expect(field).not.toBeNull();
  expect(away(field)).toBeLessThanOrEqual(12_000);
});

it("refuses selection when every field in the search range overlaps the required approach clearance", () => {
  const { context } = launchCartwheel();
  const canPlace = () => {
    throw new Error("The formation check must only receive clear candidates");
  };
  expect(
    selectCartwheelClaimField({
      ...context,
      canPlace,
      combatClearance: CARTWHEEL_CLAIM_SEARCH_RADIUS + 1,
    }),
  ).toBeNull();
});
