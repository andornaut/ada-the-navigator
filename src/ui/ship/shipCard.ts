import { uniqueBy } from "@andornaut/game-kit/runtime/arrays";
import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";
import type { ActionRoot } from "@andornaut/game-kit/runtime/web/ui/dom/actionRoot";
import {
  createFormRows,
  type FormRowsView,
  type FormRowView,
} from "@andornaut/game-kit/runtime/web/ui/dom/formRow";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";
import {
  type LayoutComponentPorts,
  mountLayout,
} from "@andornaut/game-kit/runtime/web/ui/dom/layoutTree";
import { readFrameAxes } from "@andornaut/game-kit/runtime/web/view/dom/frameAxes";

import { ECONOMY, type UpgradeTrack } from "../../data/economy.ts";
import { GALAXY_COUNT } from "../../data/galaxies.ts";
import type { Labels } from "../../data/labels.ts";
import type { Weapon } from "../../data/types.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { WEAPON_LEVEL_COUNT } from "../../data/weaponCatalog.ts";
import { weaponGlyphPath } from "../../data/weaponGlyphs.ts";
import { type Aboard, fill, type ShipItemFact, weaponName } from "../../model/index.ts";
import { applyAdaControlTheme, createAdaPageDivider } from "../buttonPresentation.ts";
import { compactLevelName } from "../compactLevelName.ts";
import { placeFormRows } from "../formRowPlacement.ts";
import { SHIP_CARD, SHIP_FORM_ROWS, shipFormLayout } from "../layout/index.ts";
import { frameBoxIn, readViewUnit } from "../layoutDom/index.ts";
import { withIconLevel } from "../levelPips.ts";
import { TEXT_TOKENS } from "../modal.ts";
import { spriteIconPath } from "../spriteIconPath.ts";
import { stardustCount } from "../statusPill.ts";
import { type ShipHeadings, shipItemKey, type ShipLayoutSchema, shipTree } from "./shipTree.ts";

export { shipItemKey } from "./shipTree.ts";

// Cargo, Equipment and Weapons occupy three inventory columns.

interface ShipWeapon {
  readonly id: Weapon;
  readonly level: number;
  /** Shots left; null for the weapon without ammunition. */
  readonly ammo: number | null;
}

export interface ShipView {
  readonly aboard: Aboard | null;
  /** Independent model facts; omitted only by legacy component callers. */
  readonly carrying?: readonly ShipItemFact[];
  readonly towing?: ShipItemFact | null;
  /** Canonical held quest identity for cargo details, when one exists. */
  readonly aboardQuestId?: string;
  readonly engine: number;
  readonly holodisks: number;
  /** Ore carried this flight. */
  readonly ore: number;
  /** The ship paint's name. */
  readonly paint: string;
  readonly paintSwatch?: string;
  readonly radar: number;
  readonly shield: number;
  readonly shieldHealth?: {
    readonly capacity: number;
    readonly rechargeDelay: number;
    readonly shield: number;
  };
  readonly stardust: number;
  readonly tractor: number;
  /** Owned weapons in the HUD weapon icons' order. */
  readonly weapons: readonly ShipWeapon[];
}

/** A row's icon: colour art or a glyph masked in cream. */
type ShipIcon =
  | { readonly frames: number; readonly sprite: string }
  | { readonly mask: string }
  | { readonly vector: string };

/** Canonical inventory identities route details without reading player-facing labels. */
export type ShipItem =
  | { readonly kind: "resource"; readonly id: "ore" | "stardust" }
  | { readonly kind: "cargo"; readonly id: string }
  | { readonly kind: "equipment"; readonly id: "paint" | UpgradeTrack }
  | { readonly kind: "weapon"; readonly id: Weapon };

/** One row: its icon, label, and a count or a level, with a weapon's ammunition last. */
export interface ShipRow {
  readonly item: ShipItem;
  /** Live quest identity supplied by the inventory fact, independent of its display label. */
  readonly questId?: string;
  /** Empty status rows have no details action. */
  readonly inert?: boolean;
  readonly icon: ShipIcon;
  readonly label: string;
  /** A hint naming the action of the existing row button. */
  readonly actionLabel?: string;
  readonly count?: string;
  readonly level?: string;
  /** Canonical installed level for the compact name and icon. */
  readonly tier?: number;
  /** A weapon row: its ammunition, empty for the weapon without it. */
  readonly ammo?: string;
}

