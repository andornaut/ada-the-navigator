import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import { hexColour } from "@andornaut/game-kit/runtime/colour";
import ts from "typescript";
import { describe, expect, it, vi } from "vitest";

import { drawnRockId, footprintOutline, playDepth, rockArt } from "../art/asteroidArt.ts";
import { debrisFrame, debrisMarks, debrisPiece, readDebrisArt } from "../art/debrisArt.ts";
import { ASTEROID_ART, type AsteroidArt } from "../data/asteroidCatalog.ts";
import { CONTENT } from "../data/content.ts";
import { enemyActorDefinition } from "../data/enemyActorDefinition.ts";
import { wreckEnemyId } from "../data/enemyIdentity.ts";
import type { Vec } from "../data/types.ts";
import { createEnemy } from "../model/ai/index.ts";
import { rockFrame } from "../model/asteroids.ts";
import { debrisPieceIndex, wearsWheelRim } from "../model/debrisBody.ts";
import { carriesStardust } from "../model/drops.ts";
import { explorationWreckSite } from "../model/explorationWrecks.ts";
import { frameOf, reducedMotions, shotScenery } from "../model/flight/flightShared.ts";
import { createFlight } from "../model/flight/index.ts";
import { ORE_FIELD_ROLE, oreFieldOfRock } from "../model/oreFields.ts";
import { orePickupFrameSize } from "../model/pickupBody.ts";
import { seededRockOre } from "../model/rockLoot.ts";
import { rockPassing, updateRockPassage } from "../model/rockPassage.ts";
import { MOVING_ROCK_PREFIX } from "../model/rockRicochet.ts";
import type { FlightEvent, FlightState, SpaceObject } from "../model/types.ts";
import type { RockBreak } from "./sceneEffects.ts";
import { passingRockDepth } from "./sceneShared.ts";

