import { isPositive } from "@andornaut/game-kit/runtime/json";
import { viewScale } from "@andornaut/game-kit/runtime/view/playView";
import {
  type LoadingFailurePresentationView,
  mountLoadingFailure,
} from "@andornaut/game-kit/runtime/web/progress/dom/loadingFailure";

import { LOADING_LAYER } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import type { MountStartupFailure } from "../../loading/index.ts";
import { createAdaActionRoot } from "../actions/index.ts";
import { adaForegroundInput } from "../foregroundInput.ts";
import { loadingFailureLayout, VIEW_SCALE_EVENT } from "../layout/core/index.ts";

function recoveryUnit(root: HTMLElement): number {
  const viewport = root.ownerDocument.defaultView;
  const scale = viewScale(SCREEN, {
    height: viewport?.innerHeight ?? root.clientHeight,
    width: viewport?.innerWidth ?? root.clientWidth,
  });
  return isPositive(scale) ? scale : 1;
}

function styleLoadingFailureFrame(frame: HTMLDivElement): void {
  frame.className = "ada-loading-failure-frame";
  Object.assign(frame.style, {
    alignItems: "center",
    display: "flex",
    inset: "0",
    justifyContent: "center",
    pointerEvents: "none",
    position: "fixed",
    zIndex: String(LOADING_LAYER - 1),
  });
}

export const loadingFailureChrome = {
  presentation: (root: HTMLElement) => loadingFailureLayout(recoveryUnit(root)),
  styleFrame: styleLoadingFailureFrame,
};

export const mountStartupFailure: MountStartupFailure<HTMLElement> = (
  { onRetry, subscribeRequired },
  root,
) => {
  const frame = root.ownerDocument.createElement("div");
  styleLoadingFailureFrame(frame);
  root.ownerDocument.body.append(frame);
  const recovery = createAdaActionRoot({ unit: () => recoveryUnit(root) }, frame);
  const stopRecoveryRequired = subscribeRequired(() => recovery.cancel());
  const failure = (() => {
    let view: LoadingFailurePresentationView | undefined;
    try {
      view = mountLoadingFailure(
        {
          bindHoldAction: recovery.bindHoldAction,
          foregroundInput: adaForegroundInput(root.ownerDocument),
          onRetry,
          presentation: loadingFailureChrome.presentation(root),
        },
        frame,
      );
      recovery.assertBound();
      return view;
    } catch (error) {
      stopRecoveryRequired();
      recovery.dispose();
      view?.dispose();
      frame.remove();
      throw error;
    }
  })();
  const onScale = () => {
    recovery.cancel();
    failure.setPresentation(loadingFailureChrome.presentation(root));
  };
  const events = root.ownerDocument.defaultView;
  events?.addEventListener("resize", onScale);
  events?.addEventListener(VIEW_SCALE_EVENT, onScale);
  return {
    dispose() {
      events?.removeEventListener("resize", onScale);
      events?.removeEventListener(VIEW_SCALE_EVENT, onScale);
      failure.dispose();
      frame.remove();
    },
    retireActions() {
      stopRecoveryRequired();
      recovery.dispose();
    },
    update(state) {
      recovery.cancel();
      failure.update(state);
    },
  };
};
