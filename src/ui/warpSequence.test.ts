import { expect, it, vi } from "vitest";

import authored from "../../public/art/quantum-jump.json";
import { readQuantumJump } from "../art/index.ts";
import { createJumpOverlay } from "./jumpOverlay.ts";
import { COLOURS, START_SCREEN } from "./layout/index.ts";
import {
  WARP_APEX_MS,
  WARP_DURATION_MS,
  WARP_FLASH_MS,
  warpFlashColour,
  warpFrameAt,
} from "./warpSequence.ts";

it("widens smoothly, hides the turn, reaches the unflashed apex pose and pulls back from a tight destination", () => {
  expect(warpFrameAt(0)).toMatchObject({ heading: "source", push: 0, zoom: 1 });
  expect(warpFrameAt(180).zoom).toBe(0.75);
  expect(warpFrameAt(380)).toMatchObject({ flash: false, zoom: 0.5 });
  expect(warpFrameAt(790).zoom).toBe(0.75);
  expect(warpFrameAt(1050).zoom).toBe(1);
  expect(warpFrameAt(1050).ignition).toBe(0);
  expect(warpFrameAt(1165).ignition).toBe(1);
  expect(warpFrameAt(1199)).toMatchObject({ heading: "source", shipAlpha: 0 });
  expect(warpFrameAt(1200)).toMatchObject({ heading: "warp", shipAlpha: 0 });
  expect(warpFrameAt(1235).ignition).toBe(1);
  expect(warpFrameAt(1350)).toMatchObject({ distortion: 0, ignition: 0, zoom: 1 });
  expect(warpFrameAt(1740)).toMatchObject({ distortion: 0.5, zoom: 1.5 });
  expect(warpFrameAt(2100)).toMatchObject({ flash: false, heading: "warp", ignition: 0 });
  expect(warpFrameAt(2199)).toMatchObject({ flash: false, push: 1, shipAlpha: 1, zoom: 2 });
  expect(warpFrameAt(2200)).toMatchObject({ flash: true, shipAlpha: 0, zoom: 2 });
  expect(warpFrameAt(2299).flash).toBe(true);
  expect(warpFrameAt(2300)).toMatchObject({ distortion: 1, heading: "arrival", push: 1, zoom: 2 });
  expect(warpFrameAt(2650)).toMatchObject({ distortion: 0.5, flash: false, push: 0.5, zoom: 1.5 });
  expect(warpFrameAt(3000)).toMatchObject({ distortion: 0, push: 0, zoom: 1 });
});

