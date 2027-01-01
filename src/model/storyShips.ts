import { hasFiniteFields, isNonnegative, isRecord } from "@andornaut/game-kit/runtime/json";

import { CARTWHEEL_FRIEND_STORY } from "../data/friendStories/cartwheel.ts";
import { galaxyProjects } from "../data/projects.ts";
import {
  CARTWHEEL_STORY_SHIPS,
  STORY_DRAWN_HALF,
  STORY_NOSES,
  STORY_SHIP_CRAFT,
  type StoryPath,
  type StorySceneId,
  type StoryShipId,
} from "../data/storyShips.ts";
import type { Vec } from "../data/types.ts";
import { add, distance, headingIndex, magnitude, scale } from "../lib/index.ts";
import { type CartwheelApproach, cartwheelApproachElapsed } from "./cartwheel/approach/index.ts";
import {
  enterFlight,
  exitHeading,
  type FlyingShip,
  flyOut,
  flyTo,
  shipInView,
} from "./friendlyFlight.ts";
import { fundedProjects, type ProjectProgress } from "./projects.ts";
import type { FlightState, GalaxyProgress } from "./types.ts";
import { flightWorldContext, worldDelta, worldPoint } from "./world/index.ts";

/** A story ship's world position, unit heading and whether its thrust jets fire. */
interface StoryShip extends Vec {
  heading: Vec;
  id: StoryShipId;
  thrust: boolean;
  /** How the place it is to be at moves. */
  velocity: Vec;
}

type CartwheelDockingTalkPage = "approachDocking" | "approachGift" | "approachThanks";

export function isCartwheelDockingTalkPage(value: unknown): value is CartwheelDockingTalkPage {
  return value === "approachDocking" || value === "approachThanks" || value === "approachGift";
}

/** The scene playing in flight, with the committed docking exchange page when advanced. */
export interface StorySceneState {
  at: number;
  id: StorySceneId;
  lineDue: boolean;
  approach?: CartwheelApproach;
  talkPage?: CartwheelDockingTalkPage;
}

const STAGE_DOCKED = CARTWHEEL_STORY_SHIPS.dockedStage;

function unit(v: Vec): Vec {
  const size = Math.hypot(v.x, v.y);
  return size > 0 ? { x: v.x / size, y: v.y / size } : { x: 0, y: -1 };
}

/** Position, heading and thrust along a path `t` seconds in; holds the ends outside it. */
function along(
  path: StoryPath,
  t: number,
): { heading: Vec; point: Vec; thrust: boolean; velocity: Vec } {
  const first = path[0]!;
  const last = path.at(-1)!;
  if (t <= first.at || path.length === 1) {
    const next = path[1] ?? first;
    return {
      heading: unit({ x: next.x - first.x, y: next.y - first.y }),
      point: first,
      thrust: false,
      velocity: { x: 0, y: 0 },
    };
  }
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1]!;
    const to = path[index]!;
    if (t <= to.at) {
      const span = to.at - from.at;
      const f = span > 0 ? (t - from.at) / span : 1;
      if (from.x === to.x && from.y === to.y) {
        const next = path.slice(index).find((point) => point.x !== from.x || point.y !== from.y);
        const ahead = next ? unit({ x: next.x - from.x, y: next.y - from.y }) : { x: 0, y: -1 };
        return { heading: ahead, point: from, thrust: false, velocity: { x: 0, y: 0 } };
      }
      return {
        heading: unit({ x: to.x - from.x, y: to.y - from.y }),
        point: { x: from.x + (to.x - from.x) * f, y: from.y + (to.y - from.y) * f },
        thrust: true,
        velocity: { x: (to.x - from.x) / span, y: (to.y - from.y) / span },
      };
    }
  }
  const before = path.at(-2)!;
  return {
    heading: unit({ x: last.x - before.x, y: last.y - before.y }),
    point: last,
    thrust: false,
    velocity: { x: 0, y: 0 },
  };
}

/** Each story ship's nose distance in world units by drawn heading `k` (art/cartwheel.md "Nose"). */
type StoryNoses = Readonly<Partial<Record<StoryShipId, readonly number[]>>>;

