const keepTouch = (event: Event) => event.preventDefault();

/**
 * Keeps a touch that starts on surface from becoming a mouse press and click once it lifts. The
 * action root dismisses surface on the pointer release, and the browser aims those compatibility
 * events at whatever then lies under the finger. A mouse or pen press needs none of this: its
 * click goes to an element that holds both its press and its release. Returns the release.
 */
export function ownDismissTouch(surface: HTMLElement): () => void {
  surface.addEventListener("touchend", keepTouch, { passive: false });
  return () => surface.removeEventListener("touchend", keepTouch);
}
