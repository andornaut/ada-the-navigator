import { afterEach, describe, expect, it, vi } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { fixtureActionRoot } from "../actions/actionRoot.fixture.ts";
import { adaActions } from "../actions/index.ts";
import {
  disposeShipSections,
  renderShipSections,
  type ShipItem,
  shipItemKey,
  shipSections,
  type ShipView,
} from "./shipCard.ts";

const LABELS = CONTENT.labels;

const VIEW: ShipView = {
  aboard: null,
  engine: 2,
  holodisks: 3,
  ore: 12_500,
  paint: "Sky blue paint",
  radar: 2,
  shield: 1,
  stardust: 1_234_567,
  tractor: 3,
  weapons: [
    { ammo: null, id: "laser", level: 2 },
    { ammo: 42, id: "rapidMissile", level: 1 },
  ],
};

const aboardRow = (item: ShipItem) => /^cargo:(?:carrying|towing):/u.test(shipItemKey(item));
const labels = (rows: readonly { readonly label: string }[]) => rows.map(({ label }) => label);

describe("Ship card", () => {
  it("lists every Cargo row in label order with exact grouped counts", () => {
    const { cargo } = shipSections(LABELS, VIEW);
    expect(labels(cargo)).toEqual(["Carrying", "Holodisks", "Ore", "Stardust", "Towing"]);
    expect(cargo.map((row) => row.count)).toEqual([
      "Nothing",
      "3 of 6",
      "12,500",
      "1,234,567",
      "Nothing",
    ]);
    expect(cargo.map((row) => row.icon)).toEqual([
      { frames: 1, sprite: "icon-cargo-20-disabled" },
      { frames: 1, sprite: "icon-holodisk-20" },
      { frames: 1, sprite: "icon-ore-20" },
      { frames: 1, sprite: "icon-stardust-20" },
      { frames: 1, sprite: "icon-tow-20-disabled" },
    ]);
  });

  it("lists simultaneous distinct cargo identities and towing with exact live quest links", () => {
    const view = {
      ...VIEW,
      aboard: { kind: "towing" as const, name: "Legacy tow" },
      carrying: [
        { id: "story-item:1:map", name: "Supplies", questId: "story:1:held" },
        { id: "job:1:delivery", name: "Supplies", questId: "job:1:delivery" },
        { id: "story-item:1:map", name: "Duplicate", questId: "not-used" },
      ],
      towing: { id: "job:1:rescue", name: "Sleepy Tug", questId: "job:1:rescue" },
    };
    const before = structuredClone(view);
    const rows = shipSections(LABELS, view).cargo.filter(({ item }) => aboardRow(item));
    expect(rows.map(({ count, label }) => [label, count])).toEqual([
      ["Carrying", "Supplies"],
      ["Carrying", "Supplies"],
      ["Towing", "Sleepy Tug"],
    ]);
    expect(rows.map(({ item }) => shipItemKey(item))).toEqual([
      "cargo:carrying:story-item:1:map",
      "cargo:carrying:job:1:delivery",
      "cargo:towing:job:1:rescue",
    ]);
    expect(rows.map(({ questId }) => questId)).toEqual([
      "story:1:held",
      "job:1:delivery",
      "job:1:rescue",
    ]);
    expect(view).toEqual(before);
  });

  it("uses independent empty facts rather than the HUD fallback priority", () => {
    const rows = shipSections(LABELS, {
      ...VIEW,
      aboard: { kind: "carrying", name: "HUD only" },
      carrying: [],
      towing: null,
    }).cargo.filter(({ item }) => aboardRow(item));
    expect(rows.map(({ count, label }) => [label, count])).toEqual([
      ["Carrying", "Nothing"],
      ["Towing", "Nothing"],
    ]);
    expect(rows.map(({ item }) => shipItemKey(item))).toEqual([
      "cargo:carrying:empty",
      "cargo:towing:empty",
    ]);
    expect(rows.every((row) => row.inert === true && row.questId === undefined)).toBe(true);
  });
});

