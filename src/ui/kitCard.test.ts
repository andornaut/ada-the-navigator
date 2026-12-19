import { capTop } from "@andornaut/game-kit/runtime/text/fontFace";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createFooterFace } from "./actionFooter.ts";
import { createKitCard, KIT_CARD_CLOSE } from "./kitCard.ts";
import {
  BUTTON_GAP,
  CARD_CLOSE,
  CARD_CONTENT,
  STACK_BUTTON_GAP,
  TYPE,
  UI_FONT_FACE,
} from "./layout/index.ts";

vi.mock("./layoutDom/index.ts", () => ({
  VIEW_SCALE_EVENT: "ada-view-scale",
  readViewUnit: () => 1,
}));

// Lengths are CSS px at one CSS px per base px. Each node reports its own laid-out size, and takes
// listeners, such as the Kit modal frame's canvas press stops.
class Node extends EventTarget {
  readonly attributes = new Map<string, string>();
  readonly children: Node[] = [];
  className = "";
  clientHeight = 360;
  clientWidth = 720;
  readonly dataset: Record<string, string> = {};
  hidden = false;
  id = "";
  // In its document, so the Kit's font refits (watchRefits) fit it.
  readonly isConnected = true;
  offsetParent: Node | null = null;
  parentElement: Node | null = null;
  readonly properties = new Map<string, string>();
  size = { height: 0, width: 0 };
  tabIndex = 0;
  text = "";
  top = 0;
  readonly style = {
    getPropertyValue: (name: string) => this.properties.get(name) ?? "",
    removeProperty: (name: string) => this.properties.delete(name),
    setProperty: (name: string, value: string) => this.properties.set(name, value),
  };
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
  };
  readonly ownerDocument: unknown;
  readonly tagName: string;
  constructor(ownerDocument: unknown, tagName = "DIV") {
    super();
    this.ownerDocument = ownerDocument;
    this.tagName = tagName;
  }
  get lastElementChild(): Node | null {
    return this.children.at(-1) ?? null;
  }
  get textContent(): string {
    return this.text + this.children.map((child) => child.textContent).join("");
  }
  set textContent(value: string) {
    this.text = value;
  }
  append(...nodes: Node[]) {
    for (const node of nodes) {
      node.remove();
      node.parentElement = this;
      this.children.push(node);
    }
  }
  remove() {
    this.parentElement?.children.splice(this.parentElement.children.indexOf(this), 1);
    this.parentElement = null;
  }
  replaceChildren(...nodes: Node[]) {
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...nodes);
  }
  get childNodes(): readonly Node[] {
    return this.children;
  }
  get firstChild(): Node | null {
    return this.children[0] ?? null;
  }
  get nextSibling(): Node | null {
    const siblings = this.parentElement?.children ?? [];
    return siblings[siblings.indexOf(this) + 1] ?? null;
  }
  insertBefore(node: Node, reference: Node | null) {
    node.remove();
    node.parentElement = this;
    const at = reference === null ? -1 : this.children.indexOf(reference);
    this.children.splice(at < 0 ? this.children.length : at, 0, node);
    return node;
  }
  prepend(...nodes: Node[]) {
    for (const node of nodes.toReversed()) {
      node.remove();
      node.parentElement = this;
      this.children.unshift(node);
    }
  }
  contains(node: Node): boolean {
    return node === this || this.children.some((child) => child.contains(node));
  }
  closest(): Node | null {
    return this.hidden ? this : (this.parentElement?.closest() ?? null);
  }
  getAttribute(name: string) {
    return this.attributes.get(name) ?? null;
  }
  hasAttribute(name: string) {
    return this.attributes.has(name);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  toggleAttribute(name: string, on: boolean) {
    if (on) {
      this.setAttribute(name, "");
    } else {
      this.removeAttribute(name);
    }
  }
  getBoundingClientRect() {
    return { ...this.size, left: 0, top: this.top, x: 0, y: this.top };
  }
  getClientRects() {
    return this.closest() === null ? [this.size] : [];
  }
}

