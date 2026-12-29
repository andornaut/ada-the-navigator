import CHANNELS from "../../public/art/needle/channels.json" with { type: "json" };
import EYE from "../../public/art/needle/eye.json" with { type: "json" };
import GATES from "../../public/art/needle/ring-gates.json" with { type: "json" };
/** Chapter rules and bounded placement tuning, in world units and seconds. */
export const NEEDLE = {
  activityGates: 6,
  activityJitter: 200,
  activityOffset: { x: -2000, y: 1000 },
  activityPatrolGates: [1, 2, 3, 4],
  channels: CHANNELS,
  debrisRadius: 10,
  exitPackRadius: 110,
  eye: EYE,
  /** Turn the entry leg about an authored point between rings two and three. */
  eyeBend: {
    degrees: 48,
    offset: { x: 5750, y: 1650 },
    pivotPathIndex: 28,
  },
  eyeGates: 6,
  /** Kept for flights already saved with the original Eye. */
  eyeOffset: { x: 5000, y: -5000 },
  fastFraction: 0.75,
  gate: GATES,
  insideDebrisEvery: 10,
  insideDebrisOffset: 5,
  longSpacing: 1.3,
  practiceGates: 2,
  practiceOffset: { x: 500, y: 500 },
  speedFraction: 0.5,
} as const;

/**
 * The courses that follow the Eye's authored path. `last` is how far along it the last of a
 * course's evenly spaced gates stands and `end` how far the course runs, which leaves a runout.
 * `bends` turn everything before a path point about that point, and `turn` then turns the whole
 * course; both in degrees.
 */
export const NEEDLE_SHORT_COURSES = {
  bobbin: {
    bends: [{ degrees: -45, pivotPathIndex: 22 }],
    end: 1780,
    gates: 3,
    last: 1612,
    turn: 50,
  },
  braid: {
    bends: [
      { degrees: 45, pivotPathIndex: 34 },
      { degrees: -45, pivotPathIndex: 22 },
    ],
    end: 2300,
    gates: 5,
    last: 2132,
    turn: 180,
  },
  practice: { bends: [], end: 1260, gates: NEEDLE.practiceGates, last: 1092, turn: 0 },
} as const;
export const NEEDLE_SHORT_WIDTH = 210;

/** The story courses in the order Ada clears them, each with the save's count of its lit rings. */
export const NEEDLE_CHAIN = [
  {
    gates: NEEDLE_SHORT_COURSES.practice.gates,
    kind: "practice",
    lit: "practiceLit",
    place: "needlePractice",
  },
  {
    gates: NEEDLE_SHORT_COURSES.bobbin.gates,
    kind: "bobbin",
    lit: "bobbinLit",
    place: "needleBobbin",
  },
  {
    gates: NEEDLE_SHORT_COURSES.braid.gates,
    kind: "braid",
    lit: "braidLit",
    place: "needleBraid",
  },
  { gates: NEEDLE.eyeGates, kind: "eye", lit: "eyeLit", place: "needleEye" },
] as const;
export type NeedleStoryCourse = (typeof NEEDLE_CHAIN)[number]["kind"];

export const NEEDLE_PLACES = [
  "elderLoom",
  "needlePractice",
  "needleBobbin",
  "needleBraid",
  "needleEye",
  "holodisk",
] as const;
export function isNeedleCourseStart(id: string): boolean {
  return NEEDLE_CHAIN.some(({ place }) => place === id);
}
export const NEEDLE_ACTIVITY_TARGET = "needle:activity:course";
