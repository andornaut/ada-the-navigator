import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { JOB_TUNING } from "../data/jobs.ts";
import type { GalaxyNumber, GameContent, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { friendStoryOver } from "../testing/friendStories.fixture.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { hit } from "./flight/hitResolution.ts";
import { activateRequiredRoute, ensureDestination, ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { projectInRangeQuestDetails } from "./game/questEntries.ts";
import { worldRecordObjectRemoval } from "./geography.ts";
import { flightLandmarkSites } from "./landmarks.ts";
import type { QuestEntry } from "./questDetails.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { FlightState, SpaceObject } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const RANGE = CONTENT.tuning.talkRange;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

function launch(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [...GALAXY_NUMBERS] });
  for (const progress of Object.values(model.state.progress)) {
    progress.opened = true;
  }
  model.startGalaxy(galaxy);
  return model;
}

/** Ada `gap` world units east of `target`, stopped. */
function besides(model: GameModel, target: Vec, gap: number): void {
  const flight = model.state.flight!;
  flight.player = { x: target.x + gap, y: target.y };
  flight.velocity = { x: 0, y: 0 };
}

/** Whether Use shows anything: an action, or the quest details fallback. */
function useShown(model: GameModel): boolean {
  return model.contextAction !== undefined || model.contextQuestDetails !== null;
}

/** A point with no station, destination or landmark within twice Talk range. */
function openSpace(flight: FlightState): Vec {
  const world = flightWorldContext(flight);
  const sites: Vec[] = [
    ...flight.objects.filter(({ kind }) => kind === "station" || kind === "destination"),
    ...flightLandmarkSites(flight),
  ];
  for (let step = 1; step < 40; step++) {
    const point = { x: flight.player.x + step * 2500, y: flight.player.y - step * 1700 };
    if (sites.every((site) => worldDistance(world, point, site) > RANGE * 2)) {
      return point;
    }
  }
  throw new Error("No open space found");
}

/** Sunflower's nearest station to Ada, placed in her flight. */
function nearestStation(flight: FlightState): SpaceObject {
  const [site] = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, flight.player);
  return ensureStation(CONTENT, site!.id, flight)!;
}

/** Clears the actual required guard so the fixture can reach the story choice. */
function defeatStoryGuard(content: GameContent, flight: FlightState, id: string): void {
  const encounter = activateRequiredRoute(content, id, flight);
  if (encounter.status === "resolved") {
    return;
  }
  if (encounter.status !== "created" && encounter.status !== "existing") {
    throw new Error(`Expected the saved required guard for ${id}, got ${encounter.status}`);
  }
  const guard = encounter.guard;
  hit(content, guard.hp, null, guard, flight, []);
  worldRecordObjectRemoval(flightWorldContext(flight), content, guard, flight);
  flight.objects = flight.objects.filter((object) => object !== guard);
}

/** Sunflower with the growers' optional question open, which Use opened at the growers. */
function growersCard() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3];
  model.startGalaxy(1);
  Object.assign(model.state.progress[1], {
    ...friendStoryOver(1),
    holodisk: true,
    introduced: true,
    known: ["growers"],
    questComplete: true,
    resolved: true,
    stage: 4,
  });
  const flight = model.state.flight!;
  flight.objects = [];
  const growers = ensureDestination(CONTENT, "growers", flight)!;
  flight.player = { x: growers.x, y: growers.y };
  model.state.progress[1].stations = [
    worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, growers).find(
      (site) => Math.hypot(site.x - growers.x, site.y - growers.y) >= 3000,
    )!.id,
  ];
  defeatStoryGuard(CONTENT, flight, "growers");
  model.interact();
  expect(model.state.dialogue?.choices.map(({ id }) => id)).toEqual(["take", "skip"]);
  return { flight, growers, model };
}

