import { existsSync } from "node:fs";

import { cssHex } from "@andornaut/game-kit/runtime/colour";
import { type Rect, rectsOverlap } from "@andornaut/game-kit/runtime/rect";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { foregroundEdge, LIGHT_FIELD, lightGalaxy, readLightGalaxies } from "../art/index.ts";
import { galaxyPalettes, readGalaxyFields, readSpacePalette } from "../art/spacePalette.ts";
import { EDGE_MARKERS } from "../data/edgeMarkers.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { SPACING } from "../data/layout.ts";
import { TASK_COLORS, type TaskCategory } from "../data/taskCategories.ts";
import { COLOURS } from "../data/uiColours.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import type { PennyMarker } from "../model/pennyMarkers.ts";
import { ART_MANIFEST, publicJson } from "../testing/publicArt.ts";
import { fixtureActionRoot } from "./actions/actionRoot.fixture.ts";
import { adaActions } from "./actions/index.ts";
import { units } from "./layout/core/css.ts";
import { badgeExtent, chipBadgeExtent, PENNY_MARKER, teardropPath } from "./layout/pennyMarkers.ts";
import { layoutTargetMarkers } from "./layout/targetMarkers.ts";
import {
  chipFace,
  chipGlyph,
  MAP_COLORS,
  MAP_SYMBOL,
  MAP_THREAT_FACE,
  MAP_THREAT_OUTLINE,
} from "./map/index.ts";
import {
  createPennyMarkerLayer,
  layoutTrackedLabels,
  PENNY_MARKERS_STYLE,
  pennyFace,
  pennyGlyph,
  pennyMarkerInkExtent,
} from "./pennyMarkers.ts";
import { SETTINGS_STYLE } from "./settings/settings.ts";
let viewUnit = 1;
/** The symbol whose fixture glyph is 24 and so protrudes from its 24 badge's 1 border. */
let protruding: string | undefined;
beforeEach(() => {
  viewUnit = 1;
  protruding = undefined;
  vi.stubGlobal("devicePixelRatio", 1);
  vi.stubGlobal("getComputedStyle", () => ({
    getPropertyValue: (key: string) => (key === "--ui-unit" ? String(viewUnit) : "0px"),
  }));
});
afterEach(() => vi.unstubAllGlobals());
const marker: PennyMarker = {
  category: "discovery",
  id: "a",
  identified: false,
  known: false,
  symbol: "wreck",
  x: 1450,
  y: 0,
};
describe("Penny's existing marker art", () => {
  it("draws a hostile station as a threat-red badge with its Map glyph, not a threat disc", () => {
    const hostile = { ...marker, identified: true, symbol: "hostileStation" } as const;
    expect(pennyGlyph(hostile)).toBe(uiIconUrl("map-hostile-station"));
    expect(pennyGlyph({ ...hostile, identified: false })).toBe(uiIconUrl("map-unknown"));
    // The field's threat red, the same red as the Map chip's.
    expect(pennyFace(hostile, "#e4574e")).toBe("#e4574e");
    expect(chipFace({ ...hostile, job: false }).toLowerCase()).toBe("#e4574e");
    expect(MAP_THREAT_FACE.toLowerCase()).toBe("#e4574e");
    expect(PENNY_MARKERS_STYLE).not.toContain('data-threat="hostileStation"');
    expect(pennyMarkerInkExtent(hostile)).toEqual(badgeExtent(0));
  });
  it.each([
    ["storyBoss", TASK_COLORS.story],
    ["optionalBoss", COLOURS.stardustTick],
  ] as const)(
    "draws %s as an 18 px red disc inside its ring, ? until identified",
    (symbol, ring) => {
      const known = { ...marker, identified: true, symbol } as const;
      expect(pennyMarkerInkExtent(known)).toEqual({ height: 18, width: 18 });
      expect(pennyFace(known, "#e4574e")).toBe("#e4574e");
      expect(pennyGlyph(known)).toBeNull();
      expect(pennyGlyph({ ...known, identified: false })).toBe(uiIconUrl("map-unknown"));
      // One rule for both fields: ink, the ring, then ink.
      const outline = PENNY_MARKERS_STYLE.split(
        `.ada-penny-marker[data-threat="${symbol}"][data-light="true"]{z-index:1;`,
      )[1]!.split("}")[0]!;
      expect(outline.match(/#[0-9a-f]{6}/giu)).toEqual([COLOURS.ink, ring, COLOURS.ink]);
    },
  );
  it("shares each target's Map chip glyph, the ? until it is identified", () => {
    expect(pennyGlyph(marker)).toBe(uiIconUrl("map-unknown"));
    for (const [symbol, glyph] of [
      ["station", "map-station"],
      ["destination", "map-destination"],
      ["wreck", "map-wreck"],
      ["nebula", "map-nebula"],
      ["growers", "map-growers"],
    ] as const) {
      expect(pennyGlyph({ ...marker, identified: true, symbol })).toBe(uiIconUrl(glyph));
      expect(uiIconUrl(chipGlyph({ identified: true, symbol })!)).toBe(uiIconUrl(glyph));
      expect(pennyGlyph({ ...marker, identified: false, symbol })).toBe(uiIconUrl("map-unknown"));
      expect(existsSync(new URL(`../../public${uiIconUrl(glyph)}`, import.meta.url))).toBe(true);
    }
    const job: PennyMarker = { ...marker, category: "objective", symbol: "job" };
    expect(pennyGlyph({ ...job, identified: true })).toBe(uiIconUrl("map-job"));
    expect(pennyGlyph(job)).toBe(uiIconUrl("map-unknown"));
    expect(pennyGlyph({ ...job, identified: true, jobType: "search" })).toBe(
      uiIconUrl("map-job-hunt"),
    );
    expect(pennyGlyph({ ...job, jobType: "search" })).toBe(uiIconUrl("map-unknown"));
    // The font atlas's ? is retired for the shared map-unknown glyph.
    expect(PENNY_MARKERS_STYLE).not.toContain("font-body.png");
  });
  it("tints a badge as its Map chip: task tint, a lead issuer's job tint, a hostile station's threat", () => {
    for (const taskCategory of Object.keys(TASK_COLORS) as TaskCategory[]) {
      for (const identified of [false, true]) {
        expect(pennyFace({ ...marker, identified, taskCategory }, "#123456")).toBe(
          chipFace({ job: false, symbol: "wreck", taskCategory }),
        );
      }
    }
    expect(pennyFace(marker, "#123456")).toBe(TASK_COLORS.generic);
  });
  it("measures a badge as its 28 disc plus the pointer's apex 20 along the bearing", () => {
    expect(PENNY_MARKER.size).toBe(MAP_SYMBOL.chip);
    expect(PENNY_MARKER.size).toBe(28);
    expect(PENNY_MARKER.pointer.apex).toBe(20);
    expect(PENNY_MARKER.pointer.faceApex).toBeCloseTo(18.571, 3);
    for (const symbol of ["wreck", "station", "destination"] as const) {
      for (const identified of [false, true]) {
        expect(pennyMarkerInkExtent({ ...marker, identified, symbol })).toEqual({
          height: 28,
          offset: { x: 3, y: 0 },
          width: 34,
        });
      }
    }
    // Down: 14 above the centre, 20 below it.
    const down = badgeExtent(Math.PI / 2);
    expect(down.height).toBeCloseTo(34);
    expect(down.offset.y).toBeCloseTo(3);
    // On a diagonal the apex at 20 cos 45 = 14.14 just passes the disc's 14.
    const diagonal = badgeExtent(Math.PI / 4);
    expect(diagonal.width).toBeCloseTo(14 + 20 * Math.SQRT1_2);
    // Per bearing the centre sits max(14, 20 cos a) in from a side edge.
    for (const angle of [0, 0.3, 0.8, 1.2, Math.PI / 2]) {
      const extent = badgeExtent(angle);
      expect(extent.width / 2 + extent.offset.x).toBeCloseTo(Math.max(14, 20 * Math.cos(angle)));
    }
    // The sides of each teardrop are tangent to its disc: the apex angle is 2 acos(r / apex).
    expect((2 * Math.acos(14 / 20) * 180) / Math.PI).toBeCloseTo(91.15, 1);
    expect(teardropPath(14, 20)).toMatch(/^M20 0L/u);
    // A threat disc's outline, ink or white, rings it on every field.
    const outline = 2 * LIGHT_FIELD.markerOutline;
    expect(pennyMarkerInkExtent({ ...marker, identified: true, symbol: "enemy" })).toEqual({
      height: 6 + outline,
      width: 6 + outline,
    });
    for (const symbol of ["guard", "heavy"] as const) {
      expect(pennyMarkerInkExtent({ ...marker, identified: true, symbol })).toEqual({
        height: 12 + outline,
        width: 12 + outline,
      });
    }
  });
});

describe("tracked labels at the viewport edge", () => {
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const label = (id: string, edge: "top" | "right" | "bottom" | "left", x: number, y: number) => ({
    at: { x, y },
    edge,
    extent: { height: 28, width: 28 },
    id,
    size: { height: 24, width: 80 },
  });

  it("mirrors horizontally on top and bottom and vertically on the sides at the actual midpoint", () => {
    const position = (entry: ReturnType<typeof label>) =>
      layoutTrackedLabels(area, 4, [entry]).get(entry.id);
    expect(position(label("top-left", "top", 120, 16))).toMatchObject({ x: 138, y: 4 });
    expect(position(label("bottom-right", "bottom", 650, 344))).toMatchObject({ x: 552, y: 332 });
    expect(position(label("top-centre", "top", 360, 16))).toMatchObject({ x: 378, y: 4 });
    expect(position(label("right-high", "right", 704, 179))).toMatchObject({ x: 640, y: 197 });
    expect(position(label("left-low", "left", 16, 181))).toMatchObject({ x: 0, y: 139 });
    expect(position(label("right-centre", "right", 704, 180))).toMatchObject({ x: 640, y: 198 });
    const nearlyCentred = position(label("projection-noise", "left", 16, 180 + 1e-10));
    expect(nearlyCentred?.y).toBeCloseTo(198);
  });

  it("mirrors colliding pairs outward on their edge and resolves tied positions by ID", () => {
    const entries = [
      label("right", "top", 390, 16),
      label("left", "top", 330, 16),
      label("higher", "left", 16, 140),
      label("lower", "left", 16, 220),
    ];
    const placed = layoutTrackedLabels(area, 4, entries);
    expect(placed.get("left")).toMatchObject({ x: 232 });
    expect(placed.get("right")).toMatchObject({ x: 408 });
    expect(placed.get("higher")).toMatchObject({ y: 98 });
    expect(placed.get("lower")).toMatchObject({ y: 238 });
    expect([...layoutTrackedLabels(area, 4, [...entries].reverse())]).toEqual([...placed]);
    const ties = layoutTrackedLabels(area, 4, [
      label("b", "bottom", 360, 344),
      label("a", "bottom", 360, 344),
    ]);
    expect(ties.get("a")).toMatchObject({ x: 262 });
    expect(ties.get("b")).toMatchObject({ x: 378 });
  });

  it("clears Shield by flipping a bottom label or sliding it along the band", () => {
    const shield = [{ height: 28, width: 216, x: 252, y: 320 }];
    const place = (x: number, markers: readonly Rect[] = []) =>
      layoutTrackedLabels(area, 4, [label("iris", "bottom", x, 344)], shield, markers).get("iris");

    expect(place(530)).toMatchObject({ x: 548, y: 332 });
    expect(place(360)).toMatchObject({ x: 468, y: 332 });
    expect(place(360, [{ height: 28, width: 20, x: 475, y: 330 }])).toMatchObject({
      x: 172,
      y: 332,
    });
    expect(place(650)).toMatchObject({ x: 552, y: 332 });
  });

  it("keeps the previous label position when Shield leaves no full-width space", () => {
    const shield = [{ height: 28, width: 620, x: 50, y: 320 }];
    expect(
      layoutTrackedLabels(area, 4, [label("iris", "bottom", 360, 344)], shield).get("iris"),
    ).toMatchObject({ x: 378, y: 332 });
  });

  describe.each([
    {
      area: { height: 341.2, width: 671.6, x: 55.5, y: 0 },
      row: [
        { height: 31, width: 240, x: 271, y: 12 },
        { height: 52.5, width: 52.5, x: 46.2, y: 2.2 },
        { height: 28, width: 102.7, x: 106.7, y: 14.5 },
        { height: 48, width: 48, x: 685.5, y: 4.5 },
      ],
      view: "874x402 with insets",
    },
    {
      area,
      row: [
        { height: 31, width: 240, x: 240, y: 12 },
        { height: 52.5, width: 52.5, x: 2.3, y: 2.3 },
        { height: 28, width: 102.7, x: 62.8, y: 14.5 },
        { height: 48, width: 48, x: 667.5, y: 4.5 },
      ],
      view: "720x360",
    },
  ])("in a boss fight at $view", ({ area: safe, row }) => {
    const widths = [80, 160, 300];
    const clear = (box: Rect) => row.every((other) => !rectsOverlap(box, other));

    it("keeps an edge label of any width clear of the top row", () => {
      const right = safe.x + safe.width - 16;
      const entries = [
        ...Array.from({ length: 41 }, (_, step) =>
          label("top", "top", safe.x + 16 + (step * (safe.width - 32)) / 40, 16),
        ),
        ...Array.from({ length: 21 }, (_, step) => [
          label("left", "left", safe.x + 16, 16 + step * 15),
          label("right", "right", right, 16 + step * 15),
        ]).flat(),
      ];
      for (const width of widths) {
        for (const entry of entries) {
          const size = { height: 24, width };
          const box = layoutTrackedLabels(safe, 4, [{ ...entry, size }], [], [], row).get(entry.id);
          expect(box, `${entry.id} ${entry.at.x},${entry.at.y}`).toBeDefined();
          expect(clear({ ...size, ...box! }), `${entry.id} ${entry.at.x},${entry.at.y}`).toBe(true);
        }
      }
    });
  });

  it("moves no label that the boss row leaves clear", () => {
    const row = [{ height: 31, width: 240, x: 240, y: 12 }];
    const entry = label("low", "right", 704, 200);
    expect(layoutTrackedLabels(area, 4, [entry], [], [], row)).toEqual(
      layoutTrackedLabels(area, 4, [entry]),
    );
  });

  it("flips directly around another edge's label or hides when neither side fits", () => {
    const placed = layoutTrackedLabels(area, 4, [
      label("top", "top", 20, 24),
      { ...label("left", "left", 15, 15), size: { height: 24, width: 320 } },
      label("flip", "top", 380, 30),
      label("right", "right", 716, 260),
      label("bottom", "bottom", 530, 357),
      { ...label("oversize", "top", 360, 16), size: { height: 24, width: 721 } },
    ]);
    expect(placed.get("left")).toMatchObject({ x: 0, y: 33 });
    expect(placed.get("flip")).toMatchObject({ x: 398, y: 18 });
    expect(placed.has("top")).toBe(false);
    expect(placed.get("right")).toMatchObject({ x: 640, y: 218 });
    expect(placed.get("bottom")).toMatchObject({ x: 432, y: 336 });
    expect(placed.has("oversize")).toBe(false);
  });
});
class ElementFixture extends EventTarget {
  readonly ownerDocument: Document | undefined;
  constructor(
    ownerDocument: Document = { defaultView: { getComputedStyle } } as unknown as Document,
  ) {
    super();
    this.ownerDocument = ownerDocument;
  }
  get outerHTML(): string {
    return "<button>";
  }
  connected = false;
  disabled = false;
  hidden = false;
  get isConnected(): boolean {
    return this.connected || this.parent?.isConnected === true;
  }
  get parentElement() {
    return this.parent;
  }
  matches(selector: string): boolean {
    return selector === ":disabled"
      ? this.disabled
      : selector.includes("button") && this.attributes.get("type") === "button";
  }
  closest(selector: string): ElementFixture | null {
    return selector.includes("[hidden]") && this.hidden
      ? this
      : (this.parent?.closest(selector) ?? null);
  }
  contains(node: ElementFixture): boolean {
    return node === this || (node.parent !== null && this.contains(node.parent));
  }
  querySelectorAll() {
    return [];
  }
  complete = true;
  naturalWidth = 24;
  naturalHeight = 24;
  onload: (() => void) | null = null;
  src = "";
  width = 24;
  height = 24;
  get firstElementChild() {
    return this.children[0];
  }
  getBoundingClientRect(): DOMRect {
    const number = (value: string) => Number(value.match(/-?\d+(?:\.\d+)?/u)?.[0] ?? 0);
    let x = number(this.style.left),
      y = number(this.style.top),
      width = 24 * viewUnit,
      height = width;
    if (this.className === "ada-penny-marker") {
      // A badge's box is its 28 disc; a threat disc's is the disc.
      width = height = 28 * viewUnit;
      if (this.dataset.threat === "enemy") {
        width = height = 6 * viewUnit;
      }
      if (["guard", "heavy", "optionalBoss", "storyBoss"].includes(this.dataset.threat!)) {
        width = height = 12 * viewUnit;
      }
    }
    if (this.className === "ada-penny-markers") {
      width = 720 * viewUnit;
      height = 360 * viewUnit;
    }
    if (this.className === "ada-penny-glyph" && this.parent) {
      const body = this.parent.getBoundingClientRect();
      width = (this.parent.dataset.symbol === protruding ? 24 : 20) * viewUnit;
      height = width;
      const border =
        this.parent.dataset.identified === "true" &&
        ["enemy", "guard", "heavy", "hostileStation"].includes(this.parent.dataset.symbol!)
          ? 0
          : Math.max(1, Math.floor(viewUnit));
      x = body.x + border + Math.max(0, (body.width - 2 * border - width) / 2);
      y = body.y + border + Math.max(0, (body.height - 2 * border - height) / 2);
    }
    return {
      bottom: y + height,
      height,
      left: x,
      right: x + width,
      top: y,
      width,
      x,
      y,
    } as DOMRect;
  }
  getContext() {
    return {
      drawImage: () => {},
      getImageData: () => {
        const data = new Uint8ClampedArray(this.width * this.height * 4);
        for (let y = 4; y < Math.min(20, this.height); y++) {
          for (let x = 0; x < this.width; x++) {
            data[(y * this.width + x) * 4 + 3] = 255;
          }
        }
        return { data };
      },
    };
  }
  pulses = 0;
  cancelledPulses = 0;
  textContent = "";
  animate() {
    this.pulses++;
    return { cancel: () => this.cancelledPulses++ };
  }
  children: ElementFixture[] = [];
  className = "";
  readonly classList = {
    add: (...names: string[]) => {
      this.className = [...this.className.split(" ").filter(Boolean), ...names].join(" ");
    },
    remove() {},
  };
  dataset: Record<string, string> = {};
  parent: ElementFixture | null = null;
  style = {
    left: "",
    removeProperty: (key: string) => this.properties.delete(key),
    setProperty: (key: string, value: string) => this.properties.set(key, value),
    top: "",
    transform: "",
  };
  properties = new Map<string, string>();
  attributes = new Map<string, string>();
  get lastElementChild() {
    return this.children.at(-1);
  }
  append(...children: ElementFixture[]) {
    for (const child of children) {
      child.parent = this;
      this.children.push(child);
    }
  }
  replaceChildren(...children: ElementFixture[]) {
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...children);
  }
  getAttribute(key: string) {
    return this.attributes.get(key) ?? null;
  }
  setAttribute(key: string, value: string) {
    this.attributes.set(key, value);
  }
  removeAttribute(key: string) {
    this.attributes.delete(key);
  }
  toggleAttribute(key: string, force: boolean) {
    if (force) {
      this.setAttribute(key, "");
    } else {
      this.removeAttribute(key);
    }
  }
  set type(value: string) {
    this.setAttribute("type", value);
  }
  remove() {
    if (this.parent) {
      this.parent.children = this.parent.children.filter((entry) => entry !== this);
      this.parent = null;
    }
  }
}
function interactiveMarkerLayer(
  actions: NonNullable<Parameters<typeof createPennyMarkerLayer>[2]>,
) {
  const doc: Document = {
    createElement: () => new ElementFixture(doc),
    createElementNS: () => new ElementFixture(doc),
    defaultView: {
      HTMLElement: ElementFixture,
      Node: ElementFixture,
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      getComputedStyle,
      performance: { now: () => Date.now() },
      setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
    },
  } as unknown as Document;
  const root = fixtureActionRoot(new ElementFixture(doc));
  root.connected = true;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement, actions);
  return { layer: root.children[0]!, root, ui };
}

