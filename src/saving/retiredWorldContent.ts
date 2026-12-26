import { isRecord } from "@andornaut/game-kit/runtime/json";

import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { LANDMARK_TUNING } from "../data/jobs.ts";

const RETIRED_STATION_ID = /^station:infill:-?\d+,-?\d+$/u;

/** The Weapons and Equipment panes' stock slots, which Gear replaces. */
const RETIRED_STOCK_SLOT = /^(?:weapons|equipment):/u;

/**
 * Drops each saved slot of the retired stock panes, and a station's record once none remains. What
 * Ada bought from them stays hers.
 */
function dropRetiredStock(value: Record<string, unknown>): void {
  const stations = isRecord(value.stationRestock) ? value.stationRestock.stations : undefined;
  if (!isRecord(stations)) {
    return;
  }
  for (const [station, slots] of Object.entries(stations)) {
    if (!isRecord(slots)) {
      continue;
    }
    for (const slot of Object.keys(slots).filter((key) => RETIRED_STOCK_SLOT.test(key))) {
      delete slots[slot];
    }
    if (!Object.keys(slots).length) {
      delete stations[station];
    }
  }
}

/**
 * Drops each saved id of the retired additional station layer, which no longer exists, with the
 * records that only that station keys (gameplay/economy.md "Stations"). Other unknown ids still
 * reject the save.
 */
function dropRetiredStations(value: Record<string, unknown>): void {
  const retired = (id: unknown) => typeof id === "string" && RETIRED_STATION_ID.test(id);
  const progress = value.progress as Record<string, unknown>;
  for (const galaxy of GALAXY_NUMBERS) {
    const p = progress[galaxy];
    if (!isRecord(p)) {
      continue;
    }
    if (Array.isArray(p.stations)) {
      p.stations = p.stations.filter((id) => !retired(id));
    }
    if (isRecord(p.greetings)) {
      for (const id of Object.keys(p.greetings).filter((key) => retired(key))) {
        delete p.greetings[id];
      }
    }
    if (isRecord(p.andromeda) && retired(p.andromeda.station)) {
      delete p.andromeda.station;
      delete p.andromeda.courierAmbush;
    }
    const boards =
      isRecord(value.jobs) && isRecord(value.jobs.boards) ? value.jobs.boards : undefined;
    const board = boards?.[galaxy];
    if (isRecord(board)) {
      for (const [station, offers] of Object.entries(board)) {
        if (retired(station)) {
          delete board[station];
        } else if (Array.isArray(offers)) {
          board[station] = offers.filter(
            (offer) => !(isRecord(offer) && isRecord(offer.target) && retired(offer.target.id)),
          );
        }
      }
    }
    const task = isRecord(value.tasks) ? value.tasks[galaxy] : undefined;
    if (
      isRecord(task) &&
      (retired(task.station) || (isRecord(task.target) && retired(task.target.id)))
    ) {
      delete (value.tasks as Record<string, unknown>)[galaxy];
    }
  }
  const restock = isRecord(value.stationRestock) ? value.stationRestock.stations : undefined;
  if (isRecord(restock)) {
    for (const key of Object.keys(restock)) {
      try {
        const identity: unknown = JSON.parse(key);
        if (Array.isArray(identity) && retired(identity[1])) {
          delete restock[key];
        }
      } catch {
        // A malformed key fails restock validation.
      }
    }
  }
  if (retired(value.docked)) {
    value.docked = null;
  }
  const flight = value.flight;
  if (isRecord(flight)) {
    if (Array.isArray(flight.objects)) {
      flight.objects = flight.objects.filter(
        (object) => !(isRecord(object) && object.kind === "station" && retired(object.id)),
      );
    }
    const notables =
      isRecord(flight.world) && isRecord(flight.world.notables) ? flight.world.notables : undefined;
    for (const id of Object.keys(notables ?? {}).filter((key) => retired(key))) {
      delete notables![id];
    }
  }
}

const REMOVED_LANDMARK_ID = /^landmark:[1-6]:([1-9]\d*)$/u;

/**
 * Drops each saved landmark id at a permanent index past the galaxy's landmarks (gameplay/quests.md
 * "Landmarks"): its charted entry, and every board offer and held job surveying it. Other unknown
 * ids still reject the save.
 */
function dropRemovedLandmarks(value: Record<string, unknown>): void {
  const removed = (id: unknown) => {
    const index = typeof id === "string" ? REMOVED_LANDMARK_ID.exec(id)?.[1] : undefined;
    return index !== undefined && Number(index) >= LANDMARK_TUNING.count;
  };
  const surveys = (offer: unknown) =>
    isRecord(offer) &&
    offer.type === "survey" &&
    isRecord(offer.target) &&
    removed(offer.target.id);
  const progress = value.progress as Record<string, unknown>;
  const boards = isRecord(value.jobs) && isRecord(value.jobs.boards) ? value.jobs.boards : {};
  const tasks = isRecord(value.tasks) ? value.tasks : {};
  for (const galaxy of GALAXY_NUMBERS) {
    const p = progress[galaxy];
    if (isRecord(p) && Array.isArray(p.charted)) {
      p.charted = p.charted.filter((id) => !removed(id));
    }
    const board = boards[galaxy];
    if (isRecord(board)) {
      for (const [station, offers] of Object.entries(board)) {
        if (Array.isArray(offers)) {
          board[station] = offers.filter((offer) => !surveys(offer));
        }
      }
    }
    if (surveys(tasks[galaxy])) {
      delete tasks[galaxy];
    }
  }
}

/** Remove retired world content from the cloned save before validating its references. */
export function dropRetiredWorldContent(value: Record<string, unknown>): void {
  dropRetiredStations(value);
  dropRemovedLandmarks(value);
  dropRetiredStock(value);
}
