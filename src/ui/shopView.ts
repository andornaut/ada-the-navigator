import type { EconomyCatalog } from "../data/economy.ts";
import type { Labels } from "../data/labels.ts";
import type { Weapon } from "../data/types.ts";
import { ammoGlyphPath } from "../data/weaponGlyphs.ts";
import {
  fill,
  itemAbout,
  itemName,
  packCount,
  type ShopItem,
  type ShopRow,
  shopRowState,
} from "../model/index.ts";
import type { ItemDetail } from "./itemDetailContent.ts";
import { type ItemGlyph, type StationRow, weaponItemGlyph } from "./station/index.ts";
import {
  type DetailShieldHealth,
  EQUIPMENT_DETAIL_ICONS,
  type UpgradeableItemDetail,
  upgradeableItemDetail,
} from "./upgradeableItemDetail.ts";

// Maps the model's shop rows to the station view's rows (art/shop.md, art/shop-icons.md).

export function itemGlyph(
  catalog: EconomyCatalog,
  item: ShopItem,
  paintSwatch?: (scheme: string) => string | undefined,
): ItemGlyph {
  switch (item.kind) {
    case "weapon":
      return weaponItemGlyph(item.weapon);
    case "weaponUpgrade":
      return { kind: "upgrade", weapon: item.weapon };
    // An ammunition row uses the mask for its ammunition kind.
    case "ammo":
      return { kind: "mask", path: ammoGlyphPath(item.weapon) };
    case "track":
      return { key: EQUIPMENT_DETAIL_ICONS[item.track], kind: "stateVector" };
    case "holodisk":
      return { key: "icon-holodisk", kind: "vector" };
    default:
      return {
        kind: "swatch",
        path: catalog.paints[item.scheme] ? (paintSwatch?.(item.scheme) ?? "") : "",
      };
  }
}

/** The level a leveled row's purchase gives, or undefined when it sells none. */
function offeredLevel(row: ShopRow): number | undefined {
  return row.level && row.price !== null ? row.level.current + 1 : undefined;
}

/** A purchase describes the offered configuration, independent of the installed one. */
export function shopItemDetail(
  catalog: EconomyCatalog,
  labels: Labels,
  row: ShopRow,
  context?: {
    readonly ownedWeapon: (
      weapon: Weapon,
    ) => { readonly ammo: number | null; readonly level: number } | undefined;
    readonly shieldHealth?: DetailShieldHealth;
  },
): ItemDetail | UpgradeableItemDetail {
  const { item, level } = row;
  const offered = offeredLevel(row);
  if (item.kind === "ammo") {
    return {
      description: "",
      name: itemName(catalog, labels, item),
      quantity: packCount(catalog, labels, item.weapon),
    };
  }
  if (item.kind === "weapon" || item.kind === "weaponUpgrade") {
    const owned = context?.ownedWeapon(item.weapon);
    const levelShown = offered ?? level?.current ?? owned?.level ?? 1;
    return upgradeableItemDetail(
      { id: item.weapon, kind: "weapon" },
      levelShown,
      {
        ammo: owned?.ammo,
        includesAmmo: item.kind === "weapon" && !row.owned,
        offered: offered !== undefined,
      },
      catalog,
      labels,
    );
  }
  if (level && item.kind === "track") {
    return upgradeableItemDetail(
      { id: item.track, kind: "equipment" },
      offered ?? level.current,
      { offered: offered !== undefined, shieldHealth: context?.shieldHealth },
      catalog,
      labels,
    );
  }
  return {
    description: itemAbout(catalog, labels, item),
    name: itemName(catalog, labels, item),
  };
}

/** The displayed quote stays visible even when an ammo pack cannot be bought yet. */
export function shopDisplayPrice(catalog: EconomyCatalog, row: ShopRow): number | null {
  return (
    row.price ??
    (row.item.kind === "ammo" && row.requiresWeapon
      ? catalog.ammo.packPrice[row.item.weapon]
      : null)
  );
}

export function stationRow(
  catalog: EconomyCatalog,
  labels: Labels,
  stardust: number,
  row: ShopRow,
  requirementText?: (weapon: NonNullable<ShopRow["requiresWeapon"]>) => string,
  paintSwatch?: (scheme: string) => string | undefined,
): StationRow {
  const level = offeredLevel(row) ?? row.level?.current;
  const leveledUpgrade = row.item.kind === "weaponUpgrade" || row.item.kind === "track";
  return {
    glyph: itemGlyph(catalog, row.item, paintSwatch),
    group: row.item.kind === "paint" ? "paint" : row.item.kind === "ammo" ? "ammo" : "items",
    key: JSON.stringify(row.item),
    // A leveled row names the level its purchase gives, or its own once owned. An ammunition
    // row's pack size takes the level line's place.
    level:
      level !== undefined
        ? fill(labels.shopLevel, { level })
        : row.item.kind === "ammo"
          ? packCount(catalog, labels, row.item.weapon)
          : row.item.kind === "holodisk"
            ? labels.holodiskAbout
            : "",
    name: itemName(catalog, labels, row.item),
    price: shopDisplayPrice(catalog, row),
    ...(row.requiresWeapon === undefined
      ? {}
      : {
          requiresWeapon: row.requiresWeapon,
          ...(requirementText ? { reason: requirementText(row.requiresWeapon) } : {}),
        }),
    state: shopRowState(stardust, row),
    ...(leveledUpgrade && level !== undefined ? { tier: level } : {}),
  };
}
