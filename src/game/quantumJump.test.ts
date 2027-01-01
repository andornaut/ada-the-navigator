import { describe, expect, it, vi } from "vitest";

import manifest from "../../public/art/manifest.json";
import data from "../../public/art/quantum-jump.json";
import {
  canvasFit,
  emergencyStartMs,
  readQuantumJump,
  reducedShipWeights,
  reducedWeights,
  switchMs,
} from "../art/index.ts";
import { createJumpOverlay, type SheetArt, sheetFrame } from "../ui/jumpOverlay.ts";
import { COLOURS } from "../ui/layout/index.ts";

const jump = readQuantumJump(data)!;
const sheet = (id: string): SheetArt => {
  const asset = manifest.assets.find((entry) => entry.id === id) as unknown as SheetArt & {
    path: string;
  };
  return { ...asset, url: asset.path };
};

describe("quantum jump data", () => {
  it("reads Art's effect and rejects malformed data", () => {
    expect(jump.warp).toEqual({ displayScale: 0.4375, heading: 48, tunnel: "quantum-jump-tunnel" });
    expect(readQuantumJump({ ...data, version: 2 })).toBeUndefined();
    expect(readQuantumJump({ ...data, warp: { ...data.warp, heading: 64 } })).toBeUndefined();
    expect(readQuantumJump({ ...data, emergency: {} })).toBeUndefined();
    expect(
      readQuantumJump({ ...data, reducedMotion: { ...data.reducedMotion, steps: [] } }),
    ).toBeUndefined();
  });

  it("starts an emergency as the source begins to fade, and switches as the still is held", () => {
    expect(reducedWeights(jump, emergencyStartMs(jump))?.source).toBe(1);
    expect(reducedWeights(jump, emergencyStartMs(jump) + 1)?.still).toBeGreaterThan(0);
    expect(switchMs(jump)).toBe(400);
    expect(reducedWeights(jump, 400)?.still).toBe(1);
  });

  it("cross-fades through the still under reduced motion in 900 ms", () => {
    expect(reducedWeights(jump, 50)).toEqual({ destination: 0, source: 1, still: 0 });
    expect(reducedWeights(jump, 250)).toEqual({ destination: 0, source: 0.5, still: 0.5 });
    expect(reducedWeights(jump, 650)).toEqual({ destination: 0.5, source: 0, still: 0.5 });
    expect(reducedWeights(jump, 800)).toEqual({ destination: 1, source: 0, still: 0 });
    expect(reducedWeights(jump, 900)).toBeNull();
  });

  it("holds the ship under reduced motion until 550 ms, then cross-fades it by 750", () => {
    expect(reducedShipWeights(jump, 0)).toEqual({ destination: 0, source: 1 });
    expect(reducedShipWeights(jump, 550)).toEqual({ destination: 0, source: 1 });
    expect(reducedShipWeights(jump, 650)).toEqual({ destination: 0.5, source: 0.5 });
    expect(reducedShipWeights(jump, 750)).toEqual({ destination: 1, source: 0 });
  });

  it("fits the field like a storybook background", () => {
    const phone = { height: 360, width: 779 };
    expect(canvasFit({ height: 540, width: 960 }, phone)).toEqual({ scale: 1, x: -90.5, y: -90 });
    const wide = canvasFit({ height: 540, width: 960 }, { height: 600, width: 1280 });
    expect(wide.scale).toBeCloseTo(1280 / 960);
    expect(wide.x).toBeCloseTo(0);
  });

  it("locates every named frame in Art's sheets", () => {
    const field = sheet("quantum-jump-field");
    expect(sheetFrame(field, jump.reducedMotion.still)).not.toBeNull();
    expect(sheetFrame(field, jump.emergency.still)).not.toBeNull();
    expect(sheetFrame(sheet(jump.warp.tunnel), "t3")).not.toBeNull();
  });
});

