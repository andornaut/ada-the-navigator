import { removeItem } from "@andornaut/game-kit/runtime/arrays";
import { randomInt, randomStream } from "@andornaut/game-kit/runtime/random";

export { andromedaConversation } from "../../data/andromeda.ts";
import {
  ANDROMEDA_CHAPTER,
  ANDROMEDA_CONVERSATIONS,
  ANDROMEDA_LAMPS,
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PLACES,
  ANDROMEDA_SEARCH_LINES,
  type ANDROMEDA_STATION_TOPICS,
  andromedaConversation,
  type AndromedaConversationId,
  type AndromedaLostShip,
  LAMP_PROMPTS,
} from "../../data/andromeda.ts";
import type { ConversationLine, Speaker } from "../../data/conversations.ts";
import { ECONOMY } from "../../data/economy.ts";
import { galaxyEncounters } from "../../data/enemyCatalog.ts";
import { ROUTE_POSITION } from "../../data/galaxies.ts";
import { STORY_PLACES } from "../../data/storyPlaces.ts";
import { STORY_DRAWN_HALF } from "../../data/storyShips.ts";
import type { GameContent, Vec } from "../../data/types.ts";
import { distance } from "../../lib/index.ts";
import { LATE_CHAPTER_ROUTES } from "../campaignState.ts";
import type {
  ChapterArrivalCue,
  ChapterContext,
  ChapterResult,
  ChapterRuntime,
} from "../chapterProtocol.ts";
import {
  clearLayoutObjects,
  clearOf,
  ensureDestinationAt,
  ensureRememberedDestination,
  ensureStation,
  generateChunksAround,
  placedDestination,
  placeHuntingPack,
  questGuardPlacementContext,
  removeDestination,
} from "../flight/index.ts";
import { enterFlight, type FlyingShip, flyTo, shipInView } from "../friendlyFlight.ts";
import { dueCaptain } from "../requiredCaptains.ts";
import { flightStationContext, worldStationById } from "../stations/index.ts";
import { storyPlaceClear } from "../storyPlaces.ts";
import { CRAFT_FLIGHT } from "../storyShips.ts";
import type { DialogueState, FlightState, GalaxyProgress, UseAction } from "../types.ts";
import {
  canonicalPosition,
  flightWorldContext,
  worldDelta,
  worldDistance,
  worldPoint,
} from "../world/index.ts";
import {
  admitCourierAmbush,
  advanceCourierAmbush,
  courierAmbushActor,
  type CourierAmbushLeg,
  courierAmbushLeg,
  courierAmbushMarkers,
  courierAmbushRepresented,
  courierAmbushTerrainCovered,
  courierAmbushWarningActive,
  courierAttemptStage,
  evictCourierAmbient,
  planCourierAmbush,
  setCourierSpawnReservation,
  stepCourierAmbush,
} from "./courierAmbush/index.ts";
import { positionCourier } from "./courierRun.ts";
import { guideBeaconSlotAt, storyGuideBeaconSlot } from "./guideBeacons/index.ts";
import {
  lampGround,
  type LaneLamp,
  laneLamps,
  middleLamp,
  nextLamp,
  syncLamps,
} from "./lamps/index.ts";
import {
  drawLostShips,
  lampLaneShip,
  lostShipDue,
  lostShipHeld,
  mountLostShip,
  setOffLostShip,
  stepLostShip,
} from "./lostShips/index.ts";
import {
  nearestSettlement,
  pipPartsPost,
  pipPost,
  settlementById,
  settlementsNear,
  worldNearestSettlerStation,
} from "./places/index.ts";
import type { CourierAmbushAttempt, CourierAmbushPlan } from "./state/index.ts";

export const ANDROMEDA_PARTS = "beaconParts";

const memory = (progress: GalaxyProgress) => progress.andromeda;
const remember = (progress: GalaxyProgress) => (progress.andromeda ??= {});

/**
 * One index per approved objective; the beacon repair hands over the holodisk. The lost ships,
 * their lamps and the parts share stage 4.
 */
