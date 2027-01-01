import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { deliveryDestination, DESTINATIONS } from "../data/destinations.ts";
import { ECONOMY } from "../data/economy.ts";
import { LANDMARK_TUNING } from "../data/jobs.ts";
import { radarRanges } from "../data/ranges.ts";
import { REFUSAL_LINES } from "../data/refusalLines.ts";
import { SCREEN } from "../data/screen.ts";
import { CARTWHEEL_STORY_SHIPS } from "../data/storyShips.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { activateCartwheelHubFixture } from "../testing/cartwheel.fixture.ts";
import { exploreAround } from "../testing/explored.ts";
import { onFixedLayouts } from "../testing/fixedLayouts.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import {
  EXPLORED_CELL,
  exploredArea,
  exploredFlownCells,
  exploredPercent,
  NO_EXPLORED,
  recordFlownPath,
} from "./explored.ts";
import { ensureDestination, ensureStation } from "./flight/index.ts";
import { galaxyRoute, GameModel } from "./game/gameModel.ts";
import { canTravelToStation } from "./game/stationVisits.ts";
import { landmarkSites, landmarkTotal } from "./landmarks.ts";
import {
  type AreaMapPlace,
  CHARTING_RADIUS,
  destinationSymbol,
  type LandmarkChart,
  localMap,
  type MapContext,
  type MapPlace,
  mapTravelTooClose,
  NO_LANDMARKS,
  placeTag,
  placeType,
  withinChartingRadius,
} from "./map.ts";
import {
  flightStationContext,
  stationDisplayName,
  type StationSite,
  stationsNear,
  worldStationById,
  worldStationsNear,
} from "./stations/index.ts";
import type { GameState } from "./types.ts";
import { wrappedDistance } from "./world/index.ts";

/** The reveal radius a test's own map context gives. */
const REVEAL_RADIUS = radarRanges(2).places;
/** The reveal radius of a new save's flight. */
const START_REVEAL_RADIUS = radarRanges(1).places;

// A first flight in galaxy one with nothing discovered.
function flying() {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.startGalaxy(1);
  return model;
}

const WORLD = { worldSide: GALAXY_SIDE };
// The nearest station at least two cells past the charted area.
const beyondOf = (sites: readonly StationSite[]) =>
  sites
    .filter((site) => Math.hypot(site.x, site.y) > CHARTING_RADIUS + 2 * ECONOMY.station.cellSize)
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0]!;
// The unbounded layout, which the map context below reads.
const inside = stationsNear(ECONOMY, 1, CHARTING_RADIUS, { x: 0, y: 0 });
const beyond = beyondOf(stationsNear(ECONOMY, 1, GALAXY_SIDE / 2, { x: 0, y: 0 }));
// A flight's periodic layout.
const flightInside = worldStationsNear(WORLD, ECONOMY, 1, CHARTING_RADIUS, { x: 0, y: 0 });
const flightBeyond = beyondOf(
  worldStationsNear(WORLD, ECONOMY, 1, GALAXY_SIDE / 2, { x: 0, y: 0 }),
);

