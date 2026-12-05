import { describe, expect, it } from "vitest";

import { GALAXY_ID, GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { SCREEN } from "../../data/screen.ts";
import { CORE_MANIFEST, GALAXY_MANIFESTS, publicJson } from "../../testing/publicArt.ts";
import { evenCell, insideRings, project, type Xy } from "./backdropField.ts";
import {
  clusterReach,
  type GalaxyBackdrop,
  planetReach,
  readBackdropRules,
  readGalaxyBackdrop,
  twinkleAt,
  viewFar,
  viewPlanets,
  viewPlates,
  viewStars,
  viewStreaks,
} from "./backdropLayers.ts";

const rulesFile = publicJson(CORE_MANIFEST.backdropLayers as string) as Record<string, unknown>;
const rules = readBackdropRules(rulesFile)!;
const backdrops = new Map(
  GALAXY_NUMBERS.map((galaxy) => [
    galaxy,
    readGalaxyBackdrop(publicJson(GALAXY_MANIFESTS.get(galaxy)!.links.backdrop!))!,
  ]),
);
const backdropOf = (galaxy: (typeof GALAXY_NUMBERS)[number]): GalaxyBackdrop =>
  backdrops.get(galaxy)!;
const CAMERAS: readonly Xy[] = [
  [0, 0],
  [1234, -567],
  [-8000, 4200],
  [25000, 31000],
];
/** Whether an item at (x, y) reaching rx by ry from it meets the view and its 16 px margin. */
const meets = (x: number, y: number, rx: number, ry: number) =>
  x + rx > -16 && x - rx < SCREEN.width + 16 && y + ry > -16 && y - ry < SCREEN.height + 16;

describe("backdrop layers data", () => {
  it("names each fixed layer by a link of its backdropOf's manifest: Andromeda's haze, Needle's band", () => {
    const fixed = GALAXY_NUMBERS.map((galaxy) => [GALAXY_ID[galaxy], backdropOf(galaxy).fixed]);
    expect(Object.fromEntries(fixed)).toEqual({
      andromeda: ["backdropHaze"],
      cartwheel: [],
      needle: ["needleBand"],
      phantom: [],
      sunflower: [],
      whirlpool: [],
    });
    for (const galaxy of GALAXY_NUMBERS) {
      const links = GALAXY_MANIFESTS.get(galaxy)!.links as Record<string, unknown>;
      for (const link of backdropOf(galaxy).fixed) {
        expect(typeof links[link], link).toBe("string");
      }
    }
  });
});

describe("backdrop field generation", () => {
  it("draws Cartwheel's rim with its opening clear, by the even-odd rule", () => {
    const { rings } = backdropOf(2).plates.motif;
    expect(rings).toHaveLength(2);
    // The rim's band is filled and its centre is the opening.
    expect(insideRings(rings, 0, 0)).toBe(false);
    expect(insideRings(rings, 100, 0)).toBe(true);
    expect(insideRings(rings, 0, 50)).toBe(true);
    expect(insideRings(rings, 130, 0)).toBe(false);
  });

  it("covers the view with motif plates that never overlap, in the galaxy's two steps", () => {
    for (const galaxy of GALAXY_NUMBERS) {
      const [even, odd] = backdropOf(galaxy).plates.steps;
      // The view at (0, 0) meets only odd nodes, so both paints show across the cameras.
      const paints = new Set<number | string>();
      for (const camera of CAMERAS) {
        const view = viewPlates(rules, backdropOf(galaxy), camera);
        expect(view.length, String(galaxy)).toBeGreaterThan(0);
        for (let x = 5; x < SCREEN.width; x += 71) {
          for (let y = 5; y < SCREEN.height; y += 53) {
            const hits = view.filter((plate) => insideRings(plate.rings, x, y)).length;
            expect(hits).toBeLessThanOrEqual(1);
          }
        }
        for (const plate of view) {
          expect(plate.multiply === undefined).toBe(plate.screen !== undefined);
          expect([even, odd].some((step) => step.multiply === plate.multiply)).toBe(true);
          expect([even, odd].some((step) => step.screen === plate.screen)).toBe(true);
        }
        for (const plate of view) {
          paints.add(plate.multiply ?? plate.screen!);
        }
      }
      expect(paints.size, String(galaxy)).toBe(2);
    }
    // Andromeda's plates only shade, so the haze stays its light.
    expect(viewPlates(rules, backdropOf(5), [0, 0]).every((plate) => plate.multiply)).toBe(true);
  });
});

describe("backdrop layers in the view", () => {
  it("moves each layer by its parallax share of the camera's projected motion", () => {
    const delta: Xy = [300, -100];
    const [sx, sy] = project(delta[0], delta[1]);
    const shifted = (from: Xy, parallax: number): Xy => [
      from[0] - sx * parallax,
      from[1] - sy * parallax,
    ];
    const beforePlates = viewPlates(rules, backdropOf(2), [0, 0]);
    const afterPlates = viewPlates(rules, backdropOf(2), delta);
    let checked = 0;
    for (const before of beforePlates) {
      const edge = before.rings[0]!;
      const centre: Xy = [
        edge.reduce((sum, point) => sum + point[0], 0) / edge.length,
        edge.reduce((sum, point) => sum + point[1], 0) / edge.length,
      ];
      const movedCentre = shifted(centre, 0.15);
      const interior = ([x, y]: Xy) => x > 0 && x < 720 && y > 0 && y < 360;
      if (!interior(centre) || !interior(movedCentre)) {
        continue;
      }
      const after = afterPlates.find((plate) =>
        plate.rings[0]!.every((point, k) => {
          const [x, y] = shifted(edge[k]!, 0.15);
          return Math.abs(point[0] - x) < 1e-9 && Math.abs(point[1] - y) < 1e-9;
        }),
      );
      expect(after).toBeDefined();
      checked++;
    }
    expect(checked).toBeGreaterThan(0);
    const stars = viewStars(rules, backdropOf(2), [0, 0], 0, true);
    const moved = viewStars(rules, backdropOf(2), delta, 0, true);
    // A star of either depth, moved by 0.3 or 0.5 of the camera's projected motion.
    for (const parallax of [0.3, 0.5]) {
      const star = stars.find((each) => {
        const [x, y] = shifted([each.x, each.y], parallax);
        return moved.some((other) => Math.abs(other.x - x) < 1e-9 && Math.abs(other.y - y) < 1e-9);
      });
      expect(star, String(parallax)).toBeDefined();
    }
  });

  it("keeps at most four planets on the chunk checker and four far items, each meeting the view", () => {
    let planets = 0;
    let far = 0;
    for (const galaxy of GALAXY_NUMBERS) {
      // Cameras 165 world px apart, so the view meets each chunk on the path at many offsets.
      for (let k = 0; k < 2000; k++) {
        const camera: Xy = [k * 137.3, k * -91.7];
        const seen = viewPlanets(rules, backdropOf(galaxy), camera);
        const items = viewFar(rules, backdropOf(galaxy), camera);
        // Every item of each chunk the lookup touches is up to 9 planets and 6 far items; those
        // whose extent meets the view and its margin are 4 at most.
        expect(seen.length).toBeLessThanOrEqual(4);
        expect(items.length).toBeLessThanOrEqual(4);
        planets += seen.length;
        far += items.length;
        for (const planet of seen) {
          const [i, j] = planet.id.split(",").map(Number) as [number, number];
          expect(evenCell(i, j), planet.id).toBe(true);
          expect(backdropOf(galaxy).planets).toContain(planet.recipe);
          expect(planet.r).toBeLessThanOrEqual(98 * planet.recipe.size);
          const reach = planet.recipe.look === "ringed" ? planetReach(planet.r) : planet.r;
          expect(meets(planet.x, planet.y, reach, reach)).toBe(true);
        }
        for (const item of items) {
          const [rx, ry] =
            item.recipe.look === "nebula"
              ? [rules.nebula.display[0] / 2, rules.nebula.display[1] / 2]
              : clusterReach(rules);
          expect(meets(item.x, item.y, rx, ry)).toBe(true);
        }
      }
    }
    expect(planets).toBeGreaterThan(0);
    expect(far).toBeGreaterThan(0);
    // Sunflower and Needle have no far items.
    expect(viewFar(rules, backdropOf(1), [0, 0])).toEqual([]);
    expect(viewFar(rules, backdropOf(4), [0, 0])).toEqual([]);
  });

  it("fills a zoomed-out view about the play view's centre with the same items and more", () => {
    // The aboard field at 0.35: the play view divided by the zoom.
    const view: Xy = [SCREEN.width / 0.35, SCREEN.height / 0.35];
    const inView = (x: number, y: number, rx: number, ry: number) =>
      Math.abs(x - SCREEN.width / 2) - rx < view[0] / 2 + 16 &&
      Math.abs(y - SCREEN.height / 2) - ry < view[1] / 2 + 16;
    let beyond = 0;
    for (const galaxy of GALAXY_NUMBERS) {
      for (const camera of CAMERAS) {
        const backdrop = backdropOf(galaxy);
        const planets = viewPlanets(rules, backdrop, camera, view);
        const far = viewFar(rules, backdrop, camera, view);
        // Each item keeps its view point, so the zoom scales the field about the centre.
        for (const planet of viewPlanets(rules, backdrop, camera)) {
          expect(planets).toContainEqual(planet);
        }
        for (const item of viewFar(rules, backdrop, camera)) {
          expect(far).toContainEqual(item);
        }
        for (const planet of planets) {
          const reach = planet.recipe.look === "ringed" ? planetReach(planet.r) : planet.r;
          expect(inView(planet.x, planet.y, reach, reach)).toBe(true);
        }
        for (const item of far) {
          const [rx, ry] =
            item.recipe.look === "nebula"
              ? [rules.nebula.display[0] / 2, rules.nebula.display[1] / 2]
              : clusterReach(rules);
          expect(inView(item.x, item.y, rx, ry)).toBe(true);
        }
        beyond += [...planets, ...far].filter(({ x, y }) => !meets(x, y, 0, 0)).length;
        const streaks = viewStreaks(rules, backdrop, camera, view);
        expect(streaks.length).toBeGreaterThan(viewStreaks(rules, backdrop, camera).length);
        // Each streak's checker cell meets the view grown by half a streak: its centre lies within
        // half a cell more.
        const reach = rules.streaks.length / 2 + rules.streaks.cell / 2;
        for (const streak of streaks) {
          expect(inView(streak.x, streak.y, reach, reach)).toBe(true);
        }
        const stars = (wide?: Xy) =>
          viewStars(rules, backdrop, camera, 0, true, wide).map(({ x, y }) => `${x},${y}`);
        const wideStars = new Set(stars(view));
        expect(stars().every((star) => wideStars.has(star))).toBe(true);
        // About 7.5 times the area, view margins included.
        expect(wideStars.size).toBeGreaterThan(stars().length * 4);
        expect(viewPlates(rules, backdrop, camera, view).length).toBeGreaterThan(
          viewPlates(rules, backdrop, camera).length,
        );
      }
    }
    // Planets and far items outside the play view show on the zoomed field.
    expect(beyond).toBeGreaterThan(0);
  });

  it("twinkles each star across 0.7 to 1, held at 0.85 under reduced motion", () => {
    const { twinkle } = rules.stars;
    const values = Array.from({ length: 200 }, (_, k) =>
      twinkleAt(twinkle, 9, "1,2", "star-far-3", k * 0.07, false),
    );
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0.7);
    expect(Math.max(...values)).toBeLessThanOrEqual(1);
    expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(0.25);
    expect(twinkleAt(twinkle, 9, "1,2", "star-far-3", 3.3, true)).toBe(0.85);
    const held = viewStars(rules, backdropOf(3), [0, 0], 0, true);
    expect(viewStars(rules, backdropOf(3), [0, 0], 12.5, true)).toEqual(held);
    expect(viewStars(rules, backdropOf(3), [0, 0], 12.5, false)).not.toEqual(held);
    // About 185 stars cover the view and its margin.
    expect(held.length).toBeGreaterThan(150);
    expect(held.length).toBeLessThan(220);
    for (const star of held) {
      expect(star.alpha).toBeLessThanOrEqual(backdropOf(3).stars.alpha.near);
    }
  });
});
