import { fillNamesWith } from "@andornaut/game-kit/runtime/lines";
import { clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";

import {
  type EconomyCatalog,
  unlockedWeapons,
  upgradeLevelCap,
  type UpgradeTrack,
  type UpgradeWeapon,
} from "../data/economy.ts";
import { ROUTE_POSITION, type RoutePosition } from "../data/galaxies.ts";
import type { LabelKey, Labels } from "../data/labels.ts";
import type { Weapon } from "../data/types.ts";
import { hashUnit } from "../lib/index.ts";
import {
  readStationStockEntry,
  setStationStockEntry,
  STATION_RESTOCK_SECONDS,
  type StationOffer,
  type StationRestockVisit,
  stationShopSeed,
  type StationStockCategory,
  type StationStockEntry,
  type StationStockSlot,
} from "./stations/commerce/index.ts";
import type { EconomyState } from "./types.ts";
import { addPacks, addWeaponGrant } from "./weapons.ts";

export type ShopItem =
  | { kind: "weapon"; weapon: UpgradeWeapon }
  | { kind: "weaponUpgrade"; weapon: Weapon }
  /** One pack of an owned upgrade weapon's ammunition. */
  | { kind: "ammo"; weapon: UpgradeWeapon }
  | { kind: "track"; track: UpgradeTrack }
  | { kind: "paint"; scheme: string }
  /** The galaxy's holodisk in the mining hub's shop (gameplay/economy.md). */
  | { kind: "holodisk" };
export const SHIP_TRACKS: readonly UpgradeTrack[] = ["shield", "engine", "tractor", "radar"];

export interface ShopRow {
  /** Visible stock that cannot be bought until this weapon is owned. */
  requiresWeapon?: UpgradeWeapon;
  item: ShopItem;
  /** Owned weapons and paints, and fully upgraded tracks, are no longer for sale. */
  owned: boolean;
  /** Ammunition already at capacity: the pack stays listed, greyed, and a purchase refuses. */
  full?: true;
  /** The next purchase's price, or null when not for sale. */
  price: number | null;
  /** The item and offered level frozen by a purchase at this station. */
  purchased?: true;
  /** Current level (from 1) and level count for leveled items; null otherwise. */
  level: { current: number; max: number } | null;
}

export type PurchaseRequest =
  | { kind: "confirm"; price: number; left: number }
  | { kind: "refused"; reason: "cantAfford" | "notForSale" };
export type PurchaseResult =
  { kind: "bought"; price: number } | { kind: "refused"; reason: "cantAfford" | "notForSale" };

function prices(catalog: EconomyCatalog, item: ShopItem): readonly number[] | null {
  switch (item.kind) {
    case "weaponUpgrade":
      return catalog.weaponUpgradePrices[item.weapon];
    case "track":
      return catalog.trackPrices[item.track];
    default:
      return null;
  }
}

/** The current level, from 1 (the base) to the level count. */
function level(economy: EconomyState, item: ShopItem): number {
  switch (item.kind) {
    case "weaponUpgrade":
      return economy.levels.weapons[item.weapon];
    case "track":
      return economy.levels[item.track];
    default:
      return 1;
  }
}

function weaponOwned(economy: EconomyState, weapon: Weapon): boolean {
  return weapon === "laser" || economy.ownedWeapons.includes(weapon);
}

export function shopRow(
  catalog: EconomyCatalog,
  economy: EconomyState,
  item: ShopItem,
  position: RoutePosition = 1,
): ShopRow {
  const table = prices(catalog, item);
  if (table) {
    // Level 1 is the base; the table prices levels 2 and up.
    const current = level(economy, item);
    const max = clampFromMinimum(current, upgradeLevelCap(position), table.length + 1);
    const maxed = current >= max;
    const forSale = item.kind !== "weaponUpgrade" || weaponOwned(economy, item.weapon);
    return {
      item,
      level: { current, max },
      owned: maxed,
      price: maxed || !forSale ? null : table[current - 1]!,
    };
  }
  if (item.kind === "weapon") {
    const owned = economy.ownedWeapons.includes(item.weapon);
    return {
      item,
      level: null,
      owned,
      price: owned ? null : catalog.weaponPrices[item.weapon],
    };
  }
  if (item.kind === "ammo") {
    // Only an owned weapon's ammunition is for sale, and it never sells out.
    const owned = economy.ownedWeapons.includes(item.weapon);
    return {
      item,
      level: null,
      owned: false,
      price: owned ? catalog.ammo.packPrice[item.weapon] : null,
      ...(economy.ammo[item.weapon] >= catalog.ammo.capacity ? { full: true as const } : {}),
    };
  }
  if (item.kind === "paint") {
    const scheme = catalog.paints[item.scheme];
    const owned = economy.paints.includes(item.scheme) || item.scheme === catalog.defaultPaint;
    const purchased = catalog.paintOrder.filter(
      (id) => id !== catalog.defaultPaint && economy.paints.includes(id),
    ).length;
    return {
      item,
      level: null,
      owned,
      price: owned || !scheme ? null : (catalog.paintPrices[purchased] ?? null),
    };
  }
  return { item, level: null, owned: false, price: null };
}

export type ShopRowState = "forSale" | "unaffordable" | "owned";

/**
 * How a row shows: for sale, owned, or greyed out while Ada cannot buy it.
 */
export function shopRowState(stardust: number, row: ShopRow): ShopRowState {
  if (row.purchased) {
    return "owned";
  }
  if (row.requiresWeapon || row.full) {
    return "unaffordable";
  }
  if (row.owned || row.price === null) {
    return "owned";
  }
  return row.price <= stardust ? "forSale" : "unaffordable";
}

/** An item of Gear: a weapon stands for itself and its later levels. */
export type GearOffer = Exclude<StationOffer, { kind: "ammo" }>;
type UpgradeOffer = Exclude<GearOffer, { kind: "paint" }>;

/**
 * The weapons and equipment that the galaxy at route `position` sells and drops
 * (gameplay/economy.md "Shop stock"). Its shops sell one paint besides.
 */
function upgradeBasket(position: RoutePosition): UpgradeOffer[] {
  return [
    { kind: "weaponUpgrade", weapon: "laser" },
    ...unlockedWeapons(position).map((weapon) => ({ kind: "weapon", weapon }) as const),
    ...SHIP_TRACKS.map((track) => ({ kind: "track", track }) as const),
  ];
}

/** The galaxy's weapons and equipment with a step left for Ada, each as her next one. */
export function upgradesLeft(
  catalog: EconomyCatalog,
  economy: EconomyState,
  position: RoutePosition,
): UpgradeOffer[] {
  return upgradeBasket(position)
    .map((item) => currentOffer(economy, item))
    .filter((item) => shopRow(catalog, economy, item, position).price !== null);
}

/** Whether the galaxy at route `position` ever sells an item. */
export function onSale(position: RoutePosition, item: StationOffer): boolean {
  switch (item.kind) {
    case "ammo":
      return unlockedWeapons(position).includes(item.weapon);
    case "paint":
      return true;
    default:
      return upgradeBasket(position).some((offer) => offerIdentity(offer) === offerIdentity(item));
  }
}

export interface StationStock {
  readonly ammo: readonly UpgradeWeapon[];
  readonly gear: readonly GearOffer[];
}

/**
 * Chosen so that the ordinary stations inside each galaxy's charting circle stock its whole basket
 * between them.
 */
const GEAR_SEED = 220;

const paidPaints = (catalog: EconomyCatalog) =>
  catalog.paintOrder.filter((scheme) => scheme !== catalog.defaultPaint);

/**
 * The galaxy's whole basket in a stable random order for `key`, each order equally likely: its
 * weapons and equipment, and one paint in a random one of `schemes`, if there is any.
 */
function gearDraw(position: RoutePosition, schemes: readonly string[], key: string): GearOffer[] {
  const scheme = schemes[Math.floor(schemes.length * hashUnit(GEAR_SEED, key, "colour"))];
  const rank = (item: GearOffer) => hashUnit(GEAR_SEED, key, offerIdentity(item));
  return [
    ...upgradeBasket(position),
    ...(scheme === undefined ? [] : [{ kind: "paint", scheme } as const]),
  ].sort((a, b) => rank(a) - rank(b));
}

/** Two to four of the unlocked weapons, or all of them if fewer, by position and station. */
function ammoStock(position: RoutePosition, stationId: string): UpgradeWeapon[] {
  const weapons = unlockedWeapons(position);
  const seed = stationShopSeed(`${stationId}:ammo`);
  return Array.from(
    { length: Math.min(2 + (seed % 3), weapons.length) },
    (_, index) => weapons[(position - 1 + (seed >>> 2) + index) % weapons.length]!,
  );
}

/**
 * What a station stocks before any purchase, whatever Ada owns: two to four basket items, each
 * count equally likely, and its ammunition.
 */
export function stationStock(
  catalog: EconomyCatalog,
  position: RoutePosition,
  stationId: string,
): StationStock {
  const key = `${position}:${stationId}`;
  const count = 2 + Math.floor(3 * hashUnit(GEAR_SEED, key, "count"));
  return {
    ammo: ammoStock(position, stationId),
    gear: gearDraw(position, paidPaints(catalog), key).slice(0, count),
  };
}

function currentOffer<Offer extends StationOffer>(
  economy: EconomyState,
  item: Offer,
): Offer | Extract<ShopItem, { kind: "weaponUpgrade" }> {
  return item.kind === "weapon" && weaponOwned(economy, item.weapon)
    ? { kind: "weaponUpgrade", weapon: item.weapon }
    : item;
}

function stockOffers(stock: StationStock, category: StationStockCategory): readonly StationOffer[] {
  return category === "ammo" ? stock.ammo.map((weapon) => ({ kind: "ammo", weapon })) : stock.gear;
}

/** The basket item an offer stands for, whatever its level or colour. */
function offerIdentity(item: StationOffer): string {
  switch (item.kind) {
    case "weapon":
    case "weaponUpgrade":
      return `weapon:${item.weapon}`;
    case "ammo":
      return `ammo:${item.weapon}`;
    case "track":
      return `track:${item.track}`;
    default:
      return "paint";
  }
}

function stockEntries(
  stock: StationStock,
  category: StationStockCategory,
  visit?: StationRestockVisit,
) {
  return stockOffers(stock, category).map((item, index) => {
    const slot: StationStockSlot = `${category}:${index}`;
    const stored = visit && readStationStockEntry(visit, slot);
    // Ammunition never sells out, so its slot keeps no purchase.
    const entry: StationStockEntry =
      stored?.item.kind === "ammo" ? { item: stored.item } : (stored ?? { item });
    return { entry, slot };
  });
}

export function stationShopRows(
  catalog: EconomyCatalog,
  economy: EconomyState,
  stock: StationStock,
  category: StationStockCategory,
  visit?: StationRestockVisit,
  position: RoutePosition = visit ? ROUTE_POSITION[visit.galaxy] : 1,
): ShopRow[] {
  return stockEntries(stock, category, visit).map(({ entry: { item, purchased } }) => {
    if (purchased) {
      return {
        item,
        level: purchased.level,
        owned: true,
        price: null,
        purchased: true,
      };
    }
    const row = shopRow(catalog, economy, currentOffer(economy, item), position);
    return item.kind === "ammo" && !weaponOwned(economy, item.weapon)
      ? { ...row, requiresWeapon: item.weapon }
      : row;
  });
}

/**
 * On docking, replaces each bought Gear slot whose restock time has passed with a random basket
 * item that Ada can buy and the shop does not show. The item just bought returns only when nothing
 * else is left. The purchase seeds the draw.
 */
export function restockStationShop(
  catalog: EconomyCatalog,
  economy: EconomyState,
  position: RoutePosition,
  stock: StationStock,
  visit: StationRestockVisit,
): void {
  const entries = stockEntries(stock, "gear", visit);
  const displayed = new Set(entries.map(({ entry }) => offerIdentity(entry.item)));
  for (const { entry, slot } of entries) {
    const { item: bought, purchased } = entry;
    if (!purchased || purchased.availableAfter > visit.state.flightSeconds) {
      continue;
    }
    const order = gearDraw(
      position,
      paidPaints(catalog).filter((scheme) => !economy.paints.includes(scheme)),
      `${position}:${visit.stationId}:${slot}:${offerIdentity(bought)}:${purchased.availableAfter}`,
    )
      .map((item) => currentOffer(economy, item))
      .filter((item) => shopRow(catalog, economy, item, position).price !== null);
    const replacement =
      order.find((item) => !displayed.has(offerIdentity(item))) ??
      order.find((item) => offerIdentity(item) === offerIdentity(bought));
    if (replacement) {
      displayed.delete(offerIdentity(bought));
      displayed.add(offerIdentity(replacement));
      setStationStockEntry(visit, slot, { item: replacement });
    }
  }
}

export function stationStocks(
  stock: StationStock,
  item: ShopItem,
  visit?: StationRestockVisit,
): boolean {
  if (item.kind === "holodisk") {
    return false;
  }
  return findStockSlot(stock, item, visit) !== undefined;
}

function findStockSlot(stock: StationStock, item: StationOffer, visit?: StationRestockVisit) {
  return stockEntries(stock, item.kind === "ammo" ? "ammo" : "gear", visit).find(
    ({ entry }) =>
      offerIdentity(entry.item) === offerIdentity(item) &&
      (item.kind !== "paint" || (entry.item.kind === "paint" && entry.item.scheme === item.scheme)),
  );
}

export interface StationShopVisit extends StationRestockVisit {
  stock: StationStock;
}

function purchaseSlot(economy: EconomyState, item: ShopItem, visit: StationShopVisit) {
  if (item.kind === "holodisk") {
    return undefined;
  }
  const stocked = findStockSlot(visit.stock, item, visit);
  return stocked &&
    !stocked.entry.purchased &&
    currentOffer(economy, stocked.entry.item).kind === item.kind
    ? stocked.slot
    : undefined;
}

/** A confirm with the balance left after, or the reason the purchase cannot proceed. */
export function requestPurchase(
  catalog: EconomyCatalog,
  economy: EconomyState,
  item: ShopItem,
  visit?: StationShopVisit,
  position: RoutePosition = visit ? ROUTE_POSITION[visit.galaxy] : 1,
): PurchaseRequest {
  if (visit && purchaseSlot(economy, item, visit) === undefined) {
    return { kind: "refused", reason: "notForSale" };
  }
  if (item.kind === "ammo" && economy.ammo[item.weapon] >= catalog.ammo.capacity) {
    return { kind: "refused", reason: "notForSale" };
  }
  const { price } = shopRow(catalog, economy, item, position);
  if (price === null) {
    return { kind: "refused", reason: "notForSale" };
  }
  if (price > economy.stardust) {
    return { kind: "refused", reason: "cantAfford" };
  }
  return { kind: "confirm", left: economy.stardust - price, price };
}

/** Buys from the economy as it is now, so a change since the confirm opened refuses it. */
export function buy(
  catalog: EconomyCatalog,
  item: ShopItem,
  economy: EconomyState,
  visit?: StationShopVisit,
): PurchaseResult {
  const request = requestPurchase(catalog, economy, item, visit);
  if (request.kind === "refused") {
    return request;
  }
  const slot = visit && purchaseSlot(economy, item, visit);
  economy.stardust -= request.price;
  switch (item.kind) {
    case "weapon":
      economy.ownedWeapons.push(item.weapon);
      // A new weapon includes its starting ammo, on top of any ammunition kept from before.
      addWeaponGrant(catalog, item.weapon, economy.ammo);
      break;
    case "ammo":
      addPacks(catalog, item.weapon, 1, economy.ammo);
      break;
    case "weaponUpgrade":
      economy.levels.weapons[item.weapon]++;
      break;
    case "track":
      economy.levels[item.track]++;
      break;
    case "paint":
      economy.paints.push(item.scheme);
      economy.paint = item.scheme;
      break;
  }
  if (visit && slot !== undefined && item.kind !== "holodisk" && item.kind !== "ammo") {
    setStationStockEntry(visit, slot, {
      item,
      purchased: {
        availableAfter: visit.state.flightSeconds + STATION_RESTOCK_SECONDS,
        level: shopRow(catalog, economy, item, ROUTE_POSITION[visit.galaxy]).level,
      },
    });
  }
  return { kind: "bought", price: request.price };
}

/** Applies an owned paint scheme; refuses one Ada does not own. */
export function selectPaint(
  catalog: EconomyCatalog,
  scheme: string,
  economy: EconomyState,
): boolean {
  if (scheme !== catalog.defaultPaint && !economy.paints.includes(scheme)) {
    return false;
  }
  economy.paint = scheme;
  return true;
}

/** Fills `{name}` placeholders in a player string. */
export function fill(template: string, values: Readonly<Record<string, string | number>>): string {
  return fillNamesWith(
    (key) => (Object.hasOwn(values, key) ? String(values[key]) : undefined),
    template,
  );
}

const WEAPON_LABELS: Readonly<Record<Weapon, LabelKey>> = {
  heavyMissile: "weaponHeavyMissile",
  laser: "weaponLaser",
  multiLaser: "weaponMultiLaser",
  phaser: "weaponPhaser",
  rapidMissile: "weaponRapidMissile",
  scattershot: "weaponScattershot",
};
const TRACK_LABELS: Readonly<Record<UpgradeTrack, LabelKey>> = {
  engine: "engineTuning",
  radar: "radar",
  shield: "shield",
  tractor: "tractorBeam",
};

const ABOUT_LABELS: Readonly<Record<UpgradeWeapon, LabelKey>> = {
  heavyMissile: "aboutHeavyMissile",
  multiLaser: "aboutMultiLaser",
  phaser: "aboutPhaser",
  rapidMissile: "aboutRapidMissile",
  scattershot: "aboutScattershot",
};

export function weaponName(labels: Labels, weapon: Weapon): string {
  return labels[WEAPON_LABELS[weapon]];
}

/** An ammunition pack's size line, such as "×200". */
export function packCount(catalog: EconomyCatalog, labels: Labels, weapon: UpgradeWeapon): string {
  return fill(labels.ammoPackCount, { count: catalog.ammo.pack[weapon] });
}

/**
 * The buy confirm's one line under the glyph: a weapon's description or an ammunition pack's
 * size; other items have none.
 */
export function itemAbout(catalog: EconomyCatalog, labels: Labels, item: ShopItem): string {
  switch (item.kind) {
    case "weapon":
      return labels[ABOUT_LABELS[item.weapon]];
    case "ammo":
      return packCount(catalog, labels, item.weapon);
    case "holodisk":
      return labels.holodiskAbout;
    default:
      return "";
  }
}

/** The player-facing name used by rows and the confirm title. */
export function itemName(catalog: EconomyCatalog, labels: Labels, item: ShopItem): string {
  switch (item.kind) {
    case "weapon":
    case "weaponUpgrade":
      return weaponName(labels, item.weapon);
    case "ammo":
      return fill(labels.ammoPack, { weapon: weaponName(labels, item.weapon) });
    case "track":
      return labels[TRACK_LABELS[item.track]];
    case "holodisk":
      return labels.holodisk;
    default:
      return labels[catalog.paints[item.scheme]?.label ?? "shipPaint"];
  }
}
