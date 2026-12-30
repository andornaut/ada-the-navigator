import { describe, expect, it } from "vitest";

import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { enemyDefinition, heavyLoadout } from "../data/enemyCatalog.ts";
import { muzzleArtForDefinition, muzzleLayout } from "../data/enemyMuzzles.ts";
import { ROUTE, ROUTE_POSITION } from "../data/galaxies.ts";
import { restoreSave, SAVE_RESTORE } from "../saving/index.ts";
import { allRound } from "../testing/allRound.ts";
import { supportEntropy } from "../testing/launch.ts";
import { createEnemy, type EnemyState, stepEnemy } from "./ai/index.ts";
import { enemyPartOutline } from "./enemyBody.ts";
import { enterBoss } from "./flight/bossEscorts.ts";
import { spawnEnemy } from "./flight/placement.ts";
import { GameModel } from "./game/gameModel.ts";
import { muzzleOffset } from "./muzzles.ts";

const { id } = SUNFLOWER_CAPITAL_BOSS;
const FULL = ["weapon-left", "weapon-right", "weapon-rear-left", "weapon-rear-right"];
const CLAWS = ["claw-left", "claw-right"];
const OLD_PROWS = ["prow-left", "prow-right"];

const hammer = (): EnemyState =>
  createEnemy(
    enemyDefinition(1, "capital", id),
    { archetype: "capital", id, packId: null, phase: 0 },
    { x: 0, y: 0 },
  );
const guns = (definition: ReturnType<typeof enemyDefinition>) =>
  definition.hardpoints.flatMap((part) => (part.kind === "weapon" ? [part.id] : []));

describe("Hammer's claw guns", () => {
  it("take the place of its front guns", () => {
    expect(guns(enemyDefinition(1, "capital", id))).toEqual([...FULL, ...CLAWS]);
  });

  it("fire from their drawn barrels at Ada abeam", () => {
    const definition = allRound(enemyDefinition(1, "capital", id));
    const player = { x: 0, y: 220 };
    let state: EnemyState = {
      ...hammer(),
      engaged: true,
      facing: { x: 1, y: 0 },
      heading: { x: 1, y: 0 },
    };
    const layout = muzzleLayout(definition, muzzleArtForDefinition(definition))!;
    const fired = new Map<string, Set<string>>();
    for (let frame = 0; frame < 360; frame++) {
      const step = stepEnemy(
        // It holds its heading, so only its turrets can bear.
        { ...definition, physics: { ...definition.physics, maxSpeed: 0, turnSeconds: 1e9 } },
        {
          adaWidth: 20,
          aim: 1,
          dt: 1 / 60,
          initialPackSizes: {},
          peers: [state],
          player,
          playerTrend: { x: 0, y: 0 },
          playerVelocity: { x: 0, y: 0 },
          routePosition: 1,
          targetable: true,
          view: { bottom: 180, left: 360, right: 360, top: 180 },
          visibility: "visible",
        },
        state,
      );
      for (const shot of step.fire) {
        const gun = shot.hardpointId!;
        fired.set(gun, (fired.get(gun) ?? new Set()).add(shot.weapon));
        if (CLAWS.includes(gun)) {
          const aim = step.state.hardpoints.find((part) => part.id === gun)!.aim!;
          const tips = [0, 1, 2].map((volley) =>
            muzzleOffset(layout, gun, step.state.facing, aim, volley)!,
          );
          const gaps = tips.map((tip) =>
            Math.hypot(
              shot.origin.x - step.state.position.x - tip.x,
              shot.origin.y - step.state.position.y - tip.y,
            ),
          );
          expect(Math.min(...gaps)).toBeLessThan(1);
        }
      }
      state = { ...step.state, facing: { x: 1, y: 0 }, position: { x: 0, y: 0 } };
    }
    for (const claw of CLAWS) {
      expect(fired.get(claw)).toEqual(new Set(["multiLaser"]));
    }
  });

  it("leave no collision at the front port, and a stump where one is destroyed", () => {
    const state = hammer();
    expect(enemyPartOutline(1, state, "prow")).toBeNull();
    for (const gun of guns(enemyDefinition(1, "capital", id))) {
      const whole = enemyPartOutline(1, state, gun)!;
      state.hardpoints.find((part) => part.id === gun)!.hp = 0;
      expect(whole.length).toBeGreaterThan(0);
      expect(enemyPartOutline(1, state, gun)!.length).toBeGreaterThan(0);
    }
  });

  it("are added to a Hammer saved with its front guns", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.startGalaxy(1);
    model.state.dialogue = null;
    Object.assign(model.state.progress[1], {
      holodisk: true,
      introduced: true,
      questComplete: true,
      stage: 4,
    });
    const flight = model.state.flight!;
    const site = { x: flight.player.x + 1500, y: flight.player.y };
    const boss = spawnEnemy(CONTENT, flight, "capital", id, site);
    boss.persistent = true;
    enterBoss(CONTENT, boss, flight);
    model.state.progress[1].capitalBoss = { phase: "active", site };
    const { enemy } = boss;
    enemy!.hardpoints = enemy!.hardpoints.map((part) => ({
      ...part,
      id: part.id.replace("claw", "prow"),
    }));
    const save = model.save();
    expect(save).not.toContain('"claw-left"');
    const restored = restoreSave(save)!;
    expect(restored).not.toBeNull();
    const loaded =
      restored.flight!.objects.find((object) => object.id === id) ??
      restored.flight!.world.notables[id]!;
    const parts = loaded.enemy!.hardpoints;
    const { hardpoints } = enemyDefinition(1, "capital", id);
    for (const claw of CLAWS) {
      expect(parts.find((part) => part.id === claw)).toEqual({
        aim: null,
        cooldown: 0,
        hp: hardpoints.find((part) => part.id === claw)!.hp,
        id: claw,
      });
    }
    // Its front guns' one record left draws, blocks and fires nothing.
    expect(enemyPartOutline(1, loaded.enemy!, "prow")).toBeNull();
  });
});