// Only the element members used by the Ship renderer; geometry is checked in browser captures.
class ShipElement extends EventTarget {
  parentElement: ShipElement | null = null;
  attached = false;
  get isConnected(): boolean {
    return this.parentElement?.isConnected ?? this.attached;
  }
  readonly tag: string;
  constructor(tag = "div") {
    super();
    this.tag = tag;
  }
  matches(selector: string): boolean {
    return selector === ":disabled"
      ? Boolean((this as unknown as HTMLButtonElement).disabled)
      : this.tag === "button" ||
          this.attributes.has("data-action") ||
          this.attributes.get("role") === "button";
  }
  querySelectorAll(selector: string): ShipElement[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  get ownerDocument() {
    return document;
  }
  get outerHTML(): string {
    return `<${this.tag}>`;
  }
  closest(): ShipElement | null {
    return this.parentElement?.closest() ?? null;
  }
  contains(target: unknown): boolean {
    return (
      target === this ||
      (target instanceof ShipElement &&
        Boolean(target.parentElement) &&
        this.contains(target.parentElement))
    );
  }
  readonly classList = { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() };
  id = "";
  hidden = false;
  get parentNode() {
    return this.parentElement;
  }
  get firstElementChild(): ShipElement | null {
    return this.children[0] ?? null;
  }
  get nextSibling(): ShipElement | null {
    const siblings = this.parentElement?.children;
    return siblings?.[siblings.indexOf(this) + 1] ?? null;
  }
  remove() {
    if (this.parentElement) {
      const siblings = this.parentElement.children;
      siblings.splice(siblings.indexOf(this), 1);
      this.parentElement = null;
    }
  }
  insertBefore(node: ShipElement, before: ShipElement | null) {
    node.remove();
    node.parentElement = this;
    const index = before ? this.children.indexOf(before) : this.children.length;
    this.children.splice(index, 0, node);
    return node;
  }
  replaceChildren(...nodes: ShipElement[]) {
    for (const child of [...this.children]) {
      child.remove();
    }
    this.append(...nodes);
  }
  removeAttribute(name: string) {
    this.attributes.delete(name);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  toggleAttribute(name: string, enabled: boolean): void {
    if (enabled) {
      this.setAttribute(name, "");
    } else {
      this.removeAttribute(name);
    }
  }
  children: ShipElement[] = [];
  className = "";
  dataset: Record<string, string> = {};
  style = {
    background: "",
    getPropertyValue: () => "",
    removeProperty: vi.fn(),
    setProperty: vi.fn(),
  };
  textContent = "";
  append(...nodes: ShipElement[]): void {
    for (const node of nodes) {
      this.insertBefore(node, null);
    }
  }
  readonly attributes = new Map<string, string>();
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
}

// The connected action root a Ship card's sections mount under.
function shipRoot(): ShipElement {
  const host = new ShipElement();
  host.attached = true;
  return fixtureActionRoot(host);
}

const shipActions = (host: ShipElement) => adaActions(host as unknown as HTMLElement);

function rendered(sections: ReturnType<typeof shipSections>): ShipElement {
  vi.stubGlobal("document", {
    createElement: (tag: string) => new ShipElement(tag),
    createElementNS: () => new ShipElement(),
    defaultView: {
      HTMLElement: ShipElement,
      Node: ShipElement,
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      getComputedStyle: () => ({ getPropertyValue: () => "1" }),
      setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
    },
  });
  return renderShipSections(
    shipActions(shipRoot()),
    { ammo: LABELS.ammo, cargo: "Cargo", equipment: "Equipment", weapons: LABELS.shopWeapons },
    sections,
  ) as unknown as ShipElement;
}

// A Kit form row's label, then its value: [icon, text (label, note), value (state)].
const rowText = (row: ShipElement) =>
  [row.children[1]!.children[0]!, row.children[2]!.children.at(-1)!]
    .map((part) => part.textContent)
    .filter(Boolean);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Ship sections rendering", () => {
  it("renders the swatch and the complete hint in the same accessible paint button", () => {
    const swatch = "/material/obsidian.svg";
    const root = rendered(
      shipSections(LABELS, { ...VIEW, paint: "Obsidian paint", paintSwatch: swatch }),
    );
    const rows = root.children[2]!.children[1]!.children;
    const paints = rows.filter(({ dataset }) => dataset.item === "equipment:paint");
    expect(paints).toHaveLength(1);
    const paint = paints[0]!;
    expect(paint.attributes.get("aria-label")).toBe("Obsidian paint");
    expect(rowText(paint)).toEqual(["Obsidian paint"]);
    // The hint is the row's note, describing the same button.
    const note = paint.children[1]!.children[1]!;
    expect(note.textContent).toBe("(Click to change)");
    expect(paint.attributes.get("aria-describedby")).toBe(note.id);
    const icon = paint.children[0]!.children[0]!;
    expect(icon.style.background).toContain(swatch);
    expect(icon.attributes.get("aria-hidden")).toBe("true");
  });

  it.each([1, 4])(
    "shows compact level %s names, full accessible levels and separate ammunition",
    (level) => {
      const root = rendered(
        shipSections(LABELS, {
          ...VIEW,
          engine: level,
          radar: level,
          shield: level,
          tractor: level,
          weapons: [{ ammo: 42, id: "rapidMissile", level }],
        }),
      );
      const equipment = root.children[2]!.children[1]!.children.filter(
        ({ dataset }) => dataset.item !== "equipment:paint",
      );
      const weapon = root.children[4]!.children[1]!.children[0]!;
      const suffix = level === 1 ? "" : ` [${level}]`;
      expect(equipment.map((row) => rowText(row)[0])).toEqual([
        `Engine${suffix}`,
        `${LABELS.radar}${suffix}`,
        `${LABELS.shield}${suffix}`,
        `${LABELS.tractorBeam}${suffix}`,
      ]);
      expect(rowText(weapon)).toEqual([`Rapid Missile${suffix}`, "42"]);
      for (const row of [...equipment, weapon]) {
        expect(row.attributes.get("aria-label")).toContain(`Level ${level} of 4`);
        expect(row.dataset.level).toBe(String(level));
        expect(rowText(row).join(" ")).not.toMatch(/Level|LVL|of 4/);
      }
    },
  );
});

