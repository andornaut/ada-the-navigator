import { describe, expect, it, vi } from "vitest";

import { createFpsCounter, FPS_IDLE_TEXT } from "../ui/fpsCounter.ts";
import {
  createFrameDemand,
  type FrameView,
  idleFrame,
  type LoopState,
  SETTLE_FRAMES,
  WAKE_WINDOW_EVENTS,
  wakeOn,
} from "./frameDemand.ts";

class PageDocument extends EventTarget {
  visibilityState: DocumentVisibilityState = "visible";
}

class PageWindow extends EventTarget {
  readonly frames = new Map<number, FrameRequestCallback>();
  private next = 0;
  requestAnimationFrame(callback: FrameRequestCallback): number {
    this.frames.set(++this.next, callback);
    return this.next;
  }
  cancelAnimationFrame(handle: number): void {
    this.frames.delete(handle);
  }
  /** Runs the animation frames requested so far. */
  animate(): void {
    const due = [...this.frames];
    this.frames.clear();
    for (const [, callback] of due) {
      callback(0);
    }
  }
}

function fixture() {
  const document = new PageDocument();
  const window = new PageWindow();
  const loop = {
    running: true,
    sleep: vi.fn(() => {
      loop.running = false;
    }),
    wake: vi.fn(() => {
      loop.running = true;
    }),
  };
  const readout = vi.fn<(state: LoopState) => void>();
  const demand = createFrameDemand({ document, window }, readout, loop);
  const settle = () => {
    for (let index = 0; index < SETTLE_FRAMES; index++) {
      demand.frame(true);
    }
  };
  return { demand, document, loop, readout, settle, window };
}

class Emitter {
  private readonly listeners = new Map<string, Set<() => void>>();
  on(event: string, listener: () => void): void {
    this.listeners.set(event, (this.listeners.get(event) ?? new Set()).add(listener));
  }
  off(event: string, listener: () => void): void {
    this.listeners.get(event)?.delete(listener);
  }
  emit(event: string): void {
    for (const listener of this.listeners.get(event) ?? []) {
      listener();
    }
  }
}

const STILL: FrameView = {
  covered: false,
  docked: false,
  flightLive: false,
  motion: false,
  paused: false,
  screen: "start",
};

