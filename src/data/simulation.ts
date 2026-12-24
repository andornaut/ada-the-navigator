/** Flight's integration slice on a frame in time, also used for bounded navigation prediction. */
export const SIMULATION_STEP_SECONDS = 1 / 60;

/**
 * Flight's fixed steps: each frame banks at most `maxFrameMs` of elapsed time, and flight takes
 * every whole `stepMs` banked in one step. Time beyond the limit is dropped, so a long frame slows flight
 * rather than running it ahead in a burst.
 */
export const FLIGHT_FRAME_STEPS = {
  maxFrameMs: 50,
  stepMs: SIMULATION_STEP_SECONDS * 1000,
} as const;
