import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";

import ts from "typescript";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { ControlState } from "../../input/state.ts";
import type { LocalMap, MapPlace } from "../../model/map.ts";
import { noFrameInset } from "../../testing/frameInsets.ts";
import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { adaActions } from "../actions/index.ts";
import { inCurrentView } from "../actions/pressScope.ts";
import { registerForegroundSurface } from "../foregroundInput.ts";
import * as mapUI from "../map/index.ts";
import { mapScreenLabels, type MapScreenState } from "../map/index.ts";
import * as pauseActions from "../pause.ts";
import * as refusal from "../refusal.ts";
import { createShipPaintCard, type ShipPaintOptions, type ShipView } from "../ship/index.ts";
import { createPauseCards, type PauseLabels, type PauseState } from "./pauseCard.ts";

// Every focus() call, latest last, with the options of the latest.
const focusLog: FakeElement[] = [];
const focused = () => focusLog.at(-1);
let lastFocusOptions: unknown;

// The cards' document, where the kit tracks input modality.
function createDocument() {
  return Object.assign(new EventTarget(), {
    activeElement: null as FakeElement | null,
    body: null as FakeElement | null,
    createElement: (tagName: string): FakeElement =>
      Object.assign(new FakeElement(), { tagName: tagName.toUpperCase() }),
    createElementNS: (): FakeElement => new FakeElement(),
    createTextNode: (text: string): FakeElement =>
      Object.assign(new FakeElement(), { nodeType: 3, nodeValue: text }),
    defaultView: Object.assign(new EventTarget(), {
      Element: FakeElement,
      get HTMLElement() {
        return FakeElement;
      },
      get Node() {
        return FakeElement;
      },
      // Kit action groups measure each button at 64 by 48 logical px, and take a group's room
      // from its parent's layout width, the parent's clientWidth.
      getComputedStyle: (element: FakeElement | undefined) => ({
        borderLeftWidth: "0px",
        borderRightWidth: "0px",
        boxSizing: "border-box",
        getPropertyValue: noFrameInset,
        height: "48px",
        paddingLeft: "0px",
        paddingRight: "0px",
        width: element?.children.some((child) => child.classList.contains("ui-action-group"))
          ? `${element.clientWidth}px`
          : "64px",
      }),
    }),
    fonts: Object.assign(new EventTarget(), { status: "loaded" }),
  });
}
let PAGE: ReturnType<typeof createDocument>;

function dispatchKey(key: string, shiftKey = false) {
  const target = PAGE.activeElement;
  const event = (type: string) =>
    Object.assign(new Event(type, { cancelable: true }), {
      code: key,
      composedPath: () => [target, PAGE, PAGE.defaultView],
      key,
      shiftKey,
    });
  const down = event("keydown");
  PAGE.defaultView.dispatchEvent(down);
  PAGE.defaultView.dispatchEvent(event("keyup"));
  return down;
}
const dispatchEscape = () => dispatchKey("Escape");