export interface ShipSections {
  /** Cargo rows. */
  readonly cargo: readonly ShipRow[];
  /** Systems and paint for Equipment, then the independent Weapons list. */
  readonly equipment: readonly [readonly ShipRow[], readonly ShipRow[]];
}

const sprite = (name: string): ShipIcon => ({ frames: 1, sprite: name });
const equipmentIcon = (key: string): ShipIcon => ({ vector: uiIconUrl(`icon-shop-${key}`) });

/** "Carrying: {item}" or "Towing: {craft}", the status pill's label. */
export function aboardLabel(labels: Labels, aboard: Aboard): string {
  return aboard.kind === "towing"
    ? fill(labels.shipTowing, { craft: aboard.name })
    : fill(labels.shipCarrying, { item: aboard.name });
}

/** Rows in alphabetical order of their labels; rows that share a label keep their order. */
const byLabel = (rows: readonly ShipRow[]): ShipRow[] =>
  [...rows].sort((a, b) => a.label.localeCompare(b.label, "en"));

/**
 * The card's sections from player copy, each in alphabetical order. Cargo: Stardust and ore with
 * exact counts, the holodisks, and what Ada carries or tows. Equipment: the engine, shield,
 * tractor beam and radar with their levels and the paint. Weapons: each owned weapon with its
 * level and, apart from the unlimited one, its shots left.
 */
export function shipSections(labels: Labels, view: ShipView): ShipSections {
  const level = (value: number, max: number) => fill(labels.shipLevel, { max, n: value });
  const cargo: ShipRow[] = [
    {
      count: stardustCount(view.stardust),
      icon: sprite("icon-stardust-20"),
      item: { id: "stardust", kind: "resource" },
      label: labels.stardust,
    },
    {
      count: stardustCount(view.ore),
      icon: sprite("icon-ore-20"),
      item: { id: "ore", kind: "resource" },
      label: labels.ore,
    },
    {
      count: fill(labels.shipHolodiskCount, { n: view.holodisks, total: GALAXY_COUNT }),
      icon: sprite("icon-holodisk-20"),
      item: { id: "holodisks", kind: "cargo" },
      label: labels.shipHolodisks,
    },
  ];
  const legacy = view.aboard
    ? {
        id: "aboard",
        name: view.aboard.name,
        ...(view.aboardQuestId ? { questId: view.aboardQuestId } : {}),
      }
    : null;
  const carrying = view.carrying ?? (view.aboard?.kind === "carrying" && legacy ? [legacy] : []);
  const towing =
    view.towing === undefined ? (view.aboard?.kind === "towing" ? legacy : null) : view.towing;
  const carried = uniqueBy(({ id }) => id, carrying);
  // An empty status row is disabled and shows its icon's disabled counterpart.
  const statusIcon = (kind: Aboard["kind"], fact: ShipItemFact | null) => {
    const icon = kind === "towing" ? "icon-tow-20" : "icon-cargo-20";
    return sprite(fact ? icon : `${icon}-disabled`);
  };
  const status = (kind: Aboard["kind"], fact: ShipItemFact | null): ShipRow => ({
    count: fact?.name ?? labels.shipNothing,
    icon: statusIcon(kind, fact),
    item: {
      id: fact?.id === "aboard" ? "aboard" : `${kind}:${fact?.id ?? "empty"}`,
      kind: "cargo",
    },
    label: kind === "towing" ? labels.shipTowingTitle : labels.shipCarryingTitle,
    ...(fact?.questId ? { questId: fact.questId } : {}),
    ...(!fact ? { inert: true } : {}),
  });
  cargo.push(
    ...(carried.length
      ? carried.map((fact) => status("carrying", fact))
      : [status("carrying", null)]),
  );
  cargo.push(status("towing", towing));
  const left: ShipRow[] = [
    {
      icon: equipmentIcon("engine-tuning"),
      item: { id: "engine", kind: "equipment" },
      label: labels.engine,
      level: level(view.engine, ECONOMY.trackPrices.engine.length + 1),
      tier: view.engine,
    },
    {
      icon: equipmentIcon("shield"),
      item: { id: "shield", kind: "equipment" },
      label: labels.shield,
      level: level(view.shield, ECONOMY.trackPrices.shield.length + 1),
      tier: view.shield,
    },
    {
      icon: equipmentIcon("tractor-beam"),
      item: { id: "tractor", kind: "equipment" },
      label: labels.tractorBeam,
      level: level(view.tractor, ECONOMY.trackPrices.tractor.length + 1),
      tier: view.tractor,
    },
    {
      icon: equipmentIcon("radar"),
      item: { id: "radar", kind: "equipment" },
      label: labels.radar,
      level: level(view.radar, ECONOMY.trackPrices.radar.length + 1),
      tier: view.radar,
    },
    {
      actionLabel: labels.shipChangePaint,
      icon: view.paintSwatch ? { vector: view.paintSwatch } : equipmentIcon("ship-paint"),
      item: { id: "paint", kind: "equipment" },
      label: fill(labels.shipPaintName, { paint: view.paint }),
    },
  ];
  const right: ShipRow[] = view.weapons.map((weapon): ShipRow => ({
    ammo: weapon.ammo === null ? "" : stardustCount(weapon.ammo),
    icon: { mask: weaponGlyphPath(weapon.id) },
    item: { id: weapon.id, kind: "weapon" },
    label: weaponName(labels, weapon.id),
    level: level(weapon.level, WEAPON_LEVEL_COUNT),
    tier: weapon.level,
  }));
  return { cargo: byLabel(cargo), equipment: [byLabel(left), byLabel(right)] };
}

