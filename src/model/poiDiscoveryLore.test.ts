import { seededRandom } from "@andornaut/game-kit/runtime/random";
import { expect, it } from "vitest";

import { ANDROMEDA_PIP_USE_LINES, ANDROMEDA_PLACES } from "../data/andromeda.ts";
import { WHIRLPOOL_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT as GAME_CONTENT } from "../data/content.ts";
import { CONVERSATION_TUNING, CONVERSATIONS } from "../data/conversations.ts";
import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS, ROUTE_POSITION } from "../data/galaxies.ts";
import { GALAXY_LANDMARK_KINDS, LANDMARK_KINDS, landmarkKinds } from "../data/jobs.ts";
import { poiAmbientLine, poiApproachPool, poiDiscoveryPool } from "../data/poiDiscoveryLore.ts";
import deck from "../data/poiFlavourCopy.json";
import { radarRanges } from "../data/ranges.ts";
import type { GameContent } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, markdownSection, markdownTables } from "../testing/markdownTable.ts";
import { worldNearestSettlerStation } from "./andromeda/places/index.ts";
import {
  ConversationDirector,
  type ConversationFacts,
  pennyInstance,
  pennyPoints,
} from "./conversations/flight/index.ts";
import { outlineContact, worldParts } from "./convex.ts";
import { GAME_AREA, gameAreaPoint, inGameArea } from "./edgeMarkers.ts";
import { enemyHull } from "./enemyBody.ts";
import { ensureDestination, ensureStation } from "./flight/index.ts";
import { galaxyRoute, GameModel } from "./game/gameModel.ts";
import { worldSyncFlightRegion } from "./geography.ts";
import { stationPopulationObjects } from "./hostileStations/index.ts";
import { flightLandmarkSites, landmarkCue, landmarkSites } from "./landmarks.ts";
import { discoveryCacheReach } from "./pickupBody.ts";
import { ambientSecondThread } from "./poiDiscourse.ts";
import { retainedLandmarkSites } from "./retainedLandmarks.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import { flightEncounterSeed, flightWorldContext } from "./world/index.ts";

// These fixtures place no discovery caches, so a cache's own Penny line never takes a turn under
// test.
const CONTENT: GameContent = {
  ...GAME_CONTENT,
  tuning: {
    ...GAME_CONTENT.tuning,
    flight: {
      ...GAME_CONTENT.tuning.flight,
      spawnWeights: { ...GAME_CONTENT.tuning.flight.spawnWeights, pickup: 0 },
    },
  },
};

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it("matches the approved indexed text in each galaxy's discovery catalog", () => {
  const spec = gameplayDoc("finale-flight-copy.md");
  const tables = markdownTables(markdownSection(spec, "## Point-of-interest variants"));
  expect(tables).toHaveLength(GALAXY_NUMBERS.length);
  for (const galaxy of GALAXY_NUMBERS) {
    const table = tables[galaxy - 1]!;
    expect(table.header).toEqual(["Key", "Copy"]);
    expect(table.rows.length).toBeGreaterThan(0);
    for (const [key, words] of table.rows) {
      const path = key!.slice(1, -1).replace(/\["([^"]+)"\]/gu, ".$1");
      expect(deck[galaxy]).toHaveProperty(`${path}.text`, words);
    }
  }
});

const facts: ConversationFacts = {
  aimed: false,
  capitalInSight: false,
  collectedStardust: false,
  docked: false,
  dronesNear: false,
  encounters: [],
  frigatesInSight: [],
  guardCues: [],
  heavyDisabled: false,
  holodisks: 0,
  inCurrent: false,
  inDanger: false,
  jobMoments: [],
  moved: false,
  newStation: false,
  newlyMapped: [],
  pennyPoints: [],
  position: { x: 0, y: 0 },
  shieldFraction: 1,
  stardustInSight: false,
  stationsDiscovered: [],
  stationsNear: [],
  world: {},
};

