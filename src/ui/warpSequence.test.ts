import { expect, it, vi } from "vitest";

import authored from "../../public/art/quantum-jump.json";
import title from "../../public/art/title-screen.json";
import { readQuantumJump } from "../art/index.ts";
import { COVER_MS, JUMP_MIN_MS, TELEPORT_FLASH_RADIUS } from "./cinematicWarp.ts";
import { createJumpOverlay } from "./jumpOverlay.ts";
import { COLOURS, START_SCREEN } from "./layout/index.ts";
import {
  WARP_APEX_MS,
  WARP_COVER_MS,
  WARP_DURATION_MS,
  WARP_REOPEN_MS,
  WARP_RETURN_MS,
  warpFrameAt,
} from "./warpSequence.ts";

it("keeps the camera beats and masks the turn and transaction with the iris", () => {
  expect(warpFrameAt(380)).toMatchObject({ iris: null, zoom: 0.5 });
  expect(warpFrameAt(1050)).toMatchObject({ iris: { phase: "close" }, zoom: 1 });
  expect(warpFrameAt(1199)).toMatchObject({
    heading: "source",
    iris: { phase: "covered" },
    shipAlpha: 0,
  });
  expect(warpFrameAt(1200)).toMatchObject({
    heading: "warp",
    iris: { phase: "covered" },
    shipAlpha: 0,
  });
  expect(warpFrameAt(1235).iris?.phase).toBe("open");
  expect(warpFrameAt(1350)).toMatchObject({ distortion: 0, iris: null, zoom: 1 });
  expect(warpFrameAt(1740).distortion).toBe(0.5);
  expect(warpFrameAt(2149)).toMatchObject({ distortion: 1, iris: null });
  expect(warpFrameAt(2150).iris).toEqual({ phase: "close", progress: 0 });
  const closeUp = [2130, 2149, 2150, 2170, 2199, WARP_APEX_MS].map((ms) => warpFrameAt(ms).zoom);
  for (const [index, zoom] of closeUp.slice(1).entries()) {
    expect(zoom).toBeGreaterThan(closeUp[index]!);
  }
  expect(warpFrameAt(WARP_APEX_MS)).toMatchObject({
    iris: { phase: "covered" },
    shipAlpha: 0,
    zoom: 2,
  });
  expect(warpFrameAt(WARP_REOPEN_MS)).toMatchObject({
    heading: "arrival",
    iris: { phase: "open" },
    push: 1,
    zoom: 2,
  });
  expect(warpFrameAt(WARP_RETURN_MS)).toMatchObject({ iris: null, push: 1, zoom: 2 });
  expect(warpFrameAt(WARP_RETURN_MS + 350)).toMatchObject({
    distortion: 0.5,
    push: 0.5,
    zoom: 1.5,
  });
  expect(warpFrameAt(WARP_DURATION_MS)).toMatchObject({ distortion: 0, push: 0, zoom: 1 });
});