// A stand-in for the few DOM members the pause cards and the map screen's construction use.
class FakeElement {
  readonly attributes = new Map<string, string>();
  nodeType = 1;
  readonly childNodes: FakeElement[] = [];
  private data = "";
  get children(): FakeElement[] {
    return this.childNodes.filter((node) => node.nodeType === 1);
  }
  get firstChild(): FakeElement | null {
    return this.childNodes[0] ?? null;
  }
  get nodeValue(): string | null {
    return this.nodeType === 3 ? this.data : null;
  }
  set nodeValue(value: string | null) {
    if (this.nodeType === 3) {
      this.data = value ?? "";
    }
  }
  get textContent(): string {
    return this.nodeType === 3
      ? this.data
      : this.childNodes.map((node) => node.textContent).join("");
  }
  set textContent(value: string) {
    if (this.nodeType === 3) {
      this.data = value;
    } else {
      this.replaceChildren(...(value ? [PAGE.createTextNode(value)] : []));
    }
  }
  parentElement: FakeElement | null = null;
  get clientWidth(): number {
    return 720;
  }
  readonly clientHeight = 360;
  tabIndex = 0;
  tagName = "DIV";
  get isConnected(): boolean {
    return this === PAGE.body || (this.parentElement?.isConnected ?? false);
  }
  className = "";
  readonly classList = {
    add: (name: string) => {
      this.className = [...new Set([...this.className.split(" "), name])].filter(Boolean).join(" ");
    },
    contains: (name: string) => this.className.split(" ").includes(name),
    remove: (name: string) => {
      this.className = this.className
        .split(" ")
        .filter((value) => value !== name)
        .join(" ");
    },
    toggle: (name: string, on: boolean) => {
      if (on) {
        this.classList.add(name);
      } else {
        this.classList.remove(name);
      }
    },
  };
  readonly dataset: Record<string, string> = {};
  hidden = false;
  readonly listeners = new Map<string, ((event: Event) => void)[]>();
  readonly ownerDocument = PAGE;
  readonly style: Record<string, unknown> = {
    getPropertyValue: () => "",
    removeProperty: vi.fn(),
    setProperty: vi.fn(),
  };
  type = "";
  addEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: (event: Event) => void): void {
    this.listeners.set(
      type,
      (this.listeners.get(type) ?? []).filter((item) => item !== listener),
    );
  }
  get parentNode(): FakeElement | null {
    return this.parentElement;
  }
  get firstElementChild(): FakeElement | null {
    return this.children[0] ?? null;
  }
  get nextSibling(): FakeElement | null {
    const siblings = this.parentElement?.childNodes;
    return siblings?.[siblings.indexOf(this) + 1] ?? null;
  }
  insertBefore(node: FakeElement, before: FakeElement | null): FakeElement {
    if (node === before) {
      return node;
    }
    node.remove();
    node.parentElement = this;
    this.childNodes.splice(
      before ? this.childNodes.indexOf(before) : this.childNodes.length,
      0,
      node,
    );
    return node;
  }
  append(...nodes: (FakeElement | string)[]): void {
    for (const node of nodes) {
      this.insertBefore(typeof node === "string" ? PAGE.createTextNode(node) : node, null);
    }
  }
  prepend(...nodes: FakeElement[]): void {
    const before = this.firstChild;
    for (const node of nodes) {
      this.insertBefore(node, before);
    }
  }
  click(): void {
    const event = new Event("click", { cancelable: true });
    Object.defineProperty(event, "detail", { value: 0 });
    for (const listener of this.listeners.get("click") ?? []) {
      listener(event);
    }
  }
  closest(selector: string): FakeElement | null {
    if (
      (selector.includes("hidden") && this.hidden) ||
      (selector.includes("inert") && this.attributes.has("inert"))
    ) {
      return this;
    }
    return this.parentElement?.closest(selector) ?? null;
  }
  contains(node: unknown): boolean {
    return this === node || this.childNodes.some((child) => child.contains(node));
  }
  readonly DOCUMENT_POSITION_PRECEDING = 2;
  readonly DOCUMENT_POSITION_FOLLOWING = 4;
  // Tree order between connected nodes, as Node.compareDocumentPosition gives it without the
  // containment bits.
  compareDocumentPosition(other: FakeElement): number {
    const path = (node: FakeElement): FakeElement[] =>
      node.parentElement ? [...path(node.parentElement), node] : [node];
    const mine = path(this);
    const theirs = path(other);
    let depth = 0;
    while (mine[depth] !== undefined && mine[depth] === theirs[depth]) {
      depth += 1;
    }
    const parent = mine[depth - 1];
    const follows =
      mine[depth] === undefined ||
      (theirs[depth] !== undefined &&
        parent !== undefined &&
        parent.childNodes.indexOf(theirs[depth]!) > parent.childNodes.indexOf(mine[depth]!));
    return follows ? this.DOCUMENT_POSITION_FOLLOWING : this.DOCUMENT_POSITION_PRECEDING;
  }
  getAttributeNames(): string[] {
    return [...this.attributes.keys()];
  }
  hasAttribute(name: string): boolean {
    return this.attributes.has(name);
  }
  matches(selector = "button"): boolean {
    return selector.split(",").some((part) => {
      const rule = part.trim();
      if (rule === ":disabled") {
        return Boolean((this as unknown as HTMLButtonElement).disabled);
      }
      if (rule.startsWith(".")) {
        return this.className.split(" ").includes(rule.slice(1));
      }
      const attribute = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(rule);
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
        (tag[2] === undefined || this.type === tag[2]),
      );
    });
  }
  focus(options?: unknown): void {
    PAGE.activeElement = this;
    focusLog.push(this);
    lastFocusOptions = options;
  }
  getClientRects() {
    return [this.getBoundingClientRect()];
  }
  getBoundingClientRect() {
    return { height: this.clientHeight, left: 0, top: 0, width: this.clientWidth, x: 0, y: 0 };
  }
  getContext(): null {
    return null;
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  querySelector(selector: string): FakeElement | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
  querySelectorAll(selector?: string): FakeElement[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }

  cloneNode(): FakeElement {
    return Object.assign(new FakeElement(), { className: this.className });
  }
  remove(): void {
    if (this.parentElement) {
      const siblings = this.parentElement.childNodes;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  replaceChildren(...nodes: (FakeElement | string)[]): void {
    for (const node of [...this.childNodes]) {
      node.remove();
    }
    this.append(...nodes);
  }
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  toggleAttribute(name: string, on: boolean): void {
    if (on) {
      this.attributes.set(name, "");
    } else {
      this.attributes.delete(name);
    }
  }
}

// DOM image decoding completes asynchronously without fetching assets in Node.
class FakeImage extends FakeElement {
  alt = "";
  draggable = true;
  loading = "auto";
  src = "";
  decode(): Promise<void> {
    return Promise.resolve();
  }
}

const LABELS: PauseLabels = {
  achievements: "Achievements",
  backToTitle: "Back to title",
  cheats: "Cheats",
  close: "Close",
  map: "Map",
  mapScreen: mapScreenLabels(CONTENT.labels),
  menuTitle: "Menu",
  resume: "Resume",
  settings: "Settings",
  ship: "Ship",
  shipHeadings: {
    ammo: CONTENT.labels.ammo,
    cargo: "Cargo",
    equipment: "Equipment",
    weapons: CONTENT.labels.shopWeapons,
  },
  shipRows: CONTENT.labels,
  title: "Paused",
};

const SHIP: ShipView = {
  aboard: null,
  engine: 1,
  holodisks: 2,
  ore: 12,
  paint: "Sky blue",
  radar: 1,
  shield: 2,
  stardust: 1234,
  tractor: 1,
  weapons: [{ ammo: null, id: "laser", level: 1 }],
};

beforeEach(() => {
  PAGE = createDocument();
  PAGE.body = new FakeElement();
  vi.stubGlobal("HTMLElement", FakeElement);
  vi.stubGlobal(
    "MutationObserver",
    class {
      disconnect() {}
      observe() {}
      takeRecords() {
        return [];
      }
    },
  );
  vi.stubGlobal("Image", FakeImage);
  vi.stubGlobal("document", PAGE);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
  vi.stubGlobal("window", { addEventListener: vi.fn(), removeEventListener: vi.fn() });
});

afterEach(async () => {
  await Promise.resolve();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const MAP: LocalMap = {
  explored: [],
  facing: { x: 0, y: -1 },
  mapped: 25,
  places: [],
  player: { x: 0, y: 0 },
  quests: [],
  revealRadius: 2500,
  searchArea: null,
  surveyed: 0,
};
const state = (change: Partial<PauseState> = {}): PauseState => ({
  carrying: false,
  field: null,
  inDanger: false,
  job: null,
  map: MAP,
  place: "flight",
  ship: SHIP,
  stardust: 50,
  towing: false,
  ...change,
});

function mountedRoot() {
  const root = fixtureActionRoot(new FakeElement());
  PAGE.body!.append(root);
  return root;
}

/** Spies the root's Kit button factory and each control's disposal from this point. */
function watchButtons(root: FakeElement) {
  const actions = adaActions(root as unknown as HTMLElement);
  const create = actions.button;
  const made: { dispose: ReturnType<typeof vi.fn>; element: HTMLElement }[] = [];
  vi.spyOn(actions, "button").mockImplementation((options) => {
    const view = create(options);
    const dispose = vi.fn(view.dispose);
    made.push({ dispose, element: view.element });
    return { ...view, dispose };
  });
  return made;
}

/** Makes the root's audit fail for the first subtree fail admits; the rest pass through. */
function failAudit(root: FakeElement, fail: (subtree: FakeElement) => boolean) {
  const actions = adaActions(root as unknown as HTMLElement);
  const assertBound = actions.assertBound;
  let failed = false;
  return vi.spyOn(actions, "assertBound").mockImplementation((subtree) => {
    if (!failed && subtree && fail(subtree as unknown as FakeElement)) {
      failed = true;
      throw new Error("Discrete control has no action binding");
    }
    assertBound(subtree);
  });
}

function shipPaintFixture() {
  const root = mountedRoot();
  let selected = "classic";
  const select = vi.fn((id: string) => {
    selected = id;
  });
  const card = createShipPaintCard(root as unknown as HTMLElement, {
    applyLabel: "Apply",
    backLabel: "Back",
    closeLabel: "Close",
    current: () => selected,
    inUseLabel: "In use",
    onClose: vi.fn(),
    schemes: () => [
      { id: "classic", name: "Classic" },
      { id: "cobalt", name: "Cobalt" },
    ],
    select,
    title: "Ship paint",
  });
  return { card, root, select };
}

it("retains the attached paint buttons, selection guard and focus transfer", () => {
  const { card, root, select } = shipPaintFixture();
  try {
    card.open();
    const [classic, cobalt] = root.querySelectorAll('[data-action="apply-ship-paint"]');
    const stack = root.querySelector(".ada-ship-paint-grid")!.children[0]!;
    const [row] = stack.children;
    expect(stack.matches(".ui-layout-stack")).toBe(true);
    expect(row!.getAttribute("data-ui-layout-sizing")).toBe("equal");
    expect(row!.children.map((tile) => tile.dataset.paint)).toEqual([
      "classic",
      "cobalt",
      undefined,
    ]);
    expect(classic!.textContent).toBe("In use");
    expect(classic!.matches(":disabled")).toBe(true);
    classic!.click();
    expect(select).not.toHaveBeenCalled();
    expect(cobalt!.getAttribute("aria-describedby")).toBe("ada-ship-paint-name-cobalt");
    cobalt!.focus();
    adaActions(root as unknown as HTMLElement)
      .resolveHold(cobalt as unknown as HTMLElement)!
      .activate();
    expect(select).toHaveBeenCalledExactlyOnceWith("cobalt");
    expect(root.querySelectorAll('[data-action="apply-ship-paint"]')).toEqual([classic, cobalt]);
    expect(classic!.textContent).toBe("Apply");
    expect(cobalt!.textContent).toBe("In use");
    expect(focused()).toBe(classic);
  } finally {
    card.dispose();
  }
});

it("rolls back the paint grid when a paint button's audit fails before publishing it", () => {
  const { card, root, select } = shipPaintFixture();
  const grid = root.querySelector(".ada-ship-paint-grid")!;
  const append = vi.spyOn(grid, "append");
  const made = watchButtons(root);
  let paints = 0;
  failAudit(root, (subtree) => subtree.dataset.action === "apply-ship-paint" && ++paints === 2);
  try {
    expect(() => card.open()).toThrow("no action binding");
    expect(append).not.toHaveBeenCalled();
    expect(grid.children).toEqual([]);
    expect(card.isOpen()).toBe(false);
    expect(made).toHaveLength(2);
    expect(made[0]!.dispose).toHaveBeenCalled();
    expect(select).not.toHaveBeenCalled();
  } finally {
    card.dispose();
  }
});

function cards(
  detached = false,
  beforeCreate?: (root: FakeElement) => void,
  paint?: ShipPaintOptions,
  mapTracking?: Parameters<typeof createPauseCards>[1]["mapTracking"],
  questTracking?: Parameters<typeof createPauseCards>[1]["questTracking"],
) {
  const root = detached ? new FakeElement() : mountedRoot();
  beforeCreate?.(root);
  const options = {
    ...(paint ? { paint } : {}),
    ...(mapTracking ? { mapTracking } : {}),
    ...(questTracking ? { questTracking } : {}),
    labels: LABELS,
    onAchievements: vi.fn(),
    onBackToTitle: vi.fn(),
    onCheats: vi.fn(),
    onGalaxies: vi.fn(),
    onGalaxiesRefused: vi.fn(),
    onOpenChange: vi.fn(),
    onSettings: vi.fn(),
    onTravel: vi.fn(),
    onTravelRefused: vi.fn(),
    reducedMotion: () => true,
  };
  const pause = createPauseCards(root as unknown as HTMLElement, options);
  const modal = root.children[0]!;
  // Each Kit frame holds its role="dialog" card, whose scroll body holds the content box.
  const body = part(dialogOf(modal.children[0]!), "ui-modal-body").children[0]!;
  const ship = modal.children[1]!;
  return { body, modal, options, pause, root, ship, shipCard: dialogOf(ship) };
}

const dialogOf = (frame: FakeElement) =>
  frame.children.find((node) => node.getAttribute("role") === "dialog")!;
const part = (card: FakeElement, className: string) =>
  card.children.find((node) => node.className.split(" ").includes(className))!;

// The actions' buttons in DOM order: down the left column, then down the right.
const buttonsOf = (actions: FakeElement) => actions.querySelectorAll("button");

const shownActions = (actions: FakeElement) =>
  buttonsOf(actions)
    .filter((button) => !button.hidden)
    .map((button) => button.dataset.action);

const button = (actions: FakeElement, action: string) =>
  buttonsOf(actions).find((node) => node.dataset.action === action)!;

// Every text node under a node, depth first.
const texts = (node: FakeElement): string[] => [
  ...(node.textContent ? [node.textContent] : []),
  ...node.children.flatMap(texts),
];

it("uses standard Map and Resume actions with stable nodes and one native listener", () => {
  mapMeasurement();
  const { modal, pause, root } = cards();
  const map = button(modal, "pause-map");
  const resume = button(modal, "pause-resume");
  const resolve = (target: FakeElement) =>
    adaActions(root as unknown as HTMLElement).resolveHold(target as unknown as HTMLElement);
  pause.setState(state());
  pause.open();
  for (const control of [map, resume]) {
    expect(control.matches(".ui-standard-button")).toBe(true);
    expect(control.listeners.get("click")).toHaveLength(1);
    expect(resolve(control)?.available()).toBe(true);
  }
  pause.setState(state({ inDanger: true }));
  expect(button(modal, "pause-map")).toBe(map);
  expect(button(modal, "pause-resume")).toBe(resume);
  expect(map.hidden).toBe(false);
  expect(resolve(map)?.available()).toBe(true);
  map.click();
  expect(pause.isOpen()).toBe(true);
  expect(pause.mapOpen()).toBe(true);
  pause.dispose();
  expect(resume.listeners.get("click")).toEqual([]);
  expect(resolve(resume)).toBeNull();
});

it("keeps a declared unavailable action focusable and refuses native and held dispatch", () => {
  const ordered = pauseActions.pauseActions;
  vi.spyOn(pauseActions, "pauseActions").mockImplementation(() =>
    ordered().map((action) =>
      action.id === "backToTitle" ? { ...action, available: false } : action,
    ),
  );
  const cue = vi.spyOn(refusal, "refuse");
  const { modal, options, pause, root } = cards();
  pause.setState(state());
  pause.open();
  const exit = button(modal, "pause-backToTitle");
  expect(exit.matches(".ui-standard-button")).toBe(true);
  expect(exit.getAttribute("aria-disabled")).toBe("true");
  expect(exit.getAttribute("aria-description")).toBe("Action unavailable.");
  expect(exit.matches(":disabled")).toBe(false);
  exit.click();
  expect(cue).toHaveBeenCalledTimes(1);
  const held = adaActions(root as unknown as HTMLElement).resolveHold(
    exit as unknown as HTMLElement,
  );
  expect(held?.available()).toBe(true);
  held?.activate();
  expect(cue).toHaveBeenCalledTimes(2);
  expect(options.onBackToTitle).not.toHaveBeenCalled();
  expect(pause.isOpen()).toBe(true);
  pause.dispose();
});

it("admits the visible Pause X alongside Resume and excludes it under Ship", () => {
  const { modal, pause, root } = cards();
  const scoped = (element: FakeElement) =>
    inCurrentView(root as unknown as HTMLElement, element as unknown as HTMLElement);
  const close = button(modal, "close-pause");
  pause.setState(state());
  pause.open();
  expect(scoped(button(modal, "pause-resume"))).toBe(true);
  expect(scoped(close)).toBe(true);
  expect(close.className).toContain("ui-standard-button");
  expect(close.listeners.get("click")).toHaveLength(1);

  button(modal, "pause-ship").click();
  const shipClose = button(modal, "close-ship");
  expect(scoped(shipClose)).toBe(true);
  expect(shipClose.className).toContain("ui-standard-button");
  expect(shipClose.listeners.get("click")).toHaveLength(1);
  expect(scoped(close)).toBe(false);
  pause.dispose();
  expect(close.listeners.get("click")).toHaveLength(0);
  expect(shipClose.listeners.get("click")).toHaveLength(0);
});

function standaloneMap(root = mountedRoot()) {
  const onClose = vi.fn();
  const map = mapUI.createMapScreen(root as unknown as HTMLElement, {
    labels: LABELS.mapScreen,
    onClose,
    onGalaxies: () => {},
    onTravel: () => {},
    reducedMotion: () => true,
  });
  return { map, onClose, root };
}

const STATION: MapPlace = {
  id: "station:0,0",
  identified: true,
  job: false,
  kind: "station",
  label: "Station",
  objective: false,
  symbol: "station",
  travel: true,
  x: 400,
  y: 600,
};
function mapState(places: readonly MapPlace[]): MapScreenState {
  return {
    carrying: false,
    field: null,
    inDanger: false,
    job: null,
    map: { ...MAP, places },
    stardust: 50,
    towing: false,
  };
}
function mapMeasurement() {
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "", length: 0 }));
  vi.stubGlobal("devicePixelRatio", 1);
}

it.each([
  ["nearby", { distance: 360 }, "Too close to warp"],
  ["stardust", { stardust: 49 }, "Not enough Stardust"],
  ["danger", { inDanger: true }, "Get clear of the fight first"],
  ["towing", { towing: true }, "Tow the craft to safety first"],
  ["carrying", { carrying: true }, "Deliver your cargo first"],
] as const)("shows the %s Travel reason between the details and action row", (key, patch, text) => {
  mapMeasurement();
  const { modal, pause, root } = cards();
  const distance = "distance" in patch ? patch.distance : 361;
  const selectedMap = {
    ...MAP,
    places: [STATION],
    player: { x: STATION.x - distance, y: STATION.y },
  };
  pause.setState(state({ ...patch, map: selectedMap }));
  pause.open();
  button(modal, "pause-map").click();
  const map = root.querySelector('[data-dialog="map"]')!;
  buttonsOf(map)
    .find((node) => node.dataset.place === STATION.id)!
    .click();
  const panel = map.querySelector(".ada-map-panel")!;
  const [details, empty, reason, actions] = panel.children;
  expect(details?.className).toBe("ada-map-row");
  expect(details?.hidden).toBe(false);
  expect(empty?.hidden).toBe(true);
  expect(reason?.className).toBe("ada-map-reason");
  expect(reason?.children.find((node) => node.hasAttribute("data-shown"))?.textContent).toBe(text);
  expect(actions?.classList.contains("ada-map-place-actions")).toBe(true);
  const travel = button(map, "map-travel");
  expect(actions?.contains(travel)).toBe(true);
  expect(travel.getAttribute("aria-describedby")).toBe(`ada-map-travel-${key}`);
  pause.dispose();
});

it("keeps the empty note before danger and hides the action row without a place", () => {
  mapMeasurement();
  const { map, root } = standaloneMap();
  map.open();
  map.setState({ ...mapState([]), inDanger: true });
  const panel = root.querySelector(".ada-map-panel")!;
  const [details, empty, reason, actions] = panel.children;
  expect(details?.hidden).toBe(true);
  expect(empty?.className).toBe("ada-map-empty");
  expect(empty?.hidden).toBe(false);
  expect(reason?.children.find((node) => node.hasAttribute("data-shown"))?.textContent).toBe(
    "Get clear of the fight first",
  );
  expect(actions?.hidden).toBe(true);
  map.dispose();
});

it("shows the nearby Travel reason without a press and restores the same button outside the view", () => {
  mapMeasurement();
  const { modal, options, pause, root } = cards();
  const selectedMap = { ...MAP, places: [STATION], player: { x: STATION.x - 360, y: STATION.y } };
  pause.setState(state({ map: selectedMap }));
  pause.open();
  button(modal, "pause-map").click();
  const map = root.querySelector('[data-dialog="map"]')!;
  buttonsOf(map)
    .find((node) => node.dataset.place === STATION.id)!
    .click();
  const travel = button(map, "map-travel");
  const reason = map
    .querySelector(".ada-map-reason")!
    .children.find((leaf) => leaf.hasAttribute("data-shown"))!;
  expect(travel.hidden).toBe(false);
  expect(travel.matches(":disabled")).toBe(true);
  expect(reason.textContent).toBe("Too close to warp");
  expect(travel.getAttribute("aria-describedby")).toBe("ada-map-travel-nearby");
  pause.setState(state({ map: selectedMap, stardust: 49 }));
  expect(travel.matches(":disabled")).toBe(true);
  expect(reason.hasAttribute("data-shown")).toBe(true);
  travel.click();
  expect(options.onTravel).not.toHaveBeenCalled();
  pause.setState(
    state({
      map: { ...selectedMap, player: { ...selectedMap.player, x: selectedMap.player.x - 1 } },
    }),
  );
  expect(button(map, "map-travel")).toBe(travel);
  expect(travel.matches(":disabled")).toBe(false);
  expect(travel.getAttribute("aria-describedby")).toBeNull();
  expect(reason.hasAttribute("data-shown")).toBe(false);
  travel.click();
  expect(options.onTravel).toHaveBeenCalledExactlyOnceWith(STATION.id);
  pause.dispose();
});

it("labels Travel here and Galaxies in danger and passes each refused press on", () => {
  mapMeasurement();
  const cue = vi.spyOn(refusal, "refuse");
  const { modal, options, pause, root } = cards();
  pause.setState(state({ inDanger: true, map: { ...MAP, places: [STATION] }, stardust: 100 }));
  pause.open();
  button(modal, "pause-map").click();
  const map = root.querySelector('[data-dialog="map"]')!;
  buttonsOf(map)
    .find((node) => node.dataset.place === STATION.id)!
    .click();
  const travel = button(map, "map-travel");
  expect(travel.getAttribute("aria-disabled")).toBe("true");
  const reason = map
    .querySelector(".ada-map-reason")!
    .children.find((leaf) => leaf.hasAttribute("data-shown"));
  expect(reason?.textContent).toBe("Get clear of the fight first");
  travel.click();
  expect(cue).toHaveBeenCalledTimes(1);
  expect(options.onTravel).not.toHaveBeenCalled();
  expect(options.onTravelRefused).toHaveBeenCalledExactlyOnceWith(STATION.id);
  button(map, "map-galaxies").click();
  expect(cue).toHaveBeenCalledTimes(2);
  expect(options.onGalaxies).not.toHaveBeenCalled();
  expect(options.onGalaxiesRefused).toHaveBeenCalledTimes(1);
  pause.dispose();
});

it("keeps the Local Map tools named, registered once and revoked when the map closes", () => {
  mapMeasurement();
  const { map, root } = standaloneMap();
  const tools = [
    ["zoomOut", LABELS.mapScreen.zoomOut],
    ["zoomIn", LABELS.mapScreen.zoomIn],
    ["recentre", LABELS.mapScreen.centerOnAda],
  ] as const;
  try {
    map.setState(mapState([STATION]));
    map.open();
    const actions = tools.map(([id, label]) => {
      const tool = button(root, `map-${id}`);
      expect(tool.getAttribute("aria-label")).toBe(label);
      expect(tool.children.map(({ className }) => className.split(" "))).toEqual([
        expect.arrayContaining(["ui-hud-disc-face", "ada-disc"]),
      ]);
      expect(tool.listeners.get("click")).toHaveLength(1);
      const action = adaActions(root as unknown as HTMLElement).resolveHold(
        tool as unknown as HTMLElement,
      )!;
      expect(action.available()).toBe(true);
      expect(action.rule.holdMs).toBe(500);
      return { action, tool };
    });
    map.close();
    for (const { action } of actions) {
      expect(action.available()).toBe(false);
    }
    map.dispose();
    for (const { action, tool } of actions) {
      expect(action.available()).toBe(false);
      expect(tool.listeners.get("click")).toHaveLength(0);
    }
  } finally {
    map.dispose();
  }
});

it.each([
  [false, true, 1, "quest-close"],
  [true, true, 1, "close-quests"],
  [false, false, 2, "quest-close"],
] as const)(
  "opens and returns from selected place quests (blocked=%s, travel=%s, count=%s)",
  (inDanger, travelOffered, count, dismiss) => {
    mapMeasurement();
    const toggle = vi.fn();
    const openLinked = vi.fn();
    let tracked: string | null = null;
    const { modal, pause, root } = cards(
      false,
      undefined,
      undefined,
      { label: () => "Track", quests: openLinked, toggle },
      {
        canTrack: () => true,
        isTracked: (id) => id === tracked,
        stop: () => {
          tracked = null;
          return true;
        },
        track: (id) => {
          tracked = id;
          return true;
        },
      },
    );
    const entries = [
      {
        galaxy: 1 as const,
        id: "story:1:1",
        line: { kind: "story" as const, target: null, text: "Bring food" },
        locations: [],
      },
      {
        galaxy: 1 as const,
        id: "job:1:held",
        line: { kind: "job" as const, target: null, text: "Deliver a parcel" },
        locations: [],
      },
      {
        galaxy: 2 as const,
        id: "story:2:1",
        line: { kind: "story" as const, target: null, text: "Unrelated" },
        locations: [],
      },
    ];
    openLinked.mockReturnValue(entries.slice(0, count));
    const site = {
      ...STATION,
      questLinks: entries.slice(0, count).map(({ id, line }) => ({ id, label: line.text })),
      travel: travelOffered,
    };
    pause.setState(
      state({ galaxy: 1, inDanger, map: { ...MAP, places: [site] }, questEntries: entries }),
    );
    pause.open();
    button(modal, "pause-map").click();
    const map = root.querySelector('[data-dialog="map"]')!;
    const chip = buttonsOf(map).find((node) => node.dataset.place === site.id)!;
    chip.click();
    expect(chip.getAttribute("aria-pressed")).toBe("true");
    const travel = button(map, "map-travel");
    const quest = button(map, "map-quest");
    const job = button(map, "map-job");
    const track = button(map, "map-track");
    const actions = map.querySelector(".ada-map-place-actions")!;
    expect(actions.children.map((face) => face.children[0])).toEqual([travel, quest, job, track]);
    expect(actions.children.map(({ hidden }) => hidden)).toEqual([
      !travelOffered,
      false,
      count !== 2,
      false,
    ]);
    expect(quest.getAttribute("aria-label")).toBe("Quest: Bring food");
    const dialog = root.children.find((node) => node.className.includes("ada-quests-screen"))!;
    expect(buttonsOf(map).some(({ dataset }) => dataset.action === "map-quests")).toBe(false);
    track.click();
    expect(toggle).toHaveBeenCalledExactlyOnceWith(site);
    expect(openLinked).not.toHaveBeenCalled();
    expect(dialog.hidden).toBe(true);
    const verifyTracking = (title: string) => {
      const heading = dialog.querySelector(".ada-detail-header")!;
      const action = button(dialog, "quest-track");
      expect(heading.getAttribute("aria-label")).toBe(title);
      expect(heading.querySelector(".ada-tracked-badge")).toBeNull();
      action.click();
      expect(heading.querySelector(".ada-tracked-badge")?.getAttribute("aria-label")).toBe(
        "Tracked",
      );
      expect(button(dialog, "quest-track")).toBe(action);
      expect(action.textContent).toBe("Untrack");
      expect(heading.getAttribute("aria-label")).toBe(title);
      action.click();
      expect(heading.querySelector(".ada-tracked-badge")).toBeNull();
      expect(button(dialog, "quest-track")).toBe(action);
      expect(action.textContent).toBe("Track");
    };
    for (const [opener, title] of [
      [quest, "Bring food"],
      [job, "Deliver a parcel"],
    ] as const) {
      if (opener.hidden) {
        continue;
      }
      opener.click();
      expect(dialog.hidden).toBe(false);
      expect(texts(dialog)).toContain(title);
      verifyTracking(title);
      expect(buttonsOf(dialog).some(({ dataset }) => dataset.questId)).toBe(false);
      button(dialog, dismiss).click();
      expect(dialog.hidden).toBe(true);
      expect(pause.mapOpen()).toBe(true);
      expect(chip.getAttribute("aria-pressed")).toBe("true");
      expect(focused()).toBe(opener);
    }
    const restoreGalaxy = vi.fn();
    expect(pause.openGalaxyQuest(entries[0]!.id, restoreGalaxy)).toBe(true);
    verifyTracking(entries[0]!.line.text);
    button(dialog, "quest-close").click();
    expect(restoreGalaxy).toHaveBeenCalledOnce();
    pause.setState(
      state({
        galaxy: 1,
        map: { ...MAP, places: [{ ...site, questLinks: [] }] },
        questEntries: entries,
      }),
    );
    expect(quest.hidden).toBe(true);
    expect(job.hidden).toBe(true);
    pause.dispose();
  },
);

it("publishes the hidden Local Map field and all ten chrome nodes already bound", () => {
  const root = mountedRoot();
  const actions = adaActions(root as unknown as HTMLElement);
  const assertBound = actions.assertBound;
  const bind = actions.bind;
  const append = root.append.bind(root);
  const fields = new Set<unknown>();
  const observed = vi.fn();
  const style = vi.fn(() => {
    throw Error("Map construction read connected geometry");
  });
  vi.stubGlobal("getComputedStyle", style);
  vi.spyOn(actions, "bind").mockImplementation((action, element) => {
    fields.add(element);
    return bind(action, element);
  });
  vi.spyOn(root, "append").mockImplementation((...nodes) => {
    append(...nodes);
    const [screen] = nodes;
    if (!(screen instanceof FakeElement)) {
      throw Error("Map root must be an element");
    }
    expect(screen.isConnected).toBe(true);
    const controls = screen
      .querySelectorAll("button")
      .map((node) => {
        try {
          assertBound(node as unknown as HTMLElement);
          return node.dataset.action!;
        } catch {
          return `${node.dataset.action} (unbound)`;
        }
      })
      .sort();
    observed({
      controls,
      field: fields.has(screen.querySelector(".ada-map-screen")),
      hidden: screen.hidden,
      travelHidden: screen.querySelector(".ada-map-panel")!.hidden,
    });
  });
  const audit = vi.spyOn(actions, "assertBound");
  const { map } = standaloneMap(root);
  try {
    expect(observed).toHaveBeenCalledExactlyOnceWith({
      controls: [
        "map-close",
        "map-close-x",
        "map-galaxies",
        "map-job",
        "map-quest",
        "map-recentre",
        "map-track",
        "map-travel",
        "map-zoomIn",
        "map-zoomOut",
      ],
      field: true,
      hidden: true,
      travelHidden: true,
    });
    // Once complete and detached, then once attached.
    expect(audit.mock.calls).toEqual([[map.element], [map.element]]);
    expect(style).not.toHaveBeenCalled();
  } finally {
    map.dispose();
  }
});

it("rolls back the Local Map before publication when its audit fails and releases owned bindings", () => {
  const root = mountedRoot();
  const append = vi.spyOn(root, "append");
  const made = watchButtons(root);
  failAudit(root, (subtree) => subtree.children.some((node) => node.dataset.dialog === "map"));
  expect(() => standaloneMap(root)).toThrow("no action binding");
  expect(append).not.toHaveBeenCalled();
  expect(made.length).toBeGreaterThan(0);
  for (const { dispose } of made) {
    expect(dispose).toHaveBeenCalledOnce();
  }
});

it("mounts no Local Map outside a live action root", () => {
  const root = new FakeElement();
  PAGE.body!.append(root);
  const append = vi.spyOn(root, "append");
  expect(() => standaloneMap(root)).toThrow("No live action root");
  expect(append).not.toHaveBeenCalled();
  expect(root.children).toEqual([]);
});

it("audits a detached Map once more when it first opens attached", () => {
  const root = fixtureActionRoot(new FakeElement());
  const audit = vi.spyOn(adaActions(root as unknown as HTMLElement), "assertBound");
  const { map } = standaloneMap(root);
  try {
    expect(audit.mock.calls).toEqual([[map.element]]);
    PAGE.body!.append(root);
    map.open();
    map.close();
    map.open();
    expect(audit.mock.calls).toEqual([[map.element], [map.element]]);
  } finally {
    map.dispose();
  }
});

it.each(["open", "update"] as const)(
  "rolls back a Map chip batch whose audit fails before attaching it during %s",
  (phase) => {
    mapMeasurement();
    const { map, root } = standaloneMap();
    if (phase === "update") {
      map.setState(mapState([STATION]));
      map.open();
      map.locate(STATION.id);
    }
    const layer = root.querySelector(".ada-map-places")!;
    const previous = [...layer.children];
    const insert = vi.spyOn(layer, "insertBefore");
    const made = watchButtons(root);
    let chips = 0;
    const audit = failAudit(
      root,
      (subtree) => subtree.className.split(" ").includes("ada-map-place") && ++chips === 2,
    );
    const next = mapState([
      { ...STATION, id: "station:0,1" },
      { ...STATION, id: "station:0,2" },
    ]);
    const apply = () => {
      map.setState(next);
      if (phase === "open") {
        map.open();
      }
    };
    try {
      expect(apply).toThrow("no action binding");
      expect(made).toHaveLength(2);
      expect(insert).not.toHaveBeenCalled();
      expect(made.every(({ element }) => !element.isConnected)).toBe(true);
      expect(layer.children).toEqual(previous);
      expect(map.isOpen()).toBe(phase === "update");
      if (phase === "update") {
        expect(previous[0]?.getAttribute("aria-pressed")).toBe("true");
      }
      for (const { dispose } of made) {
        expect(dispose).toHaveBeenCalledOnce();
      }
      audit.mockRestore();
      apply();
      expect(layer.children.map((chip) => chip.dataset.place).sort()).toEqual([
        "station:0,1",
        "station:0,2",
      ]);
    } finally {
      map.dispose();
    }
  },
);

it("names an unknown place without offering quest or job details", () => {
  mapMeasurement();
  const { map } = standaloneMap();
  try {
    map.open();
    map.setState(mapState([{ ...STATION, identified: false, label: "", travel: false }]));
    const unknown = map.element.querySelector<HTMLElement>(".ada-map-place")!;
    expect(unknown.style.setProperty).toHaveBeenLastCalledWith(
      "--glyph",
      expect.stringContaining("map-unknown"),
    );
    expect(unknown.dataset.identified).toBe("false");
    expect(unknown.getAttribute("aria-label")).toBe("Unknown signal");
  } finally {
    map.dispose();
  }
});

describe("Paused card", () => {
  it("Back returns the local map to Pause and keeps held input blocked until Resume", () => {
    const original = mapUI.createMapScreen;
    let mapOpen = false;
    const spy = vi.spyOn(mapUI, "createMapScreen").mockImplementation((...args) => {
      const map = original(...args);
      return {
        ...map,
        close: () => {
          map.element.hidden = true;
          map.element.querySelector<HTMLElement>(".ada-map-screen")!.hidden = true;
          mapOpen = false;
        },
        isOpen: () => mapOpen,
        open: () => {
          map.element.hidden = false;
          map.element.querySelector<HTMLElement>(".ada-map-screen")!.hidden = false;
          mapOpen = true;
        },
      };
    });
    try {
      const controls = new ControlState();
      controls.keys.down({ code: "KeyD", preventDefault() {} });
      expect(controls.sample().move.x).toBe(1);
      const { body, options, pause, root } = cards();
      options.onOpenChange.mockImplementation((open: boolean) => {
        if (open) {
          controls.openModal();
        } else {
          controls.closeModal();
        }
      });
      pause.setState(state());
      pause.open();
      button(body.children[0]!, "pause-map").click();
      expect(pause.mapOpen()).toBe(true);
      expect(controls.accepts()).toBe(false);
      const footer = root.querySelectorAll().find((entry) => entry.dataset.action === "map-close")!;
      expect(footer.textContent).toBe("Back");
      const close = root
        .querySelectorAll()
        .find((entry) => entry.dataset.action === "map-close-x")!;
      close.click();
      expect(pause.mapOpen()).toBe(false);
      expect(pause.isOpen()).toBe(true);
      expect(controls.accepts()).toBe(false);
      expect(options.onOpenChange.mock.calls).toEqual([[true]]);
      expect(focused()).toBe(button(body.children[0]!, "pause-map"));
      button(body.children[0]!, "pause-resume").click();
      expect(pause.isOpen()).toBe(false);
      expect(controls.accepts()).toBe(true);
      expect(controls.sample()).toMatchObject({ move: { x: 0, y: 0 }, use: false });
      expect(options.onOpenChange).toHaveBeenLastCalledWith(false);
      pause.dispose();
    } finally {
      spy.mockRestore();
    }
  });

  it("registers and releases the map's font completion listener", () => {
    const fonts = document.fonts;
    const add = vi.spyOn(fonts, "addEventListener");
    const remove = vi.spyOn(fonts, "removeEventListener");
    const { pause } = cards();
    expect(add).toHaveBeenCalledWith("loadingdone", expect.any(Function));
    expect(() => fonts.dispatchEvent(new Event("loadingdone"))).not.toThrow();
    pause.dispose();
    expect(remove).toHaveBeenCalledWith("loadingdone", add.mock.calls[0]![1]);
  });

  it("builds two equal Kit columns: the destinations, then the fixed list ending in Resume", () => {
    const { body, pause } = cards();
    pause.setState(state({ job: "Chart the Sleepy Tug" }));
    pause.open();
    expect(body.children).toHaveLength(1);
    const actions = body.children[0]!;
    expect(actions.className).toBe("ui-layout-columns");
    expect(actions.getAttribute("data-ui-layout-sizing")).toBe("equal");
    const [left, right] = actions.children;
    expect([left, right].map((group) => group!.getAttribute("data-ui-action-axis"))).toEqual([
      "stack",
      "stack",
    ]);
    expect(shownActions(left!)).toEqual([
      "pause-cheats",
      "pause-map",
      "pause-quests",
      "pause-ship",
    ]);
    expect(shownActions(right!)).toEqual([
      "pause-achievements",
      "pause-settings",
      "pause-backToTitle",
      "pause-resume",
    ]);
    expect(button(actions, "pause-resume").getAttribute("data-ui-button-role")).toBe("primary");
    expect(focused()).toBe(button(actions, "pause-resume"));
    // DOM and keyboard order run down the left column, then down the right.
    expect(buttonsOf(actions).map((node) => node.textContent)).toEqual([
      "Cheats",
      "Map",
      "Quests / Jobs",
      "Ship",
      "Achievements",
      "Settings",
      "Back to title",
      "Resume",
      "Close",
    ]);
    pause.dispose();
  });

  it("gives each column half the body's width less BUTTON_GAP where the unit is fractional", () => {
    // 1280x720: 16/9 CSS px per unit. The 368 unit body is 654.2 CSS px, which clientWidth rounds.
    const unit = 16 / 9;
    const computed = PAGE.defaultView.getComputedStyle;
    PAGE.defaultView.getComputedStyle = (element) => {
      const style = computed(element);
      return {
        ...style,
        getPropertyValue: (name: string) =>
          name === "--ui-unit" ? String(unit) : noFrameInset(name),
        width: style.width === "654px" ? "654.203px" : style.width,
      };
    };
    vi.spyOn(FakeElement.prototype, "clientWidth", "get").mockReturnValue(654);
    const { body, pause } = cards();
    pause.setState(state());
    pause.open();
    for (const group of body.children[0]!.children) {
      expect(group.style.setProperty).toHaveBeenCalledWith("--ui-action-group-width", "176");
    }
    pause.dispose();
  });

  it("keeps every action, Back to title included, available in danger", () => {
    const { body, options, pause } = cards();
    pause.setState(state({ inDanger: true }));
    pause.open();
    const actions = buttonsOf(body.children[0]!).filter((node) => !node.hidden);
    expect(actions.map((node) => node.getAttribute("aria-disabled"))).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
    button(body.children[0]!, "pause-backToTitle").click();
    expect(options.onBackToTitle).toHaveBeenCalledOnce();
  });

  it("steps Tab through the open local map above the app surface, as createControls orders them", () => {
    mapMeasurement();
    const controls = createControlsStatements();
    // The app's own foreground surface, from createControls, registered before or after the
    // Paused cards (and the local map they build) as createControls does.
    let leaveApp: (() => void) | undefined;
    const registerApp = (root: FakeElement) => {
      const code = [
        ...["foregroundRoot", "appRoot", "hudRank", "appFocusOrder", "leaveForeground"].map(
          controls.text,
        ),
        "leaveForeground;",
      ].join("\n");
      leaveApp = runInContext(
        ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2023 } })
          .outputText,
        createContext({
          FOCUSABLE: "button, [tabindex]",
          Node: FakeElement,
          actions: adaActions(root as unknown as HTMLElement),
          registerForegroundSurface,
          requiredReady: () => true,
          settings: { root },
          state: { accepts: () => false },
          status: { shield: { contains: () => false } },
        }),
      ) as () => void;
    };
    const appFirst = controls.at("leaveForeground") < controls.at("pause");
    const { body, pause, root } = cards(false, appFirst ? registerApp : undefined);
    if (!appFirst) {
      registerApp(root);
    }
    pause.setState(state({ inDanger: true }));
    pause.open();
    button(body.children[0]!, "pause-map").click();
    expect(pause.mapOpen()).toBe(true);
    const close = button(root, "map-close");
    close.focus();
    // The footer's Close, then the close X last, then round to the tools left to right.
    const order = ["map-close-x", "map-zoomOut", "map-zoomIn", "map-recentre"];
    const tabbed = order.map(() => {
      expect(dispatchKey("Tab").defaultPrevented).toBe(true);
      return focused()?.dataset.action;
    });
    expect(tabbed).toEqual(order);
    for (const action of ["map-zoomIn", "map-zoomOut", "map-close-x"]) {
      dispatchKey("Tab", true);
      expect(focused()?.dataset.action).toBe(action);
    }
    dispatchKey("Tab", true);
    expect(focused()).toBe(close);
    // The arrow keys step through the same order.
    const arrowed = order.map(() => {
      expect(dispatchKey("ArrowRight").defaultPrevented).toBe(true);
      return focused()?.dataset.action;
    });
    expect(arrowed).toEqual(order);
    leaveApp?.();
    pause.dispose();
  });
});

