import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { HUD_DISCS, hudDiscFaces, readHudDiscs } from "./hudDiscs.ts";

const shipped = (): { discs: Record<string, Record<string, unknown>>; version: number } =>
  JSON.parse(
    readFileSync(new URL("../../public/art/ui/hud-discs.json", import.meta.url), "utf8"),
  ) as { discs: Record<string, Record<string, unknown>>; version: number };

it("reads Pause, Menu and Exit with three 60 ms frames over 180 ms, each face shipped", () => {
  for (const id of ["pause", "menu", "exit"]) {
    const faces = hudDiscFaces(id);
    expect(faces).toMatchObject({ durationMs: 180, frame: { height: 35, width: 35 }, frames: 3 });
    for (const path of [faces.rest, faces.pressedStrip, faces.disabled, faces.focus]) {
      if (path !== null) {
        expect(readFileSync(new URL(`../../public${path}`, import.meta.url), "utf8")).toContain(
          "<svg",
        );
      }
    }
  }
  expect(hudDiscFaces("pause").disabled).toBe("/art/ui/hud-discs/pause-disabled.svg");
  expect(hudDiscFaces("exit").disabled).toBeNull();
  expect(Object.keys(HUD_DISCS)).toContain("use-quest");
  expect(() => hudDiscFaces("toString")).toThrow(RangeError);
});

it.each([
  ["an unknown version", (index: ReturnType<typeof shipped>) => (index.version = 2), "version"],
  [
    "a face outside the disc folder",
    (index: ReturnType<typeof shipped>) => (index.discs.pause!.rest = "/art/ui/pause.svg"),
    "discs.pause.rest",
  ],
  [
    "frames before the last of unequal duration",
    (index: ReturnType<typeof shipped>) => (index.discs.pause!.frameMs = [40, 80, 60]),
    "discs.pause.frameMs",
  ],
  [
    "a total that is not the frames' sum",
    (index: ReturnType<typeof shipped>) => (index.discs.pause!.durationMs = 240),
    "discs.pause.durationMs",
  ],
])("rejects %s", (_name, corrupt, field) => {
  const index = shipped();
  corrupt(index);
  expect(() => readHudDiscs(index)).toThrow(`Invalid HUD disc index: ${field}`);
});

it("plays a strip with a longer last frame in the earlier frames' steps, then holds it", () => {
  const index = shipped();
  Object.assign(index.discs.pause!, { durationMs: 240, frameMs: [60, 60, 120] });
  expect(readHudDiscs(index).pause).toMatchObject({ durationMs: 180, frames: 3 });
});