export function shipIconNode(icon: ShipIcon): HTMLSpanElement {
  const node = document.createElement("span");
  node.className = "ada-ship-icon";
  node.setAttribute("aria-hidden", "true");
  if ("mask" in icon) {
    node.style.background = TEXT_TOKENS.label;
    node.style.setProperty("-webkit-mask", `url('${icon.mask}') center / 100% 100% no-repeat`);
    node.style.setProperty("mask", `url('${icon.mask}') center / 100% 100% no-repeat`);
  } else if ("vector" in icon) {
    node.style.background = `url('${icon.vector}') 0 var(--ada-ship-swatch-offset, 0px) / 100% 100% no-repeat`;
    node.style.imageRendering = "auto";
  } else {
    node.style.background = `url('${spriteIconPath(icon.sprite)}') 0 0 / ${icon.frames * 100}% 100% no-repeat`;
  }
  return node;
}

// Each inventory row's Kit view, by its element, and each rendered root's three lists in order.
const rowKits = new WeakMap<HTMLElement, FormRowView>();
const shipLists = new WeakMap<HTMLElement, readonly FormRowsView[]>();

// A Kit form row: the icon, the label with any action hint as its note, and a count or a
// weapon's ammunition in the list's shared value column.
function rowPart(
  actions: ActionRoot,
  onItem: (row: ShipRow, origin: HTMLButtonElement) => void,
  initial: ShipRow,
) {
  let row = initial;
  let disposed = false;
  const kit = actions.formRow({
    className: "ada-ship-row",
    getAction: (line) => (disposed || row.inert ? null : { activate: () => onItem(row, line) }),
    getState: () => {
      const value = row.count || row.ammo;
      return {
        availability: { kind: row.inert ? "disabled" : "available" },
        ...(value ? { value } : {}),
      };
    },
    icon: withIconLevel(document, initial.tier, shipIconNode(initial.icon)),
    label: compactLevelName(initial.tier, initial.label),
  });
  const line = kit.element;
  rowKits.set(line, kit);
  const iconCell = line.firstElementChild!;
  const update = (next: ShipRow) => {
    const iconChanged = next.icon !== row.icon || next.tier !== row.tier;
    row = next;
    line.dataset.item = shipItemKey(row.item);
    if (iconChanged) {
      iconCell.replaceChildren(withIconLevel(document, row.tier, shipIconNode(row.icon)));
    }
    kit.setLabel(compactLevelName(row.tier, row.label));
    kit.setNote(row.actionLabel);
    kit.refresh();
    line.tabIndex = row.inert ? -1 : 0;
    // The note and the value are the row's description; the name is its full label and level.
    line.setAttribute("aria-label", [row.label, row.level].filter(Boolean).join(", "));
    if (row.tier === undefined) {
      delete line.dataset.level;
    } else {
      line.dataset.level = String(row.tier);
    }
  };
  update(initial);
  return {
    dispose() {
      disposed = true;
      rowKits.delete(line);
      kit.dispose();
    },
    element: line,
    slots: {},
    update,
  };
}

