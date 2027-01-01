import { describe, expect, it } from "vitest";

import file from "../../public/art/enemy-weapons.json";
import {
  beamAt,
  enemyPhaser,
  type EnemyWeaponsArt,
  lance,
  mine,
  minePulse,
  readEnemyWeaponsArt,
} from "../art/enemyWeaponsArt.ts";
import type { EffectShape, LineShape, PolygonShape } from "../art/weaponEffects.ts";

const art = readEnemyWeaponsArt(file)!;
const CORAL = 0xd68b72;
const LANCE_RED = 0xe4574e;
const LANCE_PALE = 0xf6b0a6;
const WHITE = 0xffffff;
const lines = (shapes: readonly EffectShape[]) =>
  shapes.filter((shape): shape is LineShape => shape.kind === "line");
const length = ({ from, to }: LineShape) => Math.hypot(to.x - from.x, to.y - from.y);
const polygons = (shapes: readonly EffectShape[]) =>
  shapes.filter((shape): shape is PolygonShape => shape.kind === "polygon");
// A beam band tapering to a point over a miss's end has five corners; a butt end, four.
const tapered = (shapes: readonly EffectShape[]) =>
  polygons(shapes).filter(({ points }) => points.length === 5);

describe("enemy weapons art", () => {
  it("rejects another version, a bad colour or a missing timing", () => {
    const copy = () => JSON.parse(JSON.stringify(file)) as typeof file;
    expect(readEnemyWeaponsArt({ ...copy(), version: 2 })).toBeUndefined();
    const colour = copy();
    colour.colours.plate = "pale";
    expect(readEnemyWeaponsArt(colour)).toBeUndefined();
    const timing = copy();
    delete (timing.lance as { trackMs?: number }).trackMs;
    expect(readEnemyWeaponsArt(timing)).toBeUndefined();
    const reference = copy();
    reference.phaser.layers[1]!.colour = "teal";
    expect(readEnemyWeaponsArt(reference)).toBeUndefined();
    // Each flat-look value is required: the chevron, the dart tail and the mine's spin step.
    const chevron = copy() as { phaser: { chevron?: unknown } };
    delete chevron.phaser.chevron;
    expect(readEnemyWeaponsArt(chevron)).toBeUndefined();
    const tail = copy();
    tail.ringBurst.dart.tail.colour = "teal";
    expect(readEnemyWeaponsArt(tail)).toBeUndefined();
    const step = copy() as { mine: { spin: { stepDeg?: number } } };
    delete step.mine.spin.stepDeg;
    expect(readEnemyWeaponsArt(step)).toBeUndefined();
    expect(readEnemyWeaponsArt(undefined)).toBeUndefined();
  });
});

describe("mine", () => {
  it("pulses faster as its life runs out, dark at the drop and without a jump between bands", () => {
    expect(minePulse(art, 0, 20_000)).toBe(0);
    expect(minePulse(art, 500, 19_500)).toBeCloseTo(1, 9);
    expect(minePulse(art, 1000, 19_000)).toBeCloseTo(0, 9);
    expect(minePulse(art, 16_250, 3750)).toBeCloseTo(1, 9);
    expect(minePulse(art, 18_685, 1315)).toBeCloseTo(1, 9);
    // Each band starts dark, where the one before it ends.
    for (const age of [16_000, 18_500]) {
      expect(minePulse(art, age - 1, 20_001 - age)).toBeCloseTo(0, 3);
      expect(minePulse(art, age, 20_000 - age)).toBeCloseTo(0, 9);
    }
    // At most three flashes a second.
    expect(Math.min(...art.mine.pulse.bands.map(({ periodMs }) => periodMs))).toBeGreaterThan(333);
  });

  it("shows the frame for its spin step, held at 0 under reduced motion, and its hint late", () => {
    const at = { x: 0, y: 0 };
    const live = (ageMs: number, reduced = false) =>
      mine(art, at, { ageMs, lifeMs: 20_000 }, reduced);
    // 60 degrees a second in 11.25 degree steps: 500 ms is 30 degrees, step 2; 1500 ms, step 8.
    expect(live(500).solid).toEqual({ alpha: 1, pulse: 1, scale: 1, step: 2 });
    expect(live(1500).solid?.step).toBe(8);
    expect(live(1700).solid?.step).toBe(9);
    // Reduced motion holds one brightness.
    for (const age of [500, 1000]) {
      expect(live(age, true).solid).toEqual({ alpha: 1, pulse: 0.6, scale: 1, step: 0 });
      expect(live(age, true).glow).toEqual(live(0, true).glow);
    }
    expect(live(500).shapes).toEqual([]);
    // With 2 s left the hint arc spans half a turn from 12 o'clock.
    const late = lines(live(18_000).shapes);
    expect(late.length).toBeGreaterThan(0);
    expect(late[0]!.from.x).toBeCloseTo(0, 9);
    expect(late[0]!.from.y).toBeCloseTo(-11, 9);
    expect(late.at(-1)!.to.x).toBeCloseTo(0, 9);
    expect(late.at(-1)!.to.y).toBeCloseTo(11, 9);
    expect(live(18_000).edged).toEqual(late);
  });

  it("edges the pop parts and times the reduced fizzle as Art's data says", () => {
    const at = { x: 0, y: 0 };
    const changed = JSON.parse(JSON.stringify(file)) as typeof file;
    changed.mine.pop.edged = ["flash"];
    changed.mine.reducedMotion.fizzleMs = 100;
    const other = readEnemyWeaponsArt(changed)!;
    const popped = { ageMs: 3000, end: { ageMs: 50, kind: "pop" as const }, lifeMs: 20_000 };
    expect(mine(art, at, popped, false).edged).toHaveLength(1);
    expect(mine(other, at, popped, false).edged).toEqual([]);
    const fizzling = {
      ageMs: 20_000,
      end: { ageMs: 150, kind: "fizzle" as const },
      lifeMs: 20_000,
    };
    expect(mine(art, at, fizzling, true).solid).toMatchObject({ alpha: 0.3 });
    expect(mine(other, at, fizzling, true).solid).toBeUndefined();
    expect(mine(other, at, fizzling, false).solid).toMatchObject({ pulse: 1 });
  });
});

