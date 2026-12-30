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
export interface PhantomAllyArt {
  readonly projects: ReadonlyMap<string, string>;
  readonly quests: ReadonlyMap<string, string>;
  readonly song?: Song;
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
  const song = readSong(data.song);
  return {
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
