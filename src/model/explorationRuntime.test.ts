import { randomStream } from "@andornaut/game-kit/runtime/random";
import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { JOB_TUNING } from "../data/jobs.ts";
import type { Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { seedLaunches, supportEntropy } from "../testing/launchSeeds.ts";
import { stationJobsRows } from "../ui/station/index.ts";
import { createEnemy } from "./ai/index.ts";
import { ROUTE_OPPORTUNITY_SECONDS } from "./explorationPacing.ts";
import { ensureDestinationAt, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { jobHostiles, postExplorationLead, rerollBoards } from "./jobs.ts";
import { proceduralPoisNear } from "./proceduralPois.ts";
import { scanOutcomeLines } from "./scanOutcomeSpeech.ts";
import { flightStationContext, type StationSite, worldStationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import {
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellKey,
  worldDistance,
} from "./world/index.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const pilot = { ...idle, move: { x: 1, y: 0 }, throttle: 0.25 };

function fixture(kind: "salvage") {
  const admitted = approach(kind, 69)!;
  expect(admitted).toBeDefined();
  expect(admitted.progress.explorationSites?.[admitted.candidate.id]).toEqual({
    kind,
    scanned: false,
  });
  return admitted;
}

/**
 * Pilots fresh flight toward the nearest site of a kind in a seeded galaxy, or returns undefined
 * when none lies near the galaxy's dark beacon route.
 */
function approach(kind: "none" | "salvage", seed: number) {
  const world = { worldSide: GALAXY_SIDE };
  const galaxy = kind === "none" ? 1 : 5;
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  const progress = model.state.progress[galaxy];
  progress.geography = { seed, sitePolicy: "seeded", version: 1 };
  model.state.prologueSeen = true;
  model.state.unlocked = [1, 5];
  model.startGalaxy(galaxy);
  const flight = model.state.flight!;
  expect(flight.topology?.side).toBe(GALAXY_SIDE);
  const beacon = progress.requiredSites?.darkBeacon;
  const center = beacon ? { x: beacon.x / 2, y: beacon.y / 2 } : { x: 0, y: 0 };
  const candidate = proceduralPoisNear(
    { ...world, opportunityEligibility: { jobTemplates: [], none: true, salvage: true } },
    galaxy,
    seed,
    3000,
    center,
  ).find((site) => site.opportunity.kind === kind);
  if (!candidate) {
    return undefined;
  }
  const approach = { x: candidate.x - CONTENT.tuning.talkRange * 2, y: candidate.y };
  const length = Math.hypot(center.x - approach.x, center.y - approach.y);
  const inward = Math.min(1, (CONTENT.tuning.chunkSize * 1.6) / length);
  flight.player = {
    x: approach.x + (center.x - approach.x) * inward,
    y: approach.y + (center.y - approach.y) * inward,
  };
  const grid = periodicWorldGrid(flightWorldContext(flight), CONTENT.tuning.chunkSize);
  flight.freshChunk = null;
  flight.exploration = {
    pacing: { freshSeconds: ROUTE_OPPORTUNITY_SECONDS - 0.001, nextOpportunity: 0 },
    renewals: {},
    version: 1,
  };
  // The fixture supplies a real near-threshold saved ledger. Content admission comes from step.
  model.step(0.01, idle);
  expect(progress.explorationSites).toBeUndefined();
  expect(flight.exploration.pacing?.freshSeconds).toBe(ROUTE_OPPORTUNITY_SECONDS - 0.001);
  model.step(0.01, pilot);
  expect(flight.exploration.pacing?.freshSeconds).toBe(ROUTE_OPPORTUNITY_SECONDS - 0.001);
  flight.freshChunk = worldCellKey(grid, worldCellAt(grid, flight.player));
  model.step(0.01, pilot);
  expect(progress.explorationSites).toBeUndefined();
  flight.player = approach;
  flight.freshChunk = worldCellKey(grid, worldCellAt(grid, flight.player));
  model.step(0.01, pilot);
  return { candidate, flight, model, progress };
}

it("places no site on a None draw and resets the site counter", () => {
  const { candidate, flight, model, progress } = approach("none", 58)!;
  expect(candidate.opportunity).toEqual({ kind: "none" });
  expect(flight.exploration?.pacing).toEqual({ freshSeconds: 0, nextOpportunity: 1 });
  expect(progress.explorationSites).toBeUndefined();
  expect(model.map!.places.some(({ id }) => id === candidate.id)).toBe(false);
});

it("admits an optional Scan from fresh piloting and retains its exact map identity without survey credit", () => {
  const { candidate, flight, model, progress } = fixture("salvage");
  expect(flight.exploration?.pacing).toEqual({ freshSeconds: 0, nextOpportunity: 1 });
  // Inside the explored area before Scan, the site shows as an unknown place with no Travel.
  expect(model.map!.places.find(({ id }) => id === candidate.id)).toMatchObject({
    identified: false,
    travel: false,
  });
  model.state.economy.stardust = 50;
  const departure = { ...flight.player };
  expect(model.canTeleport(candidate.id)).toBe(false);
  expect(model.teleport(candidate.id)).toBe(false);
  expect(flight.player).toEqual(departure);
  expect(model.state.economy.stardust).toBe(50);
  expect(model.jobScenery.landmarks.find(({ id }) => id === candidate.id)).toMatchObject({
    charted: false,
    x: candidate.x,
    y: candidate.y,
  });
  const counter = model.map!.mapped;
  const jobs = structuredClone(model.state.jobs);
  const tasks = structuredClone(model.state.tasks);
  const before = { charted: [...progress.charted], discoveries: progress.discoveries };
  flight.player = { x: candidate.x, y: candidate.y };
  expect(model.contextAction).toBe("scan");
  model.interact();
  expect(model.drainScanOutcomes()).toMatchObject([{ completions: [], targetId: candidate.id }]);
  model.interact();
  expect(model.drainScanOutcomes()).toEqual([]);
  expect(progress.explorationSites?.[candidate.id]).toEqual({ kind: "salvage", scanned: true });
  expect(progress).toMatchObject(before);
  expect(model.map!.mapped).toBe(counter);
  expect(model.state.jobs).toEqual(jobs);
  expect(model.state.tasks).toEqual(tasks);
  expect(model.map!.places.find(({ id }) => id === candidate.id)).toMatchObject({
    travel: false,
    x: candidate.x,
    y: candidate.y,
  });
  const saved = model.saveDocument();
  expect(restoreSave(saved)?.progress[5].explorationSites).toEqual(progress.explorationSites);
  const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  resumed.continueGame();
  expect(resumed.state.flight?.exploration).toEqual(flight.exploration);
  expect(resumed.map!.places.find(({ id }) => id === candidate.id)).toEqual(
    model.map!.places.find(({ id }) => id === candidate.id),
  );
  flight.player = departure;
  flight.dangerFor = 1;
  expect(model.canTeleport(candidate.id)).toBe(false);
  expect(model.teleport(candidate.id)).toBe(false);
  expect(flight.player).toEqual(departure);
  expect(model.state.economy.stardust).toBe(50);
  flight.dangerFor = 0;
  expect(resumed.canTeleport(candidate.id)).toBe(false);
  expect(model.canTeleport(candidate.id)).toBe(false);
  expect(model.teleport(candidate.id)).toBe(false);
  expect(flight.player).toEqual(departure);
  expect(model.state.economy.stardust).toBe(50);
  expect(progress).toMatchObject(before);
});

it("drops saved sites of the retired Resources kind on restore", () => {
  const { model, progress } = fixture("salvage");
  const sites = proceduralPoisNear(
    {
      opportunityEligibility: { jobTemplates: [], none: true, salvage: true },
      worldSide: GALAXY_SIDE,
    },
    5,
    69,
    25000,
    { x: 0, y: 0 },
  );
  const none = sites.filter(({ opportunity }) => opportunity.kind === "none");
  const wreck = sites.find(
    ({ id, opportunity }) => opportunity.kind === "salvage" && !progress.explorationSites?.[id],
  )!;
  expect(none.length).toBeGreaterThan(1);
  const saved = JSON.parse(model.save());
  saved.progress[5].explorationSites = {
    ...saved.progress[5].explorationSites,
    [none[0]!.id]: { kind: "resources", scanned: true },
    [none[1]!.id]: true,
    [wreck.id]: true,
  };
  const restored = restoreSave(JSON.stringify(saved))!;
  expect(restored).not.toBeNull();
  expect(restored.progress[5].explorationSites).toEqual({
    ...progress.explorationSites,
    [wreck.id]: true,
  });
});

it("points a scan to a known live patrol and retires its cue when it leaves", () => {
  const { candidate, flight, model } = fixture("salvage");
  // Without its frigate the wreck site recovers nothing, so the patrol cue applies.
  flight.objects = flight.objects.filter(({ id }) => id !== `${candidate.id}:salvage`);
  const id = "scan-known-patrol";
  const at = { x: candidate.x + 900, y: candidate.y };
  const definition = enemyDefinition(5, "fighter", id);
  const patrol: SpaceObject = {
    ...at,
    enemy: createEnemy(definition, { archetype: "fighter", id, packId: "pack:scan", phase: 0 }, at),
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: 12,
  };
  flight.objects.push(patrol);
  flight.player = { x: candidate.x, y: candidate.y };
  model.markerTargetDisplayed(id);
  expect(model.contextAction).toBe("scan");
  model.interact();
  const [outcome] = model.drainScanOutcomes();
  expect(outcome?.actionLead).toEqual({ kind: "patrol", targetId: id });
  expect(scanOutcomeLines(outcome!).at(-1)?.text).toBe(
    "Drones are patrolling nearby. Give them room.",
  );
  const markers = () => model.targetMarkers({ height: 360, width: 720, x: 0, y: 0 });
  expect(markers().find((entry) => entry.id === id)).toHaveProperty("onScreen");
  patrol.x += 12000;
  expect(markers().some((entry) => entry.id === id)).toBe(false);
  patrol.x = at.x;
  expect(markers().find((entry) => entry.id === id)).not.toHaveProperty("onScreen");
});

it("admits a seeded salvage site among Andromeda's planned enemy groups", () => {
  seedLaunches(3);
  const { candidate, flight, progress } = approach("salvage", 393)!;
  const wreckId = `${candidate.id}:salvage`;
  expect(flight.objects.some(({ enemy, id }) => enemy?.packId && id !== wreckId)).toBe(true);
  expect(progress.explorationSites?.[candidate.id]).toEqual({ kind: "salvage", scanned: false });
  expect(flight.objects.find(({ id }) => id === wreckId)?.enemy).toMatchObject({
    archetype: "frigate",
    disabled: true,
  });
});

it.each([false, true])(
  "recovers the admitted frigate once through Scan after Continue (previously charted: %s)",
  (charted) => {
    const { candidate, flight, model } = fixture("salvage");
    const id = `${candidate.id}:salvage`;
    const wreck = stationPopulationObjects(flight).find((object) => object.id === id)!;
    expect(wreck.enemy).toMatchObject({ archetype: "frigate", disabled: true });
    if (charted) {
      const progress = model.state.progress[5];
      progress.explorationSites = {
        ...progress.explorationSites,
        [candidate.id]: { kind: "salvage", scanned: true },
      };
    }
    const resume = (save: string) => {
      const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, save);
      resumed.continueGame();
      return resumed;
    };
    const resumed = resume(model.save());
    const restored = resumed.state.flight!;
    expect(stationPopulationObjects(restored).find((object) => object.id === id)).toEqual(wreck);
    restored.player = { x: wreck.x - CONTENT.tuning.talkRange / 2, y: wreck.y };
    resumed.step(0.001, idle);

    // A closer legacy disabled actor must not steal the recovery from the scanned site.
    const point = { x: restored.player.x - 10, y: restored.player.y };
    const decoyId = "legacy-unrelated-frigate";
    const decoy: SpaceObject = {
      ...structuredClone(wreck),
      ...point,
      enemy: { ...structuredClone(wreck.enemy!), disabled: true, home: point, id: decoyId },
      id: decoyId,
    };
    restored.objects.push(decoy);
    const existing = new Set(restored.objects.map(({ id }) => id));
    expect(resumed.contextAction).toBe("scan");
    expect(resumed.useTarget).toEqual({ action: "scan", id: candidate.id });
    resumed.interact();
    expect(restored.objects.find((object) => object.id === id)?.enemy?.salvaged).toBe(true);
    expect(decoy.enemy?.salvaged).toBeFalsy();
    expect(resumed.state.dialogue).toBeNull();
    const outcomes = resumed.drainScanOutcomes();
    expect(outcomes).toHaveLength(1);
    const { stardust } = outcomes[0]!.wreckDrop!;
    expect(outcomes[0]).toMatchObject({
      source: "scan",
      targetId: candidate.id,
      wreckDrop: { stardust, upgrade: false },
    });
    expect(scanOutcomeLines(outcomes[0]!)).toEqual([
      { speaker: "astra", text: `I got ${stardust} Stardust out of the wreck.` },
    ]);
    expect(resumed.state.progress[5].explorationSites?.[candidate.id]).toEqual({
      kind: "salvage",
      scanned: true,
    });
    const pickups = () =>
      restored.objects.filter(
        ({ id, kind, role }) => kind === "pickup" && role === "stardust" && !existing.has(id),
      );
    const drops = structuredClone(pickups());
    expect(drops.reduce((total, pickup) => total + (pickup.amount ?? 0), 0)).toBe(stardust);

    expect(resumed.contextAction).toBe("scan");
    resumed.interact();
    expect(resumed.state.notice).toBe("");
    expect(resumed.conversation?.text).toBe(`I got ${stardust} Stardust out of the wreck.`);
    for (let line = 0; line < 8; line++) {
      if (resumed.conversation?.text.startsWith("We’ve already scanned this spot.")) {
        break;
      }
      resumed.dismissConversation();
      resumed.step(0.001, idle);
    }
    expect(resumed.conversation).toMatchObject({
      speaker: "astra",
      text: expect.stringContaining("We’ve already scanned this spot."),
    });
    expect(resumed.drainScanOutcomes()).toEqual([]);
    expect(pickups()).toEqual(drops);

    restored.objects.splice(restored.objects.indexOf(decoy), 1);
    const continued = resume(resumed.save());
    expect(
      stationPopulationObjects(continued.state.flight!).find((object) => object.id === id),
    ).toMatchObject({ enemy: { salvaged: true } });
    expect(continued.contextAction).toBe("scan");
    const afterRestore = structuredClone(continued.state.flight!.objects);
    continued.interact();
    expect(continued.state.notice).toBe("");
    expect(continued.conversation).toMatchObject({
      speaker: "astra",
      text: expect.stringContaining("We’ve already scanned this spot."),
    });
    expect(continued.state.flight!.objects).toEqual(afterRestore);
    expect(continued.drainScanOutcomes()).toEqual([]);
  },
);

function pilotAt(model: GameModel, flight: FlightState, point: Vec) {
  const grid = periodicWorldGrid(flightWorldContext(flight), CONTENT.tuning.chunkSize);
  flight.player = { ...point };
  flight.freshChunk = worldCellKey(grid, worldCellAt(grid, point));
  model.step(0.01, pilot);
}

it("earns no site time while Ada drifts through fresh space without a steering command", () => {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.progress[1].geography = { seed: 13, sitePolicy: "seeded", version: 1 };
  model.startGalaxy(1);
  const flight = model.state.flight!;
  pilotAt(model, flight, { x: 0, y: 0 });
  const earned = flight.exploration!.pacing!.freshSeconds;
  expect(earned).toBeGreaterThan(0);
  const flown = flight.freshDistance;
  flight.velocity = { x: 100, y: 0 };
  model.step(0.01, idle);
  expect(flight.freshDistance).toBeGreaterThan(flown);
  expect(flight.exploration!.pacing!.freshSeconds).toBe(earned);
});

it("credits fresh far travel at half rate and saves the earned region until a new far cell", () => {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.progress[1].geography = { seed: 13, sitePolicy: "seeded", version: 1 };
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const origin = { x: 0, y: 0 };
  const far = { x: 25_000, y: 31_800 };
  pilotAt(model, flight, origin);
  const nearSeconds = flight.exploration!.pacing!.freshSeconds;
  expect(nearSeconds).toBeGreaterThan(0);
  pilotAt(model, flight, far);
  expect(flight.exploration!.pacing!.freshSeconds).toBeCloseTo(nearSeconds + nearSeconds / 2, 8);

  const exploration = flight.exploration!;
  exploration.pacing = { freshSeconds: 74.999, nextOpportunity: 0 };
  pilotAt(model, flight, far);
  const pending = exploration.pacing.pending;
  expect(pending?.region).toBe("far");
  expect(model.state.progress[1].explorationSites).toBeUndefined();
  const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  resumed.continueGame();
  const restored = resumed.state.flight!;
  expect(restored.exploration?.pacing?.pending).toEqual(pending);
  pilotAt(resumed, restored, far);
  pilotAt(resumed, restored, origin);
  expect(restored.exploration?.pacing?.pending).toEqual(pending);
  expect(resumed.state.progress[1].explorationSites).toBeUndefined();
});

it("posts an admitted near-route search on Scan, then accepts and pays through the issuer's board", () => {
  const world = { worldSide: GALAXY_SIDE };
  for (let seed = 1; seed <= 128; seed++) {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const progress = model.state.progress[1];
    progress.geography = { seed, sitePolicy: "seeded", version: 1 };
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const stations = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 20_000, {
      x: 0,
      y: 0,
    }).slice(0, 2);
    if (stations.length !== 2) {
      continue;
    }
    const site = proceduralPoisNear(
      {
        ...world,
        opportunityEligibility: { jobTemplates: ["rescue", "search"], none: true, salvage: true },
      },
      1,
      seed,
      3000,
      { x: 0, y: 0 },
    ).find(
      (candidate) =>
        candidate.opportunity.kind === "job" &&
        randomStream(seed, `exploration-lead-kind:${candidate.id}`)() >= 0.5,
    );
    if (!site) {
      continue;
    }
    progress.stations.push(...stations.map(({ id }) => id));
    flight.exploration = {
      pacing: {
        freshSeconds: ROUTE_OPPORTUNITY_SECONDS,
        nextOpportunity: 0,
        pending: { cell: "0,0", region: "near" },
      },
      renewals: {},
      version: 1,
    };
    pilotAt(model, flight, { x: site.x - 250, y: site.y });
    const entry = progress.explorationSites?.[site.id];
    if (typeof entry !== "object" || entry.kind !== "search") {
      continue;
    }
    const issuer = stations.sort(
      (a, b) =>
        worldDistance(world, a, site) - worldDistance(world, b, site) || a.id.localeCompare(b.id),
    )[0]!;
    const id = `lead:${site.id}`;
    expect(model.state.jobs.boards[1]).toBeUndefined();
    flight.player = { x: site.x, y: site.y };
    expect(model.contextAction).toBe("scan");
    model.interact();
    expect(model.acceptJob(id)).toBe("missing");
    expect(model.state.tasks[1]).toBeUndefined();
    expect(progress.charted).toEqual([]);
    expect(progress.explorationSites?.[site.id]).toEqual({ kind: "search", scanned: true });
    const [outcome] = model.drainScanOutcomes();
    expect(outcome).toMatchObject({ completions: [], targetId: site.id });
    expect(scanOutcomeLines(outcome!).at(-1)?.text).toBe(
      `There's a job waiting at ${outcome!.leadStation}.`,
    );
    const [offer] = model.state.jobs.boards[1]![issuer.id]!;
    expect(offer).toMatchObject({ id, station: issuer.id, type: "search" });
    // Ada has flown past the issuer, so the map shows it.
    exploreAround(progress, [issuer]);
    const issuerMarker = (game: GameModel) =>
      game.map!.places.find((place) => place.id === issuer.id);
    const expectedMarker = {
      label: outcome!.leadStation,
      taskCategory: "generic",
      travel: true,
    };
    const leadQuest = `lead:1:${issuer.id}`;
    const postedMarker = issuerMarker(model)!;
    expect(postedMarker).toMatchObject(expectedMarker);
    expect(model.mapPlaceQuests(postedMarker)).toEqual([]);
    expect(model.quests.some(({ id }) => id === leadQuest)).toBe(false);
    expect(model.canTrackQuest(leadQuest)).toBe(false);
    expect(model.trackQuest(leadQuest)).toBe(false);
    expect(model.toggleMapTracking(postedMarker)).toBe(true);
    expect(flight.track).toMatchObject({ id: issuer.id, kind: "point" });
    expect(model.toggleMapTracking(postedMarker)).toBe(true);
    expect(flight.track).toBeUndefined();

    flight.track = { id: leadQuest, kind: "quest", station: issuer.id };
    const saved = model.saveDocument();
    const legacy = restoreSave({
      ...saved,
      jobs: {
        ...saved.jobs,
        boards: {
          ...saved.jobs.boards,
          1: { [issuer.id]: [{ ...offer, type: "hunt" }] },
        },
      },
      progress: {
        ...saved.progress,
        1: {
          ...saved.progress[1],
          explorationSites: {
            ...saved.progress[1].explorationSites,
            [site.id]: { kind: "hunt", scanned: true },
          },
        },
      },
    });
    expect(legacy?.progress[1].explorationSites?.[site.id]).toEqual({
      kind: "search",
      scanned: true,
    });
    expect(legacy?.flight).toBeDefined();
    expect(legacy?.flight?.track).toBeUndefined();
    expect(legacy?.jobs.boards[1]?.[issuer.id]).toEqual([offer]);
    delete flight.track;
    expect(worldDistance(world, issuer, offer!.target)).toBeGreaterThanOrEqual(
      JOB_TUNING.search.min,
    );
    expect(worldDistance(world, issuer, offer!.target)).toBeLessThanOrEqual(JOB_TUNING.search.max);
    expect(restoreSave(model.save())?.jobs.boards[1]![issuer.id]).toEqual([offer]);
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    expect(issuerMarker(resumed)).toMatchObject(expectedMarker);
    rerollBoards(1, model.state);
    expect(model.state.jobs.boards[1]![issuer.id]).toEqual([offer]);

    progress.resolved = true;
    ensureStation(CONTENT, issuer.id, flight);
    flight.player = { x: issuer.x, y: issuer.y };
    flight.dangerFor = 0;
    model.interact();
    expect(model.state.docked).toBe(issuer.id);
    expect(outcome!.leadStation).toBe(model.dockedStationName);
    const jobs = model.jobBoard();
    const ordinary = jobs.filter((row) => row.id !== id);
    expect(ordinary).toHaveLength(3);
    const projects = model.projects!;
    expect(projects).toHaveLength(3);
    expect(projects.every(({ funded }) => !funded)).toBe(true);
    // The three unfunded projects use their own pane: the lead and every ordinary offer show.
    const displayed = () =>
      stationJobsRows(
        model.stationServices,
        model.jobBoard().map((job) => ({ ...job, rewardText: String(job.reward) })),
      ).map((row) => `${row.id}:${row.state}`);
    expect(displayed()).toEqual([`${id}:offer`, ...ordinary.map((row) => `${row.id}:offer`)]);
    expect(model.acceptJob(id)).toBe("accepted");
    // Accepting the posted offer creates a normal active job with the same reward.
    expect(model.quests.some((entry) => entry.id === leadQuest)).toBe(false);
    expect(model.mapPlaceQuests(postedMarker)).toEqual([]);
    expect(model.canTrackQuest(leadQuest)).toBe(false);
    expect(model.quests.some((entry) => entry.id === `job:1:${id}`)).toBe(true);
    expect(displayed()).toEqual([`${id}:held`, ...ordinary.map((row) => `${row.id}:busy`)]);
    expect(model.acceptJob(ordinary[0]!.id)).toBe("busy");
    const nextLead = "lead:poi:1:1,0:0";
    postExplorationLead(1, model.state, { ...offer!, id: nextLead });
    expect(model.jobBoard().map(({ id }) => id)).toEqual([
      id,
      nextLead,
      ...ordinary.map(({ id }) => id),
    ]);
    expect(displayed()).toEqual([
      `${id}:held`,
      `${nextLead}:busy`,
      ...ordinary.slice(0, 2).map(({ id }) => `${id}:busy`),
    ]);
    expect(model.dropJob()).toBe(true);
    expect(displayed()).toEqual([`${id}:offer`, ...ordinary.map(({ id }) => `${id}:offer`)]);
    expect(model.acceptJob(id)).toBe("accepted");
    model.undock();
    const balance = model.state.economy.stardust;
    flight.player = { ...offer!.spot! };
    flight.velocity = { x: 0, y: 0 };
    model.step(0.001, idle);
    expect(model.state.tasks[1]).toBeUndefined();
    expect(model.state.economy.stardust).toBe(balance + offer!.reward);
    expect(model.state.jobs.boards[1]![issuer.id]!.map(({ id }) => id)).toEqual(
      ordinary.map(({ id }) => id),
    );
    model.step(0.001, idle);
    expect(model.state.economy.stardust).toBe(balance + offer!.reward);
    return;
  }
  throw new Error("No near-route search fixture admitted");
});

it("keeps an unsuccessful Search scan available to retry, then posts the seeded fallback", async () => {
  const seed = 14;
  const world = { worldSide: GALAXY_SIDE };
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  const progress = model.state.progress[1];
  progress.geography = { seed, sitePolicy: "seeded", version: 1 };
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const stations = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 20_000, {
    x: 0,
    y: 0,
  }).slice(0, 2);
  const site = proceduralPoisNear(
    {
      ...world,
      opportunityEligibility: { jobTemplates: ["rescue", "search"], none: true, salvage: true },
    },
    1,
    seed,
    20_000,
    { x: 0, y: 0 },
  ).find(({ id }) => id === "poi:1:0,0:0")!;
  // The first story leg runs on past the site, so the site lies near the route.
  const reach = Math.hypot(site.x, site.y);
  ensureDestinationAt(
    CONTENT,
    "growers",
    { x: (site.x * (reach + 2000)) / reach, y: (site.y * (reach + 2000)) / reach },
    flight,
  );
  const [issuer, other] = stations.sort(
    (a, b) => worldDistance(world, a, site) - worldDistance(world, b, site),
  );
  expect(issuer?.id).toBe("station:-1,0");
  expect(other).toBeDefined();
  progress.stations.push(issuer!.id, other!.id);
  const id = `lead:${site.id}`;
  const next = randomStream(seed, id);
  const { max, min } = JOB_TUNING.search;
  const centres = Array.from({ length: 24 }, () => {
    const reach = min + next() * (max - min);
    const angle = next() * Math.PI * 2;
    return { x: issuer!.x + Math.cos(angle) * reach, y: issuer!.y + Math.sin(angle) * reach };
  });
  const blockers = centres.map((point, index): SpaceObject => {
    const blockerId = `search-clearance:${index}`;
    const archetype = (["frigate", "capital", "platform"] as const)[index % 3]!;
    const definition = enemyDefinition(1, archetype, blockerId);
    return {
      ...point,
      enemy: createEnemy(definition, { archetype, id: blockerId, packId: null, phase: 0 }, point),
      hp: definition.hp,
      id: blockerId,
      kind: "enemy",
      radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
    };
  });
  const score = (point: Vec) =>
    Math.min(
      ...jobHostiles({
        objects: stationPopulationObjects(flight),
      }).map((heavy) => worldDistance(world, heavy, point)),
    );
  flight.objects.push(...blockers);
  flight.exploration = {
    pacing: {
      freshSeconds: ROUTE_OPPORTUNITY_SECONDS,
      nextOpportunity: 0,
      pending: { cell: "0,0", region: "near" },
    },
    renewals: {},
    version: 1,
  };
  expect(centres.every((point) => score(point) < JOB_TUNING.hostileClearance)).toBe(true);
  pilotAt(model, flight, { x: site.x - 250, y: site.y });
  expect(progress.explorationSites?.[site.id]).toEqual({ kind: "search", scanned: false });
  expect(flight.exploration.pacing?.nextOpportunity).toBe(1);
  expect(model.state.jobs.boards[1]).toBeUndefined();

  // The live population has changed since admission. A later candidate now has the best clearance.
  const moved = stationPopulationObjects(flight).find(({ id }) => id === blockers[17]!.id)!;
  moved.x += 750;
  moved.enemy!.position = { x: moved.x, y: moved.y };
  const scores = centres.map(score);
  expect(scores.every((clearance) => clearance < JOB_TUNING.hostileClearance)).toBe(true);
  expect(scores.indexOf(Math.max(...scores))).toBe(17);
  const balance = model.state.economy.stardust;
  flight.player = { x: site.x, y: site.y };
  expect(model.contextAction).toBe("scan");
  const failedPlacement = vi.spyOn(await import("./jobs.ts"), "explorationLeadOffer");
  try {
    failedPlacement.mockReturnValueOnce(null);
    model.interact();
    expect(failedPlacement).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      expect.anything(),
      seed,
      expect.objectContaining({ id: issuer!.id }),
      expect.objectContaining({ id: site.id, x: site.x, y: site.y }),
      "search",
      "scan",
    );
    expect(model.state.notice).toBe("");
    expect(model.conversation).toMatchObject({
      speaker: "astra",
      text: CONTENT.labels.searchScanRetry,
    });
    expect(model.contextAction).toBe("scan");
    expect(progress.explorationSites?.[site.id]).toEqual({ kind: "search", scanned: false });
    expect(model.state.jobs.boards[1]).toBeUndefined();
    expect(model.drainScanOutcomes()).toEqual([]);
  } finally {
    failedPlacement.mockRestore();
  }

  model.interact();
  expect(progress.explorationSites?.[site.id]).toEqual({ kind: "search", scanned: true });
  const [receipt] = model.drainScanOutcomes();
  expect(receipt).toMatchObject({ completions: [], targetId: site.id });
  expect(scanOutcomeLines(receipt!).at(-1)?.text).toBe(
    `There's a job waiting at ${receipt!.leadStation}.`,
  );
  const posted = [{ id, station: issuer!.id, target: { id: "", ...centres[17]! }, type: "search" }];
  expect(model.state.jobs.boards[1]?.[issuer!.id]).toMatchObject(posted);
  expect(model.state.jobs.boards[1]?.[other!.id]).toBeUndefined();
  expect(model.state.tasks[1]).toBeUndefined();
  model.interact();
  expect(model.drainScanOutcomes()).toEqual([]);
  expect(model.state.jobs.boards[1]?.[issuer!.id]).toMatchObject(posted);
  expect(model.state.economy.stardust).toBe(balance);
});

