import { randomPick, randomStream } from "@andornaut/game-kit/runtime/random";

import { CONTENT } from "../../data/content.ts";
import {
  NEEDLE,
  NEEDLE_CHAIN,
  NEEDLE_SHORT_COURSES,
  NEEDLE_SHORT_WIDTH,
  type NeedleStoryCourse,
} from "../../data/needle.ts";
import { NEEDLE_LEARNING } from "../../data/needleCopy.ts";
import type { Vec } from "../../data/types.ts";
import { add, dot, rotate, scale, subtract, toScreen } from "../../lib/index.ts";
import { closestOnSegment, type Contact, partContact } from "../convex.ts";
import type { NeedleFlight, NeedleProgress } from "./state/index.ts";
export { type NeedleProgress, unfinishedNeedleCourse } from "./state/index.ts";

export interface NeedleGate {
  readonly point: Vec;
  /** Unit travel direction through the plane, in world coordinates. */
  readonly tangent: Vec;
}
export interface NeedleCourse {
  readonly kind: NeedleStoryCourse | "activity";
  readonly path: readonly Vec[];
  readonly gates: readonly NeedleGate[];
  readonly width: number;
  readonly holodisk: Vec;
  readonly guardSite: Vec;
}
const point = (xy: readonly number[]): Vec => ({ x: xy[0]!, y: xy[1]! });
const normal = (v: Vec): Vec => ({ x: -v.y, y: v.x });
const unit = (v: Vec): Vec => {
  const length = Math.hypot(v.x, v.y);
  return { x: v.x / length, y: v.y / length };
};

/** How far along a long course's path its last ring stands. */
const LONG_LAST = (() => {
  const [before, last] = NEEDLE.eye.gates.slice(-2);
  const { x, y } = subtract(point(last!.point), point(before!.point));
  return NEEDLE.longSpacing * (last!.along + 2 * Math.hypot(x, y));
})();

/** A course before its rings stand along its path. */
type NeedleChannel = Omit<NeedleCourse, "gates">;

/** `count` rings evenly spaced along the channel's path from its flag, the last at `last`. */
function withRings(count: number, last: number, channel: NeedleChannel): NeedleCourse {
  const gates: NeedleGate[] = [];
  let along = 0;
  for (const [index, from] of channel.path.slice(0, -1).entries()) {
    const segment = subtract(channel.path[index + 1]!, from);
    const length = Math.hypot(segment.x, segment.y);
    const tangent = unit(segment);
    for (
      let at = ((gates.length + 1) * last) / count - along;
      gates.length < count && at < length;
      at += last / count
    ) {
      gates.push({ point: add(from, scale(at, tangent)), tangent });
    }
    along += length;
  }
  return { ...channel, gates };
}

/** Lengthen the authored course by two of its intervals, then carry its exit past them. */
function longChannel(offset: Vec, kind: "eye" | "activity"): NeedleChannel {
  const authored = NEEDLE.eye.gates;
  const last = authored.at(-1)!;
  const lastPoint = point(last.point);
  const delta = subtract(lastPoint, point(authored.at(-2)!.point));
  const tangent = unit(point(last.tangent));
  const interval = scale(Math.hypot(delta.x, delta.y), tangent);
  const extension = [add(lastPoint, interval), add(lastPoint, scale(2, interval))];
  const shift = scale(2, interval);
  const at = (p: Vec) => add(offset, scale(NEEDLE.longSpacing, p));
  const path = NEEDLE.eye.path;
  const end = point(path.at(-1)!);
  const beyondExit = (p: readonly number[]) => add(at(add(end, shift)), subtract(point(p), end));
  const along = (index: number) => (index * NEEDLE.eye.length) / (path.length - 1);
  return {
    guardSite: beyondExit(NEEDLE.eye.pack),
    holodisk: beyondExit(NEEDLE.eye.holodisk),
    kind,
    path: [
      ...path.filter((_, index) => along(index) < last.along).map((p) => at(point(p))),
      at(lastPoint),
      ...extension.map(at),
      ...path.filter((_, index) => along(index) > last.along).map((p) => at(add(point(p), shift))),
    ],
    width: NEEDLE.eye.width,
  };
}
/** Turn the entrance. The exit keeps its authored alignment. */
function bendChannel(
  { degrees, pivotPathIndex }: { readonly degrees: number; readonly pivotPathIndex: number },
  course: NeedleChannel,
): NeedleChannel {
  const pivot = course.path[pivotPathIndex]!;
  const angle = (degrees * Math.PI) / 180;
  const bend = (position: Vec) => add(pivot, rotate(angle, subtract(position, pivot)));
  return {
    ...course,
    path: course.path.map((position, index) =>
      index < pivotPathIndex ? bend(position) : position,
    ),
  };
}