it("binds all authored pools to the exact established identities and their two distinct lines", () => {
  let pools = 0;
  for (const galaxy of GALAXY_NUMBERS) {
    const copy = deck[galaxy];
    const sites = retainedLandmarkSites({}, galaxy);
    expect(Object.keys(copy.namedLandmark).sort()).toEqual(sites.map(({ id }) => id).sort());
    expect(Object.keys(copy.generatedLandmark).sort()).toEqual([...landmarkKinds(galaxy)].sort());
    const story = new Set(galaxyRoute(galaxy));
    if (galaxy === 3 || galaxy === 4) {
      story.add("holodisk");
    }
    // Needle practice and the Eye are both authored scene destinations.
    if (galaxy === 4) {
      story.add("needlePractice");
    }
    if (galaxy === 5) {
      story.add(ANDROMEDA_PLACES.settlement);
    }
    expect(new Set(Object.keys(copy.storyPlace))).toEqual(story);
    for (const site of sites) {
      const { id, name } = site;
      const variants = poiDiscoveryPool(galaxy, landmarkCue(site));
      const candidate = (
        copy.namedLandmark as Record<
          string,
          {
            nameKey: string;
            variants: readonly unknown[];
          }
        >
      )[id]!;
      expect(candidate.nameKey).toBe(name);
      expect(variants.map(({ lines }) => lines[0])).toEqual(candidate.variants);
      expect(new Set(variants.map(({ lines }) => lines[0]?.text)).size).toBe(2);
    }
    for (const symbol of LANDMARK_KINDS) {
      const variants = poiDiscoveryPool(galaxy, { id: "generated", kind: "landmark", symbol });
      expect(variants.map(({ lines }) => lines[0])).toEqual(copy.generatedLandmark[symbol]);
    }
    // Each galaxy's own kinds have one authored Astra line.
    for (const symbol of GALAXY_LANDMARK_KINDS[galaxy]) {
      const variants = poiDiscoveryPool(galaxy, { id: "generated", kind: "landmark", symbol });
      expect(variants).toHaveLength(1);
      const [line] = variants[0]!.lines;
      expect(line!.speaker).toBe("astra");
      expect(line!.text).toBeTruthy();
    }
    for (const id of story) {
      expect(
        poiDiscoveryPool(galaxy, { id, kind: "storyPlace" }).map(({ lines }) => lines[0]),
      ).toEqual((copy.storyPlace as Record<string, unknown>)[id]);
    }
    for (const kind of ["station", "cache"] as const) {
      expect(poiDiscoveryPool(galaxy, { kind }).map(({ lines }) => lines[0])).toEqual(copy[kind]);
    }
    pools += sites.length + landmarkKinds(galaxy).length + story.size + 2;
  }
  expect(pools).toBe(135);
  expect(poiDiscoveryPool(1, { id: "family", kind: "storyPlace" })).toEqual([]);
  expect(poiDiscoveryPool(1, { id: "constructor", kind: "storyPlace" })).toEqual([]);
});

it("plays a named landmark's lines only where a layout puts that name", () => {
  let moved = 0;
  for (const galaxy of GALAXY_NUMBERS) {
    const pools = Object.entries(deck[galaxy].namedLandmark);
    for (const layoutSeed of [1, 2, 3]) {
      for (const site of landmarkSites({ layoutSeed, whole: true }, galaxy)) {
        const pool = poiDiscoveryPool(galaxy, landmarkCue(site));
        const lines = pool.map(({ lines: [line] }) => line);
        const named = pools.find(([, { variants }]) => variants[0]!.text === lines[0]!.text);
        // A qualifier word makes another name, which has its kind's lines.
        expect(named?.[1].nameKey).toBe(site.nameWords === undefined ? site.name : undefined);
        if (named) {
          expect(lines).toEqual(named[1].variants);
          moved += Number(named[0] !== site.id);
        }
      }
    }
  }
  expect(moved).toBeGreaterThan(100);
});

function newFlight() {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.achievements.unlocked.push("newNavigator");
  model.state.progress[1].opened = true;
  model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const target = retainedLandmarkSites({}, 1)[0]!;
  const arrival = { ...flight.player };
  flight.player = { x: target.x, y: target.y };
  return { arrival, model, target };
}

function settleUnrelatedCues(model: GameModel) {
  const flight = model.state.flight!;
  const progress = model.state.progress[flight.galaxy];
  const nearby = pennyPoints(
    {
      flight,
      holodiskWaypoint: false,
      progress,
      range: radarRanges(1).places,
      worldSide: flight.topology?.side,
    },
    flightLandmarkSites(flight),
  );
  model.state.seenConversations.push(...nearby.map((id) => pennyInstance(flight.galaxy, id)));
}

function clearFixtureThreats(model: GameModel) {
  const flight = model.state.flight!;
  const danger = flight.objects.filter((object) => object.kind === "enemy");
  for (const { id } of danger) {
    flight.world.notables[id] = null;
  }
  flight.objects = flight.objects.filter((object) => object.kind !== "enemy");
  flight.shots = flight.shots.filter((shot) => !shot.enemy);
  flight.dangerFor = 0;
}

/**
 * Steps idle play for `seconds`, collecting each line. Each step first clears the threats and
 * the rocks and debris the previous step generated: no line depends on scenery, and each step
 * would otherwise resolve Ada and every moving piece against all of it. Quarter-second steps
 * hear every line and dismiss it soon enough that the gap after it ends within the window.
 */
function hear(model: GameModel, seconds = CONVERSATION_TUNING.gapSeconds + 1) {
  settleUnrelatedCues(model);
  const played = [];
  for (let waited = 0; waited < seconds;) {
    const step = Math.min(0.25, seconds - waited);
    waited += step;
    clearFixtureThreats(model);
    const flight = model.state.flight!;
    flight.objects = flight.objects.filter(
      (object) => object.kind !== "rock" && object.kind !== "debris",
    );
    model.step(step, idle);
    if (model.conversation) {
      played.push(model.conversation.text);
      model.dismissConversation();
    }
  }
  return played;
}