function admittedFarRescue() {
  const world = { worldSide: GALAXY_SIDE };
  const far = { x: 25_000, y: 31_800 };
  for (let seed = 1; seed <= 20; seed++) {
    const site = proceduralPoisNear(
      {
        ...world,
        opportunityEligibility: {
          jobTemplates: ["rescue"],
          none: true,
          region: "far",
          salvage: true,
        },
      },
      1,
      seed,
      12_000,
      far,
    ).find(({ opportunity }) => opportunity.kind === "job");
    if (!site) {
      continue;
    }
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const progress = model.state.progress[1];
    progress.geography = { seed, sitePolicy: "seeded", version: 1 };
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const [closer, issuer] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      60_000,
      far,
    ).sort((a, b) => worldDistance(world, site, a) - worldDistance(world, site, b));
    if (!issuer || !closer) {
      continue;
    }
    progress.stations = [issuer.id];
    const approach = { x: site.x - 250, y: site.y };
    flight.exploration = {
      pacing: { freshSeconds: 74.999, nextOpportunity: 0 },
      renewals: {},
      version: 1,
    };
    pilotAt(model, flight, { x: approach.x - CONTENT.tuning.chunkSize, y: approach.y });
    expect(flight.exploration.pacing?.pending?.region).toBe("far");
    const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    resumed.continueGame();
    const restored = resumed.state.flight!;
    pilotAt(resumed, restored, approach);
    const restoredProgress = resumed.state.progress[1];
    const entry = restoredProgress.explorationSites?.[site.id];
    if (typeof entry !== "object" || entry.kind !== "rescue") {
      continue;
    }
    return { closer, issuer, restored, resumed, site, world };
  }
  throw new Error("No far rescue fixture admitted");
}