describe("priced local Map teleport", () => {
  it("pages a discovered station, charges once, and saves the arrival and balance", () => {
    const model = flying();
    const flight = model.state.flight!;
    const progress = model.state.progress[1];
    const target = worldStationById(flightStationContext(flight), ECONOMY, 1, flightBeyond.id)!;
    expect(flight.objects.some(({ id }) => id === target.id)).toBe(false);
    progress.stations.push(target.id);
    exploreAround(progress, [target]);
    model.state.economy.stardust = 49;
    expect(model.map?.places.find(({ id }) => id === target.id)?.travel).toBe(true);
    const start = { ...flight.player };
    expect(model.canTeleport(target.id)).toBe(false);
    expect(model.teleport(target.id)).toBe(false);
    expect(flight.objects.some(({ id }) => id === target.id)).toBe(false);
    expect(flight.player).toEqual(start);
    expect(model.state.economy.stardust).toBe(49);

    model.state.economy.stardust = 50;
    expect(model.canTeleport(target.id)).toBe(true);
    expect(model.teleport(target.id)).toBe(true);
    const arrival = { x: target.x, y: target.y };
    expect(flight.player).toEqual(arrival);
    expect(model.state.economy.stardust).toBe(0);
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.flight?.player).toEqual(arrival);
    expect(loaded.state.economy.stardust).toBe(0);
    expect(loaded.teleport(target.id)).toBe(false);
    expect(loaded.state.flight?.player).toEqual(arrival);
    expect(loaded.state.economy.stardust).toBe(0);
  });

  it("leaves a closed station card behind only after a successful jump", () => {
    const model = flying();
    const flight = model.state.flight!;
    const stationContext = flightStationContext(flight);
    const origin = ensureStation(CONTENT, flightInside[0]!.id, flight)!;
    const target = worldStationById(stationContext, ECONOMY, 1, flightBeyond.id)!;
    model.state.progress[1].stations.push(origin.id, target.id);
    exploreAround(model.state.progress[1], [target]);
    flight.player = { x: origin.x, y: origin.y };
    const dialogue = {
      choices: [
        { id: "drop", label: "Drop" },
        { id: "keep", label: "Keep activity" },
      ],
      context: `activityActive:${origin.id}`,
      text: "",
      title: "",
    };
    model.state.dialogue = dialogue;
    model.closeInteraction();

    model.state.economy.stardust = 49;
    expect(model.teleport(target.id)).toBe(false);
    expect(flight.player).toEqual({ x: origin.x, y: origin.y });
    expect(model.state.dialogue).toBeNull();
    expect(model.state.economy.stardust).toBe(49);
    expect(model.reopenInteraction()).toBe(true);
    expect(model.state.dialogue).toEqual(dialogue);
    model.closeInteraction();

    model.state.economy.stardust = 50;
    expect(model.canTeleport(target.id)).toBe(true);
    expect(model.teleport(target.id)).toBe(true);
    expect(flight.player).toEqual({ x: target.x, y: target.y });
    expect(model.state.dialogue).toBeNull();
    expect(model.state.economy.stardust).toBe(0);

    flight.player = { x: origin.x, y: origin.y };
    expect(model.reopenInteraction()).toBe(false);
  });

  it("uses the closed ship-centred rectangle across both wrapped seams", () => {
    const halfWidth = SCREEN.width / 2;
    const halfHeight = SCREEN.height / 2;
    const seam = GALAXY_SIDE / 2;
    const player = { x: seam - 12, y: -seam + 10 };
    const corner = { x: -seam + halfWidth - 12, y: seam - halfHeight + 10 };
    expect(mapTravelTooClose(WORLD, player, player)).toBe(true);
    expect(mapTravelTooClose(WORLD, player, corner)).toBe(true);
    expect(mapTravelTooClose(WORLD, corner, player)).toBe(true);
    expect(mapTravelTooClose(WORLD, player, { ...corner, x: corner.x + 1 })).toBe(false);
    expect(mapTravelTooClose(WORLD, player, { ...corner, y: corner.y - 1 })).toBe(false);
    expect(mapTravelTooClose({}, player, corner)).toBe(false);
  });

  it("keeps a nearby known station offered but refuses arrival and only charges outside the view", () => {
    const model = flying();
    const flight = model.state.flight!;
    const progress = model.state.progress[1];
    const station = worldStationById(flightStationContext(flight), ECONOMY, 1, flightBeyond.id)!;
    progress.stations.push(station.id);
    exploreAround(progress, [station]);
    model.state.economy.stardust = 50;
    const centre = { x: station.x, y: station.y };
    const corner = { x: station.x + SCREEN.width / 2, y: station.y - SCREEN.height / 2 };
    for (const start of [centre, corner]) {
      flight.player = { ...start };
      expect(model.map?.places.find(({ id }) => id === station.id)?.travel).toBe(true);
      expect(model.canTeleport(station.id)).toBe(false);
      expect(model.teleport(station.id)).toBe(false);
      expect(model.state.notice).toBe("Too close to warp");
      expect(flight.player).toEqual(start);
      expect(model.state.economy.stardust).toBe(50);
    }
    model.state.economy.stardust = 49;
    expect(model.teleport(station.id)).toBe(false);
    expect(model.state.notice).toBe("Too close to warp");
    flight.player = { ...corner, x: corner.x + 1 };
    model.state.notice = "";
    expect(model.teleport(station.id)).toBe(false);
    expect(model.state.notice).toBe("");
    expect(model.state.economy.stardust).toBe(49);
    model.state.economy.stardust = 50;
    expect(model.canTeleport(station.id)).toBe(true);
    expect(model.teleport(station.id)).toBe(true);
    expect(flight.player).toEqual(centre);
    expect(model.state.economy.stardust).toBe(0);
  });

  it("keeps a known story destination on the map and rejects direct or stale Travel calls", () => {
    const model = flying();
    const flight = model.state.flight!;
    const target = ensureDestination(CONTENT, "growers", flight);
    const progress = model.state.progress[1];
    progress.known.push(target.id);
    exploreAround(progress, [target]);
    model.state.economy.stardust = 75;
    expect(model.map?.places.find(({ id }) => id === target.id)).toMatchObject({
      identified: true,
      travel: false,
    });
    const start = { ...flight.player };
    expect(model.canTeleport(target.id)).toBe(false);
    expect(model.teleport(target.id)).toBe(false);

    flight.objects = flight.objects.filter(({ id }) => id !== target.id);
    expect(model.teleport(target.id)).toBe(false);
    expect(flight.objects.some(({ id }) => id === target.id)).toBe(false);
    expect(flight.player).toEqual(start);
    expect(model.state.economy.stardust).toBe(75);
  });

  it("rechecks discovery, current-galaxy station validity and danger before charging", () => {
    const model = flying();
    const flight = model.state.flight!;
    const progress = model.state.progress[1];
    const placement = flightStationContext(flight);
    const target = worldStationById(placement, ECONOMY, 1, flightBeyond.id)!;
    const elsewhere = worldStationsNear(placement, ECONOMY, 2, CHARTING_RADIUS, {
      x: 0,
      y: 0,
    }).find(({ id }) => !worldStationById(placement, ECONOMY, 1, id))!;
    model.state.economy.stardust = 75;
    const start = { ...flight.player };
    expect(model.canTeleport(target.id)).toBe(false);
    expect(model.teleport(target.id)).toBe(false);
    progress.stations.push(target.id, elsewhere.id, "not-a-station");
    expect(model.canTeleport(target.id)).toBe(true);
    flight.dangerFor = 1;
    expect(model.canTeleport(target.id)).toBe(false);
    expect(model.teleport(target.id)).toBe(false);
    expect(REFUSAL_LINES.danger).toContain(model.state.notice);
    flight.dangerFor = 0;
    expect(model.teleport(elsewhere.id)).toBe(false);
    expect(model.teleport("not-a-station")).toBe(false);
    progress.stations.splice(progress.stations.indexOf(target.id), 1);
    expect(model.teleport(target.id)).toBe(false);
    expect(flight.player).toEqual(start);
    expect(model.state.economy.stardust).toBe(75);
  });
});

