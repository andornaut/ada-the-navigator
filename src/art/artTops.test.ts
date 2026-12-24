import { expect, it } from "vitest";

import { ART_MANIFEST, publicJson } from "../testing/publicArt.ts";
import { sheetTops } from "../testing/sheetTops.ts";
import { frameLoop, LOOP_TOPS, loopTop } from "./artTops.ts";

const sheets = new Map<string, Map<string, number>>();
/** A manifest frame's highest ink, as a fraction of its height. */
function frameInk(path: string, member: string): number {
  if (!sheets.has(path)) {
    sheets.set(path, sheetTops(path));
  }
  return sheets.get(path)!.get(member)!;
}

// Whales other than the guided calf hold their stationary heading.
const { kinds } = publicJson(ART_MANIFEST.whales) as {
  kinds: { kind: string; stationaryHeading: number }[];
};
const still = kinds.map(({ kind, stationaryHeading }) => `whale-${kind}-${stationaryHeading}-`);
const TARGETS = new RegExp(
  `^(?:craft-|whale-calf-|${still.join("|")}|(?:station|outpost|beacon-guide)-)`,
  "u",
);
const LOOPED = /^(?:landmark-.+-[a-d]|(?:needle|phantom|whirlpool)-station-.+|holodisk)$/u;

it("lists the highest ink of every target loop whose frames reach different heights", () => {
  const loops = new Map<string, number[]>();
  for (const asset of ART_MANIFEST.assets) {
    if (!TARGETS.test(asset.id) && !LOOPED.test(asset.id)) {
      continue;
    }
    const member = (asset.svgSheetMember as string | undefined) ?? asset.id;
    const loop = frameLoop(asset.id);
    loops.set(loop, [...(loops.get(loop) ?? []), frameInk(asset.path, member)]);
  }
  const rows = [...loops]
    .filter(([loop, tops]) => loop === "holodisk" || Math.max(...tops) - Math.min(...tops) > 1e-3)
    .map(([loop, tops]) => [loop, Math.floor(Math.min(...tops) * 1e4) / 1e4]);
  expect(LOOP_TOPS).toEqual(Object.fromEntries(rows));
  // One texture fraction serves a loop only while its frames share a height and pivot.
  for (const loop of Object.keys(LOOP_TOPS)) {
    const boxes = ART_MANIFEST.assets
      .filter(({ id }) => frameLoop(id) === loop)
      .map(({ displayHeight, pivot }) => `${displayHeight as number}@${pivot.y}`);
    expect(new Set(boxes).size, loop).toBe(1);
  }
});

it("names a frame's loop and leaves other textures to their own ink", () => {
  expect(frameLoop("whale-whale-4-7")).toBe("whale-whale-4");
  expect(frameLoop("whale-calf-12-3")).toBe("whale-calf");
  expect(frameLoop("craft-stranded-seed-pod-15-b")).toBe("craft-stranded-seed-pod");
  expect(frameLoop("craft-visitor1-3")).toBe("craft-visitor1");
  expect(loopTop("station-a")).toBeUndefined();
});