it("uses the real Scan outcome, following the unchanged receipt, without repeating on Continue", () => {
  const { model, target } = newFlight();
  expect(model.contextAction).toBe("scan");
  const before = model.state.economy.stardust;
  model.interact();
  const [outcome] = model.drainScanOutcomes();
  expect(outcome?.targetId).toBe(target.id);
  expect(model.conversation?.text).toBe(`Scan complete: ${outcome!.target.name}.`);
  expect(model.conversation?.discoveryFadeEnd).toBeUndefined();
  model.dismissConversation();
  model.dismissNotice();
  const variants = poiDiscoveryPool(1, landmarkCue(target));
  const words = variants.map(({ lines }) => lines[0]!.text);
  const played = hear(model);
  expect(
    played.filter((line) => words.includes(line)),
    JSON.stringify(played),
  ).toHaveLength(1);
  expect(model.state.economy.stardust).toBe(before);
  const resumed = relaunch(CONTENT, model.save());
  expect(resumed.state.progress[1].charted).toContain(target.id);
  resumed.markerTargetDisplayed(target.id);
  expect(hear(resumed, 1).filter((line) => words.includes(line))).toEqual([]);
});

it("identifies a rendered landmark once, without charting it or repeating its lore after Scan", () => {
  const { model, target } = newFlight();
  const variants = poiDiscoveryPool(1, landmarkCue(target));
  const words = variants.map(({ lines }) => lines[0]!.text);
  model.pennyNoticeDisplayed(`penny:1:${target.id}:0`);
  expect(model.state.progress[1].charted).toEqual([]);
  model.markerTargetDisplayed("unknown:landmark");
  model.markerTargetDisplayed(target.id);
  model.markerTargetDisplayed(target.id);
  const played = hear(model);
  expect(
    played.filter((line) => words.includes(line)),
    JSON.stringify(played),
  ).toHaveLength(1);
  expect(model.state.progress[1].charted).toEqual([]);
  expect(landmarkSites({}, 1).map(({ id }) => id)).toContain(target.id);
  model.state.flight!.player = { x: target.x, y: target.y };
  expect(model.contextAction).toBe("scan");
  model.interact();
  expect(model.drainScanOutcomes()).toHaveLength(1);
  model.dismissConversation();
  model.dismissNotice();
  expect(hear(model).filter((line) => words.includes(line))).toEqual([]);
});

it("uses the existing conversation shuffle to choose both variants across independent seeds", () => {
  const slot = retainedLandmarkSites({}, 1)[0]!;
  const expected = deck[1].namedLandmark["landmark:1:0"].variants;
  expect(slot.id).toBe("landmark:1:0");
  const picked = new Set<string>();
  for (const seed of [1, 17, 149, 2027, 11801, 803550167]) {
    const talk = new ConversationDirector([], [], seededRandom(seed));
    talk.beginFlight(1);
    expect(talk.poiDiscovered(landmarkCue(slot))).toBe(true);
    talk.step(0.05, null, facts);
    const line = talk.showing?.line.text;
    expect(expected.map(({ text }) => text)).toContain(line);
    picked.add(line!);
  }
  expect(picked.size).toBe(2);
});

it("binds a confirmed friendly station discovery to its galaxy pool and leaves returns alone", () => {
  const { model } = newFlight();
  const flight = model.state.flight!;
  const site = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 25000, {
    x: 0,
    y: 0,
  })[0]!;
  expect(ensureStation(CONTENT, site.id, flight)?.id).toBe(site.id);
  flight.player = { x: site.x + ECONOMY.station.discoveryRadius - 30, y: site.y };
  expect(model.state.progress[1].stations).not.toContain(site.id);
  const words = deck[1].station.map(({ text }) => text);
  const played = hear(model, 10);
  expect(
    played.filter((line) => words.includes(line)),
    JSON.stringify(played),
  ).toHaveLength(1);
  expect(model.state.progress[1].stations).toContain(site.id);
  expect(hear(model, 1).filter((line) => words.includes(line))).toEqual([]);
});

