import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { weaponAt } from "../../data/weaponCatalog.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { relaunch, supportEntropy } from "../../testing/launch.ts";
import { rollSalvageDrop } from "../drops.ts";
import { GameModel } from "../game/gameModel.ts";
import { proceduralPoisNear } from "../proceduralPois.ts";
import type { FlightEvent, Shot, SpaceObject } from "../types.ts";
import { fireBeam } from "./beams/playerBeam.ts";
import { enemies } from "./enemyStep.ts";
import { blast, bounceShips, sceneryResolution, strike } from "./flightShared.ts";
import { hit } from "./hitResolution.ts";
import { activeBeamFlashes, activeProjectileImpacts } from "./impactFeedback.ts";
import { placeExplorationSite, recoverExplorationWreck, salvage, wreckId } from "./index.ts";
import { spawnEnemy } from "./placement.ts";

function admittedWreck() {
  const seed = 69;
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.unlocked = [1, 5];
  const progress = model.state.progress[5];
  progress.geography = { seed, sitePolicy: "seeded", version: 1 };
  model.startGalaxy(5);
  const flight = model.state.flight!;
  const beacon = progress.requiredSites!.darkBeacon!;
  const center = { x: beacon.x / 2, y: beacon.y / 2 };
  const opportunityEligibility = { jobTemplates: [], none: true, salvage: true };
  const candidate = proceduralPoisNear(
    { opportunityEligibility, worldSide: GALAXY_SIDE },
    5,
    seed,
    3000,
    center,
  ).find((site) => site.opportunity.kind === "salvage")!;
  expect(candidate).toBeDefined();
  flight.player = { x: candidate.x - CONTENT.tuning.talkRange / 2, y: candidate.y };
  const site = placeExplorationSite(CONTENT, flight, {
    admitted: {},
    canPostLead: () => false,
    inRegion: (point) => Math.hypot(point.x - candidate.x, point.y - candidate.y) < 1,
    opportunityEligibility,
    protectedSites: [],
  });
  expect(site?.id).toBe(candidate.id);
  progress.explorationSites = { [candidate.id]: { kind: "salvage", scanned: false } };
  const wreck = flight.objects.find(({ id }) => id === `${candidate.id}:salvage`)!;
  expect(wreck.enemy).toMatchObject({ archetype: "frigate", disabled: true, salvaged: false });
  return { candidate, flight, model, wreck };
}

it("keeps a real admitted wreck inert and protected on the first step after Continue", () => {
  const { candidate, model, wreck } = admittedWreck();
  const resumed = relaunch(CONTENT, model.save());
  const flight = resumed.state.flight!;
  const saved = flight.objects.find(({ id }) => id === wreck.id)!;
  expect(saved).toEqual(wreck);
  const before = structuredClone(saved);
  resumed.step(0.05, { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false });
  const events: FlightEvent[] = [];
  hit(CONTENT, 999, null, saved, flight, events);
  expect(saved).toEqual(before);
  expect(flight.objects).toContain(saved);
  expect(flight.objects.some(({ id }) => id === wreckId(saved.id))).toBe(false);
  expect(events).toEqual([]);
  expect(recoverExplorationWreck(CONTENT, flight, candidate.id)).toBeDefined();
  expect(saved.enemy?.salvaged).toBe(true);
  const retained = relaunch(CONTENT, resumed.save()).state.flight!;
  expect(retained.objects.find(({ id }) => id === saved.id)).toEqual(saved);
  expect(recoverExplorationWreck(CONTENT, retained, candidate.id)).toBeUndefined();
});

it("rejects wrong identities and preserves the exact legacy payout for the requested wreck", () => {
  const { candidate, flight, wreck } = admittedWreck();
  const legacy = structuredClone(flight);
  expect(salvage(CONTENT, legacy)).toBe(true);
  const nearer: SpaceObject = structuredClone(wreck);
  nearer.id = nearer.enemy!.id = "poi:5:999999,999999:0:salvage";
  nearer.x = flight.player.x;
  nearer.y = flight.player.y;
  flight.objects.unshift(nearer);
  const before = structuredClone(flight);
  expect(recoverExplorationWreck(CONTENT, flight, "poi:5:999999,999999:0")).toBeUndefined();
  expect(recoverExplorationWreck(CONTENT, flight, wreck.id)).toBeUndefined();
  expect(flight).toEqual(before);
  expect(recoverExplorationWreck(CONTENT, flight, candidate.id)).toBeDefined();
  expect(nearer.enemy?.salvaged).toBe(false);
  flight.objects.shift();
  expect(flight).toEqual(legacy);
  expect(recoverExplorationWreck(CONTENT, flight, candidate.id)).toBeUndefined();
  expect(flight).toEqual(legacy);
});