it("binds a marker before publication and rolls back a failed append", () => {
  const { layer, root, ui } = interactiveMarkerLayer({ available: () => true, open() {} });
  const actions = adaActions(root as unknown as HTMLElement);
  const append = layer.append.bind(layer);
  let original: HTMLElement | undefined;
  const failure = vi.spyOn(layer, "append").mockImplementationOnce((node) => {
    original = node as unknown as HTMLElement;
    actions.assertBound(original);
    append(node);
    throw new Error("Marker append failed");
  });
  const player = { x: 0, y: 0 };
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const shown = vi.fn();
  const style = { color: "white", light: false, markerShown: shown };
  expect(() => ui.place(player, area, style, [marker])).toThrow("Marker append failed");
  expect(shown).not.toHaveBeenCalled();
  expect(layer.children).toEqual([]);
  expect(() => actions.assertBound(original!)).toThrow("has no action binding");
  failure.mockRestore();
  ui.place(player, area, style, [marker]);
  expect(shown).toHaveBeenCalledExactlyOnceWith(marker);
  expect(layer.children).toHaveLength(1);
  actions.assertBound(layer.children[0] as unknown as HTMLElement);
  ui.destroy();
});

it.each([undefined, "Tracked station"])(
  "keeps a same-ID Use marker bound with label %s",
  (trackedLabel) => {
    const open = vi.fn();
    const { layer, ui } = interactiveMarkerLayer({ available: () => true, open });
    const area = { height: 360, width: 720, x: 0, y: 0 };
    const player = { x: 0, y: 0 };
    const target = {
      ...marker,
      identified: true,
      onScreen: true,
      ...(trackedLabel ? { trackedLabel } : {}),
      x: 25,
      y: 0,
    };
    ui.place(player, area, undefined, [target]);
    const node = layer.children[0]!;
    const before = { left: node.style.left, top: node.style.top };
    const name = node.getAttribute("aria-label");
    const pill = node.children[4];
    ui.place(
      player,
      area,
      {
        color: "black",
        light: false,
        useCallout: {
          bounds: { height: 34, width: 28, x: 372, y: 140 },
          id: target.id,
          label: "Dock",
        },
      },
      [target],
    );
    expect(layer.children).toEqual([node]);
    expect(node.getAttribute("data-use-callout")).not.toBeNull();
    // The in-world Use icon is named by the Use action, not the target.
    expect(node.getAttribute("aria-label")).toBe("Dock");
    expect([node.style.left, node.style.top]).toEqual(["372px", "140px"]);
    expect(node.style).toMatchObject({ height: "34px", width: "28px" });
    expect(node.children[4]).toBe(pill);
    if (pill) {
      expect(parseFloat(node.style.top) + parseFloat(pill.style.top)).toBe(
        parseFloat(before.top) - SPACING.rowGap,
      );
      expect(parseFloat(node.style.left) + parseFloat(pill.style.left)).toBe(
        parseFloat(before.left) + PENNY_MARKER.size / 2,
      );
      expect(pill.children[1]?.textContent).toBe(trackedLabel);
    }
    node.dispatchEvent(new Event("click"));
    expect(open).toHaveBeenCalledExactlyOnceWith(target, node);
    ui.place(player, area, undefined, [target]);
    expect(node.getAttribute("data-use-callout")).toBeNull();
    expect(node.getAttribute("aria-label")).toBe(name);
    expect(node.style).toMatchObject(before);
    expect(pill?.style.top ?? "").toBe("");
    ui.destroy();
  },
);