it("announces each drawn cache once, with no marker, reward or survey write", () => {
  const { arrival, model } = newFlight();
  model.state.flight!.player = arrival;
  const marker = structuredClone(model.state.progress[1].markerKnowledge);
  const stardust = model.state.economy.stardust;
  const words = deck[1].cache.map(({ text }) => text);
  const groups = ["chunk:0,1:2", "chunk:1,0:4"];
  for (const [index, group] of groups.entries()) {
    model.state.flight!.objects.push({
      amount: ECONOMY.discoveryStardust.start[0],
      hp: 1,
      id: group,
      kind: "pickup",
      radius: discoveryCacheReach(ECONOMY.stardustPickupRadius),
      role: "discovery",
      x: arrival.x + 300 + index * 100,
      y: arrival.y,
    });
    model.discoveryCacheDisplayed(group);
    model.discoveryCacheDisplayed(group);
  }
  // An id with no drawn cache announces nothing.
  model.discoveryCacheDisplayed("chunk:1,0:99");
  const received = hear(model, CONVERSATION_TUNING.gapSeconds + 1);
  expect(received.filter((line) => words.includes(line))).toHaveLength(2);
  expect(new Set(received.filter((line) => words.includes(line))).size).toBe(2);
  // The caches write no marker; Penny's range sensing of other places is not theirs.
  const knowledge = Object.keys(model.state.progress[1].markerKnowledge ?? {});
  expect(knowledge.filter((id) => groups.some((group) => id.includes(group)))).toEqual([]);
  expect(
    knowledge.filter(
      (id) => !(id in (marker ?? {})) && !id.startsWith("landmark:") && !id.startsWith("station:"),
    ),
  ).toEqual([]);
  expect(model.state.progress[1].charted).toEqual([]);
  expect(model.state.economy.stardust).toBe(stardust);
  expect(received).toContain("A Stardust cache! Grandma keeps spares for later, too.");
  const flight = model.state.flight!;
  const cache = flight.objects.find(({ id }) => id === groups[0])!;
  flight.player = { x: cache.x, y: cache.y };
  model.step(0.05, idle);
  expect(model.state.economy.stardust).toBe(stardust + ECONOMY.discoveryStardust.start[0]);
});

it("queues Whirlpool holodisk lore only for the loaded body without recovering it", () => {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.unlocked = [1, 3];
  model.state.achievements.unlocked.push("newNavigator");
  model.state.seenConversations.push(...CONVERSATIONS.map(({ id }) => id));
  model.state.progress[1].holodisk = true;
  model.startGalaxy(3);
  Object.assign(model.state.progress[3], {
    introduced: true,
    known: ["whale", "family"],
    stage: 5,
  });
  const words = deck[3].storyPlace.holodisk.map(({ text }) => text);
  model.markerTargetDisplayed("holodisk");
  expect(hear(model, 0.05).filter((line) => words.includes(line))).toEqual([]);
  const progress = model.state.progress[3];
  progress.questComplete = true;
  model.step(0.05, idle);
  const flight = model.state.flight!;
  const site = progress.requiredSites!.holodisk!;
  flight.player = { x: site.x + 300, y: site.y };
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  expect(model.map?.places.find(({ id }) => id === "holodisk")).toMatchObject(site);
  expect(flight.objects.some(({ id }) => id === "holodisk")).toBe(false);
  model.markerTargetDisplayed("holodisk");
  settleUnrelatedCues(model);
  model.step(0.05, idle);
  expect(words).not.toContain(model.conversation?.text);
  expect(progress.sounder?.phase).toBe("active");
  const sounder = stationPopulationObjects(flight).find(
    ({ id }) => id === WHIRLPOOL_CAPITAL_BOSS.id,
  )!;
  const hull = enemyHull(sounder.enemy!, ROUTE_POSITION[3])!;
  const polygon = worldParts(hull)[0]!;
  const impact = polygon.reduce(
    (point, vertex) => ({
      x: point.x + vertex.x / polygon.length,
      y: point.y + vertex.y / polygon.length,
    }),
    { x: sounder.x, y: sounder.y },
  );
  expect(outlineContact(hull, sounder, impact, 0)).not.toBeNull();
  flight.shots.push({
    damage: sounder.hp,
    enemy: false,
    hitIds: [...flight.objects, ...flight.mines]
      .filter(({ id }) => id !== sounder.id)
      .map(({ id }) => id),
    id: "sounder-lore-hull-hit",
    life: 1,
    piercing: false,
    velocity: { x: 0, y: 0 },
    ...impact,
  });
  model.step(0.000001, idle);
  expect(model.flightEvents).toContainEqual({ id: sounder.id, type: "enemyDestroyed" });
  expect(progress.sounder).toEqual({ outcome: "defeated", phase: "resolved" });
  const disk = flight.objects.find(({ id }) => id === "holodisk");
  expect(disk).toMatchObject({ ...site, kind: "destination" });
  model.markerTargetDisplayed("holodisk");
  model.markerTargetDisplayed("holodisk");
  expect(hear(model).filter((line) => words.includes(line))).toHaveLength(1);
  expect(model.state.progress[3].holodisk).toBe(false);
});

