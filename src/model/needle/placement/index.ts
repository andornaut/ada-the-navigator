import { randomStream } from "@andornaut/game-kit/runtime/random";

import { NEEDLE } from "../../../data/needle.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import type { ChapterContext } from "../../chapterProtocol.ts";
import { CHARTING_RADIUS } from "../../explored.ts";
import { drawRandomPlace, randomPlaceOpen, randomPlaceSpaced } from "../../flight/index.ts";
import type { FlightState } from "../../types.ts";
import { createNeedleCourse, inNeedleChannel, type NeedleCourse } from "../geometry.ts";
import type { NeedleFlight } from "../state/index.ts";

/** The courses laid out from Elder Loom. */
const loomCourses = (flight: FlightState, loom: Vec) => ({
  activity: createNeedleCourse({ anchor: loom, seed: flight.seed }, "activity"),
  eye: createNeedleCourse({ anchor: loom }, "eye"),
  practice: createNeedleCourse({ anchor: loom }, "practice"),
});

/** Whether a course lies in the charting circle with its whole channel clear of crowding. */
function courseOpen(
  content: GameContent,
  flight: FlightState,
  course: NeedleCourse,
  beyond: readonly Vec[] = [],
): boolean {
  const radius = course.width / 2;
  const points = [...course.path, ...beyond];
  return (
    points.every(({ x, y }) => Math.hypot(x, y) + radius <= CHARTING_RADIUS) &&
    points.every((point) => randomPlaceOpen(content, flight, point, radius))
  );
}

/**
 * Whether the courses laid out from Elder Loom at `loom` fit, the Eye's holodisk and Crossbow's site
 * included (gameplay/rules.md, Needle).
 */
export function needleLayoutFits(content: GameContent, flight: FlightState, loom: Vec): boolean {
  const { activity, eye, practice } = loomCourses(flight, loom);
  return (
    randomPlaceSpaced(flight, [], eye.path[0]!) &&
    courseOpen(content, flight, practice) &&
    courseOpen(content, flight, eye, [eye.holodisk, eye.guardSite]) &&
    courseOpen(content, flight, activity)
  );
}

/** Whether a drawn course may lie here, clear of `others` (gameplay/rules.md, Needle). */
function courseClear(
  content: GameContent,
  flight: FlightState,
  others: readonly NeedleCourse[],
  loom: Vec,
  course: NeedleCourse,
): boolean {
  const flag = course.path[0]!;
  const flags = others.filter(({ kind }) => kind !== "activity").map(({ path }) => path[0]!);
  const radius = course.width / 2;
  return (
    randomPlaceSpaced(flight, [loom, ...flags], flag) &&
    others.every(
      (other) =>
        !course.path.some((point) =>
          inNeedleChannel({ radius: radius + content.tuning.storySpacing }, other, point),
        ),
    ) &&
    courseOpen(content, flight, course)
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
  const placed: NeedleCourse[] = Object.values(loomCourses(flight, anchor));
  const draw = (kind: "bobbin" | "braid"): Vec => {
    const point = drawRandomPlace(next, (at) =>
      courseClear(content, flight, placed, anchor, createNeedleCourse({ anchor: at }, kind)),
    );
    placed.push(createNeedleCourse({ anchor: point }, kind));
    return point;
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
