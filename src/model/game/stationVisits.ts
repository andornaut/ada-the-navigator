/**
 * What a station or place visit is due to show: Cartwheel's hub introduction and docking scene, a
 * place's story card and the activity it offers, as functions of content and state.
 */
import { randomStream } from "@andornaut/game-kit/runtime/random";

import { MINING_CONTRACT_SHIPMENT } from "../../data/activities.ts";
import { ECONOMY } from "../../data/economy.ts";
import { PHANTOM_DESTINATIONS } from "../../data/phantom.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import type { GameContent } from "../../data/types.ts";
import {
  type ActivityTerms,
  chapterComplete,
  placeActivity,
  repairSettlementAvailable,
  supplyTerms,
} from "../activities.ts";
import { courierTerms } from "../andromeda/index.ts";
import { calfStart } from "../calf.ts";
import { dueCaptain } from "../requiredCaptains.ts";
import {
  flightStationContext,
  HUB_STATION,
  type StationSite,
  worldStationById,
} from "../stations/index.ts";
import { storyCraftHome } from "../storyShips.ts";
import type { FlightState, GalaxyProgress, GameState } from "../types.ts";
import { flightWorldContext, worldDistance } from "../world/index.ts";

const SUNFLOWER_OUTPOSTS: ReadonlySet<string> = new Set(["growers", "salvagers", "workshop"]);

/** The introduction must finish before the first ordinary ore deposit. */
export function hubIntroductionDue(progress: GalaxyProgress): boolean {
  return progress.stage === 0 || (!progress.introduced && !progress.questComplete);
}

/** Dock waits for the hub scene and its dialogue, including a docking replay yet to start. */
export function hubSceneDue(state: GameState): boolean {
  const flight = state.flight;
  return Boolean(
    flight?.storyScene?.lineDue ||
    (flight?.galaxy === 2 && state.progress[state.selectedGalaxy].replayScene === "docking"),
  );
}

/** Cartwheel's hub docking scene once its ships have arrived and its line is due. */
export function readyHubDockingScene(state: GameState): FlightState["storyScene"] {
  const flight = state.flight;
  const scene = flight?.storyScene;
  return flight?.galaxy === 2 &&
    scene?.id === "docking" &&
    scene.lineDue &&
    (scene.approach
      ? scene.approach.phase === "arrived" && storyCraftHome(state.progress[2], flight)
      : flight.time >= scene.at + CARTWHEEL_STORY_SHIPS.scenes.docking.duration)
    ? scene
    : undefined;
}

/**
 * Whether Quartz still has Cartwheel's holodisk to give: the exchange that ends with the gift is
 * over and Ada does not hold the disk (gameplay/rules.md).
 */
export function hubGiftDue(state: GameState): boolean {
  const progress = state.progress[2];
  return (
    state.flight?.galaxy === 2 &&
    progress.questComplete &&
    !progress.holodisk &&
    !hubSceneDue(state)
  );
}

/**
 * Whether a place's story card plays on Talk: never once the galaxy's chapter is complete, its
 * quest done and holodisk recovered (gameplay/rules.md), and in the first three galaxies only at
 * its own stage, so no one repeats a scene the story has passed.
 */
export function storyCardDue(content: GameContent, state: GameState, place: string): boolean {
  const p = state.progress[state.selectedGalaxy];
  if (chapterComplete(p)) {
    return false;
  }
  const galaxy = state.flight?.galaxy;
  if (galaxy === 2 && place === "miner") {
    return p.stage === 2 && p.deposited >= content.tuning.miningMilestones[1];
  }
  if (galaxy === 2 && place === "visitors") {
    return p.stage === 3;
  }
  if (galaxy === 3 && place === "whale") {
    return p.stage <= 4;
  }
  if (galaxy === 3 && place === "family") {
    return p.stage === 3;
  }
  if (galaxy !== 1 || !SUNFLOWER_OUTPOSTS.has(place)) {
    return true;
  }
  switch (place) {
    case "growers":
      return !p.introduced || p.stage === 1;
    case "workshop":
      return (
        p.stage === 2 ||
        (p.stage === 1 && p.questItem === "food") ||
        (p.stage === 3 && p.questItem === "parts" && !dueCaptain(galaxy, p))
      );
    default:
      return p.stage === 3 || (p.stage === 2 && p.questItem === "toolkit");
  }
}