it("orders the app's HUD as it shows: the top row, the conversation box, the shield pill, the edge markers", () => {
  const controls = createControlsStatements();
  const node = (name: string, within?: string) => ({
    closest: (selector: string) => (selector === within ? {} : null),
    name,
  });
  const shield = node("shield");
  // DOM order: the overlay's pause disc, shield pill and weapons, then the markers and the
  // conversation box mounted after it in the view host.
  const nodes = [
    node("pause"),
    node("stardust"),
    shield,
    node("laser"),
    node("marker", ".ada-penny-markers"),
    node("conversation", ".ada-conversation"),
  ];
  const appFocusOrder = runInContext(
    ts.transpileModule(
      [controls.text("hudRank"), controls.text("appFocusOrder"), "appFocusOrder;"].join("\n"),
      { compilerOptions: { target: ts.ScriptTarget.ES2023 } },
    ).outputText,
    createContext({
      FOCUSABLE: "button",
      appRoot: { querySelectorAll: () => nodes },
      status: { shield: { contains: (target: unknown) => target === shield } },
    }),
  ) as () => { name: string }[];
  expect(appFocusOrder().map(({ name }) => name)).toEqual([
    "pause",
    "stardust",
    "laser",
    "conversation",
    "shield",
    "marker",
  ]);
});

