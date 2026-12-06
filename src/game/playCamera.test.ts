import { describe, expect, it, vi } from "vitest";

import { logicalView, playView, viewScale } from "../ui/layout/core/playView.ts";
import {
  cameraWorldView,
  canvasSize,
  fitCanvasCamera,
  fitPlayCamera,
  playViewport,
  sceneFit,
  shakeIntensity,
  viewShift,
} from "./camera/index.ts";

// A scale manager as followFrameTurn's deviceResolution leaves it for a canvas css big at r
// device pixels per CSS pixel: the game size is the backing and the zoom is 1 / r.
function deviceScale(css: { height: number; width: number }, r: number) {
  return {
    gameSize: { height: Math.round(css.height * r), width: Math.round(css.width * r) },
    zoom: 1 / r,
  };
}

// The fit of a scene whose canvas is css big at r.
function fitAt(css: { height: number; width: number }, r: number) {
  return sceneFit({ scale: deviceScale(css, r) } as unknown as Parameters<typeof sceneFit>[0]);
}

// A scene whose scale manager emits resize, and a camera recording what it was set to.
function fakeScene(css: { height: number; width: number }, r: number) {
  const listeners = new Map<string, () => void>();
  const shutdown: (() => void)[] = [];
  const events = new Map<string, () => void>();
  const camera = {
    origin: [0.5, 0.5],
    scroll: [0, 0],
    setOrigin(x: number, y: number) {
      camera.origin = [x, y];
      return camera;
    },
    setScroll(x: number, y: number) {
      camera.scroll = [x, y];
      return camera;
    },
    setViewport(x: number, y: number, width: number, height: number) {
      camera.viewport = [x, y, width, height];
      return camera;
    },
    setZoom(zoom: number) {
      camera.zoom = zoom;
      return camera;
    },
    viewport: [0, 0, 0, 0],
    zoom: 1,
  };
  const scale = {
    ...deviceScale(css, r),
    off: vi.fn((event: string) => listeners.delete(event)),
    on: vi.fn((event: string, listener: () => void) => listeners.set(event, listener)),
  };
  const scene = {
    cameras: { main: camera },
    events: {
      off: (event: string) => events.delete(event),
      on: (event: string, listener: () => void) => events.set(event, listener),
      once: (event: string, listener: () => void) => {
        expect(event).toBe("shutdown");
        shutdown.push(listener);
      },
    },
    scale,
  };
  const resize = (next: { height: number; width: number }, nextR: number): void => {
    Object.assign(scale, deviceScale(next, nextR));
    listeners.get("resize")?.();
  };
  return {
    camera,
    events,
    listeners,
    resize,
    scene,
    shutdown: () => shutdown.forEach((fn) => fn()),
    tick: () => events.get("preupdate")?.(),
  };
}

// The scene and camera types are Pick<> views of Phaser's; the fakes cover exactly those.
type Scene = Parameters<typeof fitPlayCamera>[0];
type Camera = Parameters<typeof fitCanvasCamera>[1];

