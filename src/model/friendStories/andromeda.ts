import { ANDROMEDA_PLACES } from "../../data/andromeda.ts";
import { ECONOMY } from "../../data/economy.ts";
import type {
  AndromedaFriendStep,
  FriendHomewardStep,
  FriendLampsStep,
} from "../../data/friendStories/index.ts";
import { LABELS } from "../../data/labels.ts";
import { STORY_DRAWN_HALF } from "../../data/storyShips.ts";
import type { Vec } from "../../data/types.ts";
import {
  glimLane,
  type LaneLamp,
  middleLamp,
  openLampGround,
  syncGlimLane,
} from "../andromeda/index.ts";
import { worldNearestSettlerStation } from "../andromeda/places/index.ts";
import { placedDestination } from "../flight/index.ts";
import { flyAlong, type FlyingShip, flyOut, shipInView } from "../friendlyFlight.ts";
import { flightStationContext } from "../stations/index.ts";
import { CRAFT_FLIGHT } from "../storyShips.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import { flightWorldContext, worldDelta, worldDistance, worldPoint } from "../world/index.ts";
import { placeFriendPack } from "./places.ts";
import {
  type FriendGalaxyRules,
  friendPointId,
  type FriendRun,
  type FriendStepRules,
} from "./types.ts";

const nextLamp = (flight: FlightState): LaneLamp | undefined =>
  glimLane(flight)?.lamps.find(({ lit }) => !lit);

function lampLine({ flight, progress, step }: FriendRun<FriendLampsStep>, { index }: LaneLamp) {
  const { drones, first, last, others } = step.prompts;
  const count = glimLane(flight)!.lamps.length;
  if (index === 0) {
    return first;
  }
  if (index === count - 1) {
    return last;
  }
  const pack = `friend:${flight.galaxy}:${progress.step}`;
  return index === middleLamp(count) &&
    flight.objects.some(({ enemy, hp }) => enemy?.packId === pack && hp > 0)
    ? drones
    : others[index % others.length]!;
}

const lampRules: FriendStepRules<FriendLampsStep> = {
  cue: (run, { onScreen }) => {
    const lamp = nextLamp(run.flight);
    return lamp && onScreen(lamp)
      ? {
          id: `lamp:${lamp.index}`,
          line: lampLine(run, lamp),
          relevant: () => nextLamp(run.flight)?.id === lamp.id,
        }
      : undefined;
  },
  step: (run) => {
    const { flight, progress } = run;
    if (!progress.lane) {
      const pip = placedDestination(flight, ANDROMEDA_PLACES.pip);
      if (!pip) {
        return false;
      }
      progress.lane = { from: { x: pip.x, y: pip.y }, lit: 0 };
    }
    if (!glimLane(flight) && syncGlimLane(flight, progress)) {
      openLampGround(flight);
    }
    const { lamps } = glimLane(flight)!;
    const middle = lamps[middleLamp(lamps.length)]!;
    if (!middle.lit) {
      placeFriendPack(run, middle);
    }
    return lamps.every(({ lit }) => lit);
  },
  target: ({ flight }) => {
    const lamp = nextLamp(flight);
    return lamp && { id: friendPointId(flight.galaxy), label: LABELS.lamp, x: lamp.x, y: lamp.y };
  },
  use: ({ flight, progress }) => {
    const lamp = nextLamp(flight);
    if (lamp && progress.lane) {
      progress.lane = { ...progress.lane, lit: lamp.index + 1 };
      syncGlimLane(flight, progress);
    }
    return undefined;
  },
  useOffer: ({ content, flight }) => {
    const lamp = nextLamp(flight);
    return lamp &&
      worldDistance(flightWorldContext(flight), lamp, flight.player) <= content.tuning.talkRange
      ? { action: "light", id: friendPointId(flight.galaxy) }
      : undefined;
  },
};

/** From the Last Lamp to Glim's moored ship, in world units: level with it on screen. */
const BERTH = { x: 34, y: -34 };
/** The way Glim's moored ship faces. */
export const GLIM_MOORED: Vec = { x: 1, y: 0 };
/** How near a lamp Glim's ship turns for the next one, in world units. */
const TURNS_WITHIN = 160;

/** Glim's ship on its way home, which is never saved: a resumed flight finds it moored. */
interface HomewardShip extends FlyingShip {
  leaving?: { age: number; readonly heading: Vec };
  /** The index of the lamp it heads for. */
  next: number;
}
const ships = new WeakMap<FlightState, HomewardShip>();

const berth = ({ x, y }: Vec): Vec => ({ x: x + BERTH.x, y: y + BERTH.y });

const homewardRules: FriendStepRules<FriendHomewardStep> = {
  step: ({ flight, progress }, dt) => {
    const world = flightWorldContext(flight);
    const lamps = glimLane(flight)?.lamps ?? [];
    let ship = ships.get(flight);
    if (!ship) {
      ship = {
        ...berth(progress.place),
        facing: GLIM_MOORED,
        next: lamps.length - 1,
        velocity: { x: 0, y: 0 },
      };
      ships.set(flight, ship);
    }
    const lamp = lamps[ship.next];
    if (ship.leaving) {
      ship.leaving.age += dt;
      flyOut(dt, ship.leaving, ship);
    } else if (lamp) {
      const way = worldDelta(world, ship, lamp);
      const gap = Math.hypot(way.x, way.y);
      if (gap <= TURNS_WITHIN) {
        ship.next--;
      }
      const pace = CRAFT_FLIGHT.maxSpeed / (gap || 1);
      flyAlong(CRAFT_FLIGHT.acceleration, dt, { x: way.x * pace, y: way.y * pace }, ship);
    } else {
      ship.leaving = { age: 0, heading: ship.facing };
    }
    if (shipInView(flight.player, STORY_DRAWN_HALF, worldPoint(world, flight.player, ship))) {
      return false;
    }
    ships.delete(flight);
    return true;
  },
};

export const andromedaFriendRules: FriendGalaxyRules<AndromedaFriendStep> = {
  steps: { homeward: homewardRules, lamps: lampRules },
};

/** Glim's ship for the scene: moored at the Last Lamp until it flies, then none. */
export function glimShip(
  flight: FlightState,
  { place, step }: { readonly place: Vec; readonly step: number },
): (Vec & { readonly facing: Vec; readonly thrust: boolean }) | undefined {
  if (step > 2) {
    return undefined;
  }
  const ship = step === 2 ? ships.get(flight) : undefined;
  return ship
    ? { facing: ship.facing, thrust: true, x: ship.x, y: ship.y }
    : { ...berth(place), facing: GLIM_MOORED, thrust: false };
}

const homes = new WeakMap<FlightState, string>();

/** The settlers' station where Glim's ship is moored once the story is over. */
export function glimHome(flight: FlightState, progress: GalaxyProgress): string {
  const known = progress.andromeda?.station ?? homes.get(flight);
  if (known) {
    return known;
  }
  const { lane, place } = progress.friendStory!;
  const from = lane?.from ?? place;
  const { id } = worldNearestSettlerStation(flightStationContext(flight), ECONOMY, from);
  homes.set(flight, id);
  return id;
}
