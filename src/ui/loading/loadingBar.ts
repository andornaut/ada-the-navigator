import { mountTopProgressBar } from "@andornaut/game-kit/runtime/web/progress/dom/topProgressBar";

import { LOADING_LAYER } from "../../data/layout.ts";
import { BAR_STYLE, BAR_TIMING, FRAME, LOADING_BAR } from "../../data/loadingBar.ts";
import { SCREEN } from "../../data/screen.ts";
import { subscribeLoadingProgress } from "../../loading/index.ts";
import { pixels } from "../layout/core/index.ts";

// The kit's host spans the view's width in logical px, scaled to the play area; this places it
// above every other layer.
export const LOADING_STYLE = `
.ada-loading{
  z-index:${LOADING_LAYER};
}
`;

/**
 * Mounts the loading bar along the top of parent, the play area, on the kit's top progress bar:
 * drawn in logical px, stretched to parent's whole width and scaled by its view unit, insets
 * ignored, in place of the page's pre-script bar. The kit's bar stays mounted and hides itself
 * while idle. Returns the function that removes it.
 */
export function mountLoading(parent: HTMLElement): () => void {
  const document = parent.ownerDocument;
  const window = document.defaultView;
  if (!window) {
    return () => undefined;
  }
  const top = mountTopProgressBar(
    {
      className: "ada-loading",
      frame: FRAME,
      position: "absolute",
      scale: "both",
      style: BAR_STYLE,
      timing: BAR_TIMING,
      viewHeight: SCREEN.height,
    },
    {
      subscribe: (listener) =>
        subscribeLoadingProgress(
          window,
          { fadeMs: BAR_TIMING.fadeMs ?? 0, fullMs: BAR_TIMING.fullMs },
          listener,
        ),
    },
    parent,
  );
  parent.querySelector("#boot-progress")?.replaceWith(top.element);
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
  top.bar.append(rule);
  return () => top.dispose();
}
