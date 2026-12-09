import { describe, expect, it } from "vitest";

import { type NavigationActivity, navigationEntry } from "./navigationEntry.ts";
import { pauseActions, pauseActionShown, type PauseContext } from "./pause.ts";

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
    const shown = (context: PauseContext) =>
      pauseActions(labels)
        .map(({ id }) => id)
        .filter((id) => pauseActionShown(context, id));
    expect(shown("start")).toEqual(["achievements", "cheats", "settings", "close"]);
    expect(shown("nonplay")).toEqual([
      "achievements",
      "cheats",
      "settings",
      "backToTitle",
      "close",
    ]);
  });
});
