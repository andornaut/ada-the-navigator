import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { jumpHomeScene } from "../../model/storybook.ts";
import {
  type ArtAsset,
  overnightMs,
  overnightSeconds,
  overnightSteps,
  readOverlay,
  readOvernight,
  storyCanvas,
} from "./storyArt.ts";

const publicFile = (path: string) => new URL(`../../../public${path}`, import.meta.url);
const manifest = JSON.parse(readFileSync(publicFile("/art/manifest.json"), "utf8")) as {
  assets: ArtAsset[];
  storyCompositions: string;
  storyOvernight: string;
};
const data = JSON.parse(readFileSync(publicFile(manifest.storyOvernight), "utf8")) as {
  overnight: Record<string, unknown>;
};
const overnight = readOvernight(manifest.assets, data)!;
const path = (id: string) => manifest.assets.find((entry) => entry.id === id)!.path;
// The night room's canvas, which the glow is placed on.
const night = storyCanvas(manifest.assets, "story-ada-room-night");
const variant = (change: Record<string, unknown>) => ({
  overnight: { ...data.overnight, ...change },
});

describe("Art's overnight room", () => {
  it("holds the night 400 ms, breathes the glow 1500 ms and cross-fades to the morning alias 600 ms", () => {
    expect(overnight.from).toBe(path("story-ada-room-night"));
    expect(overnight.sleep).toBe(path("story-ada-room-sleep"));
    expect(overnight.to).toBe(path("story-ada-room-morning-cats"));
    expect(data.overnight.to).toBe("story-ada-room-morning-cats");
    expect(overnight.steps).toEqual([
      { fadeMs: 0, holdMs: 400, kind: "background", overlays: [], url: overnight.from },
      {
        kind: "breath",
        ms: 1500,
        overlay: readOverlay(manifest.assets, night, "story-ada-room-sleep-glow"),
      },
      { fadeMs: 600, holdMs: 0, kind: "background", overlays: [], url: overnight.to },
    ]);
    expect(overnightSteps(overnight, false)).toBe(overnight.steps);
    expect(overnightSeconds(overnight, false)).toBe(2.5);
  });

  it("under reduced motion holds the night 2000 ms then cross-fades to the morning alias 400 ms", () => {
    const steps = overnightSteps(overnight, true);
    expect(steps).toEqual([
      { fadeMs: 0, holdMs: 2000, kind: "background", overlays: [], url: overnight.from },
      { fadeMs: 400, holdMs: 0, kind: "background", overlays: [], url: overnight.to },
    ]);
    expect(steps.some((step) => step.kind === "breath")).toBe(false);
    expect(overnightMs(steps)).toBe(2400);
    expect(overnightSeconds(overnight, true)).toBe(2.4);
  });

  it("plays over the jump-home scene's sleep page, between its red aboard and morning pages", () => {
    const pages = jumpHomeScene("", "").pages;
    expect(pages.map(({ background, sleep }) => [background, sleep ?? false])).toEqual([
      ["aboardEmergency", false],
      ["adaRoomSleep", true],
      ["adaRoomMorningCats", false],
    ]);
  });

  it("reads no sequence from malformed or inconsistent data", () => {
    const steps = data.overnight.steps as Record<string, unknown>[];
    const cases: [string, unknown][] = [
      ["no overnight key", {}],
      ["an unknown background", variant({ to: "story-missing" })],
      [
        "an overlay off its manifest at",
        variant({ overlays: { "story-ada-room-sleep-glow": { at: { x: 0, y: 0 } } } }),
      ],
      [
        "a step naming an overlay it does not list",
        variant({
          steps: [{ ...steps[0], overlay: "story-ada-room-sleep-glow-2" }, ...steps.slice(1)],
        }),
      ],
      ["a total that differs from its steps", variant({ durationMs: 2600 })],
      ["a reduced total that differs", variant({ reducedMotionMs: 2500 })],
      [
        "steps that end before the morning",
        variant({ durationMs: 1900, steps: steps.slice(0, 2) }),
      ],
      ["a negative fade", variant({ steps: [{ ...steps[0], fadeMs: -1 }, ...steps.slice(1)] })],
      ["a breath of no length", variant({ steps: [steps[0], { ...steps[1], ms: 0 }, steps[2]] })],
    ];
    for (const [name, value] of cases) {
      expect(readOvernight(manifest.assets, value), name).toBeNull();
    }
  });

  it("rejects a glow breath when its overlay is absent or unplaced", () => {
    const assets = manifest.assets.filter((entry) => entry.id !== "story-ada-room-sleep-glow");
    expect(readOvernight(assets, data)).toBeNull();
    const unplaced = manifest.assets.map((entry) =>
      entry.id === "story-ada-room-sleep-glow" ? { id: entry.id, path: entry.path } : entry,
    );
    expect(readOvernight(unplaced, data)).toBeNull();
  });
});