it.each([true, false])(
  "uses the authored iris and covers the switch even when tunnel art is unavailable (%s)",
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
    const fieldContext = { ...context, drawImage: vi.fn(), fillRect: vi.fn() };
    const shipContext = { ...context, drawImage: vi.fn(), fillRect: vi.fn() };
    const tunnelContext = { ...context, drawImage: vi.fn(), fillRect: vi.fn() };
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
        getContext() {
          if (this.className === "ada-jump-ship") {
            return shipContext;
          }
          if (this.className === "ada-jump-tunnel-art") {
            return tunnelContext;
          }
          return this.className === "ada-jump-field" ? fieldContext : context;
        },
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
        glow: sheet,
        jump,
        star: sheet,
        tunnel,
      });
      overlay.setPaint({
        poses: new Map(),
        scheme: "classic",
        sprites: Array.from({ length: 64 }, (_, heading) => `ship-${heading}`),
      });
      const source = { center: { x: 360, y: 180 }, heading: 1, specks: [] };
      const arrivalReady = vi.fn(() => false);
      const onSwitch = vi.fn();
      const onView = vi.fn<(zoom: number, distortion: number) => void>();
      const onDone = vi.fn();
      const play = {
        destination: () => ({ ...source, heading: 2 }),
        emergency: false,
        onCover: vi.fn(),
        onDone,
        onSwitch,
        onView,
        reducedMotion: false,
        source,
      };
      const verifyFullCover = (frame: number, surface = context) => {
        expect(context.clip).not.toHaveBeenCalled();
        if (tunnelReady) {
          expect(surface.drawImage).toHaveBeenCalledOnce();
          expect(surface.drawImage.mock.lastCall?.[0]).toMatchObject({ src: "tunnel" });
          expect(surface.drawImage.mock.lastCall?.[2]).toBe(frame * tunnel.frameHeight);
        } else {
          expect(surface.drawImage).not.toHaveBeenCalled();
          expect(surface.fillStyle).toBe(COLOURS.baseField);
          expect(surface.fillRect).toHaveBeenCalledWith(0, 0, 720, 360);
        }
      };
      const resetPaint = () => {
        fieldContext.fillRect.mockClear();
        shipContext.drawImage.mockClear();
        context.drawImage.mockClear();
        context.fillRect.mockClear();
        context.clip.mockClear();
        tunnelContext.drawImage.mockClear();
        tunnelContext.fillRect.mockClear();
      };

      overlay.play({ ...play, arrivalReady });
      render(1100);
      expect(context.clip).toHaveBeenCalledExactlyOnceWith("evenodd");
      expect(context.stroke).toHaveBeenCalledTimes(2);
      resetPaint();
      // Skip the entire ignition plateau. Paint one closed iris before the changed heading.
      render(1400);
      verifyFullCover(4);
      expect(onSwitch).not.toHaveBeenCalled();
      resetPaint();
      render(2149);
      expect(canvas.before).toHaveBeenCalledOnce();
      const [tintLayer, hullLayer] = canvas.before.mock.calls[0]! as [typeof canvas, typeof canvas];
      expect(tintLayer).toMatchObject({
        className: "ada-jump-field",
        hidden: false,
        style: { filter: "", pointerEvents: "none" },
        width: 720,
      });
      expect(hullLayer).toMatchObject({
        className: "ada-jump-ship",
        hidden: false,
        style: { filter: "url(#route-warp-bend)", pointerEvents: "none" },
        width: 720,
      });
      expect(canvas.style).toMatchObject({ filter: "", pointerEvents: "auto" });
      expect(fieldContext.fillRect).toHaveBeenCalledExactlyOnceWith(0, 0, 720, 360);
      expect(shipContext.drawImage).toHaveBeenCalledOnce();
      expect(context.drawImage.mock.calls.map(([image]) => image.src)).toContain(
        `ship-${title.ship.frame}`,
      );
      const beforeIris = shipContext.drawImage.mock.lastCall?.at(-1) as number;
      expect(beforeIris).toBeLessThan(START_SCREEN.ship.size);
      resetPaint();
      render(2170);
      const closingHull = shipContext.drawImage.mock.lastCall;
      expect(closingHull?.at(-1)).toBeGreaterThan(beforeIris);
      expect(closingHull?.at(-1)).toBeLessThan(START_SCREEN.ship.size);
      const [cover] = canvas.before.mock.calls[1]! as [typeof canvas];
      expect(cover).toMatchObject({
        className: "ada-jump-tunnel",
        hidden: false,
        style: { backgroundColor: COLOURS.baseField, pointerEvents: "none" },
      });
      const [texture] = cover.append.mock.calls[0]! as [typeof canvas];
      expect(texture).toMatchObject({
        className: "ada-jump-tunnel-art",
        style: { filter: "url(#route-warp-bend)", pointerEvents: "none" },
        width: 720,
      });
      expect(cover.style.clipPath).toMatch(/^path\(evenodd, "M0 0H720V360H0Z/);
      expect(context.clip).not.toHaveBeenCalled();
      resetPaint();
      render(WARP_APEX_MS);
      expect(cover.style.clipPath).toBe("");
      expect(hullLayer.hidden).toBe(true);
      expect(tintLayer.hidden).toBe(true);
      expect(shipContext.drawImage).not.toHaveBeenCalled();
      verifyFullCover(3, tunnelContext);
      expect(onSwitch).not.toHaveBeenCalled();
      render(WARP_APEX_MS + 16);
      expect(onSwitch).toHaveBeenCalledOnce();
      resetPaint();
      render(WARP_REOPEN_MS);
      verifyFullCover(4, tunnelContext);
      expect(canvas.width).toBe(720);
      expect(canvas.style.backgroundColor).toBe("");
      expect(cover.hidden).toBe(false);
      expect(cover.style.clipPath).toBe("");
      const firstHeldBend = onView.mock.lastCall![1];
      resetPaint();
      render(WARP_DURATION_MS + 1000);
      verifyFullCover(4, tunnelContext);
      expect(cover.hidden).toBe(false);
      expect(cover.style.clipPath).toBe("");
      const secondHeldBend = onView.mock.lastCall![1];
      expect(Math.abs(secondHeldBend - firstHeldBend)).toBeGreaterThan(0.05);
      expect(onDone).not.toHaveBeenCalled();

      arrivalReady.mockReturnValue(true);
      const firstArrival = WARP_DURATION_MS + 1016;
      const openTime = WARP_RETURN_MS - WARP_REOPEN_MS;
      resetPaint();
      render(firstArrival);
      expect(hullLayer.hidden).toBe(false);
      expect(canvas.before).toHaveBeenCalledTimes(2);
      expect(context.drawImage.mock.calls.map(([image]) => image.src)).toContain("ship-2");
      expect(context.clip).not.toHaveBeenCalled();
      expect(cover.style.clipPath).toBe(
        'path(evenodd, "M0 0H720V360H0ZM314 180a46 46 0 1 0 92 0a46 46 0 1 0 -92 0Z")',
      );
      expect(context.arc.mock.calls.at(-2)?.[2]).toBeGreaterThan(46);
      expect(onView.mock.lastCall![0]).toBe(2);
      expect(onView.mock.lastCall![1]).toBeCloseTo(secondHeldBend, 1);
      expect(canvas.style.backgroundColor).toBe("");
      render(firstArrival + openTime);
      expect(cover.hidden).toBe(true);
      expect(onView).toHaveBeenLastCalledWith(2, 1);
      render(firstArrival + openTime + 350);
      expect(onView).toHaveBeenLastCalledWith(1.5, 0.5);
      render(firstArrival + openTime + 699);
      expect(shipContext.drawImage.mock.lastCall?.at(-1)).toBeCloseTo(42);
      render(firstArrival + openTime + 700);
      expect(hullLayer.remove).toHaveBeenCalledOnce();
      expect(tintLayer.remove).toHaveBeenCalledOnce();
      expect(cover.remove).toHaveBeenCalledOnce();
      expect(onDone).toHaveBeenCalledOnce();
      expect(onView).toHaveBeenLastCalledWith(1, 0);

      // A coalesced frame still draws the closed iris before the switch.
      onSwitch.mockClear();
      onDone.mockClear();
      overlay.play(play);
      resetPaint();
      const skipped = WARP_DURATION_MS + 100;
      render(skipped);
      verifyFullCover(3, tunnelContext);
      const [skippedCover] = canvas.before.mock.lastCall! as [typeof canvas];
      expect(onSwitch).not.toHaveBeenCalled();
      render(skipped + 16);
      expect(onSwitch).toHaveBeenCalledOnce();
      render(skipped + WARP_COVER_MS);
      expect(canvas.style.backgroundColor).toBe("");
      expect(skippedCover.before).toHaveBeenCalledOnce();
      expect(onView.mock.lastCall![0]).toBe(2);
      expect(onView.mock.lastCall![1]).toBeGreaterThan(0.7);
      render(skipped + WARP_COVER_MS + openTime + 700);
      expect(onDone).toHaveBeenCalledOnce();

      // An Earth arrival has only the original 400 ms tunnel opening and clear.
      onDone.mockClear();
      onSwitch.mockClear();
      const onOpeningFrame = vi.fn();
      overlay.play({ ...play, earthArrival: true, onOpeningFrame });
      render(0);
      render(360);
      render(790);
      render(1050);
      expect(onOpeningFrame.mock.calls).toEqual([
        [0, 1, 1],
        [360, 1, 0.5],
        [790, 0.5, 0.75],
        [1050, 0, 1],
      ]);
      render(WARP_APEX_MS);
      render(WARP_APEX_MS + 16);
      expect(onSwitch).toHaveBeenCalledOnce();
      resetPaint();
      render(WARP_REOPEN_MS);
      expect(context.arc.mock.calls.at(-2)?.[2]).toBeGreaterThan(46);
      expect(tunnelContext.drawImage).toHaveBeenCalledTimes(tunnelReady ? 1 : 0);
      expect(tunnelContext.fillRect).toHaveBeenCalledTimes(tunnelReady ? 0 : 1);
      expect(context.drawImage).not.toHaveBeenCalled();
      expect(onView.mock.lastCall![0]).toBe(1);
      expect(onView.mock.lastCall![1]).toBeGreaterThan(0.7);
      render(WARP_REOPEN_MS + 399);
      expect(onDone).not.toHaveBeenCalled();
      render(WARP_REOPEN_MS + 400);
      expect(onDone).toHaveBeenCalledOnce();
      const titleScene = { ...source, center: { x: 378, y: 84 }, heading: null };
      for (const title of ["departure", "arrival"] as const) {
        const [from, to] = title === "departure" ? [titleScene, source] : [source, titleScene];
        onDone.mockClear();
        onSwitch.mockClear();
        onView.mockClear();
        play.onCover.mockClear();
        arrivalReady.mockReturnValue(false);
        overlay.play({ ...play, arrivalReady, destination: () => to, source: from, title });

        const corner = (centre: typeof source.center) =>
          Math.hypot(Math.max(centre.x, 720 - centre.x), Math.max(centre.y, 360 - centre.y));
        render(0);
        expect(context.arc.mock.calls.at(-3)?.[2]).toBeGreaterThan(corner(from.center));
        resetPaint();
        render(75);
        expect(context.arc.mock.calls.at(-3)?.slice(0, 2)).toEqual([from.center.x, from.center.y]);
        expect(context.arc.mock.calls.at(-3)?.[2]).toBeCloseTo((corner(from.center) + 1) / 2);
        expect(context.drawImage).toHaveBeenCalledTimes(tunnelReady ? 1 : 0);

        resetPaint();
        // A late RAF still paints the covered source before the transaction.
        render(200);
        verifyFullCover(3);
        expect(onSwitch).not.toHaveBeenCalled();
        render(216);
        expect(onSwitch).toHaveBeenCalledOnce();
        resetPaint();
        render(300);
        verifyFullCover(4);
        expect(canvas.width).toBe(720);
        expect(canvas.style.backgroundColor).toBe(COLOURS.baseField);

        resetPaint();
        arrivalReady.mockReturnValue(true);
        render(480);
        expect(context.arc.mock.calls.at(-3)?.slice(0, 3)).toEqual([to.center.x, to.center.y, 0]);
        expect(context.drawImage).toHaveBeenCalledTimes(tunnelReady ? 1 : 0);
        expect(canvas.style.backgroundColor).toBe("");
        render(680);
        expect(context.arc.mock.calls.at(-3)?.[2]).toBeCloseTo((corner(to.center) + 1) / 2);
        render(879);
        expect(context.arc.mock.calls.at(-3)?.[2]).toBeGreaterThan(corner(to.center));
        expect(onDone).not.toHaveBeenCalled();
        render(880);
        expect(onDone).toHaveBeenCalledOnce();
        expect(play.onCover).not.toHaveBeenCalled();
        expect(
          onView.mock.calls.every(([zoom, distortion]) => zoom === 1 && distortion === 0),
        ).toBe(true);
      }

      onSwitch.mockClear();
      onDone.mockClear();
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
      onView.mockClear();
      arrivalReady.mockReturnValue(false);
      const destination = vi.fn(play.destination);
      expect(context.fill).not.toHaveBeenCalled();
      overlay.play({ ...play, arrivalReady, cinematic: true, destination });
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
      expect(onView.mock.calls.every(([zoom]) => zoom === 1)).toBe(true);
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
      expect(onView).not.toHaveBeenCalled();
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
        cinematic: true,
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
          cinematic: true,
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
        cinematic: true,
        destination: () => ({ center: { x: 120, y: 80 }, heading: 52, size: 42, specks: [] }),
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
          cinematic: true,
          destination: () => ({ ...source, heading: null }),
          earthArrival: true,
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
      overlay.play({ ...play, cinematic: true, onPhase });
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
      overlay.play({ ...play, cinematic: true, onPhase, source: shipless });
      render(COVER_MS);
      render(readyAt);
      render(readyAt + 129);
      expect(phases()).toEqual(["swell"]);
      render(readyAt + 130);
      expect(phases()).toEqual(["swell", "jump"]);
      onPhase.mockClear();
      overlay.play({
        ...play,
        cinematic: true,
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
        overlay.play({ ...play, arrivalReady: () => ms >= loadedAt, cinematic: true, onPhase });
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
      overlay.play({ ...play, cinematic: true, onPhase });
      render(COVER_MS);
      render(COVER_MS + 16);
      render(readyAt - 1);
      expect(onSwitch).toHaveBeenCalledOnce();
      expect(phases()).toEqual(["swell"]);
      overlay.play({ ...play, cinematic: true, onPhase });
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
      overlay.play({ ...play, cinematic: true, onPhase });
      expect(phases()).toEqual([]);
      vi.stubGlobal("document", { ...document, hidden: false });

      // A cinematic arrival that never reports ready lands once its cover has held 2,500 ms.
      onDone.mockClear();
      onSwitch.mockClear();
      arrivalReady.mockClear();
      arrivalReady.mockReturnValue(false);
      const unready = vi.fn(play.destination);
      overlay.play({ ...play, arrivalReady, cinematic: true, destination: unready, onPhase });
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
