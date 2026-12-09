import {
  logicalView,
  NO_INSETS,
  playView,
  viewScale,
} from "@andornaut/game-kit/runtime/view/playView";
import { canvasSize, viewShift } from "@andornaut/game-kit/runtime/view/renderScale";
import { sceneStub } from "@andornaut/game-kit/test/phaser/sceneStub";
import { describe, expect, it, vi } from "vitest";

import { SCREEN } from "../data/screen.ts";
import { PLAY_AREA } from "../ui/layout/core/playView.ts";
import {
  cameraWorldView,
  fitCanvasCamera,
  fitPlayCamera,
  playViewport,
  sceneFit,
  shakeIntensity,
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

// Kit supplies scale and scene events, zoom and scroll. Record viewport and origin locally.
function recordViewport(camera: ReturnType<typeof sceneStub>["cameras"]["main"]) {
  return Object.assign(camera, {
    origin: [0.5, 0.5],
    setOrigin(x: number, y: number) {
      this.origin = [x, y];
      return this;
    },
    setViewport(x: number, y: number, width: number, height: number) {
      Object.assign(this, { height, width, x, y });
      return this;
    },
  });
}

function fakeScene(css: { height: number; width: number }, r: number) {
  const scene = sceneStub(vi.fn, { scale: deviceScale(css, r) });
  const camera = recordViewport(scene.cameras.main);
  return {
    camera,
    resize(next: { height: number; width: number }, nextR: number) {
      Object.assign(scene.scale, deviceScale(next, nextR));
      scene.scale.emit("resize");
    },
    scene,
    scroll: () => [camera.scrollX, camera.scrollY] as const,
    shutdown: () => scene.events.emit("shutdown"),
    tick: () => scene.events.emit("preupdate"),
    viewport: () => [camera.x, camera.y, camera.width, camera.height] as const,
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
        expect(fit.fit).toBeCloseTo(viewScale(SCREEN, css), 3);
        const logical = logicalView(SCREEN, css);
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
        const shift = viewShift(fit, playViewport(fit));
        const area = playView(PLAY_AREA, NO_INSETS, logicalView(SCREEN, css));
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
    const centre = [fake.viewport()[0] + 360 * zoom, fake.viewport()[1] + 180 * zoom] as const;
    field = 0.35;
    fake.tick();
    expect(fake.viewport()).toEqual([0, 0, 844 * r, 390 * r]);
    expect(fake.camera.zoom).toBeCloseTo(zoom * 0.35, 9);
    // World (360, 180), the play view's centre, draws at the same device pixel as before.
    expect((360 - fake.scroll()[0]) * fake.camera.zoom).toBeCloseTo(centre[0], 9);
    expect((180 - fake.scroll()[1]) * fake.camera.zoom).toBeCloseTo(centre[1], 9);
    field = null;
    fake.tick();
    expect(fake.camera.zoom).toBeCloseTo(zoom, 9);
    expect(fake.scroll()).toEqual([0, 0]);
  },
);

it("shows a live warp at half and double scale before restoring the play viewport", () => {
  const fake = fakeScene({ height: 390, width: 844 }, 2);
  let field: number | null = null;
  fitPlayCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera, () => field);
  const zoom = fake.camera.zoom;
  const viewport = fake.viewport();
  const center = [viewport[0] + 360 * zoom, viewport[1] + 180 * zoom];
  for (const factor of [0.5, 2]) {
    field = factor;
    fake.tick();
    expect(fake.viewport()).toEqual([0, 0, 1688, 780]);
    expect(fake.camera.zoom).toBeCloseTo(zoom * factor);
    expect((360 - fake.scroll()[0]) * fake.camera.zoom).toBeCloseTo(center[0]!);
    expect((180 - fake.scroll()[1]) * fake.camera.zoom).toBeCloseTo(center[1]!);
  }
  field = null;
  fake.tick();
  expect(fake.viewport()).toEqual(viewport);
  expect(fake.camera.zoom).toBe(zoom);
  expect(fake.scroll()).toEqual([0, 0]);
});

