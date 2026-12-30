import type { EnemyArchetype } from "./enemyCatalog.ts";

/** Provisional holodisk values, to be tuned through playtesting. */
export const HOLODISKS: {
  /** Galaxy three's holodisk guard: a route-blocking leader with a pack around it. */
  readonly guard: {
    readonly leader: EnemyArchetype;
    readonly pack: EnemyArchetype;
    readonly packSize: number;
  };
} = {
  guard: { leader: "frigate", pack: "swarm", packSize: 4 },
};
