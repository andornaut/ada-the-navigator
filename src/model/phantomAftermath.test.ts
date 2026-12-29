import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { validActivity } from "./activities.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import {
  createUnpopulatedFlight,
  ensureDestination,
  ensureDestinationAt,
  ensureStation,
  populateFlight,
} from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { validPhantomProgress } from "./phantom/index.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import { CURRENT_FLIGHT_TOPOLOGY } from "./world/index.ts";

function aftermath() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.selectedGalaxy = 6;
  const progress = model.state.progress[6];
  progress.questComplete = true;
  progress.holodisk = true;
  progress.phantom = {
    broken: [...PHANTOM_DESTINATIONS],
    flagshipKnown: true,
    freed: [...PHANTOM_DESTINATIONS],
  };
  model.state.unlocked = [1, 3, 4, 5, 2, 6];
  model.state.mode = "space";
  const flight = createUnpopulatedFlight(CONTENT, 6, 7, model.state.economy);
  flight.topology = CURRENT_FLIGHT_TOPOLOGY;
  populateFlight(CONTENT, progress, flight);
  model.state.flight = flight;
  model.state.dialogue = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "phantom.aftermath",
    text: "",
    title: "",
  };
  return model;
}

describe("Phantom aftermath completion", () => {
  it("records only the offered continuation and preserves existing station visit counts", () => {
    const model = aftermath();
    model.state.progress[6].greetings["station:0,0"] = 2;
    model.choose("unoffered");
    expect(model.state.progress[6].phantom?.aftermathComplete).toBeUndefined();
    expect(model.state.achievements.unlocked).not.toContain("homeAgain");
    model.choose("continue");
    expect(model.state.achievements.unlocked).toContain("homeAgain");
    expect(model.state.progress[6].phantom?.aftermathComplete).toBe(true);
    expect(model.state.dialogue).toBeNull();
    const restored = restoreSave(model.saveDocument());
    expect(restored?.progress[6].phantom?.aftermathComplete).toBe(true);
    expect(model.state.progress[6].greetings).toEqual({ "station:0,0": 2 });
    model.choose("continue");
    expect(model.state.progress[6].greetings).toEqual({ "station:0,0": 2 });
  });

  it("never infers aftermath completion from salvage or a different dialogue", () => {
    const model = aftermath();
    model.state.dialogue!.context = "holodiskHandover";
    expect(model.state.progress[6].phantom?.aftermathComplete).toBeUndefined();
    model.state.dialogue!.context = "salvage";
    model.choose("continue");
    expect(model.state.progress[6].phantom?.aftermathComplete).toBeUndefined();
  });

  it("rejects false, premature and inconsistent completion markers", () => {
    const model = aftermath();
    const progress = model.state.progress[6].phantom!;
    expect(validPhantomProgress({ ...progress, aftermathComplete: false })).toBe(false);
    expect(
      validPhantomProgress({ ...progress, aftermathComplete: true, flagshipKnown: false }),
    ).toBe(false);
    expect(validPhantomProgress({ ...progress, aftermathComplete: true, freed: [] })).toBe(false);
    const document = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE).saveDocument();
    document.progress[6].phantom = { ...progress, aftermathComplete: true };
    expect(restoreSave(document)).toBeNull();
  });
});