it("distinguishes an actually displayed Penny cue from a point that waits out her rest", () => {
  const penny = CONVERSATIONS.find(({ trigger }) => trigger.kind === "penny")!;
  const heard: string[] = [];
  const talk = new ConversationDirector([penny], heard);
  talk.beginFlight(1);
  talk.step(0.05, null, { ...facts, pennyPoints: ["spoken"] });
  expect(talk.heardPennyPoint("spoken")).toBe(false);
  expect(talk.showing?.instance).toBe(pennyInstance(1, "spoken"));
  expect(talk.heardPennyPoint("spoken")).toBe(true);
  talk.step(0.05, null, { ...facts, pennyPoints: ["spoken", "passed"] });
  // A place that comes into range while she rests stays unheard for her next turn.
  expect(heard).not.toContain(pennyInstance(1, "passed"));
  expect(talk.heardPennyPoint("passed")).toBe(false);
});

it("allows a closing, already sensed target without revealing its identity and expires on reversal", () => {
  const { model, target } = newFlight();
  const flight = model.state.flight!;
  model.state.seenConversations.push(`poi:heard:${pennyInstance(1, target.id)}`);
  const point = { x: target.x - 1200, y: target.y };
  flight.player = point;
  flight.velocity = { x: 0, y: 0 };
  // Page this actual neighbourhood and finish any first warnings before the controlled approach.
  hear(model, CONVERSATION_TUNING.gapSeconds + 2);
  // Only the target is under test: nearby stations Penny has heard have had their approach lines.
  for (const station of flight.objects.filter(({ kind }) => kind === "station")) {
    model.state.seenConversations.push(
      `poi:approach:${flight.galaxy}:${flightEncounterSeed(flight)}:${station.id}`,
    );
  }
  flight.player = point;
  flight.velocity = { x: -180, y: 0 };
  const lines = poiApproachPool(1, "unknown").map(({ lines }) => lines[0]!.text);
  clearFixtureThreats(model);
  model.step(0.05, idle);
  expect(lines).not.toContain(model.conversation?.text);
  flight.velocity = { x: 180, y: 0 };
  clearFixtureThreats(model);
  model.step(0.05, idle);
  expect(lines).toContain(model.conversation?.text);
  const approach = model.conversation?.key;
  expect(approach).toContain(target.id);
  expect(model.state.progress[1].charted).not.toContain(target.id);

  flight.velocity = { x: -180, y: 0 };
  expect(lines).not.toContain(model.conversation?.text);
  flight.velocity = { x: 180, y: 0 };
  const continued = relaunch(CONTENT, model.save());
  settleUnrelatedCues(continued);
  clearFixtureThreats(continued);
  continued.step(0.05, idle);
  expect(continued.conversation?.key).not.toBe(approach);
});

it("distinguishes displayed Scan instruction from fulfilling it before it is heard", () => {
  const lesson = CONVERSATIONS.find(
    ({ trigger }) => trigger.kind === "lesson" && trigger.lesson === "scan",
  )!;
  const heard: string[] = [];
  const talk = new ConversationDirector([lesson], heard);
  talk.beginFlight(1);
  talk.requestScanLesson();
  talk.step(0.05, null, facts);
  expect(talk.heardScanLesson).toBe(false);
  expect(talk.showing?.instance).toBe("lesson:scan");
  expect(talk.heardScanLesson).toBe(true);

  const completedEarly = new ConversationDirector([lesson], []);
  completedEarly.beginFlight(1);
  completedEarly.completeScanLesson();
  completedEarly.requestScanLesson();
  completedEarly.step(0.05, null, facts);
  expect(completedEarly.showing).toBeNull();
  expect(completedEarly.heardScanLesson).toBe(false);
});

it("prioritizes a receipt over an interrupted approach and discards a context that expired", () => {
  const talk = new ConversationDirector([], []);
  talk.beginFlight(1);
  let closing = true;
  const seen = { instance: "test:exact-target", kind: "unknown" as const, relevant: () => closing };
  talk.step(0.05, null, { ...facts, poiApproach: seen });
  expect(talk.showing?.instance).toBe(seen.instance);
  talk.scanOutcome({
    completions: [],
    galaxy: 1,
    source: "scan",
    target: { id: "test", name: "Test landmark", symbol: "beacon" },
    targetId: "test",
  });
  expect(talk.showing?.line.text).toBe("Scan complete: Test landmark.");
  closing = false;
  talk.advance();
  talk.step(0.05, null, facts);
  expect(talk.showing).toBeNull();
});

it("delivers distinct mixed confirmation events in order, the conversation gap apart", () => {
  const talk = new ConversationDirector([], []);
  talk.beginFlight(1);
  talk.step(0.05, null, {
    ...facts,
    poiConfirmations: [
      { cue: { id: "station:1,2", kind: "station" } },
      { cue: { id: "growers", kind: "storyPlace" } },
      { cue: { id: "station:2,3", kind: "station" } },
    ],
  });
  const instances = [];
  for (let i = 0; i < 3; i++) {
    instances.push(talk.showing?.instance);
    talk.advance();
    talk.step(CONVERSATION_TUNING.gapSeconds - 0.05, null, facts);
    expect(talk.showing).toBeNull();
    talk.step(0.05, null, facts);
  }
  expect(instances).toEqual([
    "poi:1:station:station:1,2",
    "poi:1:storyPlace:growers",
    "poi:1:station:station:2,3",
  ]);
});

