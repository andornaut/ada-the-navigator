// The first frames of a flight whose jump still covers the whole view.
// Its parts draw one frame after another, and art made once is made one piece a frame, until just
// before the cover opens: then the flight draws in full. No imports from the game.

/** The time before the cover opens in which the flight draws in full, in ms. */
export const ARRIVAL_FULL_MS = 60;

export class CoveredArrival {
  /** Frames drawn since the flight began. */
  private frames = 0;
  /** This frame made no piece yet. */
  private free = true;
  /** The flight has not drawn in full yet. */
  private partial = false;
  /** When the flight draws in full, or undefined for a flight with no cover over it. */
  private until: number | undefined;

  private readonly now: () => number;

  constructor(now: () => number) {
    this.now = now;
  }

  /** A flight begins under a cover that stays until `opensIn`. */
  begin(): void {
    this.frames = 0;
    this.free = true;
    this.partial = true;
    this.until = Infinity;
  }

  /** The cover starts to open after `ms`. */
  opensIn(ms: number): void {
    if (this.until !== undefined) {
      this.until = this.now() + ms - ARRIVAL_FULL_MS;
    }
  }

  end(): void {
    this.until = undefined;
  }

  /** The flight draws its next frame. */
  frame(): void {
    this.frames++;
    this.free = true;
  }

  private covered(): boolean {
    return this.until !== undefined && this.now() < this.until;
  }

  /** Whether the flight draws in full from now on: true once for each flight that began. */
  fills(): boolean {
    const fills = this.partial && !this.covered();
    this.partial &&= !fills;
    return fills;
  }

  /** Whether the part of the picture that first draws in the flight's frame `first` draws now. */
  draws(first: number): boolean {
    return !this.covered() || this.frames >= first;
  }

  /** Whether work that starts now has used its share of `ms` in this frame: never without a cover. */
  spends(ms: number): () => boolean {
    const until = this.covered() ? this.now() + ms : Infinity;
    return () => this.now() >= until;
  }

  /** Whether art made once may be made now. */
  makes(): boolean {
    if (!this.covered()) {
      return true;
    }
    const { free } = this;
    this.free = false;
    return free;
  }
}