function activityPlace(progress: GalaxyProgress, flight: FlightState, id: string) {
  return (
    flight.objects.find((object) => object.id === id) ??
    flight.world.notables[id] ??
    progress.requiredSites?.[id] ??
    stationSite(flight, id)
  );
}

/** The terms of the activity a place offers, worked out from its object, planned site or station. */
export function activityTerms(
  content: GameContent,
  state: GameState,
  f: FlightState,
  place: string,
): ActivityTerms | null {
  const progress = state.progress[f.galaxy];
  const activity = placeActivity(f.galaxy, progress, place);
  const at = activity && activityPlace(progress, f, place);
  if (!activity || !at) {
    return null;
  }
  if (activity.id === "courierRun") {
    return courierTerms(content, f, at, activity.reward!);
  }
  if (activity.id === "supplyRun") {
    const stations = state.progress[f.galaxy].stations.flatMap((id) => stationSite(f, id) ?? []);
    return supplyTerms(randomStream(f.seed, `supply:${place}`), f.galaxy, stations, at);
  }
  if (activity.id === "dockRepairRun") {
    const world = flightWorldContext(f);
    const [target] = PHANTOM_DESTINATIONS.flatMap((id) => {
      const point =
        id !== place && repairSettlementAvailable(progress, id)
          ? activityPlace(progress, f, id)
          : null;
      return point ? [{ id, x: point.x, y: point.y }] : [];
    }).sort((a, b) => worldDistance(world, at, a) - worldDistance(world, at, b));
    return target ? { reward: activity.reward!, target } : null;
  }
  if (activity.id === "guideCalf") {
    const start = calfStart(
      flightWorldContext(f),
      f.galaxy,
      at,
      state.progress[f.galaxy].guides ?? 0,
    );
    return start ? { reward: activity.reward!, start } : null;
  }
  return activity.id === "miningContract"
    ? { reward: activity.reward!, shipmentOre: MINING_CONTRACT_SHIPMENT }
    : { reward: activity.reward! };
}

/**
 * A station's site: a seeded station's, or the hub's where it stands in this flight, since the
 * hub is Cartwheel's station (gameplay/rules.md).
 */
export function stationSite(f: FlightState, id: string): StationSite | null {
  const seeded = worldStationById(flightStationContext(f), ECONOMY, f.galaxy, id);
  if (seeded || id !== HUB_STATION || f.galaxy !== 2) {
    return seeded;
  }
  const hub = f.objects.find((object) => object.kind === "destination" && object.id === id);
  return hub ? { id, x: hub.x, y: hub.y } : null;
}

/** Local Map travel requires a discovered friendly station with a site in the active galaxy. */
export function canTravelToStation(
  flight: FlightState,
  progress: { readonly known: readonly string[]; readonly stations: readonly string[] },
  id: string,
): boolean {
  return travelStationSite(flight, progress, id) !== null;
}

export function travelStationSite(
  flight: FlightState,
  progress: { readonly known: readonly string[]; readonly stations: readonly string[] },
  id: string,
): StationSite | null {
  const discovered =
    progress.stations.includes(id) ||
    (flight.galaxy === 2 && id === HUB_STATION && progress.known.includes(id));
  return discovered ? stationSite(flight, id) : null;
}

/** The known station nearest where Ada left the galaxy, where her next flight there starts. */
export function returnStationSite(
  flight: FlightState,
  progress: Pick<GalaxyProgress, "known" | "leftAt" | "stations">,
): StationSite | null {
  const { leftAt } = progress;
  if (!leftAt) {
    return null;
  }
  const world = flightWorldContext(flight);
  let nearest: StationSite | null = null;
  let least = Infinity;
  for (const id of new Set([...progress.stations, HUB_STATION])) {
    const site = travelStationSite(flight, progress, id);
    const distance = site ? worldDistance(world, leftAt, site) : Infinity;
    if (distance < least) {
      nearest = site;
      least = distance;
    }
  }
  return nearest;
}
