import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { FIRST_STORY_DISTANCE } from "../data/firstStoryPlace.ts";
import { LANDMARK_TUNING } from "../data/jobs.ts";
import { PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import { STORY_PLACES, STORY_SPACING } from "../data/storyPlaces.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { CHARTING_RADIUS } from "./explored.ts";
import { GameModel } from "./game/gameModel.ts";
import { landmarkSites } from "./landmarks.ts";
import { needleCourses } from "./needle/geometry.ts";
import { phantomFlagshipPoint } from "./phantom/chapter.ts";
import { worldStationsNear } from "./stations/index.ts";
import { spacedStoryChapter, storyPlaceCandidates } from "./storyPlaces.ts";
import type { FlightState } from "./types.ts";
import { flightWorldContext, worldDistance } from "./world/index.ts";

const SEEDS = 6;
const GALAXIES = [1, 2, 3, 4, 5, 6] as const;

function entropy(seed: number): () => number {
  let state = Math.imul(seed, 2654435761) >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  };
}

function launch(galaxy: GalaxyNumber, seed: number): GameModel {
  const model = new GameModel(CONTENT, entropy(seed), SAVE_RESTORE);
  model.state.unlocked = [...GALAXIES];
  for (const id of GALAXIES) {
    model.state.progress[id].opened = true;
  }
  model.startGalaxy(galaxy);
  return model;
}

/** Each story place a launch has placed or reserved, by id. */
function storyPlaces(model: GameModel): Map<string, Vec> {
  const flight = model.state.flight!;
  const progress = model.state.progress[flight.galaxy];
  const places = new Map<string, Vec>();
  for (const id of STORY_PLACES[flight.galaxy]?.places ?? []) {
    const site =
      id === PHANTOM_FLAGSHIP
        ? flight.phantom?.waypoint
        : (progress.requiredSites?.[id] ??
          flight.objects.find((object) => object.kind === "destination" && object.id === id));
    if (site) {
      places.set(id, { x: site.x, y: site.y });
    }
  }
  return places;
}

/** Pairs the rule spaces: those with at least one place that keeps no rules of its own. */
function spacedPairs(galaxy: GalaxyNumber, places: ReadonlyMap<string, Vec>) {
  const ids = [...places.keys()];
  return ids.flatMap((a, index) =>
    ids
      .slice(index + 1)
      .filter((b) => spacedStoryChapter(galaxy, a) || spacedStoryChapter(galaxy, b))
      .map((b) => [a, b] as const),
  );
}

function isLeg(galaxy: GalaxyNumber, a: string, b: string): boolean {
  return (STORY_PLACES[galaxy]?.legs ?? []).some(
    ([from, to]) => (from === a && to === b) || (from === b && to === a),
  );
}

describe("story place spacing", () => {
  it.each(GALAXIES)("keeps galaxy %i's story places spaced and its legs short", (galaxy) => {
    const seeds = new Set<number>();
    for (let seed = 1; seed <= SEEDS; seed++) {
      const model = launch(galaxy, seed);
      const flight = model.state.flight!;
      seeds.add(flight.seed);
      const world = flightWorldContext(flight);
      const places = storyPlaces(model);
      expect([...places.keys()], `seed ${flight.seed}`).toEqual(STORY_PLACES[galaxy]!.places);
      for (const [a, b] of spacedPairs(galaxy, places)) {
        const apart = worldDistance(world, places.get(a)!, places.get(b)!);
        expect(apart, `${a} ${b} seed ${flight.seed}`).toBeGreaterThanOrEqual(STORY_SPACING.least);
        if (isLeg(galaxy, a, b)) {
          expect(apart, `${a} ${b} seed ${flight.seed}`).toBeLessThanOrEqual(
            STORY_SPACING.longestLeg,
          );
        }
      }
      for (const [id, place] of places) {
        const reach = Math.hypot(place.x, place.y);
        expect(reach, id).toBeLessThanOrEqual(CHARTING_RADIUS);
        expect(reach, id).toBeGreaterThanOrEqual(FIRST_STORY_DISTANCE.least);
      }
    }
    expect(seeds.size).toBe(SEEDS);
  });

  it.each([1, 6] as const)(
    "places galaxy %i's story places the same for the same seed",
    (galaxy) => {
      expect(storyPlaces(launch(galaxy, 3))).toEqual(storyPlaces(launch(galaxy, 3)));
    },
  );

  it("varies every place with the seed", () => {
    const first = new Set<string>();
    const later = new Set<string>();
    for (let seed = 1; seed <= 4; seed++) {
      const places = storyPlaces(launch(1, seed));
      first.add(JSON.stringify(places.get("growers")));
      later.add(JSON.stringify(places.get("workshop")));
    }
    expect(first.size).toBe(4);
    expect(later.size).toBeGreaterThan(1);
  });

  it("orders seeded candidates inside the spacing range, the same each time", () => {
    const from = { x: 100, y: -200 };
    const candidates = [...storyPlaceCandidates(9, "workshop", from)];
    expect([...storyPlaceCandidates(9, "workshop", from)]).toEqual(candidates);
    expect([...storyPlaceCandidates(10, "workshop", from)]).not.toEqual(candidates);
    for (const point of candidates) {
      const apart = Math.hypot(point.x - from.x, point.y - from.y);
      expect(apart).toBeGreaterThan(STORY_SPACING.least);
      expect(apart).toBeLessThan(STORY_SPACING.longestLeg);
    }
  });

  it("keeps Phantom's flagship within a leg of every settlement and its distance from each", () => {
    const settlements = [
      { x: 0, y: -1024 },
      { x: 8000, y: -1024 },
      { x: 4000, y: 5900 },
    ];
    const { flight } = launch(6, 1).state;
    for (let seed = 0; seed < 64; seed++) {
      const flagship = phantomFlagshipPoint({ ...flight!, seed }, settlements);
      for (const settlement of settlements) {
        const apart = Math.hypot(flagship.x - settlement.x, flagship.y - settlement.y);
        expect(apart).toBeGreaterThanOrEqual(STORY_SPACING.least);
        expect(apart).toBeLessThanOrEqual(STORY_SPACING.longestLeg);
      }
    }
  });

  it("keeps Needle's courses, disk and Crossbow's site in the charting circle, clear of stations and landmarks", () => {
    for (let seed = 1; seed <= SEEDS; seed++) {
      const flight: FlightState = launch(4, seed).state.flight!;
      const world = flightWorldContext(flight);
      const { activity, bobbin, braid, eye, practice } = needleCourses(flight)!;
      for (const course of [practice, bobbin!, braid!, eye, activity]) {
        const points = [
          ...course.path,
          ...course.gates.map(({ point }) => point),
          ...(course === eye ? [eye.holodisk, eye.guardSite] : []),
        ];
        const reach = ECONOMY.station.destinationClearance + course.width / 2;
        for (const point of points) {
          expect(Math.hypot(point.x, point.y)).toBeLessThanOrEqual(CHARTING_RADIUS);
          expect(worldStationsNear(world, ECONOMY, 4, reach, point)).toEqual([]);
          for (const site of landmarkSites(world, 4)) {
            expect(worldDistance(world, site, point)).toBeGreaterThanOrEqual(
              LANDMARK_TUNING.placeClearance,
            );
          }
        }
      }
    }
  });
});
