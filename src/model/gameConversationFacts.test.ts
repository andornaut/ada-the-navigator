import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch } from "../testing/launch.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { ConversationDirector } from "./conversations/flight/index.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightStationContext, type StationSite, worldStationsNear } from "./stations/index.ts";

afterEach(() => vi.restoreAllMocks());

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const instanceOf = (key: string) => key.slice(0, key.lastIndexOf(":"));

/** Galaxy one's flight with its opening lines heard, the dock lesson excepted. */
function fly(model: GameModel): void {
  model.state.seenConversations.push("arrival:1", "lesson:move", "lesson:aim", "lesson:stardust");
  model.startGalaxy(1);
}

/** The flight's stations, nearest its start first. */
function stations(model: GameModel): StationSite[] {
  const flight = model.state.flight!;
  return worldStationsNear(flightStationContext(flight), ECONOMY, flight.galaxy, 40_000, {
    x: 0,
    y: 0,
  }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
}

/** Places Ada at rest at a station loaded into the flight, out of danger. */
function hold(model: GameModel, station: StationSite): void {
  const flight = model.state.flight!;
  ensureStation(CONTENT, station.id, flight);
  flight.objects = flight.objects.filter(
    ({ kind }) => !["debris", "enemy", "hazard", "rock"].includes(kind),
  );
  flight.shots = [];
  flight.player = { x: station.x, y: station.y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
}

/** Holds Ada at a station for a minute, past the conversation gap, and returns the lines shown. */
function listenAt(model: GameModel, station: StationSite): string[] {
  const shown: string[] = [];
  for (let step = 0; step < 60 && model.state.mode === "space"; step++) {
    hold(model, station);
    model.step(1, idle);
    model.dismissNotice();
    const line = model.conversation;
    if (line) {
      shown.push(instanceOf(line.key));
      model.dismissConversation();
    }
  }
  return shown;
}

/** Docks at a station Ada already knows, so no discovery offers the dock lesson, and undocks. */
function dockKnown(model: GameModel, station: StationSite): void {
  model.state.progress[1].stations.push(station.id);
  hold(model, station);
  model.interact();
  expect(model.state.docked).toBe(station.id);
  model.undock();
  expect(model.state.seenConversations).not.toContain("lesson:dock");
}

describe("Game conversation eligibility facts", () => {
  it("reads live flight identity and progress through title, Continue and restart", () => {
    const attachment = vi.spyOn(ConversationDirector.prototype, "setEligibilityReader");
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    expect(attachment).toHaveBeenCalledTimes(1);
    const read = attachment.mock.calls[0]![0];
    expect(read()).toEqual({ galaxy: null, holodisks: 0, questComplete: false, resolved: false });
    model.state.unlocked.push(4);
    model.startGalaxy(4);
    expect(read()).toEqual({ galaxy: 4, holodisks: 0, questComplete: false, resolved: false });
    model.state.progress[1].holodisk = true;
    model.state.progress[4].questComplete = true;
    expect(read()).toEqual({ galaxy: 4, holodisks: 1, questComplete: true, resolved: false });
    model.state.progress[4].resolved = true;
    expect(read().resolved).toBe(true);
    model.backToTitle();
    expect(read()).toEqual({ galaxy: null, holodisks: 1, questComplete: false, resolved: false });
    model.continueGame();
    expect(read()).toEqual({ galaxy: 4, holodisks: 1, questComplete: true, resolved: true });
    model.backToTitle();
    model.restart();
    expect(read()).toEqual({ galaxy: null, holodisks: 0, questComplete: false, resolved: false });
  });

  it("shows a once-only line again in a campaign restarted in the same session", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    const opening = () => {
      model.startGalaxy(1);
      const shown: string[] = [];
      for (let step = 0; step < 40 && model.state.mode === "space"; step++) {
        model.step(0.05, idle);
        model.dismissNotice();
        const line = model.conversation;
        if (line) {
          shown.push(instanceOf(line.key));
          model.dismissConversation();
        }
      }
      return shown;
    };
    expect(opening()).toContain("lesson:move");
    expect(model.state.seenConversations).toContain("lesson:move");
    model.backToTitle();
    model.restart();
    expect(model.state.seenConversations).toEqual([]);
    expect(model.conversation).toBeNull();
    expect(opening()).toContain("lesson:move");
    expect(model.state.seenConversations).toContain("lesson:move");
  });

  it("teaches docking in a campaign restarted after a docking", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    fly(model);
    dockKnown(model, stations(model)[0]!);
    model.backToTitle();
    model.restart();
    fly(model);
    expect(listenAt(model, stations(model)[0]!)).toContain("lesson:dock");
  });

  it("skips the dock lesson in a later flight and a resumed one after a docking", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    fly(model);
    const [near, far] = stations(model);
    expect(far).toBeDefined();
    dockKnown(model, near!);
    const resumed = relaunch(CONTENT, model.save());
    expect(listenAt(resumed, far!)).not.toContain("lesson:dock");
    expect(resumed.state.seenConversations).toContain("lesson:dock");

    model.returnHome();
    expect(model.state.mode).toBe("home");
    model.startGalaxy(1);
    expect(listenAt(model, far!)).not.toContain("lesson:dock");
    expect(model.state.seenConversations).toContain("lesson:dock");
  });

  it("never exposes a lower-priority line hidden by a notice or the title screen", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    const exposure = vi.spyOn(ConversationDirector.prototype, "showing", "get");
    model.state.notice = "Notice";
    const seen = [...model.state.seenConversations];
    expect(model.conversation).toBeNull();
    expect(exposure).not.toHaveBeenCalled();
    expect(model.state.seenConversations).toEqual(seen);
    model.dismissNotice();
    model.state.dialogue = { choices: [], context: "panel", text: "", title: "" };
    expect(model.conversation).toBeNull();
    expect(exposure).not.toHaveBeenCalled();
    model.state.dialogue = null;
    model.state.docked = "station:0,0";
    expect(model.conversation).toBeNull();
    expect(exposure).not.toHaveBeenCalled();
    model.state.docked = null;
    expect(model.conversation).not.toBeNull();
    expect(exposure).toHaveBeenCalledTimes(1);
    model.backToTitle();
    exposure.mockClear();
    expect(model.conversation).toBeNull();
    expect(exposure).not.toHaveBeenCalled();
  });
});
