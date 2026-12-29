import { LANCE_TELL, PHASER_AIM_SECONDS } from "../data/enemyCatalog.ts";
import type { Vec } from "../data/types.ts";
import { BEAM } from "../data/weaponCatalog.ts";

/**
 * An enemy Phaser or charged lance shot and its tell: a Phaser's aim line and beam start at its
 * weapon's current muzzle and keep the heading the line started with; a lance's line follows its
 * ship and tracks Ada, then holds still, and its beam fires along it. Only the lance can stop
 * early. A Phaser keeps its impact separate.
 * Pending ordinary attacks resume from the flight queue. Authored tells restore from actor state.
 */
export interface EnemyBeam {
  /** Seconds since the tell appeared. */
  age: number;
  damage: number;
  direction: Vec;
  /**
   * A fired Phaser's beam this step, `muzzle` to `end`: the line it draws and hits along. Null
   * before it fires and once it ends, and always for a lance.
   */
  drawn: { from: Vec; to: Vec } | null;
  end: Vec;
  fired: boolean;
  hardpointId: string | null;
  /** Where a Phaser's beam hit Ada. */
  impact?: Vec;
  /** Seconds since `impact`. */
  impactAge?: number;
  /** Whether a Phaser's beam has touched Ada, protected or not: its one hit is used. */
  spent?: true;
  kind: "lance" | "phaser";
  muzzle: Vec;
  /** The muzzle's offset from its ship, which a lance's line follows while it tracks. */
  offset: Vec;
  ownerId: string;
  range: number;
  /** Whether an obstacle, or Ada on firing, stopped the line short of its range. */
  stopped: boolean;
  /** The named encounter owns this pending tell across Continue. */
  authored?: true;
  /** The volley that picked the drawn barrel it fired from. */
  volley: number;
}
/** When each beam fires after its tell begins, and how long its beam then shows. */
export const BEAM_TIMING = {
  // art/weapons.md "Charged lance": the beam shows for 300 ms.
  lance: {
    fires: LANCE_TELL.trackSeconds + LANCE_TELL.lockSeconds,
    shows: Math.max(0.3, BEAM.sparkSeconds),
  },
  phaser: { fires: PHASER_AIM_SECONDS, shows: BEAM.flashSeconds },
} as const;
