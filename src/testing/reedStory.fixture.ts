import { CONTENT } from "../data/content.ts";
import type { Vec } from "../data/types.ts";
import { add, distance, scale, subtract } from "../lib/index.ts";
import { ensureDestination, syncFlightRegion } from "../model/flight/index.ts";
import type { GameModel } from "../model/game/gameModel.ts";
import { needleCourses } from "../model/needle/index.ts";

const IDLE = { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false };
const STEP_SECONDS = 0.05;
/** Slow enough to clear a ring. */
const LEAD_SPEED = 60;

/** Test support: Needle's chapter over in the flight under way, with every ring lit. */
export function finishNeedleChapter(model: GameModel): void {
  const progress = model.state.progress[4];
  Object.assign(progress, {
    holodisk: true,
    introduced: true,
    known: [...new Set([...progress.known, "elderLoom", "needleBobbin"])],
    opened: true,
    questComplete: true,
    resolved: true,
  });
  Object.assign(progress.needle!, {
    approach: "independent",
    bobbinLit: 3,
    braidLit: 5,
    briefed: true,
    eyeLit: 6,
    met: true,
    practiceLit: 2,
    practiceThanked: true,
  });
}

/** One calm step with Ada at `at`, moving at `velocity`. */
export function calmStep(
  model: GameModel,
  at: Vec = model.state.flight!.player,
  velocity: Vec = { x: 0, y: 0 },
): void {
  const flight = model.state.flight!;
  flight.player = { x: at.x, y: at.y };
  flight.velocity = { ...velocity };
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  flight.dangerFor = 0;
  model.step(STEP_SECONDS, IDLE);
  // Reading the box shows its line.
  void model.conversation;
}

export function besideElderLoom(model: GameModel): void {
  const flight = model.state.flight!;
  ensureDestination(CONTENT, "elderLoom", flight);
  const { x, y } = flight.objects.find(({ id }) => id === "elderLoom")!;
  flight.player = { x, y: y + 130 };
  syncFlightRegion(CONTENT, flight);
  model.state.dialogue = null;
  calmStep(model);
}

/** Accepts Reed's offer at Elder Loom. */
export function acceptReed(model: GameModel): void {
  besideElderLoom(model);
  model.interact();
  model.converse("accept");
  model.closeInteraction();
}

export const bobbinOf = (model: GameModel) => needleCourses(model.state.flight!)!.bobbin!;

/** Flies Ada down the middle of the Bobbin's channel until `done`, or its end. */
export function leadReed(model: GameModel, done: () => boolean): void {
  const { path } = bobbinOf(model);
  for (let index = 1; index < path.length; index++) {
    const from = path[index - 1]!;
    const leg = subtract(path[index]!, from);
    const length = distance(path[index]!, from);
    for (let along = 0; along < length; along += LEAD_SPEED * STEP_SECONDS) {
      if (done()) {
        return;
      }
      calmStep(model, add(from, scale(along / length, leg)), scale(LEAD_SPEED / length, leg));
    }
  }
}

/** Waits with Ada at rest until `done`, and returns the seconds it took, at most `limit`. */
export function waitFor(model: GameModel, done: () => boolean, limit = 30): number {
  let seconds = 0;
  for (; !done() && seconds < limit; seconds += STEP_SECONDS) {
    calmStep(model);
  }
  return seconds;
}

/** Leads Reed through the first two rings, to where the talk opens. */
export function leadToTalk(model: GameModel): void {
  const story = model.state.progress[4].friendStory!;
  leadReed(model, () => story.step > 0 || model.state.flight!.friend?.count === 2);
  const { x, y } = story.place;
  const ring = bobbinOf(model).gates[1]!.point;
  const beside = add(ring, scale(0.6, subtract({ x, y }, ring)));
  waitFor(model, () => distance(model.state.flight!.friend!.follower!, beside) < 100, 5);
  calmStep(model, beside);
  waitFor(model, () => story.step > 0);
}

/** The talk before the last ring, to its end. */
export function talkToReed(model: GameModel): void {
  model.interact();
  model.converse("continue");
  model.closeInteraction();
}