it.each([undefined, { height: 34, width: 28, x: 346, y: 30 }])(
  "lowers an on-screen place's label beside its marker under the boss row with callout %j",
  (bounds) => {
    const { layer, ui } = interactiveMarkerLayer({ available: () => true, open() {} });
    const area = { height: 360, width: 720, x: 0, y: 0 };
    const target = {
      ...marker,
      identified: true,
      onScreen: true,
      trackedLabel: "Disk",
      x: -120,
      y: -120,
    };
    const useCallout = bounds && { bounds, id: target.id, label: "Talk" };
    const place = (bossRow: readonly Rect[]) => {
      ui.place({ x: 0, y: 0 }, area, { bossRow, color: "black", light: false, useCallout }, [
        target,
      ]);
      const node = layer.children[0]!;
      const { style } = node.children[4]!;
      return {
        left: parseFloat(node.style.left) + parseFloat(style.left),
        top: parseFloat(node.style.top) + parseFloat(style.top),
      };
    };
    const above = place([]);
    // The bar ends at 43; the marker and the callout end at 374.
    expect(place([{ height: 31, width: 240, x: 240, y: 12 }])).toEqual({ left: 378, top: 47 });
    expect(layer.children[0]!.children[4]!.dataset.world).toBeUndefined();
    expect(place([])).toEqual(above);
    ui.destroy();
  },
);

