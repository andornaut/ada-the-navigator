import { describe, expect, it } from "vitest";

import { STORY_BACKGROUND } from "../layout/storyPage.ts";
import {
  readOverlay,
  storyBackgrounds,
  storyCanvases,
  storyComposites,
  storySubjects,
} from "./storyArt.ts";
import { readStoryCompositionAssets, storyOverlayCrop } from "./storyCompositions.ts";

const original = [
  { id: "story-ada-room", path: "/art/old-room.png" },
  { id: "story-ada-room-recorder", path: "/art/old-recorder.png" },
];
const fixture = () => ({
  assets: [
    {
      displayHeight: 540,
      displayWidth: 960,
      height: 1080,
      id: "day",
      path: "/art/story/day.webp",
      pixelRatio: 2,
      width: 1920,
    },
    {
      displayHeight: 20,
      displayWidth: 40,
      height: 40,
      id: "props",
      path: "/art/story/props.webp",
      pixelRatio: 2,
      width: 80,
    },
  ],
  canvas: { height: 540, width: 960 },
  scenes: {
    "story-ada-room-recorder": {
      base: "day",
      layers: [
        {
          asset: "props",
          atLogical: { x: 10, y: 20 },
          displayHeight: 20,
          displayWidth: 20,
          sourceRect: { height: 40, width: 40, x: 40, y: 0 },
        },
      ],
      subject: { bottom: 300, top: 255 },
    },
  },
  version: 1,
});

describe("story composition adapter", () => {
  it("maps encoded sheet cells into the existing scene and ordered-overlay renderer", () => {
    const assets = readStoryCompositionAssets(original, fixture());
    expect(assets).toBeDefined();
    expect(storyBackgrounds(assets!)).toMatchObject({ adaRoomRecorder: "/art/story/day.webp" });
    const overlay = storyComposites(assets!).adaRoomRecorder?.[0];
    expect(overlay).toMatchObject({
      box: {
        height: (20 / STORY_BACKGROUND.height) * 100,
        left: (10 / STORY_BACKGROUND.width) * 100,
        top: (20 / STORY_BACKGROUND.height) * 100,
        width: (20 / STORY_BACKGROUND.width) * 100,
      },
      source: { height: 40, rect: { height: 40, width: 40, x: 40, y: 0 }, width: 80 },
      url: "/art/story/props.webp",
    });
    expect(storyOverlayCrop(overlay?.source)).toEqual({
      backgroundPosition: "100% 0%",
      backgroundSize: "200% 100%",
    });
    expect(original[1]?.path).toBe("/art/old-recorder.png");
  });

  it("rejects the whole document for an out-of-sheet crop or encoded/logical unit mismatch", () => {
    const outside = fixture();
    outside.scenes["story-ada-room-recorder"].layers[0]!.sourceRect.x = 41;
    expect(readStoryCompositionAssets(original, outside)).toBeUndefined();
    const wrongUnits = fixture();
    wrongUnits.scenes["story-ada-room-recorder"].layers[0]!.displayWidth = 40;
    expect(readStoryCompositionAssets(original, wrongUnits)).toBeUndefined();
  });

  it("reads a wide house base, its subject columns, and overlays on its own canvas", () => {
    const wide = fixture();
    Object.assign(wide.assets[0]!, { displayWidth: 1440, width: 2880 });
    const scene = wide.scenes["story-ada-room-recorder"];
    Object.assign(scene.subject, { left: 570, right: 870 });
    const assets = readStoryCompositionAssets(original, wide);
    expect(assets?.find(({ id }) => id === "story-ada-room-recorder")).toMatchObject({
      displayHeight: 540,
      displayWidth: 1440,
      subject: { bottom: 300, left: 570, right: 870, top: 255 },
    });
    expect(storyCanvases(assets!).adaRoomRecorder).toEqual({ height: 540, width: 1440 });
    expect(storySubjects(assets!).adaRoomRecorder).toEqual({
      bottom: 300,
      left: 570,
      right: 870,
      top: 255,
    });
    expect(storyComposites(assets!).adaRoomRecorder?.[0]?.box).toEqual({
      height: (20 / 540) * 100,
      left: (10 / 1440) * 100,
      top: (20 / 540) * 100,
      width: (20 / 1440) * 100,
    });
  });

  it("rejects a narrow or short base and a subject column outside the canvas or alone", () => {
    const reject = (change: (document: ReturnType<typeof fixture>) => void) => {
      const document = fixture();
      change(document);
      expect(readStoryCompositionAssets(original, document)).toBeUndefined();
    };
    reject((document) => Object.assign(document.assets[0]!, { displayWidth: 900, width: 1800 }));
    reject((document) => Object.assign(document.assets[0]!, { displayHeight: 500, height: 1000 }));
    reject((document) => Object.assign(document.canvas, { width: 900 }));
    const subject = (document: ReturnType<typeof fixture>) =>
      document.scenes["story-ada-room-recorder"].subject;
    reject((document) => Object.assign(subject(document), { left: 900, right: 1000 }));
    reject((document) => Object.assign(subject(document), { left: 300, right: 200 }));
    reject((document) => Object.assign(subject(document), { left: 300 }));
  });

  it("keeps original unlayered images compatible and rejects ambiguous source IDs", () => {
    expect(readOverlay(original, STORY_BACKGROUND, "story-ada-room")).toBeNull();
    expect(storyOverlayCrop(undefined)).toEqual({
      backgroundPosition: "0 0",
      backgroundSize: "100% 100%",
    });
    const ambiguous = fixture();
    ambiguous.assets.push(ambiguous.assets[0]!);
    expect(readStoryCompositionAssets(original, ambiguous)).toBeUndefined();
  });
});
