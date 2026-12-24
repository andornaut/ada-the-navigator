import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { alphaMesh, type ArtMesh, decorationMesh } from "./decorationMesh.ts";
import { type DecorationBody, readDecorations } from "./rareDecorations.ts";

const SIZE = { height: 768, width: 1024 };
const ART = new URL("../../../public/art/", import.meta.url);
const GALAXIES = ["sunflower", "cartwheel", "whirlpool", "needle", "andromeda", "phantom"];

type Corner = readonly [number, number];

/** The mesh's triangles as shares of the texture, from its top left. */
const triangles = (bodies: readonly DecorationBody[]): Corner[][] =>
  trianglesOf(decorationMesh(bodies, SIZE));

function trianglesOf({ quads, vertices }: ArtMesh): Corner[][] {
  const at = (k: number): Corner => [vertices[k * 4 + 2]!, 1 - vertices[k * 4 + 3]!];
  return Array.from({ length: quads.length / 4 }, (_, k) =>
    quads.slice(k * 4, k * 4 + 3).map(at),
  ).filter((corners) => area(corners) > 1e-12);
}

function area([a, b, c]: readonly Corner[]): number {
  return Math.abs((b![0] - a![0]) * (c![1] - a![1]) - (c![0] - a![0]) * (b![1] - a![1])) / 2;
}

function holds(corners: readonly Corner[], [x, y]: Corner): boolean {
  const sides = corners.map((a, k) => {
    const b = corners[(k + 1) % 3]!;
    return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
  });
  return sides.every((side) => side >= -1e-9) || sides.every((side) => side <= 1e-9);
}

const covered = (mesh: readonly Corner[][]): number =>
  mesh.reduce((sum, corners) => sum + area(corners), 0);

describe("a decoration's mesh", () => {
  it.each(GALAXIES)(
    "holds every point of %s's drawn art and leaves clear texture out",
    (galaxy) => {
      const lattice = JSON.parse(
        readFileSync(new URL(`${galaxy}/backdrop-lattice.json`, ART), "utf8"),
      );
      const sheet = readFileSync(new URL(`${galaxy}/decoration-sheet.svg`, ART), "utf8");
      const layer = readDecorations(lattice.decorations)!;
      let checked = 0;
      for (const { asset, bodies } of layer.sprites) {
        const own = new RegExp(`<svg id="${asset}"[^>]*>(.*?)</svg>`, "su").exec(sheet);
        if (!own) {
          continue;
        }
        const mesh = triangles(bodies!);
        const points = [...own[1]!.matchAll(/ d="([^"]*)"/gu)].flatMap(([, path]) =>
          [...path!.matchAll(/(-?[\d.]+),(-?[\d.]+)/gu)].map(([, x, y]): Corner => [
            Number(x) / SIZE.width,
            Number(y) / SIZE.height,
          ]),
        );
        checked++;
        expect(points.length).toBeGreaterThan(3);
        expect(points.filter((point) => !mesh.some((corners) => holds(corners, point)))).toEqual(
          [],
        );
        expect(covered(mesh)).toBeLessThan(0.75);
      }
      expect(checked).toBeGreaterThan(0);
    },
  );

  it("covers no texel twice and shares each row line's vertices", () => {
    const outer: Corner[] = [
      [0.1, 0.1],
      [0.9, 0.3],
      [0.4, 0.5],
      [0.8, 0.9],
      [0.2, 0.8],
    ];
    const mesh = triangles([{ id: "a", polygons: [{ holes: [], outer }] }]);
    for (let k = 0; k < 400; k++) {
      const point: Corner = [((k * 7) % 400) / 400 + 0.0011, (k % 397) / 400 + 0.0013];
      expect(mesh.filter((corners) => holds(corners, point)).length).toBeLessThanOrEqual(1);
    }
    // Every vertex on a row line that lies inside a neighbour's side is a vertex of that side too.
    const corners = mesh.flat();
    for (const triangle of mesh) {
      for (const [k, a] of triangle.entries()) {
        const b = triangle[(k + 1) % 3]!;
        const inside = corners.filter(
          ([x, y]) =>
            a[1] === b[1] && y === a[1] && x > Math.min(a[0], b[0]) && x < Math.max(a[0], b[0]),
        );
        expect(inside).toEqual([]);
      }
    }
  });
});

describe("a nebula's mesh", () => {
  it("holds every texel with alpha and its neighbours, and leaves clear texture out", () => {
    const [width, height] = [48, 40];
    const data = new Uint8ClampedArray(width * height * 4);
    const drawn: Corner[] = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (Math.hypot(x - 14, y - 20) < 9 || (y > 28 && x > 30 && x < 44)) {
          data[(y * width + x) * 4 + 3] = 12;
          drawn.push([x, y]);
        }
      }
    }
    const mesh = trianglesOf(alphaMesh({ data, height, width }));
    const missed = drawn.filter(([x, y]) =>
      [-0.4, 0.5, 1.4].some((dx) =>
        [-0.4, 0.5, 1.4].some((dy) => {
          const point: Corner = [(x + dx) / width, Math.min(0.999, (y + dy) / height)];
          return !mesh.some((corners) => holds(corners, point));
        }),
      ),
    );
    expect(missed).toEqual([]);
    expect(covered(mesh)).toBeLessThan(0.45);
  });
});
