// A destination's art starts to load while the player still looks at Home or the galaxy map, in
// pieces small enough that neither loses a frame.

export const LOAD_AHEAD = {
  /** The most files the loader holds before another piece waits. */
  files: 24,
  /** A frame this many times longer than the page's recent ones is late, and starts nothing. */
  late: 1.5,
  /** How long a destination stays the same, and the page untouched, before it loads, in ms. */
  settleMs: 300,
  /** How long a frame starts pieces for, in ms. */
  sliceMs: 3,
} as const;

interface AheadPorts<T> {
  /** The files the loader holds. */
  readonly files: () => number;
  readonly now: () => number;
  /**
   * A destination's pieces, one a step: false when no other piece may start this frame. The last
   * step returns false when the destination gave up.
   */
  readonly pieces: (destination: T) => Iterator<boolean, boolean>;
}

/** Loads the current destination ahead. Another destination, or none, drops what has not started. */
export class LoadAhead<T> {
  private readonly ports: AheadPorts<T>;
  private destination: T | null = null;
  private finished: T | null = null;
  /** The finished destination gave up. */
  private gaveUp = false;
  private last = 0;
  private late = false;
  /** The running mean of the page's frames, in ms. */
  private mean = 0;
  private pieces: Iterator<boolean, boolean> | null = null;
  private since = 0;
  /** Files of a destination that was dropped may still wait. */
  private trailing = false;

  constructor(ports: AheadPorts<T>) {
    this.ports = ports;
  }

  /** Whether the destination still has pieces to start. */
  get waiting(): boolean {
    return this.destination !== null;
  }

  /** The time the frame's paced files may take, in ms, none in a late frame; or no limit here. */
  get sliceMs(): number | undefined {
    if (!this.waiting && !(this.trailing && this.ports.files() > 0)) {
      return undefined;
    }
    return this.late ? 0 : LOAD_AHEAD.sliceMs;
  }

  /**
   * The player touched the page: it stays free of loading until it has settled again. A
   * destination that gave up then tries once more.
   */
  touched(): void {
    this.since = this.ports.now();
    if (this.gaveUp) {
      this.finished = null;
      this.gaveUp = false;
    }
  }

  frame(destination: T | null): void {
    const started = this.ports.now();
    const elapsed = started - this.last;
    this.last = started;
    if (destination !== (this.destination ?? this.finished)) {
      this.destination = destination;
      this.finished = null;
      this.gaveUp = false;
      this.late = false;
      this.mean = 0;
      this.trailing = this.pieces !== null;
      this.pieces = null;
      this.since = started;
      return;
    }
    if (this.destination === null) {
      return;
    }
    this.mean += (elapsed - this.mean) * (this.mean > 0 ? 0.1 : 1);
    this.late = elapsed > this.mean * LOAD_AHEAD.late;
    if (this.late || started - this.since < LOAD_AHEAD.settleMs) {
      return;
    }
    // The page's own files come first.
    if (!this.pieces) {
      if (this.ports.files() > 0) {
        return;
      }
      this.pieces = this.ports.pieces(this.destination);
    }
    let more = true;
    while (
      more &&
      this.ports.files() < LOAD_AHEAD.files &&
      this.ports.now() - started < LOAD_AHEAD.sliceMs
    ) {
      const { done, value } = this.pieces.next();
      if (done) {
        this.finished = this.destination;
        this.gaveUp = !value;
        this.destination = null;
        return;
      }
      more = value;
    }
  }
}