export function andromedaObjectiveIndex(progress: GalaxyProgress): number {
  const last = ANDROMEDA_CHAPTER.objectives.length - 1;
  if (progress.questComplete) {
    return last;
  }
  const { stage } = progress;
  if (stage < 4 || lostShipDue(progress)) {
    return stage + Number(lampLaneShip(progress) !== undefined);
  }
  return Math.min(last - 1, stage + 2);
}

/** Story targets stay bound to the station and settlement accepted with Pip. */
export function andromedaObjective(context: ChapterContext): string | null {
  const { flight, progress } = context;
  const target = memory(progress);
  if (progress.questComplete) {
    return null;
  }
  switch (progress.stage) {
    case 1:
      return ANDROMEDA_PLACES.beacon;
    case 2:
      return ANDROMEDA_PLACES.pip;
    case 3:
      return target?.station ?? null;
    case 4:
      return (
        dueCaptain(5, progress)?.id ??
        (lampLaneShip(progress) && nextLamp(flight)?.id) ??
        lostShipDue(progress) ??
        target?.settlement ??
        null
      );
    case 5:
      return ANDROMEDA_PLACES.beacon;
    default:
      return null;
  }
}

/** Where the story has Pip wait beside an outpost, or null while he has no post. */
function pipPlace({ flight, progress }: ChapterContext): Vec | null {
  const { lostShipsHelped, settlement, station } = memory(progress) ?? {};
  const beacon = progress.requiredSites?.[ANDROMEDA_PLACES.beacon];
  if (!beacon || lostShipsHelped === undefined || progress.questComplete) {
    return null;
  }
  const stations = flightStationContext(flight);
  const world = flightWorldContext(flight);
  const searching = lostShipDue(progress) !== undefined;
  const outpost = searching
    ? worldStationById(stations, ECONOMY, 5, station!)
    : settlementById(stations, ECONOMY, settlement!);
  if (!outpost) {
    return null;
  }
  const point = (searching ? pipPost : pipPartsPost)(world, outpost, beacon);
  canonicalPosition(flight, point);
  return point;
}

const shipShows = (flight: FlightState, at: Vec) =>
  shipInView(
    flight.player,
    STORY_DRAWN_HALF,
    worldPoint(flightWorldContext(flight), flight.player, at),
  );

/** Pip on his way to the settlement, from where his saved place has him. */
const flyingPips = new WeakMap<FlightState, FlyingShip>();
export const flyingPip = (flight: FlightState): FlyingShip | undefined => flyingPips.get(flight);

/**
 * Pip stands at his own place until he owns up. From then he waits beside the settlers' station,
 * and after both lost ships are home beside the settlement. He moves there at once only out of
 * Ada's sight, else he flies (stepPip).
 */
function ensurePip(context: ChapterContext): void {
  const { content, flight, progress } = context;
  const id = ANDROMEDA_PLACES.pip;
  const pip = placedDestination(flight, id);
  const point = pipPlace(context);
  if (!point) {
    if (!pip) {
      ensureRememberedDestination(content, progress, id, flight);
    }
    return;
  }
  if (pip && !lostShipDue(progress) && (shipShows(flight, pip) || shipShows(flight, point))) {
    return;
  }
  flyingPips.delete(flight);
  if (pip?.x !== point.x || pip.y !== point.y) {
    removeDestination(content, id, flight);
    ensureDestinationAt(content, id, point, flight);
  }
}

/** How near his post Pip talks, and how near he rests on it, in world units. */
const PIP_THERE = 10;
const PIP_RESTS = 0.5;

