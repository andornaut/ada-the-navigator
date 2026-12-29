import type { EnemyBeam } from "./enemyBeamState.ts";

/** Astra's one line at the first charged lance tell any ship aims at Ada. */
export const FIRST_LANCE_CUE = {
  id: "chapter:encounter:chargedLance",
  line: { speaker: "astra", text: "Wait for the aim line to stop moving. Then dodge." },
} as const;

const taught = new WeakSet<EnemyBeam>();

/** Marks a lance whose tell gave Astra's cue; view-only and never saved. */
export function markTaughtLance(beam: EnemyBeam): void {
  taught.add(beam);
}

/** Whether a lance's tell gave Astra's cue, which emphasizes its mount until it fires. */
export function taughtLance(beam: EnemyBeam): boolean {
  return taught.has(beam);
}