/**
 * The places a galaxy's model would offer: its discovered destinations and stations and charted
 * landmarks, each identified, as GameModel's map composes them.
 */
function identifiedPlaces(
  placement: Parameters<typeof worldStationById>[0],
  flight: MapContext["flight"],
  progress: MapContext["progress"],
  landmarks: LandmarkChart,
  label: MapContext["label"],
): AreaMapPlace[] {
  const destinations = progress.known.flatMap((id): AreaMapPlace[] => {
    const object = flight.objects.find((entry) => entry.kind === "destination" && entry.id === id);
    return object
      ? [
          {
            id,
            identified: true,
            kind: "destination",
            label: label(id, "destination"),
            symbol: destinationSymbol(id),
            x: object.x,
            y: object.y,
          },
        ]
      : [];
  });
  const stations = progress.stations.flatMap((id): AreaMapPlace[] => {
    const site = worldStationById(placement, ECONOMY, flight.galaxy as GalaxyNumber, id);
    return site
      ? [
          {
            id,
            identified: true,
            kind: "station",
            label: label(id, "station"),
            symbol: "station",
            x: site.x,
            y: site.y,
          },
        ]
      : [];
  });
  const charted = landmarks.charted.map(({ id, kind, label: name, x, y }): AreaMapPlace => ({
    id,
    identified: true,
    kind: "landmark",
    label: name,
    symbol: kind,
    x,
    y,
  }));
  return [...destinations, ...stations, ...charted];
}

/** An explored record round each place, as if Ada had flown past it. */
function exploredAround(places: readonly Vec[]): string {
  return places.reduce((explored, place) => recordFlownPath(explored, place, place), NO_EXPLORED);
}

function context(
  model: GameModel,
  progress: MapContext["progress"],
  landmarks: LandmarkChart = NO_LANDMARKS,
  objective: string | null = null,
  job: MapContext["job"] = null,
  quests: MapContext["quests"] = { job: null, story: "", storyComplete: false },
): MapContext {
  const label: MapContext["label"] = (id, kind) => `${kind}:${id}`;
  const areaPlaces = identifiedPlaces({}, model.state.flight!, progress, landmarks, label);
  return {
    areaPlaces,
    canTravelToStation: (id) => canTravelToStation(model.state.flight!, progress, id),
    explored: exploredAround(areaPlaces),
    flight: model.state.flight!,
    holodisk: null,
    job,
    label,
    landmarks,
    objective,
    progress,
    quests,
    revealRadius: REVEAL_RADIUS,
  };
}

