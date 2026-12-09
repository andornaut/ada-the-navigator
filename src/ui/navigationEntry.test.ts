import { describe, expect, it } from "vitest";

import { type NavigationActivity, navigationEntry } from "./navigationEntry.ts";
import { pauseColumns } from "./pause.ts";

const active: NavigationActivity = {
  background: false,
  dialogue: false,
  docked: false,
  flight: { shield: 1 },
  jumping: false,
  mandatoryStory: false,
  mapOpen: false,
  mode: "space",
};

describe("caller-owned Pause/Menu policy", () => {
  it("uses Pause only for active pausable simulation", () => {
    expect(navigationEntry(active)).toBe("pause");
  });
  it.each([
    { flight: null, mode: "home" },
    { mapOpen: true },
    { mandatoryStory: true },
    { dialogue: true },
    { docked: true },
    { jumping: true },
    { background: true },
    { flight: { shield: 0 } },
  ] satisfies Partial<NavigationActivity>[])("uses Menu in nonpausable context %j", (facts) => {
    expect(navigationEntry({ ...active, ...facts })).toBe("menu");
  });
  it("keeps Start bounded and nonplay Back to title immediately before dismissal", () => {
    const labels = {
      achievements: "Achievements",
      cheats: "Cheats",
      map: "Map",
      quests: "Quests",
      settings: "Settings",
      ship: "Ship",
    };
    expect(pauseColumns("start", labels)).toEqual([
      ["achievements", "cheats", "settings", "close"],
    ]);
    expect(pauseColumns("nonplay", labels)).toEqual([
      ["achievements", "cheats", "settings", "backToTitle", "close"],
    ]);
  });
});