describe("frame demand", () => {
  it("sleeps after the settle frames of an idle screen and reports the loop idle", () => {
    const f = fixture();
    for (let index = 1; index < SETTLE_FRAMES; index++) {
      expect(f.demand.frame(true)).toBe(false);
    }
    expect(f.loop.sleep).not.toHaveBeenCalled();
    expect(f.demand.frame(true)).toBe(true);
    expect(f.loop.sleep).toHaveBeenCalledOnce();
    expect(f.readout.mock.calls).toEqual([["idle"]]);
  });

  it("keeps busy frames running and restarts the settle after one", () => {
    const f = fixture();
    for (let index = 0; index < SETTLE_FRAMES * 3; index++) {
      f.demand.frame(index % SETTLE_FRAMES !== 0);
    }
    expect(f.loop.sleep).not.toHaveBeenCalled();
    expect(f.readout).not.toHaveBeenCalled();
  });

  it("wakes at the next animation frame on request and reports the loop running", () => {
    const f = fixture();
    f.settle();
    f.demand.request();
    f.demand.request();
    expect(f.loop.wake).not.toHaveBeenCalled();
    expect(f.window.frames.size).toBe(1);
    f.window.animate();
    expect(f.loop.wake).toHaveBeenCalledOnce();
    f.demand.frame(true);
    expect(f.readout.mock.calls).toEqual([["idle"], ["running"]]);
    expect(f.loop.sleep).toHaveBeenCalledOnce();
  });

  it("restarts the settle on a request while running, without scheduling a wake", () => {
    const f = fixture();
    for (let index = 1; index < SETTLE_FRAMES; index++) {
      f.demand.frame(true);
    }
    f.demand.request();
    f.demand.frame(true);
    expect(f.loop.sleep).not.toHaveBeenCalled();
    expect(f.window.frames.size).toBe(0);
  });

  it("stays asleep while the page is hidden and asks for a frame as it shows", () => {
    const f = fixture();
    f.settle();
    f.document.visibilityState = "hidden";
    f.document.dispatchEvent(new Event("visibilitychange"));
    f.demand.request();
    expect(f.window.frames.size).toBe(0);
    f.document.visibilityState = "visible";
    f.document.dispatchEvent(new Event("visibilitychange"));
    f.window.animate();
    expect(f.loop.wake).toHaveBeenCalledOnce();
  });

  it("reports a page hidden during play, and an idle loop stays idle as the page hides", () => {
    const f = fixture();
    f.document.visibilityState = "hidden";
    f.window.dispatchEvent(new Event("pagehide"));
    expect(f.readout.mock.calls).toEqual([["hidden"]]);

    const idle = fixture();
    idle.settle();
    idle.document.visibilityState = "hidden";
    idle.document.dispatchEvent(new Event("visibilitychange"));
    expect(idle.readout.mock.calls).toEqual([["idle"]]);
  });

  it("shows Idle on the FPS readout without waking the loop or restarting the settle", () => {
    vi.useFakeTimers();
    try {
      const f = fixture();
      const shown = {
        className: "",
        hidden: true,
        remove: () => undefined,
        setAttribute: () => undefined,
        style: { getPropertyValue: () => "", setProperty: () => undefined },
        textContent: "",
      };
      const page = {
        createElement: () => shown,
        defaultView: { clearInterval, setInterval },
        documentElement: { append: () => undefined },
      };
      const counter = createFpsCounter(() => 60, page as unknown as Document);
      counter.set(true);
      const demand = createFrameDemand(
        { document: f.document, window: f.window },
        (state) => counter.setState(state),
        f.loop,
      );
      const stopWakes = wakeOn(
        { emitters: [], targets: [[f.window, WAKE_WINDOW_EVENTS]] },
        { request: () => demand.request() },
      );
      const request = vi.spyOn(demand, "request");
      for (let index = 1; index < SETTLE_FRAMES; index++) {
        demand.frame(true);
      }
      expect(shown.textContent).toBe("60 FPS");
      expect(demand.frame(true)).toBe(true);
      expect(shown.textContent).toBe(FPS_IDLE_TEXT);
      expect(shown.hidden).toBe(false);
      vi.advanceTimersByTime(5_000);
      expect(shown.textContent).toBe(FPS_IDLE_TEXT);
      expect(request).not.toHaveBeenCalled();
      expect(f.window.frames.size).toBe(0);
      expect(f.loop.wake).not.toHaveBeenCalled();
      expect(f.loop.running).toBe(false);
      // The settle count was not restarted: a woken loop still needs every settle frame.
      f.loop.wake();
      for (let index = 1; index < SETTLE_FRAMES; index++) {
        expect(demand.frame(true)).toBe(false);
      }
      expect(demand.frame(true)).toBe(true);
      stopWakes();
      demand.dispose();
      counter.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it("cancels a pending wake once disposed", () => {
    const f = fixture();
    f.settle();
    f.demand.request();
    f.demand.dispose();
    expect(f.window.frames.size).toBe(0);
    f.demand.request();
    expect(f.demand.frame(true)).toBe(false);
    expect(f.window.frames.size).toBe(0);
  });
});

describe("wake sources", () => {
  it("asks for a frame on each window event and emitter event until stopped", () => {
    const window = new EventTarget();
    const viewport = new EventTarget();
    const scale = new Emitter();
    const load = new Emitter();
    const demand = { request: vi.fn() };
    const stop = wakeOn(
      {
        emitters: [
          [scale, ["resize"]],
          [load, ["start", "complete"]],
        ],
        targets: [
          [window, WAKE_WINDOW_EVENTS],
          [viewport, ["resize"]],
          [null, ["loadingdone"]],
        ],
      },
      demand,
    );
    for (const type of WAKE_WINDOW_EVENTS) {
      window.dispatchEvent(new Event(type));
    }
    viewport.dispatchEvent(new Event("resize"));
    scale.emit("resize");
    load.emit("start");
    load.emit("complete");
    expect(demand.request).toHaveBeenCalledTimes(WAKE_WINDOW_EVENTS.length + 4);

    stop();
    window.dispatchEvent(new Event("pointerdown"));
    viewport.dispatchEvent(new Event("resize"));
    scale.emit("resize");
    load.emit("start");
    expect(demand.request).toHaveBeenCalledTimes(WAKE_WINDOW_EVENTS.length + 4);
  });
});

describe("idle frames", () => {
  it("lets still screens sleep", () => {
    expect(idleFrame(STILL)).toBe(true);
    expect(idleFrame({ ...STILL, screen: "selector" })).toBe(true);
    expect(idleFrame({ ...STILL, covered: true, screen: "story" })).toBe(true);
    expect(idleFrame({ ...STILL, paused: true, screen: "space" })).toBe(true);
    expect(idleFrame({ ...STILL, docked: true, screen: "space" })).toBe(true);
  });

  it("keeps flight, motion and uncovered pages awake", () => {
    expect(idleFrame({ ...STILL, flightLive: true, screen: "space" })).toBe(false);
    expect(idleFrame({ ...STILL, screen: "space" })).toBe(false);
    expect(idleFrame({ ...STILL, screen: "story" })).toBe(false);
    expect(idleFrame({ ...STILL, motion: true })).toBe(false);
    expect(idleFrame({ ...STILL, motion: true, paused: true, screen: "space" })).toBe(false);
  });
});