describe("galaxy map", () => {
  it("charts a circle of 25000 world units holding several stations", () => {
    expect(CHARTING_RADIUS).toBe(25000);
    expect(inside.length).toBeGreaterThan(3);
    expect(Math.hypot(beyond.x, beyond.y)).toBeGreaterThan(CHARTING_RADIUS);
  });

  it("shows only Ada with nothing discovered, never an undiscovered place", () => {
    const model = flying();
    const flight = model.state.flight!;
    ensureDestination(CONTENT, "growers", flight);
    const map = localMap(context(model, { known: [], stations: [] }));
    expect(map.places).toEqual([]);
    expect(map.mapped).toBe(0);
    expect(map.player).toEqual(flight.player);
  });

  it("shows each discovered destination at its place, marking the objective once mapped", () => {
    const model = flying();
    const growers = ensureDestination(CONTENT, "growers", model.state.flight!);
    ensureDestination(CONTENT, "workshop", model.state.flight!);
    const map = localMap(
      context(model, { known: ["growers"], stations: [] }, NO_LANDMARKS, "growers"),
    );
    expect(map.places).toEqual([
      {
        id: "growers",
        identified: true,
        job: false,
        kind: "destination",
        label: "destination:growers",
        objective: true,
        symbol: "growers",
        travel: false,
        x: growers.x,
        y: growers.y,
      },
    ]);
    // An objective not yet mapped never shows.
    const unmapped = localMap(
      context(model, { known: ["growers"], stations: [] }, NO_LANDMARKS, "workshop"),
    );
    expect(unmapped.places.map(({ id, objective }) => [id, objective])).toEqual([
      ["growers", false],
    ]);
  });

  it("shows discovered stations only inside the explored area, adding nothing to the percent", () => {
    const model = flying();
    const near = inside[0]!;
    const discovered = context(model, { known: [], stations: [near.id, beyond.id] });
    const map = localMap({ ...discovered, explored: exploredAround([near]) });
    expect(map.places.map(({ id, kind, x, y }) => [id, kind, x, y])).toEqual([
      [near.id, "station", near.x, near.y],
    ]);
    expect(map.mapped).toBe(exploredPercent(REVEAL_RADIUS, exploredAround([near])));
  });

  it("maps the explored share of the charting circle, rounded down, whatever is discovered", () => {
    const model = flying();
    for (const id of galaxyRoute(1)) {
      ensureDestination(CONTENT, id, model.state.flight!);
    }
    const discovered = context(model, {
      known: [...galaxyRoute(1)],
      stations: inside.map(({ id }) => id),
    });
    expect(localMap({ ...discovered, explored: NO_EXPLORED }).mapped).toBe(0);
    // A 20000 flight across the origin explores a stadium twice the reveal radius wide: 7.55% of
    // the circle.
    const flown = recordFlownPath(NO_EXPLORED, { x: -10000, y: 0 }, { x: 10000, y: 0 });
    const stadium = 20000 * 2 * REVEAL_RADIUS + Math.PI * REVEAL_RADIUS ** 2;
    const exact = (100 * stadium) / (Math.PI * CHARTING_RADIUS ** 2);
    expect(Math.floor(exact)).toBe(7);
    expect(
      localMap({ ...context(model, { known: [], stations: [] }), explored: flown }).mapped,
    ).toBe(7);
  });

  it("charts landmarks through their slot: shown, filling the survey pips, and a Travel target", () => {
    const model = flying();
    const landmarks: LandmarkChart = {
      charted: [{ id: "comet", kind: "nebula", label: "Comet", x: 1000, y: 2000 }],
      total: 2,
    };
    const map = localMap(context(model, { known: [], stations: [] }, landmarks));
    expect(map.places).toEqual([
      {
        id: "comet",
        identified: true,
        job: false,
        kind: "landmark",
        label: "Comet",
        objective: false,
        symbol: "nebula",
        travel: false,
        x: 1000,
        y: 2000,
      },
    ]);
    expect(map.surveyed).toBe(0.5);
    expect(map.mapped).toBe(exploredPercent(REVEAL_RADIUS, exploredAround([{ x: 1000, y: 2000 }])));
  });

  it("marks the held job's target: a shown place, or its own spot that counts for nothing", () => {
    const model = flying();
    const growers = ensureDestination(CONTENT, "growers", model.state.flight!);
    const onPlace = localMap(
      context(model, { known: ["growers"], stations: [] }, NO_LANDMARKS, null, {
        area: null,
        id: "growers",
        label: "Deliver seeds to Grower",
        type: "delivery",
        x: growers.x,
        y: growers.y,
      }),
    );
    expect(onPlace.places.map(({ id, job, kind }) => [id, job, kind])).toEqual([
      ["growers", true, "destination"],
    ]);
    const spot = localMap(
      context(model, { known: ["growers"], stations: [] }, NO_LANDMARKS, null, {
        area: 900,
        id: "job:7",
        label: "Find a lost toolbox",
        type: "search",
        x: 5000,
        y: 0,
      }),
    );
    // A search's own spot carries its job type's glyph and the search area around it.
    expect(spot.searchArea).toEqual({ radius: 900, x: 5000, y: 0 });
    expect(onPlace.searchArea).toBeNull();
    expect(spot.places.at(-1)).toEqual({
      id: "job:7",
      identified: true,
      job: true,
      jobType: "search",
      kind: "job",
      label: "Find a lost toolbox",
      objective: false,
      symbol: "job",
      travel: false,
      x: 5000,
      y: 0,
    });
    expect(spot.mapped).toBe(onPlace.mapped);
  });

  it("lists the Quests lines in order, each story and job line tied to its mapped target", () => {
    const model = flying();
    const growers = ensureDestination(CONTENT, "growers", model.state.flight!);
    const job = {
      area: null,
      id: "growers",
      label: "Deliver seeds to Grower",
      type: "delivery",
      x: growers.x,
      y: growers.y,
    } as const;
    const quests = {
      job: "Deliver seeds to Grower",
      story: "Find the growers.",
      storyComplete: false,
    };
    const unmapped = localMap(
      context(model, { known: [], stations: [] }, NO_LANDMARKS, "growers", null, quests),
    );
    expect(unmapped.quests).toEqual([
      { kind: "story", target: null, text: "Find the growers." },
      { kind: "job", target: null, text: "Deliver seeds to Grower" },
    ]);
    const mapped = localMap(
      context(model, { known: ["growers"], stations: [] }, NO_LANDMARKS, "growers", job, quests),
    );
    expect(mapped.quests).toEqual([
      { kind: "story", target: "growers", text: "Find the growers." },
      { kind: "job", target: "growers", text: "Deliver seeds to Grower" },
    ]);
    // A job's own spot is its line's target.
    const spot = {
      area: 900,
      id: "job:7",
      label: "Find a lost toolbox",
      type: "search",
      x: 5000,
      y: 0,
    } as const;
    expect(
      localMap(
        context(model, { known: [], stations: [] }, NO_LANDMARKS, null, spot, {
          job: "Find a lost toolbox",
          story: "",
          storyComplete: false,
        }),
      ).quests,
    ).toEqual([{ kind: "job", target: "job:7", text: "Find a lost toolbox" }]);
  });

  it("says the story is complete once resolved, hints at job boards and lists nothing else", () => {
    const model = flying();
    const station = [inside[0]!.id];
    const done = { job: null, story: "Go home to Earth when ready", storyComplete: true };
    expect(
      localMap(context(model, { known: [], stations: station }, NO_LANDMARKS, null, null, done))
        .quests,
    ).toEqual([{ kind: "storyComplete" }, { kind: "jobBoards" }]);
    // The mining hub's board counts once it is a discovered station, though it draws as its
    // destination, not a second station place.
    const hub = localMap(
      context(model, { known: [], stations: ["hub"] }, NO_LANDMARKS, null, null, done),
    );
    expect(hub.quests).toEqual([{ kind: "storyComplete" }, { kind: "jobBoards" }]);
    expect(hub.places.some(({ id }) => id === "hub")).toBe(false);
    // No job board hint without a discovered station; nothing to do lists no lines.
    const none = { job: null, story: "", storyComplete: false };
    expect(
      localMap(context(model, { known: [], stations: [] }, NO_LANDMARKS, null, null, none)).quests,
    ).toEqual([]);
    expect(model.map?.quests).toEqual([
      {
        description: CONTENT.chapters[1]!.openingClue,
        kind: "story",
        target: null,
        text: model.objective,
      },
    ]);
  });

  it("gives each place its symbol and keeps Ada's facing and explored chunks", () => {
    const model = flying();
    const flight = model.state.flight!;
    ensureDestination(CONTENT, "workshop", flight);
    ensureDestination(CONTENT, "growers", flight);
    const map = localMap(
      context(
        model,
        { known: ["workshop", "growers"], stations: [inside[0]!.id] },
        {
          charted: [{ id: "w", kind: "wreck", label: "Sleepy Tug", x: 0, y: 0 }],
          total: 12,
        },
      ),
    );
    expect(map.places.map(({ symbol }) => symbol)).toEqual([
      "workshop",
      "growers",
      "station",
      "wreck",
    ]);
    expect(map.facing).toEqual(flight.facing);
    // Nothing is explored until Ada flies.
    expect(model.state.progress[1].explored).toBe(NO_EXPLORED);
    expect(model.map?.explored).toEqual([]);
  });

  it("is the model's Map in flight, names the discovered station, and is absent at home", () => {
    const model = flying();
    expect(model.map?.places).toEqual([]);
    expect(model.map?.mapped).toBe(0);
    model.state.progress[1].stations = [flightInside[0]!.id];
    exploreAround(model.state.progress[1], [
      worldStationById(flightStationContext(model.state.flight!), ECONOMY, 1, flightInside[0]!.id)!,
    ]);
    expect(
      model.map?.places.filter(({ identified }) => identified).map(({ label }) => label),
    ).toEqual([stationDisplayName(flightInside[0]!.id)]);
    model.returnHome();
    expect(model.map).toBeNull();
  });

  it("names and counts an explored landmark on Scan while keeping it navigation-only", () => {
    const model = flying();
    const flight = model.state.flight!;
    model.state.dialogue = null;
    flight.objects = [];
    flight.velocity = { x: 0, y: 0 };
    const landmark = landmarkSites({}, 1)[0]!;
    flight.player = { x: landmark.x + CONTENT.tuning.talkRange / 2, y: landmark.y };
    model.step(0.05, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(model.state.progress[1].charted).not.toContain(landmark.id);
    // Inside the explored area before Scan: placed, but unknown, unnamed and no Travel target.
    expect(model.map?.places.find(({ id }) => id === landmark.id)).toMatchObject({
      identified: false,
      label: "",
      travel: false,
    });
    const surveyed = model.map!.surveyed;
    model.interact();
    expect(model.state.progress[1].charted).toContain(landmark.id);
    // The landmark's own name, from its player-string key.
    const label = CONTENT.labels[landmark.name];
    expect(label).toBeTruthy();
    expect(model.map?.places.find(({ id }) => id === landmark.id)).toEqual({
      id: landmark.id,
      identified: true,
      job: false,
      kind: "landmark",
      label,
      objective: false,
      symbol: landmark.kind,
      taskCategory: "generic",
      travel: false,
      x: landmark.x,
      y: landmark.y,
    });
    // Scan charts it for the survey pips; the percent is the explored area alone.
    const survey = landmarkSites({}, 1).filter(withinChartingRadius).length;
    expect(model.map?.surveyed).toBeCloseTo(surveyed + 1 / survey);
    expect(model.map?.mapped).toBe(
      exploredPercent(START_REVEAL_RADIUS, model.state.progress[1].explored),
    );
    model.state.economy.stardust = 50;
    const departure = { ...flight.player };
    expect(model.canTeleport(landmark.id)).toBe(false);
    expect(model.teleport(landmark.id)).toBe(false);
    expect(flight.player).toEqual(departure);
    expect(model.state.economy.stardust).toBe(50);
  });

  it("keeps the 25k survey circle separate from the expanded landmark extent", () => {
    expect(CHARTING_RADIUS).toBe(25000);
    expect(LANDMARK_TUNING.radius).toBe(80000);
    for (const galaxy of [1, 2, 3, 4, 5, 6] as const) {
      const sites = landmarkSites({}, galaxy);
      expect(sites).toHaveLength(landmarkTotal({}, galaxy));
      expect(sites.some((site) => !withinChartingRadius(site))).toBe(true);
      expect(sites.slice(0, LANDMARK_TUNING.retained.count).every(withinChartingRadius)).toBe(true);
      expect(sites.every((site) => Math.hypot(site.x, site.y) <= LANDMARK_TUNING.radius)).toBe(
        true,
      );
    }
  });

  it("shows the known holodisk waypoint as a Holodisk chip without Travel until it is recovered", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.unlocked = [1, 2, 3];
    model.startGalaxy(3);
    const progress = model.state.progress[3];
    Object.assign(progress, {
      introduced: true,
      questComplete: true,
      sounder: { phase: "hidden" },
      stage: 5,
    });
    model.state.dialogue = {
      choices: [{ id: "continue", label: "Continue" }],
      context: "holodiskLead",
      text: CONTENT.chapters[3]!.dialogue.holodiskLead!.text,
      title: "Whale family",
    };
    const flight = model.state.flight!;
    expect(model.map?.places.some(({ kind }) => kind === "holodisk")).toBe(false);
    model.choose("continue");
    expect(model.state.dialogue?.context).toBe("holodiskLeadSong");
    expect(progress.sounder?.phase).toBe("active");
    expect(flight.objects.some(({ id }) => id === "holodisk")).toBe(false);
    const site = progress.requiredSites!.holodisk!;
    expect(model.map?.places.find(({ kind }) => kind === "holodisk")).toEqual({
      id: "holodisk",
      identified: true,
      job: false,
      kind: "holodisk",
      label: "Lost holodisk",
      objective: true,
      questLinks: [{ id: "story:3:5", label: model.objective }],
      symbol: "holodisk",
      taskCategory: "story",
      tracked: "story",
      travel: false,
      x: site.x,
      y: site.y,
    });
    model.state.progress[3].holodisk = true;
    expect(model.map?.places.some(({ kind }) => kind === "holodisk")).toBe(false);
  });

  it("gives every kind of place a symbol and a type line kind, except a job's own spot", () => {
    const symbols = [
      "beacon",
      "destination",
      "growers",
      "holodisk",
      "job",
      "nebula",
      "salvagers",
      "station",
      "workshop",
      "wreck",
    ] as const;
    expect(symbols.map((symbol) => [symbol, placeType({ symbol })])).toEqual([
      ["beacon", "beacon"],
      ["destination", "story"],
      ["growers", "outpost"],
      ["holodisk", "holodisk"],
      ["job", null],
      ["nebula", "nebula"],
      ["salvagers", "outpost"],
      ["station", "station"],
      ["workshop", "outpost"],
      ["wreck", "wreck"],
    ]);
  });

  it("keeps the flown area across flights and clears it on Restart", () => {
    const far = { x: 5000, y: 3000 };
    const flownAt = (explored: string) =>
      exploredFlownCells(explored).some(
        ({ x, y }) =>
          Math.abs(x - far.x) <= EXPLORED_CELL / 2 && Math.abs(y - far.y) <= EXPLORED_CELL / 2,
      );
    const model = flying();
    const flight = model.state.flight!;
    model.state.dialogue = null;
    flight.objects = [];
    flight.velocity = { x: 400, y: 0 };
    flight.player = { ...far };
    model.step(0.05, IDLE);
    expect(flownAt(model.state.progress[1].explored)).toBe(true);
    const explored = model.state.progress[1].explored;
    // An encounter the far chunk rolls would keep Ada in danger and refuse the trip home.
    flight.objects = flight.objects.filter((object) => object.kind !== "enemy");
    flight.dangerFor = 0;
    model.returnHome();
    model.startGalaxy(1);
    // With no station known, a new flight starts at the origin, and the record still reveals the far area.
    expect(model.state.flight!.player).toEqual({ x: 0, y: 0 });
    expect(flownAt(model.state.progress[1].explored)).toBe(true);
    expect(model.map?.explored.length).toBe(
      exploredArea(START_REVEAL_RADIUS, explored).covered.reduce((a, b) => a + b),
    );
    model.returnHome();
    const reloaded = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    expect(flownAt(reloaded.state.progress[1].explored)).toBe(true);
    reloaded.restart();
    expect(reloaded.screen).toBe("start");
    expect(reloaded.state.progress[1].explored).toBe(NO_EXPLORED);
    reloaded.startGalaxy(1);
    expect(flownAt(reloaded.state.progress[1].explored)).toBe(false);
  });

  it("keeps a saved explored record and refuses an invalid or former chunk record", () => {
    const saved = JSON.parse(
      onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE)).save(),
    ) as GameState;
    const flown = recordFlownPath(NO_EXPLORED, { x: 0, y: 0 }, { x: 3000, y: 0 });
    saved.progress[2].explored = flown;
    expect(restoreSave(saved)?.progress[2].explored).toBe(flown);
    // No save migrations before version 1: a former chunk record is refused, so the save resets.
    for (const bad of [["0,0", "1,-1"], ["x"], {}, "0.", "zzzzzzz", "5.0.1"]) {
      (saved.progress[2] as { explored: unknown }).explored = bad;
      expect(restoreSave(saved), JSON.stringify(bad)).toBeNull();
    }
  });

  it("shows a discovered destination only inside the explored area, at its new flight's place", () => {
    const model = flying();
    model.state.progress[1].known = ["growers"];
    model.returnHome();
    model.startGalaxy(1);
    const flight = model.state.flight!;
    const growers = flight.objects.find((o) => o.id === "growers")!;
    expect(model.map?.places.some(({ id }) => id === "growers")).toBe(false);
    model.state.dialogue = null;
    flight.player = { x: growers.x - 3000, y: growers.y };
    flight.velocity = { x: 0, y: 0 };
    model.step(0.05, IDLE);
    expect(model.map?.places.find(({ id }) => id === "growers")).toMatchObject({
      identified: true,
      x: growers.x,
      y: growers.y,
    });
  });

  it("keeps every seeded station and landmark, and each story place from them, 1020 apart", () => {
    for (const galaxy of [1, 2, 3] as const) {
      const fixed = seeded(galaxy);
      expect(fixed.length, `galaxy ${galaxy}`).toBeGreaterThan(landmarkSites({}, galaxy).length);
      expect(tooClose(fixed), `galaxy ${galaxy}`).toEqual([]);
      const placed = launched(galaxy).filter(({ id }) => !waiting(galaxy, id));
      const across = placed.flatMap((place) =>
        tooClose([place, ...fixed]).filter((pair) => pair.startsWith(`${place.id} `)),
      );
      expect(across, `galaxy ${galaxy}`).toEqual([]);
    }
  });

  it("keeps every landmark 1020 from a flight's stations in every galaxy", () => {
    const close = ([1, 2, 3, 4, 5, 6] as const).flatMap((galaxy) => {
      const stations = worldStationsNear(WORLD, ECONOMY, galaxy, GALAXY_SIDE, { x: 0, y: 0 });
      return landmarkSites({}, galaxy).flatMap((landmark) =>
        stations
          .filter((station) => wrappedDistance(GALAXY_SIDE, station, landmark) < SPACING)
          .map(
            (station) =>
              `${station.id} ${landmark.id} ${Math.round(wrappedDistance(GALAXY_SIDE, station, landmark))}`,
          ),
      );
    });
    expect(close).toEqual([]);
  });

  it("spaces a launch's mapped places 1020 apart and its story destinations 1200 apart", () => {
    for (const galaxy of [1, 2, 3] as const) {
      const story = launched(galaxy).filter(({ id }) => !waiting(galaxy, id));
      // Sunflower's three outposts, Cartwheel's hub, and the whale, family and waypoint.
      expect(story.length, `galaxy ${galaxy}`).toBe(galaxy === 2 ? 1 : 3);
      expect(tooClose([...story, ...seeded(galaxy)]), `galaxy ${galaxy}`).toEqual([]);
      expect(tooClose(story, CONTENT.tuning.storySpacing), `galaxy ${galaxy}`).toEqual([]);
    }
  });

  it("leaves Cartwheel's waiting miner and visitors off the Map, with the hub standing for them", () => {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.unlocked = [1, 2];
    model.startGalaxy(2);
    model.state.dialogue = null;
    activateCartwheelHubFixture(CONTENT, model);
    const flight = model.state.flight!;
    for (const id of ["miner", "visitors"]) {
      ensureDestination(CONTENT, id, flight);
    }
    const progress = { known: ["hub", "miner", "visitors"], stations: [] };
    const label = (id: string) => id;
    const context = {
      areaPlaces: identifiedPlaces({}, flight, progress, NO_LANDMARKS, label),
      canTravelToStation: (id: string) => canTravelToStation(flight, progress, id),
      explored: exploredAround(identifiedPlaces({}, flight, progress, NO_LANDMARKS, label)),
      flight,
      holodisk: null,
      job: null,
      label,
      landmarks: NO_LANDMARKS,
      objective: "miner",
      progress,
      quests: { job: null, story: "", storyComplete: false },
      revealRadius: REVEAL_RADIUS,
    } satisfies MapContext;
    const map = localMap(context);
    expect(map.places.map(({ id, objective }) => [id, objective])).toEqual([["hub", true]]);
  });

  it("tags a place by its name, unless Ada has yet to identify it or it is the speaker", () => {
    const place: MapPlace = {
      id: "elderLoom",
      identified: true,
      job: false,
      kind: "destination",
      label: "Elder Loom",
      objective: false,
      symbol: "person",
      travel: false,
      x: 0,
      y: 0,
    };
    const unknown = { ...place, identified: false };
    expect(placeTag(place, "Astra")).toEqual({ name: "Elder Loom", place });
    expect(placeTag(place, "Elder Loom")).toEqual({ place });
    expect(placeTag(unknown, "Astra")).toEqual({ place: unknown });
  });

  it("reads each story destination's Map kind from its data: the hub a Station, with its own icon", () => {
    // Every destination of galaxies one to three, the holodisk waypoint included, declares one.
    const ids = [...([1, 2, 3] as const).flatMap((galaxy) => galaxyRoute(galaxy)), "holodisk"];
    expect(Object.keys(DESTINATIONS)).toEqual(expect.arrayContaining(ids));
    expect(DESTINATIONS.hub?.mapKind).toBe("miningHub");
    expect(
      Object.keys(DESTINATIONS)
        .filter((id) => deliveryDestination(id))
        .sort(),
    ).toEqual(["growers", "hub", "salvagers", "workshop"]);
    expect(placeType({ symbol: DESTINATIONS.hub!.mapKind })).toBe("station");
    for (const story of ["whale", "family"]) {
      expect(placeType({ symbol: DESTINATIONS[story]!.mapKind }), story).toBe("story");
    }
    // The Map's hub place reads its kind from that field.
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.unlocked = [1, 2];
    model.startGalaxy(2);
    model.state.dialogue = null;
    activateCartwheelHubFixture(CONTENT, model);
    model.state.progress[2].known = ["hub"];
    const at = ensureDestination(CONTENT, "hub", model.state.flight!);
    model.state.progress[2].explored = recordFlownPath("", at, at);
    expect(model.map?.places.find(({ id }) => id === "hub")).toMatchObject({
      kind: "destination",
      symbol: DESTINATIONS.hub?.mapKind,
      travel: true,
    });
    const flight = model.state.flight!;
    const hub = flight.objects.find(({ id }) => id === "hub")!;
    model.state.economy.stardust = 50;
    flight.dangerFor = 0;
    expect(model.canTeleport("hub")).toBe(true);
    expect(model.teleport("hub")).toBe(true);
    expect(flight.player).toEqual({ x: hub.x, y: hub.y });
    expect(model.state.economy.stardust).toBe(0);
  });

  it("has stations outside the charting disc in every galaxy", () => {
    for (const galaxy of [1, 2, 3, 4, 5, 6] as const) {
      const far = worldStationsNear(WORLD, ECONOMY, galaxy, GALAXY_SIDE / 2, { x: 0, y: 0 }).filter(
        (site) => Math.hypot(site.x, site.y) > CHARTING_RADIUS,
      );
      expect(far.length, `galaxy ${galaxy}`).toBeGreaterThan(10);
    }
  });
});

