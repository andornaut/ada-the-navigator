import { randomStream } from "@andornaut/game-kit/runtime/random";

import { NEEDLE } from "../../../data/needle.ts";
import { STORY_SPACING } from "../../../data/storyPlaces.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import type { ChapterContext } from "../../chapterProtocol.ts";
import { CHARTING_RADIUS } from "../../explored.ts";
import {
  besideHostileStation,
  destinationClear,
  LATER_START_DISTANCE,
} from "../../flight/index.ts";
import type { FlightState } from "../../types.ts";
import { createNeedleCourse, inNeedleChannel, type NeedleCourse } from "../geometry.ts";
import type { NeedleFlight } from "../state/index.ts";

/** Draws before a galaxy counts as holding no site for a course. */
const DRAWS = 2000;

/** Whether a drawn course may lie here, clear of `others` (gameplay/rules.md, Needle). */
function courseClear(
  content: GameContent,
  flight: FlightState,
  others: readonly NeedleCourse[],
  loom: Vec,
  course: NeedleCourse,
): boolean {
  const flag = course.path[0]!;
  const apart = (from: Vec) => Math.hypot(flag.x - from.x, flag.y - from.y);
  const radius = course.width / 2;
  return (
    course.path.every(({ x, y }) => Math.hypot(x, y) + radius <= CHARTING_RADIUS) &&
    Math.hypot(flag.x, flag.y) >= LATER_START_DISTANCE &&
    apart(loom) >= STORY_SPACING.least &&
    others.every(
      (other) =>
        (other.kind === "activity" || apart(other.path[0]!) >= STORY_SPACING.least) &&
        !course.path.some((point) =>
          inNeedleChannel({ radius: radius + content.tuning.storySpacing }, other, point),
        ),
    ) &&
    [flag, ...course.gates.map(({ point }) => point)].every(
      (point) => destinationClear(content, flight, point) && !besideHostileStation(flight, point),
    )
  );
}

/**
 * The two drawn courses' flags, held by the save from its first draw. Every clear position in the
 * charting circle is equally likely. Null when the save cleared the practice run without them.
 */
export function drawNeedleSites(
  { content, flight, progress }: ChapterContext,
  anchor: Vec,
): NeedleFlight["sites"] | null {
  const needle = progress.needle!;
  const saved = progress.requiredSites;
  if (saved?.needleBobbin && saved.needleBraid) {
    needle.bobbinLit ??= 0;
    needle.braidLit ??= 0;
    return { bobbin: { ...saved.needleBobbin }, braid: { ...saved.needleBraid } };
  }
  if (needle.practiceLit === NEEDLE.practiceGates) {
    return null;
  }
  const next = randomStream(flight.seed, "needle:courses");
  const placed = [
    createNeedleCourse({ anchor }, "practice"),
    createNeedleCourse({ anchor }, "eye"),
    createNeedleCourse({ anchor, seed: flight.seed }, "activity"),
  ];
  const draw = (kind: "bobbin" | "braid"): Vec => {
    for (let index = 0; index < DRAWS; index++) {
      const angle = next() * Math.PI * 2;
      const radius = Math.sqrt(next()) * CHARTING_RADIUS;
      const point = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
      const course = createNeedleCourse({ anchor: point }, kind);
      if (courseClear(content, flight, placed, anchor, course)) {
        placed.push(course);
        return point;
      }
    }
    throw new RangeError(`No clear site for Needle's ${kind}`);
  };
  const sites = { bobbin: draw("bobbin"), braid: draw("braid") };
  progress.requiredSites = {
    ...progress.requiredSites,
    needleBobbin: { ...sites.bobbin },
    needleBraid: { ...sites.braid },
  };
  needle.bobbinLit = 0;
  needle.braidLit = 0;
  return sites;
}
