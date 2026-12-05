import type { UpgradeTrack } from "./economy.ts";

export const EQUIPMENT_DESCRIPTIONS = {
  engine: "Raises your top speed and helps you accelerate and turn faster.",
  shield: "Absorbs damage and recharges after a quiet stretch.",
  tractor: "Pulls nearby pickups toward your ship.",
} as const satisfies Readonly<Record<UpgradeTrack, string>>;

/** What an equipment upgrade adds at the offered level. */
export const EQUIPMENT_UPGRADE_DESCRIPTIONS = {
  engine: "Fly faster and turn more quickly.",
  engineLevelFour: "Raises top speed and shortens acceleration.",
  shield: "A bigger shield that refills faster.",
  tractor: "Pulls from farther away, and faster.",
} as const;
