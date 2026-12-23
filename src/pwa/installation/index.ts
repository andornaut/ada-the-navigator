import { createLaunchFailureState } from "@andornaut/game-kit/runtime/web/pwa/dom/launch";

/**
 * The page's failed first install (the launch's onFailure) for its one Loading failed presenter.
 * Retry resumes the install from the files already stored and resolves once dispatched; the install
 * reports again only if it fails again. Background updates never come here: they report through
 * onUpdateProgress. Presenters unsubscribe when they unmount; this module disposes it with itself.
 */
export const installationFailure = createLaunchFailureState();

if (import.meta.hot) {
  import.meta.hot.dispose(() => installationFailure.dispose());
}