it("changes no other capital's guns", () => {
  for (const galaxy of ROUTE) {
    for (let index = 0; index < 16; index++) {
      const ship = `capital:${index}`;
      const definition = enemyDefinition(galaxy, "capital", ship);
      const armed = guns(definition);
      const early = armed.filter((gun) => gun.startsWith("claw-")).length === 0;
      expect(armed, `${galaxy} ${ship}`).toEqual([...FULL, ...(early ? [] : CLAWS), "prow"]);
      if (ROUTE_POSITION[galaxy] <= 2) {
        expect(early).toBe(true);
      }
    }
  }
  const claws = (galaxy: 2 | 3 | 4 | 5, boss: string) =>
    [...heavyLoadout("capital", ROUTE_POSITION[galaxy], boss)!].filter(([mount]) =>
      mount.startsWith("claw-"),
    );
  expect(claws(3, WHIRLPOOL_CAPITAL_BOSS.id)).toEqual([]);
  expect(claws(4, NEEDLE_CADENCE.id)).toEqual([]);
  expect(claws(5, ANDROMEDA_REDACT.id)).toHaveLength(2);
  expect(claws(2, CARTWHEEL_CLAIM.id)).toHaveLength(2);
  expect(guns(enemyDefinition(3, "capital", WHIRLPOOL_CAPITAL_BOSS.id))).toHaveLength(5);
});

it("gives a capital saved with two front guns its one, whole if either was", () => {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  model.startGalaxy(1);
  const flight = model.state.flight!;
  const at = { x: flight.player.x + 1500, y: flight.player.y };
  const ship = spawnEnemy(CONTENT, flight, "capital", "capital:old", at);
  flight.objects.push(ship);
  ship.enemy!.hardpoints = ship.enemy!.hardpoints.flatMap((part) =>
    part.id === "prow"
      ? OLD_PROWS.map((id, index) => ({ ...part, hp: index ? part.hp : 0, id }))
      : [part],
  );
  const loaded = restoreSave(model.save())!.flight!.objects.find(
    (object) => object.id === "capital:old",
  )!;
  const parts = loaded.enemy!.hardpoints.filter(({ id }) => id.startsWith("prow"));
  expect(parts.map(({ id }) => id)).toEqual(["prow"]);
  expect(parts[0]!.hp).toBeGreaterThan(0);
});
