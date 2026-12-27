import { NEEDLE_CADENCE } from "../../../data/capitalBosses.ts";
import type { ConversationLine } from "../../../data/conversations.ts";
import { ECONOMY } from "../../../data/economy.ts";
import {
  isNeedleCourseStart,
  NEEDLE,
  NEEDLE_CHAIN,
  NEEDLE_PLACES,
  type NeedleStoryCourse,
} from "../../../data/needle.ts";
import { NEEDLE_COPY, NEEDLE_COURSE_COPY, NEEDLE_LEARNING } from "../../../data/needleCopy.ts";
import type { Vec } from "../../../data/types.ts";
import type { CapitalBossProgress } from "../../capitalBossEncounter.ts";
import type { ChapterContext, ChapterResult } from "../../chapterProtocol.ts";
import {
  ensureDestinationAt,
  ensureRememberedDestination,
  placedDestination,
  releaseDiskSite,
  removeDestination,
  reserveDiskSite,
  spawnChapterEnemy,
} from "../../flight/index.ts";
import { worldActivateFlightRegion } from "../../geography.ts";
import type { DialogueChoice, DialogueState, UseAction } from "../../types.ts";
import { shipTuning } from "../../upgrades.ts";
import { flightWorldContext, worldDistance, worldPoint, wrapPoint } from "../../world/index.ts";
import {
  needleChainCourses,
  type NeedleCourse,
  needleCourses,
  needleLearningFeedback,
  stepNeedleCourse,
} from "../geometry.ts";
import { drawNeedleSites } from "../placement/index.ts";
import {
  type NeedleCadencePlacement,
  planNeedleCadence,
  planNeedleExit,
} from "../routePlan/index.ts";
import {
  type NeedleApproach,
  type NeedleChapterProgress,
  type NeedleFlight,
  unfinishedNeedleCourse,
} from "../state/index.ts";

export { needleLayoutFits } from "../placement/index.ts";

const progressOf = (context: ChapterContext): NeedleChapterProgress =>
  (context.progress.needle ??= {
    briefed: false,
    eyeLit: 0,
    met: false,
    practiceLit: 0,
    practiceThanked: false,
  });
const chainCourse = (kind: NeedleStoryCourse) => NEEDLE_CHAIN.find((entry) => entry.kind === kind)!;
const stateOf = (context: ChapterContext) => context.flight.needle;
const nearbyStarts = new WeakMap<NeedleFlight, NeedleStoryCourse>();

export type NeedleTrackedObjective = {
  readonly id: (typeof NEEDLE_CHAIN)[number]["place"];
  readonly point: Readonly<Vec>;
} & ({ readonly step: "flag" } | { readonly step: "ring"; readonly ringIndex: number });

/** Supplies one revealed course step to the existing tracked story objective. */
export function needleTrackedObjective(context: ChapterContext): NeedleTrackedObjective | null {
  const progress = context.progress.needle;
  if (
    context.flight.galaxy !== 4 ||
    !progress?.briefed ||
    context.progress.holodisk ||
    context.progress.questComplete
  ) {
    return null;
  }
  const kind = unfinishedNeedleCourse(progress);
  const course = kind && needleCourses(context.flight)?.[kind];
  if (!kind || !course) {
    return null;
  }
  const { lit, place: id } = chainCourse(kind);
  const ringIndex = progress[lit] ?? 0;
  if (ringIndex > 0 || stateOf(context)?.startedCourse === kind) {
    return { id, point: { ...course.gates[ringIndex]!.point }, ringIndex, step: "ring" };
  }
  return { id, point: { ...course.path[0]! }, step: "flag" };
}

function nearCourseStart(context: ChapterContext, course: NeedleCourse): boolean {
  const { player } = context.flight;
  const start = course.path[0]!;
  return (
    worldDistance(flightWorldContext(context.flight), player, start) <=
    context.content.tuning.talkRange
  );
}
export { needleCourses } from "../geometry.ts";
export { NEEDLE_CADENCE };

export const NEEDLE_CADENCE_CUES = {
  approach: {
    speaker: "captainCadence",
    text: "Hold at the channel mouth. Fire when they come through.",
  },
  resolved: {
    speaker: "astra",
    text: "I picked up a transmission. I've saved it to our flight log.",
  },
} as const satisfies Record<string, ConversationLine>;