/** A course along part of the authored path, bent and turned, with its flag at `start`. */
function shortCourse(start: Vec, kind: keyof typeof NEEDLE_SHORT_COURSES): NeedleCourse {
  const { bends, end, gates, last, turn } = NEEDLE_SHORT_COURSES[kind];
  const { eye } = NEEDLE;
  const authored: NeedleChannel = {
    guardSite: point(eye.pack),
    holodisk: point(eye.holodisk),
    kind,
    path: eye.path
      .filter((_, index) => (index / (eye.path.length - 1)) * eye.length <= end)
      .map(point),
    width: NEEDLE_SHORT_WIDTH,
  };
  const course = bends.reduce<NeedleChannel>((bent, bend) => bendChannel(bend, bent), authored);
  const angle = (turn * Math.PI) / 180;
  const flag = course.path[0]!;
  const at = (position: Vec) => add(start, rotate(angle, subtract(position, flag)));
  return withRings(gates, last, {
    ...course,
    guardSite: at(course.guardSite),
    holodisk: at(course.holodisk),
    path: course.path.map(at),
  });
}

/** Lays a course out from its anchor: Elder Loom, or the flag of a course drawn elsewhere. */
export function createNeedleCourse(
  context: {
    readonly anchor: Vec;
    readonly straightEye?: boolean;
    readonly seed?: number;
  },
  kind: NeedleCourse["kind"],
): NeedleCourse {
  if (kind === "practice") {
    return shortCourse(add(context.anchor, NEEDLE.practiceOffset), kind);
  }
  if (kind === "bobbin" || kind === "braid") {
    return shortCourse(context.anchor, kind);
  }
  const bent = kind === "eye" && !context.straightEye;
  const next = randomStream(context.seed ?? 0, "needle:activity");
  const translation =
    kind === "activity"
      ? {
          x: NEEDLE.activityOffset.x + next() * NEEDLE.activityJitter,
          y: NEEDLE.activityOffset.y + next() * NEEDLE.activityJitter,
        }
      : bent
        ? NEEDLE.eyeBend.offset
        : NEEDLE.eyeOffset;
  const offset = add(context.anchor, translation);
  const course = longChannel(offset, kind);
  const rings = (channel: NeedleChannel) =>
    withRings(kind === "eye" ? NEEDLE.eyeGates : NEEDLE.activityGates, LONG_LAST, channel);
  if (bent) {
    return rings(bendChannel(NEEDLE.eyeBend, course));
  }
  const arrival = CONTENT.tuning.flight.arrivalCalm;
  const shoulder = NEEDLE.gate.rim.outer;
  // Keep the race on the original side of Loom while leaving room outside the launch exclusion.
  return rings(
    kind === "activity" && inNeedleChannel({ radius: arrival + shoulder }, course, { x: 0, y: 0 })
      ? longChannel({ x: offset.x, y: arrival + course.width / 2 + shoulder }, kind)
      : course,
  );
}
/**
 * The renderer chooses only authored gate frames: the one whose axis, as the game projects it
 * (`gameAxis`), lies closest to the gate's projected direction.
 */