// createControls' own statements, found by the name each declares.
function createControlsStatements() {
  const source = ts.createSourceFile(
    "controls.ts",
    readFileSync(new URL("../../game/controls/index.ts", import.meta.url), "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  let statements: readonly ts.Statement[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isFunctionDeclaration(node) && node.name?.text === "createControls") {
      statements = node.body!.statements;
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  const at = (name: string) => {
    const index = statements.findIndex(
      (node) =>
        ts.isVariableStatement(node) &&
        node.declarationList.declarations.some(
          (declaration) => declaration.name.getText(source) === name,
        ),
    );
    if (index < 0) {
      throw Error(`Missing createControls declaration ${name}`);
    }
    return index;
  };
  return { at, text: (name: string) => statements[at(name)]!.getText(source) };
}

describe("Ship card", () => {
  it.each([2, 4])(
    "keeps level %s Shield prose and status above HP and restores the Ship row",
    (level) => {
      const { body, pause, root, ship } = cards();
      pause.setState(
        state({
          ship: {
            ...SHIP,
            shield: level,
            shieldHealth: { capacity: 5 * (level + 1), rechargeDelay: 3, shield: 8.2 },
          },
        }),
      );
      pause.open();
      button(body.children[0]!, "pause-ship").click();
      const shield = buttonsOf(ship).find((node) => node.dataset.item === "equipment:shield")!;
      shield.click();

      const dismiss = button(root, "dismiss-weapon-detail");
      expect(dismiss.textContent).toBe("Back");
      const maxed = root.querySelector(".ada-detail-maxed")!;
      const [, description, status, quantity] = maxed.parentElement!.children;
      expect(description?.children[0]?.textContent).toBe(
        "Absorbs damage and recharges after a quiet stretch.",
      );
      expect(description?.children[1]?.textContent).toContain("you lose all carried ore");
      expect(description?.children[2]?.textContent).toBe(
        level === 2 ? "Each level adds 5 shield HP." : undefined,
      );
      expect(status).toMatchObject({
        hidden: level === 2,
        textContent: level === 4 ? "Fully upgraded." : "",
      });
      expect(quantity?.textContent).toBe(`8 / ${5 * (level + 1)} HP`);
      expect(focused()).toBe(dismiss);
      dismiss.click();
      expect(focused()).toBe(shield);
    },
  );

  it("moves focus with no focus ring after a touch and the ring after a key", () => {
    const { body, pause, ship } = cards();
    pause.setState(state());
    pause.open();
    const shipButton = button(body.children[0]!, "pause-ship");
    PAGE.dispatchEvent(new Event("touchstart"));
    shipButton.click();
    expect(focused()).toBe(
      ship.querySelectorAll().find((button) => button.dataset.action === "back-ship"),
    );
    expect(lastFocusOptions).toEqual({ focusVisible: false, preventScroll: true });
    PAGE.dispatchEvent(new Event("keydown"));
    pause.closeShip();
    expect(focused()).toBe(shipButton);
    expect(lastFocusOptions).toBeUndefined();
  });

  it("rebuilds its rows when the ship changes while it shows", () => {
    const { body, pause, shipCard } = cards();
    pause.setState(state());
    pause.open();
    button(body.children[0]!, "pause-ship").click();
    pause.setState(state({ ship: { ...SHIP, stardust: 5 } }));
    expect(texts(shipCard)).toContain("5");
    expect(texts(shipCard)).not.toContain("1,234");
  });

  it("leaves focus alone on a galaxy map close while the local map is closed", () => {
    const { pause } = cards();
    pause.setState(state());
    pause.open();
    focusLog.length = 0;
    pause.focusGalaxies();
    expect(focusLog).toEqual([]);
  });
});

it("opens the existing Quests route directly from carried cargo and preserves pause until closed", () => {
  const original = mapUI.createMapScreen;
  let mapOpen = false;
  const spy = vi.spyOn(mapUI, "createMapScreen").mockImplementation((...args) => ({
    ...original(...args),
    close: () => {
      mapOpen = false;
    },
    isOpen: () => mapOpen,
    open: () => {
      mapOpen = true;
    },
  }));
  const { options, pause, root } = cards();
  pause.setState(state({ carrying: true }));
  pause.openQuests();
  expect(
    root.querySelectorAll().find((node) => node.dataset.action === "quest-close")!.textContent,
  ).toBe("Back");
  expect(pause.isOpen()).toBe(true);
  expect(pause.mapOpen()).toBe(true);
  expect(options.onOpenChange).toHaveBeenLastCalledWith(true);
  pause.closeMap();
  expect(pause.mapOpen()).toBe(true);
  expect(pause.isOpen()).toBe(true);
  pause.close();
  expect(pause.isOpen()).toBe(false);
  expect(options.onOpenChange).toHaveBeenLastCalledWith(false);
  pause.dispose();
  spy.mockRestore();
});

it("opens Quests from the pause menu and keeps pause through both back layers until Resume", () => {
  const original = mapUI.createMapScreen;
  let mapOpen = false;
  const spy = vi.spyOn(mapUI, "createMapScreen").mockImplementation((...args) => ({
    ...original(...args),
    close: () => {
      mapOpen = false;
    },
    isOpen: () => mapOpen,
    open: () => {
      mapOpen = true;
    },
  }));
  try {
    const { body, options, pause, root } = cards();
    pause.setState(state({ map: { ...MAP, quests: [] } }));
    pause.open();
    const tasks = button(body.children[0]!, "pause-quests");
    expect(tasks.textContent).toBe("Quests / Jobs");
    tasks.click();
    expect(
      root.querySelectorAll().find((node) => node.dataset.action === "quest-close")!.textContent,
    ).toBe("Back");
    expect(
      root.children.find((child) => child.className.includes("ada-quests-screen"))?.hidden,
    ).toBe(false);
    expect(pause.mapOpen()).toBe(false);
    expect(options.onOpenChange.mock.calls).toEqual([[true]]);
    expect(options.onTravel).not.toHaveBeenCalled();
    expect(options.onBackToTitle).not.toHaveBeenCalled();
    pause.closeMap();
    expect(pause.mapOpen()).toBe(false);
    expect(pause.isOpen()).toBe(true);
    pause.closeMap();
    expect(pause.mapOpen()).toBe(false);
    expect(pause.isOpen()).toBe(true);
    expect(focused()?.dataset.action).toBe("pause-quests");
    expect(options.onOpenChange.mock.calls).toEqual([[true]]);
    button(body.children[0]!, "pause-resume").click();
    expect(pause.isOpen()).toBe(false);
    expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
    pause.dispose();
  } finally {
    spy.mockRestore();
  }
});

describe("Menu", () => {
  const opener = () => {
    const entry = new FakeElement();
    PAGE.body!.append(entry);
    return entry;
  };

  it("shows Start's actions in one column above the primary Close and returns to its opener", () => {
    const { body, modal, options, pause } = cards();
    const entry = opener();
    pause.setState(state({ menuContext: "start", place: null }));
    pause.openMenu(entry as unknown as HTMLElement);
    const actions = body.children[0]!;
    expect(actions.children).toHaveLength(1);
    expect(shownActions(actions.children[0]!)).toEqual([
      "pause-achievements",
      "pause-cheats",
      "pause-settings",
      "pause-close",
    ]);
    expect(button(actions, "pause-close").getAttribute("data-ui-button-role")).toBe("primary");
    const card = dialogOf(modal.children[0]!);
    expect(card.dataset.navigation).toBe("menu");
    expect(texts(card)).toContain("Menu");
    expect(texts(card)).not.toContain("Paused");
    expect(pause.menuOpen()).toBe(true);
    expect(focused()).toBe(button(actions, "pause-close"));
    button(actions, "pause-close").click();
    expect(pause.isOpen()).toBe(false);
    expect(focused()).toBe(entry);
    expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
    pause.dispose();
  });

  it("compacts the stack's gaps where the card's body would scroll", () => {
    const { body, pause } = cards();
    Object.assign(body.parentElement!, { scrollHeight: 1000 });
    pause.setState(state({ menuContext: "nonplay", place: null }));
    pause.openMenu(opener() as unknown as HTMLElement);
    expect(body.children[0]!.children[0]!.getAttribute("data-ui-action-gap")).toBe("pause-compact");
    pause.dispose();
  });

  it("puts Back to title above Close outside Start and keeps Menu under its children", () => {
    const { body, modal, options, pause } = cards();
    const entry = opener();
    pause.setState(state({ menuContext: "nonplay", place: null }));
    pause.openMenu(entry as unknown as HTMLElement);
    const actions = body.children[0]!;
    expect(actions.children).toHaveLength(1);
    expect(shownActions(actions)).toEqual([
      "pause-achievements",
      "pause-cheats",
      "pause-settings",
      "pause-backToTitle",
      "pause-close",
    ]);
    const settings = button(actions, "pause-settings");
    settings.click();
    expect(options.onSettings).toHaveBeenCalledOnce();
    expect(modal.hidden).toBe(true);
    expect(pause.menuOpen()).toBe(true);
    pause.restorePaused("settings");
    expect(modal.hidden).toBe(false);
    expect(pause.menuOpen()).toBe(true);
    expect(focused()).toBe(settings);
    expect(dispatchEscape().defaultPrevented).toBe(true);
    expect(pause.isOpen()).toBe(false);
    expect(focused()).toBe(entry);
    pause.openMenu(entry as unknown as HTMLElement);
    button(actions, "pause-backToTitle").click();
    expect(options.onBackToTitle).toHaveBeenCalledOnce();
    expect(pause.isOpen()).toBe(false);
    // Pause in flight shows its own actions again.
    pause.setState(state());
    pause.open();
    expect(pause.menuOpen()).toBe(false);
    expect(dialogOf(modal.children[0]!).dataset.navigation).toBe("pause");
    expect(actions.children).toHaveLength(2);
    expect(shownActions(actions)).toContain("pause-resume");
    expect(shownActions(actions)).not.toContain("pause-close");
    pause.dispose();
  });
});

describe("published modal layer routing", () => {
  it("closes Ship before Paused on separate Escape presses and releases its inert marks", () => {
    const { body, modal, pause } = cards();
    pause.setState(state());
    pause.open();
    const shipButton = button(body.children[0]!, "pause-ship");
    shipButton.click();
    expect(pause.shipOpen()).toBe(true);
    expect(modal.children[0]!.hasAttribute("inert")).toBe(true);
    const escape = () => {
      expect(dispatchEscape().defaultPrevented).toBe(true);
    };
    escape();
    expect(pause.shipOpen()).toBe(false);
    expect(pause.isOpen()).toBe(true);
    expect(focused()).toBe(shipButton);
    escape();
    expect(pause.isOpen()).toBe(false);
    expect(modal.children.every((child) => !child.hasAttribute("inert"))).toBe(true);
    pause.dispose();
  });
});

it("opens a held quest directly, returns All quests to its list, and resumes only on Close", () => {
  const { options, pause, root } = cards();
  const entry = {
    galaxy: 1 as const,
    id: "story:1:1",
    line: {
      description: "Approved full description",
      kind: "story" as const,
      nextStep: "Deliver Food",
      progress: "1 / 1",
      target: null,
      text: "Food objective",
    },
    locations: [],
  };
  pause.setState(state({ galaxy: 1, questEntries: [entry] }));
  pause.openQuest(entry.id, "flight");
  const quests = root.children.find((child) => child.className.includes("ada-quests-screen"))!;
  expect(quests.hidden).toBe(false);
  expect(pause.isOpen()).toBe(true);
  expect(pause.mapOpen()).toBe(false);
  expect(texts(quests)).toContain("Approved full description");
  const find = (action: string) =>
    quests.querySelectorAll().find((button) => button.dataset.action === action)!;
  expect(find("quest-other").textContent).toBe("All quests");
  expect(find("quest-other").matches(".ui-standard-button")).toBe(true);
  expect(find("quest-close").textContent).toBe("Close");
  find("quest-other").click();
  const row = quests.querySelectorAll().find((button) => button.dataset.questId === entry.id)!;
  row.click();
  expect(find("quest-back")).toBeDefined();
  expect(find("quest-other")).toBeUndefined();
  find("quest-back").click();
  expect(quests.querySelectorAll().some((button) => button.dataset.questId === entry.id)).toBe(
    true,
  );
  expect(focused()?.dataset.questId).toBe(entry.id);
  find("quest-close").click();
  expect(pause.isOpen()).toBe(false);
  expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
  pause.dispose();
});

it.each(["close-quests", "quest-close", "back"])(
  "returns direct HUD detail to flight through %s",
  (method) => {
    const { pause, root } = cards();
    pause.setState(
      state({
        questEntries: [
          {
            galaxy: 1,
            id: "held",
            line: { kind: "job", reward: "17 Stardust", target: null, text: "Held job" },
            locations: [],
          },
        ],
      }),
    );
    pause.openQuest("held", "flight");
    if (method === "back") {
      pause.close();
    } else {
      root.children
        .find((child) => child.className.includes("ada-quests-screen"))!
        .querySelectorAll()
        .find((button) => button.dataset.action === method)!
        .click();
    }
    expect(pause.isOpen()).toBe(false);
    const quests = root.children.find((child) => child.className.includes("ada-quests-screen"))!;
    expect(quests.hidden).toBe(true);
    pause.dispose();
  },
);

it.each(["quest-back", "Escape", "back"])(
  "returns list detail to the list through %s without resuming",
  (method) => {
    const { pause, root } = cards();
    pause.setState(
      state({
        questEntries: [
          {
            galaxy: 1,
            id: "held",
            line: { kind: "job", target: null, text: "Held job" },
            locations: [],
          },
        ],
      }),
    );
    pause.openQuest("held", "flight");
    root
      .querySelectorAll()
      .find((button) => button.dataset.action === "quest-other")!
      .click();
    root
      .querySelectorAll()
      .find((button) => button.dataset.questId === "held")!
      .click();
    if (method === "Escape") {
      dispatchEscape();
    } else if (method === "back") {
      pause.closeMap();
    } else {
      root.children
        .find((child) => child.className.includes("ada-quests-screen"))!
        .querySelectorAll()
        .find((button) => button.dataset.action === method)!
        .click();
    }
    expect(pause.isOpen()).toBe(true);
    expect(root.querySelectorAll().some((button) => button.dataset.questId === "held")).toBe(true);
    pause.dispose();
  },
);

it("opens Map from Pause when no destinations have been discovered", () => {
  mapMeasurement();
  const { body, options, pause } = cards();
  const actions = body.children[0]!;
  pause.setState(state({ map: { ...MAP, mapped: 0 } }));
  pause.open();
  expect(shownActions(actions)).toEqual([
    "pause-cheats",
    "pause-map",
    "pause-quests",
    "pause-ship",
    "pause-achievements",
    "pause-settings",
    "pause-backToTitle",
    "pause-resume",
  ]);
  expect(button(actions, "pause-map").getAttribute("aria-disabled")).toBe(null);
  button(actions, "pause-map").click();
  expect(pause.mapOpen()).toBe(true);
  expect(options.onGalaxies).not.toHaveBeenCalled();
  pause.dispose();
});

it.each(["back-ship", "close-ship"])(
  "returns Ship to Paused through %s without resuming gameplay",
  (method) => {
    const { body, options, pause, ship } = cards();
    pause.setState(state());
    pause.open();
    const opener = button(body.children[0]!, "pause-ship");
    opener.click();
    const footer = ship.querySelectorAll().find((button) => button.dataset.action === "back-ship")!;
    expect(footer.textContent).toBe("Back");
    expect(footer.getAttribute("data-ui-button-role")).toBe("primary");
    expect(footer.className).toContain("ui-standard-button");
    expect(footer.tagName).toBe("BUTTON");
    expect(footer.listeners.get("click")).toHaveLength(1);
    ship
      .querySelectorAll()
      .find((button) => button.dataset.action === method)!
      .click();
    expect(pause.shipOpen()).toBe(false);
    expect(pause.isOpen()).toBe(true);
    expect(options.onOpenChange.mock.calls).toEqual([[true]]);
    expect(focused()).toBe(opener);
    pause.dispose();
    expect(footer.listeners.get("click")).toHaveLength(0);
  },
);

const shipDetailItems = [
  "equipment:engine",
  "equipment:tractor",
  "cargo:holodisks",
  "cargo:carrying:spares",
  "weapon:laser",
];

it.each(shipDetailItems)("returns %s details to the same Ship and item context", (item) => {
  const { body, modal, options, pause, root, ship } = cards();
  const populated = {
    ...SHIP,
    carrying: [{ id: "spares", name: "Spare parts" }],
    towing: { id: "tug", name: "Sleepy Tug" },
  };
  pause.setState(state({ ship: populated }));
  pause.open();
  button(body.children[0]!, "pause-ship").click();
  const origin = ship.querySelectorAll().find((node) => node.dataset.item === item)!;
  expect(origin).toBeDefined();
  const snapshot = structuredClone(populated);
  origin.click();
  expect(modal.hidden).toBe(true);
  expect(pause.shipOpen()).toBe(true);
  const detail = root.children.find(
    (node) => node !== modal && node.className === "ada-modal" && !node.hidden,
  )!;
  const upgrade = item.startsWith("weapon:") || item.startsWith("equipment:");
  const kind = upgrade ? "weapon-detail" : "resource";
  expect(detail.querySelector(".ada-detail-level")?.hidden).toBe(true);
  if (upgrade) {
    const header = detail.querySelector(".ada-detail-header")!;
    const name =
      item === "weapon:laser" ? "Laser" : item === "equipment:tractor" ? "Tractor beam" : "Engine";
    expect(header.children.at(-1)?.textContent).toBe(name);
    if (item === "equipment:tractor") {
      expect(detail.textContent).toContain("Each level pulls pickups from farther away");
    }
  }
  if (item === "cargo:holodisks") {
    const header = detail.querySelector(".ada-detail-header")!;
    const quantity = detail.querySelector(".ada-detail-quantity")!;
    const [, description, amount] = quantity.parentElement!.children;
    expect(header.children.at(-1)?.textContent).toBe("Holodisks");
    expect(description?.textContent).toBe(CONTENT.labels.holodiskAbout);
    expect(amount).toBe(quantity);
    expect(quantity.hidden).toBe(false);
    expect(quantity.children.at(-1)?.textContent).toBe("2 of 6");
  }
  if (item.startsWith("cargo:") && item !== "cargo:holodisks") {
    const header = detail.querySelector(".ada-detail-header")!;
    const quantity = detail.querySelector(".ada-detail-quantity")!;
    expect(header.children.at(-1)?.textContent).toBe("Spare parts");
    expect(quantity.hidden).toBe(true);
  }
  const dismiss = button(detail, `dismiss-${kind}`);
  expect(dismiss.textContent).toBe("Back");
  expect(detail.querySelector(".ada-action-footer")?.dataset.footerAction).toBe("back");
  dismiss.click();
  expect(pause.shipOpen()).toBe(true);
  expect(modal.hidden).toBe(false);
  expect(focused()).toBe(origin);
  expect(populated).toEqual(snapshot);
  expect(options.onBackToTitle).not.toHaveBeenCalled();
  expect(options.onGalaxies).not.toHaveBeenCalled();
  origin.click();
  button(detail, `close-${kind}`).click();
  expect(detail.hidden).toBe(true);
  expect(modal.hidden).toBe(false);
  expect(focused()).toBe(origin);
  expect(options.onOpenChange.mock.calls).toEqual([[true]]);
  pause.dispose();
});

it.each(["dismiss-ship-paint", "close-ship-paint"])(
  "returns Paint to its Ship row through %s with a Back footer",
  (action) => {
    const select = vi.fn();
    const { body, modal, options, pause, root, ship } = cards(false, undefined, {
      applyLabel: "Apply",
      current: () => "classic",
      inUseLabel: "In use",
      schemes: () => [{ id: "classic", name: "Classic" }],
      select,
      title: "Ship paint",
    });
    pause.setState(state());
    pause.open();
    button(body.children[0]!, "pause-ship").click();
    const origin = ship.querySelector('[data-item="equipment:paint"]')!;
    origin.click();
    expect(modal.hidden).toBe(true);
    const detail = root.children.find(
      (node) => node !== modal && node.className === "ada-modal" && !node.hidden,
    )!;
    const dismiss = button(detail, "dismiss-ship-paint");
    expect(dismiss.textContent).toBe("Back");
    const footer = detail.querySelector(".ada-action-footer")!;
    expect(footer.dataset.footerAction).toBe("back");
    // Back alone, centred across the large Kit card's pinned footer: its face is the press area,
    // and X follows in focus.
    expect(footer.children.map((face) => face.className)).toEqual(["ada-footer-face ui-action"]);
    expect(footer.children[0]!.children[0]).toBe(dismiss);
    expect(footer.style.setProperty).toHaveBeenCalledWith("--ui-action-group-width", "656");
    expect(footer.children[0]!.style.setProperty).toHaveBeenCalledWith("--ui-action-x", "296");
    expect(footer.children[0]!.style.setProperty).toHaveBeenCalledWith(
      "--ui-action-outset-top",
      "0",
    );
    button(detail, action).click();
    expect(detail.hidden).toBe(true);
    expect(modal.hidden).toBe(false);
    expect(pause.shipOpen()).toBe(true);
    expect(focused()).toBe(origin);
    expect(options.onOpenChange.mock.calls).toEqual([[true]]);
    expect(select).not.toHaveBeenCalled();
    pause.dispose();
  },
);

it("does not route cargo to a quest absent from current membership and retains Ship focus", () => {
  const { body, modal, pause, root, ship } = cards();
  pause.setState(
    state({
      questEntries: [],
      ship: { ...SHIP, aboard: { kind: "carrying", name: "Supplies" }, aboardQuestId: "expired" },
    }),
  );
  pause.open();
  button(body.children[0]!, "pause-ship").click();
  const origin = ship.querySelectorAll().find((node) => node.dataset.item === "cargo:aboard")!;
  origin.click();
  expect(modal.hidden).toBe(true);
  expect(
    root.children.some((node) => node.className.includes("ada-quests-screen") && !node.hidden),
  ).toBe(false);
  expect(
    root.children.some(
      (node) =>
        node.className === "ada-modal" &&
        !node.hidden &&
        node.querySelectorAll().some((button) => button.dataset.action === "close-resource"),
    ),
  ).toBe(true);
  pause.closeShip();
  expect(modal.hidden).toBe(false);
  expect(pause.shipOpen()).toBe(true);
  expect(focused()).toBe(origin);
  pause.dispose();
});

it.each([
  ["cargo:carrying:story-item:1:map", "story:1:held"],
  ["cargo:carrying:job:1:delivery", "job:1:delivery"],
  ["cargo:towing:job:1:rescue", "job:1:rescue"],
])("routes %s to its own quest and returns to the same Ship row", (item, questId) => {
  const { body, modal, options, pause, root, ship } = cards();
  pause.setState(
    state({
      questEntries: ["story:1:held", "job:1:delivery", "job:1:rescue"].map((id) => ({
        galaxy: 1,
        id,
        line: { kind: "job" as const, reward: "17 Stardust", target: null, text: `Quest ${id}` },
        locations: [],
      })),
      ship: {
        ...SHIP,
        aboardQuestId: "wrong-legacy-id",
        carrying: [
          { id: "story-item:1:map", name: "Supplies", questId: "story:1:held" },
          { id: "job:1:delivery", name: "Supplies", questId: "job:1:delivery" },
        ],
        towing: { id: "job:1:rescue", name: "Sleepy Tug", questId: "job:1:rescue" },
      },
    }),
  );
  pause.open();
  button(body.children[0]!, "pause-ship").click();
  const origin = ship.querySelectorAll().find((node) => node.dataset.item === item)!;
  expect(origin).toBeDefined();
  origin.click();
  const detail = root.children.find((node) => node.className.includes("ada-quests-screen"))!;
  expect(modal.hidden).toBe(true);
  expect(detail.hidden).toBe(false);
  expect(detail.textContent).toContain(`Quest ${questId}`);
  expect(
    detail.querySelectorAll().find((node) => node.dataset.action === "quest-close")!.textContent,
  ).toBe("Back");
  pause.closeShip();
  expect(modal.hidden).toBe(false);
  expect(pause.shipOpen()).toBe(true);
  expect(focused()).toBe(origin);
  expect(options.onBackToTitle).not.toHaveBeenCalled();
  pause.dispose();
});

it.each(["settings", "cheats"] as const)(
  "retains the Pause ancestor through %s until Resume",
  (child) => {
    const { body, modal, options, pause } = cards();
    pause.setState(state());
    pause.open();
    button(body.children[0]!, `pause-${child}`).click();
    expect(child === "settings" ? options.onSettings : options.onCheats).toHaveBeenCalledOnce();
    expect(modal.hidden).toBe(true);
    expect(pause.isOpen()).toBe(true);
    expect(options.onOpenChange.mock.calls).toEqual([[true]]);
    pause.restorePaused(child);
    expect(focused()).toBe(button(body.children[0]!, `pause-${child}`));
    expect(modal.hidden).toBe(false);
    expect(pause.isOpen()).toBe(true);
    button(body.children[0]!, "pause-resume").click();
    expect(pause.isOpen()).toBe(false);
    expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
  },
);

it.each([1, 2])(
  "returns %i contextual quests to gameplay without a hidden Map ancestor",
  (count) => {
    const { options, pause, root } = cards();
    const entries = Array.from({ length: count }, (_, index) => ({
      galaxy: 1 as const,
      id: `story:1:${index}`,
      line: { kind: "story" as const, target: null, text: `Known objective ${index}` },
      locations: [],
    }));
    pause.setState(state({ galaxy: 1, questEntries: entries }));
    expect(pause.openContextQuests({ quests: entries, targetId: "known" })).toBe(true);
    const quests = root.children.find((node) => node.className.includes("ada-quests-screen"))!;
    const find = (action: string) =>
      quests.querySelectorAll().find((node) => node.dataset.action === action)!;
    expect(pause.mapOpen()).toBe(false);
    expect(find("quest-close").textContent).toBe("Close");
    if (count === 2) {
      quests
        .querySelectorAll()
        .find((node) => node.dataset.questId === entries[0]!.id)!
        .click();
      expect(find("quest-back").textContent).toBe("Back");
      find("quest-back").click();
      expect(find("quest-close").textContent).toBe("Close");
      expect(pause.isOpen()).toBe(true);
      expect(quests.querySelectorAll().filter((node) => node.dataset.questId)).toHaveLength(2);
    }
    find("quest-close").click();
    expect(pause.isOpen()).toBe(false);
    expect(pause.mapOpen()).toBe(false);
    expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
    pause.dispose();
  },
);

it("returns through a borrowed Locate Map to the contextual quest, then to unpaused flight", () => {
  const original = mapUI.createMapScreen;
  let mapOpen = false;
  const locate = vi.fn();
  vi.spyOn(mapUI, "createMapScreen").mockImplementation((...args) => ({
    ...original(...args),
    close: () => {
      mapOpen = false;
    },
    isOpen: () => mapOpen,
    locate,
    open: () => {
      mapOpen = true;
    },
  }));
  const { options, pause, root } = cards();
  const known: MapPlace = {
    id: "growers",
    identified: true,
    job: false,
    kind: "destination",
    label: "Growers",
    objective: true,
    symbol: "growers",
    travel: true,
    x: 0,
    y: 0,
  };
  const quest = {
    galaxy: 1 as const,
    id: "story:1:1",
    line: { kind: "story" as const, target: known.id, text: "Known objective" },
    locations: [{ id: known.id, label: known.label, symbol: known.symbol }],
  };
  pause.setState(state({ galaxy: 1, map: { ...MAP, places: [known] }, questEntries: [quest] }));
  expect(pause.openContextQuests({ quests: [quest], targetId: known.id })).toBe(true);
  const dialog = root.children.find((node) => node.className.includes("ada-quests-screen"))!;
  const endpoint = () =>
    dialog
      .querySelectorAll()
      .find((node) => node.className.split(" ").includes("ada-quest-endpoint"))!;
  endpoint().click();
  expect(locate).toHaveBeenCalledExactlyOnceWith(known.id);
  expect(dialog.hidden).toBe(true);
  expect(pause.mapOpen()).toBe(true);
  pause.closeMap();
  expect(pause.mapOpen()).toBe(false);
  expect(dialog.hidden).toBe(false);
  expect(focused()).toBe(endpoint());
  dialog
    .querySelectorAll()
    .find((node) => node.dataset.action === "quest-close")!
    .click();
  expect(pause.isOpen()).toBe(false);
  expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
  expect(options.onTravel).not.toHaveBeenCalled();
  pause.dispose();
});

it("opens the shared Achievements child and restores the invoking Pause action", () => {
  const { body, modal, options, pause } = cards();
  pause.setState(state());
  pause.open();
  const achievement = button(body.children[0]!, "pause-achievements");
  achievement.click();
  expect(options.onAchievements).toHaveBeenCalledOnce();
  expect(options.onBackToTitle).not.toHaveBeenCalled();
  expect(modal.hidden).toBe(true);
  expect(pause.isOpen()).toBe(true);
  pause.restorePaused("achievements");
  expect(modal.hidden).toBe(false);
  expect(focused()).toBe(achievement);
  expect(options.onOpenChange.mock.calls).toEqual([[true]]);
  pause.dispose();
});

it("audits completed Ship rows after parent attachment and only when sections change", () => {
  const { body, pause, root } = cards();
  const actions = adaActions(root as unknown as HTMLElement);
  const original = actions.assertBound;
  const audit = vi.fn();
  // renderShipSections audits its detached rows; Pause audits them again once attached.
  vi.spyOn(actions, "assertBound").mockImplementation((scope) => {
    const rows = scope as unknown as FakeElement;
    if (rows.matches(".ada-ship-sections") && rows.isConnected) {
      expect(root.contains(rows)).toBe(true);
      audit(scope);
    }
    original(scope);
  });
  pause.setState(state());
  pause.open();
  button(body.children[0]!, "pause-ship").click();
  expect(audit).toHaveBeenCalledTimes(1);
  pause.setState(state());
  expect(audit).toHaveBeenCalledTimes(1);
  pause.setState(state({ ship: { ...SHIP, stardust: 7 } }));
  expect(audit).toHaveBeenCalledTimes(2);
  expect(focused()?.dataset.action).toBe("back-ship");
  pause.dispose();
});

it("publishes the hidden Pause and Ship controls already bound before Map and Quests", () => {
  const publication: { actions: string[]; hidden: boolean }[] = [];
  const { pause, root } = cards(false, (root) => {
    const assertBound = adaActions(root as unknown as HTMLElement).assertBound;
    const append = root.append.bind(root);
    vi.spyOn(root, "append").mockImplementation((...nodes) => {
      append(...nodes);
      const modal = nodes[0]!;
      if (modal !== root.children[0]) {
        return;
      }
      expect(modal.isConnected).toBe(true);
      const actions = modal
        .querySelectorAll("button")
        .map((node) => {
          try {
            assertBound(node as unknown as HTMLElement);
            return node.dataset.action!;
          } catch {
            return `${node.dataset.action} (unbound)`;
          }
        })
        .sort();
      publication.push({ actions, hidden: modal.hidden });
    });
  });
  expect(publication).toEqual([
    {
      actions: [
        "back-ship",
        "close-pause",
        "close-ship",
        "pause-achievements",
        "pause-backToTitle",
        "pause-cheats",
        "pause-close",
        "pause-map",
        "pause-quests",
        "pause-resume",
        "pause-settings",
        "pause-ship",
      ],
      hidden: true,
    },
  ]);
  expect(root.children[1]!.querySelector('[data-dialog="map"]')).not.toBeNull();
  expect(root.children[2]!.querySelector('[data-dialog="quests"]')).not.toBeNull();
  pause.dispose();
});

it.each(["paused", "ship"])(
  "rolls back the static Pause cards when the %s card's audit fails and releases owned resources",
  (failing) => {
    const published = vi.fn();
    let made: ReturnType<typeof watchButtons> = [];
    // The Paused and Ship Kit cards each refit on the document view's resizes and scale changes,
    // through the Kit card's listener and Ada's title settle after it.
    const view = PAGE.defaultView;
    const added = vi.spyOn(view, "addEventListener");
    const removed = vi.spyOn(view, "removeEventListener");
    const refits = (calls: readonly unknown[][]) =>
      calls.filter(([type]) => type === "resize" || type === "ada-view-scale");
    expect(() =>
      cards(false, (root) => {
        made = watchButtons(root);
        failAudit(root, (subtree) =>
          subtree.children.some(
            (card) =>
              card.getAttribute("role") === "dialog" &&
              card
                .querySelectorAll("button")
                .some((node) =>
                  failing === "ship"
                    ? node.dataset.action === "close-ship"
                    : node.dataset.action === "close-pause",
                ),
          ),
        );
        const append = root.append.bind(root);
        vi.spyOn(root, "append").mockImplementation((...nodes) => {
          published();
          append(...nodes);
        });
      }),
    ).toThrow("no action binding");
    expect(published).not.toHaveBeenCalled();
    expect(made.length).toBeGreaterThan(0);
    for (const { dispose } of made) {
      expect(dispose).toHaveBeenCalledOnce();
    }
    expect(refits(added.mock.calls)).toHaveLength(8);
    expect(refits(removed.mock.calls)).toHaveLength(8);
    expect(refits(removed.mock.calls)).toEqual(expect.arrayContaining(refits(added.mock.calls)));
    expect(window.addEventListener).not.toHaveBeenCalled();
  },
);

it("offers marker use only on a contextual detail and restores flight before dispatch", () => {
  const { options, pause, root } = cards();
  const entries = Array.from({ length: 2 }, (_, index) => ({
    galaxy: 1 as const,
    id: `story:1:${index}`,
    line: { kind: "story" as const, target: null, text: `Known objective ${index}` },
    locations: [],
  }));
  pause.setState(state({ galaxy: 1, questEntries: entries }));
  const run = vi.fn(() => {
    expect(pause.isOpen()).toBe(false);
    expect(pause.mapOpen()).toBe(false);
    expect(options.onOpenChange.mock.calls).toEqual([[true], [false]]);
  });
  expect(
    pause.openContextQuests(
      { quests: entries, targetId: "known" },
      {
        label: () => "Dock",
        run,
      },
    ),
  ).toBe(true);
  const modal = root.children.find((node) => node.className.includes("ada-quests-screen"))!;
  const use = () => modal.querySelectorAll().find((node) => node.dataset.action === "quest-use");
  expect(use()).toBeUndefined();
  modal
    .querySelectorAll()
    .find((node) => node.dataset.questId === entries[0]!.id)!
    .click();
  expect(use()?.textContent).toBe("Dock");
  expect(run).not.toHaveBeenCalled();
  use()!.click();
  expect(run).toHaveBeenCalledOnce();
  pause.dispose();
});
