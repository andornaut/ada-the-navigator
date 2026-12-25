import { randomStream } from "@andornaut/game-kit/runtime/random";

import { NEEDLE } from "../../../data/needle.ts";
import type { GameContent, Vec } from "../../../data/types.ts";
import type { ChapterContext } from "../../chapterProtocol.ts";
import { CHARTING_RADIUS } from "../../explored.ts";
import { drawRandomPlace, randomPlaceOpen, randomPlaceSpaced } from "../../flight/index.ts";
import type { FlightState } from "../../types.ts";
import { createNeedleCourse, inNeedleChannel, type NeedleCourse } from "../geometry.ts";
import type { NeedleFlight } from "../state/index.ts";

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
    course.path.every(({ x, y }) => Math.hypot(x, y) + radius <= CHARTING_RADIUS) &&
    randomPlaceSpaced(flight, [loom, ...flags], flag) &&
    others.every(
      (other) =>
        !course.path.some((point) =>
          inNeedleChannel({ radius: radius + content.tuning.storySpacing }, other, point),
        ),
    ) &&
    [flag, ...course.gates.map(({ point }) => point)].every((point) =>
      randomPlaceOpen(content, flight, point),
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
