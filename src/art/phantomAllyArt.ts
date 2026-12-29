import { hexColour } from "@andornaut/game-kit/runtime/colour";
import { asRecord, isFraction, isPositive } from "@andornaut/game-kit/runtime/json";

import { GALAXY_ID } from "../data/galaxies.ts";
import type { PhantomAllySpec } from "../model/phantom/allies/index.ts";

export const PHANTOM_ALLIES_ART = "phantom-allies";

interface Stroke {
  readonly alpha: number;
  readonly width: number;
}
interface Song {
  readonly colour: number;
  readonly fieldAlpha: number;
  /** The song's colour on a light field. */
  readonly lightColour: number;
  readonly rim: Stroke;
  readonly ripples: Stroke & { readonly count: number; readonly periodMs: number };
  readonly droneRing: Stroke & { readonly margin: number };
}
export interface AllyJumpStep {
  readonly ms: number;
  readonly glow?: "full" | "mid" | "low";
  readonly iris?: number;
  readonly scale?: number;
  readonly star?: boolean;
  readonly stretch?: number;
  readonly white?: number;
}
export interface AllyJump {
  readonly glowReference: number;
  readonly fadeMs: number;
  readonly in: readonly AllyJumpStep[];
  readonly out: readonly AllyJumpStep[];
}
export interface PhantomAllyArt {
  readonly projects: ReadonlyMap<string, string>;
  readonly quests: ReadonlyMap<string, string>;
  readonly song?: Song;
  readonly jump?: AllyJump;
}

function stroke(value: unknown): Stroke | undefined {
  const data = asRecord(value);
  return isFraction(data?.alpha) && isPositive(data?.width)
    ? { alpha: data.alpha, width: data.width }
    : undefined;
}

function readSong(value: unknown): Song | undefined {
  const data = asRecord(value);
  const field = asRecord(data?.field);
  const rim = stroke(data?.rim);
  const ring = asRecord(data?.droneRing);
  const droneRing = stroke(ring);
  const ripple = asRecord(data?.ripples);
  const ripples = stroke(ripple);
  if (
    typeof data?.color !== "string" ||
    !/^#[a-f0-9]{6}$/iu.test(data.color) ||
    typeof data.lightColor !== "string" ||
    !/^#[a-f0-9]{6}$/iu.test(data.lightColor) ||
    (data.quest !== undefined && data.quest !== "whirlpool") ||
    !isFraction(field?.alpha) ||
    !rim ||
    !droneRing ||
    !isPositive(ring?.margin) ||
    !ripples ||
    !isPositive(ripple?.count) ||
    !Number.isInteger(ripple.count) ||
    !isPositive(ripple.periodMs)
  ) {
    return undefined;
  }
  return {
    colour: hexColour(data.color),
    droneRing: { ...droneRing, margin: ring.margin },
    fieldAlpha: field.alpha,
    lightColour: hexColour(data.lightColor),
    rim,
    ripples: { ...ripples, count: ripple.count, periodMs: ripple.periodMs },
  };
}

function readJumpSteps(value: unknown): AllyJumpStep[] | undefined {
  if (!Array.isArray(value) || !value.length) {
    return undefined;
  }
  const steps: AllyJumpStep[] = [];
  for (const item of value as unknown[]) {
    const data = asRecord(item);
    if (!isPositive(data?.ms)) {
      return undefined;
    }
    const { glow, iris, ms, scale, star, stretch, white } = data;
    if (
      (glow !== undefined && glow !== "full" && glow !== "mid" && glow !== "low") ||
      (iris !== undefined && !isPositive(iris)) ||
      (scale !== undefined && !isPositive(scale)) ||
      (star !== undefined && typeof star !== "boolean") ||
      (stretch !== undefined && !isPositive(stretch)) ||
      (white !== undefined && !isFraction(white))
    ) {
      return undefined;
    }
    steps.push({ glow, iris, ms, scale, star, stretch, white } as AllyJumpStep);
  }
  return steps;
}

function readJump(value: unknown): AllyJump | undefined {
  const data = asRecord(value);
  const reduced = asRecord(data?.reducedMotion);
  const arrival = readJumpSteps(data?.in);
  const departure = readJumpSteps(data?.out);
  if (!arrival || !departure || !isPositive(data?.glowReference) || !isPositive(reduced?.fadeMs)) {
    return undefined;
  }
  return { fadeMs: reduced.fadeMs, glowReference: data.glowReference, in: arrival, out: departure };
}

function craftMap(value: unknown): ReadonlyMap<string, string> {
  const rows = new Map<string, string>();
  for (const [key, entry] of Object.entries(asRecord(value) ?? {})) {
    const craft = asRecord(entry)?.craft;
    if (typeof craft === "string" && /^[a-z][a-z0-9-]*$/u.test(craft)) {
      rows.set(key, craft);
    }
  }
  return rows;
}

/** Art supplies display data only. Eligibility, position and song reach come from the flight. */
export function readPhantomAllyArt(value: unknown): PhantomAllyArt | undefined {
  const data = asRecord(value);
  const roster = asRecord(data?.roster);
  if (data?.version !== 1 || !roster) {
    return undefined;
  }
  const jump = readJump(data.jump);
  const song = readSong(data.song);
  return {
    ...(jump ? { jump } : {}),
    projects: craftMap(roster.projects),
    quests: craftMap(roster.quests),
    ...(song ? { song } : {}),
  };
}

export function finaleAllyCraft(
  art: PhantomAllyArt | undefined,
  ally: Pick<PhantomAllySpec, "id" | "galaxy">,
): string | undefined {
  const prefix = `project:${ally.galaxy}:`;
  return ally.id.startsWith(prefix)
    ? art?.projects.get(ally.id.slice(prefix.length))
    : art?.quests.get(GALAXY_ID[ally.galaxy]);
}

export function allyJumpStep(
  steps: readonly AllyJumpStep[],
  age: number,
): AllyJumpStep | undefined {
  let remaining = age;
  for (const step of steps) {
    if (remaining >= 0 && remaining < step.ms) {
      return step;
    }
    remaining -= step.ms;
  }
  return undefined;
}
