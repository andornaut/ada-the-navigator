import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import {
  galaxyProjects,
  PROJECT_INTRODUCTIONS,
  PROJECT_RELAYS,
  projectsWelcomeKey,
} from "../data/projects.ts";
import { STATION_KEEPER_COPY, STATION_WELCOMES } from "../data/stationCopy.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { supportEntropy } from "../testing/launch.ts";
import { chartsPrice } from "./chartSales.ts";
import { ensureStation } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";

const COPY = readFileSync(new URL("../../gameplay/player-copy.md", import.meta.url), "utf8");
const ECONOMY_DOC = readFileSync(new URL("../../gameplay/economy.md", import.meta.url), "utf8");
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const ORIGIN = { x: 0, y: 0 };
const GALAXY_NAMES: Readonly<Record<string, GalaxyNumber>> = {
  Andromeda: 5,
  Cartwheel: 2,
  Needle: 4,
  Sunflower: 1,
  Whirlpool: 3,
};
const PROJECT_GALAXIES = GALAXY_NUMBERS.filter((galaxy) => galaxyProjects(galaxy).length > 0);

/** A calm flight in a galaxy with every lesson and its arrival heard, nothing in reach. */
function flying(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.prologueSeen = true;
  model.state.seenConversations.push("lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust");
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(galaxy);
  calm(model);
  return model;
}

function calm(model: GameModel): void {
  model.state.dialogue = null;
  const flight = model.state.flight!;
  flight.objects = [];
  flight.shots = [];
  flight.dangerFor = 0;
}

/** Completes the galaxy's space story and Earth resolution, which unlocks its projects. */
function resolve(model: GameModel, galaxy: GalaxyNumber): void {
  Object.assign(model.state.progress[galaxy], {
    holodisk: true,
    questComplete: true,
    resolved: true,
  });
}

/** The saved game continued in a new model: the next flight in its galaxy. */
function resumed(model: GameModel): GameModel {
  const next = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
  next.continueGame();
  calm(next);
  return next;
}

/** Places Ada at rest at a point, out of danger. */
function at(model: GameModel, point: Vec): void {
  const flight = model.state.flight!;
  flight.player = { x: point.x, y: point.y };
  flight.velocity = { x: 0, y: 0 };
  flight.dangerFor = 0;
  model.state.dialogue = null;
}

/** The galaxy's station nearest its origin, discovered and placed in the flight. */
function nearestStation(model: GameModel) {
  const flight = model.state.flight!;
  const near = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    flight.galaxy,
    40_000,
    ORIGIN,
  );
  const [station] = near.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  ensureStation(CONTENT, station!.id, flight);
  const stations = model.state.progress[flight.galaxy].stations;
  if (!stations.includes(station!.id)) {
    stations.push(station!.id);
  }
  return station!;
}

/** Docks at the galaxy's nearest station by Use and returns the Station welcome's sentences. */
function dock(model: GameModel): string {
  const station = nearestStation(model);
  at(model, station);
  model.interact();
  expect(model.state.docked).toBe(station.id);
  return model.dockWelcome()?.line ?? "";
}

/**
 * Holds Ada still for a while and returns every line heard. A projects relay plays out line by
 * line; a tap dismisses any other conversation. Each line shows for at least
 * `CONVERSATION_TUNING.lineSeconds`, so one-second steps hear every line.
 */
function listen(model: GameModel, seconds: number, until?: string) {
  const flight = model.state.flight!;
  const point = { ...flight.player };
  const heard: { key: string; mood: string; speaker: string; text: string }[] = [];
  const step = 1;
  for (let waited = 0; waited < seconds; waited += step) {
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "enemy" && object.kind !== "hazard" && object.kind !== "debris",
    );
    flight.shots = [];
    at(model, point);
    model.step(step, idle);
    model.dismissNotice();
    const line = model.conversation;
    if (line) {
      if (!heard.some(({ key }) => key === line.key)) {
        heard.push({ key: line.key, mood: line.mood, speaker: line.speaker, text: line.text });
      }
      if (line.key === until) {
        break;
      }
      if (!line.key.startsWith("projects:relay:")) {
        model.dismissConversation();
      }
    }
  }
  return heard;
}

const relayed = <Line extends { readonly key: string }>(
  heard: readonly Line[],
  galaxy: GalaxyNumber,
): Line[] => heard.filter(({ key }) => key.startsWith(`projects:relay:${galaxy}:`));

