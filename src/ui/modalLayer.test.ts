import { MODAL_COVERED_ATTRIBUTE } from "@andornaut/game-kit/runtime/web/ui/dom/modalLayer";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { currentView } from "./actions/pressScope.ts";
import { createModalLayer, holdModalStack } from "./modalLayer.ts";

// Ada's card layers on the published Kit modal stack, over a small DOM: draw order, pinning, focus,
// the covered dim, press views and pause all follow the Kit stack.

const foreground = vi.hoisted(() => ({
  surfaces: [] as { active: () => boolean; root: unknown }[],
}));
vi.mock("./foregroundInput.ts", () => ({
  adaForegroundInput: () => ({
    dispose() {},
    register(surface: { active: () => boolean; root: unknown }) {
      foreground.surfaces.push(surface);
      return () => foreground.surfaces.splice(foreground.surfaces.indexOf(surface), 1);
    },
  }),
}));
vi.mock("./actions/index.ts", async () => ({
  enterPressView: (await import("./actions/pressScope.ts")).enterPressView,
}));

const doc = {
  activeElement: null as Element | null,
  addEventListener() {},
  removeEventListener() {},
};

class Element {
  readonly DOCUMENT_POSITION_FOLLOWING = 4;
  readonly attributes = new Map<string, string>();
  readonly children: Element[] = [];
  readonly name: string;
  parentElement: Element | null = null;
  tabIndex = 0;
  constructor(name: string) {
    this.name = name;
  }
  get hidden() {
    return this.attributes.has("hidden");
  }
  get isConnected(): boolean {
    return this.parentElement?.isConnected ?? this.name === "overlay";
  }
  get nextElementSibling(): Element | null {
    const siblings = this.parentElement?.children ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  get ownerDocument() {
    return doc;
  }
  addEventListener() {}
  removeEventListener() {}
  append(...nodes: Element[]) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  closest(selector: string): Element | null {
    const attributes = selector.split(",").map((part) => part.trim().replace(/^\[|\]$/gu, ""));
    const match = (node: Element | null): Element | null =>
      !node || attributes.some((name) => node.attributes.has(name))
        ? node
        : match(node.parentElement);
    return match(this);
  }
  // Document order through the overlay: a node that comes later follows.
  compareDocumentPosition(other: Element): number {
    const order: Element[] = [];
    const topOf = (node: Element): Element =>
      node.parentElement ? topOf(node.parentElement) : node;
    const top = topOf(this);
    const walk = (node: Element) => {
      order.push(node);
      node.children.forEach(walk);
    };
    walk(top);
    return order.indexOf(other) > order.indexOf(this) ? this.DOCUMENT_POSITION_FOLLOWING : 2;
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  focus() {
    doc.activeElement = this;
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string) {
    return this.attributes.has(name);
  }
  // As in a browser, moving a node that holds the focus drops the focus to the body.
  insertBefore(node: Element, before: Element | null) {
    if (node.contains(doc.activeElement)) {
      doc.activeElement = null;
    }
    if (node.parentElement) {
      node.parentElement.children.splice(node.parentElement.children.indexOf(node), 1);
    }
    node.parentElement = this;
    this.children.splice(before ? this.children.indexOf(before) : this.children.length, 0, node);
    return node;
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
}

const html = (element: Element) => element as unknown as HTMLElement;

// An overlay with a HUD control that holds the focus before any card opens, then each card's
// modal holding its dialog and a row, in the order given.
function overlay(...names: string[]) {
  const parent = new Element("overlay");
  const hud = new Element("hud");
  parent.append(hud);
  const cards = Object.fromEntries(
    names.map((name) => {
      const modal = new Element(name);
      const dialog = new Element(`${name}-dialog`);
      const row = new Element(`${name}-row`);
      dialog.append(row);
      modal.append(dialog);
      parent.append(modal);
      return [name, { dialog, modal, row }];
    }),
  );
  const layer = (name: string) => {
    const { dialog, modal } = cards[name]!;
    const created = createModalLayer(html(modal));
    return {
      ...created,
      open: (options: { besidePlay?: boolean; close?: () => void; pinned?: boolean } = {}) =>
        created.open(options, html(dialog)),
    };
  };
  doc.activeElement = hud;
  const held = holdModalStack(html(parent));
  const order = () => parent.children.map(({ name }) => name);
  const covered = () =>
    parent.children
      .filter((child) => child.hasAttribute(MODAL_COVERED_ATTRIBUTE))
      .map((c) => c.name);
  const stackOrder = () =>
    held.stack.dialogs().map((dialog) => (dialog as unknown as Element).name);
  const view = () => (currentView(html(parent)) as unknown as Element).name;
  const keys = () =>
    (foreground.surfaces.find((surface) => surface.active())?.root as Element | undefined)?.name;
  return { cards, covered, held, hud, keys, layer, order, parent, stackOrder, view };
}

beforeEach(() => {
  foreground.surfaces.length = 0;
});

describe("modal stack", () => {
  it("draws each opened card over the card beneath it and leaves the order as cards close", () => {
    const f = overlay("pause", "confirm", "station");
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    const leaveStation = station.open();
    const leaveConfirm = confirm.open();
    expect(f.order()).toEqual(["hud", "pause", "station", "confirm"]);
    expect(f.stackOrder()).toEqual(["station-dialog", "confirm-dialog"]);
    expect(f.view()).toBe("confirm-dialog");
    leaveConfirm();
    expect(f.order()).toEqual(["hud", "pause", "station", "confirm"]);
    expect(f.view()).toBe("station-dialog");
    leaveStation();
    expect(f.stackOrder()).toEqual([]);
    expect(f.view()).toBe("overlay");
    f.held.release();
  });

  it("returns the focus to the card beneath as the top card closes, and then to the game", () => {
    const f = overlay("station", "confirm");
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    const leaveStation = station.open();
    expect(doc.activeElement).toBe(f.cards.station!.dialog);
    f.cards.station!.row.focus();
    const leaveConfirm = confirm.open();
    expect(doc.activeElement).toBe(f.cards.confirm!.dialog);
    leaveConfirm();
    expect(doc.activeElement).toBe(f.cards.station!.row);
    leaveStation();
    expect(doc.activeElement).toBe(f.hud);
    f.held.release();
  });

  it("keeps the pinned update card on top of cards opened before and after it", () => {
    const f = overlay("update", "station", "confirm");
    const update = f.layer("update");
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    station.open();
    f.cards.station!.row.focus();
    const leaveUpdate = update.open({ pinned: true });
    expect(f.order()).toEqual(["hud", "station", "update", "confirm"]);
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    const leaveConfirm = confirm.open();
    // The confirm goes beneath the update card in the Kit stack, the draw order and the press
    // scope, and the update card keeps the focus and the keys.
    expect(f.order()).toEqual(["hud", "station", "confirm", "update"]);
    expect(f.stackOrder()).toEqual(["station-dialog", "confirm-dialog", "update-dialog"]);
    expect(f.view()).toBe("update-dialog");
    expect(f.keys()).toBe("update-dialog");
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    leaveUpdate();
    expect(f.stackOrder()).toEqual(["station-dialog", "confirm-dialog"]);
    expect(f.view()).toBe("confirm-dialog");
    expect(f.keys()).toBe("confirm-dialog");
    expect(doc.activeElement).toBe(f.cards.confirm!.dialog);
    leaveConfirm();
    expect(doc.activeElement).toBe(f.cards.station!.row);
    f.held.release();
  });

  it("closes a card beneath the pinned card without moving the focus", () => {
    const f = overlay("station", "update");
    const update = f.layer("update");
    const station = f.layer("station");
    update.open({ pinned: true });
    const leaveStation = station.open();
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    leaveStation();
    expect(f.stackOrder()).toEqual(["update-dialog"]);
    expect(f.view()).toBe("update-dialog");
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    f.held.release();
  });

  it("marks every modal beneath the top card covered, so one dim shows", () => {
    const f = overlay("station", "confirm", "update");
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    const update = f.layer("update");
    station.open();
    expect(f.covered()).toEqual([]);
    const leaveUpdate = update.open({ pinned: true });
    const leaveConfirm = confirm.open();
    expect(f.covered()).toEqual(["station", "confirm"]);
    leaveUpdate();
    expect(f.covered()).toEqual(["station"]);
    leaveConfirm();
    expect(f.covered()).toEqual([]);
    f.held.release();
  });

  it("backs out of the top card, the pinned update card first", () => {
    const f = overlay("station", "update");
    const closeStation = vi.fn();
    const closeUpdate = vi.fn();
    const station = f.layer("station");
    const update = f.layer("update");
    expect(station.back()).toBe(false);
    station.open({ close: closeStation });
    update.open({ close: closeUpdate, pinned: true });
    expect(station.back()).toBe(true);
    expect(closeUpdate).toHaveBeenCalledOnce();
    expect(closeStation).not.toHaveBeenCalled();
    f.held.release();
  });

  it("pauses play only for cards that pause it, and notifies the holder of every change", () => {
    const f = overlay("station", "resource");
    const listener = vi.fn();
    const stop = f.held.stack.subscribe(listener);
    const station = f.layer("station");
    const resource = f.layer("resource");
    const leaveStation = station.open({ besidePlay: true });
    expect(f.held.stack.isOpen()).toBe(true);
    expect(f.held.pausesPlay()).toBe(false);
    const leaveResource = resource.open();
    expect(f.held.pausesPlay()).toBe(true);
    leaveResource();
    expect(f.held.pausesPlay()).toBe(false);
    leaveStation();
    expect(f.held.stack.isOpen()).toBe(false);
    // Once on subscribe, then each open and close.
    expect(listener).toHaveBeenCalledTimes(5);
    stop();
    f.held.release();
  });

  it("keeps the held stack across card layers' disposal, and closes their open cards", () => {
    const f = overlay("pause", "ship");
    const pause = f.layer("pause");
    pause.open();
    pause.dispose();
    expect(f.held.stack.isOpen()).toBe(false);
    expect(f.view()).toBe("overlay");
    expect(doc.activeElement).toBe(f.hud);
    const ship = f.layer("ship");
    ship.open();
    expect(f.held.stack.dialogs()).toEqual([f.cards.ship!.dialog]);
    ship.dispose();
    f.held.release();
    // The last use disposed the stack: a new hold gets a new one.
    const next = holdModalStack(html(f.parent));
    expect(next.stack).not.toBe(f.held.stack);
    next.release();
  });
});
