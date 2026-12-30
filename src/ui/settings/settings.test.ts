import {
  fitFormRowGap,
  FORM_ROW_SPACING,
  formRowsGeometry,
} from "@andornaut/game-kit/runtime/ui/formRow";
import { INSTALL_STEPS_TEXT } from "@andornaut/game-kit/runtime/web/pwa/installSteps";
import { pageLocalStore } from "@andornaut/game-kit/runtime/web/save/dom/pageLocalStore";
import { failingLocalStorage } from "@andornaut/game-kit/test/dom/failingLocalStorage";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fixtureActionRoot, fixtureAdaActions } from "../actions/actionRoot.fixture.ts";
import { adaActions } from "../actions/index.ts";
import { currentView, rootPressGuard } from "../actions/pressScope.ts";
import { DEVICE_STORAGE_KEYS } from "../deviceSettings.ts";
import {
  type FormArrangement,
  pairRowHeights,
  pairRowPaint,
  placeFormRows,
} from "../formRowPlacement.ts";
import { FOCUS_RING, units } from "../layout/core/index.ts";
import { createSettings, SETTINGS_STYLE, type SettingsLabels } from "./settings.ts";
import { SETTING_ICONS } from "./settingsIcons.ts";

vi.mock("../uiSkin.ts", () => ({ applyButtonSkin: vi.fn().mockResolvedValue(undefined) }));
vi.mock("../kitCard.ts", async (original) => {
  const kit = await original<typeof import("../kitCard.ts")>();
  return { ...kit, createKitCard: vi.fn(kit.createKitCard) };
});

vi.mock("../formRowPlacement.ts", async (original) => ({
  ...(await original<typeof import("../formRowPlacement.ts")>()),
  placeFormRows: vi.fn(),
}));

class Element {
  readonly attributes = new Map<string, string>();
  readonly children: Element[] = [];
  get parentElement(): Element | null {
    return this.parent ?? null;
  }
  readonly nodeType = 1;
  tagName = "DIV";
  get id() {
    return this.attributes.get("id") ?? "";
  }
  set id(value: string) {
    this.attributes.set("id", value);
  }
  tabIndex = 0;
  get clientWidth() {
    return 720;
  }
  focus() {
    (document as unknown as { activeElement: Element | null }).activeElement = this;
  }
  getClientRects() {
    return [];
  }
  getBoundingClientRect() {
    return { bottom: 20, height: 20, left: 0, right: 100, top: 0, width: 100, x: 0, y: 0 };
  }
  hasAttribute(name: string) {
    return name === "hidden" ? this.hidden : this.attributes.has(name);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  getAttributeNames() {
    return [...this.attributes.keys()];
  }
  attached = false;
  get isConnected(): boolean {
    return this.parent?.isConnected ?? this.attached;
  }
  get parentNode(): Element | null {
    return this.parent ?? null;
  }
  get nextSibling(): Element | null {
    return this.parent?.children[this.parent.children.indexOf(this) + 1] ?? null;
  }
  get firstElementChild(): Element | null {
    return this.children[0] ?? null;
  }
  get firstChild(): Element | null {
    return this.firstElementChild;
  }
  get ownerDocument() {
    return document;
  }
  contains(node: unknown): boolean {
    return (
      node === this ||
      (node instanceof Element && Boolean(node.parent) && this.contains(node.parent))
    );
  }
  className = "";
  readonly classList = {
    add: vi.fn((...names: string[]) => {
      this.className = [...new Set([...this.className.split(" "), ...names])]
        .filter(Boolean)
        .join(" ");
    }),
    remove: vi.fn((name: string) => {
      this.className = this.className
        .split(" ")
        .filter((item) => item !== name)
        .join(" ");
    }),
    toggle: (name: string, on: boolean) => {
      if (on) {
        this.classList.add(name);
      } else {
        this.classList.remove(name);
      }
      return on;
    },
  };
  readonly dataset: Record<string, string> = {};
  disabled = false;
  hidden = false;
  parent: Element | undefined;
  readonly listeners = new Map<string, ((event: Event) => void)[]>();
  readonly properties = new Map<string, string>();
  readonly style = {
    getPropertyValue: (name: string) => this.properties.get(name) ?? "",
    removeProperty: (name: string) => {
      const value = this.properties.get(name) ?? "";
      this.properties.delete(name);
      return value;
    },
    setProperty: vi.fn((name: string, value: string) => this.properties.set(name, value)),
  };
  private text = "";
  get textContent(): string {
    return this.text + this.children.map(({ textContent }) => textContent).join("");
  }
  set textContent(value: string) {
    for (const child of [...this.children]) {
      child.remove();
    }
    this.text = value;
  }
  addEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: (event: Event) => void) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((item) => item !== listener),
    );
  }
  append(...nodes: Element[]) {
    for (const node of nodes) {
      node.parent?.children.splice(node.parent.children.indexOf(node), 1);
      node.parent = this;
      this.children.push(node);
    }
  }
  replaceChildren(...nodes: Element[]) {
    this.textContent = "";
    this.append(...nodes);
  }
  dispatchEvent(event: Event) {
    for (const listener of this.listeners.get(event.type) ?? []) {
      listener(event);
    }
    return !event.defaultPrevented;
  }
  click() {
    if (this.disabled) {
      return;
    }
    const event = new Event("click", { cancelable: true });
    Object.defineProperty(event, "target", { value: this });
    this.dispatchEvent(event);
  }
  closest(selector = "[hidden]"): Element | null {
    return (selector.includes("hidden") && this.hidden) ||
      (selector.includes("inert") && this.attributes.has("inert"))
      ? this
      : (this.parent?.closest(selector) ?? null);
  }
  get lastElementChild() {
    return this.children.at(-1);
  }
  insertBefore(node: Element, before: Element | null) {
    if (node === before) {
      return;
    }
    node.remove();
    node.parent = this;
    this.children.splice(
      before === null ? this.children.length : this.children.indexOf(before),
      0,
      node,
    );
  }
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const rule = part.trim();
      if (rule === ":disabled") {
        return Boolean((this as unknown as HTMLButtonElement).disabled);
      }
      if (rule.startsWith(".")) {
        return this.className.split(" ").includes(rule.slice(1));
      }
      const attribute = /^\[([^=\]]+)(?:=["']?([^"'\]]+)["']?)?\]$/.exec(rule);
      if (attribute) {
        const name = attribute[1]!;
        const value = name.startsWith("data-")
          ? this.dataset[name.slice(5)]
          : this.getAttribute(name);
        return attribute[2] === undefined
          ? value !== undefined && value !== null
          : value === attribute[2];
      }
      const tag = /^(\w+)(?:\[type="([^"]+)"\])?$/.exec(rule);
      return Boolean(
        tag &&
        this.tagName.toLowerCase() === tag[1] &&
        (tag[2] === undefined || this.getAttribute("type") === tag[2]),
      );
    });
  }
  querySelectorAll(selector: string): Element[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string): Element | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  remove() {
    if (this.parent) {
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
    }
    this.parent = undefined;
  }
  toggleAttribute(name: string, on: boolean) {
    if (on) {
      this.setAttribute(name, "");
    } else {
      this.removeAttribute(name);
    }
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
}

