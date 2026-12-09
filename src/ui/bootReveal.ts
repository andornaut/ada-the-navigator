import type { RequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import {
  createImageCache,
  cssImageUrls,
  PENDING_ATTRIBUTE,
  revealWhenDecoded,
} from "@andornaut/game-kit/runtime/web/ui/dom/imageReady";

import type { RequiredBootResources } from "../loading/index.ts";
import { requireBootFonts, requireBootUi } from "./loading/index.ts";

interface BootPage {
  readonly document: Document;
  readonly required: RequiredLoading;
  readonly ui: HTMLElement;
  readonly resources?: RequiredBootResources;
  readonly window: Pick<
    Window,
    | "cancelAnimationFrame"
    | "clearTimeout"
    | "fetch"
    | "getComputedStyle"
    | "requestAnimationFrame"
    | "setTimeout"
  >;
}

/** The first screen's active UI images; hidden/optional world art keeps its fallback. */
const SCREEN_IMAGES = {
  exclude: "#boot-splash, .ada-loading, #boot-progress",
  hidden: "skip",
  images: true,
  properties: ["backgroundImage", "borderImageSource"],
} as const;

/** Page-owned required resources survive a failed game attempt and its Retry. */
export function prepareBootReveal(page: BootPage, root: HTMLElement, onRevealed: () => void) {
  page.ui.inert = true;
  const cache = createImageCache(page.document);
  const stopFonts =
    page.resources?.stopFonts ??
    requireBootFonts(page.required, {
      document: page.document,
      timer: page.window,
    });
  const ui = page.resources?.ui ?? requireBootUi(page.required, page);
  let release!: (urls: readonly string[]) => void;
  const pending = new Promise<readonly string[]>((resolve) => {
    release = resolve;
  });
  const reveal = revealWhenDecoded(cache, pending, root);
  let disposed = false;
  let frame: number | undefined;
  void reveal.revealed.then((shown) => {
    if (!shown || disposed) {
      return;
    }
    page.ui.inert = false;
    const splash = page.document.getElementById("boot-splash");
    if (splash) {
      splash.hidden = true;
    }
    frame = page.window.requestAnimationFrame(() => {
      frame = page.window.requestAnimationFrame(() => {
        frame = undefined;
        if (!disposed) {
          onRevealed();
        }
      });
    });
  });
  return {
    collect() {
      // Inspect the active screen without its temporary boot visibility rule in the same task.
      root.removeAttribute(PENDING_ATTRIBUTE);
      try {
        cssImageUrls(
          { ...SCREEN_IMAGES, baseURI: page.document.baseURI, view: page.window },
          page.ui,
        ).forEach(({ image, url }) => ui.requireImage(url, image));
      } finally {
        root.setAttribute(PENDING_ATTRIBUTE, "");
      }
    },
    commit() {
      if (!disposed && page.required.state.kind === "ready") {
        release([]);
      }
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      reveal.cancel();
      release([]);
      if (frame !== undefined) {
        page.window.cancelAnimationFrame(frame);
      }
      if (page.resources === undefined) {
        stopFonts();
        ui.dispose();
      }
    },
    images: cache,
    get uiManifest(): unknown {
      return ui.manifest;
    },
  };
}