it("admits a far rescue after Continue and places its craft at the scanned lead", () => {
  const { issuer, restored, resumed, site } = admittedFarRescue();
  expect(restored.exploration?.pacing).toEqual({ freshSeconds: 0, nextOpportunity: 1 });
  restored.player = { x: site.x, y: site.y };
  expect(resumed.contextAction).toBe("scan");
  resumed.interact();
  const [offer] = resumed.state.jobs.boards[1]![issuer.id]!;
  const id = `lead:${site.id}`;
  expect(offer).toMatchObject({ id, target: { id: "", x: site.x, y: site.y }, type: "rescue" });
  expect(resumed.state.tasks[1]).toBeUndefined();

  ensureStation(CONTENT, issuer.id, restored);
  restored.player = { x: issuer.x, y: issuer.y };
  restored.dangerFor = 0;
  resumed.interact();
  expect(resumed.state.docked).toBe(issuer.id);
  expect(resumed.acceptJob(id)).toBe("accepted");
  resumed.undock();
  restored.player = { x: site.x, y: site.y };
  expect(resumed.contextAction).toBe("tow");
  resumed.interact();
  expect(restored.tow).toEqual({ x: site.x, y: site.y });
});

/** A far rescue Ada has just scanned, still beside its craft, out of danger. */
function scannedFarRescue(busy = false) {
  const { issuer, restored, resumed, site } = admittedFarRescue();
  const target = { id: "", x: site.x + 5_000, y: site.y };
  const other = { id: "job:900", item: "a seed pod", reward: 50, rewardIsFinal: true as const };
  if (busy) {
    resumed.state.tasks[1] = { ...other, kind: "job", station: issuer.id, target, type: "rescue" };
  }
  restored.player = { x: site.x + 100, y: site.y };
  restored.dangerFor = 0;
  resumed.interact();
  const [offer] = resumed.state.jobs.boards[1]![issuer.id]!;
  const receipt = scanOutcomeLines(resumed.drainScanOutcomes()[0]!).at(-1)!.text;
  return { issuer, model: resumed, offer: offer!, receipt, site };
}

