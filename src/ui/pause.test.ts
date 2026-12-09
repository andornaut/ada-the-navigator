import { describe, expect, it, vi } from "vitest";

import { createBackStack, pressBack } from "./backStack.ts";
import {
  escapeTarget,
  galaxiesAvailable,
  pauseActions,
  pauseActionShown,
  pauseColumns,
} from "./pause.ts";

describe("Paused card", () => {
  const LABELS = {
    achievements: "Achievements",
    cheats: "Cheats",
    map: "Map",
    quests: "Quests",
    settings: "Settings",
    ship: "Ship",
  };

  it("orders the sorted left column ahead of the fixed right column", () => {
    expect(pauseActions(LABELS)).toEqual([
      { available: true, id: "cheats", role: "secondary" },
      { available: true, id: "map", role: "secondary" },
      { available: true, id: "quests", role: "secondary" },
      { available: true, id: "ship", role: "secondary" },
      { available: true, id: "achievements", role: "secondary" },
      { available: true, id: "settings", role: "secondary" },
      { available: true, id: "backToTitle", role: "secondary" },
      { available: true, id: "resume", role: "primary" },
      { available: true, id: "close", role: "primary" },
    ]);
  });

  it("sorts translated labels in the left column while the right column keeps its order", () => {
    const labels = {
      ...LABELS,
      achievements: "Succès",
      cheats: "Triches",
      map: "Carte",
      quests: "Quêtes",
      settings: "Options",
      ship: "Vaisseau",
    };
    expect(pauseActions(labels).map(({ id }) => id)).toEqual([
      "map",
      "quests",
      "cheats",
      "ship",
      "achievements",
      "settings",
      "backToTitle",
      "resume",
      "close",
    ]);
  });

  it("shows Pause in two columns and the Menu in one, Back to title off Start", () => {
    expect(pauseColumns("pause", LABELS)).toEqual([
      ["cheats", "map", "quests", "ship"],
      ["achievements", "settings", "backToTitle", "resume"],
    ]);
    expect(pauseColumns("nonplay", LABELS)).toEqual([
      ["achievements", "cheats", "settings", "backToTitle", "close"],
    ]);
    expect(pauseColumns("start", LABELS)).toEqual([
      ["achievements", "cheats", "settings", "close"],
    ]);
    const all = pauseActions(LABELS).map(({ id }) => id);
    for (const context of ["pause", "nonplay", "start"] as const) {
      expect(pauseColumns(context, LABELS).flat().sort()).toEqual(
        all.filter((id) => pauseActionShown(context, id)).sort(),
      );
    }
  });

  it("refuses the local map's Galaxies only in danger, never for towing", () => {
    expect(galaxiesAvailable(false)).toBe(true);
    expect(galaxiesAvailable(true)).toBe(false);
  });
});

describe("Escape and back", () => {
  it("pause where the card opens, open Settings only where its button shows, else do nothing", () => {
    expect(escapeTarget(true, false)).toBe("pause");
    expect(escapeTarget(false, true)).toBe("settings");
    expect(escapeTarget(false, false)).toBe("none");
  });

  it("open the Paused card in flight, and close Settings back to it", () => {
    const stack = createBackStack();
    const cards = { map: false, pause: false, settings: false };
    const layer = (key: keyof typeof cards, back: () => void) =>
      stack.register({ back, isOpen: () => cards[key] });
    layer("pause", () => {
      cards.pause = false;
    });
    layer("map", () => {
      cards.map = false;
      cards.pause = true;
    });
    layer("settings", () => {
      cards.settings = false;
      cards.pause = true;
    });
    const pause = vi.fn(() => {
      cards.pause = true;
    });
    expect(pressBack(stack, true, pause)).toBe("paused");
    cards.pause = false;
    cards.settings = true;
    expect(pressBack(stack, true, pause)).toBe("closed");
    expect(cards).toEqual({ map: false, pause: true, settings: false });
    expect(pressBack(stack, true, pause)).toBe("closed");
    expect(cards.pause).toBe(false);
    expect(pause).toHaveBeenCalledOnce();
  });
});
