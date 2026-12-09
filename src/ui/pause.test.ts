import { describe, expect, it, vi } from "vitest";

import { createBackStack, pressBack } from "./backStack.ts";
import {
  escapeTarget,
  galaxiesAvailable,
  pauseActions,
  pauseActionShown,
  type PauseContext,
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

  it("orders the actions by label, then Back to title, then the primary Resume and Close", () => {
    expect(pauseActions(LABELS)).toEqual([
      { available: true, id: "achievements", role: "secondary" },
      { available: true, id: "cheats", role: "secondary" },
      { available: true, id: "map", role: "secondary" },
      { available: true, id: "quests", role: "secondary" },
      { available: true, id: "settings", role: "secondary" },
      { available: true, id: "ship", role: "secondary" },
      { available: true, id: "backToTitle", role: "secondary" },
      { available: true, id: "resume", role: "primary" },
      { available: true, id: "close", role: "primary" },
    ]);
  });

  it("sorts translated labels while Back to title stays above the primary", () => {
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
      "settings",
      "quests",
      "achievements",
      "cheats",
      "ship",
      "backToTitle",
      "resume",
      "close",
    ]);
  });

  it("shows each context's actions: Resume in flight, Close as Menu, Back to title off Start", () => {
    const shown = (context: PauseContext) =>
      pauseActions(LABELS)
        .map(({ id }) => id)
        .filter((id) => pauseActionShown(context, id));
    expect(shown("pause")).toEqual([
      "achievements",
      "cheats",
      "map",
      "quests",
      "settings",
      "ship",
      "backToTitle",
      "resume",
    ]);
    expect(shown("nonplay")).toEqual([
      "achievements",
      "cheats",
      "settings",
      "backToTitle",
      "close",
    ]);
    expect(shown("start")).toEqual(["achievements", "cheats", "settings", "close"]);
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