it("takes a scanned rescue at its craft across Continue, and Drop returns it to its board", () => {
  const { issuer, model: scanned, offer, receipt, site } = scannedFarRescue();
  expect(receipt).toMatch(/^We can take this job here, or later at .+\.$/u);
  // The lead is on the board alone, as an earlier save holds it.
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, scanned.save());
  model.continueGame();
  expect(model.useTarget).toEqual({ action: "tow", id: site.id });
  model.interact();
  expect(model.state.dialogue?.text).toContain(`${offer.reward} Stardust`);
  expect(model.state.tasks[1]).toBeUndefined();
  model.choose("skip");
  expect(model.state.tasks[1]).toBeUndefined();
  model.interact();

  const resumed = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  resumed.continueGame();
  resumed.choose("take");
  const flight = resumed.state.flight!;
  expect(resumed.state.tasks[1]).toEqual({ ...offer, kind: "job" });
  expect(flight.tow).toEqual({ x: site.x, y: site.y });
  expect(resumed.state.dialogue?.context).toBe("tow");
  resumed.choose("continue");
  expect(resumed.contextAction).not.toBe("tow");

  resumed.state.docked = issuer.id;
  const row = () => resumed.jobBoard().filter(({ id }) => id === offer.id);
  expect(row()).toMatchObject([{ state: "held" }]);
  expect(resumed.dropJob()).toBe(true);
  expect(row()).toMatchObject([{ reward: offer.reward, state: "offer" }]);
  resumed.state.docked = null;
  expect(flight.tow ?? null).toBeNull();
  expect(resumed.useTarget).toEqual({ action: "tow", id: site.id });
});

