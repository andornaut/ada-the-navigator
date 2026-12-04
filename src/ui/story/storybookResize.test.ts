import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CARD_SLICE } from "../../data/layout.ts";
import { slice } from "../layout/core/css.ts";
import type { Size } from "../layout/core/playView.ts";
import { STORY_PANEL } from "../layout/storyPage.ts";
import { createViewScaleBridge, VIEW_SCALE_EVENT } from "../layoutDom/viewScaleBridge.ts";
import { STORYBOOK_STYLE } from "./storybook.ts";

// The view-scale wiring of createControls (src/game/controls/index.ts), from the bridge to the
// first fit, run against a stand-in scene whose scale manager emits Phaser's resize as a canvas
// refit does. The scene never renders here, as while the render loop waits for its next frame.
const controls = readFileSync(new URL("../../game/controls/index.ts", import.meta.url), "utf8");
const start = controls.indexOf("  const view = createViewScaleBridge(");
const end = controls.indexOf("  const raster = ", start);
const WIRING = [
  "camera",
  "canvasSize",
  "createViewScaleBridge",
  "host",
  "parent",
  "scene",
  "sceneFit",
  "settings",
  "stickSet",
  "stickTargets",
  "units",
  "useButton",
  "useDisc",
  "useDiscLayout",
];

type Listener = () => void;

function emitter() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    emit(name: string) {
      for (const listener of listeners.get(name) ?? []) {
        listener();
      }
    },
    off(name: string, listener: Listener) {
      listeners.get(name)?.delete(listener);
    },
    on(name: string, listener: Listener) {
      listeners.set(name, (listeners.get(name) ?? new Set()).add(listener));
    },
  };
}

/** The controls' view wiring with the canvas at `size` CSS px; the host's view properties. */
function openAt(size: Size) {
  const properties = new Map<string, string>();
  const scale = { ...emitter(), displaySize: { ...size } };
  const scene = { children: { list: [] }, events: emitter(), scale };
  const bindings: Record<string, unknown> = {
    camera: { ignore() {} },
    canvasSize: () => scale.displaySize,
    createViewScaleBridge,
    host: { style: { setProperty: (name: string, value: string) => properties.set(name, value) } },
    parent: undefined,
    scene,
    sceneFit: () => ({}),
    settings: { joystickTargets: [] },
    stickSet: new Set(),
    stickTargets: () => ({}),
    units: String,
    useButton: { style: {} },
    useDisc: { setPosition() {} },
    useDiscLayout: () => ({ frame: { x: 0, y: 0 } }),
  };
  const source = ts.transpileModule(controls.slice(start, end), {
    compilerOptions: { target: ts.ScriptTarget.ES2023 },
  }).outputText;
  compileFunction(source, WIRING)(...WIRING.map((name) => bindings[name]));
  return {
    properties,
    /** The viewport becomes `next`: the refit resizes the canvas and Phaser emits resize. */
    resize(next: Size) {
      Object.assign(scale.displaySize, next);
      scale.emit("resize");
    },
  };
}

/** One storybook rule's declarations, by property. */
function declarations(selector: string): Map<string, string> {
  const at = STORYBOOK_STYLE.indexOf(`${selector}{`);
  expect(at).toBeGreaterThanOrEqual(0);
  const body = STORYBOOK_STYLE.slice(at + selector.length + 1, STORYBOOK_STYLE.indexOf("}", at));
  return new Map(
    body
      .split(";")
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => {
        const colon = declaration.indexOf(":");
        return [declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim()] as const;
      }),
  );
}

const clamp = (min: number, value: number, max: number) => Math.min(max, Math.max(min, value));

