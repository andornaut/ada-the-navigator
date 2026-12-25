import type {
  ActionView,
  RootViewOptions,
} from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import data from "../../public/art/quantum-jump.json";
import mainData from "../../public/art/ship-jets.json";
import {
  type JetGeometry,
  type QuantumJump,
  readEngineJets,
  readQuantumJump,
  staticShipJets,
} from "../art/index.ts";
import { CONTENT } from "../data/content.ts";
import type { RoutePosition } from "../data/galaxies.ts";
import { noFrameInset } from "../testing/frameInsets.ts";
import { fixtureActionRoot } from "./actions/actionRoot.fixture.ts";
import { adaActions } from "./actions/index.ts";
import { createGalaxyMap, type GalaxyMapView } from "./galaxy/index.ts";
import { createJumpOverlay, type SheetArt } from "./jumpOverlay.ts";
import { drawShipJets, drawShipTail } from "./shipJetCanvas.ts";

const events = vi.hoisted(() => [] as string[]);
vi.mock("./shipJetCanvas.ts", () => ({
  drawShipJets: vi.fn(() => events.push("jets")),
  drawShipTail: vi.fn(() => events.push("tail")),
}));
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/focusModality", async (original) => {
  const focusTarget = vi.fn();
  return {
    ...(await original<typeof import("@andornaut/game-kit/runtime/web/ui/dom/focusModality")>()),
    // A screen's default focus on open, as on a fine pointer: the focus target.
    focusDefault: (element: HTMLElement) => {
      focusTarget(element);
      return true;
    },
    focusTarget,
  };
});

const main = readEngineJets(mainData)!;
// The galaxy map's Earth and destination strings as the scene reads them from content.
const destinationLabels = {
  earthDescription: CONTENT.labels.galaxyEarthDescription,
  earthKicker: CONTENT.labels.galaxyEarthKicker,
  earthTitle: CONTENT.labels.galaxyEarthTitle,
  galaxies: CONTENT.labels.galaxies,
  jumpEarth: CONTENT.labels.galaxyJumpEarth,
  jumpTo: CONTENT.labels.galaxyJumpTo,
  stayEarth: CONTENT.labels.galaxyStayEarth,
  stayIn: CONTENT.labels.galaxyStayIn,
};
const display = { height: 64, width: 64 };
const sheet: SheetArt = {
  ...display,
  frameHeight: 64,
  frameWidth: 64,
  frames: {},
  url: "sheet.svg",
};

