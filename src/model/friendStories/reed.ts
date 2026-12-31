// What the scene reads of Reed's last ring, apart from its rules so that the save codecs, which load
// the model's index, load no flight code.
import type { Vec } from "../../data/types.ts";
import { magnitude } from "../../lib/index.ts";
import type { FlightState, FriendProgress, GuidedCalf } from "../types.ts";

/** The way Reed last faced. A reloaded flight takes it from their course. */
const facings = new WeakMap<GuidedCalf, Vec>();

export const reedFacing = (reed: GuidedCalf): Vec | undefined =>
  facings.get(reed) ?? (magnitude(reed.velocity) > 1 ? reed.velocity : undefined);

export function turnReed(facing: Vec, reed: GuidedCalf): void {
  facings.set(reed, facing);
}

/**
 * How many of the Bobbin's rings are lit while the story is under way, and whether Ada's next ring
 * is among them; null when the course shows as her own progress has it.
 */
export function friendBobbinRings(
  { friendStory }: { readonly friendStory?: FriendProgress },
  flight: FlightState,
): { readonly lit: number; readonly next: boolean } | null {
  switch (friendStory?.step) {
    case 0:
      return { lit: flight.friend?.count ?? 0, next: true };
    case 1:
    case 2:
      return { lit: 2, next: false };
    default:
      return null;
  }
}