it("binds unknown standalone callout artwork once and retires its action when hidden", () => {
  const open = vi.fn();
  const { layer, ui } = interactiveMarkerLayer({ available: () => true, open });
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const player = { x: 0, y: 0 };
  const target = { ...marker, identified: false, onScreen: true, useCalloutOnly: true as const };
  const style = {
    color: "black",
    light: false,
    useCallout: { bounds: { height: 34, width: 28, x: 0, y: 0 }, id: target.id, label: "Use" },
  };
  ui.place(player, area, style, [target]);
  expect(layer.children).toHaveLength(1);
  const button = layer.children[0]!;
  expect(button.getAttribute("aria-label")).toBe("Use");
  expect(button.dataset.target).toBeUndefined();
  expect(button.style).toMatchObject({ height: "34px", left: "0px", top: "0px", width: "28px" });
  button.dispatchEvent(new Event("click"));
  expect(open).toHaveBeenCalledExactlyOnceWith(target, button);
  ui.place(player, area, undefined, [target]);
  expect(layer.children).toHaveLength(0);
  button.dispatchEvent(new Event("click"));
  expect(open).toHaveBeenCalledTimes(1);
  ui.destroy();
});

it("omits a POI button and its label while the artwork reaches the top", () => {
  const open = vi.fn();
  const shown = vi.fn();
  const { layer, root, ui } = interactiveMarkerLayer({ available: () => true, open });
  const target = {
    ...marker,
    identified: true,
    onScreen: true,
    symbol: "seedCloud",
    trackedLabel: "Petal Seed Trail Acorn",
    x: -10,
    y: -10,
  } as const;
  const place = (artTop: number) =>
    ui.place(
      { x: 0, y: 0 },
      { height: 360, width: 720, x: 0, y: 0 },
      {
        artTops: new Map([[target.id, artTop]]),
        color: "white",
        light: false,
        markerShown: shown,
      },
      [target],
    );
  place(100);
  const button = layer.children[0]!;
  const held = adaActions(root as unknown as HTMLElement).resolveHold(button);
  expect(held?.available()).toBe(true);
  place(10);
  expect(button.hidden).toBe(true);
  expect(PENNY_MARKERS_STYLE).toContain(".ada-penny-marker[hidden]{display:none}");
  expect(button.children).toHaveLength(4);
  expect(shown).toHaveBeenCalledTimes(1);
  expect(held?.available() ?? false).toBe(false);
  button.dispatchEvent(new Event("click"));
  held?.activate();
  expect(open).not.toHaveBeenCalled();
  place(100);
  expect(layer.children).toEqual([button]);
  expect(button.hidden).toBe(false);
  button.dispatchEvent(new Event("click"));
  expect(open).toHaveBeenCalledExactlyOnceWith(target, button);
  ui.destroy();
});