it("uses the existing quiet window, and revalidates speculative and known wording when covered", () => {
  const talk = new ConversationDirector([], []);
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  const progress = model.state.progress[1];
  const poiAmbient = () => {
    const second = ambientSecondThread(1, progress);
    return second === undefined ? undefined : poiAmbientLine(1, second);
  };
  talk.beginFlight(1);
  talk.step(CONVERSATION_TUNING.quietSeconds, null, { ...facts, poiAmbient });
  expect(talk.showing).toBeNull();
  progress.known.push("growers");
  talk.step(CONVERSATION_TUNING.quietSeconds - 0.05, null, { ...facts, poiAmbient });
  expect(talk.showing).toBeNull();
  talk.step(0.05, null, { ...facts, poiAmbient });
  expect(talk.showing?.line).toEqual(poiAmbientLine(1, false).lines[0]);

  progress.known.push("workshop");
  expect(talk.showing).toBeNull();
  talk.step(CONVERSATION_TUNING.quietSeconds, null, { ...facts, poiAmbient });
  expect(talk.showing?.line).toEqual({
    speaker: "ada",
    text: "The growers have food, and the folks at the workshop can fix tools.",
  });
  talk.advance();
  expect(talk.showing?.line).toEqual({
    speaker: "ada",
    text: "I bet they'd get a lot done together.",
  });
});

it("uses only recorded chapter or map facts for each ambient anchor and second thread", () => {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  const p = model.state.progress;
  for (const galaxy of GALAXY_NUMBERS) {
    expect(ambientSecondThread(galaxy, p[galaxy])).toBeUndefined();
  }
  p[2].stations.push("hub");
  p[3].introduced = true;
  p[4].needle = { ...p[4].needle!, met: true };
  p[5].stage = 3;
  p[6].known.push("phantomSettlement3");
  for (const galaxy of [2, 3, 4, 5, 6] as const) {
    expect(ambientSecondThread(galaxy, p[galaxy])).toBe(false);
  }
  p[2].known.push("miner");
  p[3].known.push("family");
  p[4].known.push("needlePractice");
  p[5].known.push("darkBeacon");
  p[6].known.push("phantomSettlement2");
  for (const galaxy of [2, 3, 4, 5, 6] as const) {
    expect(ambientSecondThread(galaxy, p[galaxy])).toBe(true);
  }
});

function moveTo(model: GameModel, point: { x: number; y: number }): void {
  const flight = model.state.flight!;
  flight.player = { ...point };
  flight.velocity = { x: 0, y: 0 };
  worldSyncFlightRegion(flightWorldContext(flight), CONTENT, flight);
  clearFixtureThreats(model);
}

function markUnknownPoi(model: GameModel, id: string, point: { x: number; y: number }) {
  const flight = model.state.flight!;
  moveTo(model, { x: point.x - 1200, y: point.y });
  const otherPoints = pennyPoints(
    {
      flight,
      holodiskWaypoint: false,
      progress: model.state.progress[flight.galaxy],
      range: radarRanges(1).places,
      worldSide: flight.topology?.side,
    },
    flightLandmarkSites(flight),
  ).filter((other) => other !== id);
  model.state.seenConversations.push(
    ...otherPoints.map((other) => pennyInstance(flight.galaxy, other)),
  );
  model.step(0.05, idle);
  const line = model.conversation;
  expect(line?.key).toBe(`${pennyInstance(flight.galaxy, id)}:0`);
  model.pennyNoticeDisplayed(line!.key);
  const marker = model.targetMarkers(GAME_AREA).find((candidate) => candidate.id === id);
  expect(marker).toMatchObject({ id, identified: false, x: point.x, y: point.y });
  expect(inGameArea(gameAreaPoint(flight.player, marker!))).toBe(false);
  model.dismissConversation();
  return marker!;
}

function showMarker(model: GameModel, id: string): void {
  const marker = model.targetMarkers(GAME_AREA).find((candidate) => candidate.id === id);
  expect(marker?.id).toBe(id);
  model.flightMarkerShown(marker!);
}

