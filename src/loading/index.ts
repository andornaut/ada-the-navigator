/** Startup and progress shared by the page shell and the game. */
export { EntryReloadRequired } from "./entryRecovery.ts";
export {
  type RequiredBootResources,
  requiredLoading,
  type RequiredReady,
  requiredReady,
  type RequiredUi,
} from "./required.ts";
export { type MountStartupFailure, startLoading, startupFence } from "./startup.ts";

// Startup first imports progress after the required resource registry is initialized.
export {
  launchProgressReport,
  reportBoot,
  requiredUpdateActivity,
  showArrivalProgress,
  subscribeLoadingProgress,
  updateProgressActivity,
  type WaitedLoad,
  waitedProgress,
} from "./progress.ts";
