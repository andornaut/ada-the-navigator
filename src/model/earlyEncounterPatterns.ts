import { LANCE_TELL } from "../data/enemyCatalog.ts";
import { HEAVY_SIGNATURES } from "../data/enemySignatures.ts";
import type { Vec } from "../data/types.ts";

type HammerTutorialPhase = "ready" | "telling" | "complete";

/** Saved only while an authored tell is pending. Owner and mount come from the encounter. */
export interface PendingAuthoredLance {
  readonly age: number;
  readonly damage: number;
  readonly direction: Readonly<Vec>;
  readonly muzzle: Readonly<Vec>;
  readonly offset: Readonly<Vec>;
  readonly volley: number;
}

export type HammerTutorialState =
  | { readonly phase: "ready" | "complete" }
  | { readonly phase: "telling"; readonly tell: PendingAuthoredLance };

type HammerTutorialEvent =
  | { readonly kind: "started"; readonly tell: PendingAuthoredLance }
  | { readonly kind: "updated"; readonly tell: PendingAuthoredLance }
  | { readonly kind: "cancelled" | "fired" | "unavailable" };

export function advanceHammerTutorial(
  state: HammerTutorialState,
  event: HammerTutorialEvent,
): { readonly cue: boolean; readonly state: HammerTutorialState } {
  if (state.phase === "ready" && event.kind === "started") {
    return { cue: true, state: { phase: "telling", tell: event.tell } };
  }
  if (state.phase === "telling" && event.kind === "updated") {
    return { cue: false, state: { phase: "telling", tell: event.tell } };
  }
  if (
    (state.phase !== "complete" && event.kind === "unavailable") ||
    (state.phase === "telling" && (event.kind === "cancelled" || event.kind === "fired"))
  ) {
    return { cue: false, state: { phase: "complete" } };
  }
  return { cue: false, state };
}

interface HammerTutorial {
  readonly lanceAvailable: boolean;
  readonly phase: HammerTutorialPhase;
}

/** Apply only to Hammer's first eligible tell, on top of the ordinary mount checks. */
export function hammerAllowsMount(tutorial: HammerTutorial, hardpointId: string | null): boolean {
  const { lanceAvailable, phase } = tutorial;
  return (
    !lanceAvailable ||
    phase === "complete" ||
    (phase === "ready" && hardpointId === HEAVY_SIGNATURES.capital.lance.mount)
  );
}

interface AuthoredLanceStatus {
  readonly age: number;
  /** Null covers an absent or paged-out owner; hp is the live hull, before this shot fires. */
  readonly owner: {
    readonly disabled: boolean;
    readonly hp: number;
    readonly mountHp: number | null;
    readonly salvaged: boolean;
  } | null;
}

type AuthoredLanceAction = "cancel" | "track" | "lock" | "fire";

/** Read after advancing beam age. */
export function authoredLanceAction({ age, owner }: AuthoredLanceStatus): AuthoredLanceAction {
  if (
    !owner ||
    owner.hp <= 0 ||
    owner.disabled ||
    owner.salvaged ||
    owner.mountHp === null ||
    owner.mountHp <= 0
  ) {
    return "cancel";
  }
  if (age < LANCE_TELL.trackSeconds) {
    return "track";
  }
  return age < LANCE_TELL.trackSeconds + LANCE_TELL.lockSeconds ? "lock" : "fire";
}