const labels: SettingsLabels = {
  aimControls: "Aim controls",
  close: "Close",
  controlsNote: "Touch still works when hidden",
  difficulty: {
    label: "Difficulty",
    names: { easy: "Easy", hard: "Hard", normal: "Normal" },
    notes: { easy: "Easy help", hard: "Hard help", normal: "Normal help" },
  },
  install: "Install",
  motionNote: "Motion help",
  moveControls: "Move controls",
  music: "Music",
  musicNote: "Music help",
  reducedMotion: "Reduced motion",
  settings: "Settings",
  sound: "Sound effects",
  soundNote: "Sound help",
};

let stored: Map<string, string>;
beforeEach(() => {
  stored = new Map();
  vi.stubGlobal("localStorage", failingLocalStorage({}, stored));
  vi.stubGlobal("HTMLElement", Element);
  vi.stubGlobal("Node", Element);
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), {
      activeElement: null as Element | null,
      createElement: (tag: string) => Object.assign(new Element(), { tagName: tag.toUpperCase() }),
      defaultView: Object.assign(new EventTarget(), {
        HTMLElement: Element,
        MutationObserver: class {
          disconnect() {}
          observe() {}
          takeRecords() {
            return [];
          }
        },
        Node: Element,
        // Kit action groups measure each button at 64 by 48 logical px.
        getComputedStyle: () => ({
          boxSizing: "border-box",
          getPropertyValue: () => "",
          height: "48px",
          width: "64px",
        }),
      }),
    }),
  );
  vi.stubGlobal("getComputedStyle", () => ({
    columnGap: "0",
    getPropertyValue: () => "1",
    paddingLeft: "0",
    paddingRight: "0",
  }));
  vi.stubGlobal("window", {
    addEventListener: vi.fn(),
    matchMedia: () => ({ matches: false }),
    removeEventListener: vi.fn(),
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
const all = (node: Element): Element[] => [node, ...node.children.flatMap(all)];
// A Kit modal frame's card: the role="dialog" the modal layer opens.
const dialogOf = (frame: Element) =>
  frame.children.find((node) => node.getAttribute("role") === "dialog")!;

function fixtureParent(): HTMLElement {
  const parent = fixtureActionRoot(new Element());
  parent.attached = true;
  return parent as unknown as HTMLElement;
}

function fpsReadout() {
  return { setVisible: vi.fn<(value: boolean) => void>() };
}

function setup(copy: SettingsLabels = labels, detached = false) {
  const onFeedbackChange = vi.fn();
  const onVisibilityChange = vi.fn();
  const onDifficultyChange = vi.fn();
  const fpsCounter = fpsReadout();
  const settings = createSettings(
    detached ? (new Element() as unknown as HTMLElement) : fixtureParent(),
    {
      actions: fixtureAdaActions,
      build: "test-build",
      fpsCounter,
      labels: copy,
      onDifficultyChange,
      onFeedbackChange,
      onOpenChange: vi.fn(),
      onVisibilityChange,
      storage: pageLocalStore(globalThis),
    },
  );
  const [difficulty, lists] = (settings.card as unknown as Element).children[0]!.children;
  const columns = lists!.children;
  const rows = [...columns[0]!.children, ...columns[2]!.children];
  return {
    difficulty: difficulty!,
    fpsCounter,
    onDifficultyChange,
    onFeedbackChange,
    onVisibilityChange,
    rows,
    settings,
  };
}

const toggleStack = (row: Element) =>
  row.children.find((node) => node.className.split(" ").includes("ui-form-row-value"))!;
const state = (row: Element) => toggleStack(row).children[1]!;

it("paints only the Settings switch that owns the press and clears it on close", () => {
  const { rows, settings } = setup();
  const motion = rows[5]!;
  const sound = rows[2]!;
  const pressed = () => rows.filter((row) => row.hasAttribute("data-ui-pressed"));
  const setPressed = (row: Element) => settings.setPressed(row as unknown as HTMLElement);

  settings.open();
  settings.setPressed(document.activeElement as HTMLElement);
  expect(pressed()).toEqual([]);
  setPressed(motion);
  expect(pressed()).toEqual([motion]);
  setPressed(sound);
  expect(pressed()).toEqual([sound]);
  settings.setPressed(null);
  expect(pressed()).toEqual([]);
  setPressed(motion);
  settings.close();
  settings.open();
  expect(pressed()).toEqual([]);
  expect(motion.getAttribute("aria-checked")).toBe("false");
  // A press paints the row; keyboard focus only rings it.
  expect(SETTINGS_STYLE).toContain(
    ".ada-row[role=switch]:not(:disabled,[aria-disabled=true])[data-ui-pressed]{",
  );
  settings.dispose();
});

describe("Settings row positions", () => {
  const LAYOUT = {
    columnGap: 8,
    height: 0,
    switch: { height: 16, width: 32 },
    value: { track: 40 },
  };
  const row = (height: number, top: number, bottom: number, valueHeight = 40) => ({
    height,
    painted: { bottom, top },
    switch: true,
    valueHeight,
  });
  const LEFT = [row(49, 6, 41), row(50, 6, 41), row(49, 6, 41)];
  const RIGHT = [row(49, 5, 44, 39.4), row(49, 7, 44), row(52, 6, 44)];
  function place(arrangement: FormArrangement, columns: readonly (typeof LEFT)[]) {
    const placed = pairRowPaint(arrangement, pairRowHeights(arrangement, columns));
    const rowGap = fitFormRowGap({ room: 400 }, placed);
    return placed.map((rows) =>
      formRowsGeometry(
        { rows, width: 200 },
        { ...LAYOUT, spacing: { ...FORM_ROW_SPACING, rowGap } },
      ).rows.map((entry) => ({ row: entry.row.y, switch: entry.switch!.y })),
    );
  }

  it("aligns each pair's switches, the gap clearing both columns' paint", () => {
    const [left, right] = place("paired", [LEFT, RIGHT]);
    expect(left).toEqual(right);
    // Each gap runs from the pair's lower painted bottom, 44, to the next pair's higher top, 6.
    expect(left!.map((entry) => entry.row)).toEqual([0, 63, 126]);
  });

  it.each([
    ["separate columns", "separate", [LEFT, RIGHT]],
    ["columns of unequal length", "paired", [LEFT, RIGHT.slice(1)]],
  ] as const)("spaces %s by their own paint", (_, arrangement, columns) => {
    const placed = place(arrangement, columns);
    expect(placed).toEqual(columns.map((column) => place("separate", [column])[0]));
    expect(placed[0]!.map((entry) => entry.row)).toEqual([0, 60, 120]);
  });

  it.each([
    [720, "paired"],
    [100, "stacked"],
  ])("places a card %i wide as %s lists", (width, arrangement) => {
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(width);
    const createElement = document.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag: string) =>
      Object.assign(createElement(tag), tag === "canvas" ? { getContext: () => ({}) } : {}),
    );
    const { settings } = setup();
    settings.open();
    expect(vi.mocked(placeFormRows).mock.lastCall?.[0]).toMatchObject({ arrangement });
    settings.dispose();
  });
});

