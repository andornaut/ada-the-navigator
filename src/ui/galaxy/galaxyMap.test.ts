import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { UNLISTED_COLOURS } from "../../data/uiColours.ts";
import { GALAXY_MAP_STYLE } from "./galaxyMap.ts";

it("ties the filled state cues to the marker labels and retains the unlock pulse", () => {
  for (const position of ["1", "2", "3", "4", "5", "6", "earth"]) {
    for (const state of ["[data-selected]", "[data-ui-pressed]"]) {
      expect(GALAXY_MAP_STYLE).toContain(
        `[data-position="${position}"]${state}) > [data-route-label="${position}"]`,
      );
    }
    expect(GALAXY_MAP_STYLE).not.toContain(
      `[data-position="${position}"]:active) > [data-route-label="${position}"]`,
    );
  }
  expect(GALAXY_MAP_STYLE).not.toContain(".ada-route-ring");
  expect(GALAXY_MAP_STYLE).not.toContain(".ada-route-frame");
  expect(GALAXY_MAP_STYLE).toContain(".ada-route-pulse{");
  expect(GALAXY_MAP_STYLE).toContain(`--route-selection-face:${UNLISTED_COLOURS.mapSelection}`);
  const disc = GALAXY_MAP_STYLE.match(
    /\.ada-route-marker\[data-selected\] > \.ada-route-disc\{([^}]+)\}/u,
  )?.[1];
  expect(disc).toContain(
    "background-image:linear-gradient(var(--route-selection-face),var(--route-selection-face))",
  );
  expect(disc).not.toMatch(/width|height|box-shadow/u);
  expect(disc).toContain("border-color:var(--route-selection-face)");
  expect(GALAXY_MAP_STYLE).toMatch(
    /\.ada-route-marker\[data-selected\] > \.ada-route-backing\{\s*background:var\(--route-selection-face\)\s*\}/u,
  );
  // Earth shares the selection ring but keeps the same globe in both states.
  expect(GALAXY_MAP_STYLE).toMatch(
    /\.ada-route-marker\[data-earth\] > \.ada-route-disc::before\{[^}]*inset:0;/u,
  );
  expect(GALAXY_MAP_STYLE).not.toMatch(
    /\.ada-route-marker(?:\[data-earth\]\[data-selected\]|\[data-selected\]\[data-earth\]) > \.ada-route-disc::before/u,
  );
  // A pressed label pill takes the shared pressed face under a white label.
  expect(GALAXY_MAP_STYLE).toMatch(
    /\[data-route-label="earth"\]\{\s*background-color:#3a4466;\s*color:#ffffff\s*\}/u,
  );
});

it("rings a focused marker's backing and keeps the forced-colour selection, press and ring", () => {
  // Focus changes no label colour: the ring around the backing is its cue (art/controls.md).
  // The route actions are Kit buttons: the Kit draws their ring.
  expect(GALAXY_MAP_STYLE).not.toContain(".ada-route-action.ui-standard-button:focus-visible");
  expect(GALAXY_MAP_STYLE).not.toContain(":focus-visible) > [data-route-label=");
  expect(GALAXY_MAP_STYLE).not.toContain("--route-selection-reach");
  // The chart's forced-colours block, the first after the label pill's rule.
  const forced = GALAXY_MAP_STYLE.slice(
    GALAXY_MAP_STYLE.indexOf(
      "@media (forced-colors:active)",
      GALAXY_MAP_STYLE.indexOf(".ada-route-label{"),
    ),
  );
  // Each forced-colours rule for the selector, its declarations without whitespace, in order.
  const rules = (selector: string) =>
    forced
      .split(`${selector}{`)
      .slice(1)
      .map((rest) => rest.split("}")[0]!.replace(/\s+/gu, ""));
  // The selected label pill, then the pressed one.
  expect(rules('[data-route-label="earth"]')).toEqual([
    "forced-color-adjust:none;background-color:SelectedItem;color:SelectedItemText",
    "forced-color-adjust:none;background-color:ButtonText;color:ButtonFace",
  ]);
  expect(rules(".ada-route-marker:focus-visible > .ada-route-backing::after")).toEqual([
    "outline-color:Highlight;box-shadow:none",
  ]);
  expect(rules(".ada-route-marker[data-selected] > .ada-route-disc")).toEqual([
    "color:SelectedItemText",
  ]);
  const selection = rules(".ada-route-marker[data-selected]");
  expect(selection).toEqual(["--route-selection-face:SelectedItem"]);
});

// The destination actions as the scene reads them from content.
const labels = {
  jumpEarth: CONTENT.labels.galaxyJumpEarth,
  jumpTo: CONTENT.labels.galaxyJumpTo,
  lockedAction: CONTENT.labels.galaxyLockedAction,
  lockedHomeAction: CONTENT.labels.galaxyLockedHomeAction,
  stayEarth: CONTENT.labels.galaxyStayEarth,
  stayIn: CONTENT.labels.galaxyStayIn,
};

it("names the selected destination and preserves current-location actions", async () => {
  const { destinationAction } = await import("./galaxyMap.ts");
  const galaxies = [
    { name: "Sunflower", unlocked: true },
  ] as unknown as import("./galaxyMap.ts").GalaxyMapView["galaxies"];
  const view = {
    earthFirst: false,
    flight: null,
    galaxies,
    panel: 1,
    ship: 1,
    stay: false,
  } as const;
  expect(destinationAction(labels, true, view)).toBe("Jump to Earth");
  expect(destinationAction(labels, false, view)).toBe("Jump to Sunflower");
  expect(destinationAction(labels, false, { ...view, stay: true })).toBe("Stay in Sunflower");
  expect(destinationAction(labels, true, { ...view, atEarth: true })).toBe("Stay on Earth");
  expect(destinationAction(labels, true, { ...view, stay: true })).toBe("Jump to Earth");
  expect(
    destinationAction(labels, false, { ...view, galaxies: [{ ...galaxies[0]!, unlocked: false }] }),
  ).toBe("Progress the story to unlock");
  expect(
    destinationAction(labels, false, {
      ...view,
      galaxies: [{ ...galaxies[0]!, opensAfterHome: true, unlocked: false }],
    }),
  ).toBe(CONTENT.labels.galaxyLockedHomeAction);
  expect(CONTENT.labels.galaxyEarthDescription).toBe(
    "Ada’s life on Earth. Time here stands still while she’s aboard the ship.",
  );
  expect(CONTENT.labels.galaxyEarthKicker).toBe("Home");
  expect(CONTENT.labels.galaxyEarthTitle).toBe("Earth");
});

it.each(["Sunflower", "Phantom"])(
  "does not name locked %s in either Jump or Stay state",
  async (name) => {
    const { destinationAction } = await import("./galaxyMap.ts");
    for (const stay of [false, true]) {
      const galaxies = [
        { name, unlocked: false },
      ] as unknown as import("./galaxyMap.ts").GalaxyMapView["galaxies"];
      const result = destinationAction(labels, false, {
        earthFirst: false,
        flight: null,
        galaxies,
        panel: 1,
        ship: 1,
        stay,
      });
      expect(result).toBe("Progress the story to unlock");
      expect(result).not.toContain(name);
    }
  },
);