describe("render fit", () => {
  it.each([
    // CSS size, r, zoom, device viewport, logical canvas.
    [{ height: 360, width: 720 }, 1, 1, [0, 0, 720, 360], { height: 360, width: 720 }],
    [{ height: 390, width: 844 }, 2, 2.1667, [63, 0, 1560, 780], { height: 360, width: 779.08 }],
    [{ height: 720, width: 1280 }, 2, 3.5556, [0, 78, 2560, 1280], { height: 405, width: 720 }],
    // The turned Firefox phone frame: 744x396 CSS, the area 11 logical px down.
    [{ height: 396, width: 744 }, 2, 2.0667, [0, 23, 1488, 744], { height: 383.23, width: 720 }],
    [{ height: 600, width: 1600 }, 1, 1.6667, [200, 0, 1200, 600], { height: 360, width: 960 }],
  ])("at %o and r %s zooms %s into %o over a %o canvas", (css, r, zoom, viewport, canvas) => {
    const fit = fitAt(css, r);
    expect(fit.r).toBeCloseTo(r, 9);
    expect(fit.zoom).toBeCloseTo(zoom, 4);
    const { height, width, x, y } = playViewport(fit);
    expect([x, y, width, height]).toEqual(viewport);
    const size = canvasSize(fit);
    expect(size.width).toBeCloseTo(canvas.width, 2);
    expect(size.height).toBeCloseTo(canvas.height, 2);
  });

  it("draws the same logical canvas as the DOM overlay's view scale", () => {
    for (const css of [
      { height: 390, width: 844 },
      { height: 412, width: 915 },
      { height: 900, width: 1440 },
    ]) {
      for (const r of [1, 1.5, 2]) {
        const fit = fitAt(css, r);
        expect(fit.fit).toBeCloseTo(viewScale(css), 3);
        const logical = logicalView(css);
        expect(canvasSize(fit).width).toBeCloseTo(logical.width, 0);
        expect(canvasSize(fit).height).toBeCloseTo(logical.height, 0);
      }
    }
  });

  it("shifts the game area by a whole device pixel, within half a device pixel of the DOM's", () => {
    for (const css of [
      { height: 390, width: 844 },
      { height: 720, width: 1280 },
      { height: 396, width: 744 },
      { height: 844, width: 390 },
    ]) {
      for (const r of [1, 2]) {
        const fit = fitAt(css, r);
        const shift = viewShift(fit);
        const area = playView(logicalView(css));
        for (const axis of ["x", "y"] as const) {
          expect(Number.isInteger(shift[axis] * fit.zoom)).toBe(true);
          expect(Math.abs(shift[axis] - area[axis]) * fit.zoom).toBeLessThanOrEqual(0.5);
        }
      }
    }
  });
});

describe("camera world view", () => {
  it("is the scrolled view at the camera's zoom, grown by the margin", () => {
    const camera = { height: 720, scrollX: -40, scrollY: 0, width: 1440, zoom: 2 };
    expect(cameraWorldView(camera, 0)).toEqual({ height: 360, width: 720, x: -40, y: 0 });
    expect(cameraWorldView(camera, 4)).toEqual({ height: 368, width: 728, x: -44, y: -4 });
  });
});

describe("camera shake", () => {
  it("moves the view by the same logical share of 720 px at every zoom", () => {
    for (const zoom of [1, 1.0833, 2.1667, 3.5556]) {
      // Phaser's largest offset (Shake.update), applied inside the zoomed matrix, in device px.
      const viewportWidth = 720 * zoom;
      const device = shakeIntensity(zoom, 0.002) * viewportWidth * zoom * zoom;
      expect(device / zoom).toBeCloseTo(0.002 * 720, 9);
    }
  });
});

it.each([1, 2])(
  "zooms an aboard field out about the play view's centre, which stays in place, at DPR%s",
  (r) => {
    let field: number | null = null;
    const fake = fakeScene({ height: 390, width: 844 }, r);
    fitPlayCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera, () => field);
    const zoom = fake.camera.zoom;
    const centre = [
      fake.camera.viewport[0]! + 360 * zoom,
      fake.camera.viewport[1]! + 180 * zoom,
    ] as const;
    field = 0.35;
    fake.tick();
    expect(fake.camera.viewport).toEqual([0, 0, 844 * r, 390 * r]);
    expect(fake.camera.zoom).toBeCloseTo(zoom * 0.35, 9);
    // World (360, 180), the play view's centre, draws at the same device pixel as before.
    expect((360 - fake.camera.scroll[0]!) * fake.camera.zoom).toBeCloseTo(centre[0], 9);
    expect((180 - fake.camera.scroll[1]!) * fake.camera.zoom).toBeCloseTo(centre[1], 9);
    field = null;
    fake.tick();
    expect(fake.camera.zoom).toBeCloseTo(zoom, 9);
    expect(fake.camera.scroll).toEqual([0, 0]);
  },
);