function dom(orphan = false) {
  let request = 0;
  const callbacks = new Map<number, FrameRequestCallback>();
  const nodes: ElementFake[] = [];
  const context = {
    arc() {},
    beginPath() {},
    clearRect() {},
    clip() {},
    closePath() {},
    drawImage() {
      events.push("image");
    },
    fillRect() {},
    globalAlpha: 1,
    lineTo() {},
    moveTo() {},
    rect() {},
    restore() {},
    save() {},
    setTransform() {},
    stroke() {},
  };
  class ElementFake {
    get isConnected(): boolean {
      return this.tag === "host" || (this.parentNode?.isConnected ?? false);
    }
    get parentElement() {
      return this.parentNode;
    }
    closest(): ElementFake | null {
      return this.hidden || this.attributes.has("inert")
        ? this
        : (this.parentNode?.closest() ?? null);
    }
    children: ElementFake[] = [];
    readonly nodeType = 1;
    parentNode: ElementFake | null = null;
    get ownerDocument() {
      return document;
    }
    get outerHTML(): string {
      return `<${this.tag}>`;
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    get nextSibling() {
      return this.parentNode?.children[this.parentNode.children.indexOf(this) + 1] ?? null;
    }
    contains(node: unknown): boolean {
      return node === this || this.children.some((child) => child.contains(node));
    }
    insertBefore(node: ElementFake, before: ElementFake | null): void {
      if (node === before) {
        return;
      }
      node.remove();
      node.parentNode = this;
      this.children.splice(
        before === null ? this.children.length : this.children.indexOf(before),
        0,
        node,
      );
    }
    className = "";
    classList = {
      add: (...names: string[]) => {
        this.className = [
          ...new Set([...this.className.split(" ").filter(Boolean), ...names]),
        ].join(" ");
      },
      remove: (...names: string[]) => {
        this.className = this.className
          .split(" ")
          .filter((name) => !names.includes(name))
          .join(" ");
      },
      toggle: (name: string, force: boolean) => {
        if (force) {
          this.classList.add(name);
        } else {
          this.classList.remove(name);
        }
        return force;
      },
    };
    clientHeight = 540;
    clientWidth = 960;
    dataset: Record<string, string> = {};
    height = 0;
    disabled = false;
    hidden = false;
    style = {
      backgroundImage: "",
      getPropertyValue: () => "",
      removeProperty() {},
      setProperty() {},
      zIndex: "",
    };
    width = 0;
    private text = "";
    get textContent(): string {
      return this.text + this.children.map((child) => child.textContent).join("");
    }
    set textContent(value: string) {
      this.replaceChildren();
      this.text = value;
    }
    readonly attributes = new Map<string, string>();
    readonly tag: string;
    get tabIndex() {
      return this.tag === "button" ? 0 : -1;
    }
    constructor(tag: string) {
      this.tag = tag;
      nodes.push(this);
    }
    readonly listeners = new Map<string, ((event?: Event) => void)[]>();
    addEventListener(type: string, callback: (event?: Event) => void) {
      this.listeners.set(type, [...(this.listeners.get(type) ?? []), callback]);
    }
    removeEventListener(type: string, callback: (event?: Event) => void) {
      this.listeners.set(
        type,
        (this.listeners.get(type) ?? []).filter((value) => value !== callback),
      );
    }
    focus() {
      if (document.activeElement !== this) {
        document.activeElement = this;
        for (const callback of this.listeners.get("focus") ?? []) {
          callback();
        }
      }
    }
    click() {
      const event = Object.assign(new Event("click", { cancelable: true }), { detail: 0 });
      for (const callback of this.listeners.get("click") ?? []) {
        callback(event);
      }
    }
    append(...elements: ElementFake[]) {
      for (const element of elements) {
        this.insertBefore(element, null);
      }
    }
    cloneNode(deep = false): ElementFake {
      const clone = new ElementFake(this.tag);
      clone.className = this.className;
      clone.dataset = { ...this.dataset };
      clone.height = this.height;
      clone.hidden = this.hidden;
      clone.text = this.text;
      clone.width = this.width;
      Object.assign(clone.style, this.style);
      for (const [name, value] of this.attributes) {
        clone.attributes.set(name, value);
      }
      if (deep) {
        clone.append(...this.children.map((child) => child.cloneNode(true)));
      }
      return clone;
    }
    querySelector(selector: string): ElementFake | null {
      for (const child of this.children) {
        if (selector.startsWith(".") && child.className.split(/\s+/u).includes(selector.slice(1))) {
          return child;
        }
        const match = child.querySelector(selector);
        if (match) {
          return match;
        }
      }
      return null;
    }
    matches(selector: string): boolean {
      return selector.split(",").some((part) => {
        const rule = part.trim();
        return rule === this.tag || (rule === "[data-action]" && "action" in this.dataset);
      });
    }
    querySelectorAll(selector: string): ElementFake[] {
      return this.children.flatMap((child) => [
        ...(child.matches(selector) ? [child] : []),
        ...child.querySelectorAll(selector),
      ]);
    }
    // Nothing here is laid out, so a layout measure finds no boxes.
    getClientRects() {
      return [];
    }
    getContext() {
      return context;
    }
    remove() {
      if (this.parentNode) {
        this.parentNode.children.splice(this.parentNode.children.indexOf(this), 1);
        this.parentNode = null;
      }
    }
    getAttribute(name: string) {
      return this.attributes.get(name) ?? null;
    }
    removeAttribute(name: string) {
      this.attributes.delete(name);
    }
    replaceChildren(...elements: ElementFake[]) {
      for (const child of [...this.children]) {
        child.remove();
      }
      this.append(...elements);
    }
    setAttribute(name: string, value: string) {
      this.attributes.set(name, value);
    }
    toggleAttribute(name: string, shown: boolean) {
      if (shown) {
        this.setAttribute(name, "");
      } else {
        this.removeAttribute(name);
      }
    }
  }
  const view = Object.assign(new EventTarget(), {
    Element: ElementFake,
    HTMLElement: ElementFake,
    Node: ElementFake,
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    devicePixelRatio: 2,
    getComputedStyle: () => ({
      display: "block",
      getPropertyValue: noFrameInset,
      visibility: "visible",
    }),
    performance: { now: () => performance.now() },
    setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
  });
  // The jump overlay's sheets, drawn as soon as they are asked for.
  class FakeImage extends ElementFake {
    complete = true;
    naturalWidth = 256;
    src = "";
    decode() {
      return Promise.resolve();
    }
  }
  const document = Object.assign(new EventTarget(), {
    activeElement: null as ElementFake | null,
    createElement: (tag: string) => (tag === "img" ? new FakeImage(tag) : new ElementFake(tag)),
    createElementNS: (_namespace: string, tag: string) => new ElementFake(tag),
    defaultView: view,
    hidden: false,
  });
  vi.stubGlobal("Node", ElementFake);
  vi.stubGlobal("document", document);
  vi.stubGlobal("window", view);
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callbacks.set(++request, callback);
    return request;
  });
  vi.stubGlobal("cancelAnimationFrame", (id: number) => callbacks.delete(id));
  vi.spyOn(performance, "now").mockReturnValue(0);
  const host = new ElementFake("host");
  if (!orphan) {
    fixtureActionRoot(host);
  }
  return {
    callbacks,
    host: host as unknown as HTMLElement,
    nodes,
    tick(now: number) {
      const current = [...callbacks.values()];
      callbacks.clear();
      for (const callback of current) {
        callback(now);
      }
    },
  };
}

