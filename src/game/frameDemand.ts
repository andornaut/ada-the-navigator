import {
  type VisibilitySource,
  watchVisibility,
} from "@andornaut/game-kit/runtime/web/pwa/dom/visibility";

// Frame demand: Phaser's game loop sleeps on an idle screen and wakes when a frame is needed. The
// scene reports each frame whether it was idle (nothing on show moves and no clock runs). After
// SETTLE_FRAMES idle frames in a row the loop sleeps once the current frame is drawn, and the FPS
// readout shows it idle. A wake source (input, resize, a model change, a load or a new texture)
// asks for a frame; the loop wakes at the next animation frame, once the event's own handlers
// have run. Phaser's wake steps at once, so it never runs inside a frame. While the page is
// hidden the entry's visibility follower keeps the loop asleep and the readout stops sampling;
// showing the page asks for a frame. The readout's state is reported, never a wake source.

/** The parts of Phaser's TimeStep that frame demand drives. */
export interface FrameLoop {
  readonly running: boolean;
  sleep(): void;
  wake(): void;
}

/** The page's window: its events and animation frames. */
export interface FrameWindow extends EventTarget {
  requestAnimationFrame(callback: FrameRequestCallback): number;
  cancelAnimationFrame(handle: number): void;
}

export interface FrameDemand {
  /** Something changed that a frame must show: wake the loop at the next animation frame. */
  request(): void;
  /** Reports an updated frame; returns whether the loop sleeps after it. */
  frame(idle: boolean): boolean;
  dispose(): void;
}

/**
 * The loop's state for the FPS readout: `running`, `idle` once frame demand sleeps it, or
 * `hidden` while the page is hidden and the loop was not already idle.
 */
export type LoopState = "hidden" | "idle" | "running";

/** Idle frames in a row before the loop sleeps, so a change's follow-up frames still run. */
export const SETTLE_FRAMES = 10;

export function createFrameDemand(
  page: { readonly document: VisibilitySource; readonly window: FrameWindow },
  readout: (state: LoopState) => void,
  loop: FrameLoop,
): FrameDemand {
  let idleFrames = 0;
  let state: LoopState = "running";
  let disposed = false;
  let wakeFrame: number | undefined;
  const hidden = () => page.document.visibilityState === "hidden";
  const report = (next: LoopState) => {
    if (state !== next) {
      state = next;
      readout(next);
    }
  };
  const request = () => {
    idleFrames = 0;
    if (disposed || loop.running || wakeFrame !== undefined || hidden()) {
      return;
    }
    wakeFrame = page.window.requestAnimationFrame(() => {
      wakeFrame = undefined;
      if (!disposed && !loop.running && !hidden()) {
        loop.wake();
      }
    });
  };
  const stopVisibility = watchVisibility(page.window, page.document, (visible) => {
    if (visible) {
      request();
    } else if (state !== "idle") {
      report("hidden");
    }
  });
  return {
    dispose() {
      disposed = true;
      stopVisibility();
      if (wakeFrame !== undefined) {
        page.window.cancelAnimationFrame(wakeFrame);
        wakeFrame = undefined;
      }
    },
    frame(idle) {
      if (disposed) {
        return false;
      }
      idleFrames = idle ? idleFrames + 1 : 0;
      const sleep = idleFrames >= SETTLE_FRAMES;
      if (sleep) {
        idleFrames = 0;
        loop.sleep();
        report("idle");
      } else {
        report(hidden() ? "hidden" : "running");
      }
      return sleep;
    },
    request,
  };
}

/** What a frame showed, for whether the loop may sleep after it. */
export interface FrameView {
  /** A storybook page covers the game area. */
  readonly covered: boolean;
  readonly docked: boolean;
  readonly flightLive: boolean;
  /** A jump, arrival, load, fading effect or timed page runs. */
  readonly motion: boolean;
  /** The Paused card is open, with its maps and Settings. */
  readonly paused: boolean;
  readonly screen: "selector" | "space" | "start" | "story";
}

/**
 * Whether the frame left nothing to animate: a still Start screen, covering Earth page, Paused
 * card or map, station or galaxy map at Earth. Flight in play and an uncovered page, such as an
 * aboard page over the galaxy's field or a conversation in flight, keep their frames.
 */
export function idleFrame(view: FrameView): boolean {
  if (view.flightLive || view.motion) {
    return false;
  }
  return (
    view.screen === "start" ||
    view.screen === "selector" ||
    view.covered ||
    view.paused ||
    view.docked
  );
}

/** Something that emits named events, as Phaser's emitters do. */
export interface WakeEmitter {
  on(event: string, listener: () => void): unknown;
  off(event: string, listener: () => void): unknown;
}

/** The page window's events, heard in the capture phase, that ask for a frame. */
export const WAKE_WINDOW_EVENTS = [
  "change",
  "click",
  "focusin",
  "input",
  "keydown",
  "keyup",
  "orientationchange",
  "pointercancel",
  "pointerdown",
  "pointerup",
  "resize",
  "wheel",
] as const;

/** Asks for a frame on each event from the sources until the returned function is called. */
export function wakeOn(
  sources: {
    readonly emitters: readonly (readonly [WakeEmitter, readonly string[]])[];
    readonly targets: readonly (readonly [EventTarget | null | undefined, readonly string[]])[];
  },
  demand: Pick<FrameDemand, "request">,
): () => void {
  const listener = () => demand.request();
  const options = { capture: true, passive: true };
  for (const [emitter, events] of sources.emitters) {
    for (const event of events) {
      emitter.on(event, listener);
    }
  }
  for (const [target, events] of sources.targets) {
    for (const event of events) {
      target?.addEventListener(event, listener, options);
    }
  }
  return () => {
    for (const [emitter, events] of sources.emitters) {
      for (const event of events) {
        emitter.off(event, listener);
      }
    }
    for (const [target, events] of sources.targets) {
      for (const event of events) {
        target?.removeEventListener(event, listener, options);
      }
    }
  };
}
