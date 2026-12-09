import { readFileSync } from "node:fs";
import { compileFunction } from "node:vm";

import type { Size } from "@andornaut/game-kit/runtime/rect";
import ts from "typescript";
import { afterEach, describe, expect, it, vi } from "vitest";

import { CARD_SLICE } from "../../data/layout.ts";
import { noFrameInset } from "../../testing/frameInsets.ts";
import { slice } from "../layout/core/css.ts";
import { STORY_PANEL, storyChoiceWidth } from "../layout/storyPage.ts";
import { createViewScaleBridge, VIEW_SCALE_EVENT } from "../layoutDom/viewScaleBridge.ts";
import { STORYBOOK_STYLE } from "./storybook.ts";

// The view-scale wiring of createControls (src/game/controls/index.ts), from the bridge to the
// first fit, run against a stand-in scene whose scale manager emits Phaser's resize as a canvas
// refit does. The scene never renders here, as while the render loop waits for its next frame.
const controls = readFileSync(new URL("../../game/controls/index.ts", import.meta.url), "utf8");
const bridgeStart = controls.indexOf("  const view = createViewScaleBridge(");
const init = controls.slice(bridgeStart, controls.indexOf("\n", bridgeStart));
const start = controls.indexOf("  let layout = view.update()");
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
function openAt(size: Size, customParent = false) {
  const properties = new Map<string, string>();
  const scale = { ...emitter(), displaySize: { ...size } };
  const scene = { children: { list: [] }, events: emitter(), scale };
  const mount = {
    ownerDocument: {
      defaultView: Object.assign(new EventTarget(), {
        MutationObserver: class {
          disconnect() {}
          observe() {}
        },
        getComputedStyle: () => ({ getPropertyValue: noFrameInset }),
      }),
      documentElement: {},
    },
    style: {
      getPropertyValue: (name: string) => properties.get(name) ?? "",
      setProperty: (name: string, value: string) => properties.set(name, value),
    },
  };
  const bindings: Record<string, unknown> = {
    camera: { ignore() {} },
    canvasSize: () => scale.displaySize,
    createViewScaleBridge,
    host: customParent ? null : mount,
    parent: customParent ? mount : undefined,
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
  const source = ts.transpileModule(`${init}\n${controls.slice(start, end)}`, {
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
 * padding and card frame; the dialogue panel's choice column at its share rounded to a whole
 * unit (storyChoiceWidth), the text column the rest past the column gap.
 */
function storyColumns(properties: ReadonlyMap<string, string>, width: number) {
  // Game Kit ui.css's edge offsets on :root, without insets.
  const edges = ["bottom", "left", "right", "top"].map((side) => [
    `--ui-edge-offset-${side}`,
    "0px",
  ]);
  const scope = new Map([
    ...properties,
    ...(edges as [string, string][]),
    ...declarations(".ada-controls .ada-story-half"),
  ]);
  const panel = declarations(".ada-controls .ada-story.ada-story-half .ada-story-panel");
  const length = (property: string, rule = panel) => px(rule.get(property)!, scope, width);
  const frame = px(slice(CARD_SLICE), scope, width);
  const leftPadding = length("padding-left");
  const rightPadding = length("padding-right");
  const inner = width - length("left") - length("right") - leftPadding - rightPadding - 2 * frame;
  const unit = Number(properties.get("--ada-unit"));
  const gap = STORY_PANEL.columnGap * unit;
  const choice = Math.round(storyChoiceWidth(Math.floor(inner / unit + 1e-3))) * unit;
  return { choice, leftPadding, rightPadding, text: Math.max(0, inner - gap - choice) };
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

  it("binds the canvas parent before a custom mount receives its first positive size", () => {
    stubWindow();
    const opened = openAt({ height: 0, width: 0 }, true);
    expect([...opened.properties]).toEqual([["--ui-unit", "var(--ada-unit, 1)"]]);
    opened.resize(SIZES.phone!);
    expect(opened.properties).toEqual(openAt(SIZES.phone!).properties);
  });

  const pairs = [
    ["desktop", "small"],
    ["narrow", "desktop"],
    ["phone", "narrow"],
  ] as const;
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
      expect(columns.rightPadding).toBeGreaterThanOrEqual(columns.leftPadding - 1e-9);
      expect(columns.text).toBeGreaterThan(0);
    },
  );
});
