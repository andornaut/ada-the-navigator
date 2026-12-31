import { existsSync } from "node:fs";
import { setImmediate } from "node:timers/promises";

import { createRequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import { actionRootOf } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { DIALOGUE_CHOICE_STACK_CLASS } from "@andornaut/game-kit/runtime/web/ui/dom/dialoguePanel";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ANDROMEDA_STATION_TOPICS } from "../../data/andromeda.ts";
import { CONTENT } from "../../data/content.ts";
import { ECONOMY } from "../../data/economy.ts";
import { storyCallCopy } from "../../data/storyCalls.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import { worldNearestSettlerStation } from "../../model/andromeda/places/index.ts";
import { ensureStation } from "../../model/flight/index.ts";
import { GameModel } from "../../model/game/index.ts";
import { storyCallPanel } from "../../model/game/storyCalls.ts";
import {
  type DialogueState,
  type InteractionContext,
  InteractionConversation,
  interactionCopy,
  isCartwheelDockingTalkPage,
} from "../../model/index.ts";
import { flightStationContext } from "../../model/stations/index.ts";
import { HUB_STATION } from "../../model/stations/primary/index.ts";
import { SAVE_RESTORE } from "../../saving/index.ts";
import { supportEntropy } from "../../testing/launch.ts";
import { finishedPanel, topicConversationVisits } from "../../testing/topicConversations.ts";
import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { createAdaActionRoot } from "../actions/index.ts";
import { currentView, enterPressView, rootPressGuard } from "../actions/pressScope.ts";
import { ADA_FACED_TEXT_BUTTON } from "../buttonPresentation.ts";
import { createDialoguePaging, createDialoguePanel } from "../dialoguePanel.ts";
import {
  STORY_PORTRAITS,
  storyPortrait,
  storyPortraitFrame,
  storyTabColour,
} from "../dialoguePortraits.ts";
import * as refusal from "../refusal.ts";
import { createStationTalk, type StationTalkVisit } from "../station/stationTalk.ts";
import { createConversationBox, createInteractionCard } from "./conversation.ts";

const resolveHold = (root: HTMLElement, target: EventTarget | null) =>
  actionRootOf(root)?.resolveHold(target) ?? null;

// The Kit action groups arrange their faces in layout, which these fixtures lack: each group's
// element holds its faces, and fit and dispose do nothing.
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/actionGroup", async (original) => ({
  ...(await original()),
  bindActionGroupFit: () => ({ dispose() {}, fit() {} }),
}));

// The paging footer's buttons in screen order, each on its own face.

