import { isPositive } from "@andornaut/game-kit/runtime/json";
import { type Random, seededRandom, shuffled } from "@andornaut/game-kit/runtime/random";

import { CAST, SPEAKER_CAST } from "../../../data/cast.ts";
import {
  contextualFlightQuips,
  contextualFlightReaction,
  FLIGHT_REACTION_EVENTS,
  flightQuipId,
  type FlightReaction,
  flightReactionId,
} from "../../../data/contextualFlightQuips.ts";
import {
  ARCHIE_NAMED,
  BOX_PRIORITIES,
  type Conversation,
  CONVERSATION_TUNING,
  type ConversationLine,
  conversationLineDuration,
  type EncounterCue,
  type JobMoment,
  type Lesson,
  type NoticeRank,
  type Speaker,
  SPEAKERS,
} from "../../../data/conversations.ts";
import {
  type PoiApproachKind,
  poiApproachPool,
  poiDiscoveryPool,
  type PoiLoreCue,
} from "../../../data/poiDiscoveryLore.ts";
import type { DialogueCategory } from "../../../data/taskCategories.ts";
import type { GalaxyNumber, Vec } from "../../../data/types.ts";
import { CHARTING_RADIUS } from "../../../data/world.ts";
import { liveEnemy } from "../../geography.ts";
import type { PhantomChatter } from "../../phantom/index.ts";
import { holodisksHeld } from "../../progress.ts";
import type { ScanOutcome } from "../../scanOutcomes.ts";
import { scanOutcomeLines } from "../../scanOutcomeSpeech.ts";
import type { FlightState, GalaxyProgress, SpaceObject } from "../../types.ts";
import { nearestImage, type WorldContext, worldDistance } from "../../world/index.ts";

// The in-flight conversation box's schedule (gameplay/rules.md "Astra and Penny in flight"):
// one conversation at a time. A conversation starts only once the conversation gap
// (CONVERSATION_TUNING.gapSeconds) of running flight time has passed since the previous one
// ended; when several wait, the highest priority (BOX_PRIORITIES) starts first, and none
// interrupts another. Story and quest dialogue that Ada's own action or arrival triggers is
// immediate: it shows at once, setting aside a gap-paced line or lower-priority immediate one,
// which resumes after it, and its end leaves the gap alone. A repeatable line plays again only
// once Ada is the repeat distance from where its key last played and the repeat time has passed.
// Each request carries its trigger, which it re-checks against the current facts whenever it
// could show, and a request whose trigger no longer holds is dropped. Each line shows for its
// time or until tapped. The director only advances while the flight runs, so pausing, a story
// panel or a station card freezes it, and a flight's start or end (a launch, a quantum jump
// arrival or an emergency jump) clears the gap and the repeat memory. A repeating trigger's pool
// waits as one request and shows one variant, drawn as it starts: the pool plays in a shuffled
// order, never one variant twice in a row, and reshuffles once all have played.

/** Optional lines re-read the actual subject's eligibility even while interrupted. */
export interface PoiApproach {
  readonly instance: string;
  readonly kind: PoiApproachKind;
  readonly onFirstShowing?: () => void;
  readonly relevant: () => boolean;
}

export interface PoiConfirmation {
  readonly cue: PoiLoreCue;
  readonly onFirstShowing?: () => void;
  readonly relevant?: () => boolean;
}

/** What the flight did and what is around Ada this step. */
export interface ConversationFacts {
  readonly achievementCovered?: boolean;
  readonly aimed: boolean;
  /** A live capital ship is on screen or shows its edge marker. */
  readonly capitalInSight: boolean;
  /** A Scan added an unsold chart since the last step: Astra's chart hint plays once a save. */
  readonly chartedForSale?: boolean;
  readonly collectedStardust: boolean;
  readonly quietFlightQuip?: () => boolean;
  readonly desktopDialogue?: boolean;
  readonly docked: boolean;
  /** First-meeting cues this step, in the current galaxy. */
  readonly encounters: readonly EncounterCue[];
  /** Where this step's flying began: a jump, launch or load moves Ada between steps, not in one. */
  readonly flownFrom?: Vec;
  /** Frigates whose battles are in sight, with liveness checked again at presentation. */
  readonly frigatesInSight: readonly { readonly id: string; readonly live: () => boolean }[];
  /** A live enemy presses Ada (flight.ts dronesNear); damage from debris or hazards is not one. */
  readonly dronesNear: boolean;
  /**
   * Destinations whose blocking guard was cued this step (flight.ts cueGuards), each with a
   * uniform pick in [0, 1) that chooses its guard line.
   */
  readonly guardCues: readonly { readonly destination: string; readonly pick: number }[];
  /** A heavy was disabled this step, its hull holding. */
  readonly heavyDisabled: boolean;
  /** Holodisks Ada holds: every galaxy's recovered one. */
  readonly holodisks: number;
  /** Ada is inside a space current. */
  readonly inCurrent: boolean;
  readonly inDanger: boolean;
  /** Held-job moments this step; jobComplete asks Astra for a lore line. */
  readonly jobMoments: readonly (JobMoment | "jobComplete")[];
  readonly moved: boolean;
  /** Destinations and stations mapped this step, destinations by id. */
  readonly newlyMapped: readonly string[];
  /** Authored roles for procedural story sites whose actual IDs differ from the copy key. */
  readonly mappedStoryRoles?: ReadonlyMap<string, string>;
  readonly newStation: boolean;
  /** Undiscovered points of interest within Penny's range, nearest first. */
  readonly pennyPoints: readonly string[];
  /** Live range and presence of an exact Penny target, even after it becomes known. */
  readonly pennyTargetInRange?: (id: string) => boolean;
  /** Ada's world position, which the repeat memory measures from. */
  readonly position: Vec;
  readonly poiAmbient?: () => Conversation | undefined;
  readonly poiApproach?: PoiApproach;
  readonly poiConfirmations?: readonly PoiConfirmation[];
  readonly poiVisit?: (id: string) => Pick<Request, "onFirstShowing" | "relevant"> | undefined;
  /** Shield over its capacity, 0 to 1. */
  readonly shieldFraction: number;
  readonly stardustInSight: boolean;
  /** Stations mapped this step, the hub included, by id. */
  readonly stationsDiscovered: readonly string[];
  /** A newly mapped, canonically resolved friendly station. */
  readonly friendlyStationsMapped?: readonly string[];
  /** Mapped stations, the hub included, within station discovery range of Ada, by id. */
  readonly stationsNear: readonly string[];
  /** The flight's topology, for the straight-line distance the repeat memory measures. */
  readonly world: WorldContext;
}

export interface ConversationEligibilityFacts {
  readonly galaxy: GalaxyNumber | null;
  readonly holodisks: number;
  readonly questComplete: boolean;
  readonly resolved: boolean;
}

interface ShowingConversation {
  readonly achievement?: true;
  readonly taskCategory?: DialogueCategory;
  readonly discoveryFadeEnd?: number;
  readonly conversation: Conversation;
  /** Seconds the current line has shown. */
  readonly elapsed: number;
  /** The instance that was marked seen: the id, or Penny's per point of interest. */
  readonly instance: string;
  readonly line: ConversationLine;
  readonly lineIndex: number;
}

function fadesAfterLine(conversation: Conversation, index: number): boolean {
  const { lines, trigger } = conversation;
  return (
    (trigger.kind === "mapped" || trigger.kind === "stationMapped") && index === lines.length - 1
  );
}

/** Whether a request's trigger still holds in this step's facts. */
type Holds = (facts: ConversationFacts) => boolean;

