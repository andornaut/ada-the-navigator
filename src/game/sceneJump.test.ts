import { expect, it, vi } from "vitest";

import type { Background } from "../data/storybook.ts";
import { jumpScene } from "./sceneJump.ts";

// The title ship's centre the storybook measures on the aboard strip, logical px.
const SHIP = { x: 412.5, y: 96.25 };
const VIEW_CENTRE = { x: 360, y: 180 };

function storyScene(background: Background, measured: typeof SHIP | null = SHIP) {
  const aboardShipCentre = vi.fn(() => measured);
  const scene = {
    galaxies: { isOpen: () => false },
    model: {
      screen: "story",
      state: { flight: null, mode: "earth" },
      storyView: { page: { background } },
    },
    scale: {
      displaySize: { height: 360, width: 720 },
      gameSize: { height: 360, width: 720 },
      zoom: 1,
    },
    specks: [],
    storybook: { aboardShipCentre },
  } as unknown as Parameters<typeof jumpScene>[0];
  return { aboardShipCentre, scene };
}

it("closes a Continue into an aboard page on the title ship's centre", () => {
  const { scene } = storyScene("aboard");
  expect(jumpScene(scene, true, true).center).toEqual(SHIP);
  expect(jumpScene(storyScene("aboardEmergency").scene, true, true).center).toEqual(SHIP);
});

it.each([
  ["another jump into an aboard page", "aboard", false, SHIP],
  ["a Continue into a page with a background", "adaRoom", true, SHIP],
  ["a Continue before the ship has a layout", "aboard", true, null],
] as const)("keeps the view centre for %s", (_name, background, continued, measured) => {
  const { aboardShipCentre, scene } = storyScene(background, measured);
  expect(jumpScene(scene, true, continued).center).toEqual(VIEW_CENTRE);
  if (!continued || background !== "aboard") {
    expect(aboardShipCentre).not.toHaveBeenCalled();
  }
});
