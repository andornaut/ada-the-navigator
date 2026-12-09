import { LOADER_CONFIG } from "@andornaut/game-kit/runtime/load/loaderConfig";
import {
  createLoadingAttempts,
  type RequiredLoading,
} from "@andornaut/game-kit/runtime/load/loadingAttempts";

import type { RequiredUi } from "../../loading/index.ts";

interface UiPage {
  readonly document: Pick<Document, "baseURI" | "createElement">;
  readonly window: Pick<Window, "clearTimeout" | "fetch" | "setTimeout">;
}

const UI_ROOT = "/art/ui/";

/** A UI manifest "icons" entry: an SVG control the HTML UI draws from CSS, at /art/ui/{svg}. */
export interface UiManifestIcon {
  readonly key: string;
  readonly svg: string;
}

function record(entry: unknown): Record<string, unknown> {
  if (!entry || typeof entry !== "object") {
    throw new Error("Required UI manifest entry is not an object");
  }
  return entry as Record<string, unknown>;
}

function bitmapPath(entry: unknown): string {
  const { png } = record(entry);
  if (typeof png !== "string" || !png) {
    throw new Error("Required UI bitmap path is missing");
  }
  return png;
}

function iconPath(entry: unknown): string {
  const { key, svg } = record(entry);
  if (typeof key !== "string" || !key || typeof svg !== "string" || !svg.endsWith(".svg")) {
    throw new Error("Required UI icon needs a key and an .svg path");
  }
  return svg;
}

// Each list the UI manifest must hold, non-empty, and the path each of its entries names under
// /art/ui/: bitmap sheets ({ key, png }) and SVG controls ({ key, svg }).
const REQUIRED_LISTS = [
  { list: "sprites", path: bitmapPath },
  { list: "fonts", path: bitmapPath },
  { list: "icons", path: iconPath },
] as const;

/** The absolute URL of every image the UI manifest requires before boot, in list order. Throws
 * when a list is missing or empty, or an entry is malformed or outside the UI package. */
export function uiManifestUrls(data: unknown, baseURI: string): string[] {
  const manifest = record(data);
  return REQUIRED_LISTS.flatMap(({ list, path }) => {
    const entries = manifest[list];
    if (!Array.isArray(entries) || entries.length === 0) {
      throw new Error(`Required UI manifest has no ${list}`);
    }
    return entries.map((entry: unknown) => {
      const url = new URL(`${UI_ROOT}${path(entry)}`, baseURI);
      if (!url.pathname.startsWith(UI_ROOT)) {
        throw new Error(`Required UI ${list} path is outside the UI package`);
      }
      return url.href;
    });
  });
}

/** The UI manifest and the images it requires (bitmap sheets and SVG controls) retain successful
 * resources across Retry. */
export function requireBootUi(required: RequiredLoading, page: UiPage) {
  let disposed = false;
  let validatedManifest: unknown;
  const urls = new Set<string>();
  const images = new Set<HTMLImageElement>();
  const elements = new WeakSet<HTMLImageElement>();
  const releases: (() => void)[] = [];
  let finishManifest!: () => void;
  const manifestReady = new Promise<void>((resolve) => {
    finishManifest = resolve;
  });
  const requireImage = (url: string, element?: HTMLImageElement) => {
    if (element ? elements.has(element) : urls.has(url)) {
      return;
    }
    urls.add(url);
    if (element) {
      elements.add(element);
    }
    const attempts = createLoadingAttempts({
      async load(attempt) {
        const image = element ?? page.document.createElement("img");
        if (image.src !== url || attempt.id > 1) {
          image.src = url;
        }
        images.add(image);
        let timer: number | undefined;
        attempt.onCancel(() => {
          page.window.clearTimeout(timer);
          image.removeAttribute("src");
          images.delete(image);
        });
        const deadline = new Promise<never>((_, reject) => {
          timer = page.window.setTimeout(
            () => reject(new Error(`Required UI image timed out: ${url}`)),
            LOADER_CONFIG.timeout,
          );
        });
        try {
          await Promise.race([image.decode(), deadline]);
          if (attempt.isCurrent() && (!image.naturalWidth || !image.naturalHeight)) {
            throw new Error(`Required UI image has no pixels: ${url}`);
          }
        } finally {
          page.window.clearTimeout(timer);
        }
      },
      onState() {
        required.invalidate();
      },
    });
    const unobserve = required.observe({
      retry: () => attempts.retry(),
      status: () => {
        const { kind } = attempts.state;
        return kind === "ready" ? "ready" : kind === "failed" ? "failed" : "loading";
      },
    });
    releases.push(() => {
      unobserve();
      attempts.dispose();
    });
    void attempts.start();
  };
  const manifest = createLoadingAttempts({
    async load(attempt) {
      const abort = new AbortController();
      let timer: number | undefined;
      attempt.onCancel(() => {
        abort.abort();
        page.window.clearTimeout(timer);
      });
      const deadline = new Promise<never>((_, reject) => {
        timer = page.window.setTimeout(
          () => reject(new Error("Required UI manifest timed out")),
          LOADER_CONFIG.timeout,
        );
      });
      const load = async () => {
        const response = await page.window.fetch(`${UI_ROOT}manifest.json`, {
          signal: abort.signal,
        });
        if (!response.ok) {
          throw new Error("Required UI manifest could not load");
        }
        const data: unknown = await response.json();
        if (!attempt.isCurrent()) {
          return;
        }
        uiManifestUrls(data, page.document.baseURI).forEach((url) => requireImage(url));
        validatedManifest = data;
      };
      try {
        await Promise.race([load(), deadline]);
      } finally {
        page.window.clearTimeout(timer);
      }
    },
    onReady: finishManifest,
    onState() {
      required.invalidate();
    },
  });
  const unobserve = required.observe({
    retry: () => manifest.retry(),
    status: () => {
      const { kind } = manifest.state;
      return kind === "ready" ? "ready" : kind === "failed" ? "failed" : "loading";
    },
  });
  void manifest.start();
  return {
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      unobserve();
      manifest.dispose();
      releases.forEach((release) => release());
      images.forEach((image) => image.removeAttribute("src"));
      images.clear();
      finishManifest();
    },
    get manifest(): unknown {
      return validatedManifest;
    },
    manifestReady,
    requireImage,
    urls,
  } satisfies RequiredUi & { manifestReady: Promise<void>; urls: Set<string> };
}
