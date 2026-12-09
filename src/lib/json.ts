// Guards for reading parsed JSON, such as Art's data files and saved state.

/** Whether a value is an object other than an array: a JSON object. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A JSON object's fields, or undefined for anything else. */
export function fields(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}

export function finite(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function positive(value: unknown): value is number {
  return finite(value) && value > 0;
}

export function nonnegative(value: unknown): value is number {
  return finite(value) && value >= 0;
}

/** A number from 0 to 1. */
export function fraction(value: unknown): value is number {
  return finite(value) && value >= 0 && value <= 1;
}

export function nonEmptyText(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

/** A `#rrggbb` colour, in either case. */
export function isHexColour(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/iu.test(value);
}

/** Two finite numbers. */
export function finitePair(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && finite(value[0]) && finite(value[1]);
}

/** Two finite numbers `[x, y]` as a point, or undefined. */
export function readPoint(value: unknown): { x: number; y: number } | undefined {
  return finitePair(value) ? { x: value[0], y: value[1] } : undefined;
}
