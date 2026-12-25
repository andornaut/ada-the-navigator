import { describe, expect, it } from "vitest";

import { BOSS_SPACING } from "../../data/bossSpacing.ts";
import { ANDROMEDA_REDACT, CARTWHEEL_CLAIM, NEEDLE_CADENCE } from "../../data/capitalBosses.ts";
import { CONTENT } from "../../data/content.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import type { EnemyWeapon, GalaxyNumber } from "../../data/types.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { endArrivalGrace } from "../../testing/arrivalGrace.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { GameModel } from "../game/gameModel.ts";
import { spawnChapterEnemy } from "./index.ts";
import { MOUNT_STAGGER, mountOrder, spacedAdmission } from "./mountStagger.ts";

const STEP = 1 / 60;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

interface Attack {
  readonly at: number;
  readonly id: string;
  readonly weapon: EnemyWeapon;
}

/** Every attack a boss alone starts in `seconds` on Ada, who circles it. */
function attacks(galaxy: GalaxyNumber, id: string, seconds: number): readonly Attack[] {
  const model = new GameModel(CONTENT, () => 1, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.prologueSeen = true;
  model.startGalaxy(galaxy);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  const at = { x: flight.player.x + 170, y: flight.player.y };
  const boss = spawnChapterEnemy(CONTENT, "capital", id, at, flight, { home: at })!;
  boss.enemy!.engaged = true;
  const weapons = new Map(
    enemyEquipmentDefinition(galaxy, boss.enemy!).hardpoints.flatMap((part) =>
      part.kind === "weapon" ? [[part.id, part.fire.weapon] as const] : [],
    ),
  );
  const found: Attack[] = [];
  let before = new Map<string, number>();
  for (let step = 0; step < seconds / STEP; step++) {
    flight.objects = flight.objects.filter(({ id, kind }) => id === boss.id || kind !== "enemy");
    boss.hp = boss.enemy!.hp;
    flight.shield = 200;
    flight.velocity = { x: 0, y: 0 };
    const angle = step * STEP * 0.5;
    flight.player = { x: boss.x + Math.cos(angle) * 200, y: boss.y + Math.sin(angle) * 200 };
    model.step(STEP, idle);
    model.state.dialogue = null;
    const cooldowns = new Map(boss.enemy!.hardpoints.map(({ cooldown, id }) => [id, cooldown]));
    for (const [id, weapon] of weapons) {
      if (step > 0 && cooldowns.get(id)! > before.get(id)!) {
        found.push({ at: step * STEP, id, weapon });
      }
    }
    before = cooldowns;
  }
  return found;
}

/** The least time from an `after` attack to a following `weapon` attack of another mount. */
function leastGap(found: readonly Attack[], after: EnemyWeapon, weapon: EnemyWeapon): number {
  const waits = found.flatMap((one) =>
    one.weapon === after
      ? found
          .filter((other) => other.weapon === weapon && other.id !== one.id && other.at >= one.at)
          .map((other) => other.at - one.at)
      : [],
  );
  expect(waits.length, `${weapon} after ${after}`).toBeGreaterThan(3);
  return Math.min(...waits);
}

it("spaces the flagship's mounts of each weapon by their stagger", () => {
  const found = attacks(6, PHANTOM_FLAGSHIP, 20);
  for (const weapon of new Set(found.map((attack) => attack.weapon))) {
    const gap = MOUNT_STAGGER[weapon === "heavyMissile" ? "heavyMissile" : "other"];
    expect(leastGap(found, weapon, weapon), weapon).toBeGreaterThan(gap - 1.5 * STEP);
  }
});

describe("bosses that keep their hardest hits apart", () => {
  it.each([
    [
      "Broad Wing",
      5,
      ANDROMEDA_REDACT.id,
      [
        ["phaser", "phaser", 1.25],
        ["scattershot", "scattershot", 1],
        ["phaser", "multiLaser", 0.4],
      ],
    ],
    [
      "Outrigger Carrier",
      2,
      CARTWHEEL_CLAIM.id,
      [
        ["scattershot", "scattershot", 1.25],
        ["scattershot", "laser", 0.75],
      ],
    ],
  ] as const)("%s", (_, galaxy, id, gaps) => {
    const found = attacks(galaxy, id, 25);
    for (const [after, weapon, seconds] of gaps) {
      expect(leastGap(found, after, weapon), `${weapon} after ${after}`).toBeGreaterThan(
        seconds - 1.5 * STEP,
      );
    }
  });
});

describe("Crossbow's ready mounts", () => {
  const model = new GameModel(CONTENT, () => 1, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4];
  model.startGalaxy(4);
  const at = { x: 500, y: 0 };
  const flight = model.state.flight!;
  const boss = spawnChapterEnemy(CONTENT, "capital", NEEDLE_CADENCE.id, at, flight)!;
  const definition = enemyEquipmentDefinition(4, boss.enemy!);
  const spacing = BOSS_SPACING[NEEDLE_CADENCE.id]!;
  const parts = (weapon: EnemyWeapon) =>
    definition.hardpoints.flatMap((part) =>
      part.kind === "weapon" && part.fire.weapon === weapon ? [part] : [],
    );
  const [early, late, unfired] = parts("heavyMissile");
  const [phaser] = parts("phaser");
  boss.enemy!.age = 10;
  for (const mount of boss.enemy!.hardpoints) {
    const ago = new Map([
      [early!.id, 6],
      [late!.id, 1.2],
      [phaser!.id, 5],
    ]).get(mount.id);
    if (ago !== undefined) {
      mount.firedAt = 10 - ago;
    }
  }

  it("are offered Phasers first, then whichever fired longest ago", () => {
    const ids = [late!, early!, unfired!, phaser!].map(({ id }) => id);
    expect(ids.toSorted(mountOrder(spacing, definition, boss))).toEqual(
      [phaser!, unfired!, early!, late!].map(({ id }) => id),
    );
  });

  it("hold their missiles for a Phaser that waits for its gap, unless it has no shot", () => {
    const answers = (phaserFits: boolean) => {
      const admit = spacedAdmission(spacing, definition, boss, ({ profile }) =>
        profile.weapon === "phaser" && !phaserFits ? "hold" : true,
      );
      const still = { x: 0, y: 0 };
      return [phaser!, early!].map((part) =>
        admit({
          aim: { x: 1, y: 0 },
          delay: 0,
          hardpointId: part.id,
          launchVelocity: still,
          origin: still,
          profile: part.fire,
        }),
      );
    };
    expect(answers(true)).toEqual(["hold", "hold"]);
    expect(answers(false)).toEqual(["hold", true]);
  });
});
