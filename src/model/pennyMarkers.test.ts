import { describe, expect, it } from "vitest";

import { SUNFLOWER_CAPITAL_BOSS, WHIRLPOOL_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyDefinition } from "../data/enemyCatalog.ts";
import { isNeedleCourseStart, NEEDLE } from "../data/needle.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { galaxyProjects } from "../data/projects.ts";
import { radarRanges } from "../data/ranges.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { exploreAround } from "../testing/explored.ts";
import { supportEntropy } from "../testing/launchSeeds.ts";
import { createEnemy } from "./ai/index.ts";
import { GAME_AREA } from "./edgeMarkers.ts";
import { createFlight, ensureDestinationAt, spawnChapterEnemy } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { markerKnowledgeStore } from "./markerBindings.ts";
import { needleCourses } from "./needle/index.ts";
import { flightStationContext, worldStationsNear } from "./stations/index.ts";
import type { SpaceObject } from "./types.ts";
import { CURRENT_FLIGHT_TOPOLOGY, flightEncounterSeed, wrapPoint } from "./world/index.ts";

/** The level 1 radar's points of interest range. */
const PLACES_RANGE = radarRanges(1).places;

function fixture(galaxy: 1 | 3 = 1) {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const flight = createFlight(CONTENT, galaxy, 7, { known: [] });
  flight.player = { x: 0, y: 0 };
  // A place off the story route, the generic target these cases move about.
  const place: SpaceObject = {
    hp: 1,
    id: "place:a",
    kind: "destination",
    radius: 5,
    x: 2000,
    y: 0,
  };
  flight.objects = [place];
  Object.assign(model.state, {
    flight,
    mode: "space",
    prologueSeen: true,
    selectedGalaxy: galaxy,
    started: true,
    unlocked: [1, 2, 3],
  });
  const progress = model.state.progress[galaxy];
  // Ada has flown round her start, which the targets at 2000 lie inside.
  exploreAround(progress, [flight.player]);
  const store = markerKnowledgeStore(
    progress,
    flight,
    (id) => id === "workshop" || id === "family" || id.startsWith("place:"),
  );
  return { flight, model, place, progress, store };
}
function boss(id: string, archetype: "capital" | "fighter" | "frigate" | "platform"): SpaceObject {
  const definition = enemyDefinition(1, archetype, id);
  return {
    enemy: createEnemy(definition, { archetype, id, packId: null, phase: 0 }, { x: 8000, y: 0 }),
    hp: definition.hp,
    id,
    kind: "enemy",
    radius: 10,
    routeId: "workshop",
    x: 8000,
    y: 0,
  };
}