it("refuses a found rescue while another job is held and leaves it on its board", () => {
  const { issuer, model, offer, receipt } = scannedFarRescue(true);
  expect(receipt).toMatch(/^There's a job waiting at /u);
  const held = structuredClone(model.state.tasks[1]);
  model.interact();
  model.choose("take");
  expect(model.state.notice).toBe(CONTENT.labels.jobBusy);
  expect(model.state.tasks[1]).toEqual(held);
  expect(model.state.flight!.tow ?? null).toBeNull();
  expect(model.state.jobs.boards[1]![issuer.id]).toContainEqual(offer);
});

it("posts a saved rescue at its admitted site after a heavy enters clearance range", () => {
  const { closer, issuer, restored, resumed, site, world } = admittedFarRescue();
  const id = `lead:${site.id}`;
  const hold = { x: site.x + 1_600, y: site.y };
  expect(
    jobHostiles({ objects: stationPopulationObjects(restored) }).every(
      (heavy) => worldDistance(world, site, heavy) >= JOB_TUNING.hostileClearance,
    ),
  ).toBe(true);
  const definition = enemyDefinition(1, "frigate", "late-frigate");
  const frigate: SpaceObject = {
    ...hold,
    enemy: createEnemy(
      definition,
      { archetype: "frigate", id: "late-frigate", packId: null, phase: 0 },
      hold,
    ),
    hp: definition.hp,
    id: "late-frigate",
    kind: "enemy",
    radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
  };
  restored.objects.push(frigate);
  const returned = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, resumed.save());
  returned.continueGame();
  const flight = returned.state.flight!;
  const heavy = flight.objects.find((object) => object.id === frigate.id)!;
  expect(heavy).toBeDefined();
  expect(worldDistance(world, site, heavy)).toBeGreaterThan(JOB_TUNING.hostileClearance);
  const arrived = { x: site.x + 750, y: site.y };
  Object.assign(heavy, arrived);
  heavy.enemy!.position = arrived;
  expect(worldDistance(world, site, heavy)).toBeLessThan(JOB_TUNING.hostileClearance);
  expect(worldDistance(world, site, closer)).toBeLessThan(worldDistance(world, site, issuer));
  const progress = returned.state.progress[1];
  progress.stations.push(closer.id);
  flight.player = { x: site.x, y: site.y };

  expect(returned.contextAction).toBe("scan");
  returned.interact();
  const [outcome] = returned.drainScanOutcomes();
  expect(outcome).toMatchObject({ completions: [], targetId: site.id });
  expect(progress.explorationSites?.[site.id]).toEqual({ kind: "rescue", scanned: true });
  expect(returned.state.jobs.boards[1]?.[issuer.id]).toBeUndefined();
  expect(returned.state.jobs.boards[1]?.[closer.id]).toMatchObject([
    { id, station: closer.id, target: { id: "", x: site.x, y: site.y }, type: "rescue" },
  ]);
  expect(returned.state.tasks[1]).toBeUndefined();
  returned.interact();
  expect(returned.drainScanOutcomes()).toEqual([]);
});