it.each(["ready after animation", "watchdog", "ready during animation", "disposed"] as const)(
  "ends the reduced-motion cross-fade on time and respects arrival %s",
  (result) => {
    let render: FrameRequestCallback = () => {};
    const cancel = vi.fn();
    const remove = vi.fn();
    const paints: { alpha: number; url: string }[] = [];
    const context = {
      arc: vi.fn(),
      beginPath: vi.fn(),
      clearRect: vi.fn(),
      clip: vi.fn(),
      drawImage: ({ src }: HTMLImageElement) =>
        paints.push({ alpha: context.globalAlpha, url: src }),
      globalAlpha: 1,
      rect: vi.fn(),
      restore: vi.fn(),
      save: vi.fn(),
      setTransform: vi.fn(),
      stroke: vi.fn(),
    };
    const canvas = {
      getContext: () => context,
      remove,
      setAttribute: vi.fn(),
      style: { backgroundColor: "" },
      width: 0,
    };
    const view = { devicePixelRatio: 1, getComputedStyle: () => ({ getPropertyValue: () => "" }) };
    const ownerDocument = {
      createElement: (tag: string) =>
        tag === "img"
          ? { complete: true, decode: () => Promise.resolve(), naturalWidth: 1, src: "" }
          : canvas,
      defaultView: view,
      hidden: false,
    };
    const host = {
      append: vi.fn(),
      clientHeight: 160,
      clientWidth: 320,
      ownerDocument,
    } as unknown as HTMLElement;
    vi.stubGlobal("document", ownerDocument);
    vi.stubGlobal("window", view);
    vi.stubGlobal("cancelAnimationFrame", cancel);
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      render = callback;
      return 1;
    });
    try {
      const overlay = createJumpOverlay(() => 0, host, {
        field: sheet("quantum-jump-field"),
        jump,
        tunnel: sheet("quantum-jump-tunnel"),
      });
      const onSwitch = vi.fn();
      const onDone = vi.fn();
      const arrivalReady = vi.fn(() => false);
      const source = { center: { x: 160, y: 80 }, heading: null };
      const cover = switchMs(jump);
      const finish = jump.reducedMotion.durationMs;
      overlay.play({
        arrivalReady,
        destination: () => source,
        emergency: false,
        onCover: vi.fn(),
        onDone,
        onSwitch,
        reducedMotion: true,
        source,
      });
      render(cover);
      expect(onSwitch).not.toHaveBeenCalled();
      expect(canvas.style.backgroundColor).toBe(COLOURS.baseField);
      const still = sheet("quantum-jump-field").url;
      expect(paints).toContainEqual({ alpha: 1, url: still });
      render(cover + 16);
      expect(onSwitch).toHaveBeenCalledOnce();
      paints.length = 0;
      if (result === "ready during animation") {
        arrivalReady.mockReturnValue(true);
      }
      render(700);
      expect(canvas.style.backgroundColor).toBe(
        result === "ready during animation" ? "" : COLOURS.baseField,
      );
      const revealing = reducedWeights(jump, 700)!.still;
      expect(paints).toEqual([
        { alpha: result === "ready during animation" ? revealing : 1, url: still },
      ]);
      render(finish - 1);
      expect(overlay.active()).toBe(true);
      render(finish);
      if (result !== "ready during animation") {
        expect(overlay.active()).toBe(true);
        expect(canvas.width).toBe(320);
        expect(canvas.style.backgroundColor).toBe(COLOURS.baseField);
        expect(onDone).not.toHaveBeenCalled();
        paints.length = 0;
        const late = cover + 2499;
        render(late);
        expect(paints).toContainEqual({ alpha: 1, url: still });
        if (result === "disposed") {
          overlay.dispose();
        } else {
          if (result !== "watchdog") {
            arrivalReady.mockReturnValue(true);
          }
          const reveal = late + (result === "watchdog" ? 1 : 0);
          render(reveal);
          expect(canvas.style.backgroundColor).toBe("");
          expect(overlay.active()).toBe(true);
          const reopenAt = 550;
          render(reveal + finish - reopenAt - 1);
          expect(overlay.active()).toBe(true);
          render(reveal + finish - reopenAt);
        }
      }
      expect(overlay.active()).toBe(false);
      expect(remove).toHaveBeenCalledOnce();
      expect(onSwitch).toHaveBeenCalledOnce();
      expect(onDone).toHaveBeenCalledTimes(result === "disposed" ? 0 : 1);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
