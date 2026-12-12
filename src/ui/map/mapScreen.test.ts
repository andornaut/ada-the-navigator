import { existsSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import type { MapSymbol } from "../../data/destinations.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { UNLISTED_COLOURS } from "../../data/uiColours.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import type { MapPlace } from "../../model/map.ts";
import { MAP_COLORS, MAP_SYMBOL } from "./layout/mapScreen.ts";
import {
  chipFace,
  chipGlyph,
  createMapShipMarker,
  MAP_SCREEN_STYLE,
  mapDistance,
  mapScreenLabels,
  placeLines,
  placeName,
  trackedIndicatorShape,
  travelState,
  UNKNOWN_SIGNAL,
} from "./mapScreen.ts";

// Gameplay's player copy, with its line wrapping undone, and the quests document as written.
const LABELS = mapScreenLabels(CONTENT.labels);
const ADA = { x: 0, y: 0 };
const place = (symbol: MapSymbol, change: Partial<MapPlace> = {}): MapPlace => ({
  id: symbol,
  identified: true,
  job: false,
  kind: "destination",
  label: symbol,
  objective: false,
  symbol,
  travel: false,
  x: 400,
  y: 0,
  ...change,
});

describe("explored places and posted leads on the map", () => {
  it("shows an unknown place as the ? with its distance alone: no name, kind or Travel", () => {
    const unknown = place("growers", { identified: false, label: "" });
    expect(chipGlyph(unknown)).toBe("map-unknown");
    expect(existsSync(new URL(`../../../public${uiIconUrl("map-unknown")}`, import.meta.url))).toBe(
      true,
    );
    expect(placeLines(LABELS, ADA, null, GALAXY_SIDE, unknown)).toEqual(["4K km"]);
    expect(placeName(unknown)).toBe(UNKNOWN_SIGNAL);
    expect(placeName(place("growers"))).toBe("growers");
    // A task tint shows on the unknown face as on its edge marker.
    expect(chipFace({ ...unknown, taskCategory: "story" })).toBe(TASK_COLORS.story);
  });

  it("draws a posted lead's badge above its chip and ring, never pressable, in forced colours", () => {
    expect(MAP_SYMBOL.lead).toMatchObject({ offset: { x: 9, y: -9 }, rim: 1, size: 12 });
    // Its reach stays inside the chip's 19 keep-clear.
    expect(Math.hypot(9, 9) + 6).toBeCloseTo(18.73, 2);
    expect(MAP_SCREEN_STYLE).toContain("url('/art/ui/icons/map-lead-badge.svg')");
    expect(
      existsSync(new URL("../../../public/art/ui/icons/map-lead-badge.svg", import.meta.url)),
    ).toBe(true);
    const badge = /\.ada-map-screen \.ada-map-lead\{([^}]*)\}/u.exec(MAP_SCREEN_STYLE)![1]!;
    expect(badge).toContain("pointer-events:none");
    expect(badge).toContain("z-index:1");
    expect(MAP_SCREEN_STYLE).toContain("background:ButtonText");
    expect(MAP_SCREEN_STYLE).toMatch(/\.ada-map-lead::before[^}]*background:ButtonFace/u);
  });

  it("fills the tracked indicator in its track's face over the ink and lavender strokes", () => {
    for (const [face, fill] of [
      ["story", TASK_COLORS.story],
      ["job", TASK_COLORS.job],
      ["project", TASK_COLORS.project],
      ["manual", MAP_COLORS.ink],
    ] as const) {
      expect(trackedIndicatorShape(face).layers).toEqual([
        { color: MAP_COLORS.ink, fill: "none", width: MAP_SYMBOL.objective.ink },
        { color: MAP_COLORS.objective, fill: "none", width: MAP_SYMBOL.objective.stroke },
        { color: "none", fill, width: 0 },
      ]);
    }
    expect(trackedIndicatorShape("story").path).toBe("M0 -23 L6 -41 L-6 -41 Z");
  });

  it("fills a selected chip and its outer band with the shared selection colour", () => {
    const selected = /\.ada-map-places \.ada-map-place\[aria-pressed="true"\]\{([^}]*)\}/u.exec(
      MAP_SCREEN_STYLE,
    )![1]!;
    expect(selected).toContain(`--map-selection-face:${UNLISTED_COLOURS.mapSelection}`);
    expect(selected).toContain(`--map-selection-edge:${MAP_COLORS.ink}`);
    expect(selected).toContain("color:var(--map-selection-edge)");
    expect(selected).toContain("box-shadow:var(--map-chip-edge)");
  });

  it("presses a Map tool disc to the shared pressed face under a white glyph", () => {
    const pressed = /\.ada-map-tool-group > \.ada-map-tool:active\{([^}]*)\}/u.exec(
      MAP_SCREEN_STYLE,
    )![1]!;
    expect(pressed).toContain("--map-tool-face:#3a4466");
    expect(pressed).toContain("color:#ffffff");
  });
});