/** Flies Pip to the settlement while Ada can see him or his post there. */
function stepPip(context: ChapterContext, seconds: number): void {
  const { content, flight, progress } = context;
  const pip = placedDestination(flight, ANDROMEDA_PLACES.pip);
  const point = pip && !lostShipDue(progress) ? pipPlace(context) : null;
  if (!pip || !point || (pip.x === point.x && pip.y === point.y)) {
    flyingPips.delete(flight);
    return;
  }
  const seen = shipShows(flight, pip);
  if (!seen && !shipShows(flight, point)) {
    ensurePip(context);
    return;
  }
  const world = flightWorldContext(flight);
  const { player } = flight;
  let ship = flyingPips.get(flight);
  if (!ship) {
    const goal = worldPoint(world, player, point);
    const at = worldPoint(world, player, pip);
    const size = distance(at, player);
    ship = seen
      ? {
          // He faces Ada until he sets off.
          facing: size
            ? { x: (player.x - at.x) / size, y: (player.y - at.y) / size }
            : { x: 0, y: -1 },
          velocity: { x: 0, y: 0 },
          x: at.x,
          y: at.y,
        }
      : enterFlight(player, { reach: STORY_DRAWN_HALF, speed: CRAFT_FLIGHT.maxSpeed }, goal);
    flyingPips.set(flight, ship);
  }
  const at = worldPoint(world, ship, point);
  const facing = worldDelta(world, ship, player);
  flyTo(CRAFT_FLIGHT, seconds, { at, facing }, ship);
  const place = distance(at, ship) < PIP_RESTS ? point : { x: ship.x, y: ship.y };
  canonicalPosition(flight, place);
  positionCourier(content, flight, place);
}

/** Whether Pip is at the settlement for the parts. A save without the search has him anywhere. */
function pipThere(context: ChapterContext): boolean {
  const point = pipPlace(context);
  const pip = placedDestination(context.flight, ANDROMEDA_PLACES.pip);
  return (
    !point ||
    (pip !== undefined &&
      worldDistance(flightWorldContext(context.flight), pip, point) <= PIP_THERE)
  );
}

/** Whether the parts talk opens at the place: the settlement or Pip beside it. */
const partsTalkAt = (context: ChapterContext, destination: string): boolean =>
  relevant(context.progress, "parts") &&
  (destination === ANDROMEDA_PLACES.pip || destination === memory(context.progress)?.settlement) &&
  pipThere(context);

/** The dark beacon's guide line slot: the one the save or flight holds, else the chapter's own. */
function darkBeaconSite(
  content: GameContent,
  flight: FlightState,
  retained?: Vec,
  existing?: Vec,
): Vec {
  const slot =
    (retained && guideBeaconSlotAt(flight, retained)) ??
    (existing && guideBeaconSlotAt(flight, existing)) ??
    storyGuideBeaconSlot(flight, content.tuning.chunkSize);
  return slot.point;
}

/** Whether Pip at a point keeps the story spacing and a leg from the dark beacon. */
export function pipFits({ content, flight, progress }: ChapterContext): (point: Vec) => boolean {
  const { beacon, pip } = ANDROMEDA_PLACES;
  const placed = new Map([
    [beacon, darkBeaconSite(content, flight, progress.requiredSites?.[beacon])],
  ]);
  return (point) =>
    storyPlaceClear(flightWorldContext(flight), STORY_PLACES[5]!, placed, pip, point);
}

/** Clears rocks already loaded where the lamps stand. Later ones never generate there. */
export function openLampGround(flight: FlightState): void {
  const ground = lampGround(flight);
  clearLayoutObjects(
    (object) =>
      (object.kind !== "rock" && object.kind !== "debris") ||
      ground.every((point) => clearOf(flight, ANDROMEDA_LAMPS.clearance, point, object)),
    flight,
  );
}

const swarmId = (ship: AndromedaLostShip) => `lamps:${ship}`;
const swarmSize = galaxyEncounters[ROUTE_POSITION[5]]!.find(
  ({ archetype }) => archetype === "swarm",
)!.groupSize;

/** The drones at the middle lamp of the lane under way, while that lamp is dark. */
function placeLampSwarm({ content, flight, progress }: ChapterContext): void {
  const ship = lampLaneShip(progress);
  const lane = laneLamps(flight).filter((lamp) => lamp.ship === ship);
  const middle = lane[middleLamp(lane.length)];
  if (!ship || !middle || middle.lit) {
    return;
  }
  const count = randomInt(
    randomStream(flight.seed, `andromeda:lamp-swarm:${ship}`),
    swarmSize[0],
    swarmSize[1] + 1,
  );
  placeHuntingPack(content, swarmId(ship), middle, count, flight, {
    archetype: "swarm",
    spread: ANDROMEDA_LAMPS.swarmSpread,
  });
}