beforeEach(() => {
  events.length = 0;
  vi.clearAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function effect(pose = "bank-16"): QuantumJump {
  const jump = readQuantumJump(data)!;
  return {
    ...jump,
    frames: [
      { ms: 1000, name: "charge", startMs: 0, steps: [{ ms: 1000, ship: { pose, scale: 1 } }] },
    ],
  };
}

// The geometry with its occluders removed, so its plumes draw behind the hull.
function behindGeometry(geometry: JetGeometry): JetGeometry {
  return {
    ...geometry,
    headings: geometry.headings.map((mouths) =>
      mouths.map(({ anchor, axis, half }) => ({ anchor, axis, half })),
    ),
  };
}

/** The layers of the last plume pass drawn. */
function lastLayers() {
  return vi.mocked(drawShipJets).mock.calls.at(-1)![1].layers;
}

function play(reducedMotion = false) {
  const scene = { center: { x: 480, y: 270 }, heading: 0, specks: [] };
  return {
    destination: () => scene,
    emergency: false,
    onCover: vi.fn(),
    onDone: vi.fn(),
    onSwitch: vi.fn(),
    reducedMotion,
    source: scene,
  };
}

describe("warp material wiring", () => {
  it("draws full-pose jets before the hull and reads engine changes without paint reload", () => {
    const fixture = dom();
    const jump = effect();
    const behind = {
      ...jump,
      warp: {
        ...jump.warp,
        poses: jump.warp.poses.map((pose) => ({
          ...pose,
          ...(pose.jets ? { jets: behindGeometry(pose.jets) } : {}),
        })),
      },
    };
    const overlay = createJumpOverlay(() => performance.now(), fixture.host, {
      field: sheet,
      glow: sheet,
      jump: behind,
      star: sheet,
      tunnel: sheet,
    });
    let level = 1;
    const sprites = Array.from({ length: 64 }, () => "idle.svg");
    overlay.setPaint({
      jets: () => staticShipJets(main, level),
      scheme: "classic",
      sprites,
    });
    const running = play();
    overlay.play(running);
    fixture.tick(10);
    const [plume] = vi.mocked(drawShipJets).mock.calls;
    expect(plume![1].layers).toEqual(main.engineLevels[0]);
    expect(plume![1].frame).toBe(256);
    expect(plume![1].profile).toBe(main.profile);
    expect(events.indexOf("jets")).toBeLessThan(events.indexOf("image"));
    level = 3;
    fixture.tick(20);
    expect(lastLayers()).toEqual(main.engineLevels[2]);
    overlay.setPaint({
      jets: () => staticShipJets(main, 2),
      scheme: "classic",
      sprites,
    });
    fixture.tick(50);
    expect(lastLayers()).toEqual(main.engineLevels[1]);
    expect(running.onCover).toHaveBeenCalledTimes(1);
    overlay.dispose();
    expect(fixture.callbacks.size).toBe(0);
  });

  it("draws the hull, Art's occluded warp plumes, then the hull in the occluders", () => {
    const fixture = dom();
    const jump = effect();
    const overlay = createJumpOverlay(() => performance.now(), fixture.host, {
      field: sheet,
      glow: sheet,
      jump,
      star: sheet,
      tunnel: sheet,
    });
    overlay.setPaint({
      jets: () => staticShipJets(main, 1),
      scheme: "classic",
      sprites: Array.from({ length: 64 }, () => "idle.svg"),
    });
    overlay.play(play());
    fixture.tick(10);
    expect(drawShipJets).toHaveBeenCalled();
    expect(events.lastIndexOf("jets")).toBeGreaterThan(events.lastIndexOf("image"));
    expect(drawShipTail).toHaveBeenCalled();
    expect(events.lastIndexOf("tail")).toBeGreaterThan(events.lastIndexOf("jets"));
    overlay.dispose();
  });

  it.each([false, true])(
    "keeps coast and reduced-motion draws jet-free (reduced %s)",
    (reduced) => {
      const fixture = dom();
      const overlay = createJumpOverlay(() => performance.now(), fixture.host, {
        field: sheet,
        glow: sheet,
        jump: effect("bank-8"),
        star: sheet,
        tunnel: sheet,
      });
      overlay.setPaint({
        jets: () => staticShipJets(main, 3),
        scheme: "classic",
        sprites: Array.from({ length: 64 }, () => "idle.svg"),
      });
      overlay.play(play(reduced));
      fixture.tick(10);
      expect(drawShipJets).not.toHaveBeenCalled();
      overlay.dispose();
    },
  );
});

function mapView(flight: GalaxyMapView["flight"]): GalaxyMapView {
  return {
    earthFirst: false,
    flight,
    galaxies: Array.from({ length: 6 }, () => ({
      flavor: "",
      hue: "#ffffff",
      name: "",
      opensAfterHome: false,
      preview: { locked: "", open: "" },
      unlocked: true,
    })),
    panel: 2,
    ship: 2,
    stay: false,
  };
}

function galaxyConstructionOptions(): Parameters<typeof createGalaxyMap>[1] {
  return {
    labels: {
      ...destinationLabels,
      close: "Close",
      home: "Home",
      job: "Job",
      jump: "Jump",
      locked: "Locked",
      lockedAction: "Progress the story to unlock",
      lockedHomeAction: "Go home to Earth to unlock",
      number: "{number}",
      quest: "Quest",
      stay: "Stay",
    },
    now: () => performance.now(),
    onClose: vi.fn(),
    onEarth: vi.fn(),
    onFlightEnd: vi.fn(),
    onJump: vi.fn(),
    onStep: vi.fn(),
    onView: vi.fn(),
    reducedMotion: () => true,
  };
}

it.each(["1", "galaxy-jump", "galaxy-quest", "galaxy-close-x"])(
  "rejects unbound Galaxy Map control %s before the hidden screen is mounted",
  (id) => {
    const fixture = dom();
    const options = galaxyConstructionOptions();
    const mount = vi.spyOn(fixture.host, "insertBefore");
    const root = adaActions(fixture.host);
    const button = root.button.bind(root);
    const bindView = root.bindView.bind(root);
    const views: { readonly element: HTMLElement; dispose(): void }[] = [];
    vi.spyOn(root, "button").mockImplementation((buttonOptions) => {
      const view = button(buttonOptions);
      views.push(view);
      return view;
    });
    vi.spyOn(root, "bindView").mockImplementation(
      (first: ActionView | RootViewOptions, second?: ActionView) => {
        const view = second ?? (first as ActionView);
        const unbind =
          second === undefined ? bindView(view) : bindView(first as RootViewOptions, second);
        views.push({ dispose: unbind, element: view.element });
        return unbind;
      },
    );
    const assertBound = root.assertBound.bind(root);
    // A marker receives its position after binding, so the control is found at the first audit.
    vi.spyOn(root, "assertBound").mockImplementation((subtree) => {
      views
        .find(({ element }) => (element.dataset.action ?? element.dataset.position) === id)
        ?.dispose();
      assertBound(subtree);
    });

    expect(() => createGalaxyMap(fixture.host, options)).toThrow("has no action binding");
    expect(mount).not.toHaveBeenCalled();
    expect(fixture.host.children.length).toBe(0);
    const actions = fixture.nodes.filter((node) => node.tag === "button");
    expect(actions).toHaveLength(10);
    for (const element of actions) {
      expect(element.isConnected).toBe(false);
      expect(element.listeners.get("click") ?? []).toEqual([]);
      expect(element.listeners.get("focus") ?? []).toEqual([]);
    }
    expect(options.onView).not.toHaveBeenCalled();
    expect(options.onJump).not.toHaveBeenCalled();
    expect(options.onEarth).not.toHaveBeenCalled();
  },
);

it("builds no Galaxy Map without a live action root", () => {
  const fixture = dom(true);
  const mount = vi.spyOn(fixture.host, "insertBefore");
  expect(() => createGalaxyMap(fixture.host, galaxyConstructionOptions())).toThrow(
    "No live action root",
  );
  expect(mount).not.toHaveBeenCalled();
  expect(fixture.host.children.length).toBe(0);
  expect(fixture.nodes.find((node) => node.dataset.dialog === "galaxies")).toBeUndefined();
});

it("checks all Galaxy Map controls in the attached hidden screen without reading runtime policy", () => {
  const fixture = dom();
  const actions = adaActions(fixture.host);
  const audit = vi.spyOn(actions, "assertBound");
  const button = actions.button.bind(actions);
  const policy = vi.fn(() => {
    throw new Error("construction read runtime action policy");
  });
  vi.spyOn(actions, "button").mockImplementation((buttonOptions) =>
    button({ ...buttonOptions, getAction: policy }),
  );
  const map = createGalaxyMap(fixture.host, galaxyConstructionOptions());
  try {
    // The dialog card, inside the Kit frame that hides it.
    const screen = fixture.nodes.find((node) => node.dataset.dialog === "galaxies")!;
    expect(screen.parentElement!.hidden).toBe(true);
    const primary = screen
      .querySelectorAll("button")
      .find((node) => node.dataset.action === "galaxy-jump")!;
    const quest = screen
      .querySelectorAll("button")
      .find((node) => node.dataset.action === "galaxy-quest")!;
    // The chart and each footer leaf are audited before auditing the mounted screen.
    expect(audit.mock.calls).toEqual([[screen], [primary], [quest], [screen]]);
    expect(screen.querySelectorAll("button")).toHaveLength(10);
    const view = mapView(null);
    map.show({
      ...view,
      galaxies: view.galaxies.map((galaxy) => ({ ...galaxy, unlocked: false })),
    });
    expect(primary.attributes.get("aria-disabled")).toBe("true");
    map.jump();
    map.show(null);
    expect(primary.isConnected).toBe(true);
    expect(audit).toHaveBeenCalledTimes(4);
    expect(policy).not.toHaveBeenCalled();
  } finally {
    map.dispose();
  }
});

it("binds Galaxy X once and withholds it during the unlock and quantum jump", () => {
  const fixture = dom();
  const options = galaxyConstructionOptions();
  const map = createGalaxyMap(fixture.host, options);
  const close = fixture.nodes.find((node) => node.dataset.action === "galaxy-close-x")!;
  const available = () =>
    adaActions(fixture.host)
      .resolveHold(close as unknown as HTMLElement)
      ?.available() ?? false;
  expect(close.className.split(" ")).toEqual(
    expect.arrayContaining(["ada-close", "ui-standard-button"]),
  );
  expect(close.attributes.get("aria-label")).toBe("Close");
  close.click();
  expect(options.onClose).not.toHaveBeenCalled();
  map.show({ ...mapView({ from: 1, opened: [2], to: 2 }), panel: 1, ship: 1 });
  expect(close.hidden).toBe(true);
  expect(available()).toBe(false);
  close.click();
  expect(options.onFlightEnd).not.toHaveBeenCalled();
  expect(options.onClose).not.toHaveBeenCalled();
  map.show(null);
  map.show(mapView(null));
  expect(close.hidden).toBe(false);
  expect(available()).toBe(true);
  close.click();
  expect(options.onClose).toHaveBeenCalledOnce();
  map.jump();
  expect(close.hidden).toBe(true);
  expect(available()).toBe(false);
  close.click();
  map.dispose();
  close.click();
  expect(options.onClose).toHaveBeenCalledOnce();
  expect(options.onJump).not.toHaveBeenCalled();
});

it.each(["Space", "pointer"])(
  "finishes the unlock once and admits a fresh native Enter after the %s skip",
  (kind) => {
    const fixture = dom();
    const options = galaxyConstructionOptions();
    const map = createGalaxyMap(fixture.host, options);
    // The chart inside the dialog card holds the unlock's capture listeners.
    const screen = fixture.nodes.find((node) => node.className === "ada-route")!;
    const jump = fixture.nodes.find((node) => node.dataset.action === "galaxy-jump")!;
    const capture = (type: string, properties = {}) => {
      const event = Object.assign(new Event(type, { cancelable: true }), properties);
      const handler = screen.listeners.get(type)![0] as (event: Event) => void;
      handler(event);
      return event;
    };
    const flight = { from: 1, opened: [2], to: 2 } as const;
    try {
      map.show({ ...mapView(flight), panel: 1, ship: 1 });
      if (kind === "Space") {
        expect(capture("keydown", { key: " ", repeat: false }).defaultPrevented).toBe(true);
        expect(capture("keydown", { key: " ", repeat: true }).defaultPrevented).toBe(true);
        expect(capture("keyup", { key: " " }).defaultPrevented).toBe(true);
      } else {
        expect(capture("pointerdown", { pointerId: 7 }).defaultPrevented).toBe(true);
        // The ancestor action root can stop the release click before this screen sees it.
      }
      expect(options.onFlightEnd).toHaveBeenCalledOnce();
      expect(options.onView).not.toHaveBeenCalled();
      expect(options.onStep).not.toHaveBeenCalled();
      expect(options.onJump).not.toHaveBeenCalled();
      expect(focusTarget).toHaveBeenLastCalledWith(jump);
      expect(capture("keydown", { key: "Enter", repeat: false }).defaultPrevented).toBe(false);
      const click = capture("click", { detail: 0 });
      if (!click.defaultPrevented) {
        jump.click();
      }
      expect(options.onJump).toHaveBeenCalledOnce();
      if (kind === "pointer") {
        expect(capture("click", { detail: 1, pointerId: 8 }).defaultPrevented).toBe(false);
        expect(capture("click", { detail: 1, pointerId: 7 }).defaultPrevented).toBe(true);
      }
      expect(options.onFlightEnd).toHaveBeenCalledOnce();
    } finally {
      map.dispose();
    }
  },
);

it("draws route thrust below the painted hull and hides it under reduced motion", () => {
  const fixture = dom();
  let reduced = false;
  const options = {
    labels: {
      ...destinationLabels,
      close: "Close",
      home: "",
      job: "Job",
      jump: "Jump",
      locked: "",
      lockedAction: "Progress the story to unlock",
      lockedHomeAction: "Go home to Earth to unlock",
      number: "{number}",
      quest: "Quest",
      stay: "",
    },
    now: () => performance.now(),
    onClose() {},
    onEarth() {},
    onFlightEnd() {},
    onJump() {},
    onStep() {},
    onView() {},
    reducedMotion: () => reduced,
  };
  const map = createGalaxyMap(fixture.host, options);
  const firstMarker = fixture.nodes.find((node) => node.dataset.position === "1")!;
  const earthMarker = fixture.nodes.find((node) => node.dataset.position === "earth")!;
  expect(earthMarker.className).toBe(firstMarker.className);
  expect(earthMarker.dataset).not.toBe(firstMarker.dataset);
  expect(earthMarker.querySelector(".ada-route-disc")).not.toBe(
    firstMarker.querySelector(".ada-route-disc"),
  );
  expect(earthMarker.querySelector(".ada-route-disc")!.textContent).toBe("");
  expect(firstMarker.querySelector(".ada-route-disc")!.textContent).toBe("1");
  expect(earthMarker.attributes.get("aria-label")).toBe("Earth");
  let front = false;
  const behindMain = { ...main, ...behindGeometry(main) };
  const provider = vi.fn(() => staticShipJets(front ? main : behindMain, 3));
  map.setArt({
    figures: [],
    ground: "",
    jets: provider,
    locked: "#888888",
    ship: () => Array.from({ length: 64 }, (_, heading) => `cobalt-${heading}.svg`),
    sky: "",
  });
  map.show(mapView({ from: 1, opened: [2], to: 2 }));
  fixture.tick(500);
  expect(drawShipJets).toHaveBeenCalled();
  expect(lastLayers()).toEqual(main.engineLevels[2]);
  // The plume canvas, then the hull.
  const ship = fixture.nodes.find(({ className }) => className === "ada-route-ship")!;
  const [plume, hull] = ship.children;
  expect(plume!.tag).toBe("canvas");
  expect(hull!.style.backgroundImage).toContain("cobalt-");
  expect(plume!.style.zIndex).toBe("");
  front = true;
  fixture.tick(550);
  expect(plume!.style.zIndex).toBe("1");
  front = false;
  fixture.tick(575);
  expect(plume!.style.zIndex).toBe("");
  const calls = vi.mocked(drawShipJets).mock.calls.length;
  reduced = true;
  fixture.tick(600);
  expect(vi.mocked(drawShipJets).mock.calls).toHaveLength(calls);
  expect(plume!.hidden).toBe(true);
  map.dispose();
  expect(fixture.callbacks.size).toBe(0);
});

it.each([false, true])(
  "routes the Earth primary action through onEarth when atEarth is %s",
  (atEarth) => {
    const fixture = dom();
    const onClose = vi.fn();
    const onEarth = vi.fn();
    const map = createGalaxyMap(fixture.host, {
      labels: {
        ...destinationLabels,
        close: "Close",
        home: "Home",
        job: "Job",
        jump: "Jump",
        locked: "Locked",
        lockedAction: "Progress the story to unlock",
        lockedHomeAction: "Go home to Earth to unlock",
        number: "{number}",
        quest: "Quest",
        stay: "Stay",
      },
      now: () => performance.now(),
      onClose,
      onEarth,
      onFlightEnd() {},
      onJump() {},
      onStep() {},
      onView() {},
      reducedMotion: () => true,
    });
    map.show({ ...mapView(null), atEarth, stay: true });
    const primary = fixture.nodes.find((node) => node.dataset.action === "galaxy-jump")!;
    primary.click();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onEarth).not.toHaveBeenCalled();
    fixture.nodes.find((node) => node.dataset.position === "earth")!.click();
    expect(primary.textContent).toBe(atEarth ? "Stay on Earth" : "Jump to Earth");
    primary.click();
    expect(onEarth).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    map.dispose();
  },
);

it("opens with Earth as the destination when Go home opens it, then follows the galaxies", () => {
  const fixture = dom();
  const options = galaxyConstructionOptions();
  const map = createGalaxyMap(fixture.host, options);
  const view = { ...mapView(null), earthFirst: true, stay: true };
  map.show(view);
  const primary = fixture.nodes.find((node) => node.dataset.action === "galaxy-jump")!;
  expect(primary.textContent).toBe("Jump to Earth");
  primary.click();
  expect(options.onEarth).toHaveBeenCalledOnce();
  map.show(null);
  map.show({ ...view, earthFirst: false });
  expect(primary.textContent).not.toBe("Jump to Earth");
  map.dispose();
});

it("describes only the available departure and keeps single-press activation", () => {
  const fixture = dom();
  const options = galaxyConstructionOptions();
  const warningText = CONTENT.labels.galaxyDepartureWarning;
  let eligible = true;
  const map = createGalaxyMap(fixture.host, {
    ...options,
    departureWarning: () => (eligible ? warningText : ""),
  });
  const view = mapView(null);
  const stay = { ...view, panel: view.ship, stay: true };
  map.show(stay);
  const warning = fixture.nodes.find((node) => node.className === "ada-route-departure-warning")!;
  const jump = fixture.nodes.find((node) => node.dataset.action === "galaxy-jump")!;
  const earth = fixture.nodes.find((node) => node.dataset.position === "earth")!;
  expect(warning.hidden).toBe(true);
  jump.click();
  expect(options.onClose).toHaveBeenCalledOnce();

  earth.click();
  expect(warning.hidden).toBe(false);
  expect(warning.textContent).toBe(warningText);
  expect(jump.attributes.get("aria-describedby")).toBe(warning.attributes.get("id"));
  jump.click();
  expect(options.onEarth).toHaveBeenCalledOnce();
  map.show({ ...stay, atEarth: true });
  expect(warning.hidden).toBe(true);
  expect(jump.attributes.has("aria-describedby")).toBe(false);

  map.show(null);
  map.show({ ...view, panel: 3 });
  expect(warning.hidden).toBe(false);
  jump.click();
  expect(options.onJump).toHaveBeenCalledOnce();
  eligible = false;
  map.show({ ...view, panel: 3 });
  expect(warning.hidden).toBe(true);
  eligible = true;
  map.show({
    ...view,
    galaxies: view.galaxies.map((galaxy, index) =>
      index === 2 ? { ...galaxy, unlocked: false } : galaxy,
    ),
    panel: 3,
  });
  expect(warning.hidden).toBe(true);
  jump.click();
  expect(options.onJump).toHaveBeenCalledOnce();
  map.dispose();
});

it.each(["mouse", "hold"])(
  "dispatches Galaxy Map selection once for %s and preserves navigation",
  (gesture) => {
    const fixture = dom();
    const initial = mapView(null);
    let view = {
      ...initial,
      galaxies: initial.galaxies.map((galaxy, index) => ({
        ...galaxy,
        unlocked: index !== 2,
      })),
    };
    const onView = vi.fn((position: RoutePosition) => {
      // The real scene applies the selection and refreshes show() synchronously.
      view = {
        ...view,
        panel: position,
        ship: view.galaxies[position - 1]!.unlocked ? position : view.ship,
      };
      map.show(view);
    });
    const onStep = vi.fn();
    const map = createGalaxyMap(fixture.host, { ...galaxyConstructionOptions(), onStep, onView });
    const marker = (position: number | "earth") =>
      fixture.nodes.find((node) => node.dataset.position === String(position))!;
    const focus = (node: ReturnType<typeof marker>) => {
      for (const callback of node.listeners.get("focus") ?? []) {
        callback();
      }
    };
    // The panel's title; the Kit frame's own title stays hidden behind the dialog's label.
    const currentTitle = () =>
      fixture.nodes.find((node) => node.tag === "h2" && !node.hidden)!.textContent;
    try {
      map.show(view);
      const selected = () =>
        fixture.nodes
          .filter((node) => node.tag === "button" && node.attributes.has("data-selected"))
          .map((node) => node.dataset.position);
      expect(selected()).toEqual([String(initial.panel)]);
      for (const position of [1, 2, 3, 4, 5, 6, "earth"] as const) {
        expect(
          fixture.nodes.filter((node) => node.dataset.routeLabel === String(position)),
        ).toHaveLength(1);
        expect(marker(position).children.map(({ className }) => className)).toEqual([
          "ada-route-backing",
          "ada-route-disc",
        ]);
      }
      if (gesture === "mouse") {
        focus(marker(3));
        marker(3).click();
      } else {
        const hold = adaActions(fixture.host).resolveHold(marker(3) as unknown as HTMLElement)!;
        expect(hold.available()).toBe(true);
        hold.activate();
        expect(onView.mock.calls).toEqual([[3]]);
        focus(marker(3));
      }
      expect(onView.mock.calls).toEqual([[3]]);
      expect(currentTitle()).toBe("3");
      const jump = fixture.nodes.find((node) => node.dataset.action === "galaxy-jump")!;
      expect(jump.attributes.get("aria-disabled")).toBe("true");
      expect(selected()).toEqual(["3"]);

      marker("earth").click();
      expect(selected()).toEqual(["earth"]);
      expect(currentTitle()).toBe(destinationLabels.earthKicker);
      focus(marker(3));
      marker(3).click();
      expect(onView.mock.calls).toEqual([[3], [3]]);
      expect(currentTitle()).toBe("3");

      const screen = fixture.nodes.find((node) => node.dataset.dialog === "galaxies")!;
      const navigate = (key: string, target: ReturnType<typeof marker>) => {
        const event = Object.assign(new Event("keydown", { cancelable: true }), {
          code: key,
          composedPath: () => [target, screen, document, window],
          key,
          shiftKey: false,
        });
        Object.defineProperty(event, "target", { value: target });
        document.defaultView!.dispatchEvent(event);
        if (!event.defaultPrevented) {
          screen.listeners.get("keydown")!.at(-1)!(event);
        }
      };
      // The Kit's modal Tab handling moves focus through focusTarget.
      vi.mocked(focusTarget).mockImplementation((node) => node.focus());
      navigate("Tab", screen);
      expect(document.activeElement).toBe(marker(1));
      expect(onView.mock.calls).toEqual([[3], [3], [1]]);
      navigate("ArrowRight", marker(1));
      expect(onStep).toHaveBeenCalledExactlyOnceWith(1);
    } finally {
      vi.mocked(focusTarget).mockReset();
      map.dispose();
    }
  },
);

it("registers native route actions once and releases selection callbacks on dispose", () => {
  const fixture = dom();
  const onView = vi.fn((panel: RoutePosition) => {
      map.show({ ...mapView(null), panel });
    }),
    onJump = vi.fn(),
    onEarth = vi.fn(),
    onClose = vi.fn();
  const map = createGalaxyMap(fixture.host, {
    labels: {
      ...destinationLabels,
      close: "Close",
      home: "Earth",
      job: "Job",
      jump: "Jump",
      locked: "...",
      lockedAction: "Progress the story to unlock",
      lockedHomeAction: "Go home to Earth to unlock",
      number: "Galaxy {number}",
      quest: "Quest",
      stay: "Stay",
    },
    now: () => performance.now(),
    onClose,
    onEarth,
    onFlightEnd() {},
    onJump,
    onStep() {},
    onView,
    reducedMotion: () => true,
  });
  map.show({ ...mapView(null), panel: 1 });
  const marker = fixture.nodes.find((node) => node.dataset.position === "2")!;
  const primary = fixture.nodes.find((node) => node.dataset.action === "galaxy-jump")!;
  const action = adaActions(fixture.host).resolveHold(marker as unknown as HTMLElement)!;
  expect(marker.listeners.get("click")).toHaveLength(1);
  expect(action.available()).toBe(true);
  expect(action.rule.holdMs).toBe(500);
  // The marker has one action: a hold runs the same selection a tap does.
  action.hold!();
  expect(onView).toHaveBeenCalledExactlyOnceWith(2);
  for (const callback of marker.listeners.get("focus") ?? []) {
    callback();
  }
  expect(onView).toHaveBeenCalledOnce();
  const jump = adaActions(fixture.host).resolveHold(primary as unknown as HTMLElement)!;
  jump.activate();
  expect(onJump).toHaveBeenCalledOnce();
  fixture.nodes.find((node) => node.dataset.position === "earth")!.click();
  jump.activate();
  expect(onEarth).toHaveBeenCalledOnce();
  map.show(null);
  expect(action.available()).toBe(false);
  marker.click();
  expect(onView).toHaveBeenCalledOnce();
  map.show({ ...mapView(null), panel: 1, stay: true });
  jump.activate();
  expect(onClose).toHaveBeenCalledOnce();
  map.jump();
  expect(action.available()).toBe(false);
  marker.click();
  expect(onView).toHaveBeenCalledOnce();
  map.dispose();
  expect(marker.listeners.get("click")).toEqual([]);
  expect(action.available()).toBe(false);
  action.activate();
  marker.click();
  for (const callback of marker.listeners.get("focus") ?? []) {
    callback();
  }
  expect(onView).toHaveBeenCalledOnce();
  expect(adaActions(fixture.host).resolveHold(primary as unknown as HTMLElement)).toBeNull();
});

it("the chart's capture listeners act only during the unlock and horizontal keys only step", () => {
  const fixture = dom();
  const options = galaxyConstructionOptions();
  const map = createGalaxyMap(fixture.host, options);
  // The capture listeners are the chart's; the arrow keys' listener is the dialog card's, so a
  // focused close X steps the chart too.
  const chart = fixture.nodes.find((node) => node.className === "ada-route")!;
  const card = fixture.nodes.find((node) => node.dataset.dialog === "galaxies")!;
  const send = (type: string, index: number, properties = {}) => {
    const event = Object.assign(new Event(type, { cancelable: true }), properties);
    const target = index < 0 ? card : chart;
    const listener = target.listeners.get(type)!.at(index) as (event: Event) => void;
    listener(event);
    return event.defaultPrevented;
  };
  try {
    map.show(mapView(null));
    // Outside the unlock, a press, a held Space and their release pass through the chart.
    expect([
      send("pointerdown", 0, { pointerId: 1 }),
      send("keydown", 0, { key: " ", repeat: false }),
      send("keydown", 0, { key: " ", repeat: true }),
      send("keyup", 0, { key: " " }),
      send("click", 0, { detail: 1, pointerId: 1 }),
    ]).toEqual([false, false, false, false, false]);
    // Right, D and L step the selection on one place each, Left, A and H back, by physical key, so
    // AZERTY's Q in the A place steps back; other keys and a modified alias leave it.
    const steps = [
      { code: "ArrowRight", key: "ArrowRight" },
      { code: "KeyD", key: "d" },
      { code: "KeyL", key: "L" },
      { code: "ArrowLeft", key: "ArrowLeft" },
      { code: "KeyA", key: "q" },
      { code: "KeyH", key: "H" },
    ];
    expect(steps.map((key) => send("keydown", -1, key))).toEqual(steps.map(() => true));
    expect(send("keydown", -1, { code: "Enter", key: "Enter" })).toBe(false);
    expect(send("keydown", -1, { code: "KeyD", ctrlKey: true, key: "d" })).toBe(false);
    expect(send("keydown", -1, { code: "KeyW", key: "w" })).toBe(false);
    const calls = [[1], [1], [1], [-1], [-1], [-1]];
    expect(vi.mocked(options.onStep).mock.calls).toEqual(calls);
    // During the unlock a press, tapped or held, skips once and suppresses only its own click.
    map.show(null);
    map.show({ ...mapView({ from: 1, opened: [2], to: 2 }), panel: 1, ship: 1 });
    expect(send("pointerdown", 0, { pointerId: 3 })).toBe(true);
    expect(send("pointerdown", 0, { pointerId: 4 })).toBe(false);
    expect(send("click", 0, { detail: 1, pointerId: 4 })).toBe(false);
    expect(send("click", 0, { detail: 1, pointerId: 3 })).toBe(true);
    expect(send("click", 0, { detail: 1, pointerId: 3 })).toBe(false);
    expect(options.onFlightEnd).toHaveBeenCalledOnce();
    expect(vi.mocked(options.onStep).mock.calls).toEqual(calls);
    for (const callback of [options.onClose, options.onEarth, options.onJump, options.onView]) {
      expect(callback).not.toHaveBeenCalled();
    }
  } finally {
    map.dispose();
  }
});