/** A CSS length in px: custom properties from `properties`, env() as 0, % of `basis`. */
function px(expression: string, properties: ReadonlyMap<string, string>, basis: number): number {
  let resolved = expression;
  while (resolved.includes("var(")) {
    resolved = resolved.replace(/var\((--[\w-]+)\)/gu, (_, name: string) => {
      const value = properties.get(name);
      expect(value, name).toBeDefined();
      return `(${value})`;
    });
  }
  const arithmetic = resolved
    .replace(/env\([^()]*\)/gu, "0")
    .replace(/(\d+(?:\.\d+)?)%/gu, (_, percent: string) => `(${(Number(percent) / 100) * basis})`)
    .replace(/(\d)px/gu, "$1")
    .replace(/\b(calc|clamp|max|min)\(/gu, (_, name: string) =>
      name === "calc" ? "(" : name === "clamp" ? "clamp(" : `Math.${name}(`,
    );
  expect(arithmetic.replace(/Math\.(max|min)|clamp/gu, "")).toMatch(/^[-+*/().,\s\d]*$/u);
  return compileFunction(`return ${arithmetic};`, ["clamp"])(clamp) as number;
}

/**
 * The half spread's choice and text columns in CSS px across a view `width` CSS px wide, from the
 * storybook's rules at the host's view properties: the panel between its left and right, less its
 * padding and card frame; the choice column at its clamped basis, the text column the rest.
 */
function storyColumns(properties: ReadonlyMap<string, string>, width: number) {
  const scope = new Map([...properties, ...declarations(".ada-controls .ada-story-half")]);
  const panel = declarations(".ada-controls .ada-story.ada-story-half .ada-story-panel");
  const length = (property: string, rule = panel) => px(rule.get(property)!, scope, width);
  const frame = px(slice(CARD_SLICE), scope, width);
  const inner =
    width -
    length("left") -
    length("right") -
    length("padding-left") -
    length("padding-right") -
    2 * frame;
  const gap = length("gap", declarations(".ada-controls .ada-story-panel"));
  const basis = declarations(".ada-controls .ada-story-choice-column").get("flex")!;
  const choice = px(basis.replace(/^0 0 /u, ""), scope, inner);
  return { choice, text: Math.max(0, inner - gap - choice) };
}

const SIZES: Record<string, Size> = {
  desktop: { height: 720, width: 1280 },
  narrow: { height: 360, width: 640 },
  phone: { height: 390, width: 844 },
  small: { height: 360, width: 720 },
};

describe("the story page across a resize", () => {
  let scaleEvents = 0;
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const stubWindow = () => {
    const target = new EventTarget();
    scaleEvents = 0;
    target.addEventListener(VIEW_SCALE_EVENT, () => {
      scaleEvents += 1;
    });
    vi.stubGlobal("window", target);
  };

  it("collapses the text column when the old scale meets the new view", () => {
    stubWindow();
    const desktop = openAt(SIZES.desktop!).properties;
    // The 1280x720 view's properties over a 720x360 view: the choice floor at the old scale and
    // the gutter at the new width leave the text column no room.
    expect(storyColumns(desktop, SIZES.small!.width).text).toBe(0);
    expect(storyColumns(openAt(SIZES.small!).properties, SIZES.small!.width).text).toBeGreaterThan(
      0,
    );
  });

  const pairs = Object.keys(SIZES).flatMap((from) =>
    Object.keys(SIZES)
      .filter((to) => to !== from)
      .map((to) => [from, to] as const),
  );
  it.each(pairs)(
    "lays out a page resized from %s to %s as a fresh open there, with its choice floor",
    (from, to) => {
      stubWindow();
      const size = SIZES[to]!;
      const fresh = openAt(size).properties;
      const opened = openAt(SIZES[from]!);
      scaleEvents = 0;
      opened.resize(size);
      // The storybook re-lays its page on this event (storybook.ts relayout).
      expect(scaleEvents).toBe(1);
      expect(Object.fromEntries(opened.properties)).toEqual(Object.fromEntries(fresh));
      const columns = storyColumns(opened.properties, size.width);
      expect(columns).toEqual(storyColumns(fresh, size.width));
      const unit = Number(fresh.get("--ada-unit"));
      expect(columns.choice).toBeGreaterThanOrEqual(STORY_PANEL.choiceColumn.min * unit - 1e-9);
      expect(columns.text).toBeGreaterThan(0);
    },
  );
});