describe("the Difficulty choice", () => {
  const chosen = (row: Element) => {
    const segments = row.querySelectorAll("[data-difficulty]");
    return {
      checked: segments.filter((node) => node.getAttribute("aria-checked") === "true"),
      note: row.querySelector(".ada-setting-note")!.textContent,
      segments,
      tabbable: segments.filter((node) => node.tabIndex === 0),
    };
  };
  const press = (key: string, target: Element) => {
    const event = Object.assign(new Event("keydown", { cancelable: true }), {
      altKey: false,
      ctrlKey: false,
      key,
      metaKey: false,
      shiftKey: false,
    });
    target.parent!.dispatchEvent(event);
    return event.defaultPrevented;
  };

  it("starts at Normal, and chooses, stores and describes a pressed segment at once", () => {
    const { difficulty, onDifficultyChange, settings } = setup();
    expect(onDifficultyChange).toHaveBeenCalledExactlyOnceWith("normal");
    settings.open();
    const { segments } = chosen(difficulty);
    const [easy, normal] = segments;
    expect(segments.map((node) => node.textContent)).toEqual(["Easy", "Normal", "Hard"]);
    expect(chosen(difficulty)).toMatchObject({ checked: [normal], note: "Normal help" });
    easy!.click();
    easy!.click();
    expect(chosen(difficulty)).toMatchObject({
      checked: [easy],
      note: "Easy help",
      tabbable: [easy],
    });
    expect(onDifficultyChange.mock.calls).toEqual([["normal"], ["easy"]]);
    settings.dispose();
    const restored = setup();
    expect(restored.onDifficultyChange).toHaveBeenCalledExactlyOnceWith("easy");
    expect(chosen(restored.difficulty).note).toBe("Easy help");
    restored.settings.dispose();
  });

  it("moves the choice and the focus with the arrow keys, wrapping, and leaves Tab alone", () => {
    const { difficulty, onDifficultyChange, settings } = setup();
    settings.open();
    const { segments } = chosen(difficulty);
    const [easy, normal, hard] = segments;
    normal!.focus();
    expect(press("ArrowRight", normal!)).toBe(true);
    expect(document.activeElement).toBe(hard);
    expect(press("ArrowDown", hard!)).toBe(true);
    expect(document.activeElement).toBe(easy);
    expect(press("ArrowLeft", easy!)).toBe(true);
    expect(press("Tab", hard!)).toBe(false);
    expect(chosen(difficulty).checked).toEqual([hard]);
    expect(onDifficultyChange.mock.calls.flat()).toEqual(["normal", "hard", "easy", "hard"]);
    settings.dispose();
  });
});

