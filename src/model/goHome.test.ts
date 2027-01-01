import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { GALAXY_ID, ROUTE, ROUTE_POSITION } from "../data/galaxies.ts";
import { GO_HOME_LINES } from "../data/goHomeCopy.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { friendStoryOver } from "../testing/friendStories.fixture.ts";
import { readStory, relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, markdownSection, markdownTable } from "../testing/markdownTable.ts";
import { ensureDestination } from "./flight/index.ts";
import { GameModel, newGameState } from "./game/gameModel.ts";

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

/** A flight in `galaxy` with its story done but for the visit home, on a save with no line heard. */
function homeLeft(galaxy: GalaxyNumber = 3): GameModel {
  const initial = newGameState();
  initial.started = initial.prologueSeen = true;
  const reached = ROUTE.slice(0, ROUTE_POSITION[galaxy]);
  initial.unlocked = [...reached];
  for (const id of reached) {
    Object.assign(initial.progress[id], {
      ...friendStoryOver(id),
      holodisk: true,
      introduced: true,
      opened: true,
      questComplete: true,
      resolved: id !== galaxy,
    });
  }
  expect(restoreSave(initial)).not.toBeNull();
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, initial);
  model.state.rivetGift = true;
  model.startGalaxy(galaxy);
  expect(model.state.flight?.galaxy).toBe(galaxy);
  return model;
}

/** Steps flight, reading the box as the scene does, and returns the lines it showed. */
function linesShown(model: GameModel, seconds: number): string[] {
  const shown = new Set<string>();
  for (let time = 0; time < seconds; time += 0.25) {
    model.step(0.25, idle);
    model.state.flight!.dangerFor = 0;
    const line = model.conversation;
    if (line) {
      shown.add(line.text);
    }
  }
  return [...shown];
}

describe("Go home on Use", () => {
  it.each([1, 6] as const)("is offered with no target and Astra's line in galaxy %i", (galaxy) => {
    const model = homeLeft(galaxy);
    expect(model.useView).toEqual({
      action: "home",
      glyph: "home",
      label: CONTENT.labels.goHome,
    });
    expect(linesShown(model, 1)).toContain(GO_HOME_LINES[galaxy]);
    // Her own line does not hide the button it names.
    expect(model.contextAction).toBe("home");
  });

  it("says the lines Gameplay records", () => {
    const table = markdownTable(
      markdownSection(gameplayDoc("player-copy.md"), "## Go home lines"),
      "Galaxy",
      "Astra",
    );
    expect(table.rows.map(([name, line]) => [name!.toLowerCase(), line])).toEqual(
      ROUTE.map((galaxy) => [GALAXY_ID[galaxy], GO_HOME_LINES[galaxy]]),
    );
  });

  it("gives way to a place in range", () => {
    const model = homeLeft();
    const flight = model.state.flight!;
    const place = ensureDestination(CONTENT, "marlo", flight);
    model.state.progress[3].known.push("marlo");
    flight.player = { x: place.x, y: place.y };
    expect(model.contextAction).toBeDefined();
    expect(model.contextAction).not.toBe("home");
  });

  it.each<[string, (model: GameModel) => void]>([
    ["before the holodisk", (model) => (model.state.progress[3].holodisk = false)],
    ["before the space quest", (model) => (model.state.progress[3].questComplete = false)],
    ["after the home resolution", (model) => (model.state.progress[3].resolved = true)],
    ["in danger", (model) => (model.state.flight!.dangerFor = 1)],
    ["while towing", (model) => (model.state.flight!.tow = { x: 0, y: 0 })],
    [
      "while carrying a delivery",
      (model) => {
        model.state.tasks[3] = {
          carrying: true,
          id: "delivery",
          kind: "job",
          reward: 1,
          station: "",
          target: { id: "", x: 0, y: 0 },
          type: "delivery",
        } as never;
      },
    ],
    [
      "during a card",
      (model) =>
        (model.state.dialogue = { choices: [], context: "marlo", text: "Card", title: "Marlo" }),
    ],
    [
      "during a story scene",
      (model) => (model.state.flight!.storyScene = { at: 0, id: "blocked", lineDue: true }),
    ],
  ])("hides %s", (_when, change) => {
    const model = homeLeft();
    change(model);
    expect(model.contextAction).not.toBe("home");
  });

  it("opens the galaxy map on Earth over the same flight, which closing it resumes", () => {
    const model = homeLeft();
    const flight = model.state.flight;
    model.step(0.01, { ...idle, use: true });
    expect(model.galaxyMapGoesHome).toBe(true);
    expect(model.state.flight).toBe(flight);
    model.closeGalaxyMap();
    expect(model.galaxyMapOpen).toBe(false);
    expect(model.state.flight).toBe(flight);
    expect(model.contextAction).toBe("home");
    // The local map's Galaxies opens the same map as before.
    model.openGalaxyMap();
    expect(model.galaxyMapGoesHome).toBe(false);
  });

  it("stays through a reload until the home resolution ends, and says its line once", () => {
    const model = homeLeft();
    expect(linesShown(model, 1)).toContain(GO_HOME_LINES[3]);
    const resumed = relaunch(CONTENT, model.save());
    expect(resumed.contextAction).toBe("home");
    expect(linesShown(resumed, 20)).not.toContain(GO_HOME_LINES[3]);
    const next = ROUTE[ROUTE_POSITION[3]]!;
    expect(resumed.opensAfterHome(next)).toBe(true);
    resumed.returnHome();
    readStory(resumed);
    expect(resumed.isUnlocked(next)).toBe(true);
    expect(resumed.opensAfterHome(next)).toBe(false);
    resumed.viewGalaxy(ROUTE_POSITION[3]);
    resumed.jump();
    expect(resumed.state.flight?.galaxy).toBe(3);
    expect(resumed.contextAction).not.toBe("home");
  });

  it("keeps the line waiting until Go home shows", () => {
    const model = homeLeft();
    const flight = model.state.flight!;
    flight.tow = { x: flight.player.x, y: flight.player.y };
    expect(linesShown(model, 1)).not.toContain(GO_HOME_LINES[3]);
    delete flight.tow;
    expect(linesShown(model, 1)).toContain(GO_HOME_LINES[3]);
  });
});