it("shows a live warp at half and double scale before restoring the play viewport", () => {
  const fake = fakeScene({ height: 390, width: 844 }, 2);
  let field: number | null = null;
  fitPlayCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera, () => field);
  const zoom = fake.camera.zoom;
  const viewport = fake.camera.viewport;
  const center = [viewport[0]! + 360 * zoom, viewport[1]! + 180 * zoom];
  for (const factor of [0.5, 2]) {
    field = factor;
    fake.tick();
    expect(fake.camera.viewport).toEqual([0, 0, 1688, 780]);
    expect(fake.camera.zoom).toBeCloseTo(zoom * factor);
    expect((360 - fake.camera.scroll[0]!) * fake.camera.zoom).toBeCloseTo(center[0]!);
    expect((180 - fake.camera.scroll[1]!) * fake.camera.zoom).toBeCloseTo(center[1]!);
  }
  field = null;
  fake.tick();
  expect(fake.camera.viewport).toEqual(viewport);
  expect(fake.camera.zoom).toBe(zoom);
  expect(fake.camera.scroll).toEqual([0, 0]);
});

describe("play cameras", () => {
  it("keeps the main camera on the game area at the fit's zoom from the top-left", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 2);
    fitPlayCamera(fake.scene as unknown as Scene);
    expect(fake.camera.viewport).toEqual([63, 0, 1560, 780]);
    expect(fake.camera.origin).toEqual([0, 0]);
    expect(fake.camera.zoom).toBeCloseTo(780 / 360, 9);
    fake.resize({ height: 360, width: 720 }, 1);
    expect(fake.camera.viewport).toEqual([0, 0, 720, 360]);
    expect(fake.camera.zoom).toBe(1);
  });

  it("keeps a canvas camera on the whole backing", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 2);
    fitCanvasCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera);
    expect(fake.camera.viewport).toEqual([0, 0, 1688, 780]);
    expect(fake.camera.origin).toEqual([0, 0]);
  });

  it("stops following resizes when the scene shuts down", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 2);
    fitPlayCamera(fake.scene as unknown as Scene);
    expect(fake.listeners.has("resize")).toBe(true);
    fake.shutdown();
    expect(fake.listeners.has("resize")).toBe(false);
  });
});

it.each([1, 2])(
  "expands only Earth presentation without moving canonical game coordinates at DPR%s",
  (r) => {
    let aboard: number | null = null;
    const fake = fakeScene({ height: 575, width: 1280 }, r);
    fitPlayCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera, () => aboard);
    const beforeX = fake.camera.viewport[0]! + 360 * fake.camera.zoom;
    const zoom = fake.camera.zoom;
    aboard = 1;
    fake.tick();
    expect(fake.camera.viewport).toEqual([0, 0, 1280 * r, 575 * r]);
    expect((360 - fake.camera.scroll[0]!) * fake.camera.zoom).toBeCloseTo(beforeX, 9);
    expect(fake.camera.zoom).toBe(zoom);
    fake.resize({ height: 844, width: 390 }, r);
    expect(fake.camera.viewport).toEqual([0, 0, 390 * r, 844 * r]);
    expect(fake.camera.scroll[0]).toBeCloseTo(0, 9);
    // Full bleed scrolls the canvas up by the centred area's top, so world y 0 stays put.
    const top = Math.round(599 * fake.camera.zoom);
    expect(-fake.camera.scroll[1]! * fake.camera.zoom).toBeCloseTo(top, 9);
    aboard = null;
    fake.tick();
    expect(fake.camera.viewport).toEqual([0, top, 390 * r, 195 * r]);
    expect(fake.camera.scroll).toEqual([0, 0]);
    fake.shutdown();
    expect(fake.listeners.size).toBe(0);
    expect(fake.events.size).toBe(0);
  },
);
