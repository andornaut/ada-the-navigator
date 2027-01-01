import { beforeEach, describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING, SPEAKERS } from "../data/conversations.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { radarRanges } from "../data/ranges.ts";
import { STORY_LEAD_TUNING, storyLeadId, storyLeadPool } from "../data/storyLeads.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { endArrivalGrace } from "../testing/arrivalGrace.ts";
import { closeConversation } from "../testing/closeConversation.ts";
import { readStory, relaunch, seedLaunches, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, namedRow } from "../testing/markdownTable.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { CHARTING_RADIUS, exploredPercent, recordFlownPath } from "./explored.ts";
import { GameModel } from "./game/gameModel.ts";
import { storyLeadPercent } from "./storyLead.ts";
import type { GameSave } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
/** A due lead shows at once in galaxy 4 and 6 when no other line has played. */
const QUIET_SECONDS = 3;
/** Longer than the gap after another line, which a due lead waits out. */
const PAST_GAP_SECONDS = CONVERSATION_TUNING.gapSeconds + 2;
/** Farther than the reveal radius, so ground flown this far away leaves a place unfound. */
const UNSEEN = 4000;

/** Each galaxy's possible first places (gameplay/rules.md "Unfound story place"). */
const FIRST: Readonly<Record<GalaxyNumber, readonly string[]>> = {
  1: ["growers"],
  2: ["hub"],
  3: ["whale"],
  4: ["elderLoom"],
  5: ["darkBeacon"],
  6: ["phantomSettlement1", "phantomSettlement2", "phantomSettlement3"],
};

/** A new flight, Ada near the charting circle's edge beyond the reveal radius of the first places. */
function flying(galaxy: GalaxyNumber): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.state.unlocked = [...GALAXY_NUMBERS];
  model.startGalaxy(galaxy);
  const flight = model.state.flight!;
  flight.player = Array.from({ length: 24 }, (_, index) => ({
    x: Math.cos((index * Math.PI) / 12) * 23_000,
    y: Math.sin((index * Math.PI) / 12) * 23_000,
  })).find((point) =>
    sites(model).every(
      (site) => worldDistance(flightWorldContext(flight), point, site) > 2 * UNSEEN,
    ),
  )!;
  return model;
}

/** Where the galaxy's first places stand or are planned to stand. */
function sites(model: GameModel): Vec[] {
  const flight = model.state.flight!;
  return FIRST[flight.galaxy].map(
    (id) =>
      flight.objects.find((object) => object.id === id) ??
      flight.world.notables[id] ??
      model.state.progress[flight.galaxy].requiredSites![id]!,
  );
}

/** Flies the charting circle clear of the first places up to `percent`, or just short of it. */
function explore(model: GameModel, percent: number, short = false): void {
  const flight = model.state.flight!;
  const progress = model.state.progress[flight.galaxy];
  const avoid = sites(model);
  const world = flightWorldContext(flight);
  const step = 2000;
  progress.explored = recordFlownPath(progress.explored, flight.player, flight.player);
  for (let y = -CHARTING_RADIUS; y <= CHARTING_RADIUS; y += step) {
    for (let x = -CHARTING_RADIUS; x <= CHARTING_RADIUS; x += step) {
      const point = { x, y };
      if (avoid.some((site) => worldDistance(world, site, point) < UNSEEN)) {
        continue;
      }
      const next = recordFlownPath(progress.explored, point, point);
      if (exploredPercent(radarRanges(1).places, next) >= percent && short) {
        return;
      }
      progress.explored = next;
      if (exploredPercent(radarRanges(1).places, next) >= percent) {
        return;
      }
    }
  }
  throw new Error(
    `Only ${exploredPercent(radarRanges(1).places, progress.explored)} percent mapped`,
  );
}

const threshold = (model: GameModel) =>
  storyLeadPercent(model.state.flight!.galaxy, model.state.flight!.seed);

const leading = (model: GameModel) =>
  model.conversation?.key.startsWith(storyLeadId(model.state.flight!.galaxy)) ?? false;

/** The set the showing lead's first line comes from. */
const shownSet = (model: GameModel) =>
  storyLeadPool(model.state.flight!.galaxy, true).some(
    ({ lines }) => lines[0]!.text === model.conversation!.text,
  )
    ? "seen"
    : "unseen";

/** Idles in open space, reading every line, until Astra's lead shows. */
function awaitLead(model: GameModel, seconds = 60): boolean {
  for (let time = 0; time < seconds; time += 0.1) {
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(
      ({ kind }) => kind === "destination" || kind === "station",
    );
    model.step(0.1, IDLE);
    if (leading(model)) {
      return true;
    }
  }
  return false;
}

