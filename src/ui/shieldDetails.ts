import { groupedCount } from "@andornaut/game-kit/runtime/lines";

import { ECONOMY } from "../data/economy.ts";
import { SHIELD_DETAILS } from "../data/shieldDetails.ts";
import { compactLevelName } from "./compactLevelName.ts";
import type { StatusView } from "./statusPill.ts";

export function shieldDescription(rechargeDelay: number, catalog = ECONOMY): string {
  return SHIELD_DETAILS.description
    .replace("{delay}", groupedCount(Math.round(rechargeDelay)))
    .replace("{freePercent}", groupedCount(Math.round(catalog.shieldRecharge.freeCapacity * 100)));
}

/** A shield value as shown: rounded up, so a shield that holds never shows 0. */
export function shownShield(shield: number): number {
  return Math.max(0, Math.ceil(shield - 1e-9));
}

export function shieldQuantity(view: Pick<StatusView, "capacity" | "shield">): string {
  return SHIELD_DETAILS.quantity
    .replace("{current}", groupedCount(shownShield(view.shield)))
    .replace("{maximum}", groupedCount(Math.round(view.capacity)));
}

export function shieldDetails(
  label: string,
  view: Pick<StatusView, "capacity" | "level" | "rechargeDelay" | "shield">,
) {
  return {
    quantity: shieldQuantity(view),
    text: shieldDescription(view.rechargeDelay),
    title: compactLevelName(view.level, label),
  };
}