describe("charged lance", () => {
  const view = (ageMs: number, stopped = false) => ({
    ageMs,
    end: { x: 200, y: 0 },
    muzzle: { x: 0, y: 0 },
    stopped,
  });

  it("draws one solid red line, white only in the lock's two pulses", () => {
    const line = (ms: number) => lines(lance(art, view(ms), false).shapes);
    for (const ms of [0, 400, 800]) {
      expect(line(ms)).toHaveLength(1);
      expect(line(ms)[0]).toMatchObject({ colour: LANCE_RED, width: 3 });
      expect(length(line(ms)[0]!)).toBeCloseTo(200, 9);
    }
    expect([699, 700, 759, 760, 899, 900, 959, 960].map((ms) => line(ms)[0]!.colour)).toEqual([
      LANCE_RED,
      WHITE,
      WHITE,
      LANCE_RED,
      LANCE_RED,
      WHITE,
      WHITE,
      LANCE_RED,
    ]);
  });

  it("marks the lock by a wider red line under reduced motion, with no pulses", () => {
    const line = (ms: number) => lines(lance(art, view(ms), true).shapes)[0]!;
    expect(line(699)).toMatchObject({ colour: LANCE_RED, width: 3 });
    expect(line(730)).toMatchObject({ colour: LANCE_RED, width: 5 });
    expect(line(930)).toMatchObject({ colour: LANCE_RED, width: 5 });
  });

  it("fires opaque red, pale red and white bands for 150 ms, tapering at full length", () => {
    expect(beamAt(art.lance, 30)).toEqual({ a: 1, w: 1 });
    const beam = lance(art, view(1030), false).shapes;
    const bands = polygons(beam);
    expect(bands.map(({ colour }) => colour)).toEqual([LANCE_RED, LANCE_PALE, WHITE]);
    expect(bands.every(({ alpha }) => alpha === 1)).toBe(true);
    // A band 20 world units wide, 14.1 px across the screen, and its opaque bloom discs.
    expect(bands[0]!.points[0]!.y).toBeCloseTo(-10 / Math.SQRT2, 9);
    const bloom = beam.flatMap((shape) => (shape.kind === "disc" ? [shape.radius] : []));
    [12.4, 7.8, 4].forEach((radius, index) => {
      expect(bloom[index]).toBeCloseTo(radius / Math.SQRT2, 9);
    });
    // At full length every band tapers to a point over the last 28 px.
    expect(tapered(beam)).toHaveLength(3);
    for (const band of tapered(beam)) {
      expect(band.points[1]!.x).toBeCloseTo(200 - 28, 9);
      expect(band.points[2]!.x).toBeCloseTo(200, 9);
    }
    const stopped = lance(art, view(1030, true), false);
    expect(tapered(stopped.shapes)).toEqual([]);
    expect(stopped.shapes.length).toBeGreaterThan(beam.length);
    expect(polygons(lance(art, view(1149), false).shapes)).toHaveLength(3);
    expect(lance(art, view(1150), false).shapes).toEqual([]);
  });
});

describe("enemy Phaser", () => {
  const view = (ageMs: number, hit = false) => ({
    ageMs,
    end: { x: 100, y: 0 },
    muzzle: { x: 0, y: 0 },
    ...(hit ? { impact: { x: 80, y: 0 } } : {}),
    stopped: false,
  });

  it("shows a still 1.5 px dashed aim line and a chevron until it fires", () => {
    const aiming = enemyPhaser(art, view(100), false);
    const dashed = lines(aiming.shapes);
    expect(dashed.length).toBeGreaterThan(2);
    expect(dashed.every(({ colour, width }) => colour === CORAL && width === 1.5)).toBe(true);
    const [chevron] = polygons(aiming.shapes);
    expect(chevron).toMatchObject({ colour: CORAL });
    expect(chevron!.points.map(({ x, y }) => [x, y])).toEqual([
      [103, 0],
      [99, -3],
      [99, 3],
    ]);
    expect(aiming.edged).toContain(chevron);
    expect(enemyPhaser(art, view(699), false).shapes.slice(0, dashed.length)).toEqual(dashed);
  });
});

/** The art type stays exported for the scene. */
export type { EnemyWeaponsArt };