describe("projects introduction", () => {
  it("relays each galaxy's projects message in player-copy.md's words", () => {
    const start = COPY.indexOf("### Projects introduction");
    const section = COPY.slice(start, COPY.indexOf("\n### ", start));
    const prose = section.replace(/\s+/gu, " ");
    const rows = [
      ...section.matchAll(/^\| (\w+) +\| ([^|]+?) +\| "([^"]+)" +\| "([^"]+)" +\|$/gmu),
    ].map(
      ([, galaxy, name, first, second]) =>
        [GALAXY_NAMES[galaxy!], { lines: [first, second], name }] as const,
    );
    expect(rows).toHaveLength(5);
    expect(Object.fromEntries(rows)).toEqual(PROJECT_INTRODUCTIONS);
    expect(PROJECT_GALAXIES).toEqual(rows.map(([galaxy]) => galaxy).sort());
    expect(prose).toContain(
      'Astra speaks the whole relay: "Message from {name}.", then the character\'s lines below as ' +
        "consecutive Astra lines, then Astra's own: \"They'll remember you helped, Ada. You might " +
        'need a friend later.", then Ada: "Count me in!" (happy).',
    );
    expect(prose).toContain(`"${STATION_KEEPER_COPY.projects}"`);
    expect(PROJECT_RELAYS).toHaveLength(rows.length);
    for (const [galaxy, { lines, name }] of rows) {
      expect(PROJECT_RELAYS.find(({ id }) => id === `projects:relay:${galaxy}`)).toMatchObject({
        lines: [
          { speaker: "astra", text: `Message from ${name}.` },
          ...lines.map((text) => ({ speaker: "astra", text })),
          {
            speaker: "astra",
            text: "They'll remember you helped, Ada. You might need a friend later.",
          },
          { mood: "happy", speaker: "ada", text: "Count me in!" },
        ],
        repeat: "never",
        trigger: { galaxy, kind: "projects" },
      });
    }
  });

  it("relays projects on the first unlocked flight and keeps the receipt across Continue", () => {
    const galaxy = 1;
    const before = flying(galaxy);
    expect(relayed(listen(before, 25), galaxy)).toEqual([]);
    resolve(before, galaxy);
    const first = resumed(before);
    expect(
      relayed(listen(first, 120, "projects:relay:1:4"), galaxy).map(({ mood, speaker, text }) => ({
        mood,
        speaker,
        text,
      })),
    ).toEqual(
      PROJECT_RELAYS.find(({ id }) => id === "projects:relay:1")!.lines.map((line) => ({
        mood: "neutral",
        ...line,
      })),
    );
    expect(first.state.seenConversations).toContain("projects:relay:1");
    expect(relayed(listen(resumed(first), 25), galaxy)).toEqual([]);
  }, 60_000);

  it("gives Astra's project reminders and the keepers' invitations player-copy.md's words", () => {
    const start = COPY.indexOf("### Project reminders");
    const section = COPY.slice(start, COPY.indexOf("\n### ", start));
    const rows = [...section.matchAll(/^\| (\w+)[^|]* \| "([^"]+)" +\|$/gmu)];
    expect(
      Object.fromEntries(rows.map(([, galaxy, text]) => [GALAXY_NAMES[galaxy!] ?? 6, text])),
    ).toEqual(CONTENT.premise.projectReminders);
    expect([...section.matchAll(/^\d\. "([^"]+)"$/gmu)].map(([, line]) => line)).toEqual(
      STATION_KEEPER_COPY.projectInvitations,
    );
  });

  it("relays no projects message in Phantom, which has none", () => {
    expect(PROJECT_INTRODUCTIONS[6]).toBeUndefined();
    expect(PROJECT_RELAYS.some(({ trigger }) => "galaxy" in trigger && trigger.galaxy === 6)).toBe(
      false,
    );
  });

  it("adds the keeper's projects line to the galaxy's first docking after unlock only", () => {
    const model = flying(1);
    expect(dock(model)).not.toContain(STATION_KEEPER_COPY.projects);
    model.undock();
    expect(model.state.seenConversations).not.toContain(projectsWelcomeKey(1));

    resolve(model, 1);
    const unlocked = resumed(model);
    const welcome = dock(unlocked);
    expect(welcome.split(STATION_KEEPER_COPY.projects)).toHaveLength(2);
    expect(welcome.indexOf(STATION_KEEPER_COPY.projects)).toBeGreaterThan(0);
    expect(unlocked.state.seenConversations).toContain(projectsWelcomeKey(1));
    unlocked.undock();
    expect(dock(unlocked)).not.toContain(STATION_KEEPER_COPY.projects);
    unlocked.undock();
    expect(dock(resumed(unlocked))).not.toContain(STATION_KEEPER_COPY.projects);
  });

  it("puts the projects line in the chart line's place, before it, on a first welcome", () => {
    const model = flying(1);
    resolve(model, 1);
    const [first, second] = landmarkSites({}, 1);
    model.state.progress[1].charted.push(first!.id, second!.id);
    model.state.progress[1].unsoldCharts = [first!.id, second!.id];
    const welcome = dock(model);
    const opening = [
      STATION_WELCOMES[1].done!.first[0],
      STATION_KEEPER_COPY.projects,
      `You've been busy! Here's ${chartsPrice({}, 1, [first!.id, second!.id])} Stardust for your 2 new charts.`,
    ].join(" ");
    expect(welcome).toBe(opening);
  });

  it("keeps each galaxy's projects line to its own galaxy", () => {
    const model = flying(1);
    resolve(model, 3);
    expect(dock(model)).not.toContain(STATION_KEEPER_COPY.projects);
    expect(model.state.seenConversations).not.toContain(projectsWelcomeKey(1));
    expect(model.state.seenConversations).not.toContain(projectsWelcomeKey(3));
  });

  it("offers Projects beside Jobs only once the galaxy's projects unlock, never in Phantom", () => {
    expect(ECONOMY_DOC.replace(/\s+/gu, " ")).toContain(
      "Jobs and Community projects are separate Station tabs, each opening its own page; the " +
        "Projects tab appears once the galaxy's projects unlock, so Phantom never shows it.",
    );
    const model = flying(1);
    dock(model);
    expect(model.stationServices?.projects).toBe(false);
    resolve(model, 1);
    expect(model.stationServices?.projects).toBe(true);

    const phantom = flying(6);
    resolve(phantom, 6);
    phantom.state.docked = nearestStation(phantom).id;
    expect(phantom.stationServices?.projects).toBe(false);
  });
});