interface Request {
  readonly taskCategory?: DialogueCategory;
  readonly achievement?: { readonly name: string; readonly finished: () => void };
  readonly conversation: Conversation;
  /** Its trigger, re-checked whenever it could show; a request whose trigger lapsed is dropped. */
  readonly holds: Holds;
  /**
   * Story or quest dialogue that Ada's own action or arrival triggers: it shows at once, without
   * waiting for the conversation gap, and its end does not restart the gap.
   */
  readonly immediate?: true;
  readonly instance: string;
  readonly nextLineHolds?: Holds;
  readonly onFinished?: () => void;
  readonly onFirstShowing?: () => void;
  /** Penny's point of interest; one waits at a time. */
  readonly point?: string;
  readonly optional?:
    "guidance" | "reaction" | "approach" | "ambient" | "chapterArrival" | "contextual";
  /** Transient presentation guard for a committed event that remains relevant. */
  readonly ready?: () => boolean;
  readonly relevant?: () => boolean;
  /** Where a conversation set aside for an immediate one resumes. */
  readonly resume?: {
    readonly elapsed: number;
    readonly exposed: boolean;
    readonly line: number;
    readonly lineExposed: boolean;
  };
  /**
   * An answer to Ada's own press (a scan receipt or a Use answer), which ranks as a game-state
   * notice: below warnings, above every other line. Each press gets its answer, so the repeat memory skips it.
   */
  readonly notice?: true;
  /** The repeat memory's key for a pool the data does not declare as one. */
  readonly repeatKey?: string;
  /**
   * A live encounter instruction, a boss's wave line or a low shield over the finale's opening
   * chatter precedes other warnings.
   */
  readonly timedWarning?: true;
  readonly variants?: readonly Conversation[];
}

/** A one-time event's reaction waiting for the optional slot. */
interface WaitingReaction {
  readonly event: FlightReaction;
  readonly ready: () => boolean;
  readonly relevant: () => boolean;
}

interface Active extends Request {
  elapsed: number;
  exposed: boolean;
  line: number;
  lineExposed: boolean;
}

const fundingOrAchievement = (request: Request): boolean =>
  Boolean(request.achievement) || request.conversation.trigger.kind === "funded";

/** The chatter that opens the finale's battle, which only a low shield interrupts. */
const openingChatter = ({ conversation: { trigger } }: Request): boolean =>
  trigger.kind === "chapter" &&
  trigger.galaxy === 6 &&
  (trigger.id === "battleAllies" || trigger.id === "battleAlone");

/** A request's place in BOX_PRIORITIES, highest first. */
const rank = (
  request: Pick<Request, "achievement" | "conversation" | "notice" | "optional" | "timedWarning">,
) => {
  if (request.achievement) {
    return BOX_PRIORITIES.indexOf("lesson") - 0.25;
  }
  if (request.optional === "chapterArrival") {
    return BOX_PRIORITIES.indexOf("notice") + 0.5;
  }
  if (request.optional === "guidance") {
    return BOX_PRIORITIES.indexOf("lesson") - 0.125;
  }
  const base = BOX_PRIORITIES.indexOf(request.notice ? "notice" : request.conversation.priority);
  const optional =
    request.optional === "approach"
      ? 0.25
      : request.optional === "ambient"
        ? 0.5
        : request.optional === "contextual"
          ? 0.75
          : 0;
  return base + optional - (request.timedWarning ? 0.25 : 0);
};

/**
 * Whether a data trigger is story or quest dialogue that Ada's own action or arrival brings: a
 * chapter event, her tow attaching to a held job's craft, or a bounty completing. Arrival and meeting lines rank as
 * lore and wait for the gap.
 */
function immediateTrigger(trigger: Conversation["trigger"]): boolean {
  return trigger.kind === "chapter" || trigger.kind === "job";
}

/** An event's trigger, such as an arrival or a newly mapped place, which keeps holding. */
const always: Holds = () => true;
/** Drones pressing Ada in danger: the drone warning's and Archie's broadcast's trigger. */
const dronesPress: Holds = (facts) => facts.inDanger && facts.dronesNear;

/** Outside the charting circle, by distance from the galaxy's origin. */
const beyondCircle = ({ x, y }: Vec): boolean => Math.hypot(x, y) > CHARTING_RADIUS;

// Timers sum many frame slices, so a deadline counts as reached within float error.
const EPSILON = 1e-9;

/** Penny's instance for one point of interest. */
export function pennyInstance(galaxy: GalaxyNumber, point: string): string {
  return `penny:${galaxy}:${point}`;
}

/**
 * The name on a speaker's tab: a cast member's own name in place of the copy's role label, and the
 * Archie's unknown until the third holodisk is in.
 */
export function speakerName(
  progress: Readonly<Partial<Record<GalaxyNumber, Pick<GalaxyProgress, "holodisk">>>>,
  speaker: Speaker,
): string {
  const cast = SPEAKER_CAST[speaker];
  if (cast) {
    return CAST[cast].name;
  }
  return speaker === "archie" && holodisksHeld(progress) >= ARCHIE_NAMED.holodisks
    ? ARCHIE_NAMED.name
    : SPEAKERS[speaker].name;
}

/** Whether an object is a frigate or capital still fighting, whose sighting can be cued. */
export function liveHeavy(archetype: "capital" | "frigate", object: SpaceObject): boolean {
  return object.enemy?.archetype === archetype && !object.enemy.disabled && liveEnemy(object);
}

/**
 * Undiscovered points of interest within Penny's range of Ada, even off screen, nearest first:
 * unmapped destinations, the guarded holodisk while its waypoint shows, undiscovered stations
 * and the uncharted landmarks or off-page stations given.
 */
export function pennyPoints(
  {
    flight,
    holodiskWaypoint,
    progress,
    range,
    worldSide,
  }: {
    readonly progress: Pick<GalaxyProgress, "known" | "stations">;
    readonly holodiskWaypoint: boolean;
    readonly flight: Pick<FlightState, "objects" | "player">;
    /** The radar's points of interest range. */
    readonly range: number;
    readonly worldSide?: number | undefined;
  },
  candidates: readonly (Vec & { readonly id: string })[],
): string[] {
  const distance = (point: Vec) => {
    const at =
      worldSide === undefined ? point : nearestImage(worldSide, flight.player, point).point;
    return Math.hypot(at.x - flight.player.x, at.y - flight.player.y);
  };
  return [
    ...flight.objects.filter((object) =>
      object.kind === "destination"
        ? object.id === "holodisk"
          ? holodiskWaypoint
          : !progress.known.includes(object.id)
        : object.kind === "station" && !progress.stations.includes(object.id),
    ),
    ...candidates,
  ]
    .filter((point) => distance(point) <= range)
    .sort((a, b) => distance(a) - distance(b))
    .map((point) => point.id);
}