it("guides a sensed Pip arrival before introduction and inspection without taking an action", () => {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.prologueSeen = true;
  model.state.achievements.unlocked.push("newNavigator");
  model.state.unlocked.push(5);
  model.state.progress[5].opened = true;
  model.state.seenConversations.push(
    ...CONVERSATIONS.filter(({ trigger }) => trigger.kind !== "penny").map(({ id }) => id),
  );
  model.startGalaxy(5);
  const flight = model.state.flight!;
  const pip =
    flight.world.notables[ANDROMEDA_PLACES.pip] ??
    flight.objects.find(({ id }) => id === ANDROMEDA_PLACES.pip)!;
  expect(pip).toMatchObject({ id: "pip", kind: "destination" });
  const projected = markUnknownPoi(model, pip.id, pip);

  const beforeIntro = "Ask at a settlers’ station about the guide beacons.";
  const beforeInspection = "Check the dark guide beacon first.";
  const near = { x: pip.x + 80, y: pip.y };
  moveTo(model, near);
  model.markerTargetDisplayed(pip.id);
  expect(hear(model)).not.toContain(beforeIntro);

  moveTo(model, { x: pip.x - 1200, y: pip.y });
  showMarker(model, projected.id);
  moveTo(model, near);
  model.step(0.05, idle);
  moveTo(model, { x: pip.x - 400, y: pip.y });
  expect(hear(model)).not.toContain(beforeIntro);

  moveTo(model, near);
  expect(hear(model).filter((line) => line === beforeIntro)).toEqual([beforeIntro]);
  expect(model.state.progress[5]).toMatchObject({ introduced: false, questItem: null, stage: 0 });
  expect(model.state.docked).toBeNull();
  expect(model.state.dialogue).toBeNull();
  expect(model.state.tasks[5]).toBeUndefined();
  expect(model.contextAction).toBe("use");
  expect(model.state.notice).toBe("");
  expect(hear(model)).not.toContain(beforeIntro);
  model.interact();
  expect(model.state.notice).toBe("");
  expect(model.conversation).toMatchObject({ speaker: "astra", text: beforeIntro });
  expect(model.state.dialogue).toBeNull();

  const station = worldNearestSettlerStation(flightStationContext(flight), ECONOMY, flight.player);
  ensureStation(CONTENT, station.id, flight);
  moveTo(model, station);
  model.step(0.001, idle);
  expect(model.state.dialogue).toBeNull();
  expect(model.state.progress[5].stage).toBe(0);
  expect(hear(model)).toContain("A traveler! Be careful. One of our guide beacons has gone dark.");
  model.interact();
  expect(model.state.dialogue).toBeNull();
  expect(model.state.docked).toBe(station.id);
  const wick = model.stationTalk?.panel;
  expect(wick?.context).toBe("andromeda:arrival");
  model.chooseStationTalk(wick!, "continue");
  model.undock();
  expect(model.state.progress[5]).toMatchObject({ introduced: true, stage: 1 });

  moveTo(model, { x: pip.x - 1200, y: pip.y });
  showMarker(model, pip.id);
  moveTo(model, near);
  model.markerTargetDisplayed(pip.id);
  expect(hear(model).filter((line) => line === beforeInspection)).toEqual([beforeInspection]);
  expect(model.state.progress[5].stage).toBe(1);
  expect(model.state.dialogue).toBeNull();
  expect(model.useTarget).toEqual({ action: "talk", id: pip.id });

  const beacon =
    flight.objects.find(({ id }) => id === ANDROMEDA_PLACES.beacon) ??
    flight.world.notables[ANDROMEDA_PLACES.beacon];
  expect(beacon).toMatchObject({ id: "darkBeacon", kind: "destination" });
  moveTo(model, beacon!);
  model.step(0.05, idle);
  expect(model.state.dialogue).toBeNull();
  expect(model.state.progress[5].stage).toBe(1);
  expect(hear(model)).toContain(
    "No one shot this beacon. It's dented, like something bumped into it.",
  );
  model.interact();
  expect(model.state.dialogue?.context).toBe("andromeda:dent");
  expect(model.conversation).toBeNull();
  model.choose("continue");
  expect(model.state.progress[5].stage).toBe(2);

  moveTo(model, { x: pip.x - 1200, y: pip.y });
  showMarker(model, pip.id);
  moveTo(model, near);
  // Astra speaks the objective title as a sentence.
  const eligible = `${model.objective}.`;
  expect(eligible).toBe("Talk with Pip.");
  expect(hear(model).filter((line) => line === eligible)).toEqual([eligible]);
  expect(model.state.progress[5].stage).toBe(2);
  model.interact();
  expect(model.state.dialogue?.context).toBe("andromeda:confession");
  model.choose("continue");
  expect(model.state.progress[5].stage).toBe(3);

  const saved = model.save();
  const continued = relaunch(CONTENT, saved);
  expect(continued.state.progress[5]).toMatchObject({ introduced: true, stage: 3 });
  moveTo(continued, { x: pip.x - 1200, y: pip.y });
  showMarker(continued, pip.id);
  moveTo(continued, near);
  const currentObjective = `${continued.objective}.`;
  const arrival = hear(continued);
  expect(arrival.filter((line) => line === currentObjective)).toEqual([currentObjective]);
  expect(arrival).not.toContain(beforeIntro);
  expect(arrival).not.toContain(beforeInspection);

  // Use at Pip answers in his voice and counts as the visit's approach line.
  moveTo(continued, { x: pip.x - 1200, y: pip.y });
  showMarker(continued, pip.id);
  moveTo(continued, near);
  continued.interact();
  expect(continued.conversation).toMatchObject({
    speaker: "pip",
    text: ANDROMEDA_PIP_USE_LINES[3].text,
  });
  continued.dismissConversation();
  expect(hear(continued)).not.toContain(currentObjective);
});

