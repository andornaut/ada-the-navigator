import { describe, expect, it } from "vitest";

import file from "../../public/art/enemy-weapons.json";
import manifest from "../../public/art/manifest.json";
import {
  beamAt,
  dashes,
  enemyBolt,
  enemyFan,
  enemyInkEdges,
  enemyMissileFlame,
  enemyPellet,
  enemyPhaser,
  type EnemyWeaponsArt,
  lance,
  mine,
  minePulse,
  readEnemyWeaponsArt,
  ringDart,
  ringEmission,
} from "../art/enemyWeaponsArt.ts";
import {
  type EffectShape,
  IMPACT_STYLE,
  type LineShape,
  type PolygonShape,
} from "../art/weaponEffects.ts";

const art = readEnemyWeaponsArt(file)!;
const CORAL = 0xd68b72;
const PLATE = 0xe6a890;
const LANCE_RED = 0xe4574e;
const LANCE_PALE = 0xf6b0a6;
const WHITE = 0xffffff;
const INK = 0x181425;
const lines = (shapes: readonly EffectShape[]) =>
  shapes.filter((shape): shape is LineShape => shape.kind === "line");
const length = ({ from, to }: LineShape) => Math.hypot(to.x - from.x, to.y - from.y);
const polygons = (shapes: readonly EffectShape[]) =>
  shapes.filter((shape): shape is PolygonShape => shape.kind === "polygon");
// A beam band tapering to a point over a miss's end has five corners; a butt end, four.
const tapered = (shapes: readonly EffectShape[]) =>
  polygons(shapes).filter(({ points }) => points.length === 5);

