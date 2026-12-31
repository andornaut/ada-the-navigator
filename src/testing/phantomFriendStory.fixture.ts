import { CONTENT } from "../data/content.ts";
import { PHANTOM_DESTINATIONS } from "../data/phantom.ts";
import { ensureDestination } from "../model/flight/index.ts";
import type { GameModel } from "../model/game/index.ts";
import { endArrivalGrace } from "./arrivalGrace.ts";

/** Test support: Dollop's settlement is not the third, so its place follows the freed order. */
export const DOLLOPS = PHANTOM_DESTINATIONS[1];

/** A flight in Phantom long after its chapter, whose friend's story is due. */
export function phantomAfterChapter(model: GameModel): void {
  const [first, second, third] = PHANTOM_DESTINATIONS;
  Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 3, 4, 5, 2, 6] });
  Object.assign(model.state.progress[6], {
    holodisk: true,
    introduced: true,
    known: [...PHANTOM_DESTINATIONS],
    opened: true,
    phantom: {
      aftermathComplete: true,
      broken: [...PHANTOM_DESTINATIONS],
      flagshipKnown: true,
      freed: [third, first, second],
    },
    questComplete: true,
    resolved: true,
  });
  model.startGalaxy(6);
  model.state.dialogue = null;
  endArrivalGrace(model.state.flight!);
}

/** Puts Ada at a point, at rest and out of danger. */
export function flyTo(
  model: GameModel,
  { x, y }: { readonly x: number; readonly y: number },
): void {
  const flight = model.state.flight!;
  const calm = () => {
    flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
    flight.shots = [];
    flight.dangerFor = 0;
  };
  flight.player = { x, y };
  flight.velocity = { x: 0, y: 0 };
  calm();
  model.step(0.01, { aim: { x: 0, y: 0 }, fire: false, move: { x: 0, y: 0 }, use: false });
  calm();
}

/** Puts Ada beside Dollop's settlement, and returns it. */
export function besideDollops(model: GameModel) {
  const settlement = ensureDestination(CONTENT, DOLLOPS, model.state.flight!);
  flyTo(model, { x: settlement.x - 60, y: settlement.y + 70 });
  return settlement;
}

/** Accepts the story at Dollop's settlement. */
export function acceptAdmiralsBall(model: GameModel): void {
  besideDollops(model);
  model.interact();
  model.converse("accept");
  model.closeInteraction();
}

/** Flies over the search area until the ball glints beside Ada. */
export function besideBall(model: GameModel): void {
  const flight = model.state.flight!;
  const { x, y } = model.state.progress[6].friendStory!.place;
  for (let across = -900; across <= 900; across += 150) {
    for (let down = -900; down <= 900; down += 150) {
      flight.player = { x: x + across, y: y + down };
      const glint = model.friendGlint;
      if (glint) {
        // Near enough to see it glint, and too far to pick it up.
        flyTo(model, { x: glint.x + 20, y: glint.y - 90 });
        return;
      }
      flyTo(model, flight.player);
    }
  }
  throw new Error("The search area holds no ball");
}

/** Flies onto the ball that glints beside Ada, with no asteroid over it to push her off. */
export function takeBall(model: GameModel): void {
  const flight = model.state.flight!;
  const glint = model.friendGlint!;
  flight.objects = flight.objects.filter(
    ({ kind, x, y }) =>
      !["debris", "rock"].includes(kind) || Math.hypot(x - glint.x, y - glint.y) > 300,
  );
  flyTo(model, glint);
}
