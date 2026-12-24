import { expect, it, vi } from "vitest";

import { aheadGalaxy } from "./sceneAhead.ts";

vi.mock("./sceneAssets.ts", () => ({ loadGalaxyAhead: vi.fn(), travelPieces: vi.fn() }));
vi.mock("./sceneBackdrop.ts", () => ({ prepareArrival: vi.fn() }));

const PAGE = { hidden: false, saveData: false };
const HOME = {
  continueFlightGalaxy: 3,
  galaxyMapSelection: null,
  galaxyMapStays: false,
  isUnlocked: (galaxy: number) => galaxy < 5,
  routeFlight: null,
  screen: "start",
};
const MAP = { ...HOME, continueFlightGalaxy: undefined, galaxyMapSelection: 2, screen: "selector" };
const ahead = (model: object, scene = {}, page = {}) =>
  aheadGalaxy({ jumping: false, model, settingsOpen: false, ...scene } as never, {
    ...PAGE,
    ...page,
  });

it("takes the galaxy Continue opens at Home, or the galaxy map's selection", () => {
  expect(ahead(HOME)).toBe(3);
  expect(ahead(MAP)).toBe(2);
  // The map opened in flight shows over the Paused card.
  expect(ahead({ ...MAP, screen: "space" }, { settingsOpen: true })).toBe(2);
});

it.each([
  ["a new game", { ...HOME, continueFlightGalaxy: undefined }, {}, {}],
  ["Settings over Home", HOME, { settingsOpen: true }, {}],
  ["a jump", HOME, { jumping: true }, {}],
  ["a hidden page", HOME, {}, { hidden: true }],
  ["a browser that saves data", MAP, {}, { saveData: true }],
  ["a locked galaxy", { ...MAP, galaxyMapSelection: 5 }, {}, {}],
  ["the galaxy Ada flies in", { ...MAP, galaxyMapStays: true }, {}, {}],
  ["the map's unlock flight", { ...MAP, routeFlight: {} }, {}, {}],
])("loads nothing ahead for %s", (_name, model, scene, page) => {
  expect(ahead(model, scene, page)).toBeNull();
});
