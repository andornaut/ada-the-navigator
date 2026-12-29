import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import { RADAR_LEVEL_COUNT, radarRanges } from "../data/ranges.ts";
import { SCREEN } from "../data/screen.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { ensureDestination, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { enemyInSight } from "./game/targetMarkerProjection.ts";
import { identifiedHostileStationSites } from "./hostileStations/persistence.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { SpaceObject } from "./types.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** A flight emptied of everything but what the test adds. */
function flying(level = 1, galaxy: GalaxyNumber = 1) {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.economy.levels.radar = level;
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.objects = [];
  flight.velocity = { x: 0, y: 0 };
  return { flight, model };
}

function add(
  { flight }: ReturnType<typeof flying>,
  distance: number,
  archetype: EnemyActorKind = "fighter",
): SpaceObject & { enemy: NonNullable<SpaceObject["enemy"]> } {
  const at = { x: flight.player.x + distance, y: flight.player.y };
  const id = `contact:${flight.objects.length}`;
  const definition = enemyActorDefinition(flight.galaxy, archetype, id);
  const object = {
    ...at,
    enemy: createEnemy(definition, { archetype, id, packId: null, phase: 0 }, at),
    hp: definition.hp,
    id,
    kind: "enemy" as const,
    radius: 10,
  };
  flight.objects.push(object);
  return object;
}

const marker = (model: GameModel, id: string) =>
  model.targetMarkers(GAME_AREA).find((entry) => entry.id === id);

describe("radar enemy range", () => {
  it.each([1, 2, 3, 4, 5])("marks an unseen enemy at level %i within its range alone", (level) => {
    const game = flying(level);
    const { enemies } = radarRanges(level);
    const near = add(game, enemies);
    const far = add(game, enemies + 1);
    expect(marker(game.model, near.id)).toMatchObject({ identified: true, symbol: "enemy" });
    expect(marker(game.model, far.id)).toBeUndefined();
  });

  it("identifies nothing by its marker, and drops the marker with the range", () => {
    const game = flying(1, 5);
    const station = add(game, 900, "hostileStation");
    expect(marker(game.model, station.id)).toMatchObject({ symbol: "hostileStation" });
    const { markerActors, world } = game.flight;
    expect(markerActors?.knowledge[station.id]).toBeUndefined();
    expect(world.notables[station.id]).toBeUndefined();
    const progress = game.model.state.progress[5];
    expect(progress.markerKnowledge?.[station.id]).toBeUndefined();
    expect(identifiedHostileStationSites(progress)).toEqual([]);
    station.x += 200;
    expect(marker(game.model, station.id)).toBeUndefined();
  });

  it("marks an enemy that attacks Ada at any range until it breaks off, a wreck never", () => {
    const game = flying();
    const chaser = add(game, 2400);
    expect(marker(game.model, chaser.id)).toBeUndefined();
    chaser.enemy.engaged = true;
    expect(marker(game.model, chaser.id)).toMatchObject({ identified: true });
    chaser.enemy.returning = true;
    expect(marker(game.model, chaser.id)).toBeUndefined();
    const wreck = add(game, 500, "frigate");
    wreck.enemy.disabled = true;
    expect(marker(game.model, wreck.id)).toBeUndefined();
  });

  it("widens a required guard's range only once Ada has seen it", () => {
    const game = flying();
    const { enemies, places } = radarRanges(1);
    const guard = add(game, enemies + 1, "frigate");
    guard.routeId = "quest";
    expect(marker(game.model, guard.id)).toBeUndefined();
    game.model.markerTargetDisplayed(guard.id);
    guard.x = game.flight.player.x + places;
    expect(marker(game.model, guard.id)).toMatchObject({ symbol: "guard" });
  });

  it("puts a capital in sight by its own marker, not by its escort's attack", () => {
    const game = flying();
    const capital = add(game, 1200, "capital");
    const escort = add(game, 300);
    escort.enemy.escortOf = capital.id;
    escort.enemy.engaged = true;
    const inSight = () => enemyInSight(SCREEN, game.flight, false, capital);
    expect(inSight()).toBe(false);
    game.flight.levels.radar = 2;
    expect(inSight()).toBe(true);
  });
});