it.each([0, 9999])(
  "shows a finite weapon's %s ammunition as a grouped number without a suffix",
  (ammo) => {
    const section = shipSections(LABELS, {
      ...VIEW,
      weapons: [{ ammo, id: "rapidMissile", level: 1 }],
    });
    expect(section.equipment[1][0]!.ammo).toBe(new Intl.NumberFormat("en-US").format(ammo));
  },
);

it("keeps canonical detail identities when display labels collide or change", () => {
  const rows = shipSections(
    { ...LABELS, engine: "Same", ore: "Same", stardust: "Same" },
    { ...VIEW, weapons: VIEW.weapons.toReversed() },
  );
  expect(rows.cargo.slice(2, 4).map(({ item }) => shipItemKey(item))).toEqual([
    "resource:stardust",
    "resource:ore",
  ]);
  expect(rows.equipment[0].map(({ item }) => shipItemKey(item))).toEqual([
    "equipment:radar",
    "equipment:engine",
    "equipment:shield",
    "equipment:paint",
    "equipment:tractor",
  ]);
  expect(rows.equipment[1].map(({ item }) => shipItemKey(item))).toEqual(
    VIEW.weapons.map(({ id }) => `weapon:${id}`),
  );
  expect(rows.cargo.every(({ tier }) => tier === undefined)).toBe(true);
  expect(rows.equipment[0][3]!.tier).toBeUndefined();
});

