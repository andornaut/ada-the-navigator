import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

function room() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.started = true;
  model.state.prologueSeen = true;
  model.state.progress[1].opened = true;
  model.continueGame();
  expect(model.roomPage).toBe(true);
  return model;
}

describe("Pause Map", () => {
  it("offers no Map in Ada's room, whose Menu has none, and leaves the page as it is", () => {
    const model = room();
    const before = model.storyView;
    expect(model.map).toBeNull();
    expect(model.openGalaxyMap()).toBe(false);
    expect(model.screen).toBe("story");
    expect(model.storyView).toEqual(before);
    expect(model.roomPage).toBe(true);
  });

  it("has no local map on the boarding pages", () => {
    const model = room();
    model.storyNext();
    const page = model.storyView;
    expect(model.map).toBeNull();
    expect(model.openGalaxyMap()).toBe(false);
    expect(model.storyView).toEqual(page);
  });

  it("reads the local map with a suspended choice while galaxy switching restores the choice", () => {
    const model = room();
    model.startGalaxy(1);
    // The choice belongs to the station Ada is at, so it stays suspended there.
    const flight = model.state.flight!;
    const stations = flightStationContext(flight);
    const [site] = worldStationsNear(stations, ECONOMY, 1, 40000, flight.player);
    const station = ensureStation(CONTENT, site!.id, flight)!;
    model.state.progress[1].stations.push(station.id);
    flight.player = { x: station.x, y: station.y };
    model.state.dialogue = {
      choices: [
        { id: "take", label: "Take" },
        { id: "leave", label: "Leave" },
      ],
      context: "choice",
      text: "",
      title: "",
    };
    model.closeInteraction();
    expect(model.map).not.toBeNull();
    expect(model.state.dialogue).toBeNull();
    expect(model.openGalaxyMap()).toBe(false);
    expect(model.state.dialogue?.context).toBe("choice");
  });
});