it("labels refused map rows with what to do", () => {
  const labels = mapScreenLabels(CONTENT.labels);
  expect(labels.travelUnavailable).toBe("Get clear of the fight first");
  expect(labels.towTravel).toBe("Tow the craft to safety first");
  expect(labels.carryTravel).toBe("Deliver your cargo first");
  expect(CONTENT.labels.galaxyLockedAction).toBe("Progress the story to unlock");
});

describe("map distances", () => {
  it("uses the active side and the nearest wrapped image in the Local Map type line", () => {
    expect(mapDistance(LABELS, 90_000)).toBe("1,000K km");
    expect(mapDistance(LABELS, Math.hypot(90_000, 90_000))).toBe("1,414K km");
    expect(placeLines(LABELS, ADA, null, 2_000, place("station", { x: 1_000 }))).toEqual([
      "Station · 1,000K km",
    ]);
    const from = { x: 89_990, y: 0 };
    const station = place("station", { x: -89_990 });
    expect(placeLines(LABELS, from, null, GALAXY_SIDE, station)).toEqual(["Station · 222 km"]);
    expect(placeLines(LABELS, from, null, GALAXY_SIDE, { ...station, identified: false })).toEqual([
      "222 km",
    ]);
  });

  it("rounds kilometers and thousands half up, and groups thousands with commas", () => {
    // With this side, one world unit is one kilometer.
    const at = (km: number) => mapDistance(LABELS, km, 2_000_000);
    expect(
      [0, 119.5, 950, 999.4, 999.5, 1_000, 1_499, 1_500, 4_404, 999_499, 999_500, 1_400_000].map(
        at,
      ),
    ).toEqual([
      "0 km",
      "120 km",
      "950 km",
      "999 km",
      "1K km",
      "1K km",
      "1K km",
      "2K km",
      "4K km",
      "999K km",
      "1,000K km",
      "1,400K km",
    ]);
  });
});

describe("map place type lines", () => {
  it("follow the type line with the job line on the held job's target only", () => {
    const target = place("station", { job: true, x: 0, y: 12000 });
    expect(placeLines(LABELS, ADA, "Deliver a seed pod", GALAXY_SIDE, target)).toEqual([
      "Station · 133K km",
      "Job: Deliver a seed pod",
    ]);
    expect(placeLines(LABELS, ADA, "Deliver a seed pod", GALAXY_SIDE, place("station"))).toEqual([
      "Station · 4K km",
    ]);
    // A job's own spot is named by the job: it has no type line and no second job line.
    const spot = place("job", { job: true, kind: "job", label: "Find a lost toolbox" });
    expect(placeLines(LABELS, ADA, "Find a lost toolbox", GALAXY_SIDE, spot)).toEqual([]);
  });

  it("labels a pending lead and an optional boss without replacing the place name", () => {
    const lead = place("station", { pendingJobLead: true });
    expect(placeLines(LABELS, ADA, null, GALAXY_SIDE, lead)).toEqual(["Station · 4K km", "Jobs"]);
    expect(chipFace(lead)).toBe("#feae34");
    expect(
      placeLines(LABELS, ADA, "Deliver a seed pod", GALAXY_SIDE, { ...lead, job: true }),
    ).toEqual(["Station · 4K km", "Job: Deliver a seed pod · Jobs"]);
    expect(
      placeLines(
        LABELS,
        ADA,
        null,
        GALAXY_SIDE,
        place("destination", { label: "Crossbow", optionalEncounter: true }),
      ),
    ).toEqual(["Story place · 4K km", "Optional encounter: Crossbow"]);
  });
});