it("routes clickable inventory identities without reading labels", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) => new ShipElement(tag),
    createElementNS: () => new ShipElement(),
    defaultView: {
      HTMLElement: ShipElement,
      Node: ShipElement,
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      getComputedStyle: () => ({ getPropertyValue: () => "1" }),
      setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
    },
  });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const onItem = vi.fn();
  const sections = shipSections(LABELS, VIEW);
  const host = shipRoot();
  const root = renderShipSections(
    shipActions(host),
    { ammo: "Ammo", cargo: "Cargo", equipment: "Equipment", weapons: "Weapons" },
    sections,
    onItem,
  ) as unknown as ShipElement;
  host.append(root);
  const row = root.children[4]!.children[1]!.children[0]!;
  // A Kit form row: the icon cell, the text and the value.
  expect(row.children).toHaveLength(3);
  expect(row.attributes.get("aria-label")).toContain("Laser");
  const iconOf = (item: ShipElement) => item.children[0]!.children[0]!;
  expect(iconOf(row).children[1]?.children).toHaveLength(2);
  const baseWeapon = root.children[4]!.children[1]!.children[1]!;
  expect(iconOf(baseWeapon).className).toBe("ada-ship-icon");
  expect(iconOf(baseWeapon).children).toHaveLength(0);
  const equipment = root.children[2]!.children[1]!.children;
  expect(equipment.map((item) => iconOf(item).children[1]?.children.length ?? 0)).toEqual([
    2, 2, 0, 0, 3,
  ]);
  const click = () => row.dispatchEvent(new Event("click", { cancelable: true }));
  click();
  expect(onItem).toHaveBeenCalledExactlyOnceWith(sections.equipment[1][0], row);
  expect(onItem.mock.calls[0]?.[0]).toBe(sections.equipment[1][0]);
  const paint = equipment[3]!;
  const hold = adaActions(root as unknown as HTMLElement).resolveHold(paint);
  expect(hold?.available()).toBe(true);
  hold!.activate();
  expect(onItem).toHaveBeenLastCalledWith(
    expect.objectContaining({ item: { id: "paint", kind: "equipment" } }),
    paint,
  );
  disposeShipSections(root as unknown as HTMLElement);
  click();
  expect(hold?.available() ?? false).toBe(false);
  hold!.activate();
  expect(onItem).toHaveBeenCalledTimes(2);
});

it("keeps both empty status rows inert for click and registered hold activation", () => {
  vi.stubGlobal("document", {
    createElement: (tag: string) => new ShipElement(tag),
    createElementNS: () => new ShipElement(),
    defaultView: {
      HTMLElement: ShipElement,
      Node: ShipElement,
      clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
      getComputedStyle: () => ({ getPropertyValue: () => "1" }),
      setTimeout: (fn: () => void, delay: number) => setTimeout(fn, delay),
    },
  });
  vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "1" }));
  const onItem = vi.fn();
  const host = shipRoot();
  const root = renderShipSections(
    shipActions(host),
    { ammo: "Ammo", cargo: "Cargo", equipment: "Equipment", weapons: "Weapons" },
    shipSections(LABELS, { ...VIEW, carrying: [], towing: null }),
    onItem,
  ) as unknown as ShipElement;
  host.append(root);
  const cargo = root.children[0]!.children[1]!.children;
  const rows = [cargo[0]!, cargo.at(-1)!];
  for (const row of rows) {
    expect((row as unknown as HTMLButtonElement).disabled).toBe(true);
    expect((row as unknown as HTMLButtonElement).tabIndex).toBe(-1);
    row.dispatchEvent(new Event("click"));
    adaActions(root as unknown as HTMLElement)
      .resolveHold(row)
      ?.activate();
  }
  expect(onItem).not.toHaveBeenCalled();
  disposeShipSections(root as unknown as HTMLElement);
});

it("audits completed detached Ship rows and rejects a missing semantic binding", () => {
  rendered(shipSections(LABELS, VIEW));
  const actions = shipActions(shipRoot());
  const formRow = actions.formRow.bind(actions);
  // The first row keeps its element but loses its binding.
  const bind = vi.spyOn(actions, "formRow").mockImplementationOnce((options) => {
    const view = formRow(options);
    view.dispose();
    return view;
  });
  expect(() =>
    renderShipSections(
      actions,
      { ammo: "Ammo", cargo: "Cargo", equipment: "Equipment", weapons: "Weapons" },
      shipSections(LABELS, VIEW),
    ),
  ).toThrow("has no action binding");
  expect(bind).toHaveBeenCalled();
});