describe("Settings current-state labels", () => {
  it("names settings separately from their initial current state and preserves switch semantics", () => {
    const { rows, settings } = setup();
    expect(rows.map((row) => state(row).textContent)).toEqual([
      "Shown",
      "Shown",
      "On",
      "On",
      "Hidden",
      "Off",
    ]);
    expect(rows.map((row) => row.attributes.get("aria-label"))).toEqual([
      "Move controls",
      "Aim controls",
      "Sound effects",
      "Music",
      "FPS counter",
      "Reduced motion",
    ]);
    for (const row of rows) {
      expect(row.attributes.get("role")).toBe("switch");
      expect(row.attributes.get("aria-describedby")).toBe(
        row.querySelector(".ada-setting-note")!.id,
      );
      expect(state(row).attributes.get("aria-hidden")).toBe("true");
    }
    expect(rows).toHaveLength(6);
    settings.dispose();
  });

  it("persists FPS on and off and applies it while Settings is closed", () => {
    const { fpsCounter, onFeedbackChange, onVisibilityChange, rows, settings } = setup();
    const key = "ada-the-navigator.fps-counter";
    const row = rows.find((node) => node.dataset.setting === "fpsCounter")!;
    expect(row.attributes.get("aria-label")).toBe("FPS counter");
    expect(row.querySelector(".ada-setting-note")?.textContent).toBe(
      "Shows FPS in the bottom right.",
    );
    expect(row.attributes.get("role")).toBe("switch");
    expect(row.attributes.get("aria-checked")).toBe("false");
    expect(state(row).textContent).toBe("Hidden");
    expect(row.children[0]!.children[0]!.dataset.icon).toBe("icon-fps-counter");
    expect(settings.isOpen()).toBe(false);
    expect(fpsCounter.setVisible).toHaveBeenCalledExactlyOnceWith(false);
    expect(stored.has(key)).toBe(false);
    const priorStored = new Map(stored);
    const priorFeedbackCalls = onFeedbackChange.mock.calls.length;
    const priorVisibilityCalls = onVisibilityChange.mock.calls.length;
    settings.open();
    row.click();
    expect(fpsCounter.setVisible).toHaveBeenLastCalledWith(true);
    expect([...stored]).toEqual([...priorStored, [key, "on"]]);
    expect(row.attributes.get("aria-checked")).toBe("true");
    expect(state(row).textContent).toBe("Shown");
    expect(onFeedbackChange).toHaveBeenCalledTimes(priorFeedbackCalls);
    expect(onVisibilityChange).toHaveBeenCalledTimes(priorVisibilityCalls);
    settings.dispose();

    const reopened = setup();
    const restored = reopened.rows.find((node) => node.dataset.setting === "fpsCounter")!;
    expect(reopened.settings.isOpen()).toBe(false);
    expect(reopened.fpsCounter.setVisible).toHaveBeenCalledExactlyOnceWith(true);
    expect(state(restored).textContent).toBe("Shown");
    reopened.settings.open();
    restored.click();
    expect(reopened.fpsCounter.setVisible).toHaveBeenLastCalledWith(false);
    expect(restored.attributes.get("aria-checked")).toBe("false");
    expect(state(restored).textContent).toBe("Hidden");
    expect([...stored]).toEqual([...priorStored, [key, "off"]]);
    reopened.settings.dispose();

    const disabled = setup();
    expect(disabled.fpsCounter.setVisible).toHaveBeenCalledExactlyOnceWith(false);
    expect(
      state(disabled.rows.find((node) => node.dataset.setting === "fpsCounter")!).textContent,
    ).toBe("Hidden");
    disabled.settings.dispose();
  });

  it("recreates Settings from all six choices without changing their storage", () => {
    const { rows, settings } = setup();
    const choices = Object.entries({
      aim: "off",
      fpsCounter: "on",
      move: "off",
      music: "off",
      reducedMotion: "on",
      sound: "off",
    });
    settings.open();
    for (const [setting] of choices) {
      rows.find((row) => row.dataset.setting === setting)!.click();
    }
    settings.dispose();
    const values = [...stored];
    const restored = setup();
    const checked = Object.fromEntries(
      restored.rows.map((row) => [
        row.dataset.setting,
        row.attributes.get("aria-checked") === "true" ? "on" : "off",
      ]),
    );
    expect(checked).toEqual(Object.fromEntries(choices));
    expect(restored.fpsCounter.setVisible).toHaveBeenCalledExactlyOnceWith(true);
    expect(restored.onVisibilityChange).toHaveBeenCalledExactlyOnceWith({
      aim: false,
      move: false,
    });
    expect(restored.onFeedbackChange).toHaveBeenCalledExactlyOnceWith({
      music: false,
      reducedMotion: true,
      sound: false,
    });
    expect([...stored]).toEqual(values);
    restored.settings.dispose();
  });

  it.each(["move", "reducedMotion"] as const)(
    "updates %s text with stored state and repeated activations without changing help",
    (key) => {
      stored.set(DEVICE_STORAGE_KEYS[key], "off");
      const { rows, settings } = setup();
      const row = rows.find((node) => node.dataset.setting === key)!;
      const text = row.children[1]!;
      const caption = text.children[0]!.textContent;
      const help = text.children[1]!.textContent;
      const visible = key === "move";
      expect(state(row).textContent).toBe(visible ? "Hidden" : "Off");
      settings.open();
      for (const on of [true, false, true]) {
        row.click();
        expect(state(row).textContent).toBe(
          visible ? (on ? "Shown" : "Hidden") : on ? "On" : "Off",
        );
        expect(row.attributes.get("aria-checked")).toBe(String(on));
        expect(stored.get(DEVICE_STORAGE_KEYS[key])).toBe(on ? "on" : "off");
        expect(text.children[0]!.textContent).toBe(caption);
        expect(text.children[1]!.textContent).toBe(help);
      }
      settings.dispose();
    },
  );

  it("uses injected current-state words without changing accessible checked state", () => {
    const { rows, settings } = setup({
      ...labels,
      stateHidden: "hidden-test",
      stateOff: "off-test",
      stateOn: "on-test",
      stateShown: "shown-test",
    });
    expect(state(rows[0]!).textContent).toBe("shown-test");
    expect(state(rows[2]!).textContent).toBe("on-test");
    settings.open();
    rows[0]!.click();
    rows[2]!.click();
    expect(state(rows[0]!).textContent).toBe("hidden-test");
    expect(state(rows[2]!).textContent).toBe("off-test");
    expect(rows[0]!.attributes.get("aria-checked")).toBe("false");
    expect(rows[2]!.attributes.get("aria-checked")).toBe("false");
    settings.dispose();
  });

  it("reports visibility and feedback changes through the existing separate callbacks", () => {
    const { onFeedbackChange, onVisibilityChange, rows, settings } = setup();
    settings.open();
    onFeedbackChange.mockClear();
    onVisibilityChange.mockClear();
    rows[0]!.click();
    expect(onVisibilityChange).toHaveBeenLastCalledWith({ aim: true, move: false });
    expect(onFeedbackChange).not.toHaveBeenCalled();
    rows[2]!.click();
    const off = { music: true, reducedMotion: false, sound: false };
    expect(onFeedbackChange).toHaveBeenLastCalledWith(off);
    rows[3]!.click();
    expect(onFeedbackChange).toHaveBeenLastCalledWith({ ...off, music: false });
    expect(onVisibilityChange).toHaveBeenCalledTimes(1);
    settings.dispose();
  });
});