/** The next dark lamp within Ada's reach, which Use lights. */
export function lampInReach(
  content: GameContent,
  flight: FlightState,
): LaneLamp<AndromedaLostShip> | undefined {
  const lamp = nextLamp(flight);
  return lamp &&
    worldDistance(flightWorldContext(flight), lamp, flight.player) <= content.tuning.talkRange
    ? lamp
    : undefined;
}

/** Lights the next lamp. The first sends the ship on its way, and the last brings it home. */
export function lightNextLamp(context: ChapterContext): void {
  const { flight, progress } = context;
  const lamp = nextLamp(flight);
  if (!lamp) {
    return;
  }
  const { index, ship } = lamp;
  const state = remember(progress);
  state.lampsLit = { ...state.lampsLit, [ship]: index + 1 };
  if (index === 0) {
    setOffLostShip(context, ship);
  }
  if (laneLamps(flight).findLast((other) => other.ship === ship)!.index === index) {
    state.lostShipsHelped = ANDROMEDA_LOST_SHIPS.indexOf(ship) + 1;
    const { settlement } = state;
    searchLines.set(
      flight,
      ANDROMEDA_SEARCH_LINES[ship].map((line) =>
        line.speaker === "pip" && settlement ? { ...line, sendsTo: settlement } : line,
      ),
    );
  }
  ensureAndromedaWorld(context);
}

const otherPrompts = new WeakMap<FlightState, number>();

/** Astra's line as the next dark lamp comes on screen. */
export function lampPrompt(
  flight: FlightState,
  { index, ship }: LaneLamp<AndromedaLostShip>,
): ConversationLine {
  const last = laneLamps(flight).findLast((lamp) => lamp.ship === ship)!.index;
  if (index === 0) {
    return LAMP_PROMPTS.first;
  }
  if (index === last) {
    return LAMP_PROMPTS.last;
  }
  if (
    index === middleLamp(last + 1) &&
    flight.objects.some(({ enemy, hp }) => enemy?.packId === swarmId(ship) && hp > 0)
  ) {
    return LAMP_PROMPTS.drones;
  }
  const spoken = otherPrompts.get(flight) ?? 0;
  otherPrompts.set(flight, spoken + 1);
  return LAMP_PROMPTS.others[spoken % LAMP_PROMPTS.others.length]!;
}

/** Prepare fixed story roles and real seeded outposts without duplicating any station. */
export function ensureAndromedaWorld(context: ChapterContext): void {
  const { content, flight, progress } = context;
  if (flight.galaxy !== 5) {
    return;
  }
  const beaconId = ANDROMEDA_PLACES.beacon;
  const existing = flight.objects.find(
    (object) => object.kind === "destination" && object.id === beaconId,
  );
  const retained = progress.requiredSites?.[beaconId];
  const point = darkBeaconSite(content, flight, retained, existing);
  if (retained?.x !== point.x || retained.y !== point.y) {
    (progress.requiredSites ??= {})[beaconId] = { ...point };
  }
  if (existing && (existing.x !== point.x || existing.y !== point.y)) {
    removeItem(existing, flight.objects);
  }
  ensureDestinationAt(content, beaconId, point, flight);
  if (syncLamps(flight, progress)) {
    openLampGround(flight);
  }
  ensurePip(context);
  mountLostShip(context);
  const target = memory(progress);
  if (target?.station) {
    ensureStation(content, target.station, flight);
  }
  const nearby = settlementsNear(
    flightStationContext(flight),
    ECONOMY,
    content.tuning.chunkSize * 2,
    flight.player,
  );
  const accepted =
    target?.settlement && settlementById(flightStationContext(flight), ECONOMY, target.settlement);
  if (accepted && !nearby.some((site) => site.id === accepted.id)) {
    nearby.push(accepted);
  }
  for (const site of nearby) {
    const place = ensureDestinationAt(content, site.id, site, flight);
    place.role = ANDROMEDA_PLACES.settlement;
  }
}