const IDLE = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

// Gameplay keeps every mapped place at least 1020 world units apart (art/map.md scale rule).
const SPACING = 1020;
function tooClose(
  places: readonly { id: string; x: number; y: number }[],
  spacing = SPACING,
): string[] {
  return places.flatMap((a, index) =>
    places.slice(index + 1).flatMap((b) => {
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      return apart < spacing ? [`${a.id} ${b.id} ${Math.round(apart)}`] : [];
    }),
  );
}
// Cartwheel's miner and visitors wait beside the hub and are not map places.
const waiting = (galaxy: GalaxyNumber, id: string) =>
  galaxy === CARTWHEEL_STORY_SHIPS.galaxy && Object.hasOwn(CARTWHEEL_STORY_SHIPS.destinations, id);
// A galaxy's seeded places: a flight's stations in the charting disc and its landmarks.
function seeded(galaxy: GalaxyNumber) {
  return [
    ...worldStationsNear(WORLD, ECONOMY, galaxy, CHARTING_RADIUS, { x: 0, y: 0 }),
    ...landmarkSites({}, galaxy),
  ];
}
// A launch that knows the whole route, and galaxy three's waypoint, places them from the start.
function launched(galaxy: GalaxyNumber) {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [1, 2, 3];
  model.startGalaxy(galaxy);
  const flight = model.state.flight!;
  return [...galaxyRoute(galaxy), ...(galaxy === 3 ? ["holodisk"] : [])].map((id) => {
    const { x, y } = ensureDestination(CONTENT, id, flight);
    return { id, x, y };
  });
}

