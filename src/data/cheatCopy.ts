/** The cheats in docs/design/cheats.md, in the Cheats modal's order. */
export const CHEAT_IDS = [
  "unlockAllWeapons",
  "unlockAllEquipment",
  "unlockAllGalaxies",
  "maxWeaponLevels",
  "addOre",
  "addStardust",
] as const;

export type CheatId = (typeof CHEAT_IDS)[number];

/** The Cheats modal's strings (gameplay/player-copy.md and docs/design/cheats.md). */
export const CHEAT_COPY = {
  addOre: "Add 1,000 ore",
  addStardust: "Add 1,000 Stardust",
  amount: "+1,000",
  back: "Back",
  cancel: "Cancel",
  close: "Close",
  maxWeaponLevels: "Maximize weapon levels",
  reset: "Reset",
  resetGalaxy: "Reset this galaxy",
  resetGalaxyBody:
    "{galaxy}'s quests, jobs, projects and map start over. " +
    "You keep your ship, currency and achievements.",
  resetGalaxyTitle: "Reset this galaxy?",
  title: "Cheats",
  unlockAllEquipment: "Unlock all equipment",
  unlockAllGalaxies: "Unlock all galaxies",
  unlockAllWeapons: "Unlock all weapons",
} as const satisfies Readonly<Record<CheatId, string>> & Readonly<Record<string, string>>;
