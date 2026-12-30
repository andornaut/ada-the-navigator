import { hasFiniteFields } from "@andornaut/game-kit/runtime/json";

import { NEEDLE, NEEDLE_CHAIN, type NeedleStoryCourse } from "../../../data/needle.ts";
import type { Vec } from "../../../data/types.ts";

export type NeedleApproach = "show" | "feedback" | "independent";
export interface NeedleProgress {
  practiceLit: number;
  /** Absent with braidLit from a save that cleared the practice run without these courses. */
  bobbinLit?: number;
  braidLit?: number;
  eyeLit: number;
  /** Absent until Ada makes the required practice choice through Loom's Talk. */
  approach?: NeedleApproach;
}
export function unfinishedNeedleCourse(
  progress: Readonly<NeedleProgress> | undefined,
): NeedleStoryCourse | undefined {
  return progress?.approach
    ? NEEDLE_CHAIN.find(({ gates, lit }) => (progress[lit] ?? gates) < gates)?.kind
    : undefined;
}
const cleared = ({ gates, lit }: { readonly gates: number; readonly lit: unknown }): boolean =>
  lit === gates;

/** Strict finite save validation; a started course requires every earlier one cleared. */
export function readNeedleProgress(value: unknown): NeedleProgress | null {
  if (!value || typeof value !== "object") {
    return null;
  }
  const p = value as Record<string, unknown>;
  const count = (n: unknown, max: number): n is number =>
    typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;
  const skipped = p.bobbinLit === undefined && p.braidLit === undefined;
  const chain = NEEDLE_CHAIN.filter(
    ({ kind }) => !skipped || kind === "practice" || kind === "eye",
  ).map(({ gates, lit }) => ({ gates, lit: p[lit] }));
  if (
    !chain.every(({ gates, lit }) => count(lit, gates)) ||
    chain.some(({ lit }, index) => index > 0 && lit !== 0 && !cleared(chain[index - 1]!)) ||
    (p.approach !== undefined &&
      !["show", "feedback", "independent"].includes(String(p.approach))) ||
    (p.practiceLit !== 0 && p.approach === undefined)
  ) {
    return null;
  }
  return {
    ...(p.approach === undefined ? {} : { approach: p.approach as NeedleApproach }),
    ...(skipped ? {} : { bobbinLit: p.bobbinLit as number, braidLit: p.braidLit as number }),
    eyeLit: p.eyeLit as number,
    practiceLit: p.practiceLit as number,
  };
}

export interface NeedleChapterProgress extends NeedleProgress {
  met: boolean;
  briefed: boolean;
  practiceThanked: boolean;
}
interface NeedleCue {
  speaker: "loom" | "ada" | "astra";
  text: string;
}
export interface NeedleFlight {
  anchor: Vec;
  /** Where the two drawn courses start; absent when the save skips them. */
  sites?: { bobbin: Vec; braid: Vec };
  activityPatrol?: { id: number; tried: number[] };
  chatter: NeedleCue[];
  /** From an earlier save, whose drone pack held the Eye's exit. */
  exitPackPlaced?: boolean;
  /** Older flights retain their original gates and persistent debris layout. */
  eyeBend?: true;
  /** The current course can be started with zero cleared gates, including across Continue. */
  startedCourse?: NeedleStoryCourse;
}

export function readNeedleChapterProgress(value: unknown): NeedleChapterProgress | null {
  const base = readNeedleProgress(value);
  if (!base || !value || typeof value !== "object") {
    return null;
  }
  const record = value as NeedleChapterProgress;
  if (
    [record.met, record.briefed, record.practiceThanked].some(
      (flag) => typeof flag !== "boolean",
    ) ||
    (record.briefed && !record.met) ||
    record.briefed !== Boolean(record.approach) ||
    ((base.practiceLit || base.eyeLit) && !record.briefed) ||
    (record.practiceThanked && base.practiceLit !== NEEDLE.practiceGates)
  ) {
    return null;
  }
  return {
    ...base,
    briefed: record.briefed,
    met: record.met,
    practiceThanked: record.practiceThanked,
  };
}
export function validNeedleFlight(value: unknown): value is NeedleFlight {
  if (!value || typeof value !== "object") {
    return false;
  }
  const state = value as NeedleFlight & { readonly guidance?: unknown };
  const point = (value: unknown): value is Vec => hasFiniteFields(["x", "y"], value);
  return (
    point(state.anchor) &&
    (state.sites === undefined ||
      (state.sites !== null && point(state.sites.bobbin) && point(state.sites.braid))) &&
    (state.activityPatrol === undefined ||
      (state.activityPatrol !== null &&
        Number.isSafeInteger(state.activityPatrol.id) &&
        state.activityPatrol.id >= 0 &&
        Array.isArray(state.activityPatrol.tried) &&
        state.activityPatrol.tried.length <= NEEDLE.activityPatrolGates.length &&
        state.activityPatrol.tried.every((index) =>
          NEEDLE.activityPatrolGates.some((gate) => gate === index),
        ) &&
        new Set(state.activityPatrol.tried).size === state.activityPatrol.tried.length)) &&
    (state.exitPackPlaced === undefined || typeof state.exitPackPlaced === "boolean") &&
    (state.eyeBend === undefined || state.eyeBend === true) &&
    (state.guidance === undefined || point(state.guidance)) &&
    (state.startedCourse === undefined ||
      NEEDLE_CHAIN.some(({ kind }) => kind === state.startedCourse)) &&
    Array.isArray(state.chatter) &&
    state.chatter.length <= 16 &&
    state.chatter.every(
      (cue) =>
        ["loom", "ada", "astra"].includes(cue.speaker) &&
        typeof cue.text === "string" &&
        cue.text.length <= 240,
    )
  );
}
