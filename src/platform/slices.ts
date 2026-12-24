/** A slice renders this many samples between readings of the clock, */
const CHUNK = 512;
/** and ends after this many milliseconds, so it delays no frame on a phone. */
const SLICE_MS = 2;

/** A run of samples that fills from its start. */
export interface Fill {
  done: number;
  readonly length: number;
  /** Renders the samples up to an index, from where the last call ended. */
  readonly render: (end: number) => void;
}

function advance(fill: Fill, end: number): void {
  if (fill.done < fill.length) {
    fill.done = Math.min(end, fill.length);
    fill.render(fill.done);
  }
}

/** Renders whatever is left of a fill at once. */
export const finish = (fill: Fill): void => advance(fill, fill.length);

/** Fills sample runs one after another, in slices that run between frames. */
export class Slices {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly fills: () => Iterable<Fill>;

  constructor(fills: () => Iterable<Fill>) {
    this.fills = fills;
  }

  prepare(): void {
    this.timer ??= setTimeout(this.slice);
  }

  dispose(): void {
    clearTimeout(this.timer);
  }

  private readonly slice = (): void => {
    this.timer = undefined;
    const started = performance.now();
    for (const fill of this.fills()) {
      while (fill.done < fill.length) {
        if (performance.now() - started >= SLICE_MS) {
          this.prepare();
          return;
        }
        advance(fill, fill.done + CHUNK);
      }
    }
  };
}