const style = (node: Node) => ({
  boxSizing: "border-box",
  getPropertyValue: (name: string) => (name === "--ui-unit" ? "1" : ""),
  height: `${node.size.height}px`,
  lineHeight: "28px",
  paddingBottom: `${node.dataset.padding ?? 0}px`,
  paddingLeft: `${node.dataset.padding ?? 0}px`,
  paddingRight: `${node.dataset.padding ?? 0}px`,
  paddingTop: `${node.dataset.padding ?? 0}px`,
  width: `${node.size.width}px`,
});

let view: EventTarget & { getComputedStyle: typeof style };
beforeEach(() => {
  view = Object.assign(new EventTarget(), { getComputedStyle: style });
  vi.stubGlobal("getComputedStyle", style);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(
  buttons: readonly { role: "primary" | "secondary"; width: number }[],
  middle?: () => { readonly height: number; readonly width: number } | undefined,
  extra: {
    readonly fill?: boolean;
    readonly footerAlign?: "auto" | "edges";
    readonly footerGrid?: boolean | { readonly from: number };
    readonly insets?: { readonly bottom: number };
    readonly size?: "large" | "medium" | "small";
    readonly start?: boolean;
  } = {},
  fonts?: EventTarget,
) {
  const document = {
    activeElement: null,
    createElement: (tag: string) => new Node(document, tag.toUpperCase()),
    defaultView: view,
    ...(fonts === undefined ? {} : { fonts }),
  };
  // An unturned page frame (game-kit readFrameAxes).
  Object.assign(document, { body: new Node(document, "BODY") });
  // The modal: 720 by 360 with 16 of padding, so the content rect is 688 by 328 at (16, 16).
  const modal = new Node(document);
  modal.dataset.padding = "16";
  const close = new Node(document, "BUTTON");
  const nodes = buttons.map(({ width }) => {
    const button = new Node(document, "BUTTON");
    button.size = { height: 48, width };
    return button;
  });
  const pager = new Node(document);
  const start = new Node(document);
  const card = createKitCard(
    document as unknown as Document,
    close as unknown as HTMLButtonElement,
    {
      ...(extra.fill ? { fill: true } : {}),
      ...(extra.footerAlign === undefined ? {} : { footerAlign: extra.footerAlign }),
      ...(extra.footerGrid
        ? {
            footerGrid: {
              cellWidth: "fill" as const,
              columns: 2,
              ...(extra.footerGrid === true ? {} : extra.footerGrid),
            },
          }
        : {}),
      ...(extra.insets === undefined ? {} : { insets: extra.insets }),
      ...(extra.start ? { start: () => start as unknown as HTMLElement } : {}),
      id: "ada-card-test",
      size: extra.size ?? "small",
      title: "Restart",
      ...(middle
        ? {
            middle: () => {
              const size = middle();
              return size && { element: pager as unknown as HTMLElement, size };
            },
          }
        : {}),
    },
    () =>
      nodes.map((button, index) => ({
        button: button as unknown as HTMLElement,
        role: buttons[index]!.role,
      })),
  );
  const frame = card.frame as unknown as Node;
  modal.append(frame);
  frame.offsetParent = modal;
  if (middle) {
    card.footer.append(pager as unknown as HTMLElement);
  }
  for (const button of nodes) {
    card.footer.append(createFooterFace(button as unknown as HTMLElement));
  }
  const title = card.title as unknown as Node;
  title.size = { height: 28, width: 300 };
  const body = card.body as unknown as Node;
  body.size = { height: 40, width: 368 };
  const prop = (node: unknown, name: string) => (node as Node).style.getPropertyValue(name);
  return { body, card, close, frame, modal, nodes, pager, prop, start, title };
}

it("flags a title above two lines at the fitted width and clears it when it fits", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  const title = "Deliver a crate of seedling trays for the hydroponics deck";
  f.card.setTitle(title);
  f.title.size.height = 84;
  f.card.fit();
  expect(f.title.dataset.titleOverflow).toBe("3");
  expect(f.title.textContent).toBe(title);
  expect(f.card.card.getAttribute("aria-labelledby")).toBe(f.title.id);
  f.title.size.height = 56;
  f.card.fit();
  expect(f.title.dataset.titleOverflow).toBeUndefined();
});

it("builds the Kit frame as an Ada card with the Ada face and an action footer", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  expect(f.frame.className).toBe("ui-modal-frame");
  const card = f.card.card as unknown as Node;
  expect(card.className).toBe("ui-modal-card ada-card");
  expect(card.getAttribute("role")).toBe("dialog");
  expect(card.getAttribute("aria-labelledby")).toBe("ada-card-test-title");
  expect(card.children.slice(0, 4).map(({ className }) => className.split(" ")[0])).toEqual([
    "ui-modal-skin",
    "ui-modal-header",
    "ui-modal-body",
    "ui-modal-footer",
  ]);
  // Before any layout, the close X is already the card's last child, so the layer can focus it.
  expect(card.children.slice(4)).toEqual([f.close]);
  expect(card.children[0]!.className).toBe("ui-modal-skin ada-card-skin");
  expect(f.title.textContent).toBe("Restart");
  f.card.setTitle("Rewind");
  expect(f.title.textContent).toBe("Rewind");
  expect(f.card.footer.className).toContain("ada-action-footer");
  expect(KIT_CARD_CLOSE).toEqual({ face: CARD_CLOSE.art, press: CARD_CLOSE.hit });
});