it("registers the actual Settings switch callback for held activation and removes it on disposal", () => {
  const { onVisibilityChange, rows, settings } = setup();
  const row = rows[0]!;
  settings.open();
  onVisibilityChange.mockClear();
  const action = adaActions(settings.root).resolveHold(row as unknown as HTMLElement);
  expect(action?.rule.holdMs).toBe(500);
  expect(action?.available()).toBe(true);
  action?.activate();
  expect(state(row).textContent).toBe("Hidden");
  expect(onVisibilityChange).toHaveBeenLastCalledWith({ aim: true, move: false });
  row.click();
  expect(state(row).textContent).toBe("Shown");
  expect(onVisibilityChange.mock.calls).toEqual([
    [{ aim: true, move: false }],
    [{ aim: true, move: true }],
  ]);
  settings.dispose();
  expect(adaActions(settings.root).resolveHold(row as unknown as HTMLElement)).toBeNull();
  expect(action?.available()).toBe(false);
  action?.activate();
  row.click();
  expect(onVisibilityChange).toHaveBeenCalledTimes(2);
});

it("offers one Install button and cancels a deferred guide after closing Settings", async () => {
  let finish!: (outcome: "steps") => void;
  const pending = new Promise<"steps">((resolve) => {
    finish = resolve;
  });
  const install = vi.fn(() => pending);
  const settings = createSettings(fixtureParent(), {
    actions: fixtureAdaActions,
    build: "test-build",
    fpsCounter: fpsReadout(),
    install: {
      port: {
        install,
        offers: () => true,
        onChange: () => () => {},
        state: () => "prompt",
        stepsKind: () => "other",
      },
      steps: INSTALL_STEPS_TEXT,
    },
    labels,
    onOpenChange: vi.fn(),
    onVisibilityChange: vi.fn(),
    storage: pageLocalStore(globalThis),
  });
  settings.open();
  const actions = settings.actions as unknown as Element;
  const button = actions.querySelector('[data-action="install"]')!;
  const back = actions.querySelector('[data-action="settings-close"]')!;
  const row = button.parent!;
  expect((settings.card as unknown as Element).contains(button)).toBe(false);
  expect(actions.children).toEqual([row, back.parent]);
  // Kit's compound content holds the icon and label, laid out as the button's flex items.
  const [content] = button.children;
  expect(content?.className).toBe("ada-button-content");
  const [icon, label] = content!.children;
  expect(label?.className).toBe("ui-control-label");
  const event = new Event("click", { cancelable: true });
  Object.defineProperty(event, "target", { value: label });
  expect(button.matches(".ui-standard-button")).toBe(true);
  expect(row.children).toEqual([button]);
  expect(icon?.className).toBe("ada-install-icon");
  expect(icon?.getAttribute("aria-hidden")).toBe("true");
  expect(row.textContent).toBe(labels.install);

  const held = adaActions(settings.root).resolveHold(button as unknown as HTMLElement);
  button.disabled = true;
  button.click();
  expect(held?.available()).toBe(false);
  expect(install).not.toHaveBeenCalled();
  button.disabled = false;
  row.click();
  expect(install).not.toHaveBeenCalled();
  button.dispatchEvent(event);
  row.dispatchEvent(event);
  expect(install).toHaveBeenCalledOnce();
  expect(settings.stepsOpen()).toBe(false);
  expect(held?.available()).toBe(true);
  held?.activate();
  expect(install).toHaveBeenCalledTimes(2);
  back.click();
  finish("steps");
  await pending;
  expect(settings.stepsOpen()).toBe(false);
  expect(settings.isOpen()).toBe(false);
  expect(held?.available()).toBe(false);
  settings.dispose();
  expect(button.listeners.get("click")).toHaveLength(0);
});

