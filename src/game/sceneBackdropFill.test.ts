import { describe, expect, it, vi } from "vitest";

import { skyCoversCamera } from "./sceneBackdrop.ts";

vi.mock("phaser", () => ({ BlendModes: {}, Geom: {}, Scenes: { Events: {} }, TintModes: {} }));
vi.mock("./sceneAssets.ts", () => ({ bakeTexture: vi.fn() }));

const camera = {
  height: 360,
  originX: 0.5,
  originY: 0.5,
  rotation: 0,
  scrollX: 0,
  scrollY: 0,
  shaking: false,
  width: 720,
  zoomX: 1,
  zoomY: 1,
};
const sky = { alpha: 1, height: 400, visible: true, width: 760, x: -20, y: -20 };

describe("the camera's fill under the sky", () => {
  it("is hidden where the shown, opaque sky covers all the camera sees", () => {
    expect(skyCoversCamera(camera, sky)).toBe(true);
    expect(skyCoversCamera(camera, { ...sky, height: 360, width: 720, x: 0, y: 0 })).toBe(true);
  });

  it("shows without a sky, or under a hidden or faint one", () => {
    expect(skyCoversCamera(camera, undefined)).toBe(false);
    expect(skyCoversCamera(camera, { ...sky, visible: false })).toBe(false);
    expect(skyCoversCamera(camera, { ...sky, alpha: 0.5 })).toBe(false);
  });

  it("shows where the camera sees past the sky", () => {
    expect(skyCoversCamera({ ...camera, zoomX: 0.9, zoomY: 0.9 }, sky)).toBe(false);
    expect(skyCoversCamera({ ...camera, scrollX: 30 }, sky)).toBe(false);
    expect(skyCoversCamera({ ...camera, rotation: 0.1 }, sky)).toBe(false);
    expect(skyCoversCamera({ ...camera, shaking: true }, sky)).toBe(false);
    expect(skyCoversCamera({ ...camera, zoomX: 2, zoomY: 2 }, sky)).toBe(true);
  });

  it("measures a camera that zooms about its corner from that corner", () => {
    const phone = {
      ...camera,
      height: 804,
      originX: 0,
      originY: 0,
      width: 1610,
      zoomX: 2.2,
      zoomY: 2.2,
    };

    expect(skyCoversCamera(phone, sky)).toBe(true);
    expect(skyCoversCamera({ ...phone, zoomX: 2, zoomY: 2 }, sky)).toBe(false);
  });
});