const lead = (model: GameModel) =>
  model.state.progress[model.state.flight!.galaxy].storyLead ?? "none";
const mapPlace = (model: GameModel) => model.map!.places.find(({ id }) => id === lead(model));
const marker = (model: GameModel) =>
  model.targetMarkers(GAME_AREA).find(({ id }) => id === lead(model));

/** A flight whose lead has just shown. */
function led(galaxy: GalaxyNumber): GameModel {
  const model = flying(galaxy);
  explore(model, threshold(model));
  expect(awaitLead(model)).toBe(true);
  return model;
}

/** One hit empties the shield, which jumps Ada home. */
function deplete(model: GameModel): void {
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  flight.objects = [];
  flight.shield = CONTENT.tuning.hazardDamage;
  flight.shots.push({
    ...flight.player,
    damage: 1,
    enemy: true,
    hitIds: [],
    id: "test:hit",
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
  });
  model.step(0.01, IDLE);
  expect(model.state.flight).toBeNull();
}

beforeEach(() => {
  seedLaunches(839);
});

describe("the lead's place tag", () => {
  it("is a bare ? on Astra's line, and gone from Ada's reply", () => {
    const model = led(3);
    expect(model.conversation?.place).toMatchObject({
      place: { id: lead(model), identified: false },
    });
    expect(model.conversation?.place).not.toHaveProperty("name");
    model.dismissConversation();
    expect(model.conversation).toMatchObject({ speaker: "ada" });
    expect(model.conversation).not.toHaveProperty("place");
  });

  it("is the icon alone when the speaker is the place", () => {
    const model = flying(4);
    const at = sites(model)[0]!;
    model.state.flight!.player = { ...at };
    for (let time = 0; time < 2; time += 0.1) {
      model.step(0.1, IDLE);
      model.targetMarkers(GAME_AREA).forEach(({ id }) => model.markerTargetDisplayed(id));
    }
    const id = FIRST[4][0]!;
    const named = (speaker: "astra" | "elderLoom") => {
      const line = { sendsTo: id, speaker, text: "Come and see me." };
      const view = Object.assign(Object.create(model) as GameModel, { taggedLine: null });
      return view.linePlace(model.state.flight!, { line }, SPEAKERS[speaker].name);
    };
    expect(named("astra")).toMatchObject({ name: "Elder Loom", place: { symbol: "person" } });
    expect(named("elderLoom")).not.toHaveProperty("name");
  });
});

describe("a lost pilot who flies straight out", () => {
  it.each([true, false])("gets the lead beyond the charting circle only: %s", (beyond) => {
    const model = flying(1);
    const flight = model.state.flight!;
    const { x, y } = flight.player;
    const scale = (CHARTING_RADIUS + (beyond ? 50 : -50)) / Math.hypot(x, y);
    flight.player = { x: x * scale, y: y * scale };
    expect(awaitLead(model)).toBe(beyond);
  });
});

describe("the drawn percentage", () => {
  it("takes every whole number of rules.md's range about equally often", () => {
    const row = namedRow(gameplayDoc("rules.md"), "Astra's lead line");
    const { least, most } = STORY_LEAD_TUNING.mapped;
    expect(row.Value).toBe(`${least}% to ${most}%`);
    const seeds = 21_000;
    for (const galaxy of GALAXY_NUMBERS) {
      const counts = new Map<number, number>();
      for (let seed = 0; seed < seeds; seed++) {
        const percent = storyLeadPercent(galaxy, seed);
        counts.set(percent, (counts.get(percent) ?? 0) + 1);
      }
      expect([...counts.keys()].sort((a, b) => a - b)).toEqual(
        Array.from({ length: most - least + 1 }, (_, index) => least + index),
      );
      expect(Math.min(...counts.values())).toBeGreaterThan(850);
      expect(Math.max(...counts.values())).toBeLessThan(1150);
    }
  });

  it("differs between galaxies on one seed", () => {
    const draws = GALAXY_NUMBERS.map((galaxy) => storyLeadPercent(galaxy, 839));
    expect(new Set(draws).size).toBeGreaterThan(1);
  });
});