describe("play cameras", () => {
  it("keeps the main camera on the game area at the fit's zoom from the top-left", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 2);
    fitPlayCamera(fake.scene as unknown as Scene);
    expect(fake.viewport()).toEqual([63, 0, 1560, 780]);
    expect(fake.camera.origin).toEqual([0, 0]);
    expect(fake.camera.zoom).toBeCloseTo(780 / 360, 9);
    fake.resize({ height: 360, width: 720 }, 1);
    expect(fake.viewport()).toEqual([0, 0, 720, 360]);
    expect(fake.camera.zoom).toBe(1);
  });

  it("keeps a canvas camera on the whole backing", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 2);
    fitCanvasCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera);
    expect(fake.viewport()).toEqual([0, 0, 1688, 780]);
    expect(fake.camera.origin).toEqual([0, 0]);
  });

  it("refreshes the flight camera independently and releases both resize listeners on shutdown", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 1.5);
    const canvas = recordViewport(fake.scene.cameras.add());
    const otherResize = vi.fn();
    fake.scene.scale.on("resize", otherResize);
    canvas.setScroll(13, -7);
    let field: number | null = null;
    fitPlayCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera, () => field);
    fitCanvasCamera(fake.scene as unknown as Scene, canvas as unknown as Camera);
    const canvasRefit = vi.spyOn(canvas, "setViewport");

    expect(fake.scene.scale.listenerCount("resize")).toBe(3);
    expect(fake.scene.events.listenerCount("preupdate")).toBe(1);
    expect(fake.scene.events.listenerCount("shutdown")).toBe(3);

    field = 0.5;
    fake.tick();
    expect(fake.viewport()).toEqual([0, 0, 1266, 585]);
    expect(fake.camera.zoom).toBeCloseTo((585 / 360) * 0.5, 9);
    expect(canvasRefit).not.toHaveBeenCalled();

    fake.resize({ height: 844, width: 390 }, 2);
    expect(fake.viewport()).toEqual([0, 0, 780, 1688]);
    expect(canvasRefit).toHaveBeenCalledExactlyOnceWith(0, 0, 780, 1688);
    expect([canvas.scrollX, canvas.scrollY]).toEqual([13, -7]);

    fake.shutdown();
    expect(fake.scene.scale.listenerCount("resize")).toBe(1);
    expect(fake.scene.events.eventNames()).toEqual([]);
    field = null;
    fake.tick();
    fake.resize({ height: 360, width: 720 }, 1);
    expect(fake.viewport()).toEqual([0, 0, 780, 1688]);
    expect(canvasRefit).toHaveBeenCalledTimes(1);
    expect(otherResize).toHaveBeenCalledTimes(2);
  });

  it("stops following resizes when the scene shuts down", () => {
    const fake = fakeScene({ height: 390, width: 844 }, 2);
    fitPlayCamera(fake.scene as unknown as Scene);
    expect(fake.scene.scale.listenerCount("resize")).toBe(1);
    fake.shutdown();
    expect(fake.scene.scale.listenerCount("resize")).toBe(0);
  });
});

it.each([1, 2])(
  "expands only Earth presentation without moving canonical game coordinates at DPR%s",
  (r) => {
    let aboard: number | null = null;
    const fake = fakeScene({ height: 575, width: 1280 }, r);
    fitPlayCamera(fake.scene as unknown as Scene, fake.camera as unknown as Camera, () => aboard);
    const beforeX = fake.viewport()[0] + 360 * fake.camera.zoom;
    const zoom = fake.camera.zoom;
    aboard = 1;
    fake.tick();
    expect(fake.viewport()).toEqual([0, 0, 1280 * r, 575 * r]);
    expect((360 - fake.scroll()[0]) * fake.camera.zoom).toBeCloseTo(beforeX, 9);
    expect(fake.camera.zoom).toBe(zoom);
    fake.resize({ height: 844, width: 390 }, r);
    expect(fake.viewport()).toEqual([0, 0, 390 * r, 844 * r]);
    expect(fake.scroll()[0]).toBeCloseTo(0, 9);
    // Full bleed scrolls the canvas up by the centred area's top, so world y 0 stays put.
    const top = Math.round(599 * fake.camera.zoom);
    expect(-fake.scroll()[1] * fake.camera.zoom).toBeCloseTo(top, 9);
    aboard = null;
    fake.tick();
    expect(fake.viewport()).toEqual([0, top, 390 * r, 195 * r]);
    expect(fake.scroll()).toEqual([0, 0]);
    fake.shutdown();
    expect(fake.scene.scale.eventNames()).toEqual([]);
    expect(fake.scene.events.eventNames()).toEqual([]);
  },
);