function dialogue(context: ChapterContext, id: AndromedaConversationId): DialogueState {
  const entry = andromedaConversation(context.progress, id);
  return {
    choices: [{ id: "continue", label: entry.action ?? context.content.labels.next }],
    context: `andromeda:${id}`,
    text: entry.lines
      .map((line) => (line.speaker ? `${line.speaker}: ${line.text}` : line.text))
      .join("\n\n"),
    title: entry.party,
  };
}

/** The panel of the Wick or Pip exchange a dialogue context names. */
export function andromedaPanel(
  chapter: ChapterContext,
  context: string,
): DialogueState | undefined {
  const id = /^andromeda:([A-Za-z]+)$/u.exec(context)?.[1];
  return id && Object.hasOwn(ANDROMEDA_CONVERSATIONS, id)
    ? dialogue(chapter, id as AndromedaConversationId)
    : undefined;
}

function relevant(progress: GalaxyProgress, id: AndromedaConversationId): boolean {
  switch (id) {
    case "arrival":
      return progress.stage === 0 && !progress.introduced;
    case "dent":
      return progress.stage === 1 || progress.stage === 2;
    case "confession":
      return progress.stage === 1 || progress.stage === 2;
    case "ownsUp":
      return progress.stage === 3;
    case "parts":
      return (
        progress.stage === 4 && !lostShipDue(progress) && Boolean(memory(progress)?.settlement)
      );
    case "firstLostShip":
    case "secondLostShip":
      return lostShipDue(progress) === id && !lampLaneShip(progress);
    case "repaired":
      return progress.stage === 5 && progress.questItem === ANDROMEDA_PARTS;
  }
  return false;
}

/** The interaction label describes the same due action as Use, without mutating progress. */
export function andromedaAction(
  context: ChapterContext,
  destination: string,
): UseAction | undefined {
  const { flight, progress } = context;
  if (flight.galaxy !== 5) {
    return undefined;
  }
  const target = memory(progress);
  if (
    (progress.stage === 0 &&
      worldStationById(flightStationContext(flight), ECONOMY, 5, destination)) ||
    (progress.stage === 3 && destination === target?.station) ||
    partsTalkAt(context, destination) ||
    (destination === lostShipDue(progress) &&
      !lampLaneShip(progress) &&
      !lostShipHeld(progress, destination)) ||
    (destination === ANDROMEDA_PLACES.pip && relevant(progress, "confession"))
  ) {
    return "talk";
  }
  if (
    progress.stage === 5 &&
    destination === ANDROMEDA_PLACES.beacon &&
    progress.questItem === ANDROMEDA_PARTS
  ) {
    return "deliver";
  }
  if (destination === ANDROMEDA_PLACES.beacon && relevant(progress, "dent")) {
    return "use";
  }
  return undefined;
}

/** The Wick exchange due at a real station visit. */
export function andromedaStationTopic(
  { flight, progress }: ChapterContext,
  destination: string,
): (typeof ANDROMEDA_STATION_TOPICS)[number] | undefined {
  if (flight.galaxy !== 5) {
    return undefined;
  }
  if (
    relevant(progress, "arrival") &&
    worldStationById(flightStationContext(flight), ECONOMY, 5, destination)
  ) {
    return "arrival";
  }
  return progress.stage === 3 && destination === memory(progress)?.station ? "ownsUp" : undefined;
}

/** Talk never charges for the chapter or introduces an optional-task prerequisite. */
export function useAndromeda(
  context: ChapterContext,
  destination: string,
): ChapterResult | undefined {
  const { flight, progress } = context;
  if (flight.galaxy !== 5) {
    return undefined;
  }
  const topic = andromedaStationTopic(context, destination);
  if (topic) {
    return { dialogue: dialogue(context, topic) };
  }
  if (destination === ANDROMEDA_PLACES.beacon && relevant(progress, "dent")) {
    return { dialogue: dialogue(context, "dent") };
  }
  if (destination === ANDROMEDA_PLACES.pip && relevant(progress, "confession")) {
    return { dialogue: dialogue(context, "confession") };
  }
  if (partsTalkAt(context, destination)) {
    return { dialogue: dialogue(context, "parts") };
  }
  const ship = lostShipDue(progress);
  if (ship && destination === ship && relevant(progress, ship) && !lostShipHeld(progress, ship)) {
    return { dialogue: dialogue(context, ship) };
  }
  if (destination === ANDROMEDA_PLACES.beacon && relevant(progress, "repaired")) {
    return { ...finishAndPrepare(context, "repaired"), dialogue: dialogue(context, "repaired") };
  }
  return undefined;
}