describe("Astra's lead copy", () => {
  it.each([
    [false, "Not yet seen. These", "Already seen, with"],
    [true, "Already seen, with", "First landmark chart"],
  ])("plays player-copy.md's two exchanges a galaxy with the place seen %s", (seen, from, to) => {
    const doc = gameplayDoc("player-copy.md");
    const copy = doc.slice(doc.indexOf(from), doc.indexOf(to)).replace(/\s+/g, " ");
    for (const galaxy of GALAXY_NUMBERS) {
      const pool = storyLeadPool(galaxy, seen);
      expect(pool).toHaveLength(2);
      for (const { lines } of pool) {
        const [astra, ada] = lines;
        const mood = ada!.mood ? ` (${ada!.mood})` : "";
        expect(copy).toContain(`- Astra: "${astra!.text}" Ada: "${ada!.text}"${mood}`);
      }
    }
  });

  it("draws either exchange", () => {
    const heard = new Set<string>();
    for (let seed = 1; seed <= 12 && heard.size < 2; seed++) {
      seedLaunches(seed);
      heard.add(led(4).conversation!.text);
    }
    expect(heard).toEqual(new Set(storyLeadPool(4, false).map(({ lines }) => lines[0]!.text)));
  });
});

/** One galaxy with a single possible first place and the one that draws it from three. */
const SAMPLED = [4, 6] as const;

describe("the unfound story place", () => {
  it.each(GALAXY_NUMBERS)("shows in galaxy %i as a tracked `?` at any distance", (galaxy) => {
    const model = led(galaxy);
    const id = lead(model);
    expect(FIRST[galaxy]).toContain(id);
    expect(mapPlace(model)).toMatchObject({
      identified: false,
      label: "",
      taskCategory: "story",
      tracked: "story",
    });
    expect(marker(model)).toMatchObject({
      identified: false,
      taskCategory: "story",
      trackedLabel: "Unknown signal",
    });
    const flight = model.state.flight!;
    const place = flight.objects.find((object) => object.id === id)!;
    expect(worldDistance(flightWorldContext(flight), flight.player, place)).toBeGreaterThan(3000);
    expect(mapPlace(model)).toMatchObject({ identified: false });
    model.markerTargetDisplayed(id);
    expect(mapPlace(model)).toMatchObject({ identified: true });
  });

  it("stays quiet below the drawn percentage and shows once above it", () => {
    const model = flying(4);
    explore(model, threshold(model), true);
    expect(awaitLead(model, QUIET_SECONDS)).toBe(false);
    expect(model.state.progress[4].storyLead).toBeUndefined();
    explore(model, threshold(model));
    expect(awaitLead(model)).toBe(true);
    closeConversation(model);
    explore(model, threshold(model) + 2);
    expect(awaitLead(model, PAST_GAP_SECONDS)).toBe(false);
  });

  it.each(SAMPLED)("keeps galaxy %i's place through every way back to flight", (galaxy) => {
    let model = led(galaxy);
    const id = lead(model);
    const { x, y } = mapPlace(model)!;
    const percent = threshold(model);
    // Only the first page has shown.
    closeConversation(model);
    const kept = () => {
      model.step(0.1, IDLE);
      expect(lead(model)).toBe(id);
      expect(mapPlace(model)).toMatchObject({ identified: false, x, y });
      expect(threshold(model)).toBe(percent);
      expect(awaitLead(model, QUIET_SECONDS)).toBe(false);
    };
    model = relaunch(CONTENT, model.save());
    kept();
    model.state.flight!.dangerFor = 0;
    model.returnHome();
    readStory(model);
    model.startGalaxy(galaxy);
    kept();
    for (const next of [1, galaxy] as const) {
      model.state.flight!.dangerFor = 0;
      model.openGalaxyMap();
      model.viewGalaxy(ROUTE_POSITION[next]);
      model.jump();
      readStory(model);
      expect(model.state.flight!.galaxy).toBe(next);
    }
    kept();
    deplete(model);
    model = relaunch(CONTENT, model.save());
    model.startGalaxy(galaxy);
    kept();
  });
});

describe("Phantom's lead once another settlement starts the quest", () => {
  /** Puts a settlement other than `id` on screen, its blockade unbroken. */
  const seeAnother = (model: GameModel, id?: string) => {
    const { x, y } = sites(model)[FIRST[6].findIndex((place) => place !== id)]!;
    model.state.flight!.player = { x: x + 170, y };
    model.step(0.000001, IDLE);
    expect(model.quests.map((entry) => entry.id)).toContain("story:6:0");
  };

  it("keeps the led place tracked on the map, without the story's tint", () => {
    const model = led(6);
    seeAnother(model, lead(model));
    expect(model.state.flight!.track).toEqual({ id: lead(model), kind: "point" });
    expect(mapPlace(model)).toMatchObject({ identified: false, taskCategory: "generic" });
  });

  it("no longer comes", () => {
    const model = flying(6);
    const away = { ...model.state.flight!.player };
    seeAnother(model);
    model.state.flight!.player = away;
    explore(model, threshold(model));
    expect(awaitLead(model, PAST_GAP_SECONDS)).toBe(false);
  });
});

