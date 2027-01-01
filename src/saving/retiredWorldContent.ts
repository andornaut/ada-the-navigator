import { isRecord } from "@andornaut/game-kit/runtime/json";

import { ECONOMY } from "../data/economy.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { worldNearestSettlerStation } from "../model/andromeda/places/index.ts";
import { landmarkSites, layoutContext, validGalaxyGeography } from "../model/index.ts";
import { layoutStation, namesSavedStation } from "../model/stations/index.ts";
import type { WorldCellContext } from "../model/world/index.ts";

type SavedLayouts = Readonly<Record<GalaxyNumber, WorldCellContext>>;

/** Each galaxy's layout by its saved geography; an invalid record later rejects the save. */
const savedLayouts = (progress: Record<string, unknown>): SavedLayouts =>
  Object.fromEntries(
    GALAXY_NUMBERS.map((galaxy) => {
      const saved = progress[galaxy];
      const geography = isRecord(saved) ? saved.geography : undefined;
      return [galaxy, layoutContext(validGalaxyGeography(geography) ? geography : undefined)];
    }),
  ) as unknown as SavedLayouts;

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
 * Whether a saved id names a station that no longer stands: one of the former additional layer, or
 * a cell of the station layout that the galaxy's density leaves empty.
 */
function retiredStation(layouts: SavedLayouts, galaxy: unknown, id: unknown): boolean {
  if (typeof id !== "string") {
    return false;
  }
  const known = GALAXY_NUMBERS.find((number) => number === galaxy);
  return (
    RETIRED_STATION_ID.test(id) ||
    (known !== undefined &&
      layoutStation(layouts[known], ECONOMY, known, id) !== null &&
      !namesSavedStation(layouts[known], ECONOMY, known, id))
  );
}

/** Moves Wick's step, and the trip planned from it, to the station nearest the one that is gone. */
function rehomeWick(layouts: SavedLayouts, andromeda: Record<string, unknown>): void {
  const { courierAmbush, station } = andromeda;
  const galaxy: GalaxyNumber = 5;
  if (!retiredStation(layouts, galaxy, station)) {
    return;
  }
  const from = layoutStation(layouts[galaxy], ECONOMY, galaxy, String(station)) ?? { x: 0, y: 0 };
  const { id } = worldNearestSettlerStation(layouts[galaxy], ECONOMY, from);
  andromeda.station = id;
  if (isRecord(courierAmbush) && courierAmbush.station === station) {
    courierAmbush.station = id;
  }
}

/** Drops the flight's references to stations that no longer stand. */
function dropRetiredFlightStations(layouts: SavedLayouts, flight: Record<string, unknown>): void {
  const retired = (id: unknown) => retiredStation(layouts, flight.galaxy, id);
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
  if (isRecord(flight.stationWelcome) && retired(flight.stationWelcome.station)) {
    delete flight.stationWelcome;
  }
  const { track } = flight;
  if (isRecord(track) && (retired(track.id) || retired(track.station))) {
    delete flight.track;
  }
}

/**
 * Drops each saved id of a station that no longer stands, with the records that only that station
 * keys (gameplay/economy.md "Stations"). A held task from or to it ends without a penalty. The
 * lifetime count of docked stations keeps it. Other unknown ids still reject the save.
 */
function dropRetiredStations(layouts: SavedLayouts, value: Record<string, unknown>): void {
  const progress = value.progress as Record<string, unknown>;
  const flight = isRecord(value.flight) ? value.flight : undefined;
  for (const galaxy of GALAXY_NUMBERS) {
    const retired = (id: unknown) => retiredStation(layouts, galaxy, id);
    const p = progress[galaxy];
    if (!isRecord(p)) {
      continue;
    }
    if (Array.isArray(p.stations)) {
      p.stations = p.stations.filter((id) => !retired(id));
    }
    const stagedVisits = isRecord(p.stageGreetings) ? p.stageGreetings.visits : undefined;
    for (const visits of [p.greetings, p.talks, stagedVisits]) {
      if (isRecord(visits)) {
        for (const id of Object.keys(visits).filter((key) => retired(key))) {
          delete visits[id];
        }
      }
    }
    if (isRecord(p.leftTrack) && (retired(p.leftTrack.id) || retired(p.leftTrack.station))) {
      delete p.leftTrack;
    }
    if (galaxy === 5 && isRecord(p.andromeda)) {
      rehomeWick(layouts, p.andromeda);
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
      // A towed craft belongs to its rescue job.
      if (flight?.galaxy === galaxy) {
        delete flight.tow;
      }
    }
  }
  const restock = isRecord(value.stationRestock) ? value.stationRestock.stations : undefined;
  if (isRecord(restock)) {
    for (const key of Object.keys(restock)) {
      try {
        const identity: unknown = JSON.parse(key);
        if (Array.isArray(identity) && retiredStation(layouts, identity[0], identity[1])) {
          delete restock[key];
        }
      } catch {
        // A malformed key fails restock validation.
      }
    }
  }
  if (flight) {
    if (retiredStation(layouts, flight.galaxy, value.docked)) {
      value.docked = null;
    }
    dropRetiredFlightStations(layouts, flight);
  }
}

const REMOVED_LANDMARK_ID = /^landmark:([1-6]):([1-9]\d*)$/u;

/**
 * Drops each saved landmark id at a permanent index past the galaxy's landmarks (gameplay/quests.md
 * "Landmarks"): its charted entry, and every board offer and held job surveying it. Other unknown
 * ids still reject the save.
 */
function dropRemovedLandmarks(layouts: SavedLayouts, value: Record<string, unknown>): void {
  const removed = (id: unknown) => {
    const match = typeof id === "string" ? REMOVED_LANDMARK_ID.exec(id) : null;
    if (!match) {
      return false;
    }
    const galaxy = Number(match[1]) as GalaxyNumber;
    return Number(match[2]) >= landmarkSites(layouts[galaxy], galaxy).length;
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

/** Names the stage of Phantom's station welcomes, which earlier saves hold as a blockade count. */
function nameGreetingStage(value: Record<string, unknown>): void {
  const phantom = (value.progress as Record<string, unknown>)[6];
  const greetings = isRecord(phantom) ? phantom.stageGreetings : undefined;
  if (isRecord(greetings) && greetings.stage === undefined) {
    const stages: Readonly<Record<number, string>> = { 0: "none", 1: "some", 3: "all" };
    greetings.stage = stages[Number(greetings.minimumBroken)];
    delete greetings.minimumBroken;
  }
}

/** Remove retired world content from the cloned save before validating its references. */
export function dropRetiredWorldContent(value: Record<string, unknown>): void {
  const layouts = savedLayouts(value.progress as Record<string, unknown>);
  nameGreetingStage(value);
  dropRetiredStations(layouts, value);
  dropRemovedLandmarks(layouts, value);
  dropRetiredStock(value);
}