it("uses an identified landmark's spoken discovery for its first approach and speaks again on reentry", () => {
  const { model, target } = newFlight();
  const words = poiDiscoveryPool(1, landmarkCue(target)).map(({ lines }) => lines[0]!.text);
  model.flightMarkerShown(markUnknownPoi(model, target.id, target));
  moveTo(model, target);
  model.markerTargetDisplayed(target.id);
  const arrival = hear(model).filter((line) => words.includes(line));
  expect(arrival).toHaveLength(1);
  expect(hear(model).filter((line) => words.includes(line))).toEqual([]);
  const outside = { x: target.x + 400, y: target.y };
  moveTo(model, outside);
  model.step(0.001, idle);
  moveTo(model, target);
  expect(hear(model).filter((line) => words.includes(line))).toHaveLength(1);
  expect(model.state.progress[1].charted).not.toContain(target.id);
  expect(model.drainScanOutcomes()).toEqual([]);
});

it("gives an identified landmark an approach line only until it is charted", () => {
  const approachTo = (charted: boolean) => {
    const { model, target } = newFlight();
    const flight = model.state.flight!;
    model.flightMarkerShown(markUnknownPoi(model, target.id, target));
    moveTo(model, target);
    model.markerTargetDisplayed(target.id);
    hear(model);
    model.state.seenConversations.push("poi:heard:scan-lesson");
    if (charted) {
      model.state.progress[1].charted.push(target.id);
    }
    moveTo(model, { x: target.x - 1200, y: target.y });
    hear(model, CONVERSATION_TUNING.gapSeconds + 2);
    for (const station of flight.objects.filter(({ kind }) => kind === "station")) {
      model.state.seenConversations.push(
        `poi:approach:${flight.galaxy}:${flightEncounterSeed(flight)}:${station.id}`,
      );
    }
    flight.player = { x: target.x - 1200, y: target.y };
    flight.velocity = { x: 180, y: 0 };
    clearFixtureThreats(model);
    model.step(0.05, idle);
    return model.conversation?.text;
  };
  const lines = poiApproachPool(1, "landmark").map(({ lines }) => lines[0]!.text);
  expect(lines).toContain(approachTo(false));
  expect(lines).not.toContain(approachTo(true));
});

it("reuses station discovery and non-Pip destination dialogue for shown physical markers", () => {
  const { model } = newFlight();
  model.state.rivetGift = true;
  const flight = model.state.flight!;
  const site = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 25000, {
    x: 0,
    y: 0,
  })[0]!;
  const station = ensureStation(CONTENT, site.id, flight)!;
  model.flightMarkerShown(markUnknownPoi(model, station.id, station));
  moveTo(model, { x: station.x + 130, y: station.y });
  expect(
    hear(model).filter((line) => deck[1].station.some(({ text }) => text === line)),
  ).toHaveLength(1);
  expect(model.state.docked).toBeNull();

  const growers = ensureDestination(CONTENT, "growers", flight)!;
  expect(growers).toMatchObject({ id: "growers", kind: "destination" });
  // Known destinations get their own authored lines even when their marker is station-like.
  model.state.progress[1].known.push(growers.id);
  moveTo(model, { x: growers.x - 1200, y: growers.y });
  showMarker(model, growers.id);
  moveTo(model, { x: growers.x + 100, y: growers.y });
  const words = deck[1].storyPlace.growers.map(({ text }) => text);
  expect(hear(model).filter((line) => words.includes(line))).toHaveLength(1);
  expect(model.state.dialogue).toBeNull();
  expect(model.state.progress[1]).toMatchObject({ introduced: false, questItem: null, stage: 0 });
  expect(model.contextAction).toBe("talk");
  expect(hear(model).filter((line) => words.includes(line))).toEqual([]);
  const continued = relaunch(CONTENT, model.save());
  expect(continued.state.progress[1].introduced).toBe(false);
  expect(continued.contextAction).toBe("talk");
  expect(continued.state.seenConversations).toContain("chapter:sunflower:growers:approach");
  expect(hear(continued).filter((line) => words.includes(line))).toEqual([]);
  model.interact();
  expect(model.state.dialogue?.context).toBe("grower");
  model.choose("continue");

  moveTo(model, { x: growers.x - 1200, y: growers.y });
  model.step(0.05, idle);
  moveTo(model, { x: growers.x + 100, y: growers.y });
  expect(hear(model).filter((line) => words.includes(line))).toHaveLength(1);
  expect(model.state.dialogue).toBeNull();
});
