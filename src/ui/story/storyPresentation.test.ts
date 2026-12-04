import { describe, expect, it } from "vitest";

import type { Background } from "../../data/storybook.ts";
import { aboardGalaxy, lastPlayedGalaxy, storyCoversScene } from "./storyPresentation.ts";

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

  it("shows the field on every aboard page, the holodisk moment and the jump home included", () => {
    const state = { flight: null, selectedGalaxy: 6 } as const;
    const before = JSON.stringify(state);
    expect(aboardGalaxy(state, { background: "aboard" })).toBe(6);
    expect(aboardGalaxy(state, HOLODISK)).toBe(6);
    expect(aboardGalaxy(state, { background: "aboardEmergency" })).toBe(6);
    expect(aboardGalaxy(state, { background: "adaRoom" })).toBeNull();
    expect(aboardGalaxy(state, null)).toBeNull();
    expect(JSON.stringify(state)).toBe(before);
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