function finish(context: ChapterContext, id: AndromedaConversationId): ChapterResult {
  const { flight, progress } = context;
  switch (id) {
    case "arrival":
      progress.introduced = true;
      progress.stage = 1;
      break;
    case "dent":
      progress.stage = 2;
      break;
    case "confession":
      remember(progress).station = worldNearestSettlerStation(
        flightStationContext(flight),
        ECONOMY,
        flight.player,
      ).id;
      progress.stage = 3;
      break;
    case "ownsUp": {
      const stationContext = flightStationContext(flight);
      const station = worldStationById(stationContext, ECONOMY, 5, memory(progress)!.station!);
      if (!station) {
        break;
      }
      const settlement = nearestSettlement(stationContext, ECONOMY, station);
      drawLostShips(context, [station, settlement]);
      Object.assign(remember(progress), { lostShipsHelped: 0, settlement: settlement.id });
      progress.stage = 4;
      searchLines.set(flight, ANDROMEDA_SEARCH_LINES.ownsUp);
      break;
    }
    case "firstLostShip":
    case "secondLostShip": {
      const state = remember(progress);
      state.lampsLit = { ...state.lampsLit, [id]: 0 };
      syncLamps(flight, progress);
      placeLampSwarm(context);
      break;
    }
    case "parts": {
      progress.questItem = ANDROMEDA_PARTS;
      progress.stage = 5;
      const prior = andromedaCourierAttempt(progress);
      if (prior && !prior.leg) {
        finishCourierAmbush(context);
      }
      reserveAndromedaCourier(context);
      break;
    }
    case "repaired":
      progress.questItem = null;
      progress.stage = 6;
      finishCourierAmbush(context);
      // Pip hands over the holodisk in the same conversation, so Close and Skip still reach it.
      return { complete: true, holodisk: { handover: true } };
  }
  return {};
}

function finishAndPrepare(context: ChapterContext, id: AndromedaConversationId): ChapterResult {
  const result = finish(context, id);
  ensureAndromedaWorld(context);
  return result;
}

const searchLines = new WeakMap<FlightState, readonly ConversationLine[]>();

/** The radio lines after a step of the search, once. */
export function takeAndromedaSearchLines(
  flight: FlightState,
): readonly ConversationLine[] | undefined {
  const lines = searchLines.get(flight);
  searchLines.delete(flight);
  return lines;
}

const mounted = new WeakMap<ChapterContext["flight"], string>();

/** Page nearby settlements when Ada enters another world chunk or accepts a new target. */
export function pageAndromedaWorld(context: ChapterContext): void {
  if (context.flight.galaxy !== 5) {
    return;
  }
  const { chunkSize } = context.content.tuning;
  const { player } = context.flight;
  const target = memory(context.progress);
  const key =
    `${Math.floor(player.x / chunkSize)},${Math.floor(player.y / chunkSize)}:` +
    `${target?.station ?? ""}:${target?.settlement ?? ""}`;
  if (mounted.get(context.flight) === key) {
    return;
  }
  ensureAndromedaWorld(context);
  mounted.set(context.flight, key);
}

/** Only the central model's validated offered choice advances a story panel. */
export function chooseAndromeda(
  context: ChapterContext,
  panel: DialogueState,
  choice: string,
): ChapterResult | undefined {
  if (context.flight.galaxy !== 5) {
    return undefined;
  }
  const parsed = /^andromeda:([A-Za-z]+)$/u.exec(panel.context);
  if (choice !== "continue" || !parsed || !Object.hasOwn(ANDROMEDA_CONVERSATIONS, parsed[1]!)) {
    return undefined;
  }
  const id = parsed[1] as AndromedaConversationId;
  const { progress } = context;
  if (id === "repaired" && progress.holodisk) {
    return { dialogue: dialogue(context, "holodisk") };
  }
  if (id === "holodisk") {
    return progress.holodisk ? { holodiskMemory: true } : undefined;
  }
  return relevant(progress, id) ? finishAndPrepare(context, id) : undefined;
}