describe("periodic map metadata and separate procedural places", () => {
  it("carries only explicit topology and adds known POIs without survey credit or duplicate IDs", () => {
    const model = flying();
    const base = context(model, { known: [], stations: [] });
    const original = localMap(base);
    const site = {
      id: "poi:1:1,1:0",
      kind: "nebula" as const,
      label: "Nebula",
      x: 500000,
      y: -500000,
    };
    const poi = {
      id: site.id,
      identified: true,
      kind: "landmark" as const,
      label: site.label,
      symbol: site.kind,
      x: site.x,
      y: site.y,
    };
    const periodic = localMap({
      ...base,
      areaPlaces: [...base.areaPlaces, poi, poi],
      explored: exploredAround([poi]),
      worldSide: 1_152_000,
    });
    expect(original).not.toHaveProperty("worldSide");
    expect(periodic.worldSide).toBe(1_152_000);
    expect(periodic.places.filter(({ id }) => id === site.id)).toHaveLength(1);
    expect(periodic.places.find(({ id }) => id === site.id)).toMatchObject({
      kind: "landmark",
      travel: false,
    });
    expect(periodic.mapped).toBe(original.mapped);
    expect(localMap({ ...base, worldSide: 1_152_000 }).places).not.toContainEqual(
      expect.objectContaining({ id: site.id }),
    );
  });
});