describe("radar points of interest range", () => {
  it("senses and marks a place farther out at the next level, mid-flight", () => {
    const { flight, model } = flying();
    const place = ensureDestination(CONTENT, "growers", flight);
    endArrivalGrace(flight);
    flight.player = { x: place.x - radarRanges(2).places + 5, y: place.y };
    const knowledge = () => model.state.progress[1].markerKnowledge?.growers;
    model.step(0.01, IDLE);
    expect(knowledge()).toBeUndefined();
    expect(marker(model, "growers")).toBeUndefined();
    flight.levels.radar = 2;
    model.step(0.01, IDLE);
    expect(knowledge()).toBe("sensed");
    expect(marker(model, "growers")).toMatchObject({ identified: false });
  });

  it("widens the map round everywhere flown, and counts it, without another cell flown", () => {
    const { flight, model } = flying();
    model.step(0.01, IDLE);
    const { explored } = model.state.progress[1];
    const before = model.map!;
    flight.levels.radar = RADAR_LEVEL_COUNT;
    model.step(0.01, IDLE);
    expect(model.state.progress[1].explored).toBe(explored);
    expect(model.map!.explored.length).toBeGreaterThan(before.explored.length);
    expect(model.map!.mapped).toBeGreaterThan(before.mapped);
    expect(model.state.achievements.mapped?.[1]).toBe(model.map!.mapped);
  });

  it("keeps every known place and earned map share where a narrower reveal no longer reaches", () => {
    const { flight, model } = flying(2);
    const context = flightStationContext(flight);
    const sites = worldStationsNear(context, ECONOMY, 1, 40_000, { x: 0, y: 0 });
    const far = (id: string) => sites.find((site) => site.id === id)!;
    const [known, sensed, unknown] = sites
      .filter(({ x, y }) => Math.hypot(x, y) > 12_000)
      .map(({ id }) => id);
    const outpost = ensureDestination(CONTENT, "growers", flight);
    const progress = model.state.progress[1];
    ensureStation(CONTENT, known!, flight);
    // Each place lies just inside the level 2 reveal of a point Ada flew.
    const beside = ({ x, y }: { x: number; y: number }) => ({ x: x - 2700, y });
    for (const point of [far(known!), far(sensed!), far(unknown!), outpost].map(beside)) {
      flight.player = point;
      model.step(0.01, IDLE);
    }
    progress.stations.push(known!);
    progress.known.push("growers");
    delete progress.markerKnowledge![unknown!];
    const share = model.state.achievements.mapped?.[1];
    const shown = () => model.map!.places.map(({ id }) => id);
    expect(shown()).toEqual(expect.arrayContaining([known, sensed, unknown, "growers"]));

    flight.levels.radar = 1;
    flight.player = { x: 0, y: 0 };
    model.step(0.01, IDLE);
    expect(shown()).toEqual(expect.arrayContaining([known, sensed, "growers"]));
    expect(shown()).not.toContain(unknown);
    expect(model.state.achievements.mapped?.[1]).toBe(share);
  });
});

it("gives a save without a radar level 1, and refuses one past the last", () => {
  const saved = JSON.parse(flying(3).model.save());
  expect(restoreSave(structuredClone(saved))?.flight?.levels.radar).toBe(3);
  const past = structuredClone(saved);
  past.economy.levels.radar = RADAR_LEVEL_COUNT + 1;
  expect(restoreSave(past)).toBeNull();
  delete saved.economy.levels.radar;
  delete saved.flight.levels.radar;
  const restored = restoreSave(saved)!;
  expect(restored.economy.levels.radar).toBe(1);
  expect(restored.flight?.levels.radar).toBe(1);
});
