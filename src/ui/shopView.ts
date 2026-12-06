import type { EconomyCatalog, UpgradeTrack } from "../data/economy.ts";
import {
  EQUIPMENT_DESCRIPTIONS,
  EQUIPMENT_UPGRADE_DESCRIPTIONS,
} from "../data/equipmentDetails.ts";
import { WEAPON_UPGRADE_LINES, weaponDetailLines } from "../data/weaponDetails.ts";
import { ammoGlyphPath } from "../data/weaponGlyphs.ts";
import {
  fill,
  itemAbout,
  itemName,
  packCount,
  type ShopItem,
  type ShopRow,
  shopRowState,
  weaponName,
} from "../model/index.ts";
import { type ItemDetail, itemLevelSubtitle } from "./itemDetailContent.ts";
import { type ItemGlyph, type StationRow, weaponItemGlyph } from "./station/index.ts";

// Maps the model's shop rows to the station view's rows (art/shop.md, art/shop-icons.md).

const TRACK_ICONS: Readonly<Record<UpgradeTrack, string>> = {
  engine: "icon-shop-engine-tuning",
  shield: "icon-shop-shield",
  tractor: "icon-shop-tractor-beam",
};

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
      return { key: TRACK_ICONS[item.track], kind: "stateVector" };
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
  labels: Readonly<Record<string, string>>,
  row: ShopRow,
): ItemDetail {
  const { item, level } = row;
  const offered = offeredLevel(row);
  if (item.kind === "ammo") {
    return {
      description: "",
      name: itemName(catalog, labels, item),
      quantity: packCount(catalog, labels, item.weapon),
    };
  }
  if (item.kind === "weapon") {
    return {
      description: weaponDetailLines(item.weapon, 1),
      levelSubtitle: itemLevelSubtitle(
        labels.level,
        1,
        catalog.weaponUpgradePrices[item.weapon].length + 1,
      ),
      name: weaponName(labels, item.weapon),
    };
  }
  if (level && (item.kind === "weaponUpgrade" || item.kind === "track")) {
    const prices =
      item.kind === "weaponUpgrade"
        ? catalog.weaponUpgradePrices[item.weapon]
        : catalog.trackPrices[item.track];
    const max = prices.length + 1;
    const displayedLevel = offered ?? level.current;
    const levelSubtitle = itemLevelSubtitle(labels.level, displayedLevel, max);
    const name =
      item.kind === "weaponUpgrade"
        ? weaponName(labels, item.weapon)
        : itemName(catalog, labels, item);
    const effect =
      item.kind === "weaponUpgrade"
        ? WEAPON_UPGRADE_LINES[item.weapon]
        : [
            item.track === "engine" && offered === 4
              ? EQUIPMENT_UPGRADE_DESCRIPTIONS.engineLevelFour
              : EQUIPMENT_UPGRADE_DESCRIPTIONS[item.track],
          ];
    const overview =
      item.kind === "weaponUpgrade"
        ? weaponDetailLines(item.weapon, level.current)
        : [EQUIPMENT_DESCRIPTIONS[item.track]];
    const details =
      level.current >= max ? [labels.detailMaxed ?? ""] : offered === undefined ? overview : effect;
    return { description: details, level: displayedLevel, levelSubtitle, name };
  }
  return {
    description: itemAbout(catalog, labels, item),
    name: itemName(catalog, labels, item),
  };
}

/** The displayed quote stays visible even when an ammo pack cannot be bought yet. */
export function shopDisplayPrice(catalog: EconomyCatalog, row: ShopRow): number | null {
  return (
    row.price ?? (row.item.kind === "ammo" && row.requiresWeapon ? catalog.ammo.packPrice : null)
  );
}

export function stationRow(
  catalog: EconomyCatalog,
  labels: Readonly<Record<string, string>>,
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
        ? fill(labels.shopLevel ?? "", { level })
        : row.item.kind === "ammo"
          ? packCount(catalog, labels, row.item.weapon)
          : row.item.kind === "holodisk"
            ? (labels.holodiskAbout ?? "")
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