describe("Use shows only within interaction range", () => {
  it.each([1, 5, 6] as const)("nothing at galaxy %i's first-flight start or in open space", (g) => {
    const model = launch(g);
    expect(useShown(model)).toBe(false);
    const flight = model.state.flight!;
    flight.player = openSpace(flight);
    expect(useShown(model)).toBe(false);
  });

  it("a station's Dock at Talk range, not past it", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const station = nearestStation(flight);
    model.state.progress[1].stations.push(station.id);
    besides(model, station, RANGE);
    expect(model.contextAction).toBe("dock");
    besides(model, station, RANGE + 0.5);
    expect(useShown(model)).toBe(false);
  });

  it("a known destination's Talk at Talk range, not past it", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    model.state.progress[1].known.push("growers");
    const growers = ensureDestination(CONTENT, "growers", flight)!;
    defeatStoryGuard(CONTENT, flight, "growers");
    besides(model, growers, RANGE);
    expect(model.contextAction).toBe("talk");
    besides(model, growers, RANGE + 0.5);
    expect(useShown(model)).toBe(false);
  });

  it("offers first and repeat Scan at Talk range, never past it", () => {
    const model = launch(1);
    const site = flightLandmarkSites(model.state.flight!)[0]!;
    besides(model, site, RANGE);
    expect(model.contextAction).toBe("scan");
    besides(model, site, RANGE + 0.5);
    expect(useShown(model)).toBe(false);
    model.state.progress[1].charted.push(site.id);
    besides(model, site, RANGE);
    expect(model.contextAction).toBe("scan");
    expect(model.contextLabel).toBe("Scan");
    besides(model, site, RANGE + 0.5);
    expect(useShown(model)).toBe(false);
  });

  it("reads Use afresh after each change to what it reads", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const site = flightLandmarkSites(flight)[0]!;
    flight.player = openSpace(flight);
    expect(model.useView).toBeUndefined();
    besides(model, site, RANGE);
    expect(model.useView).toMatchObject({ action: "scan", targetId: site.id });
    expect(model.useTarget).toEqual({ action: "scan", id: site.id });
    model.state.docked = "station";
    expect(model.useView).toBeUndefined();
    model.state.docked = null;
    expect(model.useView?.action).toBe("scan");
    model.state.mode = "home";
    expect(model.useView).toBeUndefined();
    model.state.mode = "space";
    const station = nearestStation(flight);
    model.state.progress[1].stations.push(station.id);
    besides(model, station, RANGE);
    expect(model.useView).toMatchObject({ action: "dock", targetId: station.id });
    model.state.progress[1].stations.pop();
    expect(model.useView?.targetId).not.toBe(station.id);
  });

  it("finds each landmark's Scan as a search of every landmark would", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const world = flightWorldContext(flight);
    const sites = flightLandmarkSites(flight);
    expect(sites.length).toBeGreaterThan(12);
    for (const site of sites) {
      // Two sides, so that a site near the wrap edge is read across it.
      for (const gap of [RANGE, -RANGE]) {
        besides(model, site, gap);
        const [nearest] = sites
          .map((at) => ({ gap: worldDistance(world, flight.player, at), id: at.id }))
          .filter((at) => at.gap <= RANGE)
          .sort((a, b) => a.gap - b.gap || (a.id < b.id ? -1 : 1));
        if (model.contextAction === "scan") {
          expect(model.useView?.targetId).toBe(nearest!.id);
        }
      }
    }
    besides(model, sites[0]!, RANGE);
    expect(model.contextAction).toBe("scan");
  });

  it("a held rescue's Tow at tow attach range, not past it", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const point = openSpace(flight);
    model.state.tasks[1] = {
      id: "job:tow",
      item: "seeds",
      kind: "job",
      reward: 15,
      rewardIsFinal: true,
      station: "issuer",
      target: { id: "craft", x: point.x, y: point.y },
      type: "rescue",
    };
    besides(model, point, JOB_TUNING.tow.attach);
    expect(model.contextAction).toBe("tow");
    besides(model, point, JOB_TUNING.tow.attach + 0.5);
    expect(model.contextAction).toBeUndefined();
  });

  it("finds a place across the wrap edge at its wrapped distance", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const station = nearestStation(flight);
    model.state.progress[1].stations.push(station.id);
    besides(model, station, GALAXY_SIDE + RANGE - 1);
    const gap = worldDistance(flightWorldContext(flight), flight.player, station);
    expect(gap).toBeCloseTo(RANGE - 1);
    expect(model.contextAction).toBe("dock");
  });

  it("finds linked quest details across the wrap edge at their wrapped distance", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const target: SpaceObject = { hp: 1, id: "craft", kind: "destination", radius: 10, x: 0, y: 0 };
    flight.objects = [target];
    flight.player = { x: GALAXY_SIDE + RANGE - 1, y: 0 };
    const quest = { galaxy: 1, id: "job:1:held", line: { kind: "job", target: "craft" } };
    const details = projectInRangeQuestDetails(
      {
        galaxy: 1,
        knownIds: new Set(["craft"]),
        protectedUsePlace: () => false,
        quests: [quest as unknown as QuestEntry],
        range: RANGE,
        storyTargets: [],
      },
      flight,
    );
    expect(details?.targetId).toBe("craft");
  });
});