it("retains the switches and restores the same footer Install action after a state change", () => {
  let installed = false;
  let notify: (() => void) | undefined;
  const stop = vi.fn();
  const settings = createSettings(fixtureParent(), {
    actions: fixtureAdaActions,
    build: "test-build",
    fpsCounter: fpsReadout(),
    install: {
      port: {
        install: async () => "dismissed",
        offers: () => !installed,
        onChange: (listener) => {
          notify = () => listener(installed ? "installed" : "prompt");
          return stop;
        },
        state: () => "prompt",
        stepsKind: () => "other",
      },
      steps: INSTALL_STEPS_TEXT,
    },
    labels,
    onOpenChange: vi.fn(),
    onVisibilityChange: vi.fn(),
    storage: pageLocalStore(globalThis),
  });
  const nodes = (node: Element): Element[] => [node, ...node.children.flatMap(nodes)];
  const modal = (settings.root as unknown as Element).children.find(
    (node) => node.className === "ada-modal",
  )!;
  const frame = modal.children[0];
  const body = settings.card as unknown as Element;
  const actions = settings.actions as unknown as Element;
  const initial = nodes(body);
  const install = actions.querySelector('[data-action="install"]')!;
  const move = initial.find((node) => node.dataset.setting === "move")!;
  const fps = initial.find((node) => node.dataset.setting === "fpsCounter")!;
  expect(fps.parent?.dataset.settingsColumn).toBe("right");
  expect(install).toBeDefined();
  installed = true;
  notify!();
  expect(actions.contains(install)).toBe(false);
  expect(nodes(settings.card as unknown as Element)).toContain(fps);
  expect(fps.parent?.dataset.settingsColumn).toBe("right");
  expect(nodes(settings.card as unknown as Element)).toContain(move);
  installed = false;
  notify!();
  expect(actions.querySelector('[data-action="install"]')).toBe(install);
  expect(body.contains(install)).toBe(false);
  expect(nodes(settings.card as unknown as Element)).toContain(fps);
  expect(fps.parent?.dataset.settingsColumn).toBe("right");
  expect(fps.listeners.get("click")).toHaveLength(1);
  expect(nodes(settings.card as unknown as Element)).toContain(move);
  expect(move.listeners.get("click")).toHaveLength(1);
  expect(modal.children[0]).toBe(frame);
  settings.dispose();
  expect(stop).toHaveBeenCalledOnce();
  expect(move.listeners.get("click")).toHaveLength(0);
});

it("isolates Settings, releases its foreground once and restores the original opener", () => {
  const { settings } = setup();
  const origin = document.createElement("button") as unknown as Element;
  (settings.root.parentElement as unknown as Element).append(origin);
  origin.focus();
  const guard = rootPressGuard(settings.root);
  const before = guard.gate.capture();
  settings.open();
  expect(before()).toBe(false);
  const modal = (settings.root as unknown as Element).children.find(
    (node) => node.className === "ada-modal",
  )!;
  const frame = dialogOf(modal.children[0]!);
  expect(currentView(settings.root)).toBe(frame);
  expect(frame.getAttribute("aria-modal")).toBe("true");
  expect(frame.contains(document.activeElement)).toBe(true);
  const opened = guard.gate.capture();
  settings.close();
  expect(opened()).toBe(false);
  expect(modal.hidden).toBe(true);
  expect(currentView(settings.root)).toBe(settings.root);
  expect(document.activeElement).toBe(origin);
  settings.close();
  settings.dispose();
});

