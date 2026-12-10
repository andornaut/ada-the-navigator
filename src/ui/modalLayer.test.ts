import { beforeEach, describe, expect, it, vi } from "vitest";

import { backPinnedModal, createModalLayer } from "./modalLayer.ts";

const doc = vi.hoisted(() => ({ activeElement: null as unknown }));

// The published layer's stack, as the Kit keeps it: opening focuses the card; closing the top card
// returns the focus to its opener where that is in the card beneath (or with none beneath), else to
// the card beneath.
const kit = vi.hoisted(() => {
  const stack: { close: (() => void) | undefined; dialog: unknown; opener: unknown }[] = [];
  return {
    layer: {
      back: () => {
        stack.at(-1)?.close?.();
        return stack.length > 0;
      },
      dispose: () => {
        stack.length = 0;
      },
      open(options: { close?: () => void }, dialog: unknown) {
        const modal = { close: options.close, dialog, opener: doc.activeElement };
        stack.push(modal);
        doc.activeElement = dialog;
        return () => {
          const index = stack.indexOf(modal);
          if (index < 0) {
            return;
          }
          const top = index === stack.length - 1;
          stack.splice(index, 1);
          if (!top) {
            return;
          }
          const below = stack.at(-1) as
            { dialog: { contains(node: unknown): boolean } } | undefined;
          doc.activeElement =
            !below || below.dialog.contains(modal.opener) ? modal.opener : below.dialog;
        };
      },
    },
    stack,
  };
});

vi.mock("@andornaut/game-kit/runtime/web/ui/dom/modalLayer", () => ({
  createModalLayer: () => kit.layer,
}));
vi.mock("@andornaut/game-kit/runtime/web/ui/dom/focusModality", () => ({
  focusTarget: (element: unknown) => {
    doc.activeElement = element;
  },
}));
vi.mock("./actions/index.ts", () => ({ enterPressView: () => () => {} }));
vi.mock("./foregroundInput.ts", () => ({ adaForegroundInput: () => undefined }));