describe("map screen place panel", () => {
  it("offers Travel when the map grants it, with danger, towing, then carrying taking precedence", () => {
    expect(travelState(false, false, false, null)).toEqual({ offered: false, reason: null });
    expect(travelState(false, false, false, { travel: true })).toEqual({
      offered: true,
      reason: null,
    });
    expect(travelState(true, true, false, { travel: true })).toEqual({
      offered: true,
      reason: "danger",
    });
    expect(travelState(false, true, false, { travel: true })).toEqual({
      offered: true,
      reason: "towing",
    });
    // Carrying a job item refuses as towing does, after danger and towing.
    expect(travelState(false, false, true, { travel: true })).toEqual({
      offered: true,
      reason: "carrying",
    });
    expect(travelState(false, true, true, { travel: true })).toEqual({
      offered: true,
      reason: "towing",
    });
    expect(travelState(false, false, true, { travel: false })).toEqual({
      offered: false,
      reason: null,
    });
  });

  it("keeps an eligible nearby offer visible after all higher-priority travel reasons", () => {
    const place = { tooClose: true, travel: true };
    expect(travelState(false, false, false, place)).toEqual({ offered: true, reason: "nearby" });
    expect(travelState(true, true, true, place).reason).toBe("danger");
    expect(travelState(false, true, true, place).reason).toBe("towing");
    expect(travelState(false, false, true, place).reason).toBe("carrying");
    expect(travelState(false, false, false, { ...place, travel: false })).toEqual({
      offered: false,
      reason: null,
    });
  });

  it("sizes the panel to its contents and keeps Travel on its own unbroken row", () => {
    const panel = MAP_SCREEN_STYLE.match(/\.ada-map-panel\{([^}]*width:max-content[^}]*)\}/u)?.[1];
    expect(panel).toContain("width:max-content");
    expect(panel).not.toContain("min-width:");
    expect(panel).not.toContain("max-width");
    expect(MAP_SCREEN_STYLE).toMatch(/\.ada-map-row\{[^}]*display:grid/u);
    expect(MAP_SCREEN_STYLE).toMatch(/\.ada-map-row \.ada-button\{[^}]*white-space:nowrap/u);
  });
});

const shipSource = (heading: number) => `data:image/svg+xml,fixture-${heading}`;

interface Load {
  frame: HTMLImageElement;
  reject: () => void;
  resolve: () => void;
  url: string;
}

/** Lets pending decode callbacks run. */
const settle = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 0);
  });

/** A decode stand-in: each request is one pending load, settled by the test. */
function decoder(loads: Load[]) {
  return (url: string) =>
    new Promise<HTMLImageElement>((yes, no) => {
      const frame = {} as HTMLImageElement;
      loads.push({ frame, reject: () => no(new Error(url)), resolve: () => yes(frame), url });
    });
}

it("decodes only requested canonical headings and retains a ready ship while the next frame loads", async () => {
  const element = {
    className: "",
    dataset: {} as Record<string, string>,
    replaceChildren: vi.fn(),
    setAttribute: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => element });
  const loads: Load[] = [];
  try {
    const marker = createMapShipMarker(shipSource, decoder(loads));
    expect(loads).toHaveLength(0);
    marker.setFacing({ x: 1, y: 0 });
    loads[0]!.resolve();
    await settle();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[0]!.frame);
    const before = element.replaceChildren.mock.calls.length;
    marker.setFacing({ x: 0, y: 1 });
    expect(element.replaceChildren).toHaveBeenCalledTimes(before);
    loads[1]!.resolve();
    await settle();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: -1, y: 0 });
    loads[2]!.reject();
    await settle();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: 1, y: 1 });
    marker.setFacing({ x: 0, y: 1 });
    loads[3]!.resolve();
    await settle();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    // A failed heading is requested again when Ada faces it next.
    marker.setFacing({ x: -1, y: 0 });
    expect(loads).toHaveLength(5);
    marker.setFacing({ x: 0, y: -1 });
    expect(loads).toHaveLength(6);
    expect(loads.map(({ url }) => url)).toEqual([0, 16, 32, 8, 32, 48].map(shipSource));
    expect([0, 1, 3].every((i) => loads[i]!.frame.alt === "" && !loads[i]!.frame.draggable)).toBe(
      true,
    );
    marker.dispose();
    loads[5]!.resolve();
    await settle();
    expect(element.replaceChildren).toHaveBeenLastCalledWith();
    marker.setFacing({ x: 1, y: -1 });
    expect(loads).toHaveLength(6);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("deduplicates pending and ready headings and never displays stale initial completions", async () => {
  const element = {
    className: "",
    dataset: {} as Record<string, string>,
    replaceChildren: vi.fn(),
    setAttribute: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => element });
  const loads: Load[] = [];
  try {
    const marker = createMapShipMarker(shipSource, decoder(loads));
    marker.setFacing({ x: 0, y: 1 });
    marker.setFacing({ x: 0, y: 1 });
    expect(loads).toHaveLength(1);
    marker.setFacing({ x: 1, y: 0 });
    loads[0]!.resolve();
    await settle();
    expect(element.replaceChildren).not.toHaveBeenCalled();
    loads[1]!.resolve();
    await settle();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: 0, y: 1 });
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[0]!.frame);
    expect(loads).toHaveLength(2);
    marker.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