it("activates the latest marker once and gates hidden, unavailable, and removed entries", () => {
  const open = vi.fn();
  let available = true;
  const { layer, root, ui } = interactiveMarkerLayer({ available: () => available, open });
  const place = (markers: readonly PennyMarker[]) =>
    ui.place({ x: 0, y: 0 }, { height: 360, width: 720, x: 0, y: 0 }, undefined, markers);
  place([marker]);
  const button = layer.children[0]!;
  // The pointer's SVG, the glyph, the two chip badges, then the pointer over them.
  expect(button.children).toHaveLength(4);
  expect(button.children[1]!.className).toBe("ada-penny-glyph");
  const held = adaActions(root as unknown as HTMLElement).resolveHold(button);
  expect(held?.rule.holdMs).toBe(500);

  const latest = { ...marker, identified: true };
  place([latest]);
  expect(layer.children).toEqual([button]);
  button.dispatchEvent(new Event("click"));
  expect(open).toHaveBeenCalledExactlyOnceWith(latest, button);
  held?.activate();
  expect(open.mock.calls).toEqual([
    [latest, button],
    [latest, button],
  ]);

  available = false;
  button.dispatchEvent(new Event("click"));
  held?.activate();
  available = true;
  button.hidden = true;
  button.dispatchEvent(new Event("click"));
  held?.activate();
  expect(button.hidden).toBe(true);
  expect(open).toHaveBeenCalledTimes(2);

  button.hidden = false;
  place([]);
  place([marker]);
  expect(layer.children[0]).not.toBe(button);
  expect(held?.available() ?? false).toBe(false);
  held?.activate();
  button.dispatchEvent(new Event("click"));
  expect(open).toHaveBeenCalledTimes(2);
  ui.destroy();
});

