import { describe, expect, it, vi } from "vitest";

import { galaxyMapBackOpen } from "../sceneUi.ts";

vi.mock("phaser", () => ({ Scale: { Events: {} }, Scenes: { Events: {} } }));

describe("Menu ancestry on the actual galaxy-map caller", () => {
  it.each([
    { covered: false, visible: true },
    { covered: true, visible: true },
    { covered: false, visible: false },
  ])(
    "only handles Back for a visible, uncovered Galaxy Map ($visible, $covered)",
    ({ covered, visible }) => {
      const scene = {
        controls: { navigationCovered: () => covered },
        galaxies: { isVisible: () => visible },
        model: { galaxyMapShownInFlight: true },
        settingsOpen: true,
      };
      const read = () =>
        galaxyMapBackOpen(scene as unknown as Parameters<typeof galaxyMapBackOpen>[0]);
      expect(read()).toBe(visible && !covered);
      expect(scene.model.galaxyMapShownInFlight).toBe(true);
    },
  );
});
