// Which screens let the game loop sleep. Game Kit's frame demand sleeps and wakes it.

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
