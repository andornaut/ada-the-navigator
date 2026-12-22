/** Ada's policy for the Game Kit action root, shared by startup and gameplay. */
export {
  ADA_ACTION_HOLD_MS,
  ADA_LEGACY_CLICK_MS,
  type AdaActionRootOptions,
  adaActions,
  adaSlopPx,
  createAdaActionRoot,
} from "./actionRoot.ts";
export { ownDismissTouch } from "./dismissTouch.ts";
export {
  currentView,
  enterPressView,
  inCurrentView,
  invalidatePressScope,
  rootPressGuard,
  subscribePressScope,
} from "./pressScope.ts";
