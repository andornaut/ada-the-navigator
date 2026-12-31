import { enemyJetTriangles, partKey, playDepth, selectEnemyFrame } from "../../art/index.ts";
import { CONTENT } from "../../data/content.ts";
import { friendQuestId } from "../../data/friendStories/index.ts";
import type { Vec } from "../../data/types.ts";
import { add, distance, magnitude, scale, subtract } from "../../lib/index.ts";
import {
  type FlightState,
  flyAlong,
  type FlyingShip,
  friendPointId,
  reedFacing,
} from "../../model/index.ts";
import {
  type NeedleCourse,
  needleCourses,
  needleGateOrientation,
} from "../../model/needle/index.ts";
import { flightWorldContext, worldPoint } from "../../model/world/index.ts";
import type { GameScene } from "../scene.ts";
import { borrowCraft } from "../sceneAssets.ts";
import { drawCraftJets, keylineSprite } from "../sceneHud.ts";
import { needleCourseOffset, needleGateLayer, needleGateSize } from "../sceneNeedle.ts";
import { objectSprite } from "../sceneSprites.ts";
import { drawFriendSprite, type DrawFriendStory } from "./sprites.ts";

/** How Reed flies round the Bobbin once they have cleared it, in world units and seconds. */
const LAP = {
  /** The story's step from which Reed has cleared the last ring. */
  fromStep: 3,
  /** Reed flies while Ada is within this of the course's middle ring. */
  near: 1600,
  /** How far out of the last ring, and round the course's side, the way back runs. */
  out: 220,
  /** How far ahead along the lap Reed steers. */
  reach: 70,
  side: 280,
  speed: 110,
} as const;

interface LappingReed {
  readonly course: NeedleCourse;
  readonly lap: readonly Vec[];
  /** The lap point Reed flies to next. */
  next: number;
  readonly ship: FlyingShip;
  time: number;
}
/** Reed as last drawn in a flight, whom the lap after the story takes over in place. */
const reeds = new WeakMap<FlightState, LappingReed>();

/** Through the three rings, then back round the course's side. */
function lapOf({ gates }: NeedleCourse): readonly Vec[] {
  const first = gates[0]!;
  const last = gates.at(-1)!;
  const out = add(last.point, scale(LAP.out, last.tangent));
  const start = add(first.point, scale(-LAP.out, first.tangent));
  const side = (at: Vec, { x, y }: Vec) => add(at, { x: -y * LAP.side, y: x * LAP.side });
  return [
    start,
    ...gates.flatMap(({ point, tangent }) => [
      add(point, scale(-LAP.reach, tangent)),
      add(point, scale(LAP.reach, tangent)),
    ]),
    out,
    side(out, last.tangent),
    side(gates[1]!.point, gates[1]!.tangent),
    side(start, first.tangent),
  ];
}

const unit = (v: Vec): Vec => scale(1 / magnitude(v), v);

/** Flies Reed's lap up to the flight's time, which stands still while the game is paused. */
function flyLap(reed: LappingReed, time: number): void {
  const { accelerationSeconds, maxSpeed } = CONTENT.tuning.physics;
  const steps = Math.min(12, Math.ceil((time - reed.time) * 60));
  const dt = steps > 0 ? Math.min(1 / 30, (time - reed.time) / steps) : 0;
  for (let step = 0; step < steps; step++) {
    const goal = reed.lap[reed.next]!;
    const before = reed.lap.at(reed.next - 1)!;
    const leg = subtract(goal, before);
    const on = Math.min(
      1,
      Math.max(
        0,
        ((reed.ship.x - before.x) * leg.x + (reed.ship.y - before.y) * leg.y) /
          (leg.x * leg.x + leg.y * leg.y),
      ) +
        LAP.reach / magnitude(leg),
    );
    const steer = subtract(add(before, scale(on, leg)), reed.ship);
    flyAlong(maxSpeed / accelerationSeconds, dt, scale(LAP.speed, unit(steer)), reed.ship);
    if (on === 1 && distance(reed.ship, goal) < LAP.reach) {
      reed.next = (reed.next + 1) % reed.lap.length;
    }
  }
  reed.time = time;
}

