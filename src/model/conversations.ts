import { type Random, seededRandom, shuffled } from "@andornaut/game-kit/runtime/random";

import {
  ANDROMEDA_CONVERSATIONS,
  andromedaConversation,
  type AndromedaConversationId,
} from "../data/andromeda.ts";
import { CAST, SPEAKER_CAST } from "../data/cast.ts";
import { contextualFlightQuips, flightQuipId } from "../data/contextualFlightQuips.ts";
import {
  ARCHIE_NAMED,
  BOX_PRIORITIES,
  type Conversation,
  CONVERSATION_TUNING,
  type ConversationLine,
  conversationLineDuration,
  CONVERSATIONS,
  type EncounterCue,
  holodiskHandoverCopy,
  INTERACTION_COPY,
  type InteractionCopy,
  type InteractionLine,
  type InteractionTopic,
  type JobMoment,
  type Lesson,
  type NoticeRank,
  type Speaker,
  SPEAKERS,
  SUNFLOWER_APPROACH_COPY,
} from "../data/conversations.ts";
import { BUILT } from "../data/galaxies.ts";
import {
  type PoiApproachKind,
  poiApproachPool,
  poiDiscoveryPool,
  type PoiLoreCue,
} from "../data/poiDiscoveryLore.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { phantomSettlementCopy } from "./phantom/authored/index.ts";
import type { PhantomChatter } from "./phantom/index.ts";
import type { ScanOutcome } from "./scanOutcomes.ts";
import { scanOutcomeLines } from "./scanOutcomeSpeech.ts";
import { taskPanelInlineText } from "./taskDialogue.ts";
import type { DialogueChoice, FlightState, GalaxyProgress, SpaceObject } from "./types.ts";
import { nearestImage } from "./world/index.ts";

// The in-flight conversation box's schedule (gameplay/rules.md "Astra and Penny in flight"):
// one conversation at a time, chosen by priority (BOX_PRIORITIES). A higher one interrupts a lower
// one showing, which resumes after it if still relevant. Each request carries its trigger, which
// it re-checks against the current facts whenever it could show, and a request whose trigger no
// longer holds is dropped. Ordinary ones wait out a cooldown after the last one ends; warnings
// skip it. Each line shows for its time or until tapped. The director only advances while the
// flight runs, so pausing, a story panel or a station card freezes it. A repeating trigger's pool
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
  /** A capital ship within sight range. */
  readonly capitalInSight: boolean;
  /** A Scan added an unsold chart since the last step: Astra's chart hint plays once a save. */
  readonly chartedForSale?: boolean;
  readonly collectedStardust: boolean;
  readonly quietFlightQuip?: () => boolean;
  readonly desktopDialogue?: boolean;
  readonly docked: boolean;
  /** First-meeting cues this step, in the current galaxy. */
  readonly encounters: readonly EncounterCue[];
  /** A frigate within sight range. */
  readonly frigateInSight: boolean;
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
  /**
   * A held hunt's lost item within Penny's hunt range, as its point id: Penny senses it once,
   * whatever her rest.
   */
  readonly lostItemNear: string | null;
  readonly moved: boolean;
  /** Destinations and stations mapped this step, destinations by id. */
  readonly newlyMapped: readonly string[];
  /** Authored roles for procedural story sites whose actual IDs differ from the copy key. */
  readonly mappedStoryRoles?: ReadonlyMap<string, string>;
  readonly newStation: boolean;
  /** Undiscovered points of interest within Penny's range, nearest first. */
  readonly pennyPoints: readonly string[];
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
}

export interface ConversationEligibilityFacts {
  readonly galaxy: GalaxyNumber | null;
  readonly holodisks: number;
  readonly questComplete: boolean;
  readonly resolved: boolean;
}