it("publishes bound Settings and Install Steps, then returns to the same native Settings frame", async () => {
  const onOpenChange = vi.fn();
  const parent = fixtureParent();
  const append = parent.append.bind(parent);
  const published: string[][] = [];
  let assertBound: ((subtree: HTMLElement) => void) | undefined;
  const actions = (root: HTMLElement) => {
    const made = fixtureAdaActions(root);
    assertBound = made.assertBound;
    return made;
  };
  vi.spyOn(parent, "append").mockImplementation((...nodes) => {
    append(...nodes);
    const root = nodes[0] as HTMLElement;
    expect(root.isConnected).toBe(true);
    published.push(
      [...root.querySelectorAll<HTMLElement>("[data-action]")]
        .map((element) => {
          const id = element.dataset.action!;
          try {
            assertBound!(element);
            return id;
          } catch {
            return `${id} (unbound)`;
          }
        })
        .sort(),
    );
    // The Use disc mounts in its empty host, between the sticks and the cards, afterwards.
    const host = (root as unknown as Element).children.find(
      (node) => node.className === "ada-use-host",
    )!;
    expect(host.children).toEqual([]);
  });
  const settings = createSettings(parent, {
    actions,
    build: "test-build",
    fpsCounter: fpsReadout(),
    install: {
      port: {
        install: async () => "steps",
        offers: () => true,
        onChange: () => () => {},
        state: () => "prompt",
        stepsKind: () => "other",
      },
      steps: INSTALL_STEPS_TEXT,
    },
    labels,
    onOpenChange,
    onVisibilityChange: vi.fn(),
    storage: pageLocalStore(globalThis),
  });
  const children = (settings.root as unknown as Element).children;
  expect(children.indexOf(settings.useHost as unknown as Element)).toBe(children.length - 2);
  expect(published).toEqual([
    ["close-install-steps", "close-install-steps", "close-settings", "install", "settings-close"],
  ]);
  expect(settings.root.querySelector(".ada-settings-open")).toBeNull();
  settings.open();
  const root = settings.root as unknown as Element;
  const modal = root.children.find((node) => node.className === "ada-modal")!;
  const [frame, steps] = modal.children;
  const install = all(frame!).find((node) => node.dataset.action === "install")!;
  install.click();
  await Promise.resolve();
  expect(settings.stepsOpen()).toBe(true);
  expect(frame!.hidden).toBe(true);
  expect(steps!.hidden).toBe(false);
  expect(currentView(settings.root)).toBe(dialogOf(steps!));
  expect(steps!.contains(document.activeElement)).toBe(true);
  settings.closeSteps();
  expect(frame!.hidden).toBe(false);
  expect(steps!.hidden).toBe(true);
  expect(currentView(settings.root)).toBe(dialogOf(frame!));
  expect(document.activeElement).toBe(install);
  expect(onOpenChange.mock.calls).toEqual([[true]]);
  const captured = rootPressGuard(settings.root).gate.capture();
  settings.dispose();
  expect(captured()).toBe(false);
  expect(onOpenChange.mock.calls).toEqual([[true], [false]]);
});

it.each([
  ["ios", ["icon-ios-share", SETTING_ICONS.install]],
  ["other", ["icon-browser-menu", SETTING_ICONS.install]],
  ["chromiumDesktop", [SETTING_ICONS.install]],
  ["firefoxDesktop", []],
] as const)(
  "starts %s's install steps from the kit's glyph, the install icon once",
  async (kind, icons) => {
    const settings = createSettings(fixtureParent(), {
      actions: fixtureAdaActions,
      build: "test-build",
      fpsCounter: fpsReadout(),
      install: {
        port: {
          install: async () => "steps",
          offers: () => true,
          onChange: () => () => {},
          state: () => "prompt",
          stepsKind: () => kind,
        },
        steps: INSTALL_STEPS_TEXT,
      },
      labels,
      onOpenChange: vi.fn(),
      onVisibilityChange: vi.fn(),
      storage: pageLocalStore(globalThis),
    });
    settings.open();
    const modal = (settings.root as unknown as Element).children.find(
      (node) => node.className === "ada-modal",
    )!;
    const [frame, steps] = modal.children;
    all(frame!)
      .find((node) => node.dataset.action === "install")!
      .click();
    await Promise.resolve();
    expect(
      all(steps!)
        .filter((node) => node.dataset.icon !== undefined && !node.hidden)
        .map((node) => node.dataset.icon),
    ).toEqual(icons);
    settings.dispose();
  },
);