describe("a closed card stays reopenable only within Talk range of its place", () => {
  it("drops the card past Talk range, and the place offers its action again", () => {
    const { flight, growers, model } = growersCard();
    model.closeInteraction();
    besides(model, growers, RANGE);
    expect(model.contextAction).toBe("use");
    besides(model, growers, RANGE + 0.5);
    expect(useShown(model)).toBe(false);
    flight.player = openSpace(flight);
    expect(useShown(model)).toBe(false);
    model.step(0.001, idle);
    expect(JSON.parse(model.save()).pendingInteraction).toBeUndefined();
    besides(model, growers, 0);
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(model.state.dialogue?.choices.map(({ id }) => id)).toEqual(["take", "skip"]);
    expect(model.state.tasks[1]).toBeUndefined();
  });

  it("keeps the card while Ada stays within range, and a press reopens it", () => {
    const { growers, model } = growersCard();
    const panel = model.state.dialogue;
    model.closeInteraction();
    besides(model, growers, RANGE - 10);
    model.step(0.001, idle);
    expect(model.contextAction).toBe("use");
    model.interact();
    expect(model.state.dialogue).toBe(panel);
    // Closing the reopened card again keeps it reopenable here.
    model.closeInteraction();
    expect(model.contextAction).toBe("use");
    model.interact();
    expect(model.state.dialogue).toBe(panel);
  });

  it("lets the galaxy map open once the card is dropped", () => {
    const { flight, model } = growersCard();
    model.closeInteraction();
    flight.dangerFor = 0;
    flight.player = openSpace(flight);
    model.step(0.001, idle);
    flight.dangerFor = 0;
    expect(model.openGalaxyMap()).toBe(true);
    expect(model.state.dialogue).toBeNull();
  });

  it("saves a pending card in range and drops one out of range on save and reload", () => {
    const near = growersCard();
    const panel = structuredClone(near.model.state.dialogue);
    near.model.closeInteraction();
    const kept = relaunch(CONTENT, near.model.save());
    expect(kept.contextAction).toBe("use");
    kept.interact();
    expect(kept.state.dialogue).toEqual(panel);

    const far = growersCard();
    far.model.closeInteraction();
    const document = JSON.parse(far.model.save());
    expect(document.pendingInteraction).toMatchObject({ galaxy: 1, place: "growers" });
    const point = openSpace(far.flight);
    document.flight.player = point;
    const reloaded = relaunch(CONTENT, JSON.stringify(document));
    expect(useShown(reloaded)).toBe(false);
    reloaded.step(0.001, idle);
    expect(JSON.parse(reloaded.save()).pendingInteraction).toBeUndefined();
  });

  it("drops a card no place opened when it closes", () => {
    const model = launch(1);
    const flight = model.state.flight!;
    const point = openSpace(flight);
    model.state.tasks[1] = {
      id: "job:tow",
      item: "seeds",
      kind: "job",
      reward: 15,
      rewardIsFinal: true,
      station: "issuer",
      target: { id: "craft", x: point.x, y: point.y },
      type: "rescue",
    };
    besides(model, point, 0);
    model.interact();
    expect(model.state.dialogue?.context).toBe("tow");
    model.closeInteraction();
    expect(model.state.dialogue).toBeNull();
    expect(model.contextAction).toBeUndefined();
    expect(JSON.parse(model.save()).pendingInteraction).toBeUndefined();
  });

  it("drops a story character's card when it closes", () => {
    const model = launch(5);
    const flight = model.state.flight!;
    Object.assign(model.state.progress[5], { introduced: true, stage: 2 });
    model.state.progress[5].known.push("pip");
    const pip = flight.objects.find(({ id }) => id === "pip")!;
    besides(model, pip, 0);
    expect(model.contextAction).toBe("talk");
    model.interact();
    expect(model.state.dialogue?.context).toBe("andromeda:confession");
    model.closeInteraction();
    expect(model.contextAction).toBe("talk");
    expect(JSON.parse(model.save()).pendingInteraction).toBeUndefined();
  });
});
