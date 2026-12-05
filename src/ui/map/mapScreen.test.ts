import { existsSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import type { MapSymbol } from "../../data/destinations.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import type { MapPlace } from "../../model/map.ts";
import { MAP_SYMBOL } from "./layout/mapScreen.ts";
import {
  chipFace,
  chipGlyph,
  createMapShipMarker,
  MAP_SCREEN_STYLE,
  mapDistance,
  mapScreenLabels,
  placeLines,
  placeName,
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
    expect(placeLines(LABELS, ADA, null, unknown)).toEqual([mapDistance(LABELS, 400)]);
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
});

describe("map distances", () => {
  it("read light-years of 1000 world units: one decimal below 10, whole from 10", () => {
    // In world units, so each boundary is exact.
    const at = (units: number) => mapDistance(LABELS, units);
    expect(at(400)).toBe("0.4 light-years");
    expect(at(940)).toBe("0.9 light-years");
    expect(at(950)).toBe("1 light-year");
    expect(at(1000)).toBe("1 light-year");
    expect(at(1050)).toBe("1.1 light-years");
    expect(at(9940)).toBe("9.9 light-years");
    expect(at(9950)).toBe("10 light-years");
    expect(at(10000)).toBe("10 light-years");
    expect(at(12400)).toBe("12 light-years");
    expect(at(1_000_000)).toBe("1,000 light-years");
  });
});

describe("map place type lines", () => {
  it("follow the type line with the job line on the held job's target only", () => {
    const target = place("station", { job: true, x: 0, y: 12000 });
    expect(placeLines(LABELS, ADA, "Deliver a seed pod", target)).toEqual([
      "Station · 12 light-years",
      "Job: Deliver a seed pod",
    ]);
    expect(placeLines(LABELS, ADA, "Deliver a seed pod", place("station"))).toEqual([
      "Station · 0.4 light-years",
    ]);
    // A job's own spot is named by the job: it has no type line and no second job line.
    const spot = place("job", { job: true, kind: "job", label: "Find a lost toolbox" });
    expect(placeLines(LABELS, ADA, "Find a lost toolbox", spot)).toEqual([]);
  });

  it("labels a pending lead and an optional boss without replacing the place name", () => {
    const lead = place("station", { pendingJobLead: true });
    expect(placeLines(LABELS, ADA, null, lead)).toEqual([
      "Station · 0.4 light-years",
      "Jobs & Projects",
    ]);
    expect(chipFace(lead)).toBe("#feae34");
    expect(placeLines(LABELS, ADA, "Deliver a seed pod", { ...lead, job: true })).toEqual([
      "Station · 0.4 light-years",
      "Job: Deliver a seed pod · Jobs & Projects",
    ]);
    expect(
      placeLines(
        LABELS,
        ADA,
        null,
        place("destination", { label: "Crossbow", optionalEncounter: true }),
      ),
    ).toEqual(["Story place · 0.4 light-years", "Optional encounter: Crossbow"]);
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

it("decodes only requested canonical headings and retains a ready ship while the next frame loads", async () => {
  const element = {
    className: "",
    dataset: {} as Record<string, string>,
    replaceChildren: vi.fn(),
    setAttribute: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => element });
  const loads: { frame: HTMLImageElement; resolve: () => void; reject: () => void }[] = [];
  try {
    const marker = createMapShipMarker(shipSource, () => {
      let resolve!: () => void;
      let reject!: () => void;
      const ready = new Promise<void>((yes, no) => {
        resolve = yes;
        reject = no;
      });
      const frame = { decode: () => ready } as HTMLImageElement;
      loads.push({ frame, reject, resolve });
      return frame;
    });
    expect(loads).toHaveLength(0);
    marker.setFacing({ x: 1, y: 0 });
    loads[0]!.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[0]!.frame);
    const before = element.replaceChildren.mock.calls.length;
    marker.setFacing({ x: 0, y: 1 });
    expect(element.replaceChildren).toHaveBeenCalledTimes(before);
    loads[1]!.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: -1, y: 0 });
    loads[2]!.reject();
    await Promise.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: 1, y: 1 });
    marker.setFacing({ x: 0, y: 1 });
    loads[3]!.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: 0, y: -1 });
    expect(loads).toHaveLength(5);
    expect(loads.map(({ frame }) => frame.src)).toEqual([0, 16, 32, 8, 48].map(shipSource));
    expect(
      loads.every(({ frame }) => frame.loading === "eager" && frame.alt === "" && !frame.draggable),
    ).toBe(true);
    marker.dispose();
    loads[4]!.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).toHaveBeenLastCalledWith();
    marker.setFacing({ x: 1, y: -1 });
    expect(loads).toHaveLength(5);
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
  const loads: {
    frame: HTMLImageElement;
    decode: ReturnType<typeof vi.fn>;
    resolve: () => void;
  }[] = [];
  try {
    const marker = createMapShipMarker(shipSource, () => {
      let resolve!: () => void;
      const promise = new Promise<void>((yes) => {
        resolve = yes;
      });
      const decode = vi.fn(() => promise);
      const frame = { decode } as unknown as HTMLImageElement;
      loads.push({ decode, frame, resolve });
      return frame;
    });
    marker.setFacing({ x: 0, y: 1 });
    marker.setFacing({ x: 0, y: 1 });
    expect(loads).toHaveLength(1);
    expect(loads[0]!.decode).toHaveBeenCalledOnce();
    marker.setFacing({ x: 1, y: 0 });
    loads[0]!.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).not.toHaveBeenCalled();
    loads[1]!.resolve();
    await Promise.resolve();
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[1]!.frame);
    marker.setFacing({ x: 0, y: 1 });
    expect(element.replaceChildren).toHaveBeenLastCalledWith(loads[0]!.frame);
    expect(loads).toHaveLength(2);
    marker.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