describe("production unified marker facade", () => {
  it.each([
    { linkedJob: false, onScreen: true },
    { linkedJob: true, onScreen: false },
  ])(
    "stops the tracked quest from the physical marker with linkedJob=$linkedJob and onScreen=$onScreen",
    ({ linkedJob, onScreen }) => {
      const { flight, model, progress } = fixture();
      Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
      const workshop = ensureDestinationAt(CONTENT, "workshop", { x: 2000, y: 0 }, flight);
      progress.known.push(workshop.id);
      if (onScreen) {
        flight.player = { x: workshop.x - 100, y: workshop.y };
      }
      if (linkedJob) {
        model.state.tasks[1] = {
          carrying: true,
          id: "delivery",
          item: "seeds",
          kind: "job",
          reward: 17,
          rewardIsFinal: true,
          station: "growers",
          target: { id: workshop.id, x: workshop.x, y: workshop.y },
          type: "delivery",
        };
      }
      const story = "story:1:1";
      expect(model.trackQuest(story)).toBe(true);
      const marker = model
        .targetMarkers(GAME_AREA, { readOnly: true })
        .find(({ id }) => id === workshop.id)!;
      expect(marker).toMatchObject({ identified: true, onScreen });
      const shown = model.markerDetails(marker);
      expect(shown?.kind).toBe("quest");
      if (shown?.kind !== "quest") {
        throw new Error("Expected a quest marker");
      }
      const ids = linkedJob ? [story, "job:1:delivery"] : [story];
      const actions = model.markerQuestActions(marker, shown.details);
      expect(actions.details()?.quests.map(({ id }) => id)).toEqual(ids);
      expect(model.trackedQuest).toBe(story);
      expect(actions.tracking()?.tracked).toBe(true);
      expect(actions.toggle()).toBe(true);
      expect(flight.track).toBeUndefined();
      expect(actions.details()?.quests.map(({ id }) => id)).toEqual(ids);
      expect(actions.tracking()?.tracked).toBe(false);
      expect(actions.toggle()).toBe(true);
      expect(model.trackedQuest).toBe(story);
      workshop.hp = 0;
      expect(actions.details()).toBeNull();
      expect(actions.tracking()).toBeNull();
      expect(actions.toggle()).toBe(false);
    },
  );

  it.each([
    ["practice", "needlePractice", "Practice channel", 0],
    ["eye", "needleEye", "The Eye", NEEDLE.practiceGates],
  ] as const)(
    "tracks the %s flag and then each automatic ring through the live registry",
    (course, id, label, practiceLit) => {
      const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
      Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 4] });
      const progress = model.state.progress[4];
      progress.opened = true;
      model.startGalaxy(4);
      const flight = model.state.flight!;
      const { gates, path } = needleCourses(flight)![course];
      const [flag] = path;
      const [first, second] = gates;
      const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
      const markers = () =>
        model.targetMarkers(GAME_AREA).filter(({ id }) => isNeedleCourseStart(id));
      const indicator = () => model.indicatorTargets.filter(({ id }) => isNeedleCourseStart(id));
      const current = () =>
        model.targetMarkers(GAME_AREA).filter(({ trackedLabel }) => trackedLabel !== undefined);
      progress.introduced = true;
      expect(markers()).toEqual([]);
      Object.assign(progress.needle!, {
        approach: "independent",
        ...(course === "eye" ? { bobbinLit: 3, braidLit: 5 } : {}),
        briefed: true,
        met: true,
        practiceLit,
        practiceThanked: course === "eye",
      });
      // A player half a galaxy away on the opposite canonical side sees the nearest image.
      const side = flight.topology!.side;
      const direction = Math.sign(flag!.x) || 1;
      flight.player = { x: -direction * (side / 2 - 1), y: flag!.y };
      expect(markers()).toMatchObject([
        {
          id,
          onScreen: false,
          symbol: "destination",
          trackedLabel: label,
          x: flag!.x - direction * side,
          y: flag!.y,
        },
      ]);
      expect(indicator()).toEqual([]);
      const [flagMarker] = markers();
      expect(model.markerDetails(flagMarker!)).toMatchObject({
        details: { quests: [{ id: model.trackedQuest }], targetId: id },
        kind: "quest",
      });
      // The step names its flag, which counts as explicitly revealed.
      expect(progress.markerKnowledge?.[id]).toBe("identified");
      const entry = { ...flag!, id, kind: "objective" };
      flight.player = { x: flag!.x + 500, y: flag!.y };
      expect(indicator()).toEqual([entry]);

      flight.player = { ...flag! };
      model.step(0.001, idle);
      expect(progress.known).toContain(id);
      expect(
        flight.objects.find((object) => object.id === id) ?? flight.world.notables[id],
      ).toMatchObject(flag!);
      expect(first!.point).not.toEqual(flag);
      expect(indicator()).toEqual([{ ...first!.point, id, kind: "objective" }]);
      expect(markers()).toMatchObject([{ ...first!.point, id, trackedLabel: "Ring 1" }]);
      expect(model.markerDetails(flagMarker!)).toBeNull();
      const [ringMarker] = markers();
      expect(model.markerDetails(ringMarker!)).toMatchObject({
        details: { quests: [{ id: model.trackedQuest }], targetId: id },
        kind: "quest",
      });

      flight.player = {
        x: first!.point.x - first!.tangent.x * 0.1,
        y: first!.point.y - first!.tangent.y * 0.1,
      };
      flight.velocity = { x: first!.tangent.x * 20, y: first!.tangent.y * 20 };
      model.step(0.05, {
        ...idle,
        move: { x: first!.tangent.x * 0.25, y: first!.tangent.y * 0.25 },
      });
      expect(indicator()).toEqual([{ ...second!.point, id, kind: "objective" }]);
      expect(markers()).toMatchObject([{ ...second!.point, id, trackedLabel: "Ring 2" }]);
      flight.player = { ...second!.point };
      expect(markers()).toMatchObject([
        { ...second!.point, id, onScreen: true, trackedLabel: "Ring 2" },
      ]);

      // Untracked, the next ring still stands in for the start, which comes back after the course.
      const quest = model.trackedQuest!;
      expect(model.stopTrackingQuest(quest)).toBe(true);
      flight.player = { x: second!.point.x + 900, y: second!.point.y };
      expect(markers()).toMatchObject([{ ...second!.point, id }]);
      progress.questComplete = true;
      flight.player = { x: flag!.x + 900, y: flag!.y };
      expect(markers().find((marker) => marker.id === id)).toMatchObject({ ...flag!, id });
      progress.questComplete = false;
      flight.player = { ...second!.point };
      expect(model.trackQuest(quest)).toBe(true);

      const target = wrapPoint(side, { x: flight.player.x + 6000, y: flight.player.y });
      model.state.tasks[4] = {
        id: "needle-hunt",
        item: "ring",
        kind: "job",
        reward: 17,
        rewardIsFinal: true,
        spot: { x: target.x, y: target.y + 100 },
        station: "station:issuer",
        target: { ...target, id: "" },
        type: "search",
      };
      expect(model.trackQuest("job:4:needle-hunt")).toBe(true);
      // The search replaces the story as the one track: its search area alone is highlighted.
      expect(markers().some(({ trackedLabel }) => trackedLabel === "Ring 2")).toBe(false);
      const searchMarker = current().find((marker) => marker.id === "job:needle-hunt:search");
      expect(searchMarker).toMatchObject({ taskCategory: "job", trackedLabel: "Find a lost ring" });
      expect(model.markerDetails(searchMarker!)).toMatchObject({
        details: { quests: [{ id: "job:4:needle-hunt" }], targetId: "job:needle-hunt:search" },
        kind: "quest",
      });
      expect(model.dropJob()).toBe(true);
      expect(model.markerDetails(searchMarker!)).toBeNull();
      expect(model.trackedQuest).toBeNull();
      expect(model.trackQuest(`story:4:${progress.stage}`)).toBe(true);
      expect(current()).toMatchObject([{ ...second!.point, id, trackedLabel: "Ring 2" }]);
    },
  );

  it("tracks the current story step's destination and keeps an ordinary marker at the same ID", () => {
    const { flight, model, progress } = fixture();
    flight.topology = CURRENT_FLIGHT_TOPOLOGY;
    Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
    const workshop = ensureDestinationAt(
      CONTENT,
      "workshop",
      { x: -GALAXY_SIDE / 2 + 5000, y: 0 },
      flight,
    );
    const growers = ensureDestinationAt(
      CONTENT,
      "growers",
      { x: GALAXY_SIDE / 2 - 10000, y: 0 },
      flight,
    );
    flight.player = { x: GALAXY_SIDE / 2 - 100, y: 0 };
    progress.known.push(growers.id);
    expect(model.trackedQuest).toBe("story:1:1");
    // The step names the workshop, so it is tracked before and after its discovery.
    for (const known of [false, true]) {
      if (known) {
        progress.known.push(workshop.id);
      }
      expect(model.targetMarkers(GAME_AREA)).toMatchObject([
        {
          id: workshop.id,
          identified: true,
          onScreen: false,
          symbol: "workshop",
          trackedLabel: "The Workshop",
          x: workshop.x + GALAXY_SIDE,
        },
      ]);
    }
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      {
        id: workshop.id,
        onScreen: false,
        symbol: "workshop",
        trackedLabel: "The Workshop",
        x: workshop.x + GALAXY_SIDE,
      },
    ]);
    const [workshopMarker] = model.targetMarkers(GAME_AREA);
    expect(model.markerDetails(workshopMarker!)).toMatchObject({
      details: { quests: [{ id: "story:1:1" }], targetId: workshop.id },
      kind: "quest",
    });
    flight.player = { x: workshop.x, y: workshop.y };
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: workshop.id, onScreen: true, trackedLabel: "The Workshop" },
    ]);
    progress.questItem = null;
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: growers.id, onScreen: false, trackedLabel: "Growers' Outpost" },
    ]);
  });

  it("updates a tracked delivery from its known destination to its issuer and ends on drop", () => {
    const { flight, model, progress } = fixture();
    Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
    const workshop = ensureDestinationAt(CONTENT, "workshop", { x: 8000, y: 0 }, flight);
    const growers = ensureDestinationAt(CONTENT, "growers", { x: 7100, y: 0 }, flight);
    const salvagers = ensureDestinationAt(CONTENT, "salvagers", { x: 8500, y: 0 }, flight);
    progress.known.push(workshop.id, growers.id, salvagers.id);
    model.state.tasks[1] = {
      carrying: true,
      id: "delivery",
      item: "seeds",
      kind: "job",
      reward: 17,
      rewardIsFinal: true,
      station: growers.id,
      target: salvagers,
      type: "delivery",
    };
    expect(model.trackQuest("job:1:delivery")).toBe(true);
    // The job replaces the story as the one track: only its place is highlighted.
    const tracked = () =>
      model
        .targetMarkers(GAME_AREA)
        .filter(({ trackedLabel }) => trackedLabel !== undefined)
        .map(({ id, taskCategory, trackedLabel }) => ({ id, taskCategory, trackedLabel }))
        .sort((a, b) => a.id.localeCompare(b.id));
    expect(tracked()).toEqual([
      { id: salvagers.id, taskCategory: "job", trackedLabel: "Salvagers' Yard" },
    ]);
    model.state.tasks[1].carrying = false;
    expect(tracked()).toEqual([
      { id: growers.id, taskCategory: "job", trackedLabel: "Growers' Outpost" },
    ]);
    expect(model.dropJob()).toBe(true);
    expect(model.trackedQuest).toBeNull();
    expect(tracked()).toEqual([]);
  });

  it("guides to a tracked search's disclosed area and never to its hidden pickup", () => {
    const { flight, model, progress, store } = fixture();
    flight.objects = [];
    model.state.tasks[1] = {
      id: "search",
      item: "ring",
      kind: "job",
      reward: 17,
      rewardIsFinal: true,
      spot: { x: 8700, y: 0 },
      station: "station:unknown",
      target: { id: "", x: 8200, y: 0 },
      type: "search",
    };
    const before = structuredClone(progress);
    expect(model.trackQuest("job:1:search")).toBe(true);
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      {
        id: "job:search:search",
        jobType: "search",
        onScreen: false,
        symbol: "job",
        taskCategory: "job",
        trackedLabel: "Find a lost ring",
        x: 8200,
      },
    ]);
    expect(store.get("job:search")).toBeUndefined();
    expect(store.get("job:search:search")).toBeUndefined();
    expect(progress).toEqual(before);
    expect(model.stopTrackingQuest("job:1:search")).toBe(true);
    expect(model.targetMarkers(GAME_AREA, { readOnly: true }).map(({ id }) => id)).not.toContain(
      "job:search:search",
    );
    expect(model.trackQuest("job:1:search")).toBe(true);
    expect(model.targetMarkers(GAME_AREA, { readOnly: true })).toMatchObject([
      { id: "job:search:search", trackedLabel: "Find a lost ring" },
    ]);
    expect(store.get("job:search:search")).toBeUndefined();
    expect(progress).toEqual(before);
    flight.player = { x: 8200, y: 0 };
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: "job:search:search", onScreen: true, x: 8200 },
    ]);

    // Untracked, the marker stays within its range, and its card tracks it again.
    expect(model.stopTrackingQuest("job:1:search")).toBe(true);
    const [marker, ...others] = model.targetMarkers(GAME_AREA);
    expect(others).toEqual([]);
    expect(marker).toMatchObject({ onScreen: true, zoneLabel: "Find a lost ring" });
    expect(marker).not.toHaveProperty("trackedLabel");
    expect(store.get("job:search:search")).toBeUndefined();
    expect(progress).toEqual(before);
    const shown = model.markerDetails(marker!);
    if (shown?.kind !== "quest") {
      throw new Error("A search area's marker should offer Quest Details");
    }
    const card = model.markerQuestActions(marker!, shown.details);
    expect(card.toggle()).toBe(true);
    expect(model.trackedQuest).toBe("job:1:search");
    expect(card.details()).not.toBeNull();
    expect(card.toggle()).toBe(true);
    expect(card.tracking()?.tracked).toBe(false);
    expect(model.dropJob()).toBe(true);
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
  });
  it.each([false, true])(
    "binds the actual destination cue to only its stable direct guard (already identified=%s)",
    (identified) => {
      const { flight, model, store } = fixture();
      flight.objects = [];
      ensureDestinationAt(CONTENT, "quest", { x: 0, y: 0 }, flight);
      const guard = spawnChapterEnemy(CONTENT, "frigate", "cued-guard", { x: 2000, y: 0 }, flight, {
        routeId: "quest",
      })!;
      const escort = spawnChapterEnemy(
        CONTENT,
        "fighter",
        "uncued-escort",
        { x: 2100, y: 0 },
        flight,
        { escortOf: guard.id },
      )!;
      if (identified) {
        store.set(guard.id, "identified");
      }
      model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
      expect(model.flightEvents).toContainEqual({ id: "quest", type: "guardCue" });
      expect(flight.guardCues).toContain("quest");
      delete flight.summonedGuards;
      expect(store.get(guard.id)).toBe("identified");
      expect(store.get(escort.id)).toBeUndefined();
      expect(model.targetMarkers(GAME_AREA).find(({ id }) => id === guard.id)).toMatchObject({
        identified: true,
      });
      guard.x = PLACES_RANGE + 1;
      guard.y = 0;
      expect(model.targetMarkers(GAME_AREA).some(({ id }) => id === guard.id)).toBe(false);
      guard.x = PLACES_RANGE;
      expect(model.targetMarkers(GAME_AREA).some(({ id }) => id === guard.id)).toBe(true);
    },
  );

  it("identifies the retained facade target only after actual display", () => {
    const { model, place, store } = fixture();
    store.set(place.id, "sensed");
    expect(model.pennyMarkers(GAME_AREA)).toEqual(model.targetMarkers(GAME_AREA));
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([{ id: place.id, identified: false }]);
    place.x = 100;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(store.get(place.id)).toBe("sensed");
    model.markerTargetDisplayed(place.id);
    place.x = 2000;
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([{ id: place.id, identified: true }]);
    expect(model.state.progress[1].charted).toEqual([]);
    expect(model.state.progress[1].known).toEqual([]);
  });
  it("resolves only marker projections from the current visible flight without changing discovery", () => {
    const { flight, model, place, progress, store } = fixture();
    store.set(place.id, "sensed");
    const [sensed] = model.targetMarkers(GAME_AREA);
    const before = structuredClone(model.state);
    expect(model.markerDetails(sensed!)).toEqual({
      kind: "point",
      point: { category: "objective", distance: 2000, identified: false, symbol: sensed!.symbol },
    });
    expect(model.state).toEqual(before);
    expect(model.markerDetails({ ...sensed!, identified: true })).toBeNull();

    place.x = 100;
    expect(model.markerDetails(sensed!)).toBeNull();
    place.x = PLACES_RANGE + 1;
    expect(model.markerDetails(sensed!)).toBeNull();
    place.x = 2000;
    model.markerTargetDisplayed(place.id);
    expect(model.markerDetails(sensed!)).toBeNull();
    const [identified] = model.targetMarkers(GAME_AREA);
    expect(model.markerDetails(identified!)).toEqual({
      kind: "point",
      point: { category: "objective", distance: 2000, identified: true, symbol: sensed!.symbol },
    });
    expect(progress.known).toEqual([]);
    expect(progress.charted).toEqual([]);

    place.hp = 0;
    expect(model.markerDetails(identified!)).toBeNull();
    expect(store.get(place.id)).toBe("identified");
    place.hp = 1;
    model.state.flight = structuredClone(flight);
    expect(model.markerDetails(identified!)).toBeNull();
  });
  it("uses the inclusive shared range, hides outside it and restores the same target without narration", () => {
    const { model, place, store } = fixture();
    store.set(place.id, "sensed");
    place.x = PLACES_RANGE;
    expect(model.targetMarkers(GAME_AREA).map(({ id }) => id)).toEqual([place.id]);
    place.x++;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(store.get(place.id)).toBe("sensed");
    place.x = 1450;
    model.state.notice = "Another notice";
    expect(model.targetMarkers(GAME_AREA).map(({ id }) => id)).toEqual([place.id]);
  });
  it("does not replace an existing marker with a nearer target and represents both sensed IDs", () => {
    const { flight, model, place, store } = fixture();
    store.set(place.id, "sensed");
    const other = { ...place, id: "place:near", x: 1000 };
    flight.objects.push(other);
    expect(model.targetMarkers(GAME_AREA).map(({ id }) => id)).toEqual([place.id]);
    store.set(other.id, "sensed");
    expect(model.targetMarkers(GAME_AREA).map(({ id }) => id)).toEqual([place.id, other.id]);
  });
  it.each([
    { kind: "rock" },
    { kind: "debris" },
    { kind: "hazard" },
    { kind: "wreck" },
    { amount: 4, kind: "pickup", role: "discovery" },
  ] as const)("never marks a $kind, displayed or known", (shape) => {
    const { flight, model, store } = fixture();
    const object = { ...shape, hp: 1, id: `scenery:${shape.kind}`, radius: 20, x: 100, y: 0 };
    flight.objects = [object as SpaceObject];
    // A draw acknowledgment, as the sense-range capture once sent for every drawn object.
    model.markerTargetDisplayed(object.id);
    expect(store.get(object.id)).toBeUndefined();
    store.set(object.id, "identified");
    object.x = 2000;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
  });
  it("hides on screen without identifying and never treats absence as explicit removal", () => {
    const { flight, model, place, store } = fixture();
    store.set(place.id, "sensed");
    place.x = 100;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(store.get(place.id)).toBe("sensed");
    flight.objects = [];
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(store.get(place.id)).toBe("sensed");
    place.x = 2000;
    flight.world.notables[place.id] = place;
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([{ id: place.id, identified: false }]);
    flight.world.notables[place.id] = null;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(store.get(place.id)).toBeUndefined();
  });
  it("does not reveal a hidden destination because an accepted quest references it", () => {
    const { flight, model, progress } = fixture();
    progress.introduced = true;
    progress.stage = 1;
    flight.objects = [{ hp: 1, id: "workshop", kind: "destination", radius: 10, x: 2000, y: 0 }];
    const before = structuredClone(progress);
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(progress).toEqual(before);
    model.markerTargetDisplayed("workshop");
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: "workshop", identified: true, symbol: "workshop" },
    ]);
    expect(progress.known).toEqual(before.known);
    expect(progress.charted).toEqual(before.charted);
    expect(progress.stage).toBe(before.stage);
  });
  it("merges known quest targets and ordinary knowledge without duplicate target identities", () => {
    const { flight, model, progress } = fixture();
    progress.introduced = true;
    progress.stage = 1;
    progress.known.push("workshop");
    flight.objects = [{ hp: 1, id: "workshop", kind: "destination", radius: 10, x: 2000, y: 0 }];
    expect(model.targetMarkers(GAME_AREA).filter(({ id }) => id === "workshop")).toHaveLength(1);
  });
  it("colours an independently sensed search target without disclosing it", () => {
    const { flight, model, progress, store } = fixture(3);
    // Whirlpool's search for the whale's family names no place.
    Object.assign(progress, { introduced: true, known: ["whale"], stage: 3 });
    const family = {
      hp: 1,
      id: "family",
      kind: "destination",
      radius: 10,
      x: 2000,
      y: 0,
    } as const;
    flight.objects = [family];
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    // Inside the explored area it shows, unknown and unnamed.
    expect(model.map?.places.find(({ id }) => id === "family")).toMatchObject({
      identified: false,
      label: "",
    });
    store.set(family.id, "sensed");
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: "family", identified: false, taskCategory: "story", x: 2000, y: 0 },
    ]);
    expect(store.get(family.id)).toBe("sensed");
    // Inside the explored area it shows, unknown and unnamed.
    expect(model.map?.places.find(({ id }) => id === "family")).toMatchObject({
      identified: false,
      label: "",
    });
    progress.resolved = true;
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: "family", identified: false, taskCategory: "generic" },
    ]);
    // Inside the explored area it shows, unknown and unnamed.
    expect(model.map?.places.find(({ id }) => id === "family")).toMatchObject({
      identified: false,
      label: "",
    });
    expect(store.get(family.id)).toBe("sensed");
    progress.resolved = false;
    progress.known.push(family.id);
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      {
        id: "family",
        identified: true,
        symbol: "person",
        taskCategory: "story",
        x: 2000,
        y: 0,
      },
    ]);
    expect(model.map?.places.find(({ id }) => id === "family")).toMatchObject({
      identified: true,
      taskCategory: "story",
    });
  });

  it("keeps one target and does not promote project catalogue or donation facts into a marker", () => {
    const { flight, model, progress } = fixture();
    Object.assign(progress, { introduced: true, questItem: "food", stage: 1 });
    progress.known.push("workshop");
    const workshop = {
      hp: 1,
      id: "workshop",
      kind: "destination",
      radius: 10,
      x: 2000,
      y: 0,
    } as const;
    flight.objects = [workshop];
    model.state.tasks[1] = {
      carrying: true,
      id: "carried-job",
      item: "seeds",
      kind: "job",
      reward: 17,
      rewardIsFinal: true,
      station: "issuer",
      target: workshop,
      type: "delivery",
    };
    const check = (taskCategory: "story" | "job" | "generic") => {
      const edge = model.targetMarkers(GAME_AREA).filter(({ id }) => id === "workshop");
      const map = model.map!.places.filter(({ id }) => id === "workshop");
      expect(edge).toMatchObject([
        { identified: true, symbol: "workshop", taskCategory, x: 2000, y: 0 },
      ]);
      expect(map).toMatchObject([{ symbol: "workshop", taskCategory, x: 2000, y: 0 }]);
    };
    check("story");
    progress.resolved = true;
    check("job");
    delete model.state.tasks[1];
    check("generic");
    progress.donated.workshopCrane = 1;
    check("generic");
    flight.player.x = 2000 - PLACES_RANGE - 1;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    flight.player.x++;
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: "workshop", taskCategory: "generic" },
    ]);
    progress.donated.workshopCrane = galaxyProjects(1)[1]!.cost;
    expect(model.targetMarkers(GAME_AREA)[0]).toMatchObject({ taskCategory: "generic" });
    expect(model.map!.places.find(({ id }) => id === "workshop")).toMatchObject({
      taskCategory: "generic",
    });
    // The only place Ada has identified; others in the explored area show as unknown.
    expect(model.map!.places.filter(({ identified }) => identified).map(({ id }) => id)).toEqual([
      "workshop",
    ]);
  });

  it("tints only the place the story sends Ada to now", () => {
    const { flight, model, progress } = fixture(3);
    const place = (id: string, x: number) =>
      ({ hp: 1, id, kind: "destination", radius: 10, x, y: 0 }) as const;
    flight.objects = [place("whale", 1500), place("family", 2000)];
    const tints = () =>
      Object.fromEntries(
        model.targetMarkers(GAME_AREA).map(({ id, taskCategory }) => {
          expect(model.map!.places.find((entry) => entry.id === id)?.taskCategory).toBe(
            taskCategory,
          );
          return [id, taskCategory];
        }),
      );
    progress.known = ["whale", "family"];
    // Before the quest, the first story place alone.
    expect(tints()).toEqual({ family: "generic", whale: "story" });
    Object.assign(progress, { introduced: true, stage: 3 });
    expect(tints()).toEqual({ family: "story", whale: "generic" });
    // Only the way home to Earth is left.
    Object.assign(progress, { holodisk: true, questComplete: true, stage: 5 });
    expect(tints()).toEqual({ family: "generic", whale: "generic" });
    flight.track = { id: "whale", kind: "point" };
    expect(tints()).toEqual({ family: "generic", whale: "generic" });
  });

  it("tints a rescue's stranded craft and not the station that issued it", () => {
    const { flight, model, progress } = fixture(3);
    const site = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      3,
      40_000,
      flight.player,
    )[0]!;
    progress.stations.push(site.id);
    flight.player = { x: site.x, y: site.y };
    exploreAround(progress, [flight.player]);
    model.state.tasks[3] = {
      id: "held-rescue",
      item: "shuttle",
      kind: "job",
      reward: 17,
      rewardIsFinal: true,
      station: site.id,
      target: { id: "", x: site.x + 1500, y: site.y },
      type: "rescue",
    };
    const places = model.map!.places;
    expect(places.find(({ id }) => id === site.id)).toMatchObject({ taskCategory: "generic" });
    expect(places.find(({ id }) => id === "job:held-rescue")).toMatchObject({
      taskCategory: "job",
    });
  });

  it("marks an optional boss apart from an ordinary heavy until the boss is disabled", () => {
    const { flight, model, progress } = fixture();
    const hammer = boss(SUNFLOWER_CAPITAL_BOSS.id, "capital");
    // An ordinary heavy guarding no route.
    const heavy = boss("ordinary-frigate", "frigate");
    delete heavy.routeId;
    // An identified boss keeps the points of interest range, an ordinary heavy the enemies'.
    hammer.x = PLACES_RANGE;
    heavy.x = 700;
    heavy.y = 600;
    flight.objects = [hammer, heavy];
    flight.markerActors = {
      encounterSeed: flightEncounterSeed(flight),
      knowledge: { [hammer.id]: "identified", [heavy.id]: "identified" },
    };
    progress.introduced = true;
    const markers = model.targetMarkers(GAME_AREA);
    expect(markers.find(({ id }) => id === hammer.id)).toMatchObject({
      identified: true,
      symbol: "optionalBoss",
      taskCategory: "story",
    });
    expect(markers.find(({ id }) => id === heavy.id)).toMatchObject({
      identified: true,
      symbol: "heavy",
    });
    hammer.enemy!.disabled = true;
    expect(model.targetMarkers(GAME_AREA).find(({ id }) => id === hammer.id)?.symbol).toBe(
      "destination",
    );
  });
  describe("a tracked target on screen", () => {
    const OFF = 2000;
    const ON = 100;
    /** `target` tracked as a point and identified, read off screen, on screen, then off again. */
    function tracked(target: SpaceObject, galaxy: 1 | 3 = 1) {
      const { flight, model } = fixture(galaxy);
      flight.objects = [target];
      flight.markerActors = {
        encounterSeed: flightEncounterSeed(flight),
        knowledge: { [target.id]: "identified" },
      };
      flight.track = { id: target.id, kind: "point" };
      const at = (x: number) => {
        Object.assign(target, { x, y: 0 });
        return model.targetMarkers(GAME_AREA).find(({ id }) => id === target.id);
      };
      const markers = [at(OFF), at(ON), at(OFF)];
      expect(flight.track).toEqual({ id: target.id, kind: "point" });
      expect(flight.markerActors.knowledge).toEqual({ [target.id]: "identified" });
      return markers;
    }
    const shown = (onScreen: boolean) => ({ onScreen, trackedLabel: expect.any(String) as string });
    const heavy = (id: string, archetype: "capital" | "fighter" | "frigate") => {
      const actor = boss(id, archetype);
      delete actor.routeId;
      return actor;
    };

    it.each([
      ["boss", heavy(SUNFLOWER_CAPITAL_BOSS.id, "capital")],
      ["frigate", heavy("ordinary-frigate", "frigate")],
      ["fighter", heavy("ordinary-fighter", "fighter")],
      ["route guard", boss("route-frigate", "frigate")],
    ])("shows a %s's marker and label only off screen", (_, actor) => {
      expect(tracked(actor)).toEqual([
        expect.objectContaining(shown(false)),
        undefined,
        expect.objectContaining(shown(false)),
      ]);
    });

    it.each([
      [1, SUNFLOWER_CAPITAL_BOSS.id, "optionalBoss"],
      [3, WHIRLPOOL_CAPITAL_BOSS.id, "storyBoss"],
    ] as const)("keeps the boss marker of galaxy %i's tracked boss", (galaxy, id, symbol) => {
      expect(tracked(heavy(id, "capital"), galaxy)[0]).toMatchObject({ symbol });
    });

    it("keeps a disabled ship's marker, which fights no more", () => {
      const wreck = heavy("ordinary-frigate", "frigate");
      wreck.enemy!.disabled = true;
      expect(tracked(wreck)[1]).toMatchObject(shown(true));
    });

    it.each(["whale", "place:a"])("keeps the marker of %s", (id) => {
      const place: SpaceObject = { hp: 1, id, kind: "destination", radius: 5, x: 0, y: 0 };
      expect(tracked(place, 3)[1]).toMatchObject(shown(true));
    });
  });
  it("does not disclose summoned ordinary quest or station guards outside range", () => {
    const { flight, model } = fixture();
    flight.objects = [boss("quest-frigate", "frigate"), boss("quest-platform", "platform")];
    flight.summonedGuards = flight.objects.map(({ id }) => id);
    flight.guardCues = ["workshop"];
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    expect(flight.markerActors).toBeUndefined();
  });
  it("limits distant disclosure to the active canonical flagship encounter and terminates it", () => {
    const { model } = fixture();
    const flight = createFlight(CONTENT, 6, 7, { known: [] });
    flight.player = { x: 0, y: 0 };
    model.state.flight = flight;
    const flagship = boss(PHANTOM_FLAGSHIP, "capital");
    flight.objects = [flagship, boss("escort", "fighter")];
    flight.phantom = {
      allies: [],
      allyTurn: 0,
      blockades: {},
      chatter: [],
      disabledCued: false,
      enemyIds: [PHANTOM_FLAGSHIP, "escort"],
      phase: "flagship",
      resolvedIds: [],
      wave: 3,
      waypoint: { x: 8000, y: 0 },
    };
    expect(model.targetMarkers(GAME_AREA).map(({ id }) => id)).toEqual([PHANTOM_FLAGSHIP]);
    // The boss the story needs beaten takes the story boss marker.
    expect(model.targetMarkers(GAME_AREA)).toMatchObject([
      { id: PHANTOM_FLAGSHIP, identified: true, symbol: "storyBoss", taskCategory: "story" },
    ]);
    flight.phantom.phase = "salvaged";
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
    flagship.x = PLACES_RANGE - 1000;
    expect(model.targetMarkers(GAME_AREA).map(({ id }) => id)).toEqual([PHANTOM_FLAGSHIP]);
    flagship.x = 8000;
    flight.phantom.phase = "flagship";
    flagship.enemy!.disabled = true;
    expect(model.targetMarkers(GAME_AREA)).toEqual([]);
  });
});
