/** Input state, physical bindings and pointer capability shared with views and Scene. */
export { touchControlsActive, useDiscShown } from "./coarsePointer.ts";
export {
  DESKTOP_FLIGHT_BINDINGS,
  DESKTOP_SHORTCUT_KEYS,
  DesktopControlState,
  type DesktopFrame,
  flightBindings,
  isMenuExitKey,
} from "./desktop.ts";
export {
  type ControlSample,
  ControlState,
  MOVE_STICK_GEOMETRY,
  type StickSide,
  stickVector,
  type Vector,
} from "./state.ts";
export { coarsePointer } from "@andornaut/game-kit/runtime/web/input/dom/coarsePointer";