export interface ShowingConversation {
  readonly achievement?: true;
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
  readonly achievement?: { readonly name: string; readonly finished: () => void };
  readonly conversation: Conversation;
  /** Its trigger, re-checked whenever it could show; a request whose trigger lapsed is dropped. */
  readonly holds: Holds;
  readonly instance: string;
  readonly onFirstShowing?: () => void;
  /** Penny's point of interest; one waits at a time. */
  readonly point?: string;
  readonly optional?: "reaction" | "approach" | "ambient" | "chapterArrival" | "contextual";
  readonly relevant?: () => boolean;
  /** Where an interrupted conversation resumes. */
  readonly resume?: { readonly elapsed: number; readonly exposed: boolean; readonly line: number };
  /** A scan receipt, which ranks as a notice: below warnings, above every other line. */
  readonly notice?: true;
  /** A live encounter instruction precedes ordinary battle chatter. */
  readonly timedWarning?: true;
  readonly variants?: readonly Conversation[];
}

interface Active extends Request {
  elapsed: number;
  exposed: boolean;
  line: number;
}

const fundingOrAchievement = (request: Request): boolean =>
  Boolean(request.achievement) || request.conversation.trigger.kind === "funded";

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

/** An event's trigger, such as an arrival or a newly mapped place, which keeps holding. */
const always: Holds = () => true;
/** Drones pressing Ada in danger: the drone warning's and Archie's broadcast's trigger. */
const dronesPress: Holds = (facts) => facts.inDanger && facts.dronesNear;

// Timers sum many frame slices, so a deadline counts as reached within float error.
const EPSILON = 1e-9;

/** Penny's instance for one point of interest. */
export function pennyInstance(galaxy: GalaxyNumber, point: string): string {
  return `penny:${galaxy}:${point}`;
}

/** Holodisks recovered across every galaxy, the count memory lines and broadcasts follow. */
export function holodisksHeld(
  progress: Readonly<Partial<Record<GalaxyNumber, Pick<GalaxyProgress, "holodisk">>>>,
): number {
  return Object.values(progress).filter((p) => p?.holodisk).length;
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

/**
 * Whether object shows on Ada's screen: the view's isometric projection around her, with its hull.
 * The view is the 720x360 play view.
 */
export function onScreen(
  view: { readonly height: number; readonly width: number },
  player: Vec,
  object: Pick<SpaceObject, "radius" | "x" | "y">,
): boolean {
  const dx = object.x - player.x;
  const dy = object.y - player.y;
  return (
    Math.abs(dx - dy) <= view.width / 2 + object.radius &&
    Math.abs((dx + dy) / 2) <= view.height / 2 + object.radius
  );
}

/**
 * Whether a heavy ship's battle is in sight: a live frigate or capital on screen, or one or its
 * escorts engaging Ada, so a battle that opens with its escorts still counts.
 */
export function heavyInSight(
  archetype: "capital" | "frigate",
  view: { readonly height: number; readonly width: number },
  flight: Pick<FlightState, "objects" | "player">,
  authoredId?: string,
): boolean {
  const heavies = flight.objects.filter(
    (object) =>
      object.id !== authoredId &&
      object.kind === "enemy" &&
      object.hp > 0 &&
      object.enemy?.archetype === archetype,
  );
  const ids = new Set(heavies.map((object) => object.id));
  return (
    heavies.some(
      (object) => onScreen(view, flight.player, object) || object.enemy?.engaged === true,
    ) ||
    flight.objects.some(
      (object) =>
        object.kind === "enemy" &&
        object.hp > 0 &&
        object.enemy?.engaged === true &&
        object.enemy.escortOf !== null &&
        ids.has(object.enemy.escortOf),
    )
  );
}

/**
 * Undiscovered points of interest within Penny's range of Ada, even off screen, nearest first:
 * unmapped destinations, the guarded holodisk while its waypoint shows, undiscovered stations
 * and the uncharted landmarks given.
 */
export function pennyPoints(
  progress: Pick<GalaxyProgress, "known" | "stations">,
  holodiskWaypoint: boolean,
  landmarks: readonly (Vec & { readonly id: string })[],
  flight: Pick<FlightState, "objects" | "player">,
  worldSide?: number,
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
    ...landmarks,
  ]
    .filter((point) => distance(point) <= CONVERSATION_TUNING.pennyRange)
    .sort((a, b) => distance(a) - distance(b))
    .map((point) => point.id);
}