const courierProgress = new WeakMap<FlightState, GalaxyProgress>();
const courierPlans = new WeakMap<
  FlightState,
  { readonly leg: CourierAmbushLeg; readonly plan: CourierAmbushPlan | null }
>();
const courierWarnings = new WeakSet<FlightState>();

/** Playback belongs to GameModel's flight conversation director. The save stores the phase. */
export function takeAndromedaCourierWarning(flight: FlightState) {
  return courierWarnings.delete(flight)
    ? {
        speaker: "astra" as const,
        text:
          attemptFor(flight)?.leg === "parts"
            ? "Fighters on both sides."
            : "Fighters on both sides. Keep going toward the settlement.",
      }
    : undefined;
}

export function andromedaCourierAttempt(
  progress: GalaxyProgress,
): CourierAmbushAttempt | undefined {
  return memory(progress)?.courierAmbush;
}

function attemptFor(flight: FlightState): CourierAmbushAttempt | undefined {
  const progress = courierProgress.get(flight);
  return progress && andromedaCourierAttempt(progress);
}

export function andromedaCourierActor(flight: FlightState, id: string) {
  return courierAmbushActor(attemptFor(flight), id);
}

export function andromedaCourierMarkers(flight: FlightState) {
  return courierAmbushMarkers(attemptFor(flight));
}

function finishCourierAmbush({ flight, progress }: ChapterContext): void {
  const attempt = memory(progress)?.courierAmbush;
  if (attempt && "plan" in attempt && attempt.state.phase !== "ended") {
    remember(progress).courierAmbush = { ...attempt, state: { phase: "ended" } };
  }
  courierWarnings.delete(flight);
  setCourierSpawnReservation(flight, undefined);
}

/** Old pending attempts keep their original leg and can only be spent once. */
function courierStepDue(
  progress: GalaxyProgress,
  attempt: CourierAmbushAttempt | undefined,
): boolean {
  return (
    progress.stage === courierAttemptStage(attempt) &&
    (progress.stage === 4 || progress.questItem === ANDROMEDA_PARTS)
  );
}

function reserveAndromedaCourier(context: ChapterContext): void {
  const { content, flight, progress } = context;
  const attempt = andromedaCourierAttempt(progress);
  if (!courierStepDue(progress, attempt)) {
    return;
  }
  if (attempt) {
    if ("plan" in attempt && attempt.state.phase !== "ended") {
      setCourierSpawnReservation(flight, attempt.plan);
    }
    return;
  }
  const leg = courierAmbushLeg(flight, progress);
  if (!leg) {
    return;
  }
  // Test the ordinary allocation and existing objects before protecting future seeded space. Ada
  // commits the leg at its origin, so seeded content where she has never flown can already be
  // placed near the footprint: the reservation clears it, as unloading would.
  const placement = questGuardPlacementContext(content, flight);
  const candidate = admitCourierAmbush(
    {
      ...placement,
      ignoreAmbient: true,
      plannedClear: () => true,
      playerAbsent: true,
      stage: progress.stage,
    },
    leg,
    undefined,
  );
  if (candidate && "packs" in candidate) {
    setCourierSpawnReservation(flight, candidate.attempt.plan);
    evictCourierAmbient(placement, candidate.attempt.plan);
  }
}

function mountAndromeda(context: ChapterContext): void {
  const { flight, progress } = context;
  courierProgress.set(flight, progress);
  // A real new flight clears open-space encounters. Continue retains their live or paged actors.
  if (flight.time === 0 && attemptFor(flight) && !courierAmbushRepresented(flight)) {
    finishCourierAmbush(context);
  }
  if (courierAmbushWarningActive(attemptFor(flight))) {
    courierWarnings.add(flight);
  }
  reserveAndromedaCourier(context);
  ensureAndromedaWorld(context);
  // A new flight finds the drones back at a lamp that is still dark.
  if (flight.time === 0) {
    placeLampSwarm(context);
  }
}