const sectionLayouts = new WeakMap<HTMLElement, ReturnType<typeof mountLayout<ShipLayoutSchema>>>();

/** Release retained row callbacks before a view replaces or disposes these sections. */
export function disposeShipSections(root: HTMLElement): void {
  sectionLayouts.get(root)?.dispose();
  sectionLayouts.delete(root);
  shipLists.delete(root);
}

/** The value column in whole units: the widest value, leaving the icon and its gap their room. */
function valueTrack(unit: number, list: FormRowsView, kits: readonly FormRowView[]): number {
  const room = Math.floor(
    layoutBorderBoxSize(list.element).width / unit -
      SHIP_CARD.icon -
      (SHIP_FORM_ROWS.iconTextGap ?? 0) -
      SHIP_FORM_ROWS.columnGap,
  );
  const widest = Math.max(
    0,
    ...kits.map(({ value }) => {
      const previous = value.style.width;
      value.style.width = "max-content";
      const width = layoutBorderBoxSize(value).width / unit;
      value.style.width = previous;
      return width;
    }),
  );
  return clampFromMinimum(1, room, Math.ceil(widest - 1e-6));
}

/**
 * Places the rendered inventory lists as the Settings lists are placed: one Kit-fitted row gap for
 * all three, FORM_ROW_SPACING.rowGap between neighbouring rows' paint, or the largest whole gap
 * with which every list fits `room` logical px of the card's body.
 */
export function fitShipRows(root: HTMLElement, room: number | undefined): void {
  const lists = shipLists.get(root);
  const measure = lists && root.ownerDocument.createElement("canvas").getContext?.("2d");
  if (!lists || !measure) {
    return;
  }
  const unit = readViewUnit(root);
  const axes = readFrameAxes(root.ownerDocument);
  const host = root.parentElement ?? root;
  const listTop = Math.max(...lists.map(({ element }) => frameBoxIn(axes, host, element).y));
  placeFormRows(
    {
      arrangement: "separate",
      measure,
      room: room === undefined ? Infinity : room * unit - listTop,
      unit,
    },
    lists.map((list) => {
      const kits = [...list.element.children].flatMap((element) => {
        const kit = rowKits.get(element as HTMLElement);
        return kit ? [kit] : [];
      });
      return {
        layout: shipFormLayout(valueTrack(unit, list, kits)),
        list,
        rows: kits.map((kit) => ({ kit })),
      };
    }),
  );
}

/** Three inventory columns composed by the published renderer from the shared Ship tree. */
export function renderShipSections(
  actions: ActionRoot,
  headings: ShipHeadings,
  sections: ShipSections,
  onItem: (row: ShipRow, origin: HTMLButtonElement) => void = () => undefined,
): HTMLDivElement {
  const host = document.createElement("div");
  const lists: FormRowsView[] = [];
  const components: LayoutComponentPorts<ShipLayoutSchema> = {
    inventoryColumn: {
      create(initial) {
        const section = document.createElement("section");
        section.className = "ada-ship-section";
        section.setAttribute("data-card-contents", "");
        const heading = document.createElement("h3");
        const list = createFormRows(document, SHIP_FORM_ROWS, { className: "ada-ship-grid" });
        lists.push(list);
        const grid = list.element;
        section.append(heading, grid);
        const update = (next: ShipLayoutSchema["inventoryColumn"]["props"]) => {
          section.dataset.section = next.id;
          section.setAttribute("aria-label", next.heading);
          heading.textContent = next.heading;
        };
        update(initial);
        return { dispose() {}, element: section, slots: { rows: grid }, update };
      },
      slots: ["rows"],
    },
    inventoryRow: { create: (row) => rowPart(actions, onItem, row), slots: [] },
    pageDivider: {
      create() {
        return { dispose() {}, element: createAdaPageDivider(document), slots: {}, update() {} };
      },
      slots: [],
    },
  };
  const layout = mountLayout({ components, host }, shipTree(headings, sections));
  const root = host.firstElementChild as HTMLDivElement;
  root.classList.add("ada-ship-sections");
  applyAdaControlTheme(root);
  actions.assertBound(root);
  sectionLayouts.set(root, layout);
  shipLists.set(root, lists);
  return root;
}