it("centres the small card in the modal's content rect with the Kit header and pinned footer", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  f.card.fit();
  const card = f.card.card;
  // 400 wide, centred in 688 from x 16.
  expect(f.prop(card, "--ui-modal-card-width")).toBe("400");
  expect(f.prop(card, "--ui-modal-card-x")).toBe("160");
  // The header: the 28 title with the padding above and below, at least the close clearance.
  const header = Math.max(28 + 2 * CARD_CONTENT.padding, CARD_CLOSE.hit.y + 48 + CARD_CONTENT.gap);
  expect(f.prop(card, "--ui-modal-header-height")).toBe(String(header));
  // The title room leaves the close target and a gap on each side.
  const reserve = CARD_CLOSE.hit.x + CARD_CLOSE.hit.width + CARD_CONTENT.gap;
  expect(f.prop(card, "--ui-modal-title-width")).toBe(String(400 - 2 * reserve));
  expect(f.prop(card, "--ui-modal-body-y")).toBe(String(header));
  expect(f.prop(card, "--ui-modal-body-height")).toBe("40");
  // The footer is pinned below the body, the padding in from the card's sides and bottom, its
  // sole action centred.
  expect(f.prop(card, "--ui-modal-footer-y")).toBe(String(header + 40 + CARD_CONTENT.gap));
  expect(f.prop(card, "--ui-modal-footer-width")).toBe(String(400 - 2 * CARD_CONTENT.padding));
  const face = f.nodes[0]!.parentElement!;
  expect(f.prop(face, "--ui-action-x")).toBe(String((368 - 96) / 2));
  expect(f.prop(face, "--ui-action-outset-left")).toBe("0");
  expect(f.prop(card, "--ui-modal-card-height")).toBe(
    String(header + 40 + CARD_CONTENT.gap + 48 + CARD_CONTENT.padding),
  );
  // The close control is the card's last child, at its corner rect.
  expect((card as unknown as Node).lastElementChild).toBe(f.close);
  expect(f.close.className).toContain("ui-modal-close");
});

it("forwards a bottom inset that moves the footer and leaves the body that much more room", () => {
  const plain = setup([{ role: "primary", width: 96 }], undefined, { fill: true });
  plain.card.fit();
  const f = setup([{ role: "primary", width: 96 }], undefined, {
    fill: true,
    insets: { bottom: 9 },
  });
  f.card.fit();
  const card = f.card.card;
  // The footer sits the inset above the card's bottom; the sides keep the padding.
  expect(Number(f.prop(card, "--ui-modal-card-height"))).toBe(328);
  expect(Number(f.prop(card, "--ui-modal-footer-y")) + 48 + 9).toBe(328);
  expect(f.prop(card, "--ui-modal-footer-width")).toBe(String(400 - 2 * CARD_CONTENT.padding));
  expect(f.card.bodyRoom()).toBe(plain.card.bodyRoom()! + CARD_CONTENT.padding - 9);
});

