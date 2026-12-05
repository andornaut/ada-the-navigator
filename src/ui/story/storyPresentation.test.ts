import { describe, expect, it } from "vitest";

import type { Background } from "../../data/storybook.ts";
import { lastPlayedGalaxy, storyCoversScene } from "./storyPresentation.ts";

// The holodisk moment is an aboard page with its flag set.
const HOLODISK: { readonly background: Background; readonly holodisk: true } = {
  background: "aboard",
  holodisk: true,
};

describe("aboard galaxy presentation", () => {
  it("uses the flight's galaxy, else the selected one", () => {
    expect(lastPlayedGalaxy({ flight: null, selectedGalaxy: 1 })).toBe(1);
    expect(lastPlayedGalaxy({ flight: null, selectedGalaxy: 6 })).toBe(6);
    expect(lastPlayedGalaxy({ flight: { galaxy: 3 }, selectedGalaxy: 5 })).toBe(3);
  });

  it("covers the scene with every story page but an aboard page", () => {
    const state = { flight: { galaxy: 2 }, selectedGalaxy: 2 } as const;
    expect(storyCoversScene(state, { background: "aboard" })).toBe(false);
    expect(storyCoversScene(state, HOLODISK)).toBe(false);
    expect(storyCoversScene(state, { background: "aboardEmergency" })).toBe(false);
    expect(storyCoversScene(state, { background: "kitchen" })).toBe(true);
    expect(storyCoversScene(state, null)).toBe(false);
    expect(storyCoversScene(state, undefined)).toBe(false);
  });
});