/** Where the docked story ships stand: the bay (hubBay) and each craft's nose by heading. */
interface StoryDocking {
  readonly bay: boolean;
  readonly noses: StoryNoses;
}

/**
 * A regular's hub-relative docked spot (art/cartwheel.md "Hub"): its berth point moved
 * outward, opposite its docking heading, by the nose distance at that drawn heading plus any
 * berth clearance. Without nose data only clearance is applied. A moored pivot stays on its point.
 */
export function dockedSpot(
  docking: StoryDocking,
  id: Exclude<StoryShipId, "blocker">,
): { at: Vec; heading: Vec } {
  const dock = CARTWHEEL_STORY_SHIPS.docked[docking.bay ? "bay" : "hub"][id];
  const noses = docking.noses[id];
  const nose = noses?.[headingIndex(noses.length, dock.heading)] ?? 0;
  const distance = dock.moored ? 0 : nose + (dock.standOff ?? 0);
  return {
    at: { x: dock.at.x - dock.heading.x * distance, y: dock.at.y - dock.heading.y * distance },
    heading: dock.heading,
  };
}

function dockingPath(
  docking: StoryDocking,
  id: Exclude<StoryShipId, "blocker">,
  scripted: StoryPath,
): StoryPath {
  const { at, heading } = dockedSpot(docking, id);
  const { approach } = CARTWHEEL_STORY_SHIPS.docked[docking.bay ? "bay" : "hub"][id];
  const path = scripted.slice(0, -1);
  if (approach) {
    path.push({
      at: approach.at,
      x: at.x - heading.x * approach.distance,
      y: at.y - heading.y * approach.distance,
    });
  }
  path.push({ at: scripted.at(-1)!.at, ...at });
  return path;
}

/** Whether the blocking pilot's ship waits its turn at the hub (gameplay/quests.md "Friends' stories"). */
const pilotWaits = ({ friendStory }: Pick<GalaxyProgress, "friendStory">): boolean =>
  friendStory?.step === CARTWHEEL_FRIEND_STORY.steps.length;

/**
 * Where Cartwheel's story ships are to be around the hub at flight time `time`, which
 * stepStoryCraft flies them to. They are not flight objects, so shots pass through them and they
 * never fight. The miner and the visitors wait at their
 * holding points until the docking scene, after which they stay docked at their docked spots
 * (dockedSpot), facing into their docks; the docking scene's paths end at those spots, so
 * nothing jumps when it ends. The blocking pilot flies only in its scenes, until the friends' story
 * leaves its ship waiting behind the miner's.
 */
export function storyShips(
  hub: Vec,
  progress: Pick<GalaxyProgress, "friendStory" | "stage">,
  docking: StoryDocking,
  scene: StorySceneState | undefined,
  time: number,
): StoryShip[] {
  const data = CARTWHEEL_STORY_SHIPS;
  const elapsed = scene ? cartwheelApproachElapsed(scene, time) : -1;
  const playing =
    scene && elapsed >= 0 && elapsed < data.scenes[scene.id].duration
      ? data.scenes[scene.id]
      : undefined;
  const ships: StoryShip[] = [];
  const place = (
    id: StoryShipId,
    local: Vec,
    heading: Vec,
    thrust = false,
    velocity: Vec = { x: 0, y: 0 },
  ) => ships.push({ heading, id, thrust, velocity, x: hub.x + local.x, y: hub.y + local.y });
  for (const id of ["miner", "visitor-1", "visitor-2", "blocker"] as const) {
    const scripted = playing?.paths[id];
    // A regular's docking path ends at its docked spot, not on the dock point itself.
    const path =
      scripted && scene!.id === "docking" && id !== "blocker"
        ? dockingPath(docking, id, scripted)
        : scripted;
    if (path) {
      const { heading, point, thrust, velocity } = along(path, elapsed);
      // A scene that follows Ada has no clock of its own to give a speed.
      place(id, point, heading, thrust, scene!.approach ? undefined : velocity);
    } else if (id !== "blocker" && progress.stage < STAGE_DOCKED) {
      const hold = data.hold[id];
      place(id, hold, unit({ x: -hold.x, y: -hold.y }));
    } else if (id !== "blocker") {
      const docked = dockedSpot(docking, id);
      place(id, docked.at, docked.heading);
    } else if (pilotWaits(progress)) {
      const { at, heading } = dockedSpot(docking, "miner");
      place(id, add(at, scale(-data.queued, heading)), heading);
    }
  }
  return ships;
}