/** Reed during the story, where the model has them, else on their lap near the course. */
function reedNow(
  scene: GameScene,
  course: NeedleCourse,
  flight: FlightState,
  { place, step }: { readonly place: Vec; readonly step: number },
): FlyingShip | undefined {
  const follower = flight.friend?.follower;
  if (step < LAP.fromStep) {
    if (!follower) {
      // The first step puts Reed at the flag; the later ones start short of the last ring.
      return step === 0
        ? undefined
        : {
            facing: course.gates.at(-1)!.tangent,
            velocity: { x: 0, y: 0 },
            x: place.x,
            y: place.y,
          };
    }
    const { velocity, x, y } = follower;
    const ship = { facing: reedFacing(follower) ?? course.gates.at(-1)!.tangent, velocity, x, y };
    const lap = lapOf(course);
    // The lap goes on from beyond the last ring, where the story leaves Reed.
    const next = lap.length - 4;
    reeds.set(flight, { course, lap, next, ship: { ...ship }, time: flight.time });
    return ship;
  }
  const ada = worldPoint(flightWorldContext(flight), course.path[0]!, flight.player);
  if (distance(ada, course.gates[1]!.point) > LAP.near) {
    reeds.delete(flight);
    return undefined;
  }
  let reed = reeds.get(flight);
  if (!reed) {
    const lap = lapOf(course);
    // Reed is on the way back round the course's side.
    const side = lap.at(-2)!;
    const facing = unit(subtract(lap.at(-1)!, side));
    const ship = { facing, velocity: scale(LAP.speed, facing), ...side };
    reed = { course, lap, next: lap.length - 1, ship, time: flight.time };
    reeds.set(flight, reed);
  }
  if (scene.reducedMotion) {
    reed.ship.velocity = { x: 0, y: 0 };
    reed.time = flight.time;
  } else {
    flyLap(reed, flight.time);
  }
  return reed.ship;
}

/** The marker that stands on Reed: the Bobbin's while they wait at its flag, then their own. */
function markerOn({ path }: NeedleCourse, reed: Vec, step: number): string | null {
  if (step === 0) {
    return distance(reed, path[0]!) < LAP.reach ? "needleBobbin" : null;
  }
  return step < LAP.fromStep ? friendPointId(4) : null;
}

/** Reed's glider, and once the story is over the ribbons on the Bobbin's rings. */
export const drawNeedleStory: DrawFriendStory = (scene, { finished, flight, place, step }) => {
  const course = needleCourses(flight)?.bobbin;
  if (!course) {
    return;
  }
  const offset = needleCourseOffset(course, flight.player, flightWorldContext(flight));
  const project = (at: Vec) => scene.project(add(at, offset));
  const ada = {
    depth: scene.ship.depth,
    point: scene.project(flight.player),
    size: Math.max(scene.ship.displayWidth, scene.ship.displayHeight),
  };
  const rings = course.gates.map((gate) => {
    const at = project(gate.point);
    return { at, gate, ...needleGateLayer(ada, at) };
  });
  if (finished) {
    rings.forEach(({ at, back, front, gate }, index) => {
      if (Math.abs(at.x) < 2000 && Math.abs(at.y) < 2000) {
        const art = `friend-gate-ribbons-${needleGateOrientation(gate)}`;
        drawFriendSprite(scene, `ribbons${index}`, art, add(gate.point, offset))?.setDepth(
          back + (front - back) * 0.1,
        );
      }
    });
  }
  const reed = reedNow(scene, course, flight, { place, step });
  const art = reed && borrowCraft(scene, "reed") ? scene.craftArt.get("reed") : undefined;
  if (!reed || !art) {
    return;
  }
  const point = project(reed);
  const frame = selectEnemyFrame(art, reed.facing);
  // Between the layers of a ring Reed is in, else below Ada.
  const ring = rings.find(
    ({ at }) =>
      Math.max(Math.abs(point.x - at.x), Math.abs(point.y - at.y)) <=
      (needleGateSize + Math.max(frame.displayWidth!, frame.displayHeight!)) / 2,
  );
  const depth = ring
    ? ring.back + (ring.front - ring.back) * 0.3
    : Math.min(playDepth(point.y), ada.depth - 1e-5);
  const key = partKey(friendQuestId(flight.galaxy), "reed");
  const sprite = objectSprite(scene, key, frame.id)
    .setDisplaySize(frame.displayWidth!, frame.displayHeight!)
    .setOrigin(frame.pivot.x, frame.pivot.y)
    .setPosition(point.x, point.y)
    .setDepth(depth);
  const marker = markerOn(course, reed, step);
  keylineSprite(scene, "storyCraft", key, sprite, ring ? undefined : depth - 2e-6, marker);
  const thrust = Math.min(1, magnitude(reed.velocity) / CONTENT.tuning.physics.maxSpeed);
  drawCraftJets(scene, "storyCraft", key, point, depth, enemyJetTriangles(art, frame, thrust));
};
