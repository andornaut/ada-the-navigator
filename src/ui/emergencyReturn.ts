import { isPositive } from "@andornaut/game-kit/runtime/json";
import { easeProgress } from "@andornaut/game-kit/runtime/motion";

import { SPEAKERS } from "../data/conversations.ts";
import { EMERGENCY_RETURN } from "../data/emergencyReturn.ts";
import type { GameState } from "../model/index.ts";
import type { ConversationLineView } from "./conversation/index.ts";
import type { JumpScene } from "./jumpOverlay.ts";

const EXPAND_SECONDS = 1.7;
const RETRACT_SECONDS = 0.3;
// The shared damage renderer grows 55 logical pixels per pulse second from a 23-pixel ring.
const PEAK_PULSE_SECONDS = (74 - 23) / 55;

/** Presentation only: the model has already committed the return and its save outcome. */
export class EmergencyReturn {
  private elapsed = 0;
  private running = false;
  private warningVisible = false;

  get active(): boolean {
    return this.running;
  }
  private source: JumpScene | null = null;

  get pending(): boolean {
    return this.source !== null;
  }

  /** Sample a smooth expansion and retraction with the original broken-sector strokes. */
  get ringPulseSeconds(): number {
    // Square only the outward phase so it gathers speed before the cosine rounds the peak.
    const phase =
      this.elapsed <= EXPAND_SECONDS
        ? (this.elapsed / EXPAND_SECONDS) ** 2
        : Math.max(0, 1 - (this.elapsed - EXPAND_SECONDS) / RETRACT_SECONDS);
    return easeProgress("sineInOut", phase) * PEAK_PULSE_SECONDS;
  }

  /** Hand off the held flight to the warp on the frame the ring finishes retracting. */
  get openingSource(): JumpScene | null {
    return this.elapsed >= EXPAND_SECONDS + RETRACT_SECONDS ? this.source : null;
  }

  get line(): ConversationLineView | null {
    return this.warningVisible
      ? {
          ...SPEAKERS.astra,
          elapsed: this.elapsed,
          key: EMERGENCY_RETURN.key,
          mood: "upset",
          named: true,
          speaker: "astra",
          text: EMERGENCY_RETURN.line,
        }
      : null;
  }

  begin(returned: boolean, source: JumpScene): boolean {
    if (!returned || this.active) {
      return false;
    }
    this.elapsed = 0;
    this.running = true;
    this.warningVisible = true;
    this.source = source;
    return true;
  }

  /** Hidden time, including a large first frame after resume, cannot consume the warning. */
  advance(visible: boolean, seconds: number): JumpScene | null {
    if (!this.source || !visible || !isPositive(seconds)) {
      return null;
    }
    this.elapsed += Math.min(seconds, 0.05);
    if (this.elapsed < EMERGENCY_RETURN.visibleSeconds) {
      return null;
    }
    const source = this.source;
    this.source = null;
    return source;
  }

  /** The normal warp can outlast the warning while input remains locked. */
  endWarning(): void {
    this.warningVisible = false;
  }

  cancel(): void {
    this.endWarning();
    this.running = false;
    this.source = null;
    this.elapsed = 0;
  }
}

/** An absorbed hit or a depleted shield that stays in flight is not an emergency return. */
export function returnedOnDepletion(
  wasInSpace: boolean,
  state: Pick<GameState, "mode" | "flight">,
  events: readonly { readonly type: string }[],
): boolean {
  return (
    wasInSpace &&
    state.mode === "home" &&
    !state.flight &&
    events.some((e) => e.type === "depleted")
  );
}
