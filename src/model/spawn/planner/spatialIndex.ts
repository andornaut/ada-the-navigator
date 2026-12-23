import type { Vec } from "../../../data/types.ts";

/** Spacings computed to exactly two radii plus the gap still clear it in floating point. */
export const EPSILON = 1e-9;

export interface Footprint extends Vec {
  readonly radius: number;
}

/** Entries a spatial index scans in turn before it looks them up by bucket. */
const LINEAR_ENTRIES = 64;

/** Whether two footprints come within the gap of each other. */
export function touches(gap: number, other: Footprint, at: Footprint): boolean {
  const reach = other.radius + at.radius + gap - EPSILON;
  const dx = other.x - at.x;
  const dy = other.y - at.y;
  return Math.abs(dx) < reach && Math.abs(dy) < reach && Math.hypot(dx, dy) < reach;
}

/**
 * Placed footprints for gap checks: scanned in insertion order while few, and bucketed by square
 * cells once many, so a check meets nearby entries only.
 */
export class SpatialIndex {
  private readonly buckets = new Map<number, Footprint[]>();
  private readonly entries: Footprint[] = [];
  private largest = 0;
  private readonly size: number;

  constructor(size: number) {
    this.size = size;
  }

  add(entry: Footprint): void {
    this.entries.push(entry);
    const key = this.key(Math.floor(entry.x / this.size), Math.floor(entry.y / this.size));
    const bucket = this.buckets.get(key);
    if (bucket) {
      bucket.push(entry);
    } else {
      this.buckets.set(key, [entry]);
    }
    this.largest = Math.max(this.largest, entry.radius);
  }

  /** The state `rollback` restores: the largest radius added so far. */
  checkpoint(): number {
    return this.largest;
  }

  /**
   * Removes the most recently added entries, newest first, and restores the checkpoint taken
   * before them, so later lookups match an index that never held them.
   */
  rollback(entries: readonly Footprint[], checkpoint: number): void {
    this.largest = checkpoint;
    for (const entry of [...entries].reverse()) {
      const bucket = this.buckets.get(
        this.key(Math.floor(entry.x / this.size), Math.floor(entry.y / this.size)),
      );
      if (bucket?.at(-1) !== entry || this.entries.at(-1) !== entry) {
        throw new Error("Only the latest spatial index entries can be removed");
      }
      bucket.pop();
      this.entries.pop();
    }
  }

  /** A bucket's numeric key, exact for cell indices within 2^20 of zero. */
  private key(x: number, y: number): number {
    return (x + 0x100000) * 0x200000 + (y + 0x100000);
  }

  /** Every entry that comes within the gap of `at`. */
  within(gap: number, at: Footprint): Footprint[] {
    if (this.entries.length <= LINEAR_ENTRIES) {
      return this.entries.filter((other) => touches(gap, other, at));
    }
    const reach = at.radius + gap + this.largest;
    const found: Footprint[] = [];
    for (let x = Math.floor((at.x - reach) / this.size); x <= (at.x + reach) / this.size; x++) {
      for (let y = Math.floor((at.y - reach) / this.size); y <= (at.y + reach) / this.size; y++) {
        for (const other of this.buckets.get(this.key(x, y)) ?? []) {
          if (touches(gap, other, at)) {
            found.push(other);
          }
        }
      }
    }
    return found;
  }

  overlap(gap: number, at: Footprint): Footprint | undefined {
    if (this.entries.length <= LINEAR_ENTRIES) {
      return this.entries.find((other) => touches(gap, other, at));
    }
    const reach = at.radius + gap + this.largest;
    const [x0, x1] = [
      Math.floor((at.x - reach) / this.size),
      Math.floor((at.x + reach) / this.size),
    ];
    const [y0, y1] = [
      Math.floor((at.y - reach) / this.size),
      Math.floor((at.y + reach) / this.size),
    ];
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (const other of this.buckets.get(this.key(x, y)) ?? []) {
          if (touches(gap, other, at)) {
            return other;
          }
        }
      }
    }
    return undefined;
  }
}
