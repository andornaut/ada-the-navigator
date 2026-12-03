import { scenerySilhouette } from "../model/asteroids.ts";
import { closestOnSegment, type Parts, worldParts } from "../model/convex.ts";
import type { SpaceObject, Vec } from "../model/types.ts";

/**
 * Independent vertex-to-edge distance between a drawn hull (screen parts from its centre) at
 * `position` and a rock's authored outline, in world units.
 */
export function actualGap(hull: Parts, rock: SpaceObject, position: Vec): number {
  const own = worldParts(hull).map((part) =>
    part.map((p) => ({ x: p.x + position.x, y: p.y + position.y })),
  );
  const outline = worldParts(scenerySilhouette(rock)!.frames[0]!);
  const other = outline.map((part) => part.map((p) => ({ x: p.x + rock.x, y: p.y + rock.y })));
  let gap = Infinity;
  for (const [a, b] of [
    [own, other],
    [other, own],
  ] as const) {
    for (const part of a) {
      for (const point of part) {
        for (const edge of b) {
          for (let index = 0; index < edge.length; index++) {
            const nearest = closestOnSegment(point, edge[index]!, edge[(index + 1) % edge.length]!);
            gap = Math.min(gap, Math.hypot(nearest.x - point.x, nearest.y - point.y));
          }
        }
      }
    }
  }
  return gap;
}