export function needleGateOrientation(gate: NeedleGate): number {
  const direction = unit(toScreen(gate.tangent));
  return NEEDLE.gate.orientations.reduce(
    (best, candidate) => {
      const alignment = Math.abs(dot(direction, unit(point(candidate.gameAxis))));
      return alignment > best.alignment ? { alignment, index: candidate.index } : best;
    },
    { alignment: -1, index: 0 },
  ).index;
}
export function needleSlow(context: {
  readonly velocity: Vec;
  readonly topSpeed: number;
}): boolean {
  return needleGateReadiness(context) === "green";
}
export function needleGateReadiness({
  topSpeed,
  velocity,
}: {
  readonly velocity: Vec;
  readonly topSpeed: number;
}): "red" | "yellow" | "green" {
  const speed = Math.hypot(velocity.x, velocity.y);
  if (!(topSpeed > 0) || !Number.isFinite(speed) || speed >= NEEDLE.fastFraction * topSpeed) {
    return "red";
  }
  return speed < NEEDLE.speedFraction * topSpeed ? "green" : "yellow";
}
export interface NeedlePass {
  readonly lit: number;
  readonly passed: readonly number[];
  readonly missed: boolean;
  readonly outOfOrder?: true;
}

/** A centre landing on the plane counts once. A retry may cross from either side. */
function gateCrossing(
  context: { readonly from: Vec; readonly to: Vec },
  gate: NeedleGate,
): number | null {
  const before = dot(subtract(context.from, gate.point), gate.tangent);
  const after = dot(subtract(context.to, gate.point), gate.tangent);
  if (!((before < 0 && after >= 0) || (before > 0 && after <= 0))) {
    return null;
  }
  const t = -before / (after - before);
  const crossing = {
    x: context.from.x + (context.to.x - context.from.x) * t,
    y: context.from.y + (context.to.y - context.from.y) * t,
  };
  const boundaryTolerance =
    Number.EPSILON *
    32 *
    Math.max(
      1,
      Math.abs(gate.point.x),
      Math.abs(gate.point.y),
      Math.abs(crossing.x),
      Math.abs(crossing.y),
    );
  return Math.abs(dot(subtract(crossing, gate.point), normal(gate.tangent))) <
    NEEDLE.gate.opening / 2 - boundaryTolerance
    ? t
    : null;
}

