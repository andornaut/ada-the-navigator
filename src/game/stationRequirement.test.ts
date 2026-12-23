import { expect, it, vi } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import type { ShopRow } from "../model/shop.ts";
import { stationRow } from "../ui/index.ts";
import { weaponRequirement } from "./sceneUi.ts";

vi.mock("phaser", () => ({ Scale: { Events: {} }, Scenes: { Events: {} } }));

const labels = CONTENT.labels;
const requirement = (weapon: NonNullable<ShopRow["requiresWeapon"]>) =>
  weaponRequirement(labels, weapon);
const ammo: ShopRow = {
  inUse: false,
  item: { kind: "ammo", weapon: "rapidMissile" },
  level: null,
  owned: false,
  price: null,
  requiresWeapon: "heavyMissile",
};

it("uses the exact approved canonical phrase through the actual scene callback", () => {
  expect(CONTENT.labels.requiresWeapon).toBe("Requires {weapon}");
  expect(stationRow(ECONOMY, labels, 10000, ammo, requirement)).toMatchObject({
    reason: "Requires Heavy Missile",
    requiresWeapon: "heavyMissile",
    state: "unaffordable",
  });
});
it("formats the current canonical name rather than inferring it from the ammo item", () => {
  const current = { ...labels, weaponHeavyMissile: "Current canonical name" };
  const callback: typeof requirement = (weapon) => weaponRequirement(current, weapon);
  expect(stationRow(ECONOMY, current, 10000, ammo, callback).reason).toBe(
    "Requires Current canonical name",
  );
});
it("does not supply a requirement when the model row has no lock field", () => {
  const row = { ...ammo };
  delete row.requiresWeapon;
  const callback = vi.fn(requirement);
  expect(stationRow(ECONOMY, labels, 10000, row, callback).reason).toBeUndefined();
  expect(callback).not.toHaveBeenCalled();
});
