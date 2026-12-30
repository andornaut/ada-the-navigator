import {
  isFiniteNumber,
  isNonnegative,
  isNonnegativeSafeInteger,
  isRecord,
} from "@andornaut/game-kit/runtime/json";

import { DEFERRED_FLIGHT_ACHIEVEMENTS, FEATS } from "../data/achievements.ts";
import { ACTIVITIES } from "../data/activities.ts";
import { OPTIONAL_CAPTAINS } from "../data/capitalCaptains.ts";
import { ECONOMY, type UpgradeTrack } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import type { Weapon } from "../data/types.ts";
import { isHostileStationSiteId } from "../model/hostileStations/index.ts";
import { namesLandmark } from "../model/index.ts";
import { namesStationCell } from "../model/stations/index.ts";

function strings(value: unknown): boolean {
  return Array.isArray(value) && Array.from(value).every((v) => typeof v === "string");
}

/** Saved achievement counts and identities, including optional lifetime blockade ids. */
function achievementQuantities(
  value: unknown,
  maximum: (id: string) => number | undefined,
): boolean {
  return (
    value === undefined ||
    (isRecord(value) &&
      Object.entries(value).every(([id, count]) => {
        const max = maximum(id);
        return (
          max !== undefined &&
          isFiniteNumber(count) &&
          Number.isInteger(count) &&
          count >= 1 &&
          count <= max
        );
      }))
  );
}

export function achievementState(value: unknown): boolean {
  return (
    isRecord(value) &&
    ["unlocked", "allies", "projects", "paints", "sensed", "found"].every((key) =>
      strings(value[key]),
    ) &&
    (value.earnedPaints === undefined ||
      (Array.isArray(value.earnedPaints) &&
        new Set(value.earnedPaints).size === value.earnedPaints.length &&
        value.earnedPaints.every(
          (scheme) => typeof scheme === "string" && Object.hasOwn(ECONOMY.paints, scheme),
        ))) &&
    ["jobs", "activities", "finds"].every(
      (key) => Number.isInteger(value[key]) && isNonnegative(value[key]),
    ) &&
    (value.mapped === undefined ||
      (isRecord(value.mapped) &&
        Object.entries(value.mapped).every(
          ([galaxy, percent]) =>
            GALAXY_NUMBERS.some((id) => String(id) === galaxy) &&
            isNonnegative(percent) &&
            Number.isInteger(percent) &&
            Number(percent) <= 100,
        ))) &&
    // A lifetime count keeps each station Ada docked at, whatever layout it stood in.
    (value.dockedStations === undefined ||
      (isRecord(value.dockedStations) &&
        Object.entries(value.dockedStations).every(([key, ids]) => {
          const galaxy = GALAXY_NUMBERS.find((id) => String(id) === key);
          return (
            galaxy !== undefined &&
            Array.isArray(ids) &&
            new Set(ids).size === ids.length &&
            ids.every((id) => typeof id === "string" && namesStationCell(ECONOMY, galaxy, id))
          );
        }))) &&
    (value.hostileStationsDefeated === undefined ||
      (Array.isArray(value.hostileStationsDefeated) &&
        new Set(value.hostileStationsDefeated).size === value.hostileStationsDefeated.length &&
        value.hostileStationsDefeated.every(isHostileStationSiteId))) &&
    (value.oreCollected === undefined || isNonnegativeSafeInteger(value.oreCollected)) &&
    (value.wrecksSalvaged === undefined || isNonnegativeSafeInteger(value.wrecksSalvaged)) &&
    (value.emergencyReturns === undefined || isNonnegativeSafeInteger(value.emergencyReturns)) &&
    (value.pendingFlightCelebrations === undefined ||
      (Array.isArray(value.pendingFlightCelebrations) &&
        new Set(value.pendingFlightCelebrations).size === value.pendingFlightCelebrations.length &&
        value.pendingFlightCelebrations.every(
          (id) =>
            DEFERRED_FLIGHT_ACHIEVEMENTS.some((badge) => badge === id) &&
            Array.isArray(value.unlocked) &&
            value.unlocked.includes(id),
        ))) &&
    (value.defeats === undefined || isNonnegativeSafeInteger(value.defeats)) &&
    achievementQuantities(value.earnedTrackLevels, (id) =>
      Object.hasOwn(ECONOMY.trackPrices, id)
        ? ECONOMY.trackPrices[id as UpgradeTrack].length + 1
        : undefined,
    ) &&
    achievementQuantities(value.earnedWeaponLevels, (id) =>
      Object.hasOwn(ECONOMY.weaponUpgradePrices, id)
        ? ECONOMY.weaponUpgradePrices[id as Weapon].length + 1
        : undefined,
    ) &&
    (value.completedActivities === undefined ||
      (Array.isArray(value.completedActivities) &&
        new Set(value.completedActivities).size === value.completedActivities.length &&
        value.completedActivities.every((id) =>
          Object.values(ACTIVITIES).some((activity) => activity.id === id),
        ))) &&
    [
      "captainDefeated",
      "smoothFlight",
      "homeAgain",
      "secondWind",
      "differentReplay",
      ...FEATS,
    ].every((key) => value[key] === undefined || value[key] === true) &&
    (value.defeatedCaptains === undefined ||
      (Array.isArray(value.defeatedCaptains) &&
        new Set(value.defeatedCaptains).size === value.defeatedCaptains.length &&
        value.defeatedCaptains.every((id) =>
          OPTIONAL_CAPTAINS.some((captain) => captain === id),
        ))) &&
    typeof value.blockade === "boolean" &&
    (value.brokenBlockades === undefined ||
      (Array.isArray(value.brokenBlockades) &&
        new Set(value.brokenBlockades).size === value.brokenBlockades.length &&
        value.brokenBlockades.every((id) => PHANTOM_DESTINATIONS.some((site) => site === id)))) &&
    (value.saleableCharts === undefined ||
      (isRecord(value.saleableCharts) &&
        Object.entries(value.saleableCharts).every(([key, ids]) => {
          const galaxy = GALAXY_NUMBERS.find((id) => String(id) === key);
          return (
            galaxy !== undefined &&
            Array.isArray(ids) &&
            new Set(ids).size === ids.length &&
            ids.every((id) => typeof id === "string" && namesLandmark(galaxy, id))
          );
        }))) &&
    isRecord(value.charted) &&
    Object.values(value.charted).every(strings)
  );
}