it("rounds each content rect edge to its nearest whole px", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  const header = Math.max(28 + 2 * CARD_CONTENT.padding, CARD_CLOSE.hit.y + 48 + CARD_CONTENT.gap);
  const room = (padding: string) => {
    f.modal.dataset.padding = padding;
    f.card.fit();
    return f.card.bodyRoom()! + header + CARD_CONTENT.gap + 48 + CARD_CONTENT.padding;
  };
  // A whole edge read a little past itself stays whole: 328 high.
  expect(room("16.00006")).toBe(328);
  expect(room("15.99994")).toBe(328);
  // Under half a px gives way outward and over half a px inward: 328, then 326.
  expect(room("16.4")).toBe(328);
  expect(room("16.6")).toBe(326);
});

it("puts the start content in the header and keeps the title centred clear of it", () => {
  const f = setup([{ role: "primary", width: 96 }], undefined, { start: true });
  f.card.fit();
  // The Kit measures the start slot at max-content: 120 by 20 here.
  const slot = f.start.parentElement!;
  expect(slot.className).toContain("ui-modal-start");
  expect(f.card.header.contains(f.start as unknown as HTMLElement)).toBe(true);
  slot.size = { height: 20, width: 120 };
  f.card.fit();
  // Each side reserves the wider of the close clearance and the padding, start and gap.
  const close = CARD_CLOSE.hit.x + CARD_CLOSE.hit.width + CARD_CONTENT.gap;
  const start = CARD_CONTENT.padding + 120 + CARD_CONTENT.gap;
  expect(start).toBeGreaterThan(close);
  expect(f.prop(f.card.card, "--ui-modal-title-width")).toBe(String(400 - 2 * start));
  expect(f.prop(slot, "--ui-modal-start-width")).toBe("120");
  expect(f.prop(slot, "--ui-modal-start-x")).toBe(String(CARD_CONTENT.padding));
});

it("fills the content height with the body when asked, however short its content", () => {
  const f = setup([{ role: "primary", width: 96 }], undefined, { fill: true });
  f.card.fit();
  expect(f.prop(f.card.card, "--ui-modal-card-height")).toBe("328");
  expect(f.prop(f.card.card, "--ui-modal-body-height")).toBe(String(f.card.bodyRoom()));
});

it("reports the body room its last layout left between the header and footer", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  expect(f.card.bodyRoom()).toBeUndefined();
  f.card.fit();
  // The 328 content rect less the header, and the gap, footer and padding below the body,
  // however little of it the 40 body fills.
  const header = Math.max(28 + 2 * CARD_CONTENT.padding, CARD_CLOSE.hit.y + 48 + CARD_CONTENT.gap);
  expect(f.card.bodyRoom()).toBe(328 - header - CARD_CONTENT.gap - 48 - CARD_CONTENT.padding);
});

// Each face's left edge and width in the small card's 368 footer.
const faceSpans = (f: ReturnType<typeof setup>) =>
  f.nodes.map((button) => {
    const face = button.parentElement!;
    return {
      width: Number(f.prop(face, "--ui-action-width")),
      x: Number(f.prop(face, "--ui-action-x")),
    };
  });

it("centres two actions as one pair, the secondary left and the primary right, in focus order", () => {
  const f = setup([
    { role: "secondary", width: 80 },
    { role: "primary", width: 120 },
  ]);
  f.card.fit();
  const [cancel, restart] = f.nodes.map((button) => button.parentElement!);
  expect(f.card.footer.children[0]).toBe(cancel);
  const [secondary, primary] = faceSpans(f);
  expect(primary!.x).toBeGreaterThan(secondary!.x);
  expect(primary!.x - (secondary!.x + secondary!.width)).toBe(BUTTON_GAP);
  // The spare width falls equally either side of the pair, within the odd unit.
  const left = secondary!.x;
  const right = 368 - (primary!.x + primary!.width);
  expect(Math.abs(left - right)).toBeLessThanOrEqual(1);
  expect(left).toBe((368 - 80 - BUTTON_GAP - 120) / 2);
  expect(f.prop(restart, "--ui-action-x")).toBe(String(left + 80 + BUTTON_GAP));
});