/** Swept centre-plane crossings, in route order. Lighting never uses an endpoint proximity. */
export function stepNeedleCourse(
  context: {
    readonly checkOrder?: boolean;
    readonly from: Vec;
    readonly to: Vec;
    readonly velocity: Vec;
    readonly topSpeed: number;
  },
  course: NeedleCourse,
  lit: number,
): NeedlePass {
  let count = lit;
  const passed: number[] = [];
  let missed = false;
  let reversed = false;
  let previousCrossing = -1;
  for (let index = lit; index < course.gates.length; index++) {
    const t = gateCrossing(context, course.gates[index]!);
    if (t === null) {
      break;
    }
    if (t < previousCrossing) {
      reversed = true;
      break;
    }
    if (!needleSlow(context)) {
      missed = true;
      break;
    }
    passed.push(index);
    count++;
    previousCrossing = t;
  }
  const outOfOrder =
    context.checkOrder &&
    (reversed ||
      course.gates.slice(count + 1).some((gate) => gateCrossing(context, gate) !== null));
  return { lit: count, missed, ...(outOfOrder ? { outOfOrder: true } : {}), passed };
}
interface PathBounds {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}
const PATH_BOUNDS = new WeakMap<readonly Vec[], PathBounds>();
function pathBounds(path: readonly Vec[]): PathBounds {
  let bounds = PATH_BOUNDS.get(path);
  if (!bounds) {
    const xs = path.map(({ x }) => x);
    const ys = path.map(({ y }) => y);
    bounds = {
      bottom: Math.max(...ys),
      left: Math.min(...xs),
      right: Math.max(...xs),
      top: Math.min(...ys),
    };
    PATH_BOUNDS.set(path, bounds);
  }
  return bounds;
}
/** Corridor query for central generation, enemy movement and shots. Include each body's radius. */
export function inNeedleChannel(
  context: {
    readonly radius?: number;
  },
  course: NeedleChannel,
  position: Vec,
): boolean {
  const { path } = course;
  const reach = course.width / 2 + (context.radius ?? 0);
  // Most bodies lie far from the corridor, outside its bounds. The added unit covers rounding.
  const { bottom, left, right, top } = pathBounds(path);
  const { x, y } = position;
  const outer = reach + 1;
  if (x < left - outer || x > right + outer || y < top - outer || y > bottom + outer) {
    return false;
  }
  for (let index = 1; index < path.length; index++) {
    const nearest = closestOnSegment(position, path[index - 1]!, path[index]!);
    if (Math.hypot(x - nearest.x, y - nearest.y) <= reach) {
      return true;
    }
  }
  return false;
}
/** Gate rim rectangles are the authored world-plane collision footprint, not a solid hoop. */
export function needleRimParts(gate: NeedleGate): readonly (readonly Vec[])[] {
  const lateral = normal(gate.tangent);
  return [-1, 1].map((sign) => {
    const inner = sign * NEEDLE.gate.rim.inner;
    const outer = sign * NEEDLE.gate.rim.outer;
    return [
      [-1, inner],
      [1, inner],
      [1, outer],
      [-1, outer],
    ].map(([side, across]) => ({
      x: gate.point.x + (gate.tangent.x * side! * NEEDLE.gate.rim.depth) / 2 + lateral.x * across!,
      y: gate.point.y + (gate.tangent.y * side! * NEEDLE.gate.rim.depth) / 2 + lateral.y * across!,
    }));
  });
}
/** Central flight applies the normal recoil path with damage disabled for these contacts only. */
export function needleRimContacts(
  context: {
    readonly position: Vec;
    readonly radius: number;
  },
  course: NeedleCourse,
): readonly (Contact & {
  readonly damage: 0;
})[] {
  return course.gates.flatMap((gate) =>
    needleRimParts(gate).flatMap((part) => {
      const contact = partContact(part, context.position, context.radius);
      return contact ? [{ ...contact, damage: 0 as const }] : [];
    }),
  );
}
/** Feedback is an event response, never a timer or an unsolicited independent-mode message. */
export function needleLearningFeedback(
  progress: NeedleProgress,
  attempt: NeedlePass,
): string | null {
  if (attempt.missed) {
    return NEEDLE_LEARNING.tooFast;
  }
  return progress.approach === "feedback" && attempt.passed.length ? NEEDLE_LEARNING.success : null;
}
export interface NeedleDebrisDescriptor extends Vec {
  readonly id: string;
  readonly piece: string;
  readonly velocity: Vec;
  readonly radius: number;
  readonly tumbleDegreesPerSecond: number;
  readonly tumblePhase: number;
}
/**
 * Bounded descriptors use the published belt geometry and normal debris movement. Each eyelid
 * row carries its own piece, and piece `index` in row `row` starts on tumble frame
 * `(index * frame.index + row * frame.row) mod frames` (art/needle.md "Ordered Eye").
 */
