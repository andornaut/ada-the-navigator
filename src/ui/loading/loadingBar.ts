import { createDomProgressBar } from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";

import { LOADING_LAYER } from "../../data/layout.ts";
import { BAR_STYLE, BAR_TIMING, FRAME, LOADING_BAR } from "../../data/loadingBar.ts";
import { SCREEN } from "../../data/screen.ts";
import { subscribeLoadingProgress } from "../../loading/index.ts";
import { pixels, VIEW_SCALE_EVENT } from "../layout/core/index.ts";

// The host spans the view's width in logical px, scaled to the play area; the kit's bar draws in it.
export const LOADING_STYLE = `
.ada-loading{
  position:absolute;
  top:0;
  left:0;
  pointer-events:none;
  transform-origin:0 0;
  z-index:${LOADING_LAYER};
}
`;

/**
 * Mounts the loading bar along the top of parent, the play area: drawn in logical px, stretched to
 * parent's whole width and scaled by its view unit, insets ignored. The kit's bar stays mounted
 * and hides itself while idle. Returns the function that removes it.
 */
export function mountLoading(parent: HTMLElement): () => void {
  const document = parent.ownerDocument;
  const window = document.defaultView;
  if (!window) {
    return () => undefined;
  }
  const host = document.createElement("div");
  host.className = "ada-loading";
  host.style.width = pixels(FRAME.width);
  host.style.height = pixels(LOADING_BAR.height);
  const fit = () => {
    const across = parent.clientWidth / FRAME.width;
    const down = Math.min(across, parent.clientHeight / SCREEN.height);
    host.style.transform = `scale(${across}, ${down})`;
  };
  fit();
  const boot = parent.querySelector("#boot-progress");
  if (boot) {
    boot.replaceWith(host);
  } else {
    parent.append(host);
  }
  window.addEventListener("resize", fit);
  window.addEventListener(VIEW_SCALE_EVENT, fit);
  const bar = createDomProgressBar({ frame: FRAME, style: BAR_STYLE, timing: BAR_TIMING }, host);
  // The opaque ink rule under the band: inside the kit's bar, so it fades and hides with it.
  const rule = document.createElement("div");
  rule.className = "ada-loading-rule";
  Object.assign(rule.style, {
    backgroundColor: LOADING_BAR.rule,
    height: pixels(LOADING_BAR.ruleHeight),
    left: "0",
    position: "absolute",
    top: pixels(LOADING_BAR.fillHeight),
    width: pixels(FRAME.width),
  });
  bar.element.append(rule);
  // Named for the game, as Chibi's is, with no string of its own.
  const name = parent.getAttribute("aria-label");
  if (name) {
    bar.element.setAttribute("aria-label", name);
  }
  const stopProgress = subscribeLoadingProgress(
    window,
    { fadeMs: BAR_TIMING.fadeMs ?? 0, fullMs: BAR_TIMING.fullMs },
    bar.report,
  );
  return () => {
    stopProgress();
    bar.remove();
    window.removeEventListener("resize", fit);
    window.removeEventListener(VIEW_SCALE_EVENT, fit);
    host.remove();
  };
}
