import { expect, it, vi } from "vitest";

import authored from "../../public/art/quantum-jump.json";
import { readQuantumJump } from "../art/index.ts";
import { COVER_MS, JUMP_MIN_MS, TELEPORT_FLASH_RADIUS } from "./cinematicWarp.ts";
import { createJumpOverlay } from "./jumpOverlay.ts";
import { COLOURS } from "./layout/index.ts";

it.each([true, false])(
  "covers the switch, draws the hull at each flash and falls back without canvas curves (%s)",
  (tunnelReady) => {
    const context = {
      arc: vi.fn(),
      beginPath: vi.fn(),
      clearRect: vi.fn(),
      clip: vi.fn(),
      closePath: vi.fn(),
      createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
      drawImage: vi.fn(),
      fill: vi.fn(),
      fillRect: vi.fn(),
      fillStyle: "",
      lineTo: vi.fn(),
      moveTo: vi.fn(),
      quadraticCurveTo: tunnelReady ? vi.fn() : undefined,
      rect: vi.fn(),
      restore: vi.fn(),
      rotate: vi.fn(),
      save: vi.fn(),
      setTransform: vi.fn(),
      stroke: vi.fn(),
      translate: vi.fn(),
    };
    const canvas = {
      append: vi.fn(),
      before: vi.fn(),
      className: "",
      getContext: () => context,
      hidden: false,
      remove: vi.fn(),
      setAttribute: vi.fn(),
      style: { backgroundColor: "", clipPath: "", filter: "", pointerEvents: "", transform: "" },
      width: 0,
    };
    const makeCanvas = vi
      .fn(() => ({
        ...canvas,
        append: vi.fn(),
        before: vi.fn(),
        getContext: () => context,
        remove: vi.fn(),
        style: { ...canvas.style, filter: "", pointerEvents: "" },
      }))
      .mockReturnValueOnce(canvas);
    const titleHull = { replaceWith: vi.fn() };
    const titleSlot = { replaceWith: vi.fn() };
    const titleParts = vi.fn(() => [titleHull]);
    const host = {
      append: vi.fn(),
      clientHeight: 360,
      clientWidth: 720,
      closest: () => ({ querySelector: () => ({ querySelectorAll: titleParts }) }),
      ownerDocument: { defaultView: null },
    };
    let render: FrameRequestCallback = () => {};
    class FakeImage {
      src = "";
      get complete() {
        return this.src !== "tunnel" || tunnelReady;
      }
      naturalWidth = 96;
      decode() {
        return Promise.resolve();
      }
    }
    vi.stubGlobal("document", {
      createComment: () => titleSlot,
      createElement: (tag: string) => (tag === "img" ? new FakeImage() : makeCanvas()),
      hidden: false,
    });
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
      const tunnel = {
        frameHeight: 540,
        frameWidth: 960,
        frames: { t0: 0, t1: 1, t2: 2, t3: 3, t4: 4, t5: 5 },
        height: 3780,
        url: "tunnel",
        width: 960,
      };
      const overlay = createJumpOverlay(() => 0, host as unknown as HTMLElement, {
        current: { ...sheet, frames: { t0: 0 }, url: "current" },
        field: { ...sheet, frames: { still: 0 }, url: "field" },
        jump,
        tunnel,
      });
      overlay.setPaint({
        scheme: "classic",
        sprites: Array.from({ length: 64 }, (_, heading) => `ship-${heading}`),
      });
      const source = { center: { x: 360, y: 180 }, heading: 1 };
      const arrivalReady = vi.fn(() => false);
      const onSwitch = vi.fn();
      const onDone = vi.fn();
      const play = {
        destination: () => ({ ...source, heading: 2 }),
        emergency: false,
        onCover: vi.fn(),
        onDone,
        onSwitch,
        reducedMotion: false,
        source,
      };
      const resetPaint = () => {
        context.drawImage.mockClear();
        context.fillRect.mockClear();
        context.clip.mockClear();
      };

      const titleScene = { ...source, center: { x: 378, y: 84 }, heading: null };
      overlay.play({
        ...play,
        destination: () => source,
        reducedMotion: true,
        source: titleScene,
        title: "departure",
      });
      resetPaint();
      render(400);
      expect(onSwitch).not.toHaveBeenCalled();
      expect(canvas.style.backgroundColor).toBe(COLOURS.baseField);
      render(416);
      expect(onSwitch).toHaveBeenCalledOnce();
      render(650);
      expect(context.clip).not.toHaveBeenCalled();
      expect(context.drawImage.mock.calls.map(([image]) => image.src)).toEqual([
        "field",
        "field",
        "field",
      ]);
      expect(play.onCover).not.toHaveBeenCalled();
      render(900);
      expect(onDone).toHaveBeenCalledOnce();

      // The hidden transaction admits the real draw. Keep the displayed heading until the pulse.
      onDone.mockClear();
      onSwitch.mockClear();
      arrivalReady.mockReturnValue(false);
      const destination = vi.fn(play.destination);
      expect(context.fill).not.toHaveBeenCalled();
      overlay.play({ ...play, arrivalReady, destination });
      render(0);
      render(833);
      expect(onSwitch).not.toHaveBeenCalled();
      render(849);
      expect(onSwitch).toHaveBeenCalledOnce();
      const expectHullAtFlightCentre = () => {
        const hull = context.drawImage.mock.calls
          .slice()
          .reverse()
          .find((call) => call.length === 5);
        expect(hull).toBeDefined();
        const [, x, y, w, h] = hull!;
        expect([Number(x) + Number(w) / 2, Number(y) + Number(h) / 2]).toEqual([360, 180]);
      };
      resetPaint();
      render(1900);
      if (tunnelReady) {
        expect(context.quadraticCurveTo).toHaveBeenCalled();
        expect(context.drawImage.mock.calls.some(([image]) => image.src === "current")).toBe(false);
      } else {
        expect(context.drawImage.mock.calls.some(([image]) => image.src === "current")).toBe(true);
      }
      expectHullAtFlightCentre();
      expect(destination).not.toHaveBeenCalled();
      arrivalReady.mockReturnValue(true);
      render(2000);
      render(2130);
      expect(destination).toHaveBeenCalledOnce();
      render(2330);
      expect(destination).toHaveBeenCalledOnce();
      render(2460);
      resetPaint();
      render(2800);
      expectHullAtFlightCentre();
      canvas.remove.mockClear();
      render(2460 + COVER_MS);
      expect(onDone).toHaveBeenCalledOnce();
      // The warp's ship stays until the frame in which the scene draws its own.
      expect(overlay.active()).toBe(false);
      expect(canvas.remove).not.toHaveBeenCalled();
      render(2460 + COVER_MS + 17);
      expect(canvas.remove).toHaveBeenCalledOnce();
      expect(destination).toHaveBeenCalledOnce();

      onSwitch.mockClear();
      onDone.mockClear();
      const readyAt = JUMP_MIN_MS - 130;
      const burstAt = readyAt + 130;
      const revealAt = burstAt + 130;
      overlay.play({
        ...play,
        destination: () => ({ ...titleScene, heading: 52 }),
        source: { ...source, heading: null },
        title: "arrival",
      });
      render(COVER_MS);
      expect(onSwitch).not.toHaveBeenCalled();
      render(readyAt);
      expect(onSwitch).toHaveBeenCalledOnce();
      expect(titleHull.replaceWith).not.toHaveBeenCalled();
      render(burstAt);
      expect(titleHull.replaceWith).toHaveBeenCalledExactlyOnceWith(titleSlot);
      const returnTitleLayer = host.append.mock.lastCall?.[0] as typeof canvas;
      expect(returnTitleLayer).toMatchObject({ className: "ada-warp-title-hull" });
      expect(returnTitleLayer.style.transform).toContain("scale(0.15)");
      render(revealAt + COVER_MS / 2);
      expect(returnTitleLayer.style.transform).toContain("scale(0.575)");
      render(revealAt + COVER_MS);
      expect(titleSlot.replaceWith).toHaveBeenCalledExactlyOnceWith(titleHull);
      expect(onDone).toHaveBeenCalledOnce();

      // Each visible endpoint flashes, even when the restored ship shares the title anchor.
      for (const target of [
        source,
        { ...source, center: titleScene.center },
        { ...source, heading: null },
      ]) {
        onDone.mockClear();
        overlay.play({
          ...play,
          destination: () => target,
          source: titleScene,
          title: "departure",
        });
        const localFlashes = () =>
          context.createRadialGradient.mock.calls.filter((call) => call.at(2) === 0);
        render(0);
        context.createRadialGradient.mockClear();
        render(150);
        expect(localFlashes()).toHaveLength(0);
        render(COVER_MS);
        render(readyAt);
        resetPaint();
        context.createRadialGradient.mockClear();
        render(readyAt + 130);
        const { x, y } = titleScene.center;
        expect(localFlashes()).toEqual([[x, y, 0, x, y, TELEPORT_FLASH_RADIUS]]);
        const hullDraws = () => context.drawImage.mock.calls.filter((call) => call.length === 5);
        expect(hullDraws()).toHaveLength(0);
        resetPaint();
        render(readyAt + 200);
        expect(hullDraws()).toHaveLength(0);
        resetPaint();
        context.createRadialGradient.mockClear();
        render(readyAt + 330);
        if (target.heading !== null) {
          const { x, y } = target.center;
          expect(localFlashes()).toEqual([[x, y, 0, x, y, TELEPORT_FLASH_RADIUS]]);
          expect(hullDraws().map((call) => call.slice(1))).toEqual([[x - 21, y - 21, 42, 42]]);
        } else {
          expect(localFlashes()).toHaveLength(0);
          expect(hullDraws()).toHaveLength(0);
          expect(context.clip).toHaveBeenCalledWith("evenodd");
        }
        render(readyAt + (target.heading === null ? 260 : 460) + COVER_MS);
        expect(onDone).toHaveBeenCalledOnce();
      }

      onSwitch.mockClear();
      overlay.play({
        ...play,
        destination: () => ({ center: { x: 120, y: 80 }, heading: 52, size: 42 }),
      });
      render(COVER_MS);
      render(readyAt);
      expect(onSwitch).toHaveBeenCalledOnce();

      const expectThinRing = (radius: number) => {
        const gradient = context.createRadialGradient.mock.results.at(-1)!.value;
        for (const edge of [-0.75, 0.75]) {
          expect(gradient.addColorStop).toHaveBeenCalledWith(
            expect.closeTo(0.8 + edge / radius, 6),
            expect.any(String),
          );
        }
      };
      render(readyAt + 65);
      expect(context.createRadialGradient).toHaveBeenLastCalledWith(
        360,
        180,
        0,
        360,
        180,
        expect.closeTo(52.5),
      );

      expectThinRing(52.5);

      // Miss both peaks twice. The renderer still shows departure, then arrival, under full cover.
      resetPaint();
      context.createRadialGradient.mockClear();
      render(readyAt + 1000);
      expect(context.createRadialGradient).toHaveBeenLastCalledWith(
        360,
        180,
        0,
        360,
        180,
        TELEPORT_FLASH_RADIUS,
      );
      expectThinRing(105);
      expect(context.drawImage.mock.calls.some((call) => call.length === 5)).toBe(false);
      expect(context.clip).not.toHaveBeenCalled();

      render(readyAt + 1065);
      expect(context.createRadialGradient).toHaveBeenLastCalledWith(
        360,
        180,
        0,
        360,
        180,
        expect.closeTo(52.5),
      );

      resetPaint();
      context.createRadialGradient.mockClear();
      render(readyAt + 2000);
      expect(context.createRadialGradient).toHaveBeenLastCalledWith(
        120,
        80,
        0,
        120,
        80,
        TELEPORT_FLASH_RADIUS,
      );
      const hullDraw = context.drawImage.mock.calls.find((call) => call.length === 5);
      expect(hullDraw?.slice(1)).toEqual([99, 59, 42, 42]);
      expect(context.clip).not.toHaveBeenCalled();

      // The chart and shield escape depart from different pivots and share the Earth reveal.
      for (const center of [{ x: 120, y: 80 }, source.center]) {
        onDone.mockClear();
        overlay.play({
          ...play,
          destination: () => ({ ...source, heading: null }),
          source: { ...source, center },
        });
        render(COVER_MS);
        render(readyAt);
        const skippedPeak = readyAt + 500;
        resetPaint();
        render(skippedPeak);
        expect(context.createRadialGradient).toHaveBeenLastCalledWith(
          center.x,
          center.y,
          0,
          center.x,
          center.y,
          TELEPORT_FLASH_RADIUS,
        );
        expect(context.drawImage.mock.calls.some((call) => call.length === 5)).toBe(false);
        resetPaint();
        render(skippedPeak + 130);
        expect(context.clip).not.toHaveBeenCalled();
        context.createRadialGradient.mockClear();
        render(skippedPeak + 131);
        expect(context.clip).toHaveBeenCalledWith("evenodd");
        render(skippedPeak + 200);
        expect(context.createRadialGradient.mock.calls).not.toContainEqual([
          360,
          180,
          0,
          360,
          180,
          TELEPORT_FLASH_RADIUS,
        ]);
        expect(context.drawImage.mock.calls.some((call) => call.length === 5)).toBe(false);
        render(skippedPeak + 130 + COVER_MS);
        expect(onDone).toHaveBeenCalledOnce();
      }

      // A same-pivot local transfer still brings the hull back at the second flash.
      const onPhase = vi.fn<(phase: string) => void>();
      const phases = () => onPhase.mock.calls.flat();
      overlay.play({ ...play, onPhase });
      expect(phases()).toEqual(["swell"]);
      render(COVER_MS);
      render(readyAt);
      render(readyAt + 129);
      expect(phases()).toEqual(["swell"]);
      resetPaint();
      // The jump meets the departure flash's peak.
      render(readyAt + 130);
      expect(phases()).toEqual(["swell", "jump"]);
      render(readyAt + 199);
      render(readyAt + 210);
      expect(context.drawImage.mock.calls.some((call) => call.length === 5)).toBe(false);
      resetPaint();
      render(readyAt + 330);
      expectHullAtFlightCentre();
      expect(context.createRadialGradient).toHaveBeenLastCalledWith(
        360,
        180,
        0,
        360,
        180,
        TELEPORT_FLASH_RADIUS,
      );
      render(readyAt + 330 + 130 + COVER_MS);
      // A jump that ends lets its sound ring.
      expect(phases()).toEqual(["swell", "jump"]);

      // Without a departure flash the jump meets the arrival flash, or else the reveal.
      const shipless = { ...source, heading: null };
      onPhase.mockClear();
      overlay.play({ ...play, onPhase, source: shipless });
      render(COVER_MS);
      render(readyAt);
      render(readyAt + 129);
      expect(phases()).toEqual(["swell"]);
      render(readyAt + 130);
      expect(phases()).toEqual(["swell", "jump"]);
      onPhase.mockClear();
      overlay.play({
        ...play,
        destination: () => shipless,
        onPhase,
        source: shipless,
      });
      expect(phases()).toEqual(["cancel", "swell"]);
      render(COVER_MS);
      expect(phases()).toEqual(["cancel", "swell"]);
      // The reveal is the jump, so it waits for the time a flash would peak.
      render(readyAt);
      render(JUMP_MIN_MS - 1);
      expect(phases()).toEqual(["cancel", "swell"]);
      render(JUMP_MIN_MS);
      expect(phases()).toEqual(["cancel", "swell", "jump"]);
      render(JUMP_MIN_MS + 400);
      expect(phases()).toEqual(["cancel", "swell", "jump"]);

      // Reduced motion jumps at its still, before a slow destination.
      onPhase.mockClear();
      overlay.play({ ...play, arrivalReady: () => false, onPhase, reducedMotion: true });
      render(399);
      expect(phases()).toEqual(["cancel", "swell"]);
      render(400);
      expect(phases()).toEqual(["cancel", "swell", "jump"]);
      render(416);
      expect(phases()).toEqual(["cancel", "swell", "jump"]);
      onPhase.mockClear();
      // A frame that skips to the end still sounds the jump.
      overlay.play({ ...play, onPhase, reducedMotion: true });
      render(5000);
      expect(phases()).toEqual(["cancel", "swell", "jump"]);

      // Frame by frame, a destination that is ready at once waits for the swell, and one that takes
      // longer to load than that waits for nothing more.
      const jumpAt = (loadedAt: number) => {
        onPhase.mockClear();
        onDone.mockClear();
        let ms = 0;
        overlay.play({ ...play, arrivalReady: () => ms >= loadedAt, onPhase });
        for (; !phases().includes("jump"); ms += 16) {
          expect(ms).toBeLessThan(5000);
          render(ms);
        }
        const sounded = ms - 16;
        for (; !onDone.mock.calls.length; ms += 16) {
          render(ms);
        }
        return [sounded, ms - 16 - sounded];
      };
      const [quick, quickEnd] = jumpAt(0);
      expect(quick).toBeGreaterThanOrEqual(JUMP_MIN_MS);
      expect(quick).toBeLessThan(JUMP_MIN_MS + 32);
      const [slow, slowEnd] = jumpAt(1600);
      expect(slow).toBeGreaterThanOrEqual(1600 + 130);
      expect(slow).toBeLessThan(1600 + 130 + 32);
      expect(slowEnd).toBe(quickEnd);

      // A jump replaced while it holds is cancelled, and its hold does not carry over.
      onPhase.mockClear();
      onDone.mockClear();
      onSwitch.mockClear();
      overlay.play({ ...play, onPhase });
      render(COVER_MS);
      render(COVER_MS + 16);
      render(readyAt - 1);
      expect(onSwitch).toHaveBeenCalledOnce();
      expect(phases()).toEqual(["swell"]);
      overlay.play({ ...play, onPhase });
      expect(phases()).toEqual(["swell", "cancel", "swell"]);
      expect(onDone).not.toHaveBeenCalled();
      render(COVER_MS);
      render(readyAt);
      render(readyAt + 130);
      render(readyAt + 330);
      render(readyAt + 460 + COVER_MS);
      expect(onDone).toHaveBeenCalledOnce();
      expect(phases()).toEqual(["swell", "cancel", "swell", "jump"]);

      onPhase.mockClear();
      vi.stubGlobal("document", { ...document, hidden: true });
      overlay.play({ ...play, onPhase });
      expect(phases()).toEqual([]);
      vi.stubGlobal("document", { ...document, hidden: false });

      // A cinematic arrival that never reports ready lands once its cover has held 2,500 ms.
      onDone.mockClear();
      onSwitch.mockClear();
      arrivalReady.mockClear();
      arrivalReady.mockReturnValue(false);
      const unready = vi.fn(play.destination);
      overlay.play({ ...play, arrivalReady, destination: unready, onPhase });
      render(0);
      render(COVER_MS);
      render(readyAt);
      expect(onSwitch).toHaveBeenCalledOnce();
      render(COVER_MS + 2499);
      expect(unready).not.toHaveBeenCalled();
      // The swell holds for it.
      expect(phases()).toEqual(["swell"]);
      const landedAt = readyAt + 2500;
      render(landedAt);
      expect(unready).toHaveBeenCalledOnce();
      render(landedAt + 130);
      render(landedAt + 330);
      render(landedAt + 460);
      expect(onDone).not.toHaveBeenCalled();
      render(landedAt + 460 + COVER_MS);
      expect(onDone).toHaveBeenCalledOnce();
      expect(arrivalReady).toHaveReturnedWith(false);
      expect(arrivalReady).not.toHaveReturnedWith(true);
      overlay.dispose();
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