class Element {
  parentElement: Element | null = null;
  readonly children: Element[] = [];
  readonly name: string;
  constructor(name = "") {
    this.name = name;
  }
  get ownerDocument() {
    return doc;
  }
  get lastElementChild(): Element | null {
    return this.children.at(-1) ?? null;
  }
  get nextElementSibling(): Element | null {
    return this.parentElement?.children[this.parentElement.children.indexOf(this) + 1] ?? null;
  }
  append(...nodes: Element[]) {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  contains(node: unknown): boolean {
    return node === this || this.children.some((child) => child.contains(node));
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
}

// An overlay with cards in their creation order, each a modal holding one dialog, and a HUD control
// that holds the focus before any card opens.
function overlay(...names: string[]) {
  const parent = new Element("overlay");
  const hud = new Element("hud");
  parent.append(hud);
  const cards = Object.fromEntries(
    names.map((name) => {
      const modal = new Element(name);
      const dialog = new Element(`${name}-dialog`);
      modal.append(dialog);
      parent.append(modal);
      return [name, { dialog, modal }];
    }),
  );
  const layer = (name: string, pinned = false) => {
    const { dialog, modal } = cards[name]!;
    const created = createModalLayer(modal as unknown as HTMLElement, { pinned });
    return {
      dispose: created.dispose,
      open: (close?: () => void) =>
        created.open(close ? { close } : {}, dialog as unknown as HTMLElement),
    };
  };
  doc.activeElement = hud;
  const order = () => parent.children.map(({ name }) => name);
  const kitOrder = () => kit.stack.map(({ dialog }) => (dialog as Element).name);
  return { cards, hud, kitOrder, layer, order, parent };
}

beforeEach(() => {
  kit.stack.length = 0;
});

describe("modal stack", () => {
  it("draws each opened card last and leaves the order as cards close", () => {
    const f = overlay("station", "confirm", "pause");
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    const pause = f.layer("pause");
    const leaveStation = station.open();
    const leavePause = pause.open();
    expect(f.order()).toEqual(["hud", "confirm", "station", "pause"]);
    const leaveConfirm = confirm.open();
    expect(f.order()).toEqual(["hud", "station", "pause", "confirm"]);
    expect(f.kitOrder()).toEqual(["station-dialog", "pause-dialog", "confirm-dialog"]);
    leaveConfirm();
    expect(f.order()).toEqual(["hud", "station", "pause", "confirm"]);
    expect(f.kitOrder()).toEqual(["station-dialog", "pause-dialog"]);
    leavePause();
    leaveStation();
    expect(f.kitOrder()).toEqual([]);
    for (const layer of [station, confirm, pause]) {
      layer.dispose();
    }
  });

  it("returns the focus to the card beneath as the top card closes, and then to the game", () => {
    const f = overlay("station", "confirm");
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    const leaveStation = station.open();
    expect(doc.activeElement).toBe(f.cards.station!.dialog);
    const leaveConfirm = confirm.open();
    expect(doc.activeElement).toBe(f.cards.confirm!.dialog);
    leaveConfirm();
    expect(doc.activeElement).toBe(f.cards.station!.dialog);
    leaveStation();
    expect(doc.activeElement).toBe(f.hud);
    station.dispose();
    confirm.dispose();
  });

  it("keeps the focused element of a card it moves to the top as the card's opener", () => {
    const f = overlay("station", "pause");
    const station = f.layer("station");
    const pause = f.layer("pause");
    const leavePause = pause.open();
    const row = new Element("row");
    f.cards.station!.dialog.append(row);
    doc.activeElement = row;
    station.open();
    expect(f.order()).toEqual(["hud", "pause", "station"]);
    expect(kit.stack.at(-1)!.opener).toBe(row);
    leavePause();
    station.dispose();
    pause.dispose();
  });

  it("keeps the pinned update card on top of cards opened before and after it", () => {
    const f = overlay("update", "station", "confirm");
    const update = f.layer("update", true);
    const station = f.layer("station");
    const confirm = f.layer("confirm");
    station.open();
    const row = new Element("row");
    f.cards.station!.dialog.append(row);
    doc.activeElement = row;
    const leaveUpdate = update.open();
    expect(f.order()).toEqual(["hud", "confirm", "station", "update"]);
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    const leaveConfirm = confirm.open();
    expect(f.order()).toEqual(["hud", "station", "confirm", "update"]);
    expect(f.kitOrder()).toEqual(["station-dialog", "confirm-dialog", "update-dialog"]);
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    leaveUpdate();
    expect(f.order()).toEqual(["hud", "station", "confirm", "update"]);
    expect(f.kitOrder()).toEqual(["station-dialog", "confirm-dialog"]);
    expect(doc.activeElement).toBe(f.cards.confirm!.dialog);
    leaveConfirm();
    expect(doc.activeElement).toBe(row);
    for (const layer of [update, station, confirm]) {
      layer.dispose();
    }
  });

  it("closes a card beneath the pinned card without moving the focus", () => {
    const f = overlay("station", "update");
    const update = f.layer("update", true);
    const station = f.layer("station");
    update.open();
    const leaveStation = station.open();
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    leaveStation();
    expect(f.kitOrder()).toEqual(["update-dialog"]);
    expect(doc.activeElement).toBe(f.cards.update!.dialog);
    update.dispose();
    station.dispose();
  });

  it("closes the pinned card on back only while it is the top card", () => {
    const f = overlay("station", "update");
    const update = f.layer("update", true);
    const station = f.layer("station");
    const closeStation = vi.fn();
    const closeUpdate = vi.fn();
    station.open(closeStation);
    const parent = f.parent as unknown as HTMLElement;
    expect(backPinnedModal(parent)).toBe(false);
    const leaveUpdate = update.open(closeUpdate);
    station.open(closeStation);
    expect(backPinnedModal(parent)).toBe(true);
    expect(closeUpdate).toHaveBeenCalledOnce();
    expect(closeStation).not.toHaveBeenCalled();
    leaveUpdate();
    expect(backPinnedModal(parent)).toBe(false);
    update.dispose();
    station.dispose();
  });
});