it("keeps the same marker node while identifying it and clearing its identity again", () => {
  const root = new ElementFixture();
  const doc = {
    createElement: () => new ElementFixture(),
    createElementNS: () => new ElementFixture(),
  } as unknown as Document;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const target: PennyMarker = { ...marker, id: "workshop", symbol: "destination" };
  ui.place({ x: 0, y: 0 }, area, undefined, [target]);
  const layer = root.children[0]!,
    chip = layer.children[0]!;
  const expectUnknown = () => {
    expect(layer.attributes.get("aria-hidden")).toBe("true");
    expect(layer.children).toEqual([chip]);
    expect(chip.dataset.identified).toBe("false");
    expect(chip.dataset).not.toHaveProperty("target");
    expect(chip.dataset).not.toHaveProperty("symbol");
    expect(chip.properties.get("--glyph")).toBe(`url('${uiIconUrl("map-unknown")}')`);
    expect(chip.attributes.size).toBe(0);
    expect(chip.children[1]?.attributes.size).toBe(0);
  };
  expectUnknown();
  expect(chip.properties.get("--marker-face")).toBe("#ead4aa");
  ui.place({ x: 0, y: 0 }, area, undefined, [{ ...target, taskCategory: "story" }]);
  expectUnknown();
  expect(chip.properties.get("--marker-face")).toBe("#65c9bf");
  ui.place({ x: 0, y: 0 }, area, { color: "#65c9bf", light: true }, [
    { ...target, identified: true },
  ]);
  expect(layer.children).toHaveLength(1);
  expect(layer.children[0]).toBe(chip);
  expect(chip.dataset).toMatchObject({
    identified: "true",
    light: "true",
    symbol: "destination",
    target: "workshop",
  });
  expect(chip.properties.get("--glyph")).toContain(uiIconUrl("map-destination"));
  expect(chip.properties.get("--marker-face")).toBe(TASK_COLORS.generic);
  for (const [category, symbol] of [
    ["station", "station"],
    ["objective", "destination"],
  ] as const) {
    ui.place({ x: 0, y: 0 }, area, undefined, [{ ...target, category, identified: true, symbol }]);
    expect(chip.properties.get("--marker-face")).toBe(TASK_COLORS.generic);
  }
  expect(PENNY_MARKER.size).toBe(28);
  expect(PENNY_MARKERS_STYLE).toContain("border-radius:50%");
  expect(chip.children).toHaveLength(4);
  expect(chip.children[1]!.className).toBe("ada-penny-glyph");
  expect(chip.children[1]!.children).toHaveLength(0);
  ui.place({ x: 0, y: 0 }, area, undefined, [target]);
  expectUnknown();
  ui.place({ x: 0, y: 0 }, area, undefined, []);
  expect(layer.children).toEqual([]);
  ui.destroy();
  expect(root.children).toEqual([]);
});
it("draws the markers, their tracked label and badge under the HUD controls", () => {
  const layer = /\.ada-penny-markers\{[^}]*z-index:(\d+)/u.exec(PENNY_MARKERS_STYLE)![1]!;
  const hud = /\n\.ada-controls\{[^}]*z-index:(\d+)/u.exec(SETTINGS_STYLE)![1]!;
  expect(Number(layer)).toBeLessThan(Number(hud));
  expect(PENNY_MARKERS_STYLE).not.toMatch(/\.ada-penny-tracked[^{]*\{[^}]*z-index/u);
});
describe("enemy marker colour and outline in every galaxy", () => {
  const art = readSpacePalette(publicJson("/art/space-palette.json"))!;
  const galaxies = publicJson(ART_MANIFEST.galaxyFields);
  const palettes = galaxyPalettes(art, readGalaxyFields(galaxies));
  const light = readLightGalaxies(galaxies);
  // The style the scene passes: whether the field is light.
  const styles = GALAXY_NUMBERS.map((galaxy) => {
    const palette = palettes.get(galaxy)!;
    return {
      galaxy,
      style: {
        color: cssHex(palette.pointOfInterest),
        light: lightGalaxy(light, galaxy),
        threat: cssHex(palette.threat),
      },
    };
  });
  const representativeStyles = styles.filter(({ galaxy }) => galaxy === 1 || galaxy === 6);

  function layer() {
    const root = new ElementFixture();
    const doc = {
      createElement: () => new ElementFixture(),
      createElementNS: () => new ElementFixture(),
    } as unknown as Document;
    const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
    return { root, ui };
  }
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const categories = [undefined, ...(Object.keys(TASK_COLORS) as TaskCategory[])];
  const threats = ["enemy", "heavy", "guard", "hostileStation"] as const;
  const discs = ["enemy", "heavy", "guard"] as const;

  it("outlines threat marks in ink on a light field and in white on a dark one", () => {
    expect(styles.map(({ galaxy }) => galaxy)).toEqual([...GALAXY_NUMBERS]);
    for (const { galaxy, style } of styles) {
      expect([galaxy, foregroundEdge(galaxy), style.light]).toEqual([
        galaxy,
        LIGHT_FIELD.ink,
        galaxy !== 6,
      ]);
    }
    // Phantom keeps its dark field: its threat marks take the white outline.
    expect(lightGalaxy(light, 6)).toBe(false);
    expect(MAP_COLORS.ink.toLowerCase()).toBe(cssHex(LIGHT_FIELD.ink));
    expect(MAP_THREAT_OUTLINE).toBe("#ffffff");
    expect(LIGHT_FIELD.markerOutline).toBe(1);
    expect(MAP_SYMBOL.edge).toBe(1);
    // A badge's ink teardrop under its face teardrop, inset by the 1 edge; no light-field outline.
    expect(PENNY_MARKERS_STYLE).toContain(`.ada-penny-edge{fill:${MAP_COLORS.ink}}`);
    expect(PENNY_MARKERS_STYLE).toContain(".ada-penny-face{fill:var(--marker-face)}");
    for (const symbol of discs) {
      expect(PENNY_MARKERS_STYLE).toContain(
        `background:var(--marker-face);\nbox-shadow:0 0 0 ${units(1)} ${MAP_THREAT_OUTLINE}}`,
      );
      expect(PENNY_MARKERS_STYLE).toContain(
        `[data-threat="${symbol}"][data-light="true"]{\nbox-shadow:0 0 0 ${units(1)} ${MAP_COLORS.ink}}`,
      );
    }
    // A hostile station's badge edge and pointer edge turn white on a dark field only.
    expect(PENNY_MARKERS_STYLE).toContain(
      `[data-symbol="hostileStation"]:not([data-light="true"]) .ada-penny-edge{\n    fill:${MAP_THREAT_OUTLINE}}`,
    );
    expect(PENNY_MARKERS_STYLE).not.toContain('[data-threat="hostileStation"]');
    expect(PENNY_MARKERS_STYLE).not.toContain("--marker-edge");
  });
  it.each(representativeStyles)(
    "draws a task-target enemy, heavy, guard and hostile station threat red in galaxy $galaxy",
    ({ style }) => {
      expect(style.threat).toBe("#e4574e");
      const { root, ui } = layer();
      for (const symbol of threats) {
        for (const taskCategory of categories) {
          const target: PennyMarker = {
            ...marker,
            identified: true,
            symbol,
            ...(taskCategory ? { taskCategory } : {}),
          };
          ui.place({ x: 0, y: 0 }, area, style, [target]);
          const node = root.children[0]!.children[0]!;
          expect(node.dataset.symbol).toBe(symbol);
          expect(node.properties.get("--marker-face")).toBe(style.threat);
        }
      }
      ui.destroy();
    },
  );
  it.each(representativeStyles)(
    "keeps an unidentified marker the generic colour unless a story or job targets it, galaxy $galaxy",
    ({ style }) => {
      const { root, ui } = layer();
      for (const symbol of [...threats, "station"] as const) {
        for (const [taskCategory, colour] of [
          [undefined, TASK_COLORS.generic],
          ["generic", TASK_COLORS.generic],
          ["story", TASK_COLORS.story],
          ["job", TASK_COLORS.job],
        ] as const) {
          ui.place({ x: 0, y: 0 }, area, style, [
            { ...marker, symbol, ...(taskCategory ? { taskCategory } : {}) },
          ]);
          const node = root.children[0]!.children[0]!;
          expect(node.dataset.identified).toBe("false");
          expect(node.dataset).not.toHaveProperty("symbol");
          expect(node.properties.get("--marker-face")).toBe(colour);
        }
      }
      ui.destroy();
    },
  );
});
it("renders two coincident IDs at their ray despite the blocking HUD and retains their native nodes", () => {
  const root = new ElementFixture();
  const doc = {
    createElement: () => new ElementFixture(),
    createElementNS: () => new ElementFixture(),
  } as unknown as Document;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const style = { blocked: [area], color: "#65c9bf", light: false };
  const first = { ...marker, id: "a", x: 1336, y: 1336 },
    second = { ...marker, id: "b", x: 2672, y: 2672 };
  ui.place({ x: 0, y: 0 }, area, style, [first, second]);
  const layer = root.children[0]!,
    [a, b] = layer.children;
  expect(layer.children).toHaveLength(2);
  expect(layer.children.map((n) => n.dataset.target)).toEqual([undefined, undefined]);
  // Pointing down, each badge's apex 20 below its centre sits 1 inside the bottom edge.
  for (const node of layer.children) {
    const bounds = node.getBoundingClientRect();
    expect(bounds.x + bounds.width / 2).toBe(360);
    expect(bounds.y + bounds.height / 2).toBe(339);
    expect(node.dataset.crowded).toBe("true");
  }
  ui.place({ x: 0, y: 0 }, area, style, [second, first]);
  expect(layer.children).toEqual([a, b]);
  expect(a!.style.left).toBe(b!.style.left);
  expect(a!.style.top).toBe(b!.style.top);
  ui.place({ x: 0, y: 0 }, area, style, [second]);
  expect(layer.children).toEqual([b]);
  ui.destroy();
});
it("keeps actual displayed centres on cardinal/diagonal rays across unit and DPR resize", () => {
  const root = new ElementFixture();
  const doc = {
    createElement: () => new ElementFixture(),
    createElementNS: () => new ElementFixture(),
  } as unknown as Document;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
  const player = { x: 12000, y: -8000 },
    area = { height: 360, width: 720, x: 0, y: 0 };
  const directions = [
    { screen: { x: 1, y: 0 }, world: { x: 1, y: -1 } },
    { screen: { x: -1, y: 0 }, world: { x: -1, y: 1 } },
    { screen: { x: 0, y: 1 }, world: { x: 1, y: 1 } },
    { screen: { x: 0, y: -1 }, world: { x: -1, y: -1 } },
    { screen: { x: 1, y: 1 }, world: { x: 3, y: 1 } },
    { screen: { x: -1, y: -1 }, world: { x: -3, y: -1 } },
    { screen: { x: 1, y: -1 }, world: { x: -1, y: -3 } },
    { screen: { x: -1, y: 1 }, world: { x: 1, y: 3 } },
  ];
  for (const { dpr, unit } of [
    { dpr: 1, unit: 1 },
    { dpr: 2, unit: 0.5 },
    { dpr: 1, unit: 8 / 9 },
  ]) {
    viewUnit = unit;
    vi.stubGlobal("devicePixelRatio", dpr);
    for (const { screen, world } of directions) {
      const target = { ...marker, x: player.x + world.x * 1000, y: player.y + world.y * 1000 };
      ui.place(player, area, { blocked: [area], color: "#65c9bf", light: false }, [target]);
      const node = root.children[0]!.children[0]!,
        bounds = node.getBoundingClientRect();
      const x = (bounds.x + bounds.width / 2) / unit - 360,
        y = (bounds.y + bounds.height / 2) / unit - 180;
      expect(x * screen.y - y * screen.x).toBeCloseTo(0, 8);
      expect(x * screen.x + y * screen.y).toBeGreaterThan(0);
      expect(node.dataset).not.toHaveProperty("target");
      expect(node.dataset.crowded).toBe("true");
    }
  }
  ui.destroy();
});
it.each([false, true])(
  "places actual caller ink on the perimeter while one ID changes from ? to known and light=%s",
  (light) => {
    const root = new ElementFixture();
    const doc = {
      createElement: () => new ElementFixture(),
      createElementNS: () => new ElementFixture(),
    } as unknown as Document;
    const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
    const area = { height: 360, width: 720, x: 0, y: 0 };
    const style = { color: "#65c9bf", light };
    const target = { ...marker, x: 4000, y: -4000 };
    ui.place({ x: 0, y: 0 }, area, style, [target]);
    const node = root.children[0]!.children[0]!;
    const left = () => Number(node.style.left.match(/-?\d+(?:\.\d+)?/u)?.[0]);
    // A badge's disc box starts 14 before its centre; its pointer's apex reaches 20 past it.
    expect(area.width - left() - 14 - 20).toBe(EDGE_MARKERS.gap);
    expect(node.dataset.identified).toBe("false");
    for (const symbol of [
      "enemy",
      "guard",
      "heavy",
      "hostileStation",
      "optionalBoss",
      "station",
      "storyBoss",
    ] as const) {
      const known = { ...target, identified: true, symbol };
      ui.place({ x: 0, y: 0 }, area, style, [known]);
      expect(root.children[0]!.children[0]).toBe(node);
      const boss = symbol === "optionalBoss" || symbol === "storyBoss";
      const disc =
        symbol === "enemy" ? 6 : boss || symbol === "guard" || symbol === "heavy" ? 12 : 0;
      // A boss's two ink lines and ring reach 3 past its disc.
      const ink = disc ? disc + (boss ? 3 : LIGHT_FIELD.markerOutline) : 14 + 20;
      expect(area.width - left() - ink).toBe(EDGE_MARKERS.gap);
      expect(node.dataset.target).toBe(target.id);
      expect(node.dataset.identified).toBe("true");
    }
    ui.destroy();
  },
);
it("places a badge from its geometry, on the device grid, reading no glyph alpha", () => {
  protruding = "station";
  const root = new ElementFixture(),
    images: ElementFixture[] = [];
  const doc = {
    createElement: (tag: string) => {
      const node = new ElementFixture();
      if (tag === "img") {
        images.push(node);
      }
      return node;
    },
    createElementNS: () => new ElementFixture(),
  } as unknown as Document;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
  const target = {
    ...marker,
    identified: true,
    symbol: "station" as const,
    x: 4000,
    y: -4000,
  };
  for (const unit of [1, 0.5]) {
    viewUnit = unit;
    vi.stubGlobal("devicePixelRatio", 1 / unit);
    ui.place(
      { x: 0, y: 0 },
      { height: 360, width: 720, x: 0, y: 0 },
      { color: "#65c9bf", light: true },
      [target],
    );
    const node = root.children[0]!.children[0]!;
    const left = Number.parseFloat(node.style.left) / unit;
    // The pointer's apex, 20 past the disc's centre, sits 1 inside the edge at every scale.
    expect(720 - (left + 14 + 20)).toBe(1);
    expect(node.dataset.target).toBe(target.id);
  }
  expect(images).toHaveLength(0);
  ui.destroy();
});

it("carries the chip badges in their fixed corners, under the pointer outside the rim", () => {
  const root = new ElementFixture();
  const doc = {
    createElement: () => new ElementFixture(),
    createElementNS: () => new ElementFixture(),
  } as unknown as Document;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const target: PennyMarker = { ...marker, id: "growers", identified: true, symbol: "growers" };
  const shown = (badges: Partial<PennyMarker>) => {
    ui.place({ x: 0, y: 0 }, area, undefined, [{ ...target, ...badges }]);
    const chip = root.children[0]!.children[0]!;
    const [, glyph, repeat, pointer] = chip.children;
    expect(glyph!.className).toBe("ada-penny-glyph");
    expect(repeat!.className).toBe("ada-penny-repeat");
    // The pointer's overlay draws last, over the badges.
    expect(pointer!.attributes.get("class")).toBe("ada-penny-shape ada-penny-pointer");
    return !repeat!.hidden;
  };
  expect(shown({})).toBe(false);
  expect(shown({ repeat: true })).toBe(true);
  expect(shown({ repeat: true, symbol: "enemy" })).toBe(false);
  ui.destroy();
  const rule = /\.ada-penny-marker>\.ada-penny-repeat\{([^}]*)\}/u.exec(PENNY_MARKERS_STYLE)![1]!;
  expect(rule).toContain(`left:calc(50% + ${units(-15)})`);
  expect(rule).toContain(`top:calc(50% + ${units(-15)})`);
  expect(rule).toContain("url('/art/ui/icons/map-repeat-badge.svg')");
  expect(rule).toContain("z-index:1");
  expect(rule).toContain("pointer-events:none");
  const pointer = /\.ada-penny-pointer\{([^}]*)\}/u.exec(PENNY_MARKERS_STYLE)![1]!;
  expect(pointer).toContain("z-index:2");
  expect(pointer).toContain(`transparent ${units(14)},${MAP_COLORS.ink} ${units(14)}`);
  expect(PENNY_MARKERS_STYLE).toMatch(/\.ada-penny-repeat::before\{[^}]*background:ButtonFace/u);
});