describe("a posted lead's issuer", () => {
  const seed = 14;
  const world = { worldSide: GALAXY_SIDE };
  /** Scans an admitted rescue site with the chosen nearby stations discovered. */
  function scanned(discover: (nearby: readonly StationSite[]) => StationSite[]) {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    const progress = model.state.progress[1];
    progress.geography = { seed, sitePolicy: "seeded", version: 1 };
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const site = proceduralPoisNear(
      {
        ...world,
        opportunityEligibility: { jobTemplates: ["rescue", "search"], none: true, salvage: true },
      },
      1,
      seed,
      20_000,
      { x: 0, y: 0 },
    ).find(({ id }) => id === "poi:1:0,0:0")!;
    const nearby = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40_000, site).sort(
      (a, b) => worldDistance(world, a, site) - worldDistance(world, b, site),
    );
    const stations = discover(nearby);
    progress.stations.push(...stations.map(({ id }) => id));
    progress.explorationSites = { [site.id]: { kind: "rescue", scanned: false } };
    flight.player = { x: site.x, y: site.y };
    expect(model.contextAction).toBe("scan");
    model.interact();
    expect(progress.explorationSites[site.id]).toEqual({ kind: "rescue", scanned: true });
    return { board: model.state.jobs.boards[1] ?? {}, lead: `lead:${site.id}`, site, stations };
  }
  it("is a discovered station when it is the only one", () => {
    const { board, lead, stations } = scanned((nearby) => [nearby[1]!]);
    const issuer = stations[0]!.id;
    expect(Object.keys(board)).toEqual([issuer]);
    expect(board[issuer]).toMatchObject([{ id: lead, station: issuer, type: "rescue" }]);
  });

  it("is the nearest discovered station", () => {
    const { board, lead, site, stations } = scanned((nearby) => [nearby[1]!, nearby[0]!]);
    const [nearest] = [...stations].sort(
      (a, b) => worldDistance(world, a, site) - worldDistance(world, b, site),
    );
    expect(Object.keys(board)).toEqual([nearest!.id]);
    expect(board[nearest!.id]).toMatchObject([{ id: lead, station: nearest!.id }]);
  });
});