function stepCourierAmbushLeg(context: ChapterContext, seconds: number, previous: Vec): void {
  const { content, flight, progress } = context;
  let attempt = andromedaCourierAttempt(progress);
  if (!courierStepDue(progress, attempt)) {
    return;
  }
  courierProgress.set(flight, progress);
  const clock = { ...flightWorldContext(flight), player: flight.player, previous, seconds };
  if (attempt?.state.phase === "ended" || attempt?.state.phase === "skipped") {
    return;
  }
  if (!attempt) {
    let geometry = courierPlans.get(flight);
    if (!geometry) {
      const leg = courierAmbushLeg(flight, progress);
      if (!leg) {
        return;
      }
      geometry = { leg, plan: planCourierAmbush(flightWorldContext(flight), leg) };
      courierPlans.set(flight, geometry);
    }
    const { leg, plan } = geometry;
    if (plan && stepCourierAmbush(clock, plan, { phase: "armed" }).phase === "armed") {
      return;
    }
    // The planned footprint reaches past Ada's generated chunks at the warning line, so its
    // pairs' and exit's terrain is generated before the coverage check.
    if (plan) {
      for (const point of [...plan.pairs.map(({ centre }) => centre), plan.escape.to]) {
        generateChunksAround(content, point, flight);
      }
    }
    const allocation = admitCourierAmbush(
      {
        ...questGuardPlacementContext(content, flight),
        plannedClear: (plan) => courierAmbushTerrainCovered(context, plan),
        stage: progress.stage,
      },
      leg,
      undefined,
    );
    if (!allocation) {
      return;
    }
    attempt = allocation.attempt;
    if ("packs" in allocation) {
      const combat = (flight.combat ??= { initialPackSizes: {}, routeEncounters: [] });
      for (const pack of allocation.packs) {
        combat.initialPackSizes[pack] = 2;
      }
      flight.objects.push(...allocation.actors);
    }
  }
  const next = advanceCourierAmbush(clock, progress.stage, attempt);
  remember(progress).courierAmbush = next.attempt;
  if (next.attempt.state.phase === "skipped" || next.attempt.state.phase === "ended") {
    setCourierSpawnReservation(flight, undefined);
  }
  if (next.warning) {
    courierWarnings.add(flight);
  }
}

/** Arrival speaks in flight. Only Use can open and complete the corresponding exchange. */
export function stepAndromeda(
  context: ChapterContext,
  seconds = 0,
  previous = context.flight.player,
): ChapterArrivalCue | undefined {
  const { content, flight, progress } = context;
  if (flight.galaxy !== 5) {
    return undefined;
  }
  if (seconds > 0) {
    stepCourierAmbushLeg(context, seconds, previous);
    stepLostShip(seconds, flight);
    stepPip(context, seconds);
  }
  const inRange = (point: Vec) => distance(point, flight.player) <= content.tuning.talkRange;
  const cue = (id: "arrival" | "dent", speaker: Speaker, place: Vec & { id: string }) => ({
    id: `chapter:andromeda:${id}:approach`,
    line: { speaker, text: ANDROMEDA_CONVERSATIONS[id].lines[0].text },
    place: place.id,
    relevant: () =>
      (id === "dent" ? progress.stage === 1 : relevant(progress, id)) && inRange(place),
  });
  if (relevant(progress, "arrival")) {
    const station = flight.objects.find(
      (place) => place.kind === "station" && progress.stations.includes(place.id) && inRange(place),
    );
    if (station) {
      return cue("arrival", "settler", station);
    }
  }
  if (progress.stage === 1) {
    const beacon = flight.objects.find((place) => place.id === ANDROMEDA_PLACES.beacon);
    if (beacon && inRange(beacon)) {
      return cue("dent", "ada", beacon);
    }
  }
  return undefined;
}

export const ANDROMEDA_RUNTIME: ChapterRuntime = {
  action: andromedaAction,
  afterStep: stepAndromeda,
  beforeStep: pageAndromedaWorld,
  choose: chooseAndromeda,
  galaxy: 5,
  init: mountAndromeda,
  objective: andromedaObjective,
  route: LATE_CHAPTER_ROUTES[5],
  use: useAndromeda,
};