it("widens a badged marker's extent to 15 on its badges' sides, never moving the badges", () => {
  for (const bearing of [0, Math.PI / 2, Math.PI, -Math.PI / 2, 0.7, 2.4]) {
    const base = badgeExtent(bearing);
    const sides = (extent: ReturnType<typeof badgeExtent>) => ({
      bottom: extent.offset.y + extent.height / 2,
      left: extent.offset.x - extent.width / 2,
      right: extent.offset.x + extent.width / 2,
      top: extent.offset.y - extent.height / 2,
    });
    const plain = sides(base);
    expect(chipBadgeExtent({}, bearing)).toEqual(base);
    const repeat = sides(chipBadgeExtent({ repeat: true }, bearing));
    expect(repeat.left).toBeCloseTo(Math.min(plain.left, -15));
    expect(repeat.top).toBeCloseTo(Math.min(plain.top, -15));
    expect(repeat.right).toBeCloseTo(plain.right);
    expect(repeat.bottom).toBeCloseTo(plain.bottom);
    expect(pennyMarkerInkExtent({ ...marker, repeat: true }, bearing)).toEqual(
      chipBadgeExtent({ repeat: true }, bearing),
    );
  }
  // Pointing down, a repeat badge holds the left edge 15 + 1 from the marker's centre.
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const extent = chipBadgeExtent({ repeat: true }, Math.PI / 2);
  const [placement] = layoutTargetMarkers(
    { area, blocked: [], extent: () => extent, gap: 4, player: { x: 0, y: 0 } },
    [{ ...marker, x: -4000, y: 4000 }],
  );
  expect(placement!.at.x).toBeCloseTo(15 + EDGE_MARKERS.gap);
});

