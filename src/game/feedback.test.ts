import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import type { Point } from "@andornaut/game-kit/runtime/rect";
import { describe, expect, it } from "vitest";

import {
  applyHitShake,
  type CameraShake,
  HIT_FLASH_FILL,
  hitFlashAlpha,
  hitFlashBands,
  ModelFeedback,
  readSpacePalette,
} from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { enemyCatalog } from "../data/enemyCatalog.ts";
import { HIT_FLASH, HIT_SHAKE } from "../data/layout.ts";
import { createEnemy } from "../model/ai/index.ts";
import { wreckId } from "../model/flight/index.ts";
import { GameModel } from "../model/game/gameModel.ts";
import { syncFlightRegion } from "../model/geography.ts";
import type { SpaceObject } from "../model/index.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { publicJson } from "../testing/publicArt.ts";

function launched() {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  const feedback = new ModelFeedback();
  feedback.observe(100, model.state);
  return { feedback, flight: model.state.flight!, model, state: model.state };
}

describe("model feedback", () => {
  it("tracks independent hardpoint damage even when hull HP does not change", () => {
    const { feedback, flight, state } = launched();
    const enemy = createEnemy(
      enemyCatalog.frigate,
      { archetype: "frigate", id: "frigate", packId: null, phase: 0 },
      { x: 20, y: 30 },
    );
    flight.objects = [
      { enemy, hp: enemy.hp, id: enemy.id, kind: "enemy", radius: 30, x: 20, y: 30 },
    ];
    feedback.observe(100, state);
    enemy.hardpoints[0]!.hp--;
    expect(feedback.observe(100, state)).toEqual(["enemyHit"]);
    expect(feedback.pulses.map(({ kind }) => kind)).toEqual(["hit"]);
    enemy.hardpoints[0]!.hp = 0;
    expect(feedback.observe(100, state)).toEqual(["disabled"]);
    expect(flight.objects[0]!.hp).toBe(enemyCatalog.frigate.hp);
  });

  it("compares each step with the one before it as its snapshots take turns", () => {
    const { feedback, flight, state } = launched();
    const enemy = createEnemy(
      enemyCatalog.frigate,
      { archetype: "frigate", id: "frigate", packId: null, phase: 0 },
      { x: 20, y: 30 },
    );
    const ship: SpaceObject = {
      enemy,
      hp: enemy.hp,
      id: enemy.id,
      kind: "enemy",
      radius: 30,
      x: 20,
      y: 30,
    };
    const rock: SpaceObject = { hp: 5, id: "rock", kind: "rock", radius: 10, x: 90, y: 40 };
    flight.objects = [ship, rock];
    feedback.observe(100, state);
    // A drop on each of four steps is a hit on each, with its marker where the rock is then.
    for (let step = 1; step <= 4; step++) {
      rock.hp--;
      rock.x += 10;
      expect(feedback.observe(100, state)).toEqual(["hit"]);
      expect(feedback.pulses.at(-1)).toMatchObject({ age: 0, kind: "hit", x: 90 + step * 10 });
      expect(feedback.observe(100, state)).toEqual([]);
    }
    expect(feedback.pulses.map(({ x }) => x)).toEqual([100, 110, 120, 130]);
    // The rock takes the place the frigate's record had: it keeps none of the frigate's parts.
    enemy.hardpoints[0]!.hp = 1;
    feedback.observe(100, state);
    feedback.observe(100, state);
    flight.objects = [rock, ship];
    feedback.observe(100, state);
    feedback.observe(100, state);
    rock.hp--;
    expect(feedback.observe(100, state)).toEqual(["hit"]);
    enemy.hardpoints[0]!.hp = 0;
    expect(feedback.observe(100, state)).toEqual(["disabled"]);
    flight.objects = [rock];
    feedback.observe(100, state);
    feedback.observe(100, state);
    rock.hp--;
    expect(feedback.observe(100, state)).toEqual(["hit"]);
  });

  it("copies shield values without treating cargo changes as contact", () => {
    const { feedback, flight, state } = launched();
    flight.shield -= 10;
    flight.cargo++;
    expect(feedback.observe(100, state)).toEqual(["damage"]);
    expect(feedback.observe(100, state)).toEqual([]);
  });

  it("draws no pulse around Ada while the shield recharges", () => {
    const { feedback, flight, state } = launched();
    flight.shield -= 10;
    feedback.observe(100, state);
    feedback.advance(1);
    flight.shield += 1;
    expect(feedback.observe(100, state)).toEqual([]);
    expect(feedback.pulses).toEqual([]);
  });

  it("does not report switching weapons as a pickup", () => {
    const { feedback, flight, state } = launched();
    flight.weapon = "rapidMissile";
    expect(feedback.observe(100, state)).toEqual([]);
    flight.weapon = "laser";
    expect(feedback.observe(100, state)).toEqual([]);
  });

  it("keeps a balance credit sound without a contact pulse", () => {
    const { feedback, state } = launched();
    feedback.observe(100, state);
    state.economy.stardust += 5;
    expect(feedback.observe(100, state)).toEqual(["credit"]);
    expect(feedback.pulses).toEqual([]);
  });

  it.each([
    ["Stardust", { amount: 5, role: "stardust" }],
    ["discovery cache", { amount: ECONOMY.discoveryStardust, role: "discovery" }],
    ["ore", { amount: 5, role: "cargo" }],
    ["ammo", { ammoPack: true }],
    ["upgrade", { upgrade: true }],
  ] as const)("emits one fresh pulse for actual %s contact", (_name, fields) => {
    const { feedback, flight, model, state } = launched();
    flight.ownedWeapons = ["multiLaser"];
    flight.ammo.multiLaser = 5;
    flight.weapon = "multiLaser";
    feedback.baseline(state);
    const pickup: SpaceObject = {
      ...flight.player,
      hp: 1,
      id: "pickup",
      kind: "pickup",
      radius: 10,
      ...fields,
    };
    flight.objects = [pickup];
    model.step(0.01, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    expect(model.flightEvents).toContainEqual(
      expect.objectContaining({ id: pickup.id, type: "collected" }),
    );
    const kinds = feedback.observe(100, state, model.flightEvents);
    expect(kinds).toContain(_name === "upgrade" ? "upgrade" : "pickup");
    expect(kinds.includes("pickup")).toBe(_name !== "upgrade");
    expect(feedback.pulses.filter(({ kind }) => kind === "pickup")).toEqual([
      { age: 0, kind: "pickup", ...flight.player },
    ]);
    expect(feedback.observe(100, state)).toEqual([]);
    expect(feedback.observe(100, state, model.flightEvents)).toEqual([]);
    const loaded = relaunch(CONTENT, model.save());
    expect(feedback.observe(100, loaded.state, loaded.flightEvents)).not.toContain("pickup");
    expect(feedback.pulses).toEqual([]);
  });

  it("coalesces simultaneous contact and emits on the next fresh collection step", () => {
    const { feedback, flight, model, state } = launched();
    flight.objects = ["one", "two"].map((id) => ({
      ...flight.player,
      amount: 5,
      hp: 1,
      id,
      kind: "pickup",
      radius: 10,
      role: "stardust",
    }));
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    model.step(0.01, idle);
    expect(model.flightEvents.filter(({ type }) => type === "collected")).toHaveLength(2);
    expect(feedback.observe(100, state, model.flightEvents)).toEqual(["pickup"]);
    expect(feedback.pulses).toHaveLength(1);
    flight.objects = [
      {
        ...flight.player,
        amount: 5,
        hp: 1,
        id: "three",
        kind: "pickup",
        radius: 10,
        role: "stardust",
      },
    ];
    model.step(0.01, idle);
    expect(feedback.observe(100, state, model.flightEvents)).toEqual(["pickup"]);
    expect(feedback.pulses).toHaveLength(2);
  });

  it("ignores object streaming removals without recorded combat evidence", () => {
    const { feedback, flight, state } = launched();
    flight.objects.push({ hp: 4, id: "departing", kind: "enemy", radius: 10, x: 400, y: 400 });
    feedback.observe(100, state);
    flight.objects = [];
    expect(feedback.observe(100, state)).toEqual([]);
  });

  it("shows disabled feedback for removed enemies only after the progress counter increases", () => {
    const { feedback, flight, state } = launched();
    flight.objects = [{ hp: 4, id: "target", kind: "enemy", radius: 10, x: 20, y: 30 }];
    feedback.observe(100, state);
    flight.objects = [];
    state.progress[1].destroyedEnemies++;
    expect(feedback.observe(100, state)).toEqual(["disabled"]);
    expect(feedback.pulses.at(-1)).toMatchObject({ kind: "disabled", x: 20, y: 30 });
  });

  it("sounds a kill but draws no marker once the enemy's destruction starts", () => {
    const { feedback, flight, state } = launched();
    flight.objects = [{ hp: 4, id: "target", kind: "enemy", radius: 10, x: 20, y: 30 }];
    feedback.observe(100, state);
    flight.objects = [
      {
        hp: 1,
        id: wreckId("target"),
        kind: "wreck",
        radius: 10,
        wreck: { age: 0, archetype: "fighter", facing: { x: 0, y: -1 } },
        x: 20,
        y: 30,
      },
    ];
    state.progress[1].destroyedEnemies++;
    expect(feedback.observe(100, state)).toEqual(["disabled"]);
    expect(feedback.pulses).toEqual([]);
  });

  it("attributes a same-step kill only to the defeated enemy when an earlier enemy is archived", () => {
    const { feedback, flight, state } = launched();
    const archived = {
      hp: 4,
      id: "archived-first",
      kind: "enemy" as const,
      radius: 10,
      x: 9000,
      y: 9000,
    };
    const defeated = {
      hp: 4,
      id: "defeated-second",
      kind: "enemy" as const,
      radius: 10,
      x: 20,
      y: 30,
    };
    flight.objects = [archived, defeated];
    feedback.observe(100, state);
    syncFlightRegion(CONTENT, flight);
    flight.objects = [];
    state.progress[1].destroyedEnemies++;
    expect(feedback.observe(100, state)).toEqual(["disabled"]);
    expect(feedback.pulses).toEqual([{ age: 0, kind: "disabled", x: 20, y: 30 }]);
    expect(feedback.observe(100, state)).toEqual([]);
  });

  it("does not emit hit feedback when an archived target appears in a projectile's hit history", () => {
    const { feedback, flight, state } = launched();
    flight.objects = [{ hp: 4, id: "archived-hit", kind: "enemy", radius: 10, x: 9000, y: 9000 }];
    feedback.observe(100, state);
    syncFlightRegion(CONTENT, flight);
    flight.shots = [
      {
        damage: CONTENT.tuning.flight.playerShotDamage,
        enemy: false,
        hitIds: ["archived-hit"],
        id: "surviving-projectile",
        life: 1,
        piercing: true,
        velocity: { x: 1, y: 0 },
        x: 20,
        y: 30,
      },
    ];
    expect(feedback.observe(100, state)).toEqual([]);
    expect(feedback.pulses).toEqual([]);
    expect(state.progress[1].destroyedEnemies).toBe(0);
  });

  it("leaves an audible rock break out of the hit tone without losing its marker or other hits", () => {
    const { feedback, flight, state } = launched();
    const rock = (id: string) => ({ hp: 1, id, kind: "rock" as const, radius: 10, x: 20, y: 30 });
    const strike = (hitIds: string[]) => {
      flight.shots = [
        {
          damage: 1,
          enemy: false,
          hitIds,
          id: `shot:${hitIds.join()}`,
          life: 1,
          piercing: true,
          velocity: { x: 1, y: 0 },
          x: 20,
          y: 30,
        },
      ];
      flight.objects = [];
    };
    flight.objects = [rock("broken")];
    feedback.observe(100, state);
    strike(["broken"]);
    expect(
      feedback.observe(100, state, [], { rockBreaks: [{ id: "broken", size: "small" }] }),
    ).toEqual([]);
    expect(feedback.pulses).toEqual([{ age: 0, kind: "hit", x: 20, y: 30 }]);
    flight.objects = [rock("seen"), rock("other")];
    feedback.observe(100, state);
    strike(["seen", "other"]);
    expect(
      feedback.observe(100, state, [], { rockBreaks: [{ id: "seen", size: "small" }] }),
    ).toEqual(["hit"]);
    // A missile's blast has its own cue, and none when the rock it struck breaks.
    flight.objects = [rock("blasted")];
    feedback.observe(100, state);
    flight.objects = [{ ...rock("blasted"), hp: 0.5 }];
    const missileHits = ["blasted"];
    expect(feedback.observe(100, state, [], { missileHits, rockBlast: true })).toEqual([
      "rockBlast",
    ]);
    expect(feedback.pulses.at(-1)?.kind).toBe("hit");
    flight.objects = [{ ...rock("blasted"), hp: 0.2 }];
    expect(feedback.observe(100, state, [], { missileHits })).toEqual([]);
    // A target that is not an enemy never has the weapon destroyed cue, whatever its marker.
    flight.objects = [rock("worn")];
    feedback.observe(100, state);
    flight.objects = [{ ...rock("worn"), hp: 0 }];
    expect(feedback.observe(100, state)).toEqual(["hit"]);
    expect(feedback.pulses.at(-1)?.kind).toBe("disabled");
  });

  it("reports a docking once, with its chart sale, and none for a restored berth", () => {
    const { feedback, model, state } = launched();
    state.docked = "station";
    state.economy.stardust += 5;
    expect(feedback.observe(100, state)).toEqual(["dock"]);
    expect(feedback.observe(100, state)).toEqual([]);
    const loaded = relaunch(CONTENT, model.save());
    expect(loaded.state.docked).toBe("station");
    expect(feedback.observe(100, loaded.state)).toEqual([]);
  });

  it("distinguishes deposits and discontinuous travel from ordinary motion", () => {
    const { feedback, flight, state } = launched();
    flight.player.x += 1;
    expect(feedback.observe(100, state)).toEqual([]);
    state.progress[1].deposited++;
    flight.player.x += 200;
    expect(feedback.observe(100, state)).toEqual(["deposit", "teleport"]);
    feedback.advance(0.7);
    expect(feedback.pulses).toEqual([]);
  });
});

describe("hit feedback", () => {
  it("holds threat red through the settle and fades from 195 to 360 ms", () => {
    const palette = readSpacePalette(publicJson("/art/space-palette.json"))!;
    expect(HIT_FLASH).toMatchObject({ colour: "#e4574e", duration: 360, peak: 195, width: 6 });
    expect(HIT_FLASH_FILL).toBe(palette.threat);
    expect(hitFlashAlpha(false, 0)).toBe(1);
    for (const [since, opacity] of [
      [166, 1],
      [195, 1],
      [236.25, 1 - 0.25 ** 1.2],
      [277.5, 1 - 0.5 ** 1.2],
      [318.75, 1 - 0.75 ** 1.2],
    ] as const) {
      expect(hitFlashAlpha(false, since)).toBeCloseTo(opacity, 8);
    }
    let previous = 1;
    for (let since = HIT_FLASH.peak + 1; since < HIT_FLASH.duration; since++) {
      const alpha = hitFlashAlpha(false, since);
      expect(alpha).toBeGreaterThan(0);
      expect(alpha).toBeLessThan(previous);
      previous = alpha;
    }
    expect(hitFlashAlpha(false, 360)).toBe(0);
    expect(hitFlashAlpha(false, 420)).toBe(0);
    // Before any hit the latest hit time is -Infinity, so the time since it is Infinity.
    expect(hitFlashAlpha(false, Infinity)).toBe(0);
    expect(hitFlashAlpha(false, -1)).toBe(0);
  });

  it("draws no flash under reduced motion", () => {
    for (const since of [0, 100, 230, 359]) {
      expect(hitFlashAlpha(true, since)).toBe(0);
    }
  });

  it("keeps the six CSS pixel sides square and disjoint through each pose and the fade", () => {
    for (const zoom of [0.8, 1, 1280 / 720, 2.1667]) {
      const area = { height: 639 / zoom, width: 1280 / zoom, x: -16, y: 21 };
      // Time and the four clearances from the play view in displayed CSS pixels.
      for (const [ms, left, top, right, bottom] of [
        [0, 0, 0, 0, 0],
        [36, 0, 0, 0, 0],
        [49, 2, 0.5, 0, 1.5],
        [62, 4, 1, 0, 3],
        [88, 0, 3, 4, 1],
        [114, 3, 4, 1, 0],
        [140, 0, 0, 2, 2],
        [166, 0, 0, 0, 0],
        [278, 0, 0, 0, 0],
      ] as const) {
        const width = 1280 - left - right;
        const height = 639 - top - bottom;
        const bands = hitFlashBands(zoom, ms, area);
        expect(
          bands.map(({ height, width, x, y }) => [
            (x - area.x) * zoom,
            (y - area.y) * zoom,
            width * zoom,
            height * zoom,
          ]),
        ).toEqual(
          [
            [left, top, width, 6],
            [left, top + height - 6, width, 6],
            [left, top + 6, 6, height - 12],
            [left + width - 6, top + 6, 6, height - 12],
          ].map((rect) => rect.map((value) => expect.closeTo(value, 6))),
        );
      }
    }
  });

  it("cancels installed Phaser's shake independently of the border pose", () => {
    // Phaser's own Shake and TransformMatrix, as Camera.preRender applies them: the zoomed view
    // matrix, then the shake's translate inside it.
    const phaser = dirname(createRequire(import.meta.url).resolve("phaser/package.json"));
    const load = createRequire(import.meta.url);
    const Shake = load(join(phaser, "src/cameras/2d/effects/Shake.js")) as new (
      camera: object,
    ) => CameraShake & {
      preRender(): void;
      start(duration: number, intensity: number): void;
      update(time: number, delta: number): void;
    };
    const TransformMatrix = load(
      join(phaser, "src/gameobjects/components/TransformMatrix.js"),
    ) as new () => {
      applyITRS(x: number, y: number, rotation: number, sx: number, sy: number): void;
      transformPoint(x: number, y: number, point: { x: number; y: number }): Point;
      translate(x: number, y: number): void;
    };
    for (const zoom of [1, 2.1667]) {
      const matrix = new TransformMatrix();
      const camera = {
        emit: () => undefined,
        height: 360 * zoom,
        matrix,
        roundPixels: true,
        scene: {},
        width: 720 * zoom,
        zoom,
      };
      const shake = new Shake(camera);
      const scroll = { x: -16, y: 21 };
      const viewport = { x: 37, y: 23 };
      const corners = hitFlashBands(zoom, 0, { height: 360, width: 720, ...scroll }).flatMap(
        (band) => [
          { x: band.x, y: band.y },
          { x: band.x + band.width, y: band.y + band.height },
        ],
      );
      const screen = (point: Point, counter: Point) => {
        matrix.applyITRS(viewport.x, viewport.y, 0, zoom, zoom);
        matrix.translate(-scroll.x, -scroll.y);
        shake.preRender();
        return matrix.transformPoint(point.x + counter.x, point.y + counter.y, { x: 0, y: 0 });
      };
      const rest = corners.map((corner) => screen(corner, applyHitShake(zoom, shake)));
      expect(rest[0]).toMatchObject({
        x: expect.closeTo(viewport.x, 2),
        y: expect.closeTo(viewport.y, 2),
      });
      shake.start(HIT_SHAKE.duration, 0);
      let moved = 0;
      for (let time = 0; shake.isRunning; time += 16) {
        if (time > 0) {
          shake.update(time, 16);
        }
        corners.forEach((corner, index) => {
          const held = screen(corner, applyHitShake(zoom, shake));
          // Phaser's matrix is single precision: within a hundredth of a device pixel.
          expect(held.x).toBeCloseTo(rest[index]!.x, 2);
          expect(held.y).toBeCloseTo(rest[index]!.y, 2);
          const shaken = screen(corner, { x: 0, y: 0 });
          moved = Math.max(moved, Math.abs(shaken.x - rest[index]!.x));
        });
      }
      expect(moved).toBeCloseTo(8, 3);
      expect(applyHitShake(zoom, shake)).toEqual({ x: 0, y: 0 });
    }
  });

  it("reverses the initial kick twice and settles even with 50 ms frames", () => {
    expect(HIT_SHAKE).toEqual({ duration: 150, offset: 8 });
    const shake = { _offsetX: 0, _offsetY: 0, isRunning: true, progress: 0 };
    for (const [time, offset] of [
      [0, 8],
      [50, -16 / 3],
      [100, 8 / 3],
      [150, 0],
    ] as const) {
      shake.progress = time / HIT_SHAKE.duration;
      applyHitShake(1, shake);
      expect(shake._offsetX).toBeCloseTo(offset);
    }
  });
});
