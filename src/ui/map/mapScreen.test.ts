import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import type { MapSymbol } from "../../data/destinations.ts";
import { GALAXY_LANDMARK_KINDS } from "../../data/jobs.ts";
import { TASK_COLORS } from "../../data/taskCategories.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import type { MapPlace } from "../../model/map.ts";
import { units } from "../layout/core/css.ts";
import { MAP_COLORS, MAP_GLYPHS, MAP_SYMBOL, MAP_THREAT_FACE } from "./layout/mapScreen.ts";
import {
  chipFace,
  chipGlyph,
  createMapShipMarker,
  emptyPanelHeight,
  MAP_SCREEN_STYLE,
  mapDistance,
  mapScreenLabels,
  objectiveIndicatorShape,
  panelHeight,
  placeLines,
  placeName,
  travelState,
  UNKNOWN_SIGNAL,
} from "./mapScreen.ts";

// Gameplay's player copy, with its line wrapping undone, and the quests document as written.
const COPY = readFileSync(new URL("../../../gameplay/player-copy.md", import.meta.url), "utf8")
  .replace(/\s+/gu, " ")
  .trim();
const QUESTS = readFileSync(new URL("../../../gameplay/quests.md", import.meta.url), "utf8");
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

  it("faces each chip in its task tint, a lead issuer's job tint, a hostile station's threat", () => {
    expect(chipFace(place("growers"))).toBe(TASK_COLORS.generic);
    expect(chipFace(place("station", { pendingJobLead: true }))).toBe(TASK_COLORS.job);
    expect(chipFace(place("station", { pendingJobLead: true, taskCategory: "story" }))).toBe(
      TASK_COLORS.story,
    );
    expect(chipFace({ job: true, symbol: "hostileStation" })).toBe(MAP_THREAT_FACE);
    expect(MAP_SCREEN_STYLE).not.toContain("--map-glyph-size");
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

  it("draws the repeat badge upper left, the lead badge's mirror, in its own colours", () => {
    expect(MAP_SYMBOL.repeat).toMatchObject({ offset: { x: -9, y: -9 }, rim: 1, size: 12 });
    expect(
      existsSync(new URL("../../../public/art/ui/icons/map-repeat-badge.svg", import.meta.url)),
    ).toBe(true);
    const rule = (kind: string) =>
      new RegExp(`\\.ada-map-screen \\.ada-map-${kind}\\{([^}]*)\\}`, "u").exec(
        MAP_SCREEN_STYLE,
      )![1]!;
    const repeat = rule("repeat");
    expect(repeat).toContain(`left:calc(50% + ${units(-15)})`);
    expect(repeat).toContain(`top:calc(50% + ${units(-15)})`);
    expect(rule("lead")).toContain(`left:calc(50% + ${units(3)})`);
    expect(repeat).toContain("url('/art/ui/icons/map-repeat-badge.svg')");
    expect(repeat).toContain("z-index:1");
    expect(repeat).toContain("pointer-events:none");
    // Forced colours: a ButtonText disc, ButtonFace rim and arrow, in every chip state.
    expect(MAP_SCREEN_STYLE).toMatch(
      /\.ada-map-repeat::before\{[^}]*background:ButtonFace;[^}]*icon-repeat-12/u,
    );
    expect(MAP_SCREEN_STYLE).toMatch(/\.ada-map-row :is\(\.ada-map-lead,\.ada-map-repeat\)/u);
  });
});

describe("the objective indicator and the discovery cache", () => {
  it("draws one ink triangle in a lavender rim pointing at the chip, with no circle", () => {
    const shape = objectiveIndicatorShape();
    // Tip 23 above the chip centre, base corners 6 either side 41 above it.
    expect(shape.path).toBe("M0 -23 L6 -41 L-6 -41 Z");
    expect(shape.viewBox).toBe("-9 -44 18 23");
    expect(MAP_COLORS.objective.toLowerCase()).toBe("#c4afcc");
    expect(MAP_COLORS.ink.toLowerCase()).toBe("#181425");
    expect(shape.layers).toEqual([
      { color: MAP_COLORS.ink, fill: "none", width: 4 },
      { color: MAP_COLORS.objective, fill: "none", width: 2 },
      { color: "none", fill: MAP_COLORS.ink, width: 0 },
    ]);
  });

  it("names a seen cache Stardust cache with its Cache type line, and an unseen one ?", () => {
    const seen = place("stardust", { kind: "cache", label: "Stardust cache" });
    expect(chipGlyph(seen)).toBe("map-stardust");
    expect(placeLines(LABELS, ADA, null, seen)).toEqual([
      LABELS.typeLine
        .replace("{type}", LABELS.types.cache)
        .replace("{distance}", mapDistance(LABELS, 400)),
    ]);
    expect(LABELS.types.cache).toBe("Cache");
    const unseen = place("stardust", { identified: false, kind: "cache", label: "" });
    expect(chipGlyph(unseen)).toBe("map-unknown");
    expect(placeName(unseen)).toBe(UNKNOWN_SIGNAL);
    expect(placeLines(LABELS, ADA, null, unseen)).toEqual([mapDistance(LABELS, 400)]);
  });
});