it("lets Ada and projectiles pass through an unrecovered exploration wreck", () => {
  const { flight, model, wreck } = admittedWreck();
  const point = { x: wreck.x, y: wreck.y };
  const before = structuredClone(wreck);
  const shot: Shot = {
    ...point,
    blast: 30,
    damage: 999,
    enemy: false,
    hitIds: [],
    id: "test-missile",
    life: 1,
    piercing: false,
    velocity: { x: 1, y: 0 },
  };
  const events: FlightEvent[] = [];
  strike(CONTENT, shot, flight, events);
  expect(shot).toMatchObject({ hitIds: [], life: 1 });
  expect(activeProjectileImpacts(flight)).toEqual([]);
  blast(CONTENT, shot.damage, shot.blast!, point, null, flight, events);
  fireBeam(
    { hit, scenery: sceneryResolution },
    CONTENT,
    flight,
    events,
    weaponAt("phaser", 1),
    { x: 1, y: 0 },
    { x: point.x - 100, y: point.y },
  );
  expect(activeBeamFlashes(flight).flatMap(({ impacts }) => impacts)).not.toContainEqual(
    expect.objectContaining({ targetId: wreck.id }),
  );
  expect(wreck).toEqual(before);
  expect(events).toEqual([]);

  flight.player = { ...point };
  expect(bounceShips(CONTENT, flight, wreck)).toBe(false);
  expect(flight.player).toEqual(point);
  const shield = flight.shield;
  model.step(0.05, { aim: { x: 0, y: 0 }, move: { x: 1, y: 0 }, use: false });
  expect(flight.shield).toBe(shield);
  expect(flight.lastShipImpact).toBeUndefined();
  expect(flight.player.x).toBeGreaterThan(point.x);
  expect(wreck).toEqual(before);
});

it("steers a powered enemy through the wreck as if the hull was absent", () => {
  const { flight, wreck } = admittedWreck();
  flight.player = { x: wreck.x, y: wreck.y + 900 };
  const peer = spawnEnemy(CONTENT, flight, "fighter", "test-peer", {
    x: wreck.x - 25,
    y: wreck.y,
  });
  const heading = { x: 1, y: 0 };
  Object.assign(peer.enemy!, {
    facing: heading,
    heading,
    home: { x: wreck.x + 250, y: wreck.y },
    velocity: { x: 70, y: 0 },
  });
  flight.objects = [peer, wreck];
  const withWreck = structuredClone(flight);
  const baseline = structuredClone(flight);
  baseline.objects.pop();
  const advance = (state: typeof flight) =>
    enemies(
      { viewportHeight: 360, viewportWidth: 720 },
      CONTENT,
      0.02,
      { x: 0, y: 0 },
      undefined,
      undefined,
      state,
      [],
      new Map(),
    );
  const start = peer.x;
  advance(baseline);
  advance(withWreck);
  expect(withWreck.objects[0]!.x).toBeGreaterThan(start);
  expect(withWreck.objects[0]).toEqual(baseline.objects[0]);
});

it("keeps a destroyed legacy site drawable and scannable after Continue", () => {
  const { candidate, flight, model, wreck } = admittedWreck();
  flight.objects = flight.objects.filter((object) => object !== wreck);
  flight.world.notables[wreck.id] = null;
  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.flight!.objects.some(({ id }) => id === wreck.id)).toBe(false);
  expect(resumed.jobScenery.landmarks).toContainEqual(
    expect.objectContaining({ charted: false, id: candidate.id, wreck: true }),
  );
  expect(resumed.useTarget).toEqual({ action: "scan", id: candidate.id });
  resumed.interact();
  expect(resumed.state.progress[5].explorationSites?.[candidate.id]).toEqual({
    kind: "salvage",
    scanned: true,
  });
  expect(resumed.drainScanOutcomes()).toEqual([
    expect.objectContaining({ source: "scan", targetId: candidate.id }),
  ]);
  // This Scan recovers no loot, so it is no salvage.
  expect(resumed.state.achievements.wrecksSalvaged).toBeUndefined();
});

it("counts a wreck toward Finders Keepers once, when Scan recovers its loot", () => {
  const { candidate, flight, model, wreck } = admittedWreck();
  model.state.dialogue = null;
  flight.player = { x: wreck.x, y: wreck.y };
  expect(model.useTarget).toEqual({ action: "scan", id: candidate.id });
  model.interact();
  expect(wreck.enemy?.salvaged).toBe(true);
  expect(model.state.achievements.wrecksSalvaged).toBe(1);
  const resumed = relaunch(CONTENT, model.save());
  resumed.interact();
  expect(resumed.state.achievements.wrecksSalvaged).toBe(1);
});

it("pays 15 to 25 Stardust, both ends reached", () => {
  const paid = Array.from(
    { length: 200 },
    (_, seed) =>
      rollSalvageDrop(ECONOMY, { id: "poi:2:0,0:0:salvage", seed }, "frigate", () => 1).stardust,
  );
  expect(Math.min(...paid)).toBe(15);
  expect(Math.max(...paid)).toBe(25);
});
