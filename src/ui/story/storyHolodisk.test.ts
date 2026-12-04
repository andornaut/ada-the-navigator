import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it, vi } from "vitest";

import { readAboardArt } from "../../art/aboardArt.ts";
import { ABOARD_HOLODISK_FRAMES } from "../../art/index.ts";
import { holodiskScene } from "../../model/storybook.ts";
import { START_SCREEN } from "../layout/startScreen.ts";
import { type ArtAsset, loadStoryArt, overnightSteps, readHolodisk } from "./storyArt.ts";
import { storyPageView } from "./storybook.ts";

const publicFile = (path: string) => new URL(`../../../public${path}`, import.meta.url);
const readPublic = (path: string): unknown => JSON.parse(readFileSync(publicFile(path), "utf8"));
const manifest = readPublic("/art/manifest.json") as {
  aboard: string;
  assets: ArtAsset[];
  titleScreen: string;
};
const data = readPublic(manifest.aboard) as { holodisk: Record<string, unknown> };
const titleFrame = (readPublic(manifest.titleScreen) as { ship: { frame: number } }).ship.frame;
const aboard = readAboardArt(titleFrame, data)!;
// Exercise the timeline reader with resolved rows for either manifest representation.
const timelineAssets = manifest.assets.map((asset) => {
  if (!ABOARD_HOLODISK_FRAMES.has(asset.id)) {
    return asset;
  }
  const { svgSheet, ...resolved } = asset;
  return svgSheet ? resolved : asset;
});
const holodisk = readHolodisk(timelineAssets, aboard, data)!;
const frame = (index: number) => holodisk.overlays[index]!;
const variant = (change: Record<string, unknown>) => ({
  ...data,
  holodisk: { ...data.holodisk, ...change },
});
// A box in the ship's frame, in frame px, as percentages of the 960x540 aboard canvas: the frame
// drawn ship.size square about ship.centre.
const onCanvas = (x: number, y: number, width: number, height: number) => {
  const { centre, size } = aboard.ship;
  const scale = size / START_SCREEN.ship.frame;
  return {
    height: ((height * scale) / 540) * 100,
    left: ((centre.x - size / 2 + x * scale) / 960) * 100,
    top: ((centre.y - size / 2 + y * scale) / 540) * 100,
    width: ((width * scale) / 960) * 100,
  };
};

describe("Art's holodisk moment aboard", () => {
  it("reads aboard.json's holodisk over the ship, each frame in its box at the frame's scale", () => {
    expect(manifest.aboard).toBe("/art/aboard.json");
    expect(holodisk).not.toBeNull();
    expect(holodisk.overlays.map(({ id }) => id)).toEqual([...ABOARD_HOLODISK_FRAMES]);
    for (const overlay of holodisk.overlays) {
      // The 43 by 24 frame px box at (38, 31), scaled by 237 / 96 on the ship.
      for (const [key, value] of Object.entries(onCanvas(38, 31, 43, 24))) {
        expect(overlay.box[key as keyof typeof overlay.box], `${overlay.id} ${key}`).toBeCloseTo(
          value,
          9,
        );
      }
      expect(existsSync(publicFile(overlay.url)), overlay.url).toBe(true);
    }
    expect(readHolodisk(timelineAssets, null, data)).toBeNull();
  });

  it("cuts through its four frames over 1650 ms, each over the last, and fades out in 200", () => {
    expect(
      holodisk.steps.map((step) => step.kind === "overlay" && [step.overlay.id, step.holdMs]),
    ).toEqual([
      ["aboard-holodisk-0", 400],
      ["aboard-holodisk-1", 250],
      ["aboard-holodisk-2", 400],
      ["aboard-holodisk-3", 600],
    ]);
    expect(holodisk.steps.every((step) => step.kind === "overlay" && step.fadeMs === 0)).toBe(true);
    expect(holodisk.durationMs).toBe(1650);
    expect(holodisk.exitFadeMs).toBe(200);
    expect(overnightSteps(holodisk, false)).toBe(holodisk.steps);
  });

  it("under reduced motion shows frame 0, then one 300 ms cross-fade to frame 3", () => {
    expect(overnightSteps(holodisk, true)).toEqual([
      { fadeMs: 0, holdMs: 0, kind: "overlay", overlay: frame(0) },
      { fadeMs: 300, holdMs: 0, kind: "overlay", overlay: frame(3) },
    ]);
    expect(holodisk.reducedMotionMs).toBe(300);
  });

  it("rejects a sequence off its totals, misplaced or with a background step", () => {
    expect(readHolodisk(timelineAssets, aboard, variant({ durationMs: 1600 }))).toBeNull();
    expect(readHolodisk(timelineAssets, aboard, variant({ reducedMotionMs: 0 }))).toBeNull();
    expect(readHolodisk(timelineAssets, aboard, variant({ exitFadeMs: -1 }))).toBeNull();
    expect(
      readHolodisk(
        timelineAssets,
        aboard,
        variant({ overlays: { "aboard-holodisk-0": { at: { x: 0, y: 137 } } } }),
      ),
    ).toBeNull();
    expect(
      readHolodisk(
        timelineAssets,
        aboard,
        variant({
          durationMs: 2250,
          steps: [
            ...(data.holodisk.steps as unknown[]),
            { background: "aboard", fadeMs: 600, holdMs: 0 },
          ],
        }),
      ),
    ).toBeNull();
    expect(readHolodisk(timelineAssets, aboard, {})).toBeNull();
  });

  it("plays on the insertion page alone", () => {
    const scene = holodiskScene(
      [
        { text: "Ada slides the holodisk into Astra's drive." },
        { speaker: "Astra", text: "Read." },
      ],
      "Memory restored.",
    );
    const views = scene.pages.map((page) => storyPageView(page, [], true, false));
    expect(views.map((view) => view.holodisk === true)).toEqual(
      scene.pages.map((_, index) => index === 0),
    );
  });
});