it.each(["card", "steps"] as const)(
  "rolls back Settings before publication when the %s frame's audit fails and releases its bindings",
  (failing) => {
    const disposals: ReturnType<typeof vi.fn>[] = [];
    const actions = (root: HTMLElement) => {
      const made = fixtureAdaActions(root);
      const watch = <View extends { dispose(): void }>(view: View): View => {
        const dispose = vi.fn(view.dispose);
        disposals.push(dispose);
        return { ...view, dispose };
      };
      const button = made.button;
      const formRow = made.formRow;
      vi.spyOn(made, "button").mockImplementation((options) => watch(button(options)));
      vi.spyOn(made, "formRow").mockImplementation((options) => watch(formRow(options)));
      const assertBound = made.assertBound;
      vi.spyOn(made, "assertBound").mockImplementation((subtree) => {
        const frame = subtree as unknown as Element;
        const steps = all(frame).some((node) => node.dataset.action === "close-install-steps");
        if (steps === (failing === "steps")) {
          throw new Error("Discrete control has no action binding");
        }
        assertBound(subtree);
      });
      return made;
    };
    const parent = fixtureParent();
    const append = vi.spyOn(parent, "append");
    expect(() =>
      createSettings(parent, {
        actions,
        build: "test-build",
        fpsCounter: fpsReadout(),
        labels,
        onOpenChange: vi.fn(),
        onVisibilityChange: vi.fn(),
        storage: pageLocalStore(globalThis),
      }),
    ).toThrow("no action binding");
    expect(append).not.toHaveBeenCalled();
    expect(disposals.length).toBeGreaterThan(0);
    for (const dispose of disposals) {
      expect(dispose).toHaveBeenCalledOnce();
    }
  },
);

it("rejects an externally inserted unbound Settings launcher before entry focus", () => {
  const { settings } = setup();
  const launcher = document.createElement("button");
  settings.card.append(launcher);
  const focusedBefore = document.activeElement;
  expect(() => settings.open()).toThrow("no action binding");
  expect(document.activeElement).toBe(focusedBefore);
  settings.dispose();
});

it("audits Settings and Install Steps entry scopes while retaining external binding ownership", async () => {
  const settings = createSettings(fixtureParent(), {
    actions: fixtureAdaActions,
    build: "test-build",
    fpsCounter: fpsReadout(),
    install: {
      port: {
        install: async () => "steps",
        offers: () => true,
        onChange: () => () => {},
        state: () => "prompt",
        stepsKind: () => "other",
      },
      steps: INSTALL_STEPS_TEXT,
    },
    labels,
    onOpenChange: vi.fn(),
    onVisibilityChange: vi.fn(),
    storage: pageLocalStore(globalThis),
  });
  const launcher = document.createElement("button");
  settings.card.append(launcher);
  const rootActions = adaActions(settings.root);
  const unbindExternal = rootActions.bind({ activate: vi.fn(), available: () => true }, launcher);
  const audit = vi.spyOn(rootActions, "assertBound");
  settings.open();
  const modal = (settings.root as unknown as Element).children.find(
    (node) => node.className === "ada-modal",
  )!;
  const [card, steps] = modal.children;
  expect(audit.mock.calls.map(([scope]) => scope)).toEqual([card]);
  const install = (settings.actions as unknown as Element).querySelector(
    '[data-action="install"]',
  )!;
  install.click();
  await Promise.resolve();
  expect(audit.mock.calls.map(([scope]) => scope)).toEqual([card, steps]);
  settings.closeSteps();
  expect(audit.mock.calls.map(([scope]) => scope)).toEqual([card, steps, card]);
  expect(audit.mock.calls.every(([scope]) => scope !== settings.root)).toBe(true);
  unbindExternal();
  settings.dispose();
});

it("shows the Use disc's refused face as one frame over a held press's strip", () => {
  const selector = ".ada-controls .ada-use[data-use-refused] > .ui-hud-disc-face{";
  const refused = SETTINGS_STYLE.split(selector)[1]!;
  const rule = refused.slice(0, refused.indexOf("}"));
  expect(rule).toContain("background-image:var(--ada-hud-disc-refused-image)");
  expect(rule).toContain("background-size:100% 100%");
  expect(rule).toContain("animation:none");
});

it("keeps each row's outset focus ring inside the scrolling rows and body without moving them", () => {
  const selector = ".ada-controls [data-dialog=settings] .ada-settings-rows{";
  const rows = SETTINGS_STYLE.split(selector)[1]!;
  const rule = rows.slice(0, rows.indexOf("}"));
  // The ring's whole depth, FOCUS_RING.outset (4), as a pad its negative margin cancels; the sides
  // add a base px for the Kit's whole-pixel row placement.
  expect(FOCUS_RING.outset).toBe(4);
  const depth = units(FOCUS_RING.outset);
  const side = units(FOCUS_RING.outset + 1);
  expect(rule).toContain(`margin:calc(-1 * ${depth}) calc(-1 * ${side})`);
  expect(rule).toContain(`padding:${depth} ${side}`);
  expect(rule).toContain("width:auto");
  // Above the card content's 100% cap on its children.
  expect(SETTINGS_STYLE).toContain(
    `.ui-modal-content >\n  .ada-settings-rows{\n  max-width:calc(100% + 2 * ${side})\n}`,
  );
  expect(rule).toContain("overflow-x:hidden");
  expect(rule).toContain("overflow-y:auto");
  // The card body clips too: each edge reaches out by the ring's depth over an equal pad.
  const body = SETTINGS_STYLE.split("[data-dialog=settings] > .ui-modal-body{")[1]!;
  const bodyRule = body.slice(0, body.indexOf("}"));
  expect(bodyRule).toContain(`- ${units(FOCUS_RING.outset)})`);
  expect(bodyRule).toContain(`+ 2 * ${units(FOCUS_RING.outset)})`);
  expect(bodyRule).toContain(`padding-block:${units(FOCUS_RING.outset)}`);
});
