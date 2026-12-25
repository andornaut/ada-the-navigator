import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { endArrivalGrace } from "../../testing/arrivalGrace.ts";
import { enemyEquipmentDefinition } from "../enemyEquipment.ts";
import { GameModel } from "../game/gameModel.ts";
import { spawnChapterEnemy } from "./index.ts";
import { MOUNT_STAGGER } from "./mountStagger.ts";

const STEP = 1 / 60;
const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };

it("spaces the flagship's mounts of each weapon by their stagger", () => {
  const model = new GameModel(CONTENT, () => 1, SAVE_RESTORE);
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.state.prologueSeen = true;
  model.startGalaxy(6);
  model.state.dialogue = null;
  const flight = model.state.flight!;
  endArrivalGrace(flight);
  const at = { x: flight.player.x + 170, y: flight.player.y };
  const boss = spawnChapterEnemy(CONTENT, "capital", PHANTOM_FLAGSHIP, at, flight, { home: at })!;
  boss.enemy!.engaged = true;
  const weapons = new Map(
    enemyEquipmentDefinition(6, boss.enemy!).hardpoints.flatMap((part) =>
      part.kind === "weapon" ? [[part.id, part.fire.weapon] as const] : [],
    ),
  );
  const fired = new Map<string, number[]>();
  let before = new Map<string, number>();
  for (let step = 0; step < 20 / STEP; step++) {
    flight.objects = flight.objects.filter(({ id, kind }) => id === boss.id || kind !== "enemy");
    boss.hp = boss.enemy!.hp;
    flight.shield = 200;
    flight.velocity = { x: 0, y: 0 };
    model.step(STEP, idle);
    model.state.dialogue = null;
    const cooldowns = new Map(boss.enemy!.hardpoints.map(({ cooldown, id }) => [id, cooldown]));
    for (const [id, weapon] of weapons) {
      if (step > 0 && cooldowns.get(id)! > before.get(id)!) {
        fired.set(weapon, [...(fired.get(weapon) ?? []), step * STEP]);
      }
    }
    before = cooldowns;
  }
  for (const weapon of new Set(weapons.values())) {
    const times = fired.get(weapon) ?? [];
    expect(times.length, weapon).toBeGreaterThan(2);
    const gap = MOUNT_STAGGER[weapon === "heavyMissile" ? "heavyMissile" : "other"];
    for (const [index, time] of times.slice(1).entries()) {
      expect(time - times[index]!, weapon).toBeGreaterThan(gap - 1.5 * STEP);
    }
  }
});
