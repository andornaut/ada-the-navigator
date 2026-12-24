import { readFileSync } from "node:fs";

/**
 * Each member's highest ink in an SVG sheet, or a lone frame's under "", as a fraction of its
 * height from its upper edge. Art's frames are polygons and absolute M, L and Z paths without
 * strokes or transforms, so their vertices bound them; anything else throws. A frame that draws
 * nothing, as a mount its hull hides, is at Infinity.
 */
export function sheetTops(path: string): Map<string, number> {
  const text = readFileSync(new URL(`../../public${path}`, import.meta.url), "utf8");
  if (/<(?!\/?(?:svg|path|polygon|title)\b)[a-z]|\s(?:transform|stroke)=/iu.test(text)) {
    throw new Error(`Unmeasured drawing in ${path}`);
  }
  const members = [...text.matchAll(/<svg id="([^"]+)"/gu)];
  const spans = members.length
    ? members.map((member, index) => ({
        id: member[1]!,
        source: text.slice(member.index, members[index + 1]?.index),
      }))
    : [{ id: "", source: text }];
  return new Map(
    spans.map(({ id, source }) => {
      const box = /viewBox="0 0 [\d.]+ ([\d.]+)"/u.exec(source);
      const paths = [...source.matchAll(/\sd="([^"]*)"/gu)].map((match) => match[1]!);
      if (!box || paths.some((d) => /[^MLZ\d.,\s-]/u.test(d))) {
        throw new Error(`Unmeasured frame ${id} in ${path}`);
      }
      let top = Infinity;
      const polygons = [...source.matchAll(/\spoints="([^"]*)"/gu)].map((match) => match[1]!);
      for (const shape of [...paths, ...polygons]) {
        for (const [, y] of shape.matchAll(/-?[\d.]+[\s,]+(-?[\d.]+)/gu)) {
          top = Math.min(top, Number(y));
        }
      }
      return [id, top / Number(box[1])];
    }),
  );
}
