import {
  coarsePointer,
  touchScreen,
  type TouchScreenHost,
} from "@andornaut/game-kit/runtime/web/input/dom/coarsePointer";

// The on-screen joysticks and their pointer targets exist only on a touch screen, while controls
// are enabled and no modal is open. Keyboard play does not depend on them.
export function touchControlsActive(
  host: Pick<Window, "matchMedia">,
  enabled: boolean,
  modalOpen: boolean,
): boolean {
  return enabled && !modalOpen && coarsePointer(host);
}

// Keep the Use disc reachable on a touch screen (the Kit's touchScreen: any coarse pointer or touch
// points) when a keyboard or mouse takes over the sticks.
export function useDiscShown(
  host: TouchScreenHost,
  flightShown: boolean,
  available: boolean,
  touchActive: boolean,
): boolean {
  return flightShown && available && (touchActive || touchScreen(host));
}
