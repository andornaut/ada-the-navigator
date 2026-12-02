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
    "a single-frame strip",
    (index: ReturnType<typeof shipped>) => {
      index.discs.pause!.frames = 1;
      index.discs.pause!.frameMs = [180];
    },
    "discs.pause.frames",
  ],
  [
    "frames that do not split the duration equally",
    (index: ReturnType<typeof shipped>) => (index.discs.pause!.frameMs = [40, 80, 60]),
    "discs.pause.frameMs",
  ],
  [
    "an opacity above one",
    (index: ReturnType<typeof shipped>) => (index.discs.menu!.opacity = 1.5),
    "discs.menu.opacity",
  ],
])("rejects %s", (_name, corrupt, field) => {
  const index = shipped();
  corrupt(index);
  expect(() => readHudDiscs(index)).toThrow(`Invalid HUD disc index: ${field}`);
});