/** The hub's docking places, with each regular's nose at its berth. */
const hubDocking = (progress: ProjectProgress): StoryDocking => ({
  bay: hubBay(progress),
  noses: STORY_NOSES,
});

type StoryProgress = ProjectProgress &
  Pick<GalaxyProgress, "friendStory" | "replayScene" | "stage">;

/** Where the ships are to be round `hub`; before a docking scene replays, they still wait. */
const storyPlaces = (hub: Vec, progress: StoryProgress, flight: StoryFlight): StoryShip[] =>
  storyShips(
    hub,
    progress.replayScene === "docking" ? { stage: STAGE_DOCKED - 1 } : progress,
    hubDocking(progress),
    flight.storyScene,
    flight.time,
  );

type StoryFlight = Pick<FlightState, "storyScene" | "time">;

/** The story ships as they fly, relative to the hub, so the world's seam never moves them. */
export type StoryCraft = Partial<Record<StoryShipId, StoryBody>>;
interface StoryBody extends FlyingShip {
  /** The seconds and the way a ship has been leaving. */
  leaving?: { age: number; heading: Vec };
}

/** A story ship's limits (gameplay/ships.md "Friendly flight"). */
export const CRAFT_FLIGHT = { acceleration: 400, maxSpeed: 260 };
/** How near its berth a regular counts as docked, world units. */
const DOCKED_WITHIN = 10;

const storyHub = ({ galaxy, objects }: Pick<FlightState, "galaxy" | "objects">) =>
  galaxy === CARTWHEEL_STORY_SHIPS.galaxy
    ? objects.find(({ id, kind }) => kind === "destination" && id === CARTWHEEL_STORY_SHIPS.station)
    : undefined;

/** Whether Mica's ship is away with Ada, or still on its way from her. */
const micaAway = ({ claimAllies }: Pick<FlightState, "claimAllies">): boolean =>
  [...(claimAllies?.allies ?? []), ...(claimAllies?.departures ?? [])].some(
    ({ id }) => id === "mica",
  );

/**
 * Flies the story ships to their places. One appears at rest only where Ada cannot see it, or with
 * the hub itself; else it flies in, and the blocking pilot flies out once its scene ends.
 */
export function stepStoryCraft(progress: StoryProgress, dt: number, flight: FlightState): void {
  const hub = storyHub(flight);
  if (!hub) {
    delete flight.storyCraft;
    return;
  }
  const arriving = !flight.storyCraft;
  const craft = (flight.storyCraft ??= {});
  const ada = worldDelta(flightWorldContext(flight), hub, flight.player);
  const places = storyPlaces({ x: 0, y: 0 }, progress, flight);
  if (micaAway(flight)) {
    delete craft.miner;
  }
  for (const id of ["miner", "visitor-1", "visitor-2", "blocker"] as const) {
    const place = places.find((ship) => ship.id === id);
    let body = craft[id];
    if (!place) {
      if (body) {
        const leaving = (body.leaving ??= {
          age: 0,
          heading: exitHeading({ at: ada, velocity: flight.velocity }, body),
        });
        leaving.age += dt;
        flyOut(dt, leaving, body);
        if (!shipInView(ada, STORY_DRAWN_HALF, body)) {
          delete craft[id];
        }
      }
      continue;
    }
    if (id === "miner" && micaAway(flight)) {
      continue;
    }
    if (!body) {
      const rests =
        (arriving && (id !== "blocker" || pilotWaits(progress))) ||
        !shipInView(ada, STORY_DRAWN_HALF, place);
      body = craft[id] = rests
        ? { facing: place.heading, velocity: { x: 0, y: 0 }, x: place.x, y: place.y }
        : enterFlight(ada, { reach: STORY_DRAWN_HALF, speed: CRAFT_FLIGHT.maxSpeed }, place);
    }
    delete body.leaving;
    flyTo(CRAFT_FLIGHT, dt, { at: place, facing: place.heading, velocity: place.velocity }, body);
  }
}

