import type { Weapon } from "./types.ts";
import { weaponAt } from "./weaponCatalog.ts";

/** Approved weapon card lines, with counts from the current weapon definition. */
export const WEAPON_DETAIL_LINES = {
  heavyMissile: [
    "Fires slowly but hits hard.",
    "Explodes on impact or after a short distance, with a large blast.",
    "Each level hits harder.",
  ],
  laser: ["Fires one laser bolt at a time.", "Each level hits harder and its bolts travel faster."],
  multiLaser: ["Fires a fan of {count} laser bolts.", "Each level adds two bolts."],
  phaser: [
    "Fires an instant beam through targets in its path.",
    "Fires slowly but hits hard.",
    "Each level hits harder.",
  ],
  rapidMissile: [
    "Fires small missiles quickly.",
    "Explodes on impact or after a short distance.",
    "Each level fires faster and hits harder.",
  ],
  scattershot: [
    "Fires {count} short-range pellets in three rows.",
    "Each level adds three pellets and fires faster.",
  ],
} as const satisfies Readonly<Record<Weapon, readonly string[]>>;

/** What the next weapon level adds, for the upgrade detail card. */
export const WEAPON_UPGRADE_LINES = {
  heavyMissile: ["Hits harder."],
  laser: ["Bolts travel faster and hit harder."],
  multiLaser: ["Two more bolts."],
  phaser: ["Hits harder."],
  rapidMissile: ["Fires faster and hits harder."],
  scattershot: ["Three more pellets and faster fire."],
} as const satisfies Readonly<Record<Weapon, readonly string[]>>;

export const WEAPON_DETAIL_LABELS = {
  detailAmmoLeft: "Ammo: {count} left",
  detailIncludesAmmo: "Comes with 3 ammo packs.",
  detailUnlimited: "Unlimited",
} as const;

export function weaponDetailLines(weapon: Weapon, level: number): readonly string[] {
  const count = String(weaponAt(weapon, level).anglesDegrees.length);
  return WEAPON_DETAIL_LINES[weapon].map((line) => line.replace("{count}", count));
}
