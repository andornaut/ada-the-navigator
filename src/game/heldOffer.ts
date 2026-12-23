import type { RequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";

/** Whether a jump plays, the emergency return among them, for whoever must wait for its end. */
export class JumpSignal {
  private playing = false;
  private readonly listeners = new Set<() => void>();

  get active(): boolean {
    return this.playing;
  }

  set active(value: boolean) {
    if (value !== this.playing) {
      this.playing = value;
      this.listeners.forEach((listener) => listener());
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
}

type OfferLoading = Pick<RequiredLoading, "state" | "subscribe">;

/**
 * The required loading as the update card reads it: a jump counts as loading, so an offer staged
 * during one waits for its end. The card pauses play, which an emergency return needs to finish,
 * and the jump blocks the input the card needs to close.
 */
export function loadingWithJumps(
  jumps: Pick<JumpSignal, "active" | "subscribe">,
  loading: OfferLoading,
): OfferLoading {
  const current = (): OfferLoading["state"] => {
    const { state } = loading;
    return state.kind === "ready" && jumps.active
      ? { attempt: state.attempt, kind: "loading" }
      : state;
  };
  return {
    get state() {
      return current();
    },
    subscribe(listener) {
      let live = true;
      const report = () => {
        if (live) {
          listener(current());
        }
      };
      // The jump's end releases its input block in the same turn, before the card may open.
      const leaveJumps = jumps.subscribe(() => (jumps.active ? report() : queueMicrotask(report)));
      const leaveLoading = loading.subscribe(report);
      return () => {
        live = false;
        leaveJumps();
        leaveLoading();
      };
    },
  };
}
