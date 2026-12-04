// Plane vector arithmetic on `{ x, y }` points and offsets.

type Xy = { readonly x: number; readonly y: number };

export function magnitude(vector: Xy): number {
  return Math.hypot(vector.x, vector.y);
}

export function distance(a: Xy, b: Xy): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function add(a: Xy, b: Xy): { x: number; y: number } {
  return { x: a.x + b.x, y: a.y + b.y };
}

export function subtract(a: Xy, b: Xy): { x: number; y: number } {
  return { x: a.x - b.x, y: a.y - b.y };
}

export function dot(a: Xy, b: Xy): number {
  return a.x * b.x + a.y * b.y;
}

export function scale(factor: number, vector: Xy): { x: number; y: number } {
  return { x: vector.x * factor, y: vector.y * factor };
}

/** A vector turned by `angle` radians, from positive x toward positive y. */
export function rotate(angle: number, vector: Xy): { x: number; y: number } {
  return {
    x: vector.x * Math.cos(angle) - vector.y * Math.sin(angle),
    y: vector.x * Math.sin(angle) + vector.y * Math.cos(angle),
  };
}

/** A world offset on the screen: the play view's projection `(x - y, (x + y) / 2)`. */
export function toScreen(offset: Xy): { x: number; y: number } {
  return { x: offset.x - offset.y, y: (offset.x + offset.y) / 2 };
}

/** The world offset that projects to a screen offset. */
export function fromScreen(screen: Xy): { x: number; y: number } {
  return { x: screen.y + screen.x / 2, y: screen.y - screen.x / 2 };
}