describe("the line's set", () => {
  it.each([
    ["sensed", "unseen"],
    ["identified", "seen"],
  ] as const)("for a place %s since the line was queued is %s", (found, set) => {
    const model = flying(4);
    // Another line shows first, so Astra's lead waits its turn.
    model.step(0.1, IDLE);
    expect(model.conversation).not.toBeNull();
    explore(model, threshold(model));
    model.step(0.1, IDLE);
    expect(leading(model)).toBe(false);
    const progress = model.state.progress[4];
    (progress.markerKnowledge ??= {}).elderLoom = found;
    expect(awaitLead(model)).toBe(true);
    expect(shownSet(model)).toBe(set);
    expect(mapPlace(model)).toMatchObject({
      identified: set === "seen",
      taskCategory: "story",
      tracked: "story",
    });
    closeConversation(model);
  });

  it.each(SAMPLED)("is the seen one in galaxy %i for a place seen without a visit", (galaxy) => {
    const model = flying(galaxy);
    const store = (model.state.progress[galaxy].markerKnowledge ??= {});
    for (const id of FIRST[galaxy]) {
      store[id] = "identified";
    }
    explore(model, threshold(model));
    expect(awaitLead(model)).toBe(true);
    expect(shownSet(model)).toBe("seen");
    expect(mapPlace(model)).toMatchObject({ identified: true, taskCategory: "story" });
  });

  it("waits while the place is on screen", () => {
    const model = flying(4);
    explore(model, threshold(model));
    const flight = model.state.flight!;
    const [site] = sites(model);
    const away = { ...flight.player };
    flight.player = { x: site!.x + 300, y: site!.y };
    expect(awaitLead(model, QUIET_SECONDS)).toBe(false);
    model.markerTargetDisplayed("elderLoom");
    flight.player = away;
    expect(awaitLead(model)).toBe(true);
    expect(shownSet(model)).toBe("seen");
  });

  it("does not play once the quest has started", () => {
    const model = flying(3);
    explore(model, threshold(model));
    Object.assign(model.state.progress[3], { introduced: true, stage: 1 });
    model.state.progress[3].known.push("whale");
    expect(awaitLead(model, QUIET_SECONDS)).toBe(false);
  });
});

describe("what Ada tracks", () => {
  it("stays on another point", () => {
    const model = flying(4);
    explore(model, threshold(model));
    model.state.flight!.track = { id: "needleEye", kind: "point" };
    expect(awaitLead(model)).toBe(true);
    expect(model.state.flight!.track).toEqual({ id: "needleEye", kind: "point" });
    expect(mapPlace(model)).toMatchObject({ identified: false, taskCategory: "story" });
    expect(mapPlace(model)).not.toHaveProperty("tracked");
  });

  it("stays on a job", () => {
    const model = flying(4);
    explore(model, threshold(model));
    model.state.progress[4].charted = ["landmark:4:0"];
    model.state.progress[4].unsoldCharts = ["landmark:4:0"];
    model.state.flight!.track = { id: "charts:4", kind: "quest" };
    expect(model.trackedQuest).toBe("charts:4");
    expect(awaitLead(model)).toBe(true);
    expect(model.trackedQuest).toBe("charts:4");
  });
});

describe("the saved lead", () => {
  it("clears on Restart", () => {
    const model = led(4);
    model.backToTitle();
    model.restart();
    expect(model.state.progress[4].storyLead).toBeUndefined();
    expect(model.state.seenConversations).not.toContain(storyLeadId(4));
  });

  it("restores a save without one, which then gets its line", () => {
    const model = flying(4);
    explore(model, threshold(model));
    const saved = model.save();
    expect(saved).not.toContain("storyLead");
    const resumed = relaunch(CONTENT, saved);
    expect(resumed.state.flight!.seed).toBe(model.state.flight!.seed);
    expect(awaitLead(resumed)).toBe(true);
  });

  it("rejects a place that is not the galaxy's first, lacks its point or is no place", () => {
    const saved = led(4).save();
    const restored = (change: object) => {
      const save = JSON.parse(saved) as GameSave;
      Object.assign(save.progress[4], change);
      return SAVE_RESTORE.restoreGameSave(CONTENT, save);
    };
    expect(restored({})).not.toBeNull();
    for (const change of [{ storyLead: "needleEye" }, { requiredSites: {} }, { storyLead: true }]) {
      expect(restored(change), JSON.stringify(change)).toBeNull();
    }
  });
});