export class ConversationDirector {
  private active: Active | null = null;
  /** Running flight seconds since the last gap-paced conversation ended. */
  private sinceEnded = Number.POSITIVE_INFINITY;
  /** Running flight seconds since the last reset, the repeat memory's clock. */
  private flightTime = 0;
  /** Where and when each repeatable key last played since the last reset. */
  private memory = new Map<string, { readonly at: Vec; readonly time: number }>();
  private readonly conversations: readonly Conversation[];
  /** Each pool's variants still to play in this shuffle, by index, and the last one drawn. */
  private readonly decks = new Map<string, { order: number[]; last: number | null }>();
  private done: Record<Lesson, boolean> = {
    aim: false,
    dock: false,
    move: false,
    scan: false,
    stardust: false,
  };
  /** Danger since it last cleared: a fight, which a low shield warns of once. */
  private inFight = false;
  /** This fight's drones were called out. */
  private dronesCalled = false;
  /** Seconds until Penny can sense another point. */
  private pennyWait = 0;
  private playedThisFlight = new Set<string>();
  /** Penny's sensed points since the last takeSensed, as their instances. */
  private sensedPoints: string[] = [];
  /** Mapped stations in range last step; null until the flight's first step. */
  private nearStations: ReadonlySet<string> | null = null;
  private queue: Request[] = [];
  /** One-time reactions whose event occurred while the optional slot was taken, in event order. */
  private waitingReactions: WaitingReaction[] = [];
  private quietFor = 0;
  private random: Random;
  private galaxy: GalaxyNumber | null = null;
  private seen: string[];
  private shieldWarned = false;
  private scanLessonAfterPenny = false;
  private scanLessonValid: () => boolean = () => true;
  private eligibilityReader: (() => ConversationEligibilityFacts) | undefined;
  private latestFacts: ConversationFacts | undefined;
  private readonly handledScanOutcomes = new WeakSet<ScanOutcome>();
  private scanOutcomeSequence = 0;

  /**
   * seen is the saved list, which the director extends as conversations show; random shuffles the
   * pools until a flight gives its own.
   */
  constructor(
    conversations: readonly Conversation[],
    seen: string[],
    random: Random = seededRandom(1),
  ) {
    this.conversations = conversations;
    this.seen = seen;
    this.random = random;
  }

  /** Reads live model facts at every display, navigation and scheduling boundary. */
  setEligibilityReader(read: () => ConversationEligibilityFacts): void {
    this.eligibilityReader = read;
    this.revalidate();
  }

  private eligible(conversation: Conversation): boolean {
    const facts: Partial<ConversationEligibilityFacts> = this.eligibilityReader?.() ?? {
      galaxy: this.galaxy,
      ...(this.latestFacts ? { holodisks: this.latestFacts.holodisks } : {}),
    };
    if (facts.galaxy === null || facts.galaxy !== this.galaxy) {
      return false;
    }
    const rule = conversation.eligibility;
    if (
      (rule?.minHolodisks !== undefined && !(facts.holodisks! >= rule.minHolodisks)) ||
      (rule?.maxHolodisks !== undefined && !(facts.holodisks! <= rule.maxHolodisks)) ||
      (rule?.questComplete !== undefined && facts.questComplete !== rule.questComplete) ||
      (rule?.resolved !== undefined && facts.resolved !== rule.resolved)
    ) {
      return false;
    }
    const trigger = conversation.trigger;
    if (trigger.kind === "lesson" && trigger.lesson === "scan") {
      return !this.done.scan && this.scanLessonValid();
    }
    return (
      trigger.kind !== "archie" ||
      (trigger.held === facts.holodisks &&
        (trigger.galaxy === undefined || trigger.galaxy === facts.galaxy))
    );
  }

  private revalidate(): void {
    this.waitingReactions = this.waitingReactions.filter((waiting) => waiting.relevant());
    this.prune((request) =>
      this.latestFacts
        ? this.valid(this.latestFacts, request)
        : this.eligible(request.conversation) && request.relevant?.() !== false,
    );
    if (
      this.active &&
      (!this.eligible(this.active.conversation) ||
        this.active.relevant?.() === false ||
        (this.active.line > 0 && !this.active.lineExposed && !this.nextLineValid(this.active)) ||
        (this.active.optional === "ambient" && this.latestFacts?.inDanger))
    ) {
      this.close();
    }
  }

  /** Keeps the waiting requests that pass; a dropped set-aside line has ended. */
  private prune(keep: (request: Request) => boolean): void {
    this.queue = this.queue.filter((request) => {
      if (keep(request)) {
        return true;
      }
      if (request.resume) {
        this.ended(request, request.resume.exposed);
      }
      return false;
    });
  }

  /** The line showing ends or is dropped. */
  private close(): void {
    const active = this.active;
    if (active) {
      this.active = null;
      this.ended(active, active.exposed);
    }
  }

  /** A conversation that showed has ended: a gap-paced one starts the gap again. */
  private ended(request: Request, exposed: boolean): void {
    if (!exposed) {
      return;
    }
    this.quietFor = 0;
    if (!request.immediate) {
      this.sinceEnded = 0;
    }
  }

  get showing(): ShowingConversation | null {
    this.revalidate();
    const active = this.active;
    if (active?.ready?.() === false) {
      return null;
    }
    if (active && this.latestFacts?.achievementCovered && fundingOrAchievement(active)) {
      return null;
    }
    const line = active?.conversation.lines[active.line];
    if (active && line) {
      active.lineExposed = true;
    }
    if (active && line && !active.exposed) {
      active.exposed = true;
      this.markSeen(active);
      this.remember(active);
      active.onFirstShowing?.();
      if (
        active.conversation.trigger.kind === "lesson" &&
        active.conversation.trigger.lesson === "scan" &&
        !this.heardScanLesson
      ) {
        this.seen.push("poi:heard:scan-lesson");
      }
      if (active.point !== undefined && !this.heardPennyPoint(active.point)) {
        this.seen.push(`poi:heard:${active.instance}`);
      }
    }
    const desktop = this.latestFacts?.desktopDialogue ?? false;
    return active && line
      ? {
          ...(active.achievement ? { achievement: true as const } : {}),
          ...(fadesAfterLine(active.conversation, active.line)
            ? { discoveryFadeEnd: conversationLineDuration(line, desktop) }
            : {}),
          conversation: active.conversation,
          elapsed: active.elapsed,
          instance: active.instance,
          line,
          lineIndex: active.line,
          ...(active.taskCategory ? { taskCategory: active.taskCategory } : {}),
        }
      : null;
  }

  /**
   * A flight starts or resumes in galaxy. done names lessons Ada has already acted on, such as
   * collecting Stardust before; random, when given, shuffles the pools from now on.
   */
  beginFlight(
    galaxy: GalaxyNumber,
    done: Partial<Record<Lesson, boolean>> = {},
    random: Random = this.random,
  ): void {
    this.reset();
    this.random = random;
    this.galaxy = galaxy;
    this.done = { aim: false, dock: false, move: false, scan: false, stardust: false, ...done };
    this.request((trigger) => trigger.kind === "lesson" && trigger.lesson === "move");
    this.request((trigger) => trigger.kind === "arrival" && trigger.galaxy === galaxy);
  }

  /** The flight ended: nothing shows or waits. */
  endFlight(): void {
    this.reset();
    this.galaxy = null;
  }

  /** Restart: the new campaign's saved list, with nothing kept from the campaign before. */
  restart(seen: string[]): void {
    this.endFlight();
    this.seen = seen;
    this.decks.clear();
    this.sensedPoints = [];
  }

  /** Completion can also mark a lesson seen, but only displayed instruction counts as heard. */
  get heardScanLesson(): boolean {
    return this.seen.includes("poi:heard:scan-lesson");
  }

  /** The ordinary Penny seen key also records points passed silently during her rest. */
  heardPennyPoint(point: string): boolean {
    return (
      this.galaxy !== null && this.seen.includes(`poi:heard:${pennyInstance(this.galaxy, point)}`)
    );
  }