/** The optional mark becomes eligible at the final gate, independently of disk collection. */
export function needleCadenceSite(
  context: ChapterContext,
  placement: NeedleCadencePlacement,
): Vec | null {
  if (
    context.flight.galaxy !== 4 ||
    context.progress.needle?.eyeLit !== NEEDLE.eyeGates ||
    context.progress.capitalBoss
  ) {
    return null;
  }
  const courses = needleCourses(context.flight);
  return courses
    ? planNeedleCadence(
        flightWorldContext(context.flight),
        courses,
        context.content.tuning.talkRange,
        placement,
      )
    : null;
}

/** One log entry per outcome. The caller owns the completed-memory reveal gate. */
export function needleCadenceTransmission(
  boss: CapitalBossProgress | undefined,
  archieRevealed: boolean,
): { readonly id: string; readonly text: string } | null {
  return boss?.phase === "resolved"
    ? {
        id: `${NEEDLE_CADENCE.id}:transmission`,
        text: archieRevealed
          ? "Admiral Archie's orders: Hold the exits. Recover every disk."
          : "Orders from fleet command: Hold the exits. Recover every disk.",
      }
    : null;
}

/**
 * The holodisk stands past the Eye's exit once the last gate is lit, known as the quest's
 * destination. Until then only its site is kept, and a saved flight's earlier disk is taken out.
 */
function placeNeedleDisk(context: ChapterContext, site: Vec): void {
  const { content, flight, progress } = context;
  if (progress.needle?.eyeLit !== NEEDLE.eyeGates) {
    reserveDiskSite(flight, site);
    if (placedDestination(flight, "holodisk")) {
      removeDestination(content, "holodisk", flight);
    }
    if (progress.known.includes("holodisk")) {
      progress.known = progress.known.filter((id) => id !== "holodisk");
    }
    if (progress.markerKnowledge) {
      delete progress.markerKnowledge.holodisk;
    }
    return;
  }
  const world = flightWorldContext(flight);
  const retained = flight.world.notables.holodisk;
  if (retained) {
    worldActivateFlightRegion(world, content, retained, flight);
  }
  const disk = ensureDestinationAt(content, "holodisk", site, flight);
  // Older flights retain the same disk identity at the exit of the shorter Eye.
  Object.assign(disk, world.worldSide === undefined ? site : wrapPoint(world.worldSide, site));
  releaseDiskSite(flight);
  if (!progress.known.includes("holodisk")) {
    progress.known.push("holodisk");
    progress.discoveries++;
  }
}