// Execute the production render boundary without starting Phaser's DOM renderer.
const source = ts.createSourceFile(
  "sceneObjects.ts",
  readFileSync(new URL("./sceneObjects.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const names = ["drawObject", "drawTravelingDebris", "drawAsteroidSprite", "drawAsteroid"];
const renderCode = source.statements
  .filter((node) => ts.isFunctionDeclaration(node) && names.includes(node.name?.text ?? ""))
  .map((node) => node.getText(source).replace(/^export /u, ""))
  .join("\n");
const effects = ts.createSourceFile(
  "sceneEffects.ts",
  readFileSync(new URL("./sceneEffects.ts", import.meta.url), "utf8"),
  ts.ScriptTarget.Latest,
  true,
);
const startBreak = effects.statements
  .find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "startRockBreaks")!
  .getText(effects)
  .replace(/^export /u, "");

function fixture(galaxy = 1, loading = false, reducedMotion = false) {
  const ink = {
    fillEllipse: vi.fn(),
    fillPoints: vi.fn(),
    fillStyle: vi.fn(),
    lineBetween: vi.fn(),
    lineStyle: vi.fn(),
    strokeEllipse: vi.fn(),
    strokeRect: vi.fn(),
  };
  const sprite = {
    displayHeight: 0,
    displayWidth: 0,
    frame: { name: "__BASE" },
    originX: 0,
    originY: 0,
    setDepth: vi.fn().mockReturnThis(),
    setDisplaySize: vi.fn((width: number, height: number) => {
      sprite.displayWidth = width;
      sprite.displayHeight = height;
      return sprite;
    }),
    setOrigin: vi.fn((x: number, y = x) => {
      sprite.originX = x;
      sprite.originY = y;
      return sprite;
    }),
    setPosition: vi.fn().mockReturnThis(),
    texture: { key: "" },
  };
  const sprites = new Map<string, typeof sprite>();
  const objectSprite = vi.fn((_, id: string, texture: string) => {
    sprite.texture.key = texture;
    sprites.set(id, sprite);
    return sprite;
  });
  const rockFrameTexture = vi.fn((_scene: unknown, art: AsteroidArt, frame: number) =>
    loading ? undefined : `${art.id}-${frame}`,
  );
  const art = new Map(
    ([2, 3] as const).map((id) => [
      id,
      readDebrisArt(
        JSON.parse(
          readFileSync(
            new URL(
              `../../public/art/${id === 2 ? "cartwheel" : "whirlpool"}/debris.json`,
              import.meta.url,
            ),
            "utf8",
          ),
        ),
      )!,
    ]),
  );
  const scene = {
    asteroidArt: ASTEROID_ART,
    debrisArt: art,
    enemySprites: sprites,
    ink,
    model: {
      flightEvents: [] as FlightEvent[],
      state: { flight: { galaxy, seed: 314, time: 12.5 } },
    },
    palette: { environment: 0x645c54 },
    project: () => ({ x: 120, y: 140 }),
    reducedMotion,
    rockBreaks: [] as RockBreak[],
    textures: { exists: vi.fn(() => true) },
  };
  const drawStardust = vi.fn();
  const context = createContext({
    DEBRIS_STONES: ASTEROID_ART.asteroids.filter(({ size }) => size === "small"),
    PhaserMath: {
      Vector2: class {
        x: number;
        y: number;
        constructor(x: number, y: number) {
          this.x = x;
          this.y = y;
        }
      },
    },
    SCREEN: { height: 360, width: 720 },
    acknowledgePointTarget: vi.fn(),
    carriesStardust,
    debrisFrame,
    debrisMarks,
    debrisPiece,
    debrisPieceIndex,
    drawStardust,
    drawnRockId,
    drawnSilhouette: () => undefined,
    explorationWreckSite,
    footprintOutline,
    hexColour,
    keylineSprite: vi.fn(),
    objectSprite,
    oreFieldOfRock,
    orePickupFrameSize,
    passingRockDepth,
    playDepth,
    rockArt,
    rockFrame,
    rockFrameTexture,
    rockPassing,
    spaceObjectColor: () => 0xe4574e,
    wearsWheelRim,
    wreckEnemyId,
  });
  runInContext(
    ts.transpileModule(`${renderCode}\n${startBreak}`, {
      compilerOptions: { target: ts.ScriptTarget.ES2023 },
    }).outputText,
    context,
  );
  return { context, drawStardust, ink, objectSprite, rockFrameTexture, scene, sprite };
}

const debris = (id = "ballistic:0,0:1"): SpaceObject => ({
  hp: 3,
  id,
  kind: "debris",
  radius: 18,
  velocity: { x: 40, y: -12 },
  x: 40,
  y: 80,
});

it("leaves live and legacy destroyed exploration hulls to the ground renderer", () => {
  const f = fixture();
  const id = "poi:1:0,0:0:salvage";
  const base = { hp: 1, radius: 50, x: 40, y: 80 };
  f.context.drawObject(f.scene, { ...base, enemy: { disabled: true }, id, kind: "enemy" });
  f.context.drawObject(f.scene, { ...base, id: `wreck:${id}`, kind: "wreck" });
  expect(f.objectSprite).not.toHaveBeenCalled();
  expect(f.ink.lineStyle).not.toHaveBeenCalled();
});

function plannedMover(ore: boolean): SpaceObject {
  return Array.from({ length: 32 }, (_, index) => ({
    ...debris(`${MOVING_ROCK_PREFIX}rock:0,0:${index}`),
    asteroid: "asteroid-s1",
  })).find((object) => seededRockOre(314, object) > 0 === ore)!;
}

describe("traveling debris rendering", () => {
  it("draws Sunflower ballistic debris with neutral stone at its existing footprint radius", () => {
    const f = fixture();
    const object = debris();
    const before = structuredClone(object);
    f.context.drawObject(f.scene, object);
    expect(f.objectSprite).toHaveBeenCalledOnce();
    const stone = f.rockFrameTexture.mock.calls[0]![1];
    expect(stone.size).toBe("small");
    expect(stone.id).toMatch(/^asteroid-s[1-4]$/u);
    const scale = object.radius / stone.footprintRadius;
    expect(f.sprite.setDisplaySize).toHaveBeenCalledWith(
      stone.display.width * scale,
      stone.display.height * scale,
    );
    expect(f.sprite.setOrigin).toHaveBeenCalledWith(stone.pivot.x, stone.pivot.y);
    expect(f.ink.fillEllipse).not.toHaveBeenCalled();
    expect(f.ink.strokeEllipse).not.toHaveBeenCalled();
    expect(object).toEqual(before);
  });

  it("keeps neutral stone variants and animation stable through reordering and holds reduced motion", () => {
    const f = fixture(1, false, true);
    const ids = Array.from({ length: 32 }, (_, index) => `ballistic:${index}`);
    const draw = (id: string) => {
      f.context.drawObject(f.scene, debris(id));
      expect(f.objectSprite).toHaveBeenCalled();
      return f.objectSprite.mock.calls.at(-1)![2];
    };
    const first = new Map(ids.map((id) => [id, draw(id)]));
    expect(new Set(first.values()).size).toBe(4);
    for (const id of [...ids].reverse()) {
      expect(draw(id)).toBe(first.get(id));
      expect(draw(id)).toMatch(/-0$/u);
    }
  });

  it("draws the same scaled stone footprint while its texture loads, without a red oval", () => {
    const f = fixture(1, true);
    const object = debris();
    f.context.drawObject(f.scene, object);
    expect(f.objectSprite).not.toHaveBeenCalled();
    expect(f.rockFrameTexture).toHaveBeenCalledOnce();
    const [, stone, frame] = f.rockFrameTexture.mock.calls[0]!;
    const scale = object.radius / stone.footprintRadius;
    const expected = footprintOutline(stone, frame).parts[0]!.map((at) => ({
      x: 120 + at.x * scale,
      y: 140 + at.y * scale,
    }));
    expect(f.ink.fillPoints.mock.calls[0]![0]).toEqual(expected);
    expect(f.ink.lineStyle).toHaveBeenLastCalledWith(1.5, hexColour(ASTEROID_ART.stone[1]!));
    expect(f.ink.strokeEllipse).not.toHaveBeenCalled();
  });

  it.each([2, 3])(
    "preserves galaxy %s authored debris pieces and their trailing marks",
    (galaxy) => {
      const f = fixture(galaxy);
      const object = debris();
      f.context.drawObject(f.scene, object);
      const art = f.scene.debrisArt.get(galaxy as 2 | 3)!;
      const piece = debrisPiece(art, object.id);
      const frame = debrisFrame(art, piece, object.id, false, 12.5);
      expect(f.objectSprite).toHaveBeenCalledWith(f.scene, object.id, `${piece.id}-${frame}`);
      expect(f.sprite.setDisplaySize).toHaveBeenCalledWith(
        piece.display.width,
        piece.display.height,
      );
      expect(f.ink.lineBetween).toHaveBeenCalledTimes(art.marks.dashes.length);
      expect(f.rockFrameTexture).not.toHaveBeenCalled();
      expect(f.ink.strokeEllipse).not.toHaveBeenCalled();
    },
  );

  it("binds Cartwheel rim art at a non-ore mover's existing radius", () => {
    const f = fixture(2, false, true);
    const object = plannedMover(false);
    const before = structuredClone(object);
    const art = f.scene.debrisArt.get(2)!;
    const piece = art.pieces[0]!;
    const scale = object.radius / (piece.radius! * art.displayScale);
    f.context.drawObject(f.scene, object);
    expect(f.objectSprite).toHaveBeenCalledExactlyOnceWith(
      f.scene,
      object.id,
      "cartwheel-debris-0",
    );
    expect(f.sprite.setDisplaySize).toHaveBeenCalledWith(
      piece.display.width * scale,
      piece.display.height * scale,
    );
    expect(f.ink.lineBetween).toHaveBeenCalledTimes(art.marks.dashes.length);
    expect(f.rockFrameTexture).not.toHaveBeenCalled();
    expect(object).toEqual(before);
  });

  it.each([false, true])(
    "breaks a Cartwheel rim mover and a started spinning rock in their last drawn poses (reduced motion %s)",
    (reducedMotion) => {
      for (const object of [
        plannedMover(false),
        { ...plannedMover(true), asteroid: "asteroid-m1", kind: "rock" as const, spinStart: 5 },
      ]) {
        const f = fixture(2, false, reducedMotion);
        f.context.drawObject(f.scene, object);
        const last = f.sprite;
        const expected = {
          frame: last.frame.name,
          height: last.displayHeight,
          originX: last.originX,
          originY: last.originY,
          texture: last.texture.key,
          width: last.displayWidth,
        };
        if (object.spinStart === undefined) {
          expect(expected.texture).toMatch(/^cartwheel-debris-/u);
        } else {
          const art = rockArt(object.asteroid!)!;
          expect(expected.texture).toBe(
            `${art.id}-${rockFrame(art, 314, reducedMotion, object.id, 12.5, 5)}`,
          );
        }
        f.scene.model.state.flight.time += 4;
        f.scene.model.flightEvents = [
          {
            asteroid: object.asteroid!,
            id: object.id,
            type: "asteroidDestroyed",
            x: 43,
            y: 87,
          },
        ];
        f.context.startRockBreaks(f.scene, 1234);
        // The normal draw can now retire the live image or reuse its fields.
        f.scene.enemySprites.delete(object.id);
        last.texture.key = "other";
        last.frame.name = "other";
        expect(f.scene.rockBreaks).toEqual([
          {
            at: { x: 43, y: 87 },
            id: object.id,
            source: expected,
            startedMs: 1234,
          },
        ]);
      }
    },
  );

  it("retains asteroid art for ore cues, ore payout, missing rim assets and other galaxies", () => {
    const barren = plannedMover(false);
    const oreBearing = plannedMover(true);
    const crystal = { ...barren, crystals: "full" } as const;
    const oreField = { ...barren, role: ORE_FIELD_ROLE };
    for (const [galaxy, object] of [
      [2, oreBearing],
      [2, crystal],
      [2, oreField],
      [3, barren],
    ] as const) {
      const f = fixture(galaxy);
      f.context.drawObject(f.scene, object);
      expect(f.rockFrameTexture).toHaveBeenCalledOnce();
      expect(f.ink.lineBetween).not.toHaveBeenCalled();
    }
    const unloaded = fixture(2);
    unloaded.scene.debrisArt.delete(2);
    unloaded.context.drawObject(unloaded.scene, barren);
    expect(unloaded.rockFrameTexture).toHaveBeenCalledOnce();
  });

  it("renders the selected ballistic asteroid shape even where current debris has its own atlas", () => {
    const f = fixture(2);
    const object = { ...debris(), asteroid: "asteroid-h1" };
    f.context.drawObject(f.scene, object);
    expect(f.rockFrameTexture.mock.calls[0]?.[1].id).toBe(object.asteroid);
    expect(f.ink.lineBetween).not.toHaveBeenCalled();
    expect(f.ink.strokeEllipse).not.toHaveBeenCalled();
  });

  it("leaves orbiting, stationary and other unassigned galaxies on their existing rendering paths", () => {
    const f = fixture();
    const orbiting = { ...debris(), orbit: { phase: 0, radius: 20, speed: 1, x: 0, y: 0 } };
    const still = debris();
    delete still.velocity;
    for (const object of [orbiting, still]) {
      expect(f.context.drawTravelingDebris(f.scene, object, { x: 120, y: 140 })).toBe(false);
    }
    f.scene.model.state.flight.galaxy = 4;
    expect(f.context.drawTravelingDebris(f.scene, debris(), { x: 120, y: 140 })).toBe(false);
    expect(f.objectSprite).not.toHaveBeenCalled();
  });
});

describe("scenery collision", () => {
  interface OutlinedFrames {
    readonly frame: { readonly height: number; readonly width: number };
    readonly frames: readonly { readonly collision: readonly (readonly Vec[])[] }[];
  }
  const debrisFrames = (galaxy: string): [string, OutlinedFrames][] => {
    const file = JSON.parse(
      readFileSync(new URL(`../../public/art/${galaxy}/debris.json`, import.meta.url), "utf8"),
    ) as {
      debris: {
        frame: OutlinedFrames["frame"];
        frames: { collision: [number, number][][] }[];
        id: string;
      }[];
    };
    return file.debris.map(({ frame, frames, id }) => [
      id,
      {
        frame,
        frames: frames.map(({ collision }) => ({
          collision: collision.map((part) => part.map(([x, y]) => ({ x, y }))),
        })),
      },
    ]);
  };
  const outlined = new Map<string, OutlinedFrames>([
    ...[...ASTEROID_ART.asteroids, ...ASTEROID_ART.crystals.rocks].map(
      (art): [string, OutlinedFrames] => [art.id, art],
    ),
    ...debrisFrames("cartwheel"),
    ...debrisFrames("whirlpool"),
  ]);
  const still = (extra: Partial<SpaceObject> = {}): SpaceObject => {
    const object = { ...debris("rock:0,0:1"), asteroid: "asteroid-m1", ...extra };
    delete object.velocity;
    return object;
  };

  it.each<[string, number, SpaceObject]>([
    ["a spinning rock", 2, still({ kind: "rock" })],
    ["a rock with a start frame", 1, still({ kind: "rock", spinStart: 5 })],
    ["a crystal rock", 1, still({ crystals: "full", kind: "rock" })],
    ["a whale debris rock", 3, still({ stillFrame: 3 })],
    ["a moving rock", 1, plannedMover(false)],
    ["a moving rock with ore in Cartwheel", 2, plannedMover(true)],
    ["a moving rock without ore in Cartwheel", 2, plannedMover(false)],
    ["Cartwheel debris", 2, debris()],
    ...[0, 1].map((piece): [string, number, SpaceObject] => [
      `Whirlpool debris piece ${piece}`,
      3,
      debris(
        Array.from({ length: 32 }, (_, index) => `river:${index}`).find(
          (id) => debrisPieceIndex(2, id) === piece,
        ),
      ),
    ]),
  ])("matches the drawn outline of %s", (_, galaxy, object) => {
    for (const reducedMotion of [false, true]) {
      const f = fixture(galaxy, false, reducedMotion);
      const flight = f.scene.model.state.flight as FlightState;
      reducedMotions.set(flight, reducedMotion);
      for (const time of [0, 1.5, 3]) {
        flight.time = time;
        f.context.drawObject(f.scene, object);
        const [, id, frame] = /^(.*)-(\d+)$/u.exec(f.sprite.texture.key)!;
        const art = outlined.get(id!)!;
        const drawn = art.frames[Number(frame)]!.collision.flat().map(({ x, y }) => ({
          x: (x / art.frame.width - f.sprite.originX) * f.sprite.displayWidth,
          y: (y / art.frame.height - f.sprite.originY) * f.sprite.displayHeight,
        }));
        const body = shotScenery.drawnOf(flight, object)!.frames[frameOf(flight, object)]!.flat();
        expect(body).toHaveLength(drawn.length);
        body.forEach((at, index) => {
          expect(at.x).toBeCloseTo(drawn[index]!.x, 6);
          expect(at.y).toBeCloseTo(drawn[index]!.y, 6);
        });
      }
    }
  });
});

describe("crystal rock rendering", () => {
  const rock = (asteroid: string, crystals?: SpaceObject["crystals"]): SpaceObject => ({
    asteroid,
    ...(crystals ? { crystals } : {}),
    hp: 5,
    id: "rock:0,0:3",
    kind: "rock",
    radius: 30,
    x: 40,
    y: 80,
  });

  it.each([
    ["asteroid-m2", "small", "asteroid-m2-crystals-small"],
    ["asteroid-l1", "full", "asteroid-l1-crystals-full"],
    ["asteroid-m2", undefined, "asteroid-m2"],
  ] as const)("draws %s flagged %s as %s at the plain rock's frame", (asteroid, crystals, id) => {
    const f = fixture();
    const object = rock(asteroid, crystals);
    f.context.drawObject(f.scene, object);
    const [, art, frame] = f.rockFrameTexture.mock.calls[0]!;
    expect(art.id).toBe(id);
    expect(frame).toBe(rockFrame(rockArt(asteroid)!, 314, false, object.id, 12.5));
    expect(f.objectSprite).toHaveBeenCalledExactlyOnceWith(f.scene, object.id, `${id}-${frame}`);
  });

  it("draws the plain rock for a flag its shape has no variant for", () => {
    const f = fixture();
    f.context.drawObject(f.scene, rock("asteroid-h1", "full"));
    expect(f.rockFrameTexture.mock.calls[0]![1].id).toBe("asteroid-h1");
  });
});

it("draws a rock beneath a hostile station until the station is destroyed", () => {
  const f = fixture();
  const at = { x: 40, y: 80 };
  const definition = enemyActorDefinition(5, "hostileStation", "station");
  const identity = { archetype: "hostileStation", id: "station", packId: null, phase: 0 } as const;
  const station: SpaceObject = {
    ...at,
    enemy: createEnemy(definition, identity, at),
    hp: definition.hp,
    id: "station",
    kind: "enemy",
    radius: 130,
  };
  const { id: asteroid } = ASTEROID_ART.asteroids[0]!;
  const rock: SpaceObject = { ...at, asteroid, hp: 5, id: "rock", kind: "rock", radius: 18 };
  const flight = createFlight(CONTENT, 5, 173, { known: [] });
  flight.objects = [rock, station];
  updateRockPassage(20, 1000, [], flight);
  f.context.drawObject(f.scene, rock);
  expect(f.sprite.setDepth).toHaveBeenLastCalledWith(passingRockDepth(140));
  station.hp = 0;
  updateRockPassage(20, 1000, [], flight);
  f.context.drawObject(f.scene, rock);
  expect(f.sprite.setDepth).toHaveBeenLastCalledWith(playDepth(140));
});

describe("ore quantity rendering", () => {
  it.each([
    [undefined, 9],
    [5, 18],
  ] as const)(
    "draws cargo amount %s in a %s px frame, a scale of the same centred frame",
    (amount, size) => {
      const f = fixture();
      const object: SpaceObject = {
        ...(amount === undefined ? {} : { amount }),
        hp: 1,
        id: "ore",
        kind: "pickup",
        radius: 6,
        role: "cargo",
        x: 40,
        y: 80,
      };
      const before = structuredClone(object);
      f.context.drawObject(f.scene, object);
      expect(f.objectSprite).toHaveBeenCalledExactlyOnceWith(f.scene, object.id, "ore-nugget");
      const [width, height] = f.sprite.setDisplaySize.mock.calls[0] as [number, number];
      expect(width).toBeCloseTo(size, 9);
      expect(height).toBeCloseTo(size, 9);
      expect(f.sprite.setOrigin).toHaveBeenCalledWith(0.5);
      expect(f.sprite.setPosition).toHaveBeenCalledWith(120, 140);
      expect(f.sprite.setDepth).toHaveBeenCalledWith(playDepth(140));
      expect(f.drawStardust).not.toHaveBeenCalled();
      expect(f.ink.strokeRect).not.toHaveBeenCalled();
      expect(object).toEqual(before);
    },
  );

  it("keeps amount-5 Stardust on its own renderer instead of the ore texture", () => {
    const f = fixture();
    const object: SpaceObject = {
      amount: 5,
      hp: 1,
      id: "dust",
      kind: "pickup",
      radius: 6,
      x: 40,
      y: 80,
    };
    f.context.drawObject(f.scene, object);
    expect(f.drawStardust).toHaveBeenCalledExactlyOnceWith(
      f.scene,
      object,
      { x: 120, y: 140 },
      object.radius,
    );
    expect(f.objectSprite).not.toHaveBeenCalled();
  });

  it("keeps the large ore frame under reduced motion", () => {
    const f = fixture(1, false, true);
    const object: SpaceObject = {
      amount: 5,
      hp: 1,
      id: "ore-five",
      kind: "pickup",
      radius: 6,
      role: "cargo",
      x: 40,
      y: 80,
    };
    f.context.drawObject(f.scene, object);
    expect(f.objectSprite).toHaveBeenCalledExactlyOnceWith(f.scene, object.id, "ore-nugget");
    expect(f.sprite.setDisplaySize).toHaveBeenCalledExactlyOnceWith(
      orePickupFrameSize(5).width,
      orePickupFrameSize(5).height,
    );
  });
});
