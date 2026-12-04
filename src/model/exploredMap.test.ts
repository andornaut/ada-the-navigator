import { describe, expect, it } from "vitest";

import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { playOpening, supportEntropy } from "../testing/launch.ts";
import { EXPLORED_RADIUS, insideExplored } from "./explored.ts";
import { ensureDestination } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { CHARTING_RADIUS } from "./map.ts";
import { stardustPickupReach } from "./pickupBody.ts";
import { discoveryStardustId } from "./stardustPlacement.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

// A first Sunflower flight with nothing discovered, its opening read.
function flying() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  playOpening(model);
  const flight = model.state.flight!;
  model.state.dialogue = null;
  flight.velocity = { x: 0, y: 0 };
  return { flight, model };
}

describe("the explored area on the local map", () => {
  it("grows only where Ada flies: a Travel or jump adds nothing on the way", () => {
    const { flight, model } = flying();
    model.step(0.05, IDLE);
    const start = model.state.progress[1].explored;
    expect(insideExplored(start, { x: 0, y: EXPLORED_RADIUS - 100 })).toBe(true);
    expect(insideExplored(start, { x: 0, y: EXPLORED_RADIUS + 400 })).toBe(false);
    const mapped = model.map!.mapped;
    // The disc round the start is its share of the charting circle, within a point.
    expect(Math.abs(mapped - 100 * (EXPLORED_RADIUS / CHARTING_RADIUS) ** 2)).toBeLessThanOrEqual(
      1,
    );
    // A jump far along x, then a step there.
    flight.player = { x: 40000, y: 0 };
    model.step(0.05, IDLE);
    const after = model.state.progress[1].explored;
    expect(insideExplored(after, { x: 20000, y: 0 })).toBe(false);
    expect(insideExplored(after, { x: 40000, y: EXPLORED_RADIUS - 100 })).toBe(true);
    // Flying on adds the path flown.
    for (let step = 0; step < 20; step++) {
      flight.player = { x: 40000 + step * 300, y: 0 };
      flight.velocity = { x: 0, y: 0 };
      model.step(0.01, IDLE);
    }
    expect(
      insideExplored(model.state.progress[1].explored, { x: 45700, y: EXPLORED_RADIUS - 500 }),
    ).toBe(true);
    // Beyond the charting circle, the flight adds nothing to the percent.
    expect(model.map!.mapped).toBe(mapped);
  });

  it("shows every station inside the explored area as an unknown place, and none outside it", () => {
    const { flight, model } = flying();
    model.step(0.05, IDLE);
    const explored = model.state.progress[1].explored;
    const map = model.map!;
    const near = worldStationsNear(flightStationContext(flight), ECONOMY, 1, CHARTING_RADIUS, {
      x: 0,
      y: 0,
    });
    const inside = near.filter((site) => insideExplored(explored, site));
    const outside = near.filter((site) => !insideExplored(explored, site));
    expect(outside.length).toBeGreaterThan(0);
    for (const site of inside) {
      expect(
        map.places.find(({ id }) => id === site.id),
        site.id,
      ).toMatchObject({
        identified: false,
        kind: "station",
        label: "",
        travel: false,
      });
    }
    for (const site of outside) {
      expect(
        map.places.some(({ id }) => id === site.id),
        site.id,
      ).toBe(false);
    }
  });

  it("senses a place that comes into range, maps it as unknown, and names it once seen", () => {
    const { flight, model } = flying();
    const growers = ensureDestination(CONTENT, "growers", flight);
    // Within range of Ada but off the game area.
    flight.player = { x: growers.x - 3000, y: growers.y };
    model.step(0.05, IDLE);
    expect(model.state.progress[1].markerKnowledge?.growers).toBe("sensed");
    expect(model.map!.places.find(({ id }) => id === "growers")).toMatchObject({
      identified: false,
      label: "",
      symbol: "growers",
      travel: false,
    });
    model.markerTargetDisplayed("growers");
    expect(model.state.progress[1].markerKnowledge?.growers).toBe("identified");
    expect(model.map!.places.find(({ id }) => id === "growers")).toMatchObject({
      identified: true,
      symbol: "growers",
      travel: true,
    });
    expect(model.map!.places.find(({ id }) => id === "growers")!.label).not.toBe("");
  });

  it("leaves a place beyond the reveal radius off the map and unsensed", () => {
    const { flight, model } = flying();
    const growers = ensureDestination(CONTENT, "growers", flight);
    flight.player = { x: growers.x - EXPLORED_RADIUS - 600, y: growers.y };
    model.step(0.05, IDLE);
    expect(model.state.progress[1].markerKnowledge?.growers).toBeUndefined();
    expect(model.map!.places.some(({ id }) => id === "growers")).toBe(false);
  });

  it("shows Andromeda's hidden relay on the fog once its story line adds it to the map", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 2, 3, 4, 5];
    model.startGalaxy(5);
    playOpening(model);
    model.state.dialogue = null;
    const progress = model.state.progress[5];
    const relay = { x: 60000, y: 4000 };
    progress.redact = {
      outcome: "defeated",
      phase: "resolved",
      relay,
      site: { x: 60000, y: 4800 },
    } as NonNullable<typeof progress.redact>;
    expect(model.map!.places.some(({ id }) => id === ANDROMEDA_REDACT.relayId)).toBe(false);
    progress.known.push(ANDROMEDA_REDACT.relayId);
    expect(insideExplored(progress.explored, relay)).toBe(false);
    expect(model.map!.places.find(({ id }) => id === ANDROMEDA_REDACT.relayId)).toMatchObject({
      identified: true,
      label: ANDROMEDA_REDACT.relayLabel,
      travel: true,
      ...relay,
    });
  });

  it("maps a sensed discovery cache only once Ada has seen it, until it is collected", () => {
    const { flight, model } = flying();
    model.step(0.05, IDLE);
    const group = "chunk:5,0:1";
    const cache = {
      amount: ECONOMY.discoveryStardust,
      hp: 1,
      id: discoveryStardustId(group, 0),
      kind: "pickup",
      radius: stardustPickupReach(ECONOMY.stardustPickupRadius, ECONOMY.discoveryStardust),
      role: "stardust",
      x: flight.player.x + 600,
      y: flight.player.y,
    } as const;
    flight.objects.push({ ...cache });
    model.step(0.05, IDLE);
    const marker = () =>
      model
        .targetMarkers({ height: 360, width: 720, x: 0, y: 0 })
        .find(({ id }) => id === cache.id);
    // Sensed: an edge marker, but no `?` chip on the map.
    expect(marker()).toMatchObject({ category: "discovery", item: "stardust" });
    const entry = () => model.map!.places.find(({ id }) => id === cache.id);
    expect(entry()).toBeUndefined();
    model.discoveryCacheDisplayed(group);
    expect(entry()).toMatchObject({
      identified: true,
      kind: "cache",
      label: CONTENT.labels.mapStardustCache,
      symbol: "stardust",
      travel: false,
    });
    flight.objects = flight.objects.filter(({ id }) => id !== cache.id);
    expect(entry()).toBeUndefined();
  });
});
