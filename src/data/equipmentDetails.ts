import type { UpgradeTrack } from "./economy.ts";

export const EQUIPMENT_DESCRIPTIONS = {
  engine: "Raises your top speed and helps you accelerate and turn faster.",
  radar: "Spots ships and places around you.",
  shield: "Absorbs damage and recharges after a quiet stretch.",
  tractor: "Pulls nearby pickups toward your ship.",
} as const satisfies Readonly<Record<UpgradeTrack, string>>;

/** The shared per-level summary for each equipment detail. */
export const EQUIPMENT_LEVEL_SUMMARIES = {
  engine: "Each level raises top speed and improves acceleration and turning.",
  radar: "Each level spots ships and places from farther away.",
  shield: "Each level adds 5 shield HP.",
  tractor: "Each level pulls pickups from farther away and draws them in faster.",
} as const satisfies Readonly<Record<UpgradeTrack, string>>;
