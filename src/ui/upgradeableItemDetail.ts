import { groupedCount } from "@andornaut/game-kit/runtime/lines";

import { CONTENT } from "../data/content.ts";
import { ECONOMY, type EconomyCatalog, type UpgradeTrack } from "../data/economy.ts";
import { EQUIPMENT_DESCRIPTIONS, EQUIPMENT_LEVEL_SUMMARIES } from "../data/equipmentDetails.ts";
import type { Labels } from "../data/labels.ts";
import type { Weapon } from "../data/types.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { WEAPON_DETAIL_LABELS, weaponDetailLines } from "../data/weaponDetails.ts";
import { ammoGlyphPath, weaponGlyphPath } from "../data/weaponGlyphs.ts";
import { itemName, weaponName } from "../model/index.ts";
import { compactLevelName } from "./compactLevelName.ts";
import { renderDetailQuantity } from "./detailQuantity.ts";
import { renderItemDetailDescription, renderItemDetailHeader } from "./itemDetailContent.ts";
import { HUD_BUTTON, units } from "./layout/index.ts";
import { createLevelPips, withIconLevel } from "./levelPips.ts";
import { shieldDescription, shieldQuantity } from "./shieldDetails.ts";

export const EQUIPMENT_DETAIL_ICONS: Readonly<Record<UpgradeTrack, string>> = {
  engine: "icon-shop-engine-tuning",
  radar: "icon-shop-radar",
  shield: "icon-shop-shield",
  tractor: "icon-shop-tractor-beam",
};

type ItemIdentity =
  | { readonly kind: "weapon"; readonly id: Weapon }
  | { readonly kind: "equipment"; readonly id: UpgradeTrack };

export interface UpgradeableItemDetail {
  readonly identity: ItemIdentity;
  readonly name: string;
  readonly level: number;
  readonly description: readonly string[];
  readonly maxed?: string | undefined;
  readonly amount?: {
    readonly value: string;
    readonly path?: string | undefined;
    readonly label?: string | undefined;
  };
}

export type DetailShieldHealth = Parameters<typeof shieldQuantity>[0] & {
  readonly rechargeDelay: number;
};

type DetailContext = {
  readonly ammo?: number | null | undefined;
  readonly includesAmmo?: boolean | undefined;
  /** The level is for sale and Ada does not have it yet. */
  readonly offered?: boolean | undefined;
  readonly shieldHealth?: DetailShieldHealth | undefined;
};

export function upgradeableItemDetail(
  identity: ItemIdentity,
  level: number,
  context: DetailContext = {},
  catalog: EconomyCatalog = ECONOMY,
  labels: Labels = CONTENT.labels,
): UpgradeableItemDetail {
  if (identity.kind === "weapon") {
    const weapon = identity.id;
    const max = catalog.weaponUpgradePrices[weapon].length + 1;
    const ammo = context.ammo;
    const lines = weaponDetailLines(weapon, level);
    const amount = context.includesAmmo
      ? { value: WEAPON_DETAIL_LABELS.detailIncludesAmmo }
      : ammo !== undefined
        ? {
            label: labels.ammo,
            path: weapon === "laser" ? weaponGlyphPath(weapon) : ammoGlyphPath(weapon),
            value: ammo === null ? WEAPON_DETAIL_LABELS.detailUnlimited : groupedCount(ammo),
          }
        : undefined;
    return {
      // The final canonical weapon line describes what further levels add.
      description: level >= max ? lines.slice(0, -1) : lines,
      identity,
      level,
      name: weaponName(labels, weapon),
      ...(level >= max && !context.offered ? { maxed: labels.detailMaxed } : {}),
      ...(amount ? { amount } : {}),
    };
  }

  const track = identity.id;
  const max = catalog.trackPrices[track].length + 1;
  return {
    description: [
      EQUIPMENT_DESCRIPTIONS[track],
      ...(track === "shield"
        ? [
            shieldDescription(
              context.shieldHealth?.rechargeDelay ??
                CONTENT.tuning.difficulty.shieldRechargeDelay,
              catalog,
            ),
          ]
        : []),
      ...(level < max ? [EQUIPMENT_LEVEL_SUMMARIES[track]] : []),
    ],
    identity,
    level,
    name: itemName(catalog, labels, { kind: "track", track }),
    ...(level >= max && !context.offered ? { maxed: labels.detailMaxed } : {}),
    ...(track === "shield" && context.shieldHealth
      ? { amount: { value: shieldQuantity(context.shieldHealth) } }
      : {}),
  };
}

export function upgradeDetailTitle(detail: UpgradeableItemDetail): string {
  return compactLevelName(detail.level, detail.name);
}

function weaponDetailIcon(id: Weapon, level: number | undefined): HTMLElement {
  const icon = document.createElement("span");
  icon.className = "ada-weapon";
  icon.dataset.weapon = id;
  icon.dataset.state = "idle";
  if (level !== undefined) {
    icon.dataset.level = String(level);
  }
  icon.setAttribute("aria-hidden", "true");
  icon.style.pointerEvents = "none";
  icon.style.setProperty("width", units(HUD_BUTTON.disc));
  icon.style.setProperty("flex-shrink", "0");
  const disc = document.createElement("span");
  disc.className = "ada-disc";
  disc.style.setProperty("--glyph", `url('${weaponGlyphPath(id)}')`);
  const pips = createLevelPips(document, "regular", level);
  pips.classList.add("ada-pips");
  icon.append(disc, pips);
  return icon;
}

export function renderUpgradeableItemDetail(
  fields: {
    readonly title: HTMLElement;
    readonly description: HTMLElement;
    readonly maxed: HTMLElement;
    readonly quantity: HTMLElement;
  },
  detail: UpgradeableItemDetail,
): void {
  const { amount, identity, level } = detail;
  let icon: HTMLElement;
  if (identity.kind === "weapon") {
    icon = weaponDetailIcon(identity.id, level);
  } else {
    const vector = document.createElement("span");
    vector.className = "ada-ship-icon ada-ship-icon-ink";
    vector.style.setProperty("--icon", `url('${uiIconUrl(EQUIPMENT_DETAIL_ICONS[identity.id])}')`);
    icon = withIconLevel(document, level, vector);
    icon.setAttribute("aria-hidden", "true");
  }
  renderItemDetailHeader(fields.title, upgradeDetailTitle(detail), icon);
  renderItemDetailDescription(fields.description, detail.description);
  renderItemDetailDescription(fields.maxed, detail.maxed ?? "");
  let amountIcon: HTMLElement | undefined;
  if (amount?.path) {
    amountIcon = document.createElement("span");
    amountIcon.className =
      identity.id === "laser" ? "ada-detail-unlimited-icon" : "ada-detail-ammo-icon";
    amountIcon.style.setProperty("--glyph", `url('${amount.path}')`);
  }
  renderDetailQuantity(fields.quantity, amountIcon, amount?.value, amount?.label);
}