// Each face's place in the small card's 368 footer, in screen (focus) order.
const facePlaces = (f: ReturnType<typeof setup>) =>
  (f.card.footer as unknown as Node).children.map((face) => ({
    width: Number(f.prop(face, "--ui-action-width")),
    x: Number(f.prop(face, "--ui-action-x")),
    y: Number(f.prop(face, "--ui-action-y")),
  }));
// The small footer's two grid columns: (368 - BUTTON_GAP) / 2 each.
const CELL = (368 - BUTTON_GAP) / 2;
const RIGHT = CELL + BUTTON_GAP;
const ROW = 48 + STACK_BUTTON_GAP;

it("lays footer actions too wide for one row in two equal columns, Close last", () => {
  const four = setup(
    [
      { role: "secondary", width: 90 },
      { role: "secondary", width: 90 },
      { role: "secondary", width: 110 },
      { role: "primary", width: 90 },
    ],
    undefined,
    { footerGrid: true },
  );
  four.card.fit();
  expect(facePlaces(four)).toEqual([
    { width: CELL, x: 0, y: 0 },
    { width: CELL, x: RIGHT, y: 0 },
    { width: CELL, x: 0, y: ROW },
    { width: CELL, x: RIGHT, y: ROW },
  ]);
  expect((four.card.footer as unknown as Node).children.at(-1)).toBe(four.nodes[3]!.parentElement);
  // Three that do not fit one row: the first two on the top row, Close alone below, centred.
  const three = setup(
    [
      { role: "secondary", width: 150 },
      { role: "secondary", width: 150 },
      { role: "primary", width: 90 },
    ],
    undefined,
    { footerGrid: true },
  );
  three.card.fit();
  expect(facePlaces(three)).toEqual([
    { width: CELL, x: 0, y: 0 },
    { width: CELL, x: RIGHT, y: 0 },
    { width: CELL, x: (368 - CELL) / 2, y: ROW },
  ]);
});

// Three actions that fit one row: 260 of faces and two gaps.
const THREE = [
  { role: "secondary", width: 80 },
  { role: "secondary", width: 100 },
  { role: "primary", width: 80 },
] as const;
const THREE_ROW = 80 + 100 + 80 + 2 * BUTTON_GAP;
// The row's places centred as one group in a footer `width` wide, BUTTON_GAP apart.
const centredRow = (width: number) => {
  const x = (width - THREE_ROW) / 2;
  return [
    { width: 80, x, y: 0 },
    { width: 100, x: x + 80 + BUTTON_GAP, y: 0 },
    { width: 80, x: x + 80 + 100 + 2 * BUTTON_GAP, y: 0 },
  ];
};

it.each([
  { footer: 368, size: "small" as const },
  { footer: 468, size: "medium" as const },
])(
  "centres a $size card's three actions as one group, the primary rightmost",
  ({ footer, size }) => {
    const f = setup(THREE, undefined, { size });
    f.card.fit();
    const places = facePlaces(f);
    expect(places).toEqual(centredRow(footer));
    // Equal spare width on each side, and the primary last in screen order.
    const last = places.at(-1)!;
    expect(places[0]!.x).toBe(footer - (last.x + last.width));
    expect((f.card.footer as unknown as Node).children.at(-1)).toBe(f.nodes[2]!.parentElement);
  },
);

it("keeps a large card's three actions at the footer's edges", () => {
  const f = setup(THREE, undefined, { size: "large" });
  f.card.fit();
  expect(facePlaces(f)).toEqual([
    { width: 80, x: 0, y: 0 },
    { width: 100, x: 80 + BUTTON_GAP, y: 0 },
    { width: 80, x: 656 - 80, y: 0 },
  ]);
});

it("keeps edges on a small card that asks for them", () => {
  const f = setup(THREE, undefined, { footerAlign: "edges" });
  f.card.fit();
  expect(facePlaces(f).map(({ x }) => x)).toEqual([0, 80 + BUTTON_GAP, 368 - 80]);
});

it("keeps a footer with a grid fallback that fits one row in that row, centred", () => {
  const f = setup(THREE, undefined, { footerGrid: true });
  f.card.fit();
  expect(facePlaces(f)).toEqual(centredRow(368));
});