it.each([false, true])(
  "fetches one shared sheet across readers and resolves named frames atomically (missing: %s)",
  async (missing) => {
    const path = missing ? "/art/test-holodisk-missing.svg" : "/art/test-holodisk-complete.svg";
    const at = { x: 36, y: 29 };
    const ids = [...ABOARD_HOLODISK_FRAMES];
    const packed = {
      aboard: manifest.aboard,
      assets: timelineAssets.map((asset) =>
        ABOARD_HOLODISK_FRAMES.has(asset.id)
          ? { ...asset, at, height: 24, path, svgSheet: true as const, width: 43 }
          : asset,
      ),
      titleScreen: manifest.titleScreen,
    };
    const placed = variant({ overlays: Object.fromEntries(ids.map((id) => [id, { at }])) });
    const title = readPublic(manifest.titleScreen);
    const namespaceURI = "http://www.w3.org/2000/svg";
    // Each root's viewBox starts at its `at` in the ship's frame.
    const spec = { height: "24", viewBox: "36 29 43 24", width: "43", x: "12", y: "24" };
    const children = (missing ? ids.slice(0, -1) : ids).map((id) => ({
      attributes: [],
      getAttribute: (key: keyof typeof spec) => spec[key] ?? null,
      id,
      localName: "svg",
      namespaceURI,
      prefix: null,
    }));
    const fetch = vi.fn(async (url: string) =>
      url === path
        ? { ok: true, text: async () => "<svg/>" }
        : { json: async () => (url === manifest.titleScreen ? title : placed), ok: true },
    );
    const parseFromString = vi.fn(() => ({
      documentElement: { children, localName: "svg", namespaceURI },
    }));
    vi.stubGlobal("fetch", fetch);
    vi.stubGlobal(
      "DOMParser",
      class {
        parseFromString = parseFromString;
      },
    );
    vi.stubGlobal(
      "XMLSerializer",
      class {
        serializeToString({ id }: { id: string }) {
          const attributes = Object.entries(spec)
            .map(([key, value]) => `${key}="${value}"`)
            .join(" ");
          return `<svg xmlns="${namespaceURI}" id="${id}" ${attributes}><g id="content-${id}"/></svg>`;
        }
      },
    );
    try {
      const [first, concurrent] = await Promise.all([loadStoryArt(packed), loadStoryArt(packed)]);
      expect(concurrent).toEqual(first);
      expect(await loadStoryArt(packed)).toEqual(first);
      expect(fetch.mock.calls.filter(([url]) => url === path)).toHaveLength(1);
      expect(parseFromString).toHaveBeenCalledExactlyOnceWith("<svg/>", "image/svg+xml");
      expect(readHolodisk(packed.assets, aboard, placed)).toBeNull();
      // The ship still places without the frames.
      expect(first.aboard).not.toBeNull();
      if (missing) {
        expect(first.holodisk).toBeNull();
      } else {
        expect(first.holodisk?.overlays.map(({ id }) => id)).toEqual(ids);
        for (const overlay of first.holodisk!.overlays) {
          expect(overlay.box).toEqual(onCanvas(at.x, at.y, 43, 24));
          expect(atob(overlay.url.split(",")[1]!)).toBe(
            `<svg xmlns="${namespaceURI}" height="24" viewBox="36 29 43 24" width="43">` +
              `<g id="content-${overlay.id}"/></svg>`,
          );
        }
        for (const reduced of [false, true]) {
          const steps = overnightSteps(first.holodisk!, reduced);
          const expected = overnightSteps(holodisk, reduced);
          const timing = (step: (typeof steps)[number]) =>
            step.kind === "overlay" && [step.overlay.id, step.fadeMs, step.holdMs];
          expect(steps.map(timing)).toEqual(expected.map(timing));
        }
      }
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