export function needleDebris(
  course: NeedleCourse,
  seed: number,
): readonly NeedleDebrisDescriptor[] {
  const next = randomStream(seed, `needle:${course.kind}:debris`);
  const segments = course.path.slice(1).map((end, index) => ({
    end,
    length: Math.hypot(end.x - course.path[index]!.x, end.y - course.path[index]!.y),
    start: course.path[index]!,
  }));
  const length = segments.reduce((sum, segment) => sum + segment.length, 0);
  const debris: NeedleDebrisDescriptor[] = [];
  let along = 0;
  let segmentIndex = 0;
  let segmentStart = 0;
  const frames = NEEDLE.channels.debris.tumble.frames;
  const emit = (
    at: Vec,
    tangent: Vec,
    id: string,
    order?: { readonly index: number; readonly row: number },
  ) => {
    const rate =
      NEEDLE.eye.debris.drift[0]! +
      next() * (NEEDLE.eye.debris.drift[1]! - NEEDLE.eye.debris.drift[0]!);
    const [slow, fast] = NEEDLE.channels.debris.tumble.degPerSecond;
    const piece = order
      ? NEEDLE.eye.debris.pieces[order.row]!
      : randomPick(next, NEEDLE.channels.debris.pieces).id;
    const tumbleDegreesPerSecond = slow! + next() * (fast! - slow!);
    const frame = order
      ? (order.index * NEEDLE.eye.debris.frame.index + order.row * NEEDLE.eye.debris.frame.row) %
        frames
      : undefined;
    debris.push({
      ...at,
      id,
      piece,
      radius: NEEDLE.debrisRadius,
      tumbleDegreesPerSecond,
      tumblePhase: frame === undefined ? next() * 360 : (frame * 360) / frames,
      velocity: { x: tangent.x * rate, y: tangent.y * rate },
    });
  };
  for (let index = 0; along <= length; index++, along += NEEDLE.eye.debris.spacing) {
    while (
      segmentIndex + 1 < segments.length &&
      segmentStart + segments[segmentIndex]!.length < along
    ) {
      segmentStart += segments[segmentIndex]!.length;
      segmentIndex++;
    }
    const segment = segments[segmentIndex]!;
    const tangent = unit(subtract(segment.end, segment.start));
    const fraction = (along - segmentStart) / segment.length;
    const center = {
      x: segment.start.x + (segment.end.x - segment.start.x) * fraction,
      y: segment.start.y + (segment.end.y - segment.start.y) * fraction,
    };
    for (const sign of [-1, 1]) {
      for (let row = 0; row < NEEDLE.eye.debris.rows; row++) {
        const across =
          sign *
          (NEEDLE.eye.eyelids.base +
            NEEDLE.eye.eyelids.swell * Math.sin((Math.PI * along) / length) +
            NEEDLE.eye.debris.gap +
            row * NEEDLE.eye.debris.rowStep +
            (next() - 0.5) * NEEDLE.eye.eyelids.spread);
        emit(
          { x: center.x - tangent.y * across, y: center.y + tangent.x * across },
          tangent,
          `needle:${course.kind}:debris:${index}:${sign}:${row}`,
          { index, row },
        );
      }
    }
    if (
      index % NEEDLE.insideDebrisEvery === NEEDLE.insideDebrisOffset &&
      course.gates.every(
        (gate) =>
          Math.hypot(gate.point.x - center.x, gate.point.y - center.y) > NEEDLE.gate.opening,
      )
    ) {
      emit(center, tangent, `needle:${course.kind}:debris:${index}:inside`);
    }
  }
  return debris;
}

interface NeedleCourseSource {
  readonly seed: number;
  readonly needle?: Readonly<Pick<NeedleFlight, "anchor" | "eyeBend" | "sites">>;
}
export interface NeedleLayout {
  readonly activity: NeedleCourse;
  /** Absent with the braid from a flight whose save skips the two drawn courses. */
  readonly bobbin?: NeedleCourse;
  readonly braid?: NeedleCourse;
  readonly eye: NeedleCourse;
  readonly practice: NeedleCourse;
}
const layouts = new WeakMap<object, NeedleLayout>();
/** Courses derive from bounded saved anchors; geometry is not copied into every save. */
export function needleCourses(flight: NeedleCourseSource): NeedleLayout | null {
  const state = flight.needle;
  if (!state) {
    return null;
  }
  let held = layouts.get(state);
  if (!held) {
    const { anchor, sites } = state;
    held = {
      activity: createNeedleCourse({ anchor, seed: flight.seed }, "activity"),
      ...(sites && {
        bobbin: createNeedleCourse({ anchor: sites.bobbin }, "bobbin"),
        braid: createNeedleCourse({ anchor: sites.braid }, "braid"),
      }),
      eye: createNeedleCourse({ anchor, straightEye: state.eyeBend !== true }, "eye"),
      practice: createNeedleCourse({ anchor }, "practice"),
    };
    layouts.set(state, held);
  }
  return held;
}
/** The story courses a flight lays out, in the order Ada clears them. */
export function needleChainCourses(layout: NeedleLayout): readonly NeedleCourse[] {
  return NEEDLE_CHAIN.flatMap(({ kind }) => layout[kind] ?? []);
}

const heldActivities = new WeakSet<NeedleCourseSource>();
/** The model derives this transient switch from its actual held activity before a flight step. */
export function setNeedleActivity(flight: NeedleCourseSource, active: boolean): void {
  if (active) {
    heldActivities.add(flight);
  } else {
    heldActivities.delete(flight);
  }
}
/** Physics and rendering share the exact same active courses without importing the chapter runtime. */
export function activeNeedleCourses(flight: NeedleCourseSource): readonly NeedleCourse[] {
  const layout = needleCourses(flight);
  return layout
    ? [...needleChainCourses(layout), ...(heldActivities.has(flight) ? [layout.activity] : [])]
    : [];
}
