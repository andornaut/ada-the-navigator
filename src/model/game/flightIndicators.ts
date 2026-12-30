import { isNeedleCourseStart } from "../../data/needle.ts";
import { PHANTOM_FLAGSHIP } from "../../data/phantom.ts";
import { radarRanges } from "../../data/ranges.ts";
import type { Vec } from "../../data/types.ts";
import { nextLamp } from "../andromeda/index.ts";
import {
  CARTWHEEL_APPROACH_TARGET,
  cartwheelApproachWaypoint,
} from "../cartwheel/approach/index.ts";
import {
  INDICATOR_SOURCES,
  type IndicatorTarget,
  indicatorTargets,
  questItemDestination,
  sunflowerApproachWaypoint,
} from "../indicators.ts";
import type { NeedleTrackedObjective } from "../needle/runtime/index.ts";
import { type CaptainProgress, captainWaypoint } from "../requiredCaptains.ts";
import type { FlightState, GalaxyProgress } from "../types.ts";
import { flightWorldContext, worldPoint } from "../world/index.ts";
import { WHIRLPOOL_SONG_TARGET, whirlpoolSongWaypoint } from "./whirlpoolReturn.ts";

interface FlightIndicatorReads {
  readonly hasChapter: boolean;
  readonly progress: Readonly<
    Pick<GalaxyProgress, "known" | "questItem" | "stations" | "sunflowerViaGrowers"> &
      CaptainProgress
  >;
  readonly storyObjective: string | null;
  chapterWaypoint(): Vec | null;
  holodiskWaypoint(): boolean;
  whirlpoolDiskWaypoint(): Vec | null;
}

/** Shared indicator coordinates and priority for the HUD and marker validation. */
export function projectFlightIndicators(
  reads: FlightIndicatorReads,
  f: FlightState,
  job: IndicatorTarget | null,
  needle: NeedleTrackedObjective | null,
): IndicatorTarget[] {
  const objective =
    f.galaxy === 4 && reads.storyObjective && isNeedleCourseStart(reads.storyObjective)
      ? null
      : reads.storyObjective;
  const point =
    reads.hasChapter && objective
      ? (f.objects.find((object) => object.id === objective) ?? f.world.notables[objective])
      : null;
  const song = whirlpoolSongWaypoint(f, reads.progress);
  const approach = cartwheelApproachWaypoint(f);
  const captain = captainWaypoint(f, reads.progress);
  const lamp = nextLamp(f);
  const waypoint = reads.hasChapter ? reads.chapterWaypoint() : null;
  // The flight's world geometry, so the station source reads the flight's own station layout.
  const marked = indicatorTargets(INDICATOR_SOURCES, {
    ...flightWorldContext(f),
    flight: f,
    galaxy: f.galaxy,
    holodiskWaypoint: reads.holodiskWaypoint(),
    job,
    objective,
    ...(needle
      ? {
          objectivePoint: {
            id: needle.id,
            ...worldPoint(flightWorldContext(f), f.player, needle.point),
          },
        }
      : song
        ? { objectivePoint: { ...song, id: WHIRLPOOL_SONG_TARGET } }
        : approach
          ? { objectivePoint: { ...approach, id: CARTWHEEL_APPROACH_TARGET } }
          : point
            ? { objectivePoint: { id: point.id, x: point.x, y: point.y } }
            : lamp?.id === objective
              ? { objectivePoint: { id: lamp.id, x: lamp.x, y: lamp.y } }
              : captain?.id === objective
                ? { objectivePoint: captain }
                : {}),
    progress: reads.progress,
    questItem:
      sunflowerApproachWaypoint(reads.progress) ?? questItemDestination(f.galaxy, reads.progress),
    range: radarRanges(f.levels.radar).places,
  });
  const whirlpoolDisk = reads.whirlpoolDiskWaypoint();
  if (whirlpoolDisk && !marked.some((target) => target.id === "holodisk")) {
    marked.unshift({ ...whirlpoolDisk, id: "holodisk", kind: "holodisk" });
  }
  if (waypoint && !reads.progress.holodisk) {
    const existing = marked.findIndex((target) => target.id === PHANTOM_FLAGSHIP);
    if (existing !== -1) {
      marked.splice(existing, 1);
    }
    marked.unshift({ ...waypoint, id: PHANTOM_FLAGSHIP, kind: "holodisk" });
  }
  return marked;
}