export class ConversationDirector {
  private active: Active | null = null;
  private cooldown = 0;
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
  private quietFor = 0;
  private random: Random;
  private galaxy: GalaxyNumber | null = null;
  private readonly seen: string[];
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
    this.queue = this.queue.filter((request) =>
      this.latestFacts
        ? this.valid(this.latestFacts, request)
        : this.eligible(request.conversation) && request.relevant?.() !== false,
    );
    if (
      this.active &&
      (!this.eligible(this.active.conversation) ||
        this.active.relevant?.() === false ||
        (this.active.optional === "ambient" && this.latestFacts?.inDanger))
    ) {
      if (this.active.optional && this.active.exposed) {
        this.cooldown = CONVERSATION_TUNING.cooldownSeconds;
        this.quietFor = 0;
      }
      this.active = null;
    }
  }

  get showing(): ShowingConversation | null {
    this.revalidate();
    const active = this.active;
    if (active && this.latestFacts?.achievementCovered && fundingOrAchievement(active)) {
      return null;
    }
    const line = active?.conversation.lines[active.line];
    if (active && line && !active.exposed) {
      active.exposed = true;
      this.markSeen(active);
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

  /** An explicit Talk command waits for its authored preludes without a background cooldown. */
  beforeInteraction(ids: readonly string[]): boolean {
    this.revalidate();
    for (const id of ids) {
      if (this.active?.conversation.id === id) {
        return true;
      }
      const request = this.queue.find((entry) => entry.conversation.id === id);
      if (request) {
        if (!this.active || rank(this.active) >= rank(request)) {
          this.start(request);
        }
        return true;
      }
    }
    return false;
  }

  pending(id: string): boolean {
    this.revalidate();
    return (
      this.active?.conversation.id === id ||
      this.queue.some((request) => request.conversation.id === id)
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
    line: ConversationLine,
    presentation?: Pick<Request, "onFirstShowing" | "relevant">,
  ): void {
    this.eventCue([line], id, false, "never", presentation);
  }

  /** A one-time live combat instruction can interrupt ordinary battle chatter. */
  encounterCue(id: string, line: ConversationLine, relevant: () => boolean): void {
    this.eventCue([line], id, false, "never", { relevant, timedWarning: true });
  }

  /**
   * One receipt per actual immutable outcome; distinct same-worded events remain distinct. The
   * receipt ranks as a notice and is scheduled at once, so it shows on the step its outcome is
   * committed unless a warning shows; then it waits, never dropped, and follows the warning.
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
    if (receipt && (!this.active || rank(receipt) < rank(this.active))) {
      this.start(receipt);
    }
  }

  /**
   * A line answering Ada's own Use press, in its speaker's voice. It ranks as a notice and shows
   * at once unless a warning shows; then it waits and follows the warning.
   */
  useAnswer(line: ConversationLine): void {
    const galaxy = this.galaxy;
    if (galaxy === null) {
      return;
    }
    const id = `chapter:use:${galaxy}:${line.speaker}:${line.text}`;
    this.eventCue([line], id, true);
    this.revalidate();
    const answer = this.queue.find((request) => request.instance === id);
    if (answer && (!this.active || rank(answer) < rank(this.active))) {
      this.start(answer);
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
      instance: id,
      ...(notice ? { notice: true as const } : {}),
      ...presentation,
    });
  }

  /** A confirmed discovery can supply an authored pool without changing the timing or rank. */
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
   * A supplied onceId is saved only when the line first shows. Explicit chapter guidance
   * waits for notices and warnings, then speaks ahead of other chatter without a cooldown.
   */
  poiArrival(
    instance: string,
    line: ConversationLine,
    {
      chapterArrival,
      onceId,
      ...presentation
    }: Pick<Request, "onFirstShowing" | "relevant"> &
      (
        | { readonly chapterArrival?: never; readonly onceId?: string }
        | { readonly chapterArrival: true; readonly onceId: string }
      ),
  ): void {
    if (this.galaxy === null) {
      return;
    }
    const id = onceId ?? `poi:arrival:${this.galaxy}:${instance}`;
    this.enqueue({
      conversation: {
        id,
        lines: [line],
        priority: "lore",
        repeat: onceId === undefined ? "always" : "never",
        trigger: { galaxy: this.galaxy, id, kind: "chapter" },
      },
      holds: always,
      instance: id,
      optional: chapterArrival ? "chapterArrival" : "approach",
      ...presentation,
    });
  }

  /** A contextual exchange occupies one optional slot and uses the ordinary timed cooldown. */
  contextualFlightQuip(relevant: () => boolean): void {
    const galaxy = this.galaxy;
    if (galaxy === null || this.seen.includes(flightQuipId(galaxy)) || !relevant()) {
      return;
    }
    if (this.queue.some((request) => request.optional === "contextual")) {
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
   * One flight step with the game notice showing, if any, at its rank (BOX_PRIORITIES). An
   * ordinary notice ranks below warnings and above everything else: while it shows, requests
   * still queue and a warning or scan receipt may start or keep showing, but any other line waits
   * where it was and resumes once the notice clears. A press refusal outranks every line: the
   * line showing waits where it was, warnings included, and resumes with its own remaining time
   * once the refusal clears, unless its trigger lapses meanwhile; no line starts under it.
   */
  step(dt: number, notice: NoticeRank | null, facts: ConversationFacts): void {
    const galaxy = this.galaxy;
    if (galaxy === null || !Number.isFinite(dt) || dt <= 0) {
      return;
    }
    this.latestFacts = facts;
    this.revalidate();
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
        this.active = null;
      }
      this.queue = this.queue.filter((request) => this.valid(facts, request));
      const [over] = this.queue
        .filter((request) => rank(request) <= BOX_PRIORITIES.indexOf(notice))
        .sort((a, b) => rank(a) - rank(b));
      if (over) {
        this.start(over);
      }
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
    if (this.active) {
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
    } else {
      this.cooldown = Math.max(0, this.cooldown - dt);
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
        this.enqueue({ conversation, holds: always, instance: `guard:${galaxy}:${destination}` });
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
    if (facts.frigateInSight) {
      this.request(
        (trigger) => trigger.kind === "frigate",
        (now) => now.frigateInSight,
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
      // A built galaxy's one broadcast, the line after the holodisks Ada holds (none while she
      // holds none), speaks for its first engagement's drones; a placeholder plays none, and a
      // broadcast bound to a galaxy plays only there.
      const instance = `archie:${galaxy}`;
      const archie =
        BUILT.has(galaxy) && !this.seen.includes(instance)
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
        point,
      });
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
    const penny = this.conversations.find((conversation) => conversation.trigger.kind === "penny");
    const item = facts.lostItemNear;
    if (item !== null && penny) {
      this.enqueue({
        conversation: penny,
        holds: (now) => now.lostItemNear === item,
        instance: pennyInstance(galaxy, item),
      });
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
   * The highest waiting request interrupts a lower one showing, which waits to resume. With
   * nothing showing, an interrupted line, a warning, a notice or chapter arrival guidance can
   * start without waiting for ordinary chatter's cooldown.
   */
  private schedule(facts: ConversationFacts): void {
    this.queue = this.queue.filter((request) => this.valid(facts, request));
    // By rank, interrupted ones first within a rank, then in request order (a stable sort).
    const [next] = this.queue
      .filter((request) => !facts.achievementCovered || !fundingOrAchievement(request))
      .sort(
        (a, b) =>
          rank(a) - rank(b) || Number(b.resume !== undefined) - Number(a.resume !== undefined),
      );
    if (!next) {
      return;
    }
    if (this.active) {
      if (rank(next) < rank(this.active)) {
        this.start(next);
      }
      return;
    }
    if (
      next.resume !== undefined ||
      next.achievement ||
      next.optional === "reaction" ||
      next.optional === "chapterArrival" ||
      rank(next) <= BOX_PRIORITIES.indexOf("notice") ||
      this.cooldown <= EPSILON
    ) {
      this.start(next);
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
      const { elapsed, exposed, line, ...waiting } = interrupted;
      this.queue.unshift({ ...waiting, resume: { elapsed, exposed, line } });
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
   * warning or a scan receipt over an ordinary notice, and no line over a press refusal.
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

  private nextLine(): void {
    this.revalidate();
    const active = this.active;
    if (!active) {
      return;
    }
    if (active.line + 1 < active.conversation.lines.length) {
      active.line += 1;
      active.elapsed = 0;
      return;
    }
    this.active = null;
    active.achievement?.finished();
    this.cooldown = CONVERSATION_TUNING.cooldownSeconds;
    this.quietFor = 0;
  }

  private reset(): void {
    this.latestFacts = undefined;
    this.active = null;
    this.cooldown = 0;
    this.dronesCalled = false;
    this.inFight = false;
    this.nearStations = null;
    this.pennyWait = 0;
    this.playedThisFlight = new Set();
    this.queue = [];
    this.quietFor = 0;
    this.shieldWarned = false;
    this.scanLessonAfterPenny = false;
    this.scanLessonValid = () => true;
  }
}

/** A generic continuation may advance or be skipped without choosing a named action. */
export function linearDialogueContinuation(
  choices: readonly DialogueChoice[],
): "continue" | undefined {
  const visible = choices.filter(({ id }) => id !== "optional");
  const choice = visible[0];
  return visible.length === 1 &&
    choice?.id === "continue" &&
    !choice.refused &&
    (choice.label === "Continue" || choice.label === "Next")
    ? "continue"
    : undefined;
}

type InteractionThread = readonly { key: string; topic: InteractionTopic }[];

type InteractionPage =
  | { kind: "main"; index: number }
  | { kind: "topics" }
  | { kind: "answer"; index: number; thread: InteractionThread }
  | { kind: "fork"; thread: InteractionThread };

type ResolvedTopicExit = { readonly index: number; readonly label: string };

interface InteractionFrame {
  readonly copy: InteractionCopy;
  readonly page: InteractionPage;
  readonly panel: import("./types.ts").DialogueState;
  readonly topicExit: ResolvedTopicExit | undefined;
}

function interactionAtOutcome({ copy, page, topicExit }: InteractionFrame): boolean {
  return (
    page.kind === "main" && page.index >= copy.lines.length - 1 && (page.index !== 0 || !topicExit)
  );
}

function interactionNextPage(frame: InteractionFrame): InteractionPage | undefined {
  const { page, topicExit } = frame;
  if (page.kind === "answer") {
    const topic = page.thread.at(-1)!.topic;
    if (page.index + 1 < topic.lines.length) {
      return { ...page, index: page.index + 1 };
    }
    return topic.choices ? { kind: "fork", thread: page.thread } : { kind: topic.returnTo };
  }
  if (page.kind === "main" && !interactionAtOutcome(frame)) {
    return page.index === 0 && topicExit
      ? { kind: "topics" }
      : { index: page.index + 1, kind: "main" };
  }
  return undefined;
}

function interactionNextAction(frame: InteractionFrame): "page" | "continue" | undefined {
  if (interactionNextPage(frame)) {
    return "page";
  }
  return interactionAtOutcome(frame) ? linearDialogueContinuation(frame.panel.choices) : undefined;
}

/** Reject an ambiguous or incomplete path before offering its topic menu. */
function validInteractionTopics(
  topics: readonly InteractionTopic[],
  ancestors: readonly InteractionTopic[] = [],
): boolean {
  const ids = new Set<string>();
  for (const topic of topics) {
    if (!topic.id?.trim() || ids.has(topic.id) || !topic.label.trim()) {
      return false;
    }
    ids.add(topic.id);
    if (topic.choices) {
      if (
        topic.returnTo !== undefined ||
        !topic.choices.length ||
        ancestors.includes(topic) ||
        !validInteractionTopics(topic.choices, [...ancestors, topic])
      ) {
        return false;
      }
    } else if (topic.returnTo !== "topics" || !topic.lines.length) {
      return false;
    }
  }
  return true;
}

/** Validate the authored edge before displaying or dispatching it. */
function interactionTopicExit(copy: InteractionCopy): ResolvedTopicExit | undefined {
  const edge = copy.topicExit;
  if (copy.topics.length && edge?.label.trim() && edge.target.trim()) {
    const index = copy.lines.findIndex(({ id }) => id === edge.target);
    if (
      index > 0 &&
      copy.lines.findLastIndex(({ id }) => id === edge.target) === index &&
      validInteractionTopics(copy.topics)
    ) {
      return { index, label: edge.label };
    }
  }
  // An invalid edge leaves the main exchange available as ordinary linear pages.
  return undefined;
}

/** Traverses presentation pages and remembers the continuation of outcomes already applied. */
export class InteractionConversation {
  private live: InteractionFrame["panel"] | null = null;
  private frame: InteractionFrame | null = null;
  private history: InteractionFrame[] = [];
  private readonly applied = new Map<
    InteractionFrame["panel"],
    { id: string; next: InteractionFrame }
  >();
  private choosing: string | undefined;
  private readonly completed = new Set<string>();
  private docked: string | undefined;

  show(copy: InteractionCopy, panel: InteractionFrame["panel"]): void {
    if (panel === this.live) {
      return;
    }
    const next: InteractionFrame = {
      copy,
      page: { index: 0, kind: "main" },
      panel,
      topicExit: interactionTopicExit(copy),
    };
    if (this.choosing && this.live && this.frame?.panel === this.live) {
      this.applied.set(this.live, { id: this.choosing, next });
      this.history.push(this.frame);
    } else {
      this.clearPage();
    }
    this.live = panel;
    this.frame = next;
  }

  private get page(): InteractionPage {
    return this.frame?.page ?? { index: 0, kind: "main" };
  }

  private get copy(): InteractionCopy | null {
    return this.frame?.copy ?? null;
  }

  private get panel(): InteractionFrame["panel"] | null {
    return this.frame?.panel ?? null;
  }

  get afterAppliedOutcome(): boolean {
    return this.panel !== this.live;
  }

  canReplayChoice(id: string): boolean {
    return (
      !this.afterAppliedOutcome || (this.panel && this.applied.get(this.panel)?.id === id) === true
    );
  }

  choose(id: string, apply: () => void): void {
    if (!this.frame) {
      return;
    }
    const past = this.applied.get(this.frame.panel);
    if (past) {
      if (past.id === id) {
        this.history.push(this.frame);
        this.frame = { ...past.next };
      }
    } else if (!this.afterAppliedOutcome) {
      this.choosing = id;
      try {
        apply();
      } finally {
        this.choosing = undefined;
      }
    }
  }

  get line(): InteractionLine | null {
    const page = this.page;
    if (page.kind === "answer" || page.kind === "fork") {
      const lines = page.thread.at(-1)?.topic.lines;
      return (page.kind === "answer" ? lines?.[page.index] : lines?.at(-1)) ?? null;
    }
    const lines = this.copy?.lines;
    return (page.kind === "main" ? (lines?.[page.index] ?? lines?.at(-1)) : lines?.[0]) ?? null;
  }

  get atOutcome(): boolean {
    return this.frame !== null && interactionAtOutcome(this.frame);
  }

  get choices() {
    const panel = this.panel;
    if (!this.atOutcome || !panel) {
      return [];
    }
    return panel.choices.filter(({ id }) => id !== "optional");
  }

  get atChoice(): boolean {
    return this.choices.length > 0 && this.linearContinuation === undefined;
  }

  get linearContinuation(): "continue" | undefined {
    return linearDialogueContinuation(this.choices);
  }

  get nextAction(): "page" | "continue" | undefined {
    return this.frame ? interactionNextAction(this.frame) : undefined;
  }

  /** An unvisited model continuation has no known successor until the caller commits it. */
  get canSkip(): boolean {
    const frame = this.frame;
    if (!frame) {
      return false;
    }
    const page = interactionNextPage(frame);
    if (page) {
      return interactionNextAction({ ...frame, page }) !== undefined;
    }
    const applied = this.applied.get(frame.panel);
    return (
      this.nextAction === "continue" &&
      applied?.id === "continue" &&
      interactionNextAction(applied.next) !== undefined
    );
  }

  get party(): string {
    return this.copy?.party ?? "Astra";
  }

  get topics(): readonly InteractionTopic[] {
    if (this.page.kind === "topics") {
      return this.copy?.topics ?? [];
    }
    if (this.page.kind === "fork") {
      return this.page.thread.at(-1)?.topic.choices ?? [];
    }
    return [];
  }

  get topicExitLabel(): string | undefined {
    return this.currentTopicExit?.label;
  }

  private get currentTopicExit() {
    return this.page.kind === "topics" ? this.frame?.topicExit : undefined;
  }

  get hasPrevious(): boolean {
    return this.history.length > 0;
  }

  previous(): void {
    const previous = this.history.pop();
    if (previous) {
      this.frame = { ...previous };
    }
  }

  private showPage(page: InteractionPage): void {
    if (this.frame) {
      this.history.push(this.frame);
      this.frame = { ...this.frame, page };
    }
  }

  private topicKey(id: string): string {
    const ancestors =
      this.page.kind === "fork" ? this.page.thread.map(({ topic }) => topic.id) : [];
    return JSON.stringify([this.panel?.context, ...ancestors, id]);
  }

  completedTopic(id: string): boolean {
    return this.topics.some((topic) => topic.id === id) && this.completed.has(this.topicKey(id));
  }

  /** A control's selection is valid only on the page that offered it. */
  private onCurrentPage(run: () => void): () => void {
    const frame = this.frame;
    return () => {
      if (frame && this.frame === frame) {
        run();
      }
    };
  }

  topicAction(id: string): () => void {
    return this.onCurrentPage(() => {
      const topic = this.topics.find((option) => option.id === id);
      if (topic) {
        const parents = this.page.kind === "fork" ? this.page.thread : [];
        const thread = [...parents, { key: this.topicKey(id), topic }];
        this.showPage(
          topic.lines.length > 0 ? { index: 0, kind: "answer", thread } : { kind: "fork", thread },
        );
      }
    });
  }

  topicExitAction(): () => void {
    return this.onCurrentPage(() => {
      const exit = this.currentTopicExit;
      if (exit) {
        this.showPage({ index: exit.index, kind: "main" });
      }
    });
  }

  advance(): void {
    const frame = this.frame;
    const next = frame && interactionNextPage(frame);
    if (!frame || !next) {
      return;
    }
    if (frame.page.kind === "answer" && next.kind === "topics") {
      for (const { key } of frame.page.thread) {
        this.completed.add(key);
      }
    }
    this.showPage(next);
  }

  /** Leave material outcomes for explicit selection; Skip never marks a topic as read. */
  skip(): void {
    const from = this.frame;
    let next = from && this.applied.get(from.panel);
    if (from && next) {
      this.history.push(from);
      while (next) {
        this.frame = { ...next.next };
        next = this.applied.get(this.frame.panel);
      }
    }
    if (this.copy && !this.atOutcome) {
      this.showPage({
        index: Math.max(0, this.copy.lines.length - 1),
        kind: "main",
      });
    }
  }

  questChoice(id: string, context: InteractionContext): boolean {
    return (
      !this.afterAppliedOutcome &&
      this.panel?.context === "needle.learning" &&
      ["show", "feedback", "independent"].includes(id) &&
      (typeof context === "number" ||
        (context.progress.needle?.met === true && !context.progress.needle.briefed))
    );
  }

  setDocked(docked: string | undefined): void {
    if (docked !== this.docked) {
      this.docked = docked;
      this.reset();
    }
  }

  hide(): void {
    this.clearPage();
    if (!this.docked) {
      this.completed.clear();
    }
  }

  reset(): void {
    this.clearPage();
    this.completed.clear();
  }

  private clearPage(): void {
    this.live = null;
    this.frame = null;
    this.history = [];
    this.applied.clear();
  }
}

export type InteractionContext =
  | number
  | {
      readonly galaxy: number;
      readonly docked?: string;
      readonly progress: Pick<GalaxyProgress, "needle" | "phantom" | "stage">;
    };

/** Resolves authored chapter lines and legacy role labels through the existing cast. */
export function interactionCopy(
  context: InteractionContext,
  panel: import("./types.ts").DialogueState,
): InteractionCopy {
  const galaxy = typeof context === "number" ? context : context.galaxy;
  const chapter = /^andromeda:([A-Za-z]+)$/u.exec(panel.context)?.[1];
  if (
    galaxy === 5 &&
    typeof context !== "number" &&
    chapter &&
    Object.hasOwn(ANDROMEDA_CONVERSATIONS, chapter)
  ) {
    const copy = andromedaConversation(context.progress, chapter as AndromedaConversationId);
    return {
      lines: copy.lines.map(({ speaker, ...line }) => ({ ...line, speaker: speaker ?? "" })),
      party: copy.party,
      ...(copy.topicExit && { topicExit: copy.topicExit }),
      topics: (copy.questions ?? []).map(({ id, label, returnTo, speaker, text }) => ({
        id,
        label,
        lines: [{ speaker: speaker ?? "", text }],
        returnTo,
      })),
    };
  }
  const roles: Readonly<Record<string, string>> = {
    Grower: "Clover",
    Miner: "Mica",
    "Regular visitor": panel.context === "approach" ? "Jasper" : "Opal",
    Salvager: "Patch",
    Station: "Quartz",
    Whale: "Marlo",
    Workshop: "Rivet",
  };
  const name = roles[panel.title] ?? panel.title;
  if (panel.context === "holodiskHandover") {
    const party = ["Clover", "Rivet", "Patch"].includes(name) ? name : "Clover";
    return holodiskHandoverCopy(party);
  }
  if (panel.context === "tow") {
    const tow = CONVERSATIONS.find(
      ({ trigger }) => trigger.kind === "job" && trigger.moment === "towAttached",
    );
    return {
      lines:
        tow?.lines.map(({ speaker, text }) => ({ speaker: SPEAKERS[speaker].name, text })) ?? [],
      party: "Astra",
      topics: [],
    };
  }
  let copyContext: string | null = panel.context;
  const settlement = /^phantom\.(phantomSettlement[123])$/u.exec(panel.context)?.[1];
  if (galaxy === 6 && typeof context !== "number" && context.progress.phantom && settlement) {
    const key = phantomSettlementCopy(context.progress.phantom.freed, settlement);
    copyContext = key === null ? null : `phantom.${key}`;
  }
  const authored =
    copyContext === null
      ? undefined
      : (INTERACTION_COPY[`${galaxy}.${copyContext}`] ?? INTERACTION_COPY[copyContext]);
  if (authored) {
    if (
      galaxy === 1 &&
      panel.context === "salvager" &&
      panel.choices.some(({ id }) => id === "viaGrowers")
    ) {
      return {
        ...authored,
        lines: [...authored.lines, { speaker: "Patch", text: SUNFLOWER_APPROACH_COPY.question }],
      };
    }
    if (panel.context === "holodiskLead") {
      return { ...authored, lines: authored.lines.slice(0, 2), topics: [] };
    }
    if (panel.context === "holodiskLeadSong") {
      return { ...authored, lines: authored.lines.slice(2) };
    }
    return authored;
  }
  const narration = ["reunionDeparture", "approachDocking"].includes(panel.context);
  const known = ["Ada", "Astra", "Penny", ...Object.values(CAST).map(({ name }) => name)].includes(
    name,
  );
  const inlineText = taskPanelInlineText(galaxy, panel);
  return {
    lines: [
      {
        ...(inlineText ? { inlineText } : {}),
        speaker: narration ? "" : known ? name : "Astra",
        text: panel.text,
      },
    ],
    party: narration ? (galaxy === 3 ? "Marlo" : "Jasper") : known ? name : "Astra",
    topics: [],
  };
}