it("keeps one registry node across the tracked edge, world and label transitions", () => {
  const root = new ElementFixture();
  const doc = {
    createElement: () => new ElementFixture(),
    createElementNS: () => new ElementFixture(),
  } as unknown as Document;
  const ui = createPennyMarkerLayer(doc, root as unknown as HTMLElement);
  const area = { height: 360, width: 720, x: 0, y: 0 };
  const player = { x: 0, y: 0 };
  const target = {
    ...marker,
    identified: true,
    symbol: "station",
    trackedLabel: "Practice Channel",
    x: 1000,
    y: -1000,
  } as const;
  ui.place(player, area, undefined, [target]);
  const layer = root.children[0]!;
  const node = layer.children[0]!;
  expect(node.children).toHaveLength(5);
  expect(node.dataset.tracked).toBe("true");
  expect(node.properties.get("--glyph")).toContain(uiIconUrl("map-station"));
  const edge = node.style.left;
  expect(node.pulses).toBe(1);
  // The right edge midpoint puts the label below the chip. Moving lower flips it above.
  const tag = node.children[4]!;
  expect(tag.className).toBe("ada-penny-tracked");
  expect(tag.children.map(({ className }) => className)).toEqual(["ada-tracked-badge", ""]);
  expect(tag.children[1]!.textContent).toBe("Practice Channel");
  expect(tag.children[0]!.properties.get("--tracked-face")).toBe(
    node.properties.get("--marker-face"),
  );
  expect(Number.parseFloat(tag.style.top)).toBeGreaterThan(28);
  ui.place(player, area, { blocked: [area], color: "black", light: false }, [
    { ...target, x: 1200, y: -800 },
  ]);
  expect(node.children[4]).toBe(tag);
  expect(Number.parseFloat(tag.style.top)).toBeLessThan(0);

  // A far off-axis marker touching the top puts the label beside the chip.
  ui.place(player, area, undefined, [{ ...target, x: -1500, y: -3000 }]);
  expect(node.children[4]).toBe(tag);
  expect(Number.parseFloat(tag.style.left)).toBeLessThan(0);

  const onScreen = { ...target, onScreen: true, x: 10, y: 0 };
  ui.place(player, area, undefined, [onScreen]);
  // The same label and action follow the marker into the world.
  expect(layer.children).toEqual([node]);
  expect(node.children[4]).toBe(tag);
  expect(node.style.left).not.toBe(edge);
  expect(tag.dataset.world).toBe("");
  expect(tag.style.left).toBe("");
  expect(tag.style.top).toBe("");
  expect(node.pulses).toBe(1);

  ui.place(player, area, undefined, [{ ...onScreen, trackedLabel: "Ring 2" }]);
  expect(node.children[4]).toBe(tag);
  expect(tag.children[1]!.textContent).toBe("Ring 2");
  expect(node.pulses).toBe(2);
  ui.place(player, area, { color: "black", light: true, reducedMotion: true }, [
    { ...onScreen, trackedLabel: "Ring 3" },
  ]);
  expect(node.pulses).toBe(2);
  expect(node.cancelledPulses).toBe(2);

  ui.place(player, area, undefined, [{ ...onScreen, identified: false }]);
  expect(node.children).toHaveLength(4);
  expect(node.dataset).not.toHaveProperty("tracked");
  expect(node.dataset).not.toHaveProperty("target");

  ui.place(player, area, undefined, [
    { ...onScreen, identified: false, trackedLabel: "Unknown signal" },
  ]);
  expect(layer.children).toEqual([node]);
  expect(node.dataset.tracked).toBe("true");
  expect(node.dataset).not.toHaveProperty("target");
  expect(node.children[4]!.children[1]!.textContent).toBe("Unknown signal");
});