/** Canonical placement and enemy helpers own world retention, pack accounting and physics. */
export function initNeedle(context: ChapterContext): void {
  if (context.flight.galaxy !== 4) {
    return;
  }
  progressOf(context);
  let state = stateOf(context);
  if (!state) {
    const loom = ensureRememberedDestination(
      context.content,
      context.progress,
      "elderLoom",
      context.flight,
    );
    const anchor = { x: loom.x, y: loom.y };
    const sites = drawNeedleSites(context, anchor);
    state = {
      anchor,
      chatter: [],
      exitPackPlaced: false,
      eyeBend: true,
      ...(sites && { sites }),
    };
    context.flight.needle = state;
  }
  const layout = needleCourses(context.flight)!;
  const world = flightWorldContext(context.flight);
  for (const course of needleChainCourses(layout)) {
    const { place } = NEEDLE_CHAIN.find(({ kind }) => kind === course.kind)!;
    const start = course.path[0]!;
    const flag = ensureDestinationAt(context.content, place, start, context.flight);
    // A restored flight's flag stands at its course's current entry.
    Object.assign(flag, world.worldSide === undefined ? start : wrapPoint(world.worldSide, start));
  }
  if (!context.progress.holodisk) {
    placeNeedleDisk(context, layout.eye.holodisk);
  }
  if (!state.exitPackPlaced && !context.progress.holodisk) {
    for (const actor of planNeedleExit(context.flight.seed, layout.eye.pack)) {
      spawnChapterEnemy(context.content, actor.archetype, actor.id, actor.point, context.flight, {
        home: actor.home,
        packId: actor.packId,
      });
    }
    state.exitPackPlaced = true;
  }
}
/** Gate attempts use the actual frame displacement, resultant velocity and bought engine top speed. */
export function stepNeedle(context: ChapterContext, _seconds: number, previous: Vec): void {
  const progress = progressOf(context);
  const state = stateOf(context);
  const layout = needleCourses(context.flight);
  if (!state || !layout || !progress.briefed) {
    return;
  }
  const exit = layout.eye.path.at(-1)!;
  const world = flightWorldContext(context.flight);
  if (
    progress.eyeLit === NEEDLE.eyeGates &&
    !state.exitWarned &&
    worldDistance(world, context.flight.player, exit) <= layout.eye.width
  ) {
    state.chatter.push({ speaker: "astra", text: NEEDLE_LEARNING.drones });
    state.exitWarned = true;
  }
  if (context.progress.holodisk) {
    return;
  }
  const kind = unfinishedNeedleCourse(progress);
  if (!kind) {
    nearbyStarts.delete(state);
    return;
  }
  const course = layout[kind];
  if (!course) {
    return;
  }
  if (nearCourseStart(context, course)) {
    state.startedCourse = kind;
    if (nearbyStarts.get(state) !== kind) {
      nearbyStarts.set(state, kind);
      state.chatter.push({ speaker: "loom", text: NEEDLE_COURSE_COPY.approach });
    }
  } else {
    nearbyStarts.delete(state);
  }
  const litKey = chainCourse(kind).lit;
  const lit = progress[litKey] ?? 0;
  const from = worldPoint(world, course.path[0]!, previous);
  const attempt = stepNeedleCourse(
    {
      from,
      to: worldPoint(world, from, context.flight.player),
      topSpeed: shipTuning(ECONOMY, context.content, context.flight.levels).physics.maxSpeed,
      velocity: context.flight.velocity,
    },
    course,
    lit,
  );
  progress[litKey] = attempt.lit;
  if (attempt.lit === course.gates.length) {
    delete state.startedCourse;
  } else if (attempt.missed || attempt.passed.length) {
    state.startedCourse = kind;
  }
  const feedback = needleLearningFeedback(progress, attempt);
  if (feedback) {
    state.chatter.push({ speaker: "loom", text: feedback });
  }
  if (attempt.lit === course.gates.length && attempt.passed.length) {
    if (kind === "eye") {
      state.chatter.push({ speaker: "ada", text: NEEDLE_LEARNING.eyeComplete });
    } else if (layout.bobbin) {
      state.chatter.push({ speaker: "loom", text: NEEDLE_LEARNING.courseComplete[kind] });
    }
  }
}
function panel(key: keyof typeof NEEDLE_COPY): DialogueState {
  const copy = NEEDLE_COPY[key]!;
  return {
    choices: [{ id: "continue", label: "Continue" }],
    context: `needle.${key}`,
    text: copy.lines.map((line) => line.text).join("\n\n"),
    title: key === "collect" ? "Holodisk" : "Elder Loom",
  };
}
function learningPanel(change = false): DialogueState {
  return {
    choices: (["show", "feedback", "independent"] as const).map((id) => ({
      id,
      label: NEEDLE_LEARNING[id].label,
    })),
    context: change ? "needle.learningChange" : "needle.learning",
    text: NEEDLE_LEARNING.prompt,
    title: "Elder Loom",
  };
}
export function useNeedle(context: ChapterContext, id: string): ChapterResult | undefined {
  const progress = progressOf(context);
  if (id === "elderLoom") {
    if (!progress.met) {
      return { dialogue: panel("arrival") };
    }
    if (!progress.briefed) {
      return { dialogue: panel("practice") };
    }
    const dialogue = panel(
      progress.practiceLit === NEEDLE.practiceGates ? practiceCompleteCopy(progress) : "practice",
    );
    dialogue.choices.push({ id: "changeApproach", label: NEEDLE_LEARNING.changeLabel });
    return { dialogue };
  }
  if (id === "holodisk") {
    return canCollect(context) ? { dialogue: panel("collect") } : { useRefused: true };
  }
  return undefined;
}
function practiceCompleteCopy(progress: NeedleChapterProgress): string {
  const next = unfinishedNeedleCourse(progress);
  return next === "bobbin"
    ? "practiceCompleteBobbin"
    : next === "braid"
      ? "practiceCompleteBraid"
      : "practiceComplete";
}
function canCollect(context: ChapterContext): boolean {
  if (context.progress.holodisk || context.progress.needle?.eyeLit !== NEEDLE.eyeGates) {
    return false;
  }
  const disk = context.flight.objects.find(
    (object) => object.id === "holodisk" && object.kind === "destination",
  );
  return Boolean(
    disk &&
    Math.hypot(context.flight.player.x - disk.x, context.flight.player.y - disk.y) <=
      context.content.tuning.talkRange,
  );
}
/** The next authored panel or memory reached by a generic continuation. */
export function needleFollowUp(context: ChapterContext, id: string) {
  const progress = context.progress.needle;
  if (id === "needle.arrival" && !progress?.met) {
    return "practice";
  }
  if (id === "needle.practice" && progress?.met && !progress.briefed) {
    return "learning";
  }
  return id === "needle.collect" && canCollect(context) ? "holodisk" : undefined;
}
export function chooseNeedle(
  context: ChapterContext,
  dialogue: DialogueState,
  choice: string,
): ChapterResult | undefined {
  if (["activity:elderLoom", "activityActive:elderLoom"].includes(dialogue.context)) {
    if (
      choice === "changeApproach" &&
      needleActivityChoices(context, "elderLoom").length &&
      dialogue.choices.some((offered) => offered.id === choice && !offered.refused)
    ) {
      return { dialogue: learningPanel(true) };
    }
    return undefined;
  }
  if (!dialogue.context.startsWith("needle.")) {
    return undefined;
  }
  if (!dialogue.choices.some((offered) => offered.id === choice && !offered.refused)) {
    return {};
  }
  const progress = progressOf(context);
  if (
    choice === "changeApproach" &&
    progress.briefed &&
    dialogue.context.startsWith("needle.practice")
  ) {
    return { dialogue: learningPanel(true) };
  }
  if (
    ((dialogue.context === "needle.learning" &&
      !progress.briefed &&
      progress.approach === undefined) ||
      (dialogue.context === "needle.learningChange" && progress.briefed)) &&
    ["show", "feedback", "independent"].includes(choice) &&
    progress.met
  ) {
    progress.approach = choice as NeedleApproach;
    progress.briefed = true;
    const state = stateOf(context)!;
    state.chatter.push({ speaker: "loom", text: NEEDLE_LEARNING[progress.approach].response });
    return {};
  }
  if (choice !== "continue") {
    return {};
  }
  const next = needleFollowUp(context, dialogue.context);
  if (next === "holodisk") {
    return { complete: true, holodisk: {} };
  }
  if (next === "practice") {
    progress.met = true;
    context.progress.introduced = true;
    return { dialogue: panel("practice") };
  }
  if (next === "learning") {
    return { dialogue: learningPanel() };
  }
  if (
    dialogue.context.startsWith("needle.practiceComplete") &&
    progress.practiceLit === NEEDLE.practiceGates
  ) {
    progress.practiceThanked = true;
  }
  return {};
}
/** The place each objective sends Ada to, in the order of the chapter's objectives. */
const OBJECTIVE_PLACES = ["elderLoom", ...NEEDLE_PLACES, null] as const;
export function needleObjectiveIndex(context: ChapterContext): number {
  const progress = progressOf(context);
  if (context.progress.holodisk || context.progress.questComplete) {
    return OBJECTIVE_PLACES.length - 1;
  }
  if (!progress.met) {
    return context.progress.known.includes("elderLoom") ? 1 : 0;
  }
  if (!progress.approach) {
    return 2;
  }
  const next = unfinishedNeedleCourse(progress);
  return OBJECTIVE_PLACES.indexOf(next ? chainCourse(next).place : "holodisk");
}
export function needleObjective(context: ChapterContext): string | null {
  return OBJECTIVE_PLACES[needleObjectiveIndex(context)] ?? null;
}
/** Optional chapter help does not replace the central activity's Take, Drop or Continue actions. */
export function needleActivityChoices(
  context: ChapterContext,
  place: string,
): readonly DialogueChoice[] {
  return context.flight.galaxy === 4 && place === "elderLoom" && context.progress.needle?.briefed
    ? [{ id: "changeApproach", label: NEEDLE_LEARNING.changeLabel }]
    : [];
}
export function needleAction(context: ChapterContext, id: string): UseAction | undefined {
  if (
    context.flight.galaxy !== 4 ||
    isNeedleCourseStart(id) ||
    !NEEDLE_PLACES.some((place) => place === id)
  ) {
    return undefined;
  }
  return id === "elderLoom" ? "talk" : "use";
}