it("grids four actions from the grid's count even when they fit one row; three keep the row", () => {
  // Quest, Track, Dock and Close: 360 with gaps, inside the 368 footer.
  const fourFaces = [
    { role: "secondary", width: 80 },
    { role: "secondary", width: 76 },
    { role: "secondary", width: 76 },
    { role: "primary", width: 80 },
  ] as const;
  const row = setup(fourFaces, undefined, { footerGrid: true });
  row.card.fit();
  expect(facePlaces(row).map(({ y }) => y)).toEqual([0, 0, 0, 0]);
  const four = setup(fourFaces, undefined, { footerGrid: { from: 4 } });
  four.card.fit();
  expect(facePlaces(four)).toEqual([
    { width: CELL, x: 0, y: 0 },
    { width: CELL, x: RIGHT, y: 0 },
    { width: CELL, x: 0, y: ROW },
    { width: CELL, x: RIGHT, y: ROW },
  ]);
  const three = setup(
    [
      { role: "secondary", width: 84 },
      { role: "secondary", width: 80 },
      { role: "primary", width: 82 },
    ],
    undefined,
    { footerGrid: { from: 4 } },
  );
  three.card.fit();
  // Untrack, Dock and Close centre as one group.
  const x = (368 - (84 + 80 + 82 + 2 * BUTTON_GAP)) / 2;
  expect(facePlaces(three)).toEqual([
    { width: 84, x, y: 0 },
    { width: 80, x: x + 84 + BUTTON_GAP, y: 0 },
    { width: 82, x: x + 84 + 80 + 2 * BUTTON_GAP, y: 0 },
  ]);
});

it("waits for the card to show, refits on view resizes and stops after disposal", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  f.modal.hidden = true;
  f.card.fit();
  expect(f.prop(f.card.card, "--ui-modal-card-width")).toBe("");
  f.modal.hidden = false;
  view.dispatchEvent(new Event("ada-view-scale"));
  expect(f.prop(f.card.card, "--ui-modal-card-width")).toBe("400");
  f.card.setSize("medium");
  view.dispatchEvent(new Event("resize"));
  expect(f.prop(f.card.card, "--ui-modal-card-width")).toBe("500");
  f.card.dispose();
  f.card.setSize("large");
  view.dispatchEvent(new Event("resize"));
  expect(f.prop(f.card.card, "--ui-modal-card-width")).toBe("500");
  expect(f.close.className).not.toContain("ui-modal-close");
});

it("centres a middle slot, such as a pager, between the footer's pinned actions", () => {
  const f = setup([{ role: "primary", width: 64 }], () => ({ height: 48, width: 200 }));
  f.card.fit();
  // The small card's 368 footer: the primary pinned right, the pager centred across it.
  expect(f.prop(f.nodes[0]!.parentElement, "--ui-action-x")).toBe("304");
  expect(f.pager.className).toContain("ui-action-middle");
  expect(f.prop(f.pager, "--ui-action-x")).toBe("84");
  expect(f.prop(f.pager, "--ui-action-width")).toBe("200");
});

it("centres a counted pager on the full footer with a secondary action at the left edge", () => {
  const f = setup([{ role: "secondary", width: 64 }], () => ({ height: 48, width: 200 }));
  f.card.fit();
  // The small card's 368 footer: the secondary at the left edge, the pager centred on the row.
  expect(f.prop(f.nodes[0]!.parentElement, "--ui-action-x")).toBe("0");
  expect(f.prop(f.pager, "--ui-action-x")).toBe(String((368 - 200) / 2));
});

it("measures the middle slot again once the first pass shows the footer slot", () => {
  const laid = { card: undefined as Node | undefined };
  // The Kit hides the footer slot until the card has laid out a footer.
  const f = setup([{ role: "primary", width: 64 }], () =>
    laid.card?.hasAttribute("data-ui-modal-footer") ? { height: 48, width: 200 } : undefined,
  );
  laid.card = f.card.card as unknown as Node;
  f.card.fit();
  expect(f.pager.className).toContain("ui-action-middle");
  expect(f.prop(f.pager, "--ui-action-x")).toBe("84");
});