it("keeps an exposed holodisk as a navigation marker in every galaxy", () => {
  const model = flying();
  const base = context(model, { known: ["holodisk"], stations: [] });
  for (const galaxy of [1, 2, 3, 4, 5, 6] as const) {
    const mapped = localMap({
      ...base,
      areaPlaces: [
        {
          id: "holodisk",
          identified: true,
          kind: "destination",
          label: "Holodisk",
          symbol: "holodisk",
          x: 20,
          y: 30,
        },
      ],
      explored: exploredAround([{ x: 20, y: 30 }]),
      flight: {
        ...base.flight,
        galaxy,
        objects: [{ hp: 1, id: "holodisk", kind: "destination", radius: 10, x: 20, y: 30 }],
      },
    });
    expect(mapped.places.find(({ id }) => id === "holodisk")?.travel).toBe(false);
  }
});

it("resolves discovered periodic stations by canonical ID without exposing other stations", () => {
  const model = flying();
  const worldSide = 1_152_000;
  const site = worldStationsNear({ worldSide }, ECONOMY, 1, CHARTING_RADIUS, { x: 0, y: 0 })[0]!;
  const base = context(model, { known: [], stations: [site.id] });
  const from = {
    ...base,
    areaPlaces: identifiedPlaces(
      { worldSide },
      model.state.flight!,
      base.progress,
      NO_LANDMARKS,
      base.label,
    ),
    canTravelToStation: (id: string) =>
      base.progress.stations.includes(id) &&
      worldStationById({ worldSide }, ECONOMY, 1, id) !== null,
    worldSide,
  };
  expect(localMap(from).places.filter(({ kind }) => kind === "station")).toEqual([
    {
      id: site.id,
      identified: true,
      job: false,
      kind: "station",
      label: `station:${site.id}`,
      objective: false,
      symbol: "station",
      travel: true,
      x: site.x,
      y: site.y,
    },
  ]);
  expect(
    localMap({ ...from, areaPlaces: [], progress: { known: [], stations: [] } }).places,
  ).toEqual([]);
});
