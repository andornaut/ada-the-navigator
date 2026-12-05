const MAX_STEP_MS = 50;
const MAX_STEPS_PER_FRAME = 4;

/** Carries active flight time across frames while giving the browser a chance to respond. */
export class FlightFrameClock {
  private pendingMs = 0;

  reset(): void {
    this.pendingMs = 0;
  }

  /** Returns true while elapsed time is still owed. A stopped flight clears the balance. */
  advance(elapsedMs: number, step: (milliseconds: number) => boolean): boolean {
    this.pendingMs += elapsedMs;
    for (let i = 0; i < MAX_STEPS_PER_FRAME && this.pendingMs > 0; i++) {
      const milliseconds = Math.min(this.pendingMs, MAX_STEP_MS);
      this.pendingMs -= milliseconds;
      if (!step(milliseconds)) {
        this.reset();
        break;
      }
    }
    return this.pendingMs > 0;
  }
}