it("measures the title and body only once the Kit has set the rooms they wrap in", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  // Without its room a title wraps at every character, far taller than the modal.
  const card = f.card.card as unknown as Node;
  Object.defineProperty(f.title, "size", {
    get: () => ({ height: card.properties.has("--ui-modal-title-width") ? 28 : 2000, width: 1 }),
  });
  expect(() => f.card.fit()).not.toThrow();
  const header = Math.max(28 + 2 * CARD_CONTENT.padding, CARD_CLOSE.hit.y + 48 + CARD_CONTENT.gap);
  expect(f.prop(card, "--ui-modal-header-height")).toBe(String(header));
  expect(f.prop(card, "--ui-modal-body-height")).toBe("40");
});

it.each([
  { first: "ada-prose", inkTop: capTop(UI_FONT_FACE, TYPE.body) },
  { first: "ada-detail-quantity", inkTop: 0 },
  { first: "ada-quest-content", inkTop: 0 },
  { first: "ui-standard-button", inkTop: 0 },
])("balances a plain heading against $first inside the card rim", ({ first, inkTop }) => {
  const f = setup([{ role: "primary", width: 96 }]);
  const stack = new Node(f.body.ownerDocument);
  stack.className = "ui-layout-stack";
  const hidden = new Node(f.body.ownerDocument);
  hidden.className = "ada-prose";
  hidden.hidden = true;
  const group = new Node(f.body.ownerDocument);
  group.className = first;
  group.top = CARD_CONTENT.rowGap;
  stack.append(hidden, group);
  f.body.append(stack);
  f.card.fit();

  const titleTop = Number(f.prop(f.card.card, "--ui-modal-title-y"));
  const bodyTop = Number(f.prop(f.card.card, "--ui-modal-body-y"));
  const above = titleTop - CARD_CONTENT.frameBorder;
  const below = bodyTop + group.top + inkTop - titleTop - f.title.size.height;
  expect(Math.abs(above - below)).toBeLessThanOrEqual(1);
  expect(bodyTop).toBeGreaterThanOrEqual(
    CARD_CLOSE.hit.y + CARD_CLOSE.hit.height + CARD_CONTENT.gap,
  );
});

it("uses the footer as the first visible group for a heading-only card", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  f.body.size.height = 0;
  f.card.fit();
  const titleTop = Number(f.prop(f.card.card, "--ui-modal-title-y"));
  const footerTop = Number(f.prop(f.card.card, "--ui-modal-footer-y"));
  expect(titleTop - CARD_CONTENT.frameBorder).toBe(footerTop - titleTop - f.title.size.height);
});

it("uses the highest visible content in parallel columns", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  const columns = new Node(f.body.ownerDocument);
  columns.className = "ui-layout-columns";
  const left = new Node(f.body.ownerDocument);
  left.top = CARD_CONTENT.padding;
  const divider = new Node(f.body.ownerDocument);
  divider.setAttribute("data-card-ink-skip", "");
  const right = new Node(f.body.ownerDocument);
  right.top = CARD_CONTENT.rowGap;
  columns.append(left, divider, right);
  f.body.append(columns);
  f.card.fit();

  const titleTop = Number(f.prop(f.card.card, "--ui-modal-title-y"));
  const bodyTop = Number(f.prop(f.card.card, "--ui-modal-body-y"));
  expect(titleTop - CARD_CONTENT.frameBorder).toBe(bodyTop + right.top - titleTop - 28);
});

it("refits on font loads and lays the title out again at its new height", () => {
  const fonts = new EventTarget();
  const f = setup([{ role: "primary", width: 96 }], undefined, {}, fonts);
  f.card.fit();
  const header = f.prop(f.card.card, "--ui-modal-header-height");
  f.title.size.height = 84;
  fonts.dispatchEvent(new Event("loadingdone"));
  expect(f.prop(f.card.card, "--ui-modal-header-height")).not.toBe(header);
  expect(f.title.dataset.titleOverflow).toBe("3");
});

it("keeps its last layout when the modal is too short for its header and footer", () => {
  const f = setup([{ role: "primary", width: 96 }]);
  f.card.fit();
  const height = f.prop(f.card.card, "--ui-modal-card-height");
  f.modal.clientHeight = 80;
  expect(() => f.card.fit()).not.toThrow();
  expect(f.prop(f.card.card, "--ui-modal-card-height")).toBe(height);
});