  /** An actually visible landmark requests the saved once-only Scan lesson. */
  requestScanLesson(valid?: () => boolean): void {
    if (valid) {
      this.scanLessonValid = valid;
    }
    if (!this.scanLessonValid() || this.done.scan) {
      this.revalidate();
      return;
    }
    if (this.seen.includes("lesson:scan")) {
      return;
    }
    if (
      this.active?.conversation.trigger.kind === "penny" ||
      this.queue.some((request) => request.resume && request.conversation.trigger.kind === "penny")
    ) {
      this.scanLessonAfterPenny = true;
      return;
    }
    this.request((trigger) => trigger.kind === "lesson" && trigger.lesson === "scan");
  }

  /** A successful Scan fulfills the instruction, including deferred and resumed requests. */
  completeScanLesson(): void {
    this.done.scan = true;
    this.scanLessonAfterPenny = false;
    if (!this.seen.includes("lesson:scan")) {
      this.seen.push("lesson:scan");
    }
    this.revalidate();
  }

  /** A funded project's thank-you line, which waits its turn in the queue. */
  thank(project: string): void {
    this.request((trigger) => trigger.kind === "funded" && trigger.project === project);
  }

  /** A real unlock gets one Astra line, below notices, receipts and warnings. */
  achievementCue(
    id: string,
    name: string,
    text: string,
    finished: () => void,
    onFirstShowing?: () => void,
  ): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    this.enqueue({
      achievement: { finished, name },
      conversation: {
        id,
        lines: [{ speaker: "astra", text }],
        priority: "lesson",
        repeat: "always",
        trigger: { galaxy, id, kind: "chapter" },
      },
      holds: always,
      instance: id,
      ...(onFirstShowing && { onFirstShowing }),
    });
  }

  get achievementName(): string | undefined {
    this.revalidate();
    return this.latestFacts?.achievementCovered ? undefined : this.active?.achievement?.name;
  }

  /** Astra relays the galaxy's projects message, once a save (data/projects.ts). */
  introduceProjects(galaxy: GalaxyNumber): void {
    this.request((trigger) => trigger.kind === "projects" && trigger.galaxy === galaxy);
  }

  /** A verified first encounter uses the same request path as observed flight facts. */
  encounter(cue: EncounterCue): void {
    this.request(
      (trigger) =>
        trigger.kind === "encounter" && trigger.galaxy === this.galaxy && trigger.cue === cue,
    );
  }

  /** An explicit Talk command shows its waiting authored preludes at once, without the gap. */
  beforeInteraction(ids: readonly string[]): boolean {
    this.revalidate();
    for (const id of ids) {
      if (this.active?.conversation.id === id) {
        return true;
      }
      const request = this.queue.find((entry) => entry.conversation.id === id);
      if (request) {
        // Ada's Talk makes its prelude immediate, so it neither waits for nor restarts the gap.
        const prelude: Request = { ...request, immediate: true };
        this.queue = this.queue.map((entry) => (entry === request ? prelude : entry));
        this.startImmediate(prelude);
        return true;
      }
    }
    return false;
  }

  /** Whether a story cue is in the box, other than the one with id `own`. */
  storyCueShowing(own: string): boolean {
    const active = this.active;
    return (
      active !== null &&
      active.immediate === true &&
      !active.notice &&
      active.conversation.trigger.kind === "chapter" &&
      active.instance !== own
    );
  }

  pending(id: string): boolean {
    this.revalidate();
    return (
      this.active?.conversation.id === id ||
      this.queue.some((request) => request.conversation.id === id) ||
      this.waitingReactions.some(({ event }) => flightReactionId(event) === id)
    );
  }

  /** A chapter event requests its authored small-box chatter once through the normal director. */
  chapter(id: string): void {
    this.request((trigger) => trigger.kind === "chapter" && trigger.id === id);
  }

  /** Offer pending cues from the live Phantom flight until the box first shows each one. */
  queuePhantomChatter(chatter: PhantomChatter[]): void {
    if (this.galaxy !== 6) {
      return;
    }
    for (const key of chatter) {
      const conversation = this.conversations.find(
        ({ trigger }) => trigger.kind === "chapter" && trigger.galaxy === 6 && trigger.id === key,
      );
      if (conversation) {
        this.enqueue({
          conversation,
          holds: always,
          immediate: true,
          instance: conversation.id,
          onFirstShowing: () => {
            const remaining = chatter.filter((pending) => pending !== key);
            chatter.splice(0, chatter.length, ...remaining);
          },
        });
      }
    }
  }

  /** Event feedback is transient and deduplicated while its exact authored line is pending. */
  chapterCue(line: ConversationLine, relevant?: () => boolean): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    const id = `chapter:cue:${galaxy}:${line.speaker}:${line.text}`;
    this.eventCue([line], id, false, "always", relevant ? { relevant } : undefined);
  }

  /** A stable authored event retries until exposed, then uses the existing saved seen list. */
  authoredCue(
    id: string,
    lines: ConversationLine | readonly ConversationLine[],
    presentation?: Pick<Request, "onFirstShowing" | "relevant">,
  ): void {
    this.eventCue("speaker" in lines ? [lines] : lines, id, false, "never", presentation);
  }

  /**
   * A boss's line as it launches a wave: immediate ahead of other warnings, so it is never late,
   * and spoken for every wave. One it sets aside resumes after it.
   */
  bossWaveCue(id: string, line: ConversationLine, relevant: () => boolean): void {
    this.eventCue([line], id, false, "always", { relevant, timedWarning: true });
  }

  /** Quest guidance on Ada's progress is immediate; it waits behind warnings and receipts. */
  taskGuidanceCue(
    presentation: Pick<Request, "onFinished" | "onFirstShowing" | "relevant"> & {
      readonly category: DialogueCategory;
      readonly id: string;
    },
    text: string,
  ): void {
    const galaxy = this.galaxy;
    if (galaxy !== null) {
      const { category, id, ...hooks } = presentation;
      this.enqueue({
        conversation: {
          id,
          lines: [{ speaker: "astra", text }],
          priority: "lore",
          repeat: "always",
          trigger: { galaxy, id, kind: "chapter" },
        },
        holds: always,
        immediate: true,
        instance: id,
        optional: "chapterArrival",
        taskCategory: category,
        ...hooks,
      });
    }
  }

  /**
   * Actionable guidance (ore, ammunition and search cues) waits for the gap, ahead of lessons,
   * Penny and lore.
   */
  flightGuidance(
    cue: {
      readonly id: string;
      readonly relevant: () => boolean;
      readonly once?: boolean;
      readonly onFirstShowing?: () => void;
    },
    ...lines: readonly ConversationLine[]
  ): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    this.revalidate();
    this.enqueue({
      conversation: {
        id: cue.id,
        lines,
        priority: "lore",
        repeat: cue.once ? "never" : "always",
        trigger: { galaxy, id: cue.id, kind: "chapter" },
      },
      holds: always,
      instance: cue.id,
      optional: "guidance",
      ...(cue.onFirstShowing ? { onFirstShowing: cue.onFirstShowing } : {}),
      relevant: cue.relevant,
    });
  }

  /** Actionable guidance drawn from its pool's variants, heard once a save as `instance`. */
  guidancePool(
    instance: string,
    variants: readonly Conversation[],
    presentation: Required<Pick<Request, "onFirstShowing" | "relevant">>,
  ): void {
    const conversation = variants[0];
    if (this.galaxy === null || !conversation) {
      return;
    }
    this.enqueue({
      conversation,
      holds: always,
      instance,
      optional: "guidance",
      variants,
      ...presentation,
    });
  }

  /** A one-time live combat instruction on Ada's approach, immediate ahead of other warnings. */
  encounterCue(id: string, line: ConversationLine, relevant: () => boolean): void {
    this.eventCue([line], id, false, "never", { relevant, timedWarning: true });
  }

  /**
   * One receipt per actual immutable outcome; distinct same-worded events remain distinct. The
   * receipt is immediate and ranks as a game-state notice, so it shows on the step its outcome is
   * committed unless other immediate dialogue shows; then it waits, never dropped, and follows it.
   */
  scanOutcome(outcome: ScanOutcome): void {
    if (outcome.galaxy !== this.galaxy || this.handledScanOutcomes.has(outcome)) {
      return;
    }
    this.handledScanOutcomes.add(outcome);
    this.scanOutcomeSequence += 1;
    this.eventCue(
      scanOutcomeLines(outcome),
      `chapter:cue:scan:${outcome.galaxy}:${this.scanOutcomeSequence}`,
      true,
    );
    this.revalidate();
    const receipt = this.queue.find((request) => request.notice && !request.resume);
    if (receipt) {
      this.startImmediate(receipt);
    }
  }

  /**
   * A line answering Ada's own Use press, in its speaker's voice. It is immediate and ranks as a
   * game-state notice: it shows at once unless other immediate dialogue shows; then it waits and
   * follows it.
   */
  useAnswer(line: ConversationLine, relevant?: () => boolean): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    const id = `chapter:use:${galaxy}:${line.speaker}:${line.text}`;
    this.eventCue([line], id, true, "always", relevant ? { relevant } : undefined);
    this.revalidate();
    const answer = this.queue.find((request) => request.instance === id);
    if (answer) {
      this.startImmediate(answer);
    }
  }

  private eventCue(
    lines: readonly ConversationLine[],
    id: string,
    notice = false,
    repeat: "always" | "never" = "always",
    presentation?: Pick<Request, "onFirstShowing" | "relevant" | "timedWarning">,
  ): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    this.enqueue({
      conversation: {
        id,
        lines,
        priority: "warning",
        repeat,
        trigger: { galaxy, id, kind: "chapter" },
      },
      holds: always,
      immediate: true,
      instance: id,
      ...(notice ? { notice: true as const } : {}),
      ...presentation,
    });
  }

  /** A confirmed discovery can supply an authored lore pool, which waits for the gap. */
  poiDiscovered(
    cue: PoiLoreCue,
    relevant?: () => boolean,
    replacesMapping = false,
    onFirstShowing?: () => void,
  ): boolean {
    if (this.galaxy === null) {
      return false;
    }
    const variants = poiDiscoveryPool(this.galaxy, cue);
    const conversation = variants[0];
    if (!conversation?.pool) {
      return false;
    }
    const point = cue.kind === "cache" ? cue.group : cue.id;
    const instance =
      point && !conversation.pool.endsWith(`:${point}`)
        ? `${conversation.pool}:${point}`
        : conversation.pool;
    // An explicit Scan replaces unplayed visual lore for the same target. If the visual line
    // was already shown, the receipt still plays and the optional line is already spent.
    if (replacesMapping) {
      this.queue = this.queue.filter((entry) => entry.instance !== instance);
      if (this.active?.instance === instance) {
        this.active = null;
      }
    }
    this.enqueue({
      conversation: { ...conversation, repeat: "never" },
      holds: always,
      instance,
      optional: "reaction",
      ...(onFirstShowing ? { onFirstShowing } : {}),
      ...(relevant ? { relevant } : {}),
      variants: variants.map((variant) => ({ ...variant, repeat: "never" })),
    });
    return true;
  }

  /**
   * A supplied onceId is saved only when the first line first shows. Explicit chapter guidance on
   * Ada's arrival is immediate: it waits only for warnings and game-state notices. Other arrival
   * lore waits for the gap.
   */
  poiArrival(
    instance: string,
    lines: ConversationLine | readonly ConversationLine[],
    {
      chapterArrival,
      onceId,
      ...presentation
    }: Pick<Request, "onFirstShowing" | "ready" | "relevant"> & {
      readonly chapterArrival?: true;
      readonly onceId?: string;
    },
  ): void {
    if (this.galaxy === null) {
      return;
    }
    const id = onceId ?? `poi:arrival:${this.galaxy}:${instance}`;
    this.enqueue({
      conversation: {
        id,
        lines: "speaker" in lines ? [lines] : lines,
        priority: "lore",
        repeat: onceId === undefined ? "always" : "never",
        trigger: { galaxy: this.galaxy, id, kind: "chapter" },
      },
      holds: always,
      ...(chapterArrival ? { immediate: true as const } : {}),
      instance: id,
      optional: chapterArrival ? "chapterArrival" : "approach",
      ...presentation,
    });
  }

  /** A contextual exchange occupies one optional slot and waits for the gap. */
  contextualFlightQuip(relevant: () => boolean): void {
    const galaxy = this.galaxy;
    if (galaxy === null || this.seen.includes(flightQuipId(galaxy)) || !relevant()) {
      return;
    }
    if (this.contextualSlotOccupied()) {
      return;
    }
    const variants = contextualFlightQuips(galaxy);
    this.enqueue({
      conversation: variants[0]!,
      holds: (facts) => !facts.inDanger,
      instance: flightQuipId(galaxy),
      optional: "contextual",
      relevant,
      variants,
    });
  }

  /** Whether the optional slot is taken or a one-time reaction waits its turn for it. */
  private contextualSlotOccupied(): boolean {
    return this.contextualSlotTaken() || this.waitingReactions.length > 0;
  }

  private contextualSlotTaken(): boolean {
    return (
      this.active?.optional === "contextual" ||
      this.queue.some((request) => request.optional === "contextual")
    );
  }

  /**
   * A committed flight event can wait for safe, uncovered flight in the optional slot. While the
   * slot is taken, a one-time event's reaction waits its turn in event order; a repeatable one is
   * skipped and recurs with its next event.
   */
  flightReaction(event: FlightReaction, relevant: () => boolean, ready: () => boolean): void {
    const galaxy = this.galaxy;
    const id = flightReactionId(event);
    if (galaxy === null || !relevant() || this.seen.includes(id) || this.pending(id)) {
      return;
    }
    if (this.contextualSlotOccupied()) {
      if (FLIGHT_REACTION_EVENTS[event] === "oneTime") {
        this.waitingReactions.push({ event, ready, relevant });
      }
      return;
    }
    this.enqueueReaction(galaxy, { event, ready, relevant });
  }

  private enqueueReaction(galaxy: GalaxyNumber, { event, ready, relevant }: WaitingReaction): void {
    const conversation = contextualFlightReaction(galaxy, event);
    this.enqueue({
      conversation,
      holds: always,
      instance: conversation.id,
      optional: "contextual",
      ready,
      relevant,
    });
  }

  /** The earliest waiting one-time reaction takes the optional slot once it is free. */
  private admitWaitingReaction(): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    while (this.waitingReactions.length > 0 && !this.contextualSlotTaken()) {
      const next = this.waitingReactions.shift()!;
      if (next.relevant()) {
        this.enqueueReaction(galaxy, next);
      }
    }
  }

  /** Moves the active conversation to its next line early; after the last, the box closes. */
  advance(): void {
    if (this.active) {
      this.nextLine();
    }
  }

  /** A tap on the box dismisses the active exchange, preserving queued warnings and reactions. */
  skip(): void {
    this.revalidate();
    if (!this.active) {
      return;
    }
    this.active.line = this.active.conversation.lines.length - 1;
    this.nextLine();
  }

  /**
   * One flight step with the game notice showing, if any, at its rank (BOX_PRIORITIES). A
   * game-state notice ranks below warnings and above everything else: while it shows, requests
   * still queue and a warning or scan receipt may start or keep showing, but any other line waits
   * where it was and resumes once the notice clears. A press refusal outranks every line: the
   * line showing waits where it was, warnings included, and resumes with its own remaining time
   * once the refusal clears, unless its trigger lapses meanwhile; no line starts under it. A
   * notice is not a conversation: the gap keeps counting under it.
   */
  step(dt: number, notice: NoticeRank | null, facts: ConversationFacts): void {
    const galaxy = this.galaxy;
    if (galaxy === null || !isPositive(dt)) {
      return;
    }
    this.latestFacts = facts;
    this.flightTime += dt;
    this.sinceEnded += dt;
    this.revalidate();
    this.admitWaitingReaction();
    this.pennyWait = Math.max(0, this.pennyWait - dt);
    this.observe(galaxy, facts);
    if (
      this.scanLessonAfterPenny &&
      this.active?.conversation.trigger.kind !== "penny" &&
      !this.queue.some((request) => request.resume && request.conversation.trigger.kind === "penny")
    ) {
      this.scanLessonAfterPenny = false;
      this.requestScanLesson();
    }
    if (notice && !this.showsOver(notice)) {
      // Under a press refusal, a line whose trigger lapses is dropped rather than resumed.
      if (notice === "refusal" && this.active && !this.valid(facts, this.active)) {
        this.close();
      }
      this.schedule(facts, BOX_PRIORITIES.indexOf(notice));
      return;
    }
    if (
      this.active?.achievement ||
      (this.active && facts.achievementCovered && fundingOrAchievement(this.active))
    ) {
      this.schedule(facts);
      if (this.active && facts.achievementCovered && fundingOrAchievement(this.active)) {
        return;
      }
    }
    if (this.active && this.active.ready?.() !== false) {
      this.active.elapsed += dt;
      const { conversation, line } = this.active;
      const current = conversation.lines[line];
      if (
        current &&
        this.active.elapsed >=
          conversationLineDuration(current, facts.desktopDialogue ?? false) - EPSILON
      ) {
        this.nextLine();
      }
    } else if (!this.active) {
      this.quietFor = facts.inDanger ? 0 : this.quietFor + dt;
    }
    if (this.quietFor >= CONVERSATION_TUNING.quietSeconds - EPSILON) {
      this.quietFor = 0;
      const quietFlightQuip = facts.quietFlightQuip;
      if (quietFlightQuip && quietFlightQuip()) {
        this.contextualFlightQuip(quietFlightQuip);
      }
      const ambient = facts.poiAmbient?.();
      if (ambient && !this.seen.includes(ambient.id)) {
        this.enqueue({
          conversation: ambient,
          holds: (now) => !now.inDanger,
          instance: ambient.id,
          optional: "ambient",
          relevant: () => facts.poiAmbient?.()?.id === ambient.id,
        });
      } else {
        const pool = this.conversations.find(
          (conversation) =>
            conversation.trigger.kind === "quiet" &&
            conversation.trigger.galaxy === galaxy &&
            this.eligible(conversation) &&
            !this.seen.includes(conversation.id),
        );
        if (pool) {
          this.enqueue({ conversation: pool, holds: (now) => !now.inDanger, instance: pool.id });
        }
      }
    }
    this.schedule(facts);
  }

  private observe(galaxy: GalaxyNumber, facts: ConversationFacts): void {
    this.done.move ||= facts.moved;
    this.done.aim ||= facts.aimed;
    this.done.stardust ||= facts.collectedStardust;
    this.done.dock ||= facts.docked;
    if (this.seen.includes("lesson:move")) {
      this.request((trigger) => trigger.kind === "lesson" && trigger.lesson === "aim");
    }
    if (facts.stardustInSight) {
      this.request(
        (trigger) => trigger.kind === "lesson" && trigger.lesson === "stardust",
        (now) => now.stardustInSight,
      );
    }
    if (facts.newStation) {
      this.request((trigger) => trigger.kind === "lesson" && trigger.lesson === "dock");
    }
    // A people's first meeting, and a group's own, come before the general reaction to a new place.
    for (const cue of facts.encounters) {
      this.request(
        (trigger) =>
          trigger.kind === "encounter" && trigger.galaxy === galaxy && trigger.cue === cue,
      );
    }
    for (const id of facts.newlyMapped) {
      this.request(
        (trigger) =>
          trigger.kind === "meeting" && trigger.galaxy === galaxy && trigger.destination === id,
        always,
        facts.poiVisit?.(id),
      );
    }
    if (facts.poiConfirmations) {
      for (const { cue, onFirstShowing, relevant } of facts.poiConfirmations) {
        if (!this.poiDiscovered(cue, relevant, false, onFirstShowing)) {
          this.request((trigger) => trigger.kind === "mapped");
        }
      }
    } else {
      for (const id of facts.newlyMapped) {
        const role = facts.mappedStoryRoles?.get(id);
        if (!this.poiDiscovered({ id, kind: "storyPlace", ...(role ? { role } : {}) })) {
          this.request((trigger) => trigger.kind === "mapped");
        }
      }
    }
    // Asked for after the chart's mapped line, which a Scan queues first.
    if (facts.chartedForSale) {
      this.request((trigger) => trigger.kind === "chartHint");
    }
    const approach = facts.poiApproach;
    if (approach) {
      const variants = poiApproachPool(galaxy, approach.kind);
      const [conversation] = variants;
      if (conversation) {
        this.enqueue({
          conversation,
          holds: always,
          instance: approach.instance,
          optional: "approach",
          ...(approach.onFirstShowing ? { onFirstShowing: approach.onFirstShowing } : {}),
          relevant: approach.relevant,
          variants,
        });
      }
    }
    if (facts.heavyDisabled) {
      this.request((trigger) => trigger.kind === "disabled");
    }
    // Each cued destination plays one guard line, picked at random from the pool.
    const guardLines = this.conversations.filter(({ trigger }) => trigger.kind === "guard");
    for (const { destination, pick } of facts.guardCues) {
      const conversation =
        guardLines[Math.min(guardLines.length - 1, Math.floor(pick * guardLines.length))];
      if (conversation) {
        this.enqueue({
          conversation,
          holds: always,
          instance: `guard:${galaxy}:${destination}`,
          repeatKey: "warning:guard",
        });
      }
    }
    if (facts.newStation && !facts.poiConfirmations?.some(({ cue }) => cue.kind === "station")) {
      if (facts.friendlyStationsMapped?.length) {
        for (const id of facts.friendlyStationsMapped) {
          this.poiDiscovered({ id, kind: "station" });
        }
      } else {
        this.request((trigger) => trigger.kind === "stationMapped");
      }
    }
    this.observeReturns(galaxy, facts);
    const frigate = facts.frigatesInSight[0];
    if (frigate) {
      this.request(
        (trigger) => trigger.kind === "frigate",
        (now) => now.frigatesInSight.some(({ id }) => id === frigate.id),
        { relevant: frigate.live },
      );
    }
    if (facts.capitalInSight) {
      this.request(
        (trigger) => trigger.kind === "capital",
        (now) => now.capitalInSight,
      );
    }
    if (facts.inCurrent) {
      this.request(
        (trigger) => trigger.kind === "current",
        (now) => now.inCurrent,
      );
    }
    this.observeCrossings(facts);
    if (facts.inDanger && !this.inFight) {
      this.inFight = true;
      this.dronesCalled = false;
      this.shieldWarned = false;
    } else if (!facts.inDanger) {
      this.inFight = false;
    }
    // Only drones pressing Ada call them out; damage from debris or hazards alone sets danger.
    if (this.inFight && !this.dronesCalled && dronesPress(facts)) {
      this.dronesCalled = true;
      // A galaxy's one broadcast, the line after the holodisks Ada holds (none while she holds
      // none), speaks for its first engagement's drones; a broadcast bound to a galaxy plays
      // only there.
      const instance = `archie:${galaxy}`;
      const archie = !this.seen.includes(instance)
        ? this.conversations.find(
            ({ trigger }) =>
              trigger.kind === "archie" &&
              trigger.held === facts.holodisks &&
              (trigger.galaxy === undefined || trigger.galaxy === galaxy),
          )
        : undefined;
      if (archie) {
        this.enqueue({
          conversation: archie,
          holds: (now) =>
            dronesPress(now) && now.holodisks === facts.holodisks && this.galaxy === galaxy,
          instance,
        });
      } else {
        this.request((trigger) => trigger.kind === "drones", dronesPress);
      }
    }
    if (
      this.inFight &&
      !this.shieldWarned &&
      facts.shieldFraction <= CONVERSATION_TUNING.shieldLowFraction
    ) {
      this.shieldWarned = true;
      this.request(
        (trigger) => trigger.kind === "shieldLow",
        (now) => now.inDanger,
      );
    }
    this.observeJob(galaxy, facts);
    const unsensed = facts.pennyPoints.filter(
      (id) => !this.seen.includes(pennyInstance(galaxy, id)),
    );
    // A place that comes into range while Penny rests stays unheard. When she can speak again she
    // takes the nearest unheard place still in range; one Ada has left waits until it is next in
    // range (gameplay/rules.md "Astra and Penny in flight").
    if (this.pennyWait > 0) {
      return;
    }
    const [point] = unsensed;
    const penny = this.conversations.find((conversation) => conversation.trigger.kind === "penny");
    if (point !== undefined && penny && !this.queue.some((entry) => entry.point !== undefined)) {
      this.enqueue({
        conversation: penny,
        holds: (now) => now.pennyPoints.includes(point),
        instance: pennyInstance(galaxy, point),
        nextLineHolds: (now) => now.pennyTargetInRange?.(point) ?? now.pennyPoints.includes(point),
        point,
      });
    }
  }

  /**
   * This step's flying took Ada across the galaxy's seam, on either axis or both, or else out of
   * the charting circle. A seam crossing replaces a leaving line still waiting.
   */
  private observeCrossings({ flownFrom, position, world: { worldSide } }: ConversationFacts): void {
    if (!flownFrom) {
      return;
    }
    const crossed =
      worldSide === undefined
        ? []
        : (["x", "y"] as const).filter(
            (axis) => Math.abs(position[axis] - flownFrom[axis]) > worldSide / 2,
          );
    if (crossed.length > 0) {
      const entered = { x: position.x, y: position.y };
      this.prune(({ conversation }) => conversation.trigger.kind !== "leaving");
      this.request(
        (trigger) => trigger.kind === "seam",
        // Until she flies back over the edge or on past the galaxy's middle line.
        (now) => crossed.some((axis) => now.position[axis] < 0 === entered[axis] < 0),
      );
    } else if (!beyondCircle(flownFrom) && beyondCircle(position)) {
      this.request(
        (trigger) => trigger.kind === "leaving",
        (now) => beyondCircle(now.position),
      );
    }
  }

  /**
   * Ada back in range of a station mapped before she entered it, once per station each flight; one
   * mapped as she arrives, or in range as the flight starts, is no return.
   */
  private observeReturns(galaxy: GalaxyNumber, facts: ConversationFacts): void {
    const before = this.nearStations;
    this.nearStations = new Set(facts.stationsNear);
    const back = this.conversations.find(({ trigger }) => trigger.kind === "stationReturn");
    if (!before || !back) {
      return;
    }
    for (const id of facts.stationsNear) {
      if (!before.has(id) && !facts.stationsDiscovered.includes(id)) {
        this.enqueue({
          conversation: back,
          holds: (now) => now.stationsNear.includes(id),
          instance: `return:${galaxy}:${id}`,
          ...facts.poiVisit?.(id),
        });
      }
    }
  }

  /** A held job's lines, a completed job's lore line and Penny's lost-item sense. */
  private observeJob(galaxy: GalaxyNumber, facts: ConversationFacts): void {
    for (const moment of facts.jobMoments) {
      if (moment !== "jobComplete") {
        this.request((trigger) => trigger.kind === "job" && trigger.moment === moment);
        continue;
      }
      // The first lore line neither seen nor waiting, so two quick jobs earn two lines.
      const lore = this.conversations.find(
        ({ id, trigger }) =>
          trigger.kind === "jobLore" &&
          trigger.galaxy === galaxy &&
          !this.seen.includes(id) &&
          this.active?.instance !== id &&
          !this.queue.some((entry) => entry.instance === id),
      );
      if (lore) {
        this.enqueue({ conversation: lore, holds: always, instance: lore.id });
      }
    }
  }

  /**
   * Each conversation whose trigger matches, held by holds (an event's by default); a pool waits
   * as one request under its name.
   */
  private request(
    matches: (trigger: Conversation["trigger"]) => boolean,
    holds: Holds = always,
    presentation?: Pick<Request, "onFirstShowing" | "relevant">,
  ): void {
    const pools = new Set<string>();
    for (const conversation of this.conversations) {
      if (!matches(conversation.trigger) || (conversation.pool && pools.has(conversation.pool))) {
        continue;
      }
      if (conversation.pool) {
        pools.add(conversation.pool);
      }
      this.enqueue({
        conversation,
        holds,
        ...(immediateTrigger(conversation.trigger) ? { immediate: true as const } : {}),
        instance: conversation.pool ?? conversation.id,
        ...presentation,
      });
    }
  }

  /** The pool's next variant: the next in its shuffle, never the last one drawn again. */
  private draw(pool: string, source?: readonly Conversation[]): Conversation {
    const variants =
      source ?? this.conversations.filter((conversation) => conversation.pool === pool);
    const deck = this.decks.get(pool) ?? { last: null, order: [] };
    if (deck.order.length === 0) {
      deck.order = shuffled(
        this.random,
        variants.map((_, index) => index),
      );
      if (deck.order.length > 1 && deck.order[0] === deck.last) {
        deck.order.push(deck.order.shift()!);
      }
    }
    const index = deck.order.shift()!;
    deck.last = index;
    this.decks.set(pool, deck);
    return variants[index]!;
  }

  private enqueue(request: Request): void {
    const { conversation, instance } = request;
    if (
      (conversation.repeat === "never" && this.seen.includes(instance)) ||
      // A station return's instance is its station's, once each flight.
      (conversation.repeat === "flight" && this.playedThisFlight.has(instance)) ||
      this.active?.instance === instance ||
      this.queue.some((entry) => entry.instance === instance)
    ) {
      return;
    }
    this.queue.push(request);
  }

  /**
   * Whether a queued request may still show now: its trigger holds in facts. A lesson already
   * acted on is spent instead.
   */
  private valid(facts: ConversationFacts, request: Request): boolean {
    const { trigger } = request.conversation;
    if (trigger.kind === "lesson" && this.done[trigger.lesson]) {
      this.markSeen(request);
      return false;
    }
    return (
      this.eligible(request.conversation) && request.holds(facts) && request.relevant?.() !== false
    );
  }

  /**
   * The repeat memory's key: its pool's, shared by every variant, or else its own instance and
   * wording, so different lines for one subject keep their own keys. None for a once-per-save
   * line or an answer to Ada's press.
   */
  private repeatKey(request: Request): string | undefined {
    const { conversation, instance, notice, repeatKey } = request;
    if (conversation.repeat === "never" || notice) {
      return undefined;
    }
    return (
      repeatKey ??
      conversation.pool ??
      [instance, ...conversation.lines.map(({ text }) => text)].join("\n")
    );
  }

  /**
   * Whether a repeatable key played too recently to play again: Ada is not yet the repeat
   * distance in a straight line from where it last played (facts, this step's), or the repeat time
   * has not passed. A line set aside after it showed is the same playing, not a repeat.
   */
  private repeatsTooSoon(facts: ConversationFacts, request: Request): boolean {
    const key = this.repeatKey(request);
    const last = key === undefined ? undefined : this.memory.get(key);
    if (!last || request.resume?.exposed) {
      return false;
    }
    const far =
      worldDistance(facts.world, last.at, facts.position) >=
      CONVERSATION_TUNING.repeatDistance - EPSILON;
    return !far || this.flightTime - last.time < CONVERSATION_TUNING.repeatSeconds - EPSILON;
  }

  /** A repeatable line first shows: its key remembers where and when. */
  private remember(request: Request): void {
    const key = this.repeatKey(request);
    const at = this.latestFacts?.position;
    if (key !== undefined && at) {
      this.memory.set(key, { at: { x: at.x, y: at.y }, time: this.flightTime });
    }
  }

  /**
   * Starts the next waiting request, if any may start now, ranked at most `limit` (under a game
   * notice). Immediate dialogue shows at once: it sets aside a gap-paced line showing, or an
   * immediate one of lower priority, which resumes after it. With nothing showing, immediate
   * dialogue starts first, then a set-aside line resumes, and otherwise the highest gap-paced one
   * starts once the gap has passed. A gap-paced line interrupts nothing.
   */
  private schedule(facts: ConversationFacts, limit = Number.POSITIVE_INFINITY): void {
    // The repeat memory reads this step's position, so it drops a repeat only here.
    this.prune((request) => this.valid(facts, request) && !this.repeatsTooSoon(facts, request));
    this.putLowShieldFirst();
    // By rank, set-aside ones first within a rank, then in request order (a stable sort).
    const waiting = this.queue
      .filter(
        (request) =>
          rank(request) <= limit &&
          request.ready?.() !== false &&
          (!facts.achievementCovered || !fundingOrAchievement(request)),
      )
      .sort(
        (a, b) =>
          rank(a) - rank(b) || Number(b.resume !== undefined) - Number(a.resume !== undefined),
      );
    const immediate = waiting.find((request) => request.immediate);
    if (this.active) {
      if (immediate) {
        this.startImmediate(immediate);
      }
      return;
    }
    const next =
      immediate ??
      waiting.find((request) => request.resume) ??
      (this.sinceEnded >= CONVERSATION_TUNING.gapSeconds - EPSILON ? waiting[0] : undefined);
    if (next) {
      this.start(next);
    }
  }

  /** A low-shield warning shows at once over the finale's opening chatter, which then resumes. */
  private putLowShieldFirst(): void {
    const { active, queue } = this;
    const waiting = queue.findIndex(
      ({ conversation }) => conversation.trigger.kind === "shieldLow",
    );
    const urgent = { immediate: true, timedWarning: true } as const;
    if (waiting >= 0 && ((active && openingChatter(active)) || queue.some(openingChatter))) {
      queue[waiting] = { ...queue[waiting]!, ...urgent };
    } else if (
      active?.conversation.trigger.kind === "shieldLow" &&
      !active.timedWarning &&
      queue.some(openingChatter)
    ) {
      this.active = { ...active, ...urgent };
    }
  }

  /**
   * Ada's press, action or arrival shows its dialogue at once, unless immediate dialogue of the
   * same or higher priority shows.
   */
  private startImmediate(request: Request): void {
    const active = this.active;
    if (!active?.immediate || rank(request) < rank(active)) {
      this.start(request);
    }
  }

  private start(request: Request): void {
    if (!this.eligible(request.conversation) || request.relevant?.() === false) {
      this.queue = this.queue.filter((entry) => entry !== request);
      return;
    }
    const interrupted = this.active;
    this.queue = this.queue.filter((entry) => entry !== request);
    if (interrupted) {
      const { elapsed, exposed, line, lineExposed, ...waiting } = interrupted;
      this.queue.unshift({ ...waiting, resume: { elapsed, exposed, line, lineExposed } });
    }
    if (request.resume === undefined && request.conversation.trigger.kind === "penny") {
      this.pennyWait = CONVERSATION_TUNING.pennyIntervalSeconds;
      this.sensedPoints.push(request.instance);
    }
    const { resume, ...shown } = request;
    const pool = request.conversation.pool;
    const conversation =
      resume === undefined && pool ? this.draw(pool, request.variants) : request.conversation;
    this.active = {
      ...shown,
      conversation,
      elapsed: resume?.elapsed ?? 0,
      exposed: resume?.exposed ?? false,
      line: resume?.line ?? 0,
      lineExposed: resume?.lineExposed ?? false,
    };
  }

  /** The points Penny sensed since the last call, as `penny:{galaxy}:{point}` instances. */
  takeSensed(): string[] {
    const sensed = this.sensedPoints;
    this.sensedPoints = [];
    return sensed;
  }

  /** Whether a warning shows. */
  get warningShowing(): boolean {
    this.revalidate();
    return (
      this.active !== null && !this.active.notice && this.active.conversation.priority === "warning"
    );
  }

  /**
   * Whether a line shows over a game notice of rank `notice`, which then waits under it: a
   * warning or a scan receipt over a game-state notice, and no line over a press refusal.
   */
  showsOver(notice: NoticeRank): boolean {
    this.revalidate();
    return this.active !== null && rank(this.active) <= BOX_PRIORITIES.indexOf(notice);
  }

  private markSeen({ conversation, instance }: Request): void {
    if (conversation.repeat === "never" && !this.seen.includes(instance)) {
      this.seen.push(instance);
    }
    if (conversation.repeat === "flight") {
      this.playedThisFlight.add(instance);
    }
  }

  private nextLineValid(request: Request): boolean {
    return !this.latestFacts || request.nextLineHolds?.(this.latestFacts) !== false;
  }

  private nextLine(): void {
    this.revalidate();
    const active = this.active;
    if (!active) {
      return;
    }
    if (active.line + 1 < active.conversation.lines.length) {
      if (!this.nextLineValid(active)) {
        this.close();
        return;
      }
      active.line += 1;
      active.lineExposed = false;
      active.elapsed = 0;
      return;
    }
    this.close();
    active.achievement?.finished();
    active.onFinished?.();
  }

  /** A launch, a quantum jump arrival or an emergency jump clears the gap and repeat memory. */
  private reset(): void {
    this.latestFacts = undefined;
    this.active = null;
    this.sinceEnded = Number.POSITIVE_INFINITY;
    this.flightTime = 0;
    this.memory = new Map();
    this.dronesCalled = false;
    this.inFight = false;
    this.nearStations = null;
    this.pennyWait = 0;
    this.playedThisFlight = new Set();
    this.queue = [];
    this.waitingReactions = [];
    this.quietFor = 0;
    this.shieldWarned = false;
    this.scanLessonAfterPenny = false;
    this.scanLessonValid = () => true;
  }
}