describe("map screen strings", () => {
  it("use the player copy's tool labels, type names, type line and distances", () => {
    expect(COPY).toContain(
      `Map tools, accessible labels: ${LABELS.centerOnAda}; ${LABELS.zoomIn}; ${LABELS.zoomOut}.`,
    );
    expect([LABELS.centerOnAda, LABELS.zoomIn, LABELS.zoomOut]).toEqual([
      "Center on Ada",
      "Zoom in",
      "Zoom out",
    ]);
    const { beacon, cache, holodisk, nebula, outpost, station, story, wreck } = LABELS.types;
    expect(COPY).toContain(
      `a line naming its kind: ${station}, ${outpost}, ${story} (other story destinations, ` +
        `such as the whale and its family; the mining hub is a ${station}), ` +
        `${holodisk}, ${nebula}, ${wreck}, ${beacon}, the galaxy's own landmark kinds ` +
        `([Landmarks](quests.md#landmarks)) or ${cache}, then " · " and the distance ` +
        "from Ada.",
    );
    expect(COPY).toContain(`A discovery cache's name is ${CONTENT.labels.mapStardustCache}.`);
    expect(LABELS.typeLine).toBe("{type} · {distance}");
    expect(COPY).toContain(`the job's "${LABELS.jobObjective}" line follows.`);
    expect(COPY).toContain(`("${LABELS.distance.replace("{distance}", "0.4")}")`);
    expect(COPY).toContain(`("${LABELS.distance.replace("{distance}", "12")}")`);
    expect(COPY).toContain(`and "${LABELS.distanceOne}" when it rounds to 1.`);
    // The towing reason is the quests document's towTravel string.
    const row = QUESTS.split("\n").find((line) => line.startsWith("| `towTravel`"));
    expect(row?.split("|")[2]?.trim()).toBe(LABELS.towTravel);
  });

  it("documents the Local Map actions and the shared Quests list copy", () => {
    expect(LABELS.galaxies).toBe("Galaxies");
    expect(COPY).toContain(
      `Local map: Map; {percent}% mapped; Travel here; ${LABELS.galaxies}; ${LABELS.quests}.`,
    );
    expect(COPY).toContain(
      `Quests list: ${LABELS.quests}; ${LABELS.questsStoryHeading}; ${LABELS.questsJobsHeading}; ` +
        `and, when there is nothing to list, ${LABELS.questsEmpty}`,
    );
  });

  it("give every label a string", () => {
    const { types, ...flat } = LABELS;
    for (const [key, value] of Object.entries({ ...flat, ...types })) {
      expect(value, key).not.toBe("");
    }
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
  it("name each place type with its distance from Ada", () => {
    const lines = (symbol: MapSymbol) => placeLines(LABELS, ADA, null, place(symbol));
    expect(lines("station")).toEqual(["Station · 0.4 light-years"]);
    for (const outpost of ["growers", "workshop", "salvagers"] as const) {
      expect(lines(outpost)).toEqual(["Outpost · 0.4 light-years"]);
    }
    expect(lines("destination")).toEqual(["Story place · 0.4 light-years"]);
    expect(lines("holodisk")).toEqual(["Holodisk · 0.4 light-years"]);
    expect(lines("nebula")).toEqual(["Nebula · 0.4 light-years"]);
    expect(lines("wreck")).toEqual(["Wreck · 0.4 light-years"]);
    expect(lines("beacon")).toEqual(["Beacon · 0.4 light-years"]);
  });

  it("name each galaxy's own landmark kinds and draw Art's glyph on their generic chip", () => {
    // gameplay/quests.md "Landmarks": each galaxy's two kind names, in its keys' order.
    const rows = QUESTS.split("Each galaxy's own landmark kinds use these four canonical names")[1]!
      .split("\n\n")[1]!
      .split("\n")
      .slice(2)
      .map((line) => line.split("|").map((cell) => cell.trim()));
    expect(rows).toHaveLength(12);
    const galaxies = ["Sunflower", "Cartwheel", "Whirlpool", "Needle", "Andromeda", "Phantom"];
    const named = Object.entries(GALAXY_LANDMARK_KINDS).flatMap(([galaxy, own]) => {
      const names = rows.filter((row) => row[1] === galaxies[Number(galaxy) - 1]);
      return own.map((kind, index) => [kind, names[index]![2]!] as const);
    });
    for (const [kind, name] of named) {
      const shown = place(kind);
      expect(placeLines(LABELS, ADA, null, shown), kind).toEqual([`${name} · 0.4 light-years`]);
      const glyph = `map-${kind.replace(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;
      expect(MAP_GLYPHS[kind]).toBe(glyph);
      expect(chipGlyph(shown)).toBe(glyph);
      expect(uiIconUrl(glyph)).toBe(`/art/ui/icons/icons-20x20.svg#${glyph}`);
      // The task-tint rule: generic until a survey targets it, then the job face.
      expect(chipFace(shown)).toBe(TASK_COLORS.generic);
      expect(chipFace({ ...shown, job: true })).toBe(TASK_COLORS.job);
    }
  });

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
  it("offers Travel here only for destinations and stations, refused in danger, towing, then carrying", () => {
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

  it("gives the danger reason for every selection and none, and towing only beside Travel here", () => {
    expect(travelState(true, false, false, null)).toEqual({ offered: false, reason: "danger" });
    expect(travelState(true, true, false, { travel: false })).toEqual({
      offered: false,
      reason: "danger",
    });
    expect(travelState(false, true, false, { travel: false })).toEqual({
      offered: false,
      reason: null,
    });
    expect(travelState(false, true, false, null)).toEqual({ offered: false, reason: null });
  });

  it("centres the danger line under the empty note when the map has no places", () => {
    const rule = MAP_SCREEN_STYLE.match(
      /\.ada-controls \.ada-map-empty:not\(\[hidden\]\) ~ \.ada-map-reason\{([^}]+)\}/u,
    )?.[1];
    expect(rule).toContain("text-align:center");
  });

  it("holds the reason alone in 52, or after the empty note in 80", () => {
    expect(panelHeight(true, 0)).toBe(52);
    expect(emptyPanelHeight(true)).toBe(80);
    expect(emptyPanelHeight(false)).toBe(52);
  });

  it("is 80 high, or 108 with the reason line, and 100 with a third text line", () => {
    expect(panelHeight(false)).toBe(80);
    expect(panelHeight(true)).toBe(108);
    expect(panelHeight(false, 1)).toBe(80);
    expect(panelHeight(false, 3)).toBe(100);
    expect(panelHeight(true, 3)).toBe(128);
    expect(panelHeight(false, 2, true)).toBe(136);
    expect(panelHeight(true, 3, true)).toBe(184);
  });

  it("marks every held job on the orange face: a target keeps its glyph, a job's spot its type's", () => {
    // The inline face identifies the job and remains the base for the state tints.
    expect(chipFace(place("station", { job: true }))).toBe("#feae34");
    expect(chipFace(place("job", { job: true, kind: "job" }))).toBe("#feae34");
    expect(chipFace(place("station"))).toBe(TASK_COLORS.generic);
    expect(MAP_SCREEN_STYLE).not.toMatch(/\[data-job\]\{[^}]*--face/u);
    expect(chipGlyph(place("station", { job: true }))).toBe(MAP_GLYPHS.station);
    expect(chipGlyph(place("job", { job: true, kind: "job" }))).toBe("map-job");
    expect(existsSync(new URL(`../../../public${uiIconUrl("map-job")}`, import.meta.url))).toBe(
      true,
    );
    for (const type of ["survey", "delivery", "rescue", "hunt"] as const) {
      expect(chipGlyph(place("job", { job: true, jobType: type, kind: "job" }))).toBe(
        `map-job-${type}`,
      );
      expect(
        existsSync(new URL(`../../../public${uiIconUrl(`map-job-${type}`)}`, import.meta.url)),
      ).toBe(true);
    }
    expect(MAP_SCREEN_STYLE).not.toContain("rotate(45deg)");
    const ringSelectors = [
      ...MAP_SCREEN_STYLE.matchAll(/([^{}]*\.ada-map-place[^{}]*::after)\{([^}]*)\}/gu),
    ];
    expect(ringSelectors).toHaveLength(1);
    const [, selected, ring] = ringSelectors[0]!;
    expect(selected).toContain('.ada-map-places .ada-map-place[aria-pressed="true"]');
    expect(ring).toContain("var(--map-selection-band,#65c9bf)");
    expect(ring).toContain("pointer-events:none");
    // The ring's box is the chip's 28 disc: the band and fringe spread outward from its ink edge,
    // with no inset fringe between band and face (art/map.md).
    expect(ring).toContain(`width:${units(MAP_SYMBOL.chip)}`);
    // Laid out at the chip's origin without a transform, so ring and chip snap alike.
    expect(ring).toMatch(/left:0;\s*top:0;/u);
    expect(ring).not.toContain("transform");
    expect(ring).toContain(`0 0 0 ${units(MAP_SYMBOL.ring.band)} var(--map-selection-band`);
    expect(ring).toContain(
      `0 0 0 ${units(MAP_SYMBOL.ring.band + MAP_SYMBOL.ring.fringe)} var(--map-selection-fringe`,
    );
    expect(ring).not.toContain("inset");
    expect(MAP_SCREEN_STYLE).toMatch(
      /\.ada-map-place:focus-visible\{\s*outline:none;[^}]+background:color-mix/u,
    );
    expect(MAP_SCREEN_STYLE).toMatch(/\.ada-map-place\[aria-pressed="true"\]\{\s*z-index:2\s*\}/u);
    expect(MAP_SCREEN_STYLE).toContain("var(--map-place-rim,#181425)");
    expect(MAP_SCREEN_STYLE).toContain("--map-place-rim:ButtonText;");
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

it("reads approved quest labels without supplying new player copy", () => {
  const approved = {
    questExplore: "Explore to locate",
    questFrom: "From",
    questLocate: "Show on map",
    questOutcome: "Outcome",
    questReward: "Reward",
    questTo: "To",
    questsJobsHeading: "Station jobs",
    questsStoryHeading: "Story quests",
  };
  expect(mapScreenLabels({ ...CONTENT.labels, ...approved })).toMatchObject(approved);
});

it("uses existing pagination copy without adding quest-specific player strings", () => {
  expect(LABELS.previous).toBe(CONTENT.labels.previous);
  expect(LABELS.next).toBe(CONTENT.labels.next);
  expect(LABELS.page).toBe(CONTENT.labels.achievementsPage);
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

it("requests the canonical path for every actual heading without prefetching its neighbors", async () => {
  const element = {
    className: "",
    dataset: {} as Record<string, string>,
    replaceChildren: vi.fn(),
    setAttribute: vi.fn(),
  };
  vi.stubGlobal("document", { createElement: () => element });
  const frames: HTMLImageElement[] = [];
  try {
    const marker = createMapShipMarker(shipSource, () => {
      const frame = { decode: vi.fn(() => Promise.resolve()) } as unknown as HTMLImageElement;
      frames.push(frame);
      return frame;
    });
    expect(frames).toHaveLength(0);
    for (let heading = 0; heading < 64; heading++) {
      const angle = (heading * Math.PI * 2) / 64;
      marker.setFacing({ x: Math.cos(angle), y: Math.sin(angle) });
      // Observe each decoded heading before requesting the next one.
      // eslint-disable-next-line no-await-in-loop
      await Promise.resolve();
      expect(frames).toHaveLength(heading + 1);
      expect(frames[heading]!.src).toBe(shipSource(heading));
      expect(element.dataset.heading).toBe(String(heading));
    }
    marker.setFacing({ x: 1, y: -1e-10 });
    expect(element.dataset.heading).toBe("0");
    expect(frames).toHaveLength(64);
    marker.dispose();
  } finally {
    vi.unstubAllGlobals();
  }
});