describe("Phantom dock repair runs", () => {
  const [issuer, nearer, farther] = PHANTOM_DESTINATIONS;
  const questId = "activity:6:dockRepairRun";

  function freedDocks() {
    const model = aftermath();
    model.state.prologueSeen = true;
    model.state.started = true;
    const flight = model.state.flight!;
    const half = flight.topology!.side / 2;
    flight.objects = [];
    for (const [id, x] of [
      [issuer, half - 3000],
      [nearer, -half + 2200],
      [farther, half - 25000],
    ] as const) {
      const settlement = ensureDestinationAt(CONTENT, id, { x, y: 0 }, flight);
      settlement.persistent = true;
    }
    const progress = model.state.progress[6];
    progress.known = [...PHANTOM_DESTINATIONS];
    exploreAround(progress, flight.objects);
    model.state.economy.stardust = 1000;
    visit(model, issuer);
    return model;
  }

  function visit(model: GameModel, id: string) {
    const flight = model.state.flight!;
    const point = ensureDestination(CONTENT, id, flight);
    flight.player = { x: point.x, y: point.y };
    flight.velocity = { x: 0, y: 0 };
    flight.dangerFor = 0;
  }

  it("offers only after the finale and chooses the closest other known freed dock by wrapped distance", () => {
    const model = freedDocks();
    const progress = model.state.progress[6];
    const marked = (id: string) => model.map!.places.find((place) => place.id === id)?.repeatable;
    expect(marked(issuer)).toBeFalsy();
    model.choose("continue");
    progress.known = [issuer];
    expect(marked(issuer)).toBeFalsy();
    expect(model.contextAction).not.toBe("talk");

    progress.known.push(farther);
    expect(marked(issuer)).toBe(true);
    const flight = model.state.flight!;
    flight.player.x -= 1200;
    expect(model.targetMarkers(GAME_AREA)).toContainEqual(
      expect.objectContaining({ id: issuer, repeat: true }),
    );
    visit(model, issuer);
    model.interact();
    expect(model.state.dialogue?.context).toBe(`activity:${issuer}`);
    expect(model.state.dialogue?.text).toContain(
      `We're sending a crate of repair parts to ${CONTENT.labels[farther]}. Can you take it over?`,
    );
    model.choose("skip");
    progress.known.push(nearer);
    model.interact();
    expect(model.state.dialogue?.text).toContain(
      `We're sending a crate of repair parts to ${CONTENT.labels[nearer]}. Can you take it over?`,
    );
    model.choose("take");
    expect(model.state.tasks[6]).toMatchObject({
      carrying: true,
      id: "dockRepairRun",
      kind: "activity",
      place: issuer,
      reward: 250,
      rewardIsFinal: true,
      target: { id: nearer },
    });
    expect(model.trackedQuest).toBe(questId);
    expect(model.targetMarkers(GAME_AREA)).toContainEqual(
      expect.objectContaining({ id: nearer, taskCategory: "job" }),
    );
    expect(model.quests.find(({ id }) => id === questId)?.line).toMatchObject({
      destination: nearer,
      reward: "250 Stardust",
      source: issuer,
    });
    const held = model.state.tasks[6]!;
    expect(validActivity({}, 6, { ...held, target: { id: issuer, x: 0, y: 0 } })).toBe(false);
    expect(validActivity({}, 6, { ...held, rewardIsFinal: undefined })).toBe(false);
  });

  it("replaces lost parts at the issuer, keeps the target through Continue and pays one repeatable delivery", () => {
    const model = freedDocks();
    model.choose("continue");
    const finale = structuredClone(model.state.progress[6].phantom);
    const flight = model.state.flight!;
    const station = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      6,
      GALAXY_SIDE,
      flight.player,
    )[0]!;
    ensureStation(CONTENT, station.id, flight);
    model.state.progress[6].stations.push(station.id);
    expect(model.canTeleport(station.id)).toBe(true);
    model.interact();
    model.choose("take");
    expect(model.carrying).toBe(true);
    expect(model.ship.carrying).toMatchObject([{ name: "Crate of repair parts", questId }]);
    expect(model.canTeleport(station.id)).toBe(false);
    expect(model.teleport(station.id)).toBe(false);
    expect(REFUSAL_LINES.carrying).toContain(model.state.notice);
    const accepted = structuredClone(model.state.tasks[6]!);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.state.tasks[6]).toEqual(accepted);
    expect(resumed.trackedQuest).toBe(questId);
    expect(resumed.carrying).toBe(true);

    const task = resumed.state.tasks[6]!;
    expect(task.kind).toBe("activity");
    if (task.kind !== "activity") {
      throw new Error("Repair run did not restore");
    }
    task.carrying = false;
    visit(resumed, nearer);
    expect(resumed.contextAction).not.toBe("deliver");
    visit(resumed, issuer);
    resumed.interact();
    expect(resumed.state.dialogue?.context).toBe(`activityActive:${issuer}`);
    expect(resumed.state.tasks[6]).toEqual(accepted);
    resumed.choose("continue");
    visit(resumed, farther);
    expect(resumed.contextAction).not.toBe("deliver");
    visit(resumed, nearer);
    expect(resumed.contextAction).toBe("deliver");
    const before = resumed.state.economy.stardust;
    resumed.interact();
    expect(resumed.state.economy.stardust).toBe(before + 250);
    expect(resumed.state.tasks[6]).toBeUndefined();
    expect(resumed.state.notice).toBe("Job complete: +250 Stardust");
    expect(resumed.trackedQuest).not.toBe(questId);
    expect(resumed.carrying).toBe(false);
    expect(resumed.state.progress[6].phantom).toEqual(finale);
    resumed.choose("continue");

    const again = relaunch(CONTENT, resumed.save());
    expect(again.state.economy.stardust).toBe(before + 250);
    visit(again, issuer);
    again.interact();
    expect(again.state.dialogue?.context).toBe(`activity:${issuer}`);
    again.choose("take");
    expect(again.state.tasks[6]).toMatchObject({ id: "dockRepairRun" });
    expect(again.state.economy.stardust).toBe(before + 250);
    expect(again.state.progress[6].phantom).toEqual(finale);
  });
});
