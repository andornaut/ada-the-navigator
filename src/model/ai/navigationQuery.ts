import type { Point } from "../../data/enemyCatalog.ts";

/** A predicted position; the query never receives hidden player or combat state. */
export interface NavigationPose {
  readonly position: Point;
  /** Seconds after the query's snapshot; a moving rock is met where its velocity puts it. */
  readonly time: number;
}

/**
 * The gap in world units between a ship's circle at a pose and the nearest rock's, negative where
 * they overlap, and the unit course straight away from that rock.
 */
export type NavigationQuery = (pose: NavigationPose) => {
  readonly away: Point;
  readonly gap: number;
};