/** Leaves the pilot's ship at the world point where Ada let it go, to come in to its place. */
export function leavePilotShip(flight: FlightState, point: Vec): void {
  const hub = storyHub(flight);
  if (hub) {
    const world = flightWorldContext(flight);
    (flight.storyCraft ??= {}).blocker = {
      facing: unit(worldDelta(world, point, flight.player)),
      velocity: { x: 0, y: 0 },
      ...worldDelta(world, hub, point),
    };
  }
}

/** A story ship's flight in the world while Ada can see it. */
export function storyCraftAt(flight: FlightState, id: StoryShipId): FlyingShip | undefined {
  const hub = storyHub(flight);
  const body = flight.storyCraft?.[id];
  if (!hub || !body) {
    return undefined;
  }
  const { facing, velocity } = body;
  const at = worldPoint(flightWorldContext(flight), flight.player, add(hub, body));
  return shipInView(flight.player, STORY_DRAWN_HALF, at)
    ? { facing: { ...facing }, velocity: { ...velocity }, x: at.x, y: at.y }
    : undefined;
}

/** The story ships to draw round the hub: as they fly, or at their places before the first step. */
export function drawnStoryShips(
  hub: Vec,
  progress: StoryProgress,
  flight: Pick<FlightState, "claimAllies" | "storyCraft"> & StoryFlight,
): { at: Vec; heading: Vec; id: StoryShipId; thrust: number }[] {
  const { storyCraft } = flight;
  if (!storyCraft) {
    return storyPlaces(hub, progress, flight)
      .filter(({ id }) =>
        id === "blocker" ? pilotWaits(progress) : id !== "miner" || !micaAway(flight),
      )
      .map(({ heading, id, x, y }) => ({ at: { x, y }, heading, id, thrust: 0 }));
  }
  return (Object.entries(storyCraft) as [StoryShipId, StoryBody][]).map(([id, body]) => ({
    at: add(hub, body),
    heading: body.facing,
    id,
    // The hub brings in the pilot's ship, whose engine is dead.
    thrust:
      id === "blocker" && pilotWaits(progress)
        ? 0
        : Math.min(1, magnitude(body.velocity) / CRAFT_FLIGHT.maxSpeed),
  }));
}

/** Whether every regular has reached its place, as after the docking scene. */
export function storyCraftHome(progress: StoryProgress, flight: FlightState): boolean {
  return storyPlaces({ x: 0, y: 0 }, progress, flight).every((place) => {
    const body = flight.storyCraft?.[place.id];
    return !body || distance(body, place) <= DOCKED_WITHIN;
  });
}

const finite = (value: unknown): boolean => hasFiniteFields(["x", "y"], value);

export function validStoryCraft(value: unknown): value is StoryCraft {
  return (
    isRecord(value) &&
    Object.entries(value).every(
      ([id, body]) =>
        Object.hasOwn(STORY_SHIP_CRAFT, id) &&
        isRecord(body) &&
        [body, body.facing, body.velocity].every(finite) &&
        (body.leaving === undefined ||
          (isRecord(body.leaving) &&
            isNonnegative(body.leaving.age) &&
            finite(body.leaving.heading))),
    )
  );
}

/** A heading snapped to the nearest of the 16 drawn headings. */
export function drawnHeading(heading: Vec): Vec {
  const step = (Math.PI * 2) / 16;
  const angle = Math.round(Math.atan2(heading.y, heading.x) / step) * step;
  return { x: Math.cos(angle), y: Math.sin(angle) };
}

/** Whether Cartwheel's project with this id is funded. */
function cartwheelFunded(progress: ProjectProgress, id: string): boolean {
  return fundedProjects(galaxyProjects(2), progress).some((project) => project.id === id);
}

/** The hub looks worn until its Hub repairs project is funded. */
export function hubWorn(progress: ProjectProgress): boolean {
  return !cartwheelFunded(progress, "hubRepairs");
}

/** The second docking bay overlays the hub once its project is funded. */
export function hubBay(progress: ProjectProgress): boolean {
  return cartwheelFunded(progress, "dockingBay");
}