it.each([false, true])(
  "renders only one flash window and preserves the first cover, arrival and reset (light source %s)",
  (lightField) => {
    const fills: unknown[] = [];
    const context = {
      arc: vi.fn(),
      beginPath: vi.fn(),
      clearRect: vi.fn(),
      createRadialGradient: () => ({ addColorStop: vi.fn() }),
      drawImage: vi.fn(),
      fill: vi.fn(),
      fillRect: () => fills.push(context.fillStyle),
      fillStyle: "",
      setTransform: vi.fn(),
    };
    const canvas = {
      getContext: () => context,
      remove: vi.fn(),
      setAttribute: vi.fn(),
      style: { backgroundColor: "" },
      width: 0,
    };
    const makeCanvas = vi.fn(() => ({ ...canvas }));
    const host = { append: vi.fn(), clientHeight: 360, clientWidth: 720 };
    let render: FrameRequestCallback = () => {};
    vi.stubGlobal("document", { createElement: makeCanvas, hidden: false });
    vi.stubGlobal(
      "Image",
      class {
        complete = true;
        naturalWidth = 96;
      },
    );
    vi.stubGlobal("window", { devicePixelRatio: 1 });
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => "" }));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      render = callback;
      return 1;
    });
    try {
      const jump = readQuantumJump(authored)!;
      const sheet = { frameHeight: 1, frameWidth: 1, frames: {}, height: 1, url: "", width: 1 };
      const overlay = createJumpOverlay(() => 0, host as unknown as HTMLElement, {
        field: sheet,
        glow: sheet,
        jump,
        star: sheet,
        tunnel: sheet,
      });
      overlay.setPaint({
        poses: new Map(),
        scheme: "classic",
        sprites: Array.from({ length: 64 }, (_, heading) => `ship-${heading}`),
      });
      const source = { center: { x: 360, y: 180 }, heading: 1, lightField, specks: [] };
      const arrivalReady = vi.fn(() => false);
      const onSwitch = vi.fn();
      const onView = vi.fn();
      const onDone = vi.fn();
      const finishLoading = vi.fn();
      const onArrivalWait = vi.fn(() => finishLoading);
      const play = {
        destination: () => ({ ...source, heading: 2 }),
        emergency: false,
        onArrivalWait,
        onCover: vi.fn(),
        onDone,
        onSwitch,
        onView,
        reducedMotion: false,
        source,
      };
      overlay.play({ ...play, arrivalReady });
      const flash = warpFlashColour(lightField);
      for (let ms = 0; ms < WARP_APEX_MS; ms += 17) {
        render(ms);
      }
      expect(onSwitch).not.toHaveBeenCalled();
      expect(fills).not.toContain(flash);
      const radii = context.arc.mock.calls.map(([, , radius]) => radius);
      const fullRadius = Math.hypot(360, 180) + 1;
      expect(Math.max(...radii)).toBe(fullRadius);
      expect(radii[0]).toBeLessThan(fullRadius);
      expect(radii.at(-1)).toBeLessThan(fullRadius);
      expect(context.drawImage.mock.lastCall?.slice(-2)).toEqual([
        START_SCREEN.ship.size,
        START_SCREEN.ship.size,
      ]);
      render(WARP_APEX_MS);
      expect(fills.at(-1)).toBe(flash);
      expect(onSwitch).not.toHaveBeenCalled();
      render(WARP_APEX_MS + 16);
      expect(onSwitch).toHaveBeenCalledOnce();
      expect(fills.at(-1)).toBe(flash);
      const flashPaints = fills.filter((fill) => fill === flash).length;
      render(WARP_APEX_MS + WARP_FLASH_MS);
      expect(onView).toHaveBeenLastCalledWith(2, 1);
      expect(canvas.style.backgroundColor).toBe(COLOURS.baseField);
      expect(onArrivalWait).toHaveBeenCalledOnce();
      const buffersBeforeArrival = makeCanvas.mock.calls.length;
      for (let ms = WARP_APEX_MS + WARP_FLASH_MS + 16; ms < WARP_DURATION_MS; ms += 16) {
        render(ms);
      }
      expect(fills.filter((fill) => fill === flash)).toHaveLength(flashPaints);
      expect(makeCanvas).toHaveBeenCalledTimes(buffersBeforeArrival);
      render(WARP_DURATION_MS);
      expect(onDone).not.toHaveBeenCalled();
      expect(onView).toHaveBeenLastCalledWith(2, 1);
      arrivalReady.mockReturnValue(true);
      const firstArrival = WARP_DURATION_MS + 16;
      const pullback = WARP_DURATION_MS - WARP_APEX_MS - WARP_FLASH_MS;
      render(firstArrival);
      expect(onView).toHaveBeenLastCalledWith(2, 1);
      expect(makeCanvas).toHaveBeenCalledTimes(buffersBeforeArrival + 1);
      expect(canvas.style.backgroundColor).toBe("");
      expect(finishLoading).toHaveBeenCalledOnce();
      expect(onDone).not.toHaveBeenCalled();
      render(firstArrival + pullback / 2);
      expect(onView).toHaveBeenLastCalledWith(1.5, 0.5);
      render(firstArrival + pullback - 1);
      expect(context.drawImage.mock.lastCall?.at(-1)).toBeCloseTo(42);
      render(firstArrival + pullback);
      expect(onDone).toHaveBeenCalledOnce();
      expect(onView).toHaveBeenLastCalledWith(1, 0);

      // Missing the full ignition forces one cover before the new orientation is drawn.
      onSwitch.mockClear();
      onDone.mockClear();
      fills.length = 0;
      overlay.play({ ...play, arrivalReady });
      render(1100);
      context.arc.mockClear();
      context.drawImage.mockClear();
      render(1400);
      expect(context.arc).toHaveBeenCalledExactlyOnceWith(360, 180, fullRadius, 0, Math.PI * 2);
      expect(context.drawImage).not.toHaveBeenCalled();
      render(1416);
      expect(context.arc).toHaveBeenCalledOnce();
      expect(context.drawImage).toHaveBeenCalledOnce();
      expect(onSwitch).not.toHaveBeenCalled();

      // A skipped apex still covers before switching and shows a full pullback.
      fills.length = 0;
      render(WARP_DURATION_MS + 100);
      expect(fills).toEqual([flash]);
      expect(onSwitch).not.toHaveBeenCalled();
      expect(onDone).not.toHaveBeenCalled();
      render(WARP_DURATION_MS + 116);
      expect(fills).toEqual([flash, flash]);
      expect(onSwitch).toHaveBeenCalledOnce();
      expect(onDone).not.toHaveBeenCalled();
      render(WARP_DURATION_MS + 100 + WARP_FLASH_MS);
      expect(onView).toHaveBeenLastCalledWith(2, 1);
      render(WARP_DURATION_MS + 100 + WARP_FLASH_MS + pullback);
      expect(onDone).toHaveBeenCalledOnce();

      // A route map is ready synchronously and has no arrival-readiness port.
      onSwitch.mockClear();
      onDone.mockClear();
      onArrivalWait.mockClear();
      overlay.play(play);
      render(WARP_APEX_MS);
      expect(canvas.style.backgroundColor).toBe(COLOURS.baseField);
      expect(onSwitch).not.toHaveBeenCalled();
      render(WARP_APEX_MS + 16);
      expect(onSwitch).toHaveBeenCalledOnce();
      render(WARP_APEX_MS + WARP_FLASH_MS);
      expect(canvas.style.backgroundColor).toBe("");
      expect(overlay.active()).toBe(true);
      render(WARP_DURATION_MS);
      expect(overlay.active()).toBe(false);
      expect(onDone).toHaveBeenCalledOnce();
      expect(onArrivalWait).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
