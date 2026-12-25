import { SUNFLOWER_CAPITAL_BOSS } from "../data/capitalBosses.ts";
import { LANCE_TELL } from "../data/enemyCatalog.ts";
import { HEAVY_SIGNATURES } from "../data/enemySignatures.ts";
import type { GalaxyNumber } from "../data/types.ts";
import type { HammerTutorialState, PendingAuthoredLance } from "./earlyEncounterPatterns.ts";

export type EarlyEncounterState = { readonly kind: "hammer" } & HammerTutorialState;

export const EARLY_ENCOUNTER_CUES = {
  hammer: {
    speaker: "astra",
    text: "Wait for the aim line to stop moving. Then dodge.",
  },
} as const satisfies Record<EarlyEncounterState["kind"], { speaker: "astra"; text: string }>;

export const EARLY_LANCE_MOUNT = HEAVY_SIGNATURES.capital.lance.mount;
export const EARLY_LANCE_SECONDS = LANCE_TELL.trackSeconds + LANCE_TELL.lockSeconds;

export function earlyEncounterKind(
  galaxy: GalaxyNumber,
  id: string,
): EarlyEncounterState["kind"] | undefined {
  return galaxy === 1 && id === SUNFLOWER_CAPITAL_BOSS.id ? "hammer" : undefined;
}

/** Continue can resume a still-open first warning that never reached the box. */
export function earlyEncounterCueDue(state: EarlyEncounterState): boolean {
  return state.phase === "telling";
}

export function pendingEarlyLance(
  state: EarlyEncounterState | undefined,
): PendingAuthoredLance | undefined {
  return state?.phase === "telling" ? state.tell : undefined;
}