describe("enemy weapons art", () => {
  it("is linked from the core manifest and reads Art's colours", () => {
    expect((manifest as { enemyWeapons?: string }).enemyWeapons).toBe("/art/enemy-weapons.json");
    expect(art.colours).toEqual({
      coralSide: 0xa8654f,
      ink: INK,
      lance: LANCE_RED,
      lancePale: LANCE_PALE,
      obstacle: CORAL,
      plate: PLATE,
      stone: 0x5e2a38,
      stoneFace: 0xa35a58,
      stoneGlow: 0xbc6e5c,
      weapon: 0xf0bd68,
      white: WHITE,
    });
  });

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

describe("ring burst", () => {
  it("draws the spawn circle as a 2 px ground ellipse, alpha 1 to 90 ms then 0.5 to 180", () => {
    const at = { x: 10, y: 20 };
    const [ring] = ringEmission(art, at, 30, [], false, 89).shapes;
    expect(ring).toMatchObject({ alpha: 1, at, colour: CORAL, kind: "ellipse", stroke: 2 });
    expect((ring as { halfWidth: number }).halfWidth).toBeCloseTo(30 * Math.SQRT2, 9);
    expect((ring as { halfHeight: number }).halfHeight).toBeCloseTo(30 / Math.SQRT2, 9);
    expect(ringEmission(art, at, 30, [], false, 90).shapes[0]).toMatchObject({ alpha: 0.5 });
    expect(ringEmission(art, at, 30, [], false, 179).shapes[0]).toMatchObject({ alpha: 0.5 });
    expect(ringEmission(art, at, 30, [], false, 180).shapes).toEqual([]);
  });

  it("shrinks a muzzle disc at each bolt's origin, with no discs under reduced motion", () => {
    const origins = [
      { x: 0, y: 0 },
      { x: 5, y: 5 },
    ];
    const discs = ringEmission(art, { x: 0, y: 0 }, 30, origins, false, 30).shapes.filter(
      (shape) => shape.kind === "disc",
    );
    // A coral disc and its white core at each origin until 60 ms.
    expect(discs).toHaveLength(4);
    expect(discs[0]).toMatchObject({ colour: CORAL, radius: 3.6 + (0.6 - 3.6) * 0.25 });
    expect(ringEmission(art, { x: 0, y: 0 }, 30, origins, false, 90).shapes).toHaveLength(3);
    expect(ringEmission(art, { x: 0, y: 0 }, 30, origins, true, 30).shapes).toHaveLength(1);
  });

  it("draws a coralSide tail wedge, a coral dart and its white core along the heading", () => {
    const right = ringDart(art, { x: 0, y: 0 }, { x: 1, y: -1 });
    const [tail, body, core] = right.shapes as [PolygonShape, PolygonShape, PolygonShape];
    expect(tail).toMatchObject({ colour: 0xa8654f, kind: "polygon" });
    expect(body).toMatchObject({ colour: CORAL, kind: "polygon" });
    expect(core).toMatchObject({ colour: WHITE, kind: "polygon" });
    // Heading 14 projects to screen right: the nose points along +x and the tail ends at -10,
    // whatever the heading factor.
    expect(body.points[0]!.x).toBeCloseTo(2.6, 9);
    expect(body.points[1]!.y).toBeCloseTo(-2.3, 9);
    expect(core.points[0]!.x).toBeCloseTo(1, 9);
    expect(tail.points[1]!.x).toBeCloseTo(-10, 9);
    const down = ringDart(art, { x: 0, y: 0 }, { x: 1, y: 1 }).shapes[0] as PolygonShape;
    expect(down.points[1]!.y).toBeCloseTo(-10, 9);
    expect(right.edged).toEqual([body]);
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

  it("glows red under its frame, wider and stronger as it brightens, without an ink edge", () => {
    const at = { x: 0, y: 0 };
    const glow = (ageMs: number) => {
      const effect = mine(art, at, { ageMs, lifeMs: 20_000 }, false);
      expect(effect.edged).toEqual([]);
      return effect.glow!.map(
        (shape) => shape as { alpha: number; colour: number; radius: number },
      );
    };
    expect(glow(0).map(({ radius }) => radius)[0]).toBe(9);
    expect(glow(500).map(({ radius }) => radius)[0]).toBeCloseTo(16, 9);
    expect(glow(0)[0]!.alpha).toBeCloseTo(0.1, 9);
    expect(glow(500)[0]!.alpha).toBeCloseTo(0.22, 9);
    expect(glow(500).every(({ colour }) => colour === art.colours.lance)).toBe(true);
  });

  it("fizzles over 200 ms and pops over 220 ms, then draws nothing", () => {
    const at = { x: 0, y: 0 };
    const fizzle = (ageMs: number, reduced = false) =>
      mine(art, at, { ageMs: 20_000, end: { ageMs, kind: "fizzle" }, lifeMs: 20_000 }, reduced);
    // The frame shrinks by 1 - p^2 at full brightness among four red flecks.
    expect(fizzle(100).solid).toMatchObject({ alpha: 1, pulse: 1, scale: 0.75 });
    expect(fizzle(100).shapes).toHaveLength(4);
    expect(fizzle(100).shapes.every((shape) => shape.colour === art.colours.lance)).toBe(true);
    expect((fizzle(100).glow![0] as { alpha: number }).alpha).toBeCloseTo(0.11, 9);
    expect(fizzle(200)).toEqual({ edged: [], shapes: [] });
    expect(fizzle(100, true)).toMatchObject({
      edged: [],
      shapes: [],
      solid: { alpha: 0.6, pulse: 0.6, scale: 1, step: 0 },
    });
    const pop = (ageMs: number, reduced = false) =>
      mine(art, at, { ageMs: 3000, end: { ageMs, kind: "pop" }, lifeMs: 20_000 }, reduced);
    const ring = pop(110).shapes.find(
      (shape) => shape.kind === "ellipse" && shape.stroke !== undefined,
    ) as { halfWidth: number };
    expect(ring.halfWidth).toBeCloseTo(IMPACT_STYLE.shockwave.radius * 0.6 * Math.SQRT2, 9);
    expect(pop(110).solid).toBeUndefined();
    expect(pop(110).glow).toBeUndefined();
    expect(pop(20).shapes.filter((shape) => shape.kind === "disc")).toHaveLength(0);
    expect(pop(220).shapes).toEqual([]);
    // The ring and the cream ellipse; only the ring takes an ink edge.
    expect(pop(100, true).shapes).toHaveLength(2);
    expect(pop(100, true).edged).toHaveLength(1);
    expect(pop(200, true).shapes).toEqual([]);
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

  it("edges its red band and red bloom disc, never ink in its own colours", () => {
    const beam = lance(art, view(1030), false);
    const [band] = polygons(beam.shapes);
    const [disc] = beam.shapes.filter((shape) => shape.kind === "disc");
    expect(beam.edged).toEqual([band, disc]);
    expect(beam.edged.every((shape) => shape.colour === LANCE_RED)).toBe(true);
    expect(beam.shapes.filter((shape) => shape.colour === INK)).toEqual([]);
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

  it("tapers the full beam over its last 28 px and sparks a separate hit", () => {
    const miss = enemyPhaser(art, view(720), false).shapes;
    expect(tapered(miss)).toHaveLength(3);
    expect(polygons(miss).map(({ colour }) => colour)).toEqual([CORAL, PLATE, WHITE]);
    // A plate band 5.8 world units wide, 4.1 px across the screen.
    expect(polygons(miss)[1]!.points[0]!.y).toBeCloseTo(-2.9 / Math.SQRT2, 9);
    const hit = enemyPhaser(art, view(720, true), false).shapes;
    expect(tapered(hit)).toEqual(tapered(miss));
    expect(hit.length).toBeGreaterThan(miss.length);
    expect(enemyPhaser(art, view(700 + 300), false).shapes).toEqual([]);
  });

  it("draws its own bands at w 1 without bloom under reduced motion, held, then stepping", () => {
    const beam = (ms: number) => enemyPhaser(art, view(700 + ms), true);
    const bands = polygons(beam(50).shapes);
    expect(bands.map(({ colour }) => colour)).toEqual([CORAL, PLATE, WHITE]);
    expect(bands[0]!.points[0]!.y).toBeCloseTo(-5 / Math.SQRT2, 9);
    expect(beam(50).shapes.some((shape) => shape.kind === "disc")).toBe(false);
    expect(beam(50).edged).toEqual([bands[0]]);
    expect(bands.every(({ alpha }) => alpha === 1)).toBe(true);
    // From 240 ms the held fade of 1 - (t - 240) / 60.
    expect(polygons(beam(270).shapes).map(({ alpha }) => alpha)).toEqual([0.6, 0.6, 0.6]);
    expect(polygons(beam(295).shapes)[0]!.alpha).toBe(0.3);
  });
});

describe("enemy shots", () => {
  const right = { x: 1, y: -1 };
  const xs = (shape: PolygonShape) => shape.points.map(({ x }) => x);

  it("reads the held fade and the enemy missiles' models and flame colours", () => {
    expect(art.fade).toEqual({
      last: 0.3,
      steps: [
        [0.6, 1],
        [0.3, 0.6],
      ],
    });
    expect(art.missiles).toEqual({
      flame: { colour: CORAL, innerColour: PLATE },
      heavy: "enemyHeavyMissile",
      rapid: "enemyRapidMissile",
    });
  });

  it("draws the bolt as a coral body and white core over a coralSide tail, the tail unedged", () => {
    const bolt = enemyBolt(art, { x: 0, y: 0 }, right, 0.6);
    const [tail, body, core] = bolt.shapes as [PolygonShape, PolygonShape, PolygonShape];
    expect([tail, body, core].map(({ colour }) => colour)).toEqual([0xa8654f, CORAL, WHITE]);
    expect(bolt.edged).toEqual([body, core]);
    expect(bolt.shapes.every((shape) => (shape as PolygonShape).alpha === 0.6)).toBe(true);
    // Its head at the shot's point, the tail wedge ending 12 px behind it.
    expect(body.points[0]!.x).toBeCloseTo(0, 9);
    expect(Math.min(...xs(body))).toBeCloseTo(-7.2, 9);
    expect(Math.min(...xs(tail))).toBeCloseTo(-12, 9);
    expect(Math.max(...body.points.map(({ y }) => y))).toBeCloseTo(1.785, 9);
  });

  it("draws the pellet as a dark red stone over a dull coral glow, with no field edge", () => {
    const pellet = enemyPellet(art, { x: 0, y: 0 }, "shot:1", 0.6);
    expect(art.pellet.stones).toHaveLength(8);
    expect(pellet.edged).toEqual([]);
    const shapes = pellet.shapes as PolygonShape[];
    expect(shapes.map(({ colour }) => colour)).toEqual([0xbc6e5c, 0x5e2a38, 0xa35a58]);
    expect(shapes.every(({ alpha }) => alpha === 1)).toBe(true);
  });

  it("draws a close fan as a coral band notched 1.8 px at its middle head over a white band", () => {
    const polar = (degrees: number) => ({
      x: 30 * Math.cos((degrees * Math.PI) / 180),
      y: 30 * Math.sin((degrees * Math.PI) / 180),
    });
    const heads = [-4, 0, 4].map((degrees) => ({ at: polar(degrees), velocity: right }));
    const fan = enemyFan(art, { x: 0, y: 0 }, heads);
    const [band, inner] = fan.shapes as [PolygonShape, PolygonShape];
    expect([band, inner].map(({ colour }) => colour)).toEqual([CORAL, WHITE]);
    expect(fan.edged).toEqual(fan.shapes);
    const radius = ({ x, y }: { x: number; y: number }) => Math.hypot(x, y);
    // The leading edge stays on the heads; the trailing edge is h - 6.6, 1.8 px forward at
    // the middle head and unmoved at the end heads.
    expect(radius(band.points[1]!)).toBeCloseTo(30, 9);
    expect(radius(band.points[4]!)).toBeCloseTo(30 - 6.6 + 1.8, 9);
    const end = band.points[5]!;
    const first = polar(-4);
    expect(end.x * first.x + end.y * first.y).toBeCloseTo((30 - 6.6) * 30, 9);
    // The white band from h - 1.5 back to the trailing edge plus 2.4, notched alike.
    expect(radius(inner.points[1]!)).toBeCloseTo(28.5, 9);
    expect(radius(inner.points[4]!)).toBeCloseTo(30 - 6.6 + 2.4 + 1.8, 9);
    expect(radius(inner.points[3]!)).toBeCloseTo(30 - 6.6 + 2.4, 9);
  });

  it("splits a far fan into coral darts, every one edged", () => {
    const heads = [-1, 0, 1].map((index) => ({ at: { x: 100, y: index * 12 }, velocity: right }));
    const fan = enemyFan(art, { x: 0, y: 0 }, heads);
    expect(fan.shapes).toHaveLength(3);
    expect(fan.edged).toEqual(fan.shapes);
    const dart = fan.shapes[1] as PolygonShape;
    expect(dart.colour).toBe(CORAL);
    expect(Math.min(...xs(dart))).toBeCloseTo(100 - 6, 9);
  });

  it("draws the enemy missile flame coral over plate in Ada's geometry", () => {
    const [outer, inner] = enemyMissileFlame(art, "rapid", { x: 0, y: 0 }, right, 0);
    expect([outer!.colour, inner!.colour]).toEqual([CORAL, PLATE]);
    expect(Math.min(...xs(outer!))).toBeCloseTo(-19, 9);
    expect(Math.min(...xs(inner!))).toBeCloseTo(-13, 9);
  });
});

describe("light-field edges and dashes", () => {
  it("dashes a line 6 on 4 off, the last dash cut at its end", () => {
    const stroke = { alpha: 1, colour: CORAL, width: 1 };
    const plain = dashes({ x: 0, y: 0 }, { x: 25, y: 0 }, 6, 4, stroke);
    expect(plain.map(({ from, to }) => [from.x, to.x])).toEqual([
      [0, 6],
      [10, 16],
      [20, 25],
    ]);
  });

  it("runs ink 1 px past each end of a stroke, 2 px wider, so a 6 px dash has an 8 px edge", () => {
    const [edge] = enemyInkEdges(art.colours.ink, art.lightField.edge, [
      {
        alpha: 0.5,
        colour: CORAL,
        from: { x: 0, y: 0 },
        kind: "line",
        round: false,
        to: { x: 6, y: 0 },
        width: 1,
      },
    ]) as [LineShape];
    expect(edge).toMatchObject({ alpha: 0.5, colour: INK, width: 3 });
    expect(edge.from.x).toBeCloseTo(-1, 9);
    expect(edge.to.x).toBeCloseTo(7, 9);
    expect(art.lightField.dash).toEqual([8, 2]);
  });

  it("grows a filled shape's silhouette by the edge: the shape under its sides stroked 2 px", () => {
    const triangle = [
      { x: 0, y: 0 },
      { x: 30, y: 0 },
      { x: 0, y: 2 },
    ];
    const edges = enemyInkEdges(INK, 1, [
      { alpha: 0.6, colour: CORAL, kind: "polygon", points: triangle },
    ]);
    expect(edges[0]).toEqual({ alpha: 0.6, colour: INK, kind: "polygon", points: triangle });
    expect(edges.slice(1)).toEqual(
      triangle.map((from, index) => ({
        alpha: 0.6,
        colour: INK,
        from,
        kind: "line",
        round: true,
        to: triangle[(index + 1) % 3],
        width: 2,
      })),
    );
  });
});

/** The art type stays exported for the scene. */
export type { EnemyWeaponsArt };
