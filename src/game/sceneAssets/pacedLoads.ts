// Sheet frames reach the loader as data URLs. The loader decodes and processes each such file
// inside the call that starts it, so a sheet's hundreds of frames would all run in one task.
// Here each inline SVG starts in a later slice instead, a few each frame.

/** The loader events and file fields this module uses. */
interface PacedFile {
  readonly base64?: boolean;
  load: () => void;
  readonly type: string;
}

interface PacedLoader {
  off(event: string, listener: (...args: never[]) => void): unknown;
  on(event: string, listener: (...args: never[]) => void): unknown;
}

/**
 * How long a slice starts inline loads for, in ms. While the flight shows: `share` of the time
 * since the last slice, so a slow frame delays no art, between a floor that keeps a 16.7 ms frame
 * its pace and a ceiling. While a jump or a card covers the flight: longer, so art is ready on
 * arrival.
 */
export const INLINE_LOAD_SLICE = { covered: 10, flight: { max: 12, min: 3, share: 0.18 } } as const;

/** The slice for a flight on screen, `elapsed` ms after the last one. */
export function flightSliceMs(elapsed: number): number {
  const { max, min, share } = INLINE_LOAD_SLICE.flight;
  return Math.min(max, Math.max(min, elapsed * share));
}

export interface PaceClock {
  /** Runs `slice` once, at the next frame, or soon after while no frame is drawn. */
  readonly next: (slice: () => void) => void;
  readonly now: () => number;
}

/** The page's clock: the next animation frame, or a timer when the page draws no frames. */
export const pageClock: PaceClock = {
  next: (slice) => {
    let ran = false;
    const once = (): void => {
      if (!ran) {
        ran = true;
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        slice();
      }
    };
    const frame = requestAnimationFrame(once);
    const timer = setTimeout(once, 250);
  },
  now: () => performance.now(),
};

/**
 * Starts each inline SVG the loader takes from now on in a paced slice: slices run one a frame
 * and start files until `sliceMs(elapsed)` has passed, one at least, `elapsed` being the ms since
 * the last slice began. A paced file stays in flight for the loader until it starts, so the
 * loader's own completion still waits for it. Returns the call that stops pacing and drops the
 * files not yet started.
 */
export function paceInlineLoads(
  loader: PacedLoader,
  sliceMs: (elapsed: number) => number,
  clock: PaceClock = pageClock,
): () => void {
  let waiting: (() => void)[] = [];
  let scheduled = false;
  let stopped = false;
  let last = clock.now();
  const schedule = (): void => {
    if (!scheduled && !stopped && waiting.length > 0) {
      scheduled = true;
      clock.next(slice);
    }
  };
  const slice = (): void => {
    scheduled = false;
    const started = clock.now();
    const limit = sliceMs(started - last);
    last = started;
    try {
      do {
        waiting.shift()?.();
      } while (waiting.length > 0 && clock.now() - started < limit);
    } finally {
      schedule();
    }
  };
  const added = (_key: string, _type: string, _loader: unknown, file: PacedFile): void => {
    if (file.type !== "svg" || !file.base64) {
      return;
    }
    const start = file.load.bind(file);
    file.load = () => {
      waiting.push(start);
      schedule();
    };
  };
  loader.on("addfile", added);
  return () => {
    stopped = true;
    waiting = [];
    loader.off("addfile", added);
  };
}