class Element {
  getBoundingClientRect() {
    return { height: 0, width: 0 };
  }
  // Unlaid out: no layout box, so layout leaves its placement to the next fit.
  getClientRects() {
    return [];
  }
  get isConnected(): boolean {
    return this === (document.body as unknown as Element) || (this.parent?.isConnected ?? false);
  }
  get parentElement() {
    return this.parent;
  }
  readonly attributes = new Map<string, string>();
  children: Element[] = [];
  parent: Element | null = null;
  get ownerDocument() {
    return document;
  }
  get parentNode() {
    return this.parent;
  }
  get nextSibling(): Element | null {
    return this.parent?.children[this.parent.children.indexOf(this) + 1] ?? null;
  }
  dispatchEvent(event: Event): boolean {
    for (const listener of this.listeners.get(event.type) ?? []) {
      listener(event as PointerEvent);
    }
    return !event.defaultPrevented;
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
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
  className = "";
  readonly classList = {
    add: (...names: string[]) => {
      this.className += ` ${names.join(" ")}`;
    },
    remove: (...names: string[]) => {
      for (const name of names) {
        this.classList.toggle(name, false);
      }
    },
    toggle: (name: string, force = !this.className.split(" ").includes(name)) => {
      const names = new Set(this.className.split(" ").filter(Boolean));
      if (force) {
        names.add(name);
      } else {
        names.delete(name);
      }
      this.className = [...names].join(" ");
      return force;
    },
  };
  readonly dataset: Record<string, string> = {};
  hidden = false;
  disabled = false;
  tabIndex = 0;
  get inert() {
    return this.attributes.has("inert");
  }
  set inert(value: boolean) {
    this.toggleAttribute("inert", value);
  }
  hasAttribute(name: string) {
    return name === "hidden" ? this.hidden : this.attributes.has(name);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  getAttributeNames() {
    return [...this.attributes.keys()];
  }
  closest(selector: string): Element | null {
    return (selector.includes("[hidden]") && this.hidden) ||
      (selector.includes("[inert]") && this.inert)
      ? this
      : (this.parent?.closest(selector) ?? null);
  }
  matches(selector: string): boolean {
    return selector.split(",").some((part) => {
      const rule = part.trim();
      return (
        rule === this.tag ||
        (rule === ":disabled" && this.disabled) ||
        (rule === "[data-action]" && "action" in this.dataset)
      );
    });
  }
  readonly listeners = new Map<string, ((event: Partial<PointerEvent>) => void)[]>();
  readonly style = Object.assign({} as Record<string, string>, {
    removeProperty: vi.fn(),
    setProperty: vi.fn(),
  });
  #text = "";
  get textContent(): string {
    return this.#text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.replaceChildren();
    this.#text = value;
  }
  addEventListener(type: string, callback: (event: Partial<PointerEvent>) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback]);
  }
  removeEventListener(type: string, callback: (event: Partial<PointerEvent>) => void) {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((listener) => listener !== callback),
    );
  }
  append(...nodes: (Element | string)[]) {
    for (const node of nodes) {
      this.insertBefore(
        typeof node === "string"
          ? Object.assign(new Element("#text"), { textContent: node })
          : node,
        null,
      );
    }
  }
  readonly setPointerCapture = vi.fn();
  dispatch(type: string, values: Partial<PointerEvent> = {}) {
    const event = {
      button: 0,
      clientX: 0,
      clientY: 0,
      detail: 1,
      isPrimary: false,
      pointerId: 7,
      pointerType: "touch",
      preventDefault: vi.fn(),
      stopImmediatePropagation: vi.fn(),
      stopPropagation: vi.fn(),
      ...values,
    };
    this.listeners.get(type)?.forEach((callback) => callback(event));
  }
  click() {
    this.dispatch("click", { detail: 0 });
  }
  focus() {
    (document as unknown as { activeElement: Element | null }).activeElement = this;
  }
  querySelectorAll(selector: string): Element[] {
    return this.all().filter((node) => node.matches(selector));
  }
  querySelector(selector: string): Element | null {
    return (
      this.all().find((node) =>
        selector === "button"
          ? node.tag === "button"
          : node.className.split(" ").includes(selector.slice(1)),
      ) ?? null
    );
  }
  readonly tag: string;
  constructor(tag: string) {
    this.tag = tag;
  }
  all(): Element[] {
    return this.children.flatMap((node) => [node, ...node.all()]);
  }
  remove() {
    if (this.parent) {
      this.parent.children.splice(this.parent.children.indexOf(this), 1);
    }
    this.parent = null;
  }
  replaceChildren(...nodes: (Element | string)[]) {
    this.#text = "";
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...nodes);
  }
  toggleAttribute(name: string, on: boolean) {
    if (on) {
      this.attributes.set(name, "");
    } else {
      this.attributes.delete(name);
    }
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
}
afterEach(() => {
  if (typeof document !== "undefined") {
    document.body?.replaceChildren();
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const setup = (host?: Element) => {
  const body = new Element("body");
  if (host) {
    body.append(host);
  }
  vi.stubGlobal(
    "document",
    Object.assign(new EventTarget(), {
      activeElement: null,
      body,
      createElement: (tag: string) =>
        Object.assign(new Element(tag), {
          decode: () => Promise.reject(new Error("This fixture does not decode images")),
        }),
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
        clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
        getComputedStyle: () => ({ getPropertyValue: () => "1" }),
        performance: { now: () => Date.now() },
        setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
      }),
      getElementById: () => host ?? null,
      hidden: false,
    }),
  );
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
};
const ambientLine = {
  elapsed: 0,
  key: "instance:0",
  mood: "neutral",
  name: "Penny",
  named: false,
  side: "left",
  speaker: "penny",
  text: "A line",
} as const;
function ambientFixture() {
  vi.useFakeTimers();
  const host = new Element("div");
  setup(host);
  let physical: Element | null = null;
  Object.assign(document, { elementFromPoint: () => physical });
  let status: "ready" | "loading" = "ready";
  const required = createRequiredLoading([{ retry() {}, status: () => status }]);
  const root = host as unknown as HTMLElement;
  const attachment = createAdaActionRoot(
    {
      allowNonPrimaryTouch: true,
      pointerRelease: { resolvePointer: () => undefined },
      required: {
        ready: () => required.state.kind === "ready",
        subscribe: (invalidate) => required.subscribe(invalidate),
      },
    },
    root,
  );
  const dismiss = vi.fn();
  const box = createConversationBox(dismiss);
  box.render(ambientLine, true, true);
  const button = host.children[0]!;
  physical = button;
  const event = (type: string, values: Record<string, unknown> = {}) => {
    const result = new Event(type, { cancelable: true });
    for (const [key, value] of Object.entries({
      button: 0,
      clientX: 0,
      clientY: 0,
      detail: type === "click" ? 1 : 0,
      isPrimary: false,
      pointerId: 7,
      pointerType: "touch",
      target: button,
      ...values,
    })) {
      Object.defineProperty(result, key, { value });
    }
    return result;
  };
  const down = (values = {}) => {
    const e = event("pointerdown", values);
    document.dispatchEvent(e);
    host.dispatchEvent(e);
  };
  const up = (values = {}) => document.dispatchEvent(event("pointerup", values));
  const click = (values = {}) => {
    const e = event("click", values);
    host.dispatchEvent(e);
    if (!e.defaultPrevented) {
      button.dispatchEvent(e);
    }
    return e;
  };
  return {
    box,
    button,
    click,
    dismiss,
    dispose: () => {
      box.dispose();
      attachment.dispose();
      required.dispose();
    },
    down,
    event,
    host,
    ready: (value: boolean) => {
      status = value ? "ready" : "loading";
      required.invalidate();
    },
    resolve: () => resolveHold(root, button as unknown as EventTarget),
    setPhysical: (element: Element | null) => {
      physical = element;
    },
    up,
  };
}

// A panel's Previous and Next, which the caller owns.
const paging = () => ({
  next: document.createElement("button"),
  previous: document.createElement("button"),
});

function connectedParent(): Element {
  const parent = new Element("div");
  document.body.append(parent as unknown as HTMLElement);
  return parent;
}

describe("shared Earth and space dialogue presentation", () => {
  it("skins the Kit hosted panel's text column, choices and paging row in its card", () => {
    setup();
    const panel = createDialoguePanel({ paging: paging(), title: "Dialogue" });
    try {
      expect(panel.panel.parentElement).toBe(panel.body);
      expect(panel.body.parentElement).toBe(panel.card);
      // The paging row is the body's own, under the panel until a fork puts it in the choices.
      expect(panel.panel.children).toEqual([panel.copy, panel.choices]);
      expect(panel.controls.parentElement?.className).toBe("ada-dialogue-paging-row");
      expect(panel.copy.className).toContain("ada-story-copy");
      expect(panel.choices.className).toContain("ada-story-choices");
      expect(panel.controls.className).toContain("ada-dialogue-controls");
      // Without its own close X, the panel's title heads its text column.
      expect(panel.copy.children[0]).toBe(panel.title);
    } finally {
      panel.dispose();
    }
  });

  describe("page controls in a laid-out panel", () => {
    // Every shown face 100 by 48 in a 656 panel at one CSS px a unit.
    const FACE = { height: 48, width: 100 };
    const PANEL_WIDTH = 656;
    class LaidOutElement extends Element {
      readonly properties = new Map<string, string>();
      override readonly style = Object.assign({} as Record<string, string>, {
        getPropertyPriority: () => "",
        getPropertyValue: (name: string) => this.properties.get(name) ?? "",
        removeProperty: vi.fn((name: string) => this.properties.delete(name)),
        setProperty: vi.fn((name: string, value: string) => this.properties.set(name, value)),
      });
      get childNodes() {
        return this.children;
      }
      override getClientRects() {
        return [{}] as never[];
      }
      /** The face's press outset toward side, in units. */
      outset(side: string) {
        return Number(this.properties.get(`--ui-action-outset-${side}`));
      }
    }
    const SIDES = ["bottom", "left", "right", "top"];
    // A panel with these choices and page controls, its choice column's content taller than the
    // column by overflow and by whatever the last page control's press area adds.
    function laidOut(options: {
      choices: number;
      next?: boolean;
      overflow?: number;
      previous?: boolean;
      width?: number;
    }) {
      const { choices: count, next = false, overflow = 0, previous = false } = options;
      setup();
      const width = options.width ?? FACE.width;
      vi.stubGlobal(
        "document",
        Object.assign(document, { createElement: (tag: string) => new LaidOutElement(tag) }),
      );
      Object.assign(document.defaultView!, {
        getComputedStyle: (element: Element) => ({
          boxSizing: "border-box",
          getPropertyValue: () => "1",
          height: `${FACE.height}px`,
          width: element.className.includes("ui-dialogue-panel")
            ? `${PANEL_WIDTH}px`
            : `${width}px`,
        }),
      });
      const buttons = paging();
      buttons.next.hidden = !next;
      buttons.previous.hidden = !previous;
      const panel = createDialoguePanel({ paging: buttons, title: "Dialogue" });
      document.body.append(panel.frame);
      const column = panel.choices as unknown as LaidOutElement;
      const [start, end] = [buttons.previous, buttons.next].map(
        (button) => button.parentElement as unknown as LaidOutElement,
      ) as [LaidOutElement, LaidOutElement];
      const shown = [start, end].filter((face) => !(face.children[0] as Element).hidden);
      Object.defineProperties(column, {
        clientHeight: { value: 160 },
        scrollHeight: {
          get: () =>
            160 + overflow + Math.max(0, ...shown.map((face) => face.outset("bottom") || 0)),
        },
      });
      panel.setChoices(Array.from({ length: count }, () => document.createElement("button")));
      panel.fit();
      return { column, controls: panel.controls, panel, shown };
    }
    const scrolls = (column: Element) => column.hasAttribute("data-ui-scrolls");

    it.each([
      { name: "Previous under choices", options: { choices: 2, previous: true } },
      { name: "Next under choices", options: { choices: 2, next: true } },
      { name: "both in a row", options: { choices: 2, next: true, previous: true } },
      { name: "both stacked", options: { choices: 2, next: true, previous: true, width: 250 } },
      { name: "both on a linear page", options: { choices: 0, next: true, previous: true } },
    ])("keeps each press area on its face: $name", ({ name, options }) => {
      const { column, controls, panel, shown } = laidOut(options);
      try {
        expect(controls.getAttribute("data-ui-action-axis")).toBe(
          name === "both stacked" ? "stack" : "row",
        );
        for (const face of shown) {
          expect(SIDES.map((side) => face.outset(side))).toEqual([0, 0, 0, 0]);
        }
        expect(scrolls(column)).toBe(false);
      } finally {
        panel.dispose();
      }
    });

    it("still scrolls a choice column whose content is taller than it", () => {
      const { column, panel } = laidOut({ choices: 2, overflow: 40, previous: true });
      try {
        expect(scrolls(column)).toBe(true);
      } finally {
        panel.dispose();
      }
    });
  });

  it("uses Trista and Bini profiles for Mom and Dad without changing spoken family addresses", () => {
    setup();
    const panel = createDialoguePanel({
      close: document.createElement("button"),
      paging: paging(),
      title: "Dialogue",
    });
    for (const [address, name, key, url] of [
      ["Mom", "Trista", "mom", "trista"],
      ["Dad", "Bini", "dad", "mr-b"],
    ] as const) {
      panel.showLine(address, `Hello, ${address}.`);
      expect(panel.copy.querySelector(".ada-story-tab")?.textContent).toBe(name);
      expect(panel.copy.querySelector(".ada-story-paragraph")?.textContent).toBe(
        `Hello, ${address}.`,
      );
      const portrait = storyPortrait(address)!;
      expect(portrait.speaker).toBe(key);
      expect(storyPortraitFrame(true, portrait, 0)).toBe(1);
      expect(STORY_PORTRAITS[key]?.url).toBe(`/art/portraits/${url}.png`);
      expect(
        existsSync(new URL(`../../../public${STORY_PORTRAITS[key]!.url}`, import.meta.url)),
      ).toBe(true);
    }
  });

  it("shows Ada's happy face for a happy line and her neutral face for the rest", () => {
    setup();
    const panel = createDialoguePanel({
      close: document.createElement("button"),
      paging: paging(),
      title: "Dialogue",
    });
    const face = panel.copy.querySelector<HTMLElement>(".ada-story-portrait")!;
    panel.showLine("Ada", "Wow!", "story", "happy");
    const happy = face.style.background;
    panel.showLine("Ada", "Hello.");
    expect(face.style.background).not.toBe(happy);
  });

  it.each([
    {
      first: { key: "dollop", name: "Dollop", rect: [0, 33, 32, 32] },
      home: "Phantom",
      second: { key: "blurb-settler", name: "Blurbs", rect: [0, 0, 32, 32] },
      url: "/art/phantom/portraits/phantom-full.png",
    },
    {
      first: { key: "cog", name: "Cog", rect: [0, 0, 32, 32] },
      home: "Andromeda",
      second: { key: "dial", name: "Dial", rect: [33, 0, 32, 32] },
      third: { key: "settler", name: "Wick", rect: [0, 66, 96, 32] },
      url: "/art/andromeda/portraits/andromeda-full.png",
    },
  ])(
    "shares the $home page and paints only the current speaker's whole strip",
    async ({ first, second, third, url }) => {
      setup();
      const panel = createDialoguePanel({
        close: document.createElement("button"),
        paging: paging(),
        title: "Dialogue",
      });
      const face = panel.copy.querySelector<HTMLElement>(".ada-story-portrait")!;
      const setProperty = vi.fn();
      Object.assign(face.style, { removeProperty: vi.fn(), setProperty });
      let finishPage = () => {};
      const loading = new Promise<void>((resolve) => {
        finishPage = resolve;
      });
      const decode = vi.fn(() => loading);
      const drawImage = vi.fn();
      const createElement = document.createElement.bind(document);
      const create = vi.spyOn(document, "createElement").mockImplementation((tag: string) => {
        const node = createElement(tag);
        if (tag === "img") {
          Object.assign(node, { decode });
        } else if (tag === "canvas") {
          Object.assign(node, {
            getContext: () => ({ drawImage }),
            toDataURL: () => `data:image/png;base64,${drawImage.mock.lastCall![1]}`,
          });
        }
        return node;
      });
      if (third) {
        decode.mockRejectedValueOnce(new Error("Page decode failed"));
        panel.showLine(first.name, "First attempt");
        await setImmediate();
        panel.showLine(first.name, "Same selection");
        expect(decode).toHaveBeenCalledOnce();
        expect(drawImage).not.toHaveBeenCalled();
        expect(setProperty).not.toHaveBeenCalled();
        panel.showLine(undefined, "Narration");
      }
      panel.showLine(first.name, "First line");
      expect(face.dataset.speaker).toBe(first.key);
      panel.showLine(second.name, "Second line");
      expect(face.dataset.speaker).toBe(second.key);
      expect(panel.copy.querySelector(".ada-story-tab")?.textContent).toBe(second.name);
      expect(decode).toHaveBeenCalledTimes(third ? 2 : 1);
      const imageIndex = create.mock.calls.findLastIndex(([tag]) => tag === "img");
      const image = create.mock.results[imageIndex]!.value as HTMLImageElement;
      expect(image.src).toBe(url);
      expect(setProperty).not.toHaveBeenCalled();
      finishPage();
      await vi.waitFor(() =>
        expect(setProperty).toHaveBeenCalledExactlyOnceWith(
          "--ada-portrait-crop-image",
          `url("data:image/png;base64,${second.rect[0]}")`,
        ),
      );
      const draw = ({ rect }: typeof first) => [image, ...rect, 0, 0, rect[2], rect[3]];
      expect(drawImage.mock.calls).toEqual([draw(first), draw(second)]);
      if (third) {
        panel.showLine(third.name, "Third line");
        expect(face.dataset.speaker).toBe(third.key);
        await vi.waitFor(() => expect(drawImage.mock.lastCall).toEqual(draw(third)));
      }
      panel.dispose();
    },
  );

  it("changes portrait and name with the actual line speaker and leaves narration unnamed", () => {
    setup();
    const panel = createDialoguePanel({
      close: document.createElement("button"),
      paging: paging(),
      title: "Dialogue",
    });
    panel.showLine("Rivet", "A line");
    expect(panel.copy.querySelector<HTMLElement>(".ada-story-portrait")?.dataset.speaker).toBe(
      "rivet",
    );
    expect(panel.copy.querySelector(".ada-story-tab")?.textContent).toBe("Rivet");
    panel.showLine("Ada", "Her reply");
    expect(panel.copy.querySelector<HTMLElement>(".ada-story-portrait")?.dataset.speaker).toBe(
      "ada",
    );
    expect(panel.copy.querySelector(".ada-story-tab")?.textContent).toBe("Ada");
    panel.showLine(undefined, "Narration");
    expect((panel.copy.querySelector(".ada-story-tab") as HTMLElement).hidden).toBe(true);
    expect((panel.copy.querySelector(".ada-story-frame") as HTMLElement).hidden).toBe(true);
  });
  it("shows a station-specific name while using only the canonical keeper portrait and tab", () => {
    setup();
    const panel = createDialoguePanel({
      close: document.createElement("button"),
      paging: paging(),
      title: "Station",
    });
    panel.showLine(
      { displayName: "Station-specific keeper", portraitName: "Slate" },
      "Current greeting",
    );
    expect(panel.copy.querySelector(".ada-story-tab")?.textContent).toBe("Station-specific keeper");
    expect(panel.copy.querySelector<HTMLElement>(".ada-story-tab")?.style.background).toBe(
      storyTabColour("Slate"),
    );
    expect(panel.copy.querySelector<HTMLElement>(".ada-story-portrait")?.dataset.speaker).toBe(
      "slate",
    );
    expect(panel.copy.querySelector<HTMLElement>(".ada-story-frame")?.hidden).toBe(false);
    expect(panel.copy.querySelector(".ada-story-paragraph")?.textContent).toBe("Current greeting");
    panel.showLine("Ada", "Her reply");
    expect(panel.copy.querySelector(".ada-story-tab")?.textContent).toBe("Ada");
    expect(panel.copy.querySelector<HTMLElement>(".ada-story-portrait")?.dataset.speaker).toBe(
      "ada",
    );
  });
  it("offers Loom's topics on the greeting's page and Previous returns from an answer without an outcome", () => {
    setup();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const choose = vi.fn();
    const interaction = createInteractionCard(parent as unknown as HTMLElement, {
      choose,
      close: vi.fn(),
      reducedMotion: () => false,
      skip: vi.fn(),
    });
    interaction.show(4, {
      choices: [{ id: "continue", label: CONTENT.labels.continue }],
      context: "needle.arrival",
      text: "",
      title: "Elder Loom",
    });
    const button = (label: string) =>
      parent
        .all()
        .find((node) => node.tag === "button" && !node.hidden && node.textContent === label);
    const paragraph = () =>
      parent.all().find((node) => node.className.split(" ").includes("ada-story-paragraph"))!
        .textContent;
    expect(button("Ask more")).toBeUndefined();
    expect(button("Previous")).toBeUndefined();
    const skip = parent.all().find((node) => node.dataset.action === "dialogue-skip")!;
    expect(skip.hidden).toBe(true);
    const greeting = paragraph();
    expect(greeting).toContain("Welcome to Needle");
    expect(button("Who flies here?")).toBeDefined();
    expect(button("How do pilots learn?")).toBeDefined();
    expect(button("Next")).toBeUndefined();
    button("Who flies here?")!.click();
    expect(paragraph()).toContain("We Avi fly");
    button("Previous")!.click();
    expect(paragraph()).toBe(greeting);
    expect(button("Previous")).toBeUndefined();
    expect(button("Who flies here?")).toBeDefined();
    expect(choose).not.toHaveBeenCalled();

    button("Who flies here?")!.click();
    button("Done")!.click();
    expect(paragraph()).toBe(greeting);
    expect(button("Previous")).toBeUndefined();
    const completed = parent
      .all()
      .find((node) => node.getAttribute("aria-label") === "Who flies here?, Topic completed");
    expect(completed).toBeDefined();
    expect(button("How do pilots learn?")).toBeDefined();
    button("Ask about the disk")!.click();
    expect(paragraph()).toBe("I'm looking for a shining disk.");
    expect(choose).not.toHaveBeenCalled();
    interaction.dispose();
  });

  it("holds a story call to its pages, past a guard on presses meant for flight", () => {
    setup();
    vi.useFakeTimers();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const view = Object.assign(document.defaultView!, { Element });
    const press = (type: string) =>
      view.dispatchEvent(Object.assign(new Event(type), { code: "KeyW", key: "w" }));
    const options = {
      choose: vi.fn(),
      close: vi.fn(),
      reducedMotion: () => false,
      skip: vi.fn(),
      turnCallPage: vi.fn(),
    };
    const interaction = createInteractionCard(parent as unknown as HTMLElement, options);
    const button = (label: string) =>
      parent
        .all()
        .find((node) => node.tag === "button" && !node.hidden && node.textContent === label);
    const page = () =>
      lines.findIndex(
        ({ text }) =>
          text ===
          parent.all().find((node) => node.className.split(" ").includes("ada-story-paragraph"))!
            .textContent,
      );
    const call = "call:flagshipSurrender";
    const { lines } = storyCallCopy(call);
    press("keydown");
    interaction.show(6, storyCallPanel(call));
    const skip = parent.all().find((node) => node.dataset.action === "dialogue-skip")!;
    const close = parent
      .all()
      .find((node) => node.tag === "button" && node.getAttribute("aria-label") === "Close");
    expect(close?.hidden ?? true).toBe(true);
    // Too early, then with the key still held.
    button("Next")!.click();
    skip.click();
    vi.advanceTimersByTime(600);
    button("Next")!.click();
    expect(page()).toBe(0);
    press("keyup");
    interaction.back();
    expect(page()).toBe(0);
    button("Next")!.click();
    expect(page()).toBe(1);
    expect(options.turnCallPage).toHaveBeenLastCalledWith(1);
    interaction.back();
    expect(page()).toBe(0);
    // Skip stops at the last page, which Ada leaves by its action.
    const next = button("Next");
    skip.click();
    expect(page()).toBe(lines.length - 1);
    expect(options.turnCallPage).toHaveBeenLastCalledWith(lines.length - 1);
    expect(skip.hidden).toBe(true);
    expect(button("Next")).toBeUndefined();
    expect(button("Previous")).toBeDefined();
    expect(options.choose).not.toHaveBeenCalled();
    // The action takes Next's place in the paging row, with no choice column.
    expect(button("Take the holodisk")).toBe(next);
    button("Take the holodisk")!.click();
    expect(options.choose).toHaveBeenCalledExactlyOnceWith("continue");
    expect(options.close).not.toHaveBeenCalled();
    expect(options.skip).not.toHaveBeenCalled();
    interaction.dispose();
  });

  it("plays a line's own sound once, as its page opens", () => {
    setup();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const playLine = vi.fn();
    const interaction = createInteractionCard(parent as unknown as HTMLElement, {
      choose: vi.fn(),
      close: vi.fn(),
      playLine,
      reducedMotion: () => false,
      skip: vi.fn(),
    });
    const panel: DialogueState = {
      choices: [{ id: "continue", label: CONTENT.labels.continue }],
      context: "friend:6:talk:1",
      text: "",
      title: "Admiral Archie",
    };
    const next = () =>
      parent
        .all()
        .find((node) => node.tag === "button" && !node.hidden && node.textContent === "Next")!
        .click();
    interaction.show(6, panel);
    next();
    expect(playLine).not.toHaveBeenCalled();
    next();
    interaction.show(6, panel);
    expect(playLine.mock.calls).toEqual([["squeak"]]);
    next();
    expect(playLine).toHaveBeenCalledOnce();
    interaction.dispose();
  });

  it("opens a continued story call on the page it kept", () => {
    setup();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const interaction = createInteractionCard(parent as unknown as HTMLElement, {
      choose: vi.fn(),
      close: vi.fn(),
      reducedMotion: () => false,
      skip: vi.fn(),
    });
    const call = "call:flagshipAttack";
    interaction.show(6, { ...storyCallPanel(call), page: 1 });
    expect(
      parent.all().find((node) => node.className.split(" ").includes("ada-story-paragraph"))!
        .textContent,
    ).toBe(storyCallCopy(call).lines[1]!.text);
    interaction.dispose();
  });

  it("keeps a story Interaction card's tint off its topic answers", () => {
    setup();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const interaction = createInteractionCard(parent as unknown as HTMLElement, {
      choose: vi.fn(),
      close: vi.fn(),
      reducedMotion: () => false,
      skip: vi.fn(),
    });
    interaction.show(4, {
      choices: [{ id: "continue", label: CONTENT.labels.continue }],
      context: "needle.arrival",
      presentation: { category: "story" },
      text: "",
      title: "Elder Loom",
    });
    const button = (label: string) =>
      parent
        .all()
        .find((node) => node.tag === "button" && !node.hidden && node.textContent === label)!;
    const quest = () =>
      parent.all().find((node) => node.className.split(" ").includes("ada-dialogue-panel"))!.dataset
        .quest;
    expect(quest()).toBe("story");
    button("Who flies here?").click();
    expect(quest()).toBeUndefined();
    button("Done").click();
    expect(quest()).toBe("story");
    interaction.dispose();
  });

  it("commits a listed conversation as its end screen shows and returns it to its list", () => {
    setup();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const panel: DialogueState = {
      choices: [{ id: "continue", label: CONTENT.labels.continue }],
      context: "grower",
      presentation: { category: "story" },
      text: "",
      title: "Grower",
    };
    const choose = vi.fn(() => interaction.show(1, finishedPanel(1, panel)));
    const close = vi.fn(() => interaction.show(1, null));
    const interaction = createInteractionCard(parent as unknown as HTMLElement, {
      choose,
      close,
      nextStep: () => "Go to the workshop",
      reducedMotion: () => false,
      skip: choose,
    });
    const button = (label: string) =>
      parent
        .all()
        .find(
          (node) => node.tag === "button" && !node.hidden && node.textContent?.startsWith(label),
        )!;
    const text = () =>
      parent.all().find((node) => node.className.split(" ").includes("ada-story-paragraph"))!
        .textContent;
    interaction.show(1, panel);
    button("Ask who can help").click();
    button("Skip").click();
    expect(choose).toHaveBeenCalledOnce();
    expect(text()).toBe("The food's aboard. Next stop, the workshop.");
    button("Done").click();
    const story = button("Ask who can help");
    expect(story.getAttribute("aria-label")).toBe("Ask who can help, Topic completed");
    expect(story.className).not.toContain("ada-story-route");
    story.click();
    button("Skip").click();
    button("Done").click();
    expect(choose).toHaveBeenCalledOnce();
    expect(close).not.toHaveBeenCalled();
    const leave = button("Go to the workshop");
    expect(leave.className).toContain("ada-leave");
    expect(leave.className).toContain("ada-story-route");
    leave.click();
    expect(close).toHaveBeenCalledOnce();
    expect(interaction.isOpen()).toBe(false);
    interaction.show(1, panel);
    expect(button("Ask who can help").getAttribute("aria-label")).toBeNull();
    interaction.dispose();
  });

  it("hides Skip at material decisions and cannot bypass or select an outcome", () => {
    setup();
    const parent = connectedParent();
    const choose = vi.fn(),
      skip = vi.fn();
    fixtureActionRoot(parent);
    const interaction = createInteractionCard(parent as unknown as HTMLElement, {
      choose,
      close: vi.fn(),
      reducedMotion: () => false,
      skip,
    });
    interaction.show(1, {
      choices: [
        { id: "accept", label: "Accept" },
        { id: "decline", label: "Decline" },
      ],
      context: "test-decision",
      text: "Decision",
      title: "Rivet",
    });
    const skipButton = parent.all().find((node) => node.dataset.action === "dialogue-skip")!;
    expect(skipButton.hidden).toBe(true);
    skipButton.click();
    expect(skip).not.toHaveBeenCalled();
    expect(choose).not.toHaveBeenCalled();
    expect(
      parent
        .all()
        .filter(
          (node) =>
            node.tag === "button" && !node.hidden && node.textContent === CONTENT.labels.next,
        ),
    ).toHaveLength(0);
    parent
      .all()
      .find((node) => node.tag === "button" && node.textContent === "Accept")!
      .click();
    expect(choose).toHaveBeenCalledExactlyOnceWith("accept");
    interaction.dispose();
  });

  it.each(["ada", "penny"] as const)(
    "dismisses %s on a secondary touch without relying on a synthesized click",
    (speaker) => {
      const f = ambientFixture();
      const { box, button, dismiss } = f;
      box.render(
        {
          elapsed: 0,
          key: speaker,
          mood: "neutral",
          name: speaker,
          named: false,
          side: speaker === "ada" ? "left" : "right",
          speaker,
          text: "A line",
        },
        true,
        true,
      );
      f.down();
      expect(f.resolve()?.element).toBe(button);
      expect(dismiss).not.toHaveBeenCalled();
      f.up();
      expect(dismiss).toHaveBeenCalledTimes(1);
      f.click();
      expect(dismiss).toHaveBeenCalledTimes(1);
      f.click({ detail: 0 });
      expect(dismiss).toHaveBeenCalledTimes(2);
      f.dispose();
    },
  );

  it.each(["pointercancel", "lostpointercapture"])("cancels a held message press on %s", (type) => {
    const f = ambientFixture();
    f.down();
    document.dispatchEvent(f.event(type));
    f.up();
    f.click();
    expect(f.dismiss).not.toHaveBeenCalled();
    f.down({ isPrimary: true });
    f.up({ isPrimary: true });
    expect(f.dismiss).toHaveBeenCalledTimes(1);
    f.click({ isPrimary: true });
    expect(f.dismiss).toHaveBeenCalledTimes(1);
    f.dispose();
  });
});

it("uses the existing Use close callback only for a current backdrop tap", () => {
  setup();
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const parent = connectedParent(),
    close = vi.fn(),
    choose = vi.fn(),
    skip = vi.fn();
  let physical: Element | null = parent;
  const doc = Object.assign(new EventTarget(), document, {
    elementFromPoint: () => physical,
    hidden: false,
  });
  Object.assign(doc.defaultView!, {
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    performance: { now: () => performance.now() },
    setTimeout: (callback: () => void, delay: number) => setTimeout(callback, delay),
  });
  vi.stubGlobal("document", doc);
  const actionRoot = createAdaActionRoot(
    { pointerRelease: { pointerTarget: doc, resolvePointer: () => undefined } },
    parent as unknown as HTMLElement,
  );
  const interaction = createInteractionCard(parent as unknown as HTMLElement, {
    choose,
    close,
    reducedMotion: () => false,
    skip,
  });
  interaction.show(1, {
    choices: [{ id: "continue", label: CONTENT.labels.continue }],
    context: "deliveryComplete",
    text: "",
    title: "Rivet",
  });
  const modal = parent.children[0]!,
    card = modal.children[0]!;
  const event = (type: string, target = modal, clientX = 0) => {
    const value = new Event(type, { cancelable: true });
    Object.defineProperties(
      value,
      Object.fromEntries(
        Object.entries({
          button: 0,
          clientX,
          clientY: 0,
          detail: type === "click" ? 1 : 0,
          isPrimary: true,
          pointerId: 7,
          pointerType: "mouse",
          target,
        }).map(([key, property]) => [key, { value: property }]),
      ),
    );
    return value;
  };
  const down = (target = modal, clientX = 0) => {
    physical = target;
    doc.dispatchEvent(event("pointerdown", target, clientX));
    parent.dispatch("pointerdown", {
      clientX,
      isPrimary: true,
      pointerType: "mouse",
      target: target as unknown as EventTarget,
    });
  };
  const click = (clientX = 0) => {
    physical = modal.hidden ? parent : modal;
    doc.dispatchEvent(event("pointerup", modal, clientX));
    parent.dispatch("click", {
      clientX,
      detail: 1,
      target: modal as unknown as EventTarget,
    });
  };
  try {
    down(card);
    click();
    down();
    click(100);
    down();
    doc.dispatchEvent(event("pointercancel"));
    click();
    const cover = new Element("div");
    parent.append(cover);
    const leave = enterPressView(parent as unknown as HTMLElement, cover as unknown as HTMLElement);
    down();
    click();
    leave();
    expect(close).not.toHaveBeenCalled();
    down();
    click();
    expect(close).toHaveBeenCalledOnce();
    expect(choose).not.toHaveBeenCalled();
    expect(skip).not.toHaveBeenCalled();
    interaction.show(1, null);
    down();
    click();
    expect(close).toHaveBeenCalledOnce();
  } finally {
    interaction.dispose();
    actionRoot.dispose();
  }
});

it.each(["dialogue-skip", "conversation-close"])(
  "rejects missing compact Interaction metadata for %s before mount",
  (id) => {
    setup();
    const parent = fixtureActionRoot(connectedParent());
    const attach = vi.spyOn(parent, "insertBefore");
    const actions = actionRootOf(parent as unknown as HTMLElement)!;
    const audit = actions.assertBound;
    vi.spyOn(actions, "assertBound").mockImplementation((subtree) => {
      const nodes = [subtree, ...(subtree as unknown as Element).all()] as unknown as Element[];
      if (nodes.some((node) => node.dataset.action === id)) {
        throw new Error("Discrete control has no action binding");
      }
      audit(subtree);
    });
    expect(() =>
      createInteractionCard(parent as unknown as HTMLElement, {
        choose: vi.fn(),
        close: vi.fn(),
        reducedMotion: () => false,
        skip: vi.fn(),
      }),
    ).toThrow("no action binding");
    expect(attach).not.toHaveBeenCalled();
    expect(parent.children).toEqual([]);
  },
);

it.each(["open", "replace"])(
  "rejects an unbound material Interaction choice before attachment on %s",
  (phase) => {
    setup();
    const parent = fixtureActionRoot(connectedParent());
    const origin = new Element("button");
    parent.append(origin);
    origin.focus();
    const options = { choose: vi.fn(), close: vi.fn(), reducedMotion: () => false, skip: vi.fn() };
    const interaction = createInteractionCard(parent as unknown as HTMLElement, options);
    const prior = {
      choices: [{ id: "start", label: "Working choice" }],
      context: "test-decision",
      text: "Existing",
      title: "Rivet",
    };
    if (phase === "replace") {
      interaction.show(1, prior);
    }
    const modal = parent.children[1]!;
    const row = modal.querySelector(`.${DIALOGUE_CHOICE_STACK_CLASS}`)!;
    const old = row.children[0]?.children[0];
    const attach = vi.spyOn(row, "insertBefore");
    const focus = vi.spyOn(Element.prototype, "focus");
    const actions = actionRootOf(parent as unknown as HTMLElement)!;
    const audit = actions.assertBound;
    const staged: HTMLElement[] = [];
    const registrations = vi.spyOn(actions, "assertBound").mockImplementation((subtree) => {
      if (subtree && (subtree as unknown as Element).tag === "button") {
        staged.push(subtree);
        if (subtree.textContent === "Decline") {
          throw new Error("Discrete control has no action binding");
        }
      }
      audit(subtree);
    });
    const panel = {
      choices: [
        { id: "accept", label: "Accept" },
        { id: "decline", label: "Decline" },
      ],
      context: "test-decision",
      text: "Decision",
      title: "Rivet",
    };
    try {
      expect(() => interaction.show(1, panel)).toThrow("no action binding");
      expect(staged).toHaveLength(2);
      expect(attach).not.toHaveBeenCalled();
      expect(staged.every((button) => !button.isConnected && button.hidden)).toBe(true);
      expect(focus.mock.contexts.some((element) => staged.includes(element as HTMLElement))).toBe(
        false,
      );
      expect(interaction.isOpen()).toBe(false);
      expect(document.activeElement).toBe(origin);
      expect(row.children).toEqual([]);
      expect(currentView(parent as unknown as HTMLElement)).toBe(parent);
      old?.click();
      expect(options.choose).not.toHaveBeenCalled();
      expect(options.close).not.toHaveBeenCalled();
      expect(options.skip).not.toHaveBeenCalled();
      registrations.mockRestore();
      interaction.show(1, panel);
      expect(row.children.map((face) => face.children[0]!.textContent)).toEqual([
        "Accept",
        "Decline",
      ]);
      expect(document.activeElement).toBe(row.children[0]!.children[0]);
    } finally {
      interaction.dispose();
    }
    for (const button of staged) {
      expect(actions.resolveHold(button)).toBeNull();
    }
  },
);

it("registers native material choices with default hold dispatch, live callbacks and redraw cleanup", () => {
  setup();
  const parent = connectedParent(),
    options = { choose: vi.fn(), close: vi.fn(), reducedMotion: () => false, skip: vi.fn() };
  const resolve = (node: Element) =>
    resolveHold(parent as unknown as HTMLElement, node as unknown as EventTarget);
  let permitted = true;
  const stopRoot = createAdaActionRoot(
    { required: { ready: () => permitted, subscribe: () => () => {} } },
    parent as unknown as HTMLElement,
  ).dispose;
  const interaction = createInteractionCard(parent as unknown as HTMLElement, options);
  try {
    interaction.show(1, {
      choices: [
        { id: "accept", label: "Accept" },
        { id: "decline", label: "Decline" },
      ],
      context: "test-decision",
      text: "Decision",
      title: "Rivet",
    });
    const choices = parent
      .all()
      .find((node) => node.className.includes(DIALOGUE_CHOICE_STACK_CLASS))!
      .children.map((face) => face.children[0]!);
    const accept = choices[0]!,
      binding = resolve(accept)!;
    expect(choices.map((node) => node.textContent)).toEqual(["Accept", "Decline"]);
    const current = vi.fn(() => expect(parent.contains(accept)).toBe(true));
    options.choose = current;
    permitted = false;
    binding.activate();
    expect(current).not.toHaveBeenCalled();
    permitted = true;
    binding.activate();
    expect(current).toHaveBeenCalledExactlyOnceWith("accept");
    expect(resolve(accept)).toBeNull();
    binding.activate();
    accept.click();
    expect(current).toHaveBeenCalledOnce();
    const skip = parent.all().find((node) => node.dataset.action === "dialogue-skip")!;
    expect(resolve(skip)?.available() ?? false).toBe(false);
    resolve(skip)?.activate();
    expect(options.skip).not.toHaveBeenCalled();
  } finally {
    interaction.dispose();
    stopRoot();
  }
});

it("refuses on the original Interaction choice and reads current reduced motion", () => {
  setup();
  const parent = connectedParent(),
    choose = vi.fn();
  fixtureActionRoot(parent);
  const stopCue = vi.fn();
  const cue = vi.spyOn(refusal, "refuse").mockReturnValue(stopCue);
  let reducedMotion = false;
  const interaction = createInteractionCard(parent as unknown as HTMLElement, {
    choose,
    close: vi.fn(),
    reducedMotion: () => reducedMotion,
    skip: vi.fn(),
  });
  try {
    interaction.show(1, {
      choices: [
        { id: "accept", label: "Accept", refused: true },
        { id: "decline", label: "Decline" },
      ],
      context: "test-decision",
      text: "Decision",
      title: "Rivet",
    });
    const choices = () =>
      parent
        .all()
        .find((node) => node.className.includes(DIALOGUE_CHOICE_STACK_CLASS))!
        .children.map((face) => face.children[0]!);
    const button = choices()[0]!;
    const binding = resolveHold(
      parent as unknown as HTMLElement,
      button as unknown as EventTarget,
    )!;
    button.disabled = true;
    binding.activate();
    expect(cue).not.toHaveBeenCalled();
    button.disabled = false;
    button.focus();
    reducedMotion = true;
    button.click();
    expect(cue).toHaveBeenCalledExactlyOnceWith(button, true);
    expect(choose).not.toHaveBeenCalled();
    expect(choices()[0]).toBe(button);
    expect(document.activeElement).toBe(button);
    expect(
      resolveHold(parent as unknown as HTMLElement, button as unknown as EventTarget),
    ).not.toBeNull();
    expect(choices().map((node) => node.textContent)).toEqual(["Accept", "Decline"]);
    choices()[1]!.click();
    expect(choose).toHaveBeenCalledExactlyOnceWith("decline");
    expect(stopCue).toHaveBeenCalledOnce();
  } finally {
    interaction.dispose();
  }
});

it("binds native Skip and Close once with current callbacks and disposes their retained nodes", () => {
  setup();
  const parent = connectedParent(),
    options = { choose: vi.fn(), close: vi.fn(), reducedMotion: () => false, skip: vi.fn() };
  fixtureActionRoot(parent);
  const interaction = createInteractionCard(parent as unknown as HTMLElement, options);
  const resolve = (node: Element) =>
    resolveHold(parent as unknown as HTMLElement, node as unknown as EventTarget);
  interaction.show(1, {
    choices: [{ id: "continue", label: CONTENT.labels.continue }],
    context: "deliveryComplete",
    text: "",
    title: "Rivet",
  });
  const skip = parent.all().find((node) => node.dataset.action === "dialogue-skip")!,
    close = parent.all().find((node) => node.dataset.action === "conversation-close")!;
  const button = (label: string) =>
    parent
      .all()
      .find((node) => node.tag === "button" && !node.hidden && node.textContent === label)!;
  expect(skip.hidden).toBe(true);
  button("Discuss the repairs").click();
  expect(skip.hidden).toBe(false);
  const replacement = vi.fn();
  options.skip = replacement;
  resolve(skip)!.activate();
  expect(replacement).toHaveBeenCalledOnce();
  expect(close.className.split(" ")).toContain("ui-standard-button");
  expect(close.getAttribute("aria-label")).toBe(CONTENT.labels.close);
  const closeCallback = vi.fn();
  options.close = closeCallback;
  const captured = resolve(close)!;
  interaction.show(1, null);
  expect(captured.available()).toBe(false);
  captured.activate();
  close.click();
  expect(closeCallback).not.toHaveBeenCalled();
  interaction.show(1, {
    choices: [{ id: "continue", label: CONTENT.labels.continue }],
    context: "deliveryComplete",
    text: "",
    title: "Rivet",
  });
  captured.activate();
  expect(closeCallback).toHaveBeenCalledOnce();
  interaction.dispose();
  expect(resolve(skip)).toBeNull();
  expect(resolve(close)).toBeNull();
  skip.click();
  close.click();
  expect(closeCallback).toHaveBeenCalledOnce();
  expect(replacement).toHaveBeenCalledOnce();
});

describe("ambient App-root action generations", () => {
  it("fades a discovery in place with flight time, keeping its press identity until expiry", () => {
    const f = ambientFixture();
    try {
      const end = 3.3;
      const line = { ...ambientLine, discoveryFadeEnd: end };
      f.box.render({ ...line, elapsed: end - 0.31 }, true, false);
      expect(f.button.style.opacity).toBe("1");
      const binding = f.resolve()!;
      f.down();
      const fading = { ...line, elapsed: end - 0.075 };
      f.box.render(fading, true, false);
      expect(Number(f.button.style.opacity)).toBeCloseTo(0.25, 8);
      vi.advanceTimersByTime(100);
      f.box.render(fading, true, true);
      expect(Number(f.button.style.opacity)).toBeCloseTo(0.5, 8);
      expect(f.resolve()!.identity).toBe(binding.identity);
      f.box.render(null, true, true);
      expect(f.button.hidden).toBe(true);
      f.box.render({ ...ambientLine, elapsed: end - 0.075, key: "warning:0" }, true, true);
      expect(f.button.style.opacity).toBe("");
      f.up();
      f.click();
      expect(f.dismiss).not.toHaveBeenCalled();
      f.down();
      f.up();
      f.click();
      expect(f.dismiss).toHaveBeenCalledOnce();
    } finally {
      f.dispose();
    }
  });
  it("holds once, retains the same line identity across visual refresh and suppresses release click", () => {
    const f = ambientFixture();
    try {
      const first = f.resolve()!;
      f.down();
      f.box.render({ ...ambientLine, elapsed: 0.25, name: "Current name" }, true, true);
      expect(f.resolve()!.identity).toBe(first.identity);
      vi.advanceTimersByTime(500);
      expect(f.dismiss).toHaveBeenCalledOnce();
      f.up();
      f.click();
      expect(f.dismiss).toHaveBeenCalledOnce();
      expect([...f.button.listeners.keys()].filter((key) => key.startsWith("pointer"))).toEqual([]);
    } finally {
      f.dispose();
    }
  });
  it("does not dismiss a replacement line from an old captured press or its compatibility click", () => {
    const f = ambientFixture();
    try {
      const old = f.resolve()!;
      f.down();
      f.box.render({ ...ambientLine, key: "instance:1" }, true, true);
      expect(f.resolve()!.identity).not.toBe(old.identity);
      old.activate();
      f.up();
      f.click();
      expect(f.dismiss).not.toHaveBeenCalled();
      f.down();
      f.up();
      f.click();
      expect(f.dismiss).toHaveBeenCalledOnce();
    } finally {
      f.dispose();
    }
  });
  it("retains the hold witness when advancing synchronously renders the next line", () => {
    const f = ambientFixture();
    try {
      f.dismiss.mockImplementation(() =>
        f.box.render({ ...ambientLine, key: "instance:1" }, true, true),
      );
      f.down();
      vi.advanceTimersByTime(500);
      f.up();
      f.click();
      expect(f.dismiss).toHaveBeenCalledOnce();
      f.click({ detail: 0 });
      expect(f.dismiss).toHaveBeenCalledTimes(2);
    } finally {
      f.dispose();
    }
  });
  it.each(["required", "modal", "foreground"] as const)(
    "requires a fresh gesture after captured %s changes",
    (kind) => {
      const f = ambientFixture();
      try {
        f.down();
        if (kind === "required") {
          f.ready(false);
          f.ready(true);
        }
        if (kind === "modal") {
          const dialog = new Element("section");
          f.host.append(dialog);
          const leave = enterPressView(
            f.host as unknown as HTMLElement,
            dialog as unknown as HTMLElement,
          );
          leave();
          dialog.remove();
        }
        if (kind === "foreground") {
          Object.assign(document, { hidden: true });
          document.dispatchEvent(new Event("visibilitychange"));
          Object.assign(document, { hidden: false });
          document.dispatchEvent(new Event("visibilitychange"));
        }
        vi.advanceTimersByTime(500);
        f.up();
        f.click();
        expect(f.dismiss).not.toHaveBeenCalled();
        f.down();
        f.up();
        f.click();
        expect(f.dismiss).toHaveBeenCalledOnce();
      } finally {
        f.dispose();
      }
    },
  );
  it("uses the canonical scroll slop and current physical target without retargeting to a text field", () => {
    const f = ambientFixture();
    try {
      f.down();
      document.dispatchEvent(f.event("pointermove", { clientX: 9 }));
      f.up({ clientX: 9 });
      f.click({ clientX: 9 });
      expect(f.dismiss).not.toHaveBeenCalled();
      f.down();
      document.dispatchEvent(f.event("pointermove", { clientX: 8 }));
      f.up({ clientX: 8 });
      f.click({ clientX: 8 });
      expect(f.dismiss).toHaveBeenCalledOnce();
      f.dismiss.mockClear();
      const input = new Element("input");
      f.host.append(input);
      f.down();
      f.setPhysical(input);
      document.dispatchEvent(f.event("pointermove", { target: f.button }));
      f.up();
      f.click();
      expect(f.dismiss).not.toHaveBeenCalled();
    } finally {
      f.dispose();
    }
  });
  it("does not own a primary canvas press and permits the separate secondary touch on the bark", () => {
    const f = ambientFixture();
    try {
      const canvas = new Element("canvas");
      f.host.append(canvas);
      f.setPhysical(canvas);
      f.down({ isPrimary: true, pointerId: 1, target: canvas });
      expect(f.dismiss).not.toHaveBeenCalled();
      f.setPhysical(f.button);
      f.down();
      f.up();
      f.click();
      expect(f.dismiss).toHaveBeenCalledOnce();
      document.dispatchEvent(
        f.event("pointerup", { isPrimary: true, pointerId: 1, target: canvas }),
      );
      expect(f.dismiss).toHaveBeenCalledOnce();
    } finally {
      f.dispose();
    }
  });
  it("clears hidden generations and disposes the native binding without re-registering on later render", () => {
    const f = ambientFixture();
    try {
      const first = f.resolve()!;
      f.down();
      f.box.render(null, true, true);
      f.up();
      f.click();
      expect(f.dismiss).not.toHaveBeenCalled();
      expect(f.resolve()?.available() ?? false).toBe(false);
      f.box.render(ambientLine, true, true);
      expect(f.resolve()!.identity).not.toBe(first.identity);
      f.box.dispose();
      f.box.render({ ...ambientLine, key: "instance:2" }, true, true);
      expect(f.resolve()).toBeNull();
      expect(f.button.listeners.get("click")).toHaveLength(0);
      expect(f.host.children).not.toContain(f.button);
    } finally {
      f.dispose();
    }
  });
});

it("enters strict Interaction focus after drawing and restores its opener across hide and reopen", () => {
  setup();
  const parent = connectedParent(),
    origin = new Element("button");
  parent.append(origin);
  fixtureActionRoot(parent);
  origin.focus();
  const callbacks = { choose: vi.fn(), close: vi.fn(), reducedMotion: () => false, skip: vi.fn() };
  const interaction = createInteractionCard(parent as unknown as HTMLElement, callbacks);
  const panel = {
    choices: [{ id: "continue", label: CONTENT.labels.continue }],
    context: "deliveryComplete",
    text: "",
    title: "Rivet",
  };
  const guard = rootPressGuard(parent as unknown as HTMLElement),
    before = guard.gate.capture();
  try {
    interaction.show(1, panel);
    const modal = parent.children.find((node) => node.className.includes("ada-interaction-modal"))!,
      frame = modal.children[0]!;
    expect(before()).toBe(false);
    expect(currentView(parent as unknown as HTMLElement)).toBe(frame);
    expect(frame.getAttribute("aria-modal")).toBe("true");
    expect(frame.contains(document.activeElement)).toBe(true);
    const opened = guard.gate.capture();
    interaction.show(1, null);
    expect(opened()).toBe(false);
    expect(currentView(parent as unknown as HTMLElement)).toBe(parent);
    expect(document.activeElement).toBe(origin);
    interaction.show(1, panel);
    expect(opened()).toBe(false);
    expect(frame.contains(document.activeElement)).toBe(true);
    const beforeDispose = guard.gate.capture();
    interaction.dispose();
    expect(beforeDispose()).toBe(false);
    expect(currentView(parent as unknown as HTMLElement)).toBe(parent);
    interaction.show(1, panel);
    expect(parent.children).not.toContain(modal);
    expect(callbacks.choose).not.toHaveBeenCalled();
    expect(callbacks.close).not.toHaveBeenCalled();
    expect(callbacks.skip).not.toHaveBeenCalled();
  } finally {
    interaction.dispose();
  }
});

it("keeps a refused Interaction Close under the caller's policy without choosing an outcome", () => {
  setup();
  const parent = connectedParent(),
    callbacks = { choose: vi.fn(), close: vi.fn(), reducedMotion: () => false, skip: vi.fn() };
  fixtureActionRoot(parent);
  const interaction = createInteractionCard(parent as unknown as HTMLElement, callbacks);
  try {
    interaction.show(1, {
      choices: [
        { id: "accept", label: "Accept" },
        { id: "decline", label: "Decline" },
      ],
      context: "test-decision",
      text: "Decision",
      title: "Rivet",
    });
    const frame = currentView(parent as unknown as HTMLElement);
    interaction.back();
    expect(callbacks.close).toHaveBeenCalledOnce();
    expect(callbacks.choose).not.toHaveBeenCalled();
    expect(callbacks.skip).not.toHaveBeenCalled();
    expect(interaction.isOpen()).toBe(true);
    expect(currentView(parent as unknown as HTMLElement)).toBe(frame);
    expect(frame.contains(document.activeElement)).toBe(true);
  } finally {
    interaction.dispose();
  }
});

describe("Station Talk task glyph", () => {
  // Talk marks a task line with data-quest for its speaker tab's glyph; it draws no task colour.
  /** The Station card's dialogue panel driven by Talk, as station.ts mounts it. */
  const mountTalk = (visit: () => StationTalkVisit) => {
    setup();
    const parent = connectedParent();
    fixtureActionRoot(parent);
    const talkPaging = createDialoguePaging(
      { appearance: ADA_FACED_TEXT_BUTTON, next: "secondary" },
      parent as unknown as HTMLElement,
    );
    const card = createDialoguePanel({ paging: talkPaging, title: "Station" });
    parent.append(card.card as unknown as Element);
    const greet = () => card.showLine({ displayName: "Slate", portraitName: "Slate" }, "Greeting");
    const talk = createStationTalk(
      parent as unknown as HTMLElement,
      card,
      talkPaging,
      visit,
      () => true,
      () => {},
      greet,
      greet,
    );
    const render = () => {
      if (!talk.render(visit())) {
        greet();
      }
    };
    render();
    const button = (label: string) =>
      parent
        .all()
        .find(
          (node) => node.tag === "button" && !node.hidden && node.textContent?.startsWith(label),
        )!;
    return { button, card, render };
  };
  const stationTalk = (panel: DialogueState, progress: { stage: number } = { stage: 0 }) => {
    let live: DialogueState | null = panel;
    const { button, card, render } = mountTalk(() => ({
      choose: vi.fn(),
      context: { galaxy: 5, progress },
      panel: live,
      readTopics: vi.fn(),
      stationId: "station:0,0",
    }));
    return {
      button,
      end: () => {
        live = null;
        render();
      },
      quest: () => card.card.dataset.quest,
    };
  };

  it("returns from Wick's story option to his other questions at a Galaxy 4 station", () => {
    const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
    model.state.unlocked = [1, 5];
    model.startGalaxy(5);
    model.state.dialogue = null;
    const flight = model.state.flight!;
    const site = worldNearestSettlerStation(flightStationContext(flight), ECONOMY, flight.player);
    ensureStation(CONTENT, site.id, flight);
    Object.assign(flight.player, { x: site.x, y: site.y });
    model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    model.interact();
    expect(model.state.docked).toBe(site.id);
    const { button } = mountTalk(() => ({
      ...model.stationTalk!,
      choose: (panel, id) => model.chooseStationTalk(panel, id),
      context: { docked: site.id, galaxy: 5, progress: model.state.progress[5] },
      readTopics: (context, topics) => model.keepRead(context, { topics }),
    }));

    button("Are the ships all right?").click();
    button("Next").click();
    expect(model.state.progress[5].stage).toBe(0);
    button("Next").click();
    // The last line commits the outcome as it shows.
    expect(model.state.progress[5].stage).toBe(1);
    button("Done").click();

    const story = button("Are the ships all right?");
    expect(story.getAttribute("aria-label")).toContain("Topic completed");
    expect(story.className).not.toContain("ada-story-route");
    button("What do beacons do?").click();
    button("Done").click();
    expect(button("What do beacons do?").getAttribute("aria-label")).toContain("Topic completed");
    expect(model.state.progress[5]).toMatchObject({
      conversations: { "andromeda:arrival": { topics: ["beacon-purpose"] } },
      talks: { [site.id]: { context: "andromeda:arrival" } },
    });
  });

  const continuePanel = (
    context: string,
    category: NonNullable<DialogueState["presentation"]>["category"],
    title: string,
    text: string,
  ): DialogueState => ({
    choices: [{ id: "continue", label: CONTENT.labels.continue }],
    context,
    presentation: { category },
    text,
    title,
  });

  it("marks an unheard story Talk and keeps its topic answers and the greeting plain", () => {
    const f = stationTalk({
      choices: [{ id: "continue", label: CONTENT.labels.continue }],
      context: "andromeda:arrival",
      presentation: { category: "story" },
      text: "Wick",
      title: "Wick",
    });
    expect(f.quest()).toBe("story");
    f.button("What do beacons do?").click();
    expect(f.quest()).toBeUndefined();
    f.button("Previous").click();
    expect(f.quest()).toBe("story");
    f.end();
    expect(f.quest()).toBeUndefined();
  });

  it("marks a story delivery's Deliver handoff as story", () => {
    const f = stationTalk(continuePanel("andromeda:repaired", "story", "Pip", "Parts"), {
      stage: 5,
    });
    expect(f.quest()).toBe("story");
  });

  it("marks a job delivery's Deliver handoff as job", () => {
    expect(stationTalk(continuePanel("deliver", "job", "Slate", "Delivered")).quest()).toBe("job");
  });

  it("marks a project completion acknowledgement as project", () => {
    expect(stationTalk(continuePanel("funded", "project", "Slate", "Funded")).quest()).toBe(
      "project",
    );
  });

  it("keeps an ordinary line without a task plain", () => {
    const ordinary: DialogueState = {
      choices: [{ id: "continue", label: CONTENT.labels.continue }],
      context: "deliver",
      text: "Hello",
      title: "Slate",
    };
    expect(stationTalk(ordinary).quest()).toBeUndefined();
  });
});

// Every conversation Station Talk shows: Cartwheel hub's introduction and the docking scene's
// pages, then Wick's exchanges at an Andromeda station, each on its single Continue panel.
const stationTalkVisits = (): { context: InteractionContext; panel: DialogueState }[] => {
  const dialogue = CONTENT.chapters[2]!.dialogue;
  const cartwheel = [HUB_STATION];
  let page: string | undefined = CARTWHEEL_STORY_SHIPS.scenes.docking.line;
  while (page && !cartwheel.includes(page)) {
    cartwheel.push(page);
    const next: string | undefined = dialogue[page]?.then;
    page = next === undefined || isCartwheelDockingTalkPage(next) ? next : undefined;
  }
  const continuePanel = (context: string, title: string, text: string): DialogueState => ({
    choices: [{ id: "continue", label: CONTENT.labels.continue }],
    context,
    text,
    title,
  });
  return [
    ...cartwheel.map((key) => ({
      context: { galaxy: 2, progress: { stage: 0 } },
      panel: continuePanel(key, dialogue[key]?.speaker ?? "", dialogue[key]?.text ?? ""),
    })),
    ...ANDROMEDA_STATION_TOPICS.map((topic) => ({
      context: { galaxy: 5, progress: { stage: topic === "ownsUp" ? 3 : 0 } },
      panel: continuePanel(`andromeda:${topic}`, "Wick", ""),
    })),
  ];
};
it("fits the authored dialogue choices within the available rows", () => {
  const live = [...stationTalkVisits(), ...topicConversationVisits()];
  const visits = [
    ...live,
    ...live
      .filter(({ context, panel }) => interactionCopy(context, panel).topics.length)
      .map(({ context, panel }) => ({ context, panel: finishedPanel(context, panel) })),
  ];
  let pages = 0;
  for (const { context, panel } of visits) {
    const copy = interactionCopy(context, panel);
    const seen = new Set<string>();
    const explore = (steps: readonly ((run: InteractionConversation) => void)[]) => {
      const run = new InteractionConversation();
      run.setDocked("station");
      run.show(copy, panel);
      for (const step of steps) {
        step(run);
      }

      const { choices, hasPrevious, line, nextAction, topicExitLabel, topics } = run;
      const key = JSON.stringify([line, hasPrevious, nextAction, topicExitLabel, topics, choices]);
      if (seen.has(key)) {
        return;
      }
      seen.add(key);
      pages += 1;
      const hasNext = !topicExitLabel && nextAction !== undefined;
      const choiceCount = topics.length + (topicExitLabel ? 1 : hasNext ? 0 : choices.length);
      expect(choiceCount, `${panel.context}: ${line?.text}`).toBeLessThanOrEqual(
        hasPrevious || hasNext ? 2 : 3,
      );

      for (const { id } of topics) {
        explore([...steps, (page) => page.topicAction(id)()]);
      }
      if (topicExitLabel) {
        explore([...steps, (page) => page.topicExitAction()()]);
      } else if (nextAction === "page") {
        explore([...steps, (page) => page.advance()]);
      }
    };
    explore([]);
  }
  expect(pages).toBeGreaterThan(visits.length);
});
