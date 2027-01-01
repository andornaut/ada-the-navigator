import { describe, expect, it, vi } from "vitest";

import { JET_PROFILE } from "../../art/tools/ship-jet-layers.ts";
import { plumePolygon } from "../../art/tools/ship-plume.ts";
import manifest from "../../public/art/manifest.json";
import data from "../../public/art/quantum-jump.json";
import jetData from "../../public/art/ship-jets.json";
import {
  AUTHORED_JET_LENGTH,
  canvasFit,
  emergencyStartMs,
  jetShapePolygons,
  jetsInFront,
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
    expect(jump.durationMs).toBe(1000);
    expect(jump.frames.map((frame) => frame.name)).toEqual([
      "space",
      "charge",
      "close",
      "tight",
      "jump",
      "open",
      "clear",
    ]);
    expect(readQuantumJump({ ...data, version: 2 })).toBeUndefined();
    expect(
      readQuantumJump({ ...data, frames: [{ ms: 0, name: "space", startMs: 0 }] }),
    ).toBeUndefined();
    expect(
      readQuantumJump({
        ...data,
        frames: [
          { ms: 10, name: "x", startMs: 0, steps: [{ iris: { radius: 4, reach: 1 }, ms: 10 }] },
        ],
      }),
    ).toBeUndefined();
    // A phase's steps fill its ms exactly, and a ship step names a pose at a positive scale.
    expect(
      readQuantumJump({ ...data, frames: [{ ms: 10, name: "x", startMs: 0, steps: [{ ms: 5 }] }] }),
    ).toBeUndefined();
    expect(
      readQuantumJump({
        ...data,
        frames: [
          {
            ms: 10,
            name: "x",
            startMs: 0,
            steps: [{ ms: 10, ship: { pose: "bank-8", scale: 0 } }],
          },
        ],
      }),
    ).toBeUndefined();
    expect(jump.frames.map((frame) => frame.steps.length)).toEqual([1, 3, 3, 2, 1, 6, 2]);
  });

  it("reads seven full-pose jet geometries without changing coast or pose scaling", () => {
    expect(jump.warp.poses.filter((pose) => pose.jets)).toHaveLength(7);
    for (const pose of jump.warp.poses) {
      if (pose.jets) {
        expect(pose.jets.frame).toBe(jump.warp.frame);
        expect(pose.jets.headings).toHaveLength(1);
        expect(pose.jets.length).toEqual({ base: 16, exponent: 2, scale: 0 });
        expect(pose.jets.headings[0]).toHaveLength(2);
        const layers = jetData.engineLevels[0]!.layers;
        // Every warp mouth draws its plume above the hull and redraws the hull in its occluders.
        expect(jetData.profile).toEqual(JET_PROFILE);
        expect(jetsInFront(pose.jets, 0)).toBe(true);
        for (const mouth of pose.jets.headings[0]!) {
          const plumes = jetShapePolygons(mouth, layers, pose.jets.length.base, 1, JET_PROFILE);
          expect(plumes.map(({ layerIndex }) => layerIndex)).toEqual(layers.map((_, i) => i));
          for (const { layerIndex, points } of plumes) {
            const expected = plumePolygon(
              JET_PROFILE,
              {
                anchor: [mouth.anchor.x, mouth.anchor.y],
                axis: [mouth.axis.x, mouth.axis.y],
                half: [mouth.half.x, mouth.half.y],
              },
              layers[layerIndex]!,
              AUTHORED_JET_LENGTH,
            ).flat();
            const actual = points.flatMap(({ x, y }) => [x, y]);
            expect(actual).toHaveLength(expected.length);
            actual.forEach((value, at) => expect(value).toBeCloseTo(expected[at]!, 12));
          }
        }
      }
    }
    // One settle-10 mouth has no nearer hull surface; its empty list still draws in front.
    const settle = jump.warp.poses.find(({ id }) => id === "settle-10")!.jets!;
    expect(settle.headings[0]!.some(({ occluders }) => occluders?.length === 0)).toBe(true);
    expect(jump.warp.poses.find(({ id }) => id === "bank-8")?.jets).toBeUndefined();
    expect(jump.warp.poses.find(({ id }) => id === "settle-5")?.jets).toBeUndefined();
  });

  it("rejects malformed, wrong-frame and multi-heading optional pose jets but supports absent geometry", () => {
    const geometry = {
      frame: data.warp.frame,
      headings: [{ index: 0, mouths: [{ anchor: [128, 128], axis: [0, 1], half: [2, 0] }] }],
      length: { base: 16, exponent: 2, scale: 0 },
      version: 1,
    };
    for (const jets of [
      null,
      { ...geometry, frame: 96 },
      { ...geometry, version: 2 },
      { ...geometry, headings: [...geometry.headings, { ...geometry.headings[0], index: 1 }] },
      {
        ...geometry,
        headings: [
          {
            index: 0,
            mouths: [{ anchor: [0, 0], axis: [0, 1], half: [2, 0], occluders: {} }],
          },
        ],
      },
    ]) {
      const value = structuredClone(data);
      Object.assign(value.warp.poses[0]!, { jets });
      expect(readQuantumJump(value)).toBeUndefined();
    }
    const legacy = structuredClone(data);
    for (const pose of legacy.warp.poses) {
      Reflect.deleteProperty(pose, "jets");
    }
    expect(readQuantumJump(legacy)).toBeDefined();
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

  it("reads the warp's nine poses", () => {
    const { warp } = jump;
    expect(warp.heading).toBe(48);
    expect(warp.tunnel).toBe("quantum-jump-tunnel");
    expect(warp.poses.map((pose) => pose.id)).toEqual([
      "bank-8",
      "bank-16",
      "bank-24",
      "bank-30",
      "stretch-30",
      "settle-24",
      "settle-16",
      "settle-10",
      "settle-5",
    ]);
    // Every pose names the same paints.
    const [first, second] = data.warp.poses;
    const uneven = { ...data.warp, poses: [first, { ...second, paths: { classic: "/x.svg" } }] };
    expect(readQuantumJump({ ...data, warp: uneven })).toBeUndefined();
  });

  it("locates every named frame in Art's sheets", () => {
    const field = sheet("quantum-jump-field");
    const glow = sheet("quantum-jump-glow");
    const tunnel = sheet(jump.warp.tunnel);
    const poses = new Set(jump.warp.poses.map((pose) => pose.id));
    for (const frame of jump.frames) {
      for (const step of frame.steps) {
        if (step.tunnel) {
          expect(sheetFrame(tunnel, step.tunnel), frame.name).not.toBeNull();
        }
        if (step.glow) {
          expect(sheetFrame(glow, step.glow), frame.name).not.toBeNull();
        }
        if (step.ship && step.ship.pose !== "sprite") {
          expect(poses.has(step.ship.pose), frame.name).toBe(true);
        }
      }
    }
    expect(sheetFrame(glow, "emergency")).toEqual({ height: 112, width: 112, x: 336, y: 0 });
    expect(sheetFrame(field, jump.reducedMotion.still)).not.toBeNull();
    expect(sheetFrame(field, jump.emergency.still)).not.toBeNull();
    expect(sheetFrame(sheet("quantum-jump-star"), "jump")).not.toBeNull();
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
