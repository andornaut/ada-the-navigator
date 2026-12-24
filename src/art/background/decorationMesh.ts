// The part of a decoration's or a nebula's texture that holds its art, as a mesh of rows. The art
// covers a third to a half of its quad, and it is drawn over much of the view, so its clear texels
// cost as much to fill as the rest of it.
import type { DecorationBody } from "./rareDecorations.ts";

type Span = readonly [from: number, to: number];

/** A mesh over a texture: positions about its centre, as shares of its size. */
export interface ArtMesh {
  /** Quads as Phaser's Mesh2D orders them: p, q, r, page, q, r, s, page. */
  readonly quads: number[];
  /** x, y, u and v of each vertex. */
  readonly vertices: number[];
}

/** The rows a decoration is cut into. */
const ROWS = 24;

/** Spans of a row closer than this are drawn as one. */
const JOIN = 1 / 64;

/** The spans that hold the polygons' outer rings between two heights, `pad` wider on each side. */
function rowSpans(
  bodies: readonly DecorationBody[],
  [top, bottom]: Span,
  pad: Readonly<{ x: number; y: number }>,
): Span[] {
  const [low, high] = [top - pad.y, bottom + pad.y];
  const spans: Span[] = [];
  for (const { outer } of bodies.flatMap(({ polygons }) => polygons)) {
    // Between two neighbouring heights of the ring's points, each edge is one straight line.
    const inner = outer.map(([, y]) => y).filter((y) => y > low && y < high);
    const heights = [...new Set([low, ...inner, high])].sort((a, b) => a - b);
    for (let k = 1; k < heights.length; k++) {
      const [from, to] = [heights[k - 1]!, heights[k]!];
      const middle = (from + to) / 2;
      const edges: { ends: Span; x: number }[] = [];
      for (const [index, a] of outer.entries()) {
        const b = outer[(index + 1) % outer.length]!;
        if (a[1] > middle !== b[1] > middle) {
          const at = (y: number) => a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]);
          edges.push({ ends: [at(from), at(to)], x: at(middle) });
        }
      }
      edges.sort((a, b) => a.x - b.x);
      for (let e = 1; e < edges.length; e += 2) {
        spans.push([
          Math.max(0, Math.min(...edges[e - 1]!.ends) - pad.x),
          Math.min(1, Math.max(...edges[e]!.ends) + pad.x),
        ]);
      }
    }
  }
  return join(spans);
}

/** The spans from left to right, those that meet or nearly do as one. */
function join(spans: Span[]): Span[] {
  const joined: [number, number][] = [];
  for (const [from, to] of spans.sort((a, b) => a[0] - b[0])) {
    const last = joined.at(-1);
    if (last && from - last[1] < JOIN) {
      last[1] = Math.max(last[1], to);
    } else {
      joined.push([from, to]);
    }
  }
  return joined;
}

/** The mesh that draws the bodies' art and little else, from a texture of `size` texels. */
export function decorationMesh(
  bodies: readonly DecorationBody[],
  size: Readonly<{ height: number; width: number }>,
): ArtMesh {
  // An antialiased edge and its linear sample reach under two texels past the outline.
  const pad = { x: 2 / size.width, y: 2 / size.height };
  return rowMesh((row) => rowSpans(bodies, [row / ROWS, (row + 1) / ROWS], pad));
}

/** The mesh that draws the texels with any alpha and little else, from a texture's RGBA bytes. */
export function alphaMesh({
  data,
  height,
  width,
}: Readonly<{ data: ArrayLike<number>; height: number; width: number }>): ArtMesh {
  return rowMesh((row) => {
    // A linear sample reaches one texel past its own.
    const top = Math.max(0, Math.floor((row * height) / ROWS) - 1);
    const bottom = Math.min(height, Math.ceil(((row + 1) * height) / ROWS) + 1);
    const spans: Span[] = [];
    for (let x = 0; x < width; x++) {
      let drawn = false;
      for (let y = top; y < bottom && !drawn; y++) {
        drawn = data[(y * width + x) * 4 + 3]! > 0;
      }
      if (drawn) {
        spans.push([Math.max(0, x - 1) / width, Math.min(width, x + 2) / width]);
      }
    }
    return join(spans);
  });
}

/**
 * The mesh of each row's spans. Rows meet at the same vertices, those of either row, so no gap
 * opens between them when the mesh turns.
 */
function rowMesh(spansOf: (row: number) => readonly Span[]): ArtMesh {
  const rows = Array.from({ length: ROWS }, (_, row) => spansOf(row));
  const vertices: number[] = [];
  /** Each line between two rows: its vertices' x and index, from left to right. */
  const lines = Array.from({ length: ROWS + 1 }, (_, line) => {
    const ends = [...(rows[line - 1] ?? []), ...(rows[line] ?? [])].flat();
    return [...new Set(ends)]
      .sort((a, b) => a - b)
      .map((x) => {
        const y = line / ROWS;
        vertices.push(x - 0.5, y - 0.5, x, 1 - y);
        return { index: vertices.length / 4 - 1, x };
      });
  });
  const quads: number[] = [];
  for (const [row, spans] of rows.entries()) {
    for (const [from, to] of spans) {
      const [above, below] = [lines[row]!, lines[row + 1]!].map((line) =>
        line.filter(({ x }) => x >= from && x <= to).map(({ index }) => index),
      ) as [number[], number[]];
      // The longer side's extra vertices fan out from the shorter side's last one.
      for (let k = 1; k < Math.max(above.length, below.length); k++) {
        const [p, r] = [above[k - 1] ?? above.at(-1)!, above[k] ?? above.at(-1)!];
        const [q, s] = [below[k - 1] ?? below.at(-1)!, below[k] ?? below.at(-1)!];
        quads.push(p, q, r, 0, q, r, s, 0);
      }
    }
  }
  return { quads, vertices };
}
