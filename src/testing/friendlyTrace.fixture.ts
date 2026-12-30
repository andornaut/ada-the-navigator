import { WIDEST_VIEW } from "../data/screen.ts";
import type { Vec } from "../data/types.ts";
import { distance, magnitude } from "../lib/index.ts";
import type { FlyingShip } from "../model/friendlyFlight.ts";
import { onScreen } from "../model/viewport.ts";
import { type WorldContext, worldDelta } from "../model/world/index.ts";

/** Screen px round a small friendly craft's pivot that hold its hull and jets. */
const DRAWN = 60;

/**
 * Test support: follows friendly ships frame by frame. `faults` names each that appeared, vanished
 * or left its own course where the widest view shows it; `peaks` holds the hardest change of
 * velocity and of facing, per second, and the longest move in a frame.
 */
export function friendlyTrace(world: WorldContext) {
  const faults: string[] = [];
  const peaks = { acceleration: 0, step: 0, turn: 0 };
  let last: Map<string, FlyingShip> | undefined;
  let frame = 0;
  return {
    faults,
    note(dt: number, player: Vec, ships: ReadonlyMap<string, FlyingShip>): void {
      frame++;
      const shown = (ship: Vec) =>
        onScreen(
          WIDEST_VIEW,
          { x: 0, y: 0 },
          { ...worldDelta(world, player, ship), radius: DRAWN },
        );
      for (const [id, ship] of ships) {
        const before = last?.get(id);
        if (!before) {
          if (last && shown(ship)) {
            faults.push(`${id} appears at ${frame}`);
          }
          continue;
        }
        const step = magnitude(worldDelta(world, before, ship));
        // Its velocity explains its move, unless an impact holds the whole flight still.
        if (shown(ship) && step > magnitude(ship.velocity) * dt + 0.01) {
          faults.push(`${id} jumps ${step} at ${frame}`);
        }
        const cross = before.facing.x * ship.facing.y - before.facing.y * ship.facing.x;
        const along = before.facing.x * ship.facing.x + before.facing.y * ship.facing.y;
        if (shown(ship)) {
          peaks.step = Math.max(peaks.step, step);
          peaks.turn = Math.max(peaks.turn, Math.abs(Math.atan2(cross, along)) / dt);
          const change = distance(ship.velocity, before.velocity) / dt;
          peaks.acceleration = Math.max(peaks.acceleration, change);
        }
      }
      for (const [id, ship] of last ?? []) {
        if (!ships.has(id) && shown(ship)) {
          faults.push(`${id} vanishes at ${frame}`);
        }
      }
      last = structuredClone(new Map(ships));
    },
    peaks,
  };
}
