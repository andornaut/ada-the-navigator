import { createHash } from "node:crypto";

import { staticBundleDependencies } from "@andornaut/game-kit/build/precacheList";
import {
  type HashedFiles,
  precachePlugin as kitPrecachePlugin,
} from "@andornaut/game-kit/build/precachePlugin";
import { publicFilesPlugin } from "@andornaut/game-kit/build/publicFilesPlugin";
import type { Plugin } from "vite";

import { CACHE_POLICY } from "../../pwa/cache/index.ts";
import { ART_DIRECTORY, artUrls } from "./precacheArt.ts";

const UPDATE_ART_BUCKETS: Readonly<Record<string, number>> = {
  andromeda: 4,
  asteroids: 2,
  cartwheel: 3,
  core: 3,
  enemies: 4,
  needle: 2,
  phantom: 2,
  whales: 4,
};

// Keep build outputs in stable groups when only their content hashes change.
function updateGroup(url: string): string {
  // The Play page names its hashed bootstrap, so a new bootstrap also changes the page.
  if (url === "/play/" || /^\/assets\/play-[A-Za-z0-9_-]{8}\.js$/u.test(url)) {
    return "play-entry";
  }
  if (url.startsWith("/assets/art/app-icon/")) {
    return "app-icons";
  }
  const parts = url.split("/").filter(Boolean);
  if (parts[0] !== "art") {
    const stableName = url.replace(/-[A-Za-z0-9_-]{8}(?=\.[^.]+$)/u, "");
    return `entry:${createHash("sha256").update(stableName).digest("hex").slice(0, 16)}`;
  }
  const area = parts.length > 2 ? parts[1]! : "core";
  const bucketCount = UPDATE_ART_BUCKETS[area] ?? 1;
  const bucket = createHash("sha256").update(url).digest().readUInt32BE() % bucketCount;
  return `art:${area}:${bucket}`;
}

// The landing page and play shell use these before a service worker controls the page.
const DIRECT_ART = new Set([
  "/art/portraits/ada.png",
  "/art/ui/fonts/adaui/AdaUI-Bold.woff2",
  "/art/ui/fonts/adaui/AdaUI-Regular.woff2",
  "/art/ui/icons/icons-16x16.svg",
]);

interface PrecachePluginOptions {
  // The game page's file name in the build output, which is its path under Vite's root, e.g.
  // "play/index.html".
  pageHtmlFile: string;
  readonly buildId?: string | undefined;
  // The service worker's entry module (serviceWorker.ts), as an absolute path.
  serviceWorkerSource: string;
}

// The kit's precache plugin with the game's cache policy, building /sw.js (the router) from
// serviceWorkerSource (serviceWorker.ts) and writing the build's manifest and pointer under
// /.game-kit/. The manifest lists the game page at pageHtmlFile, what it loads, and the art: the
// game loads its art at runtime rather than linking it, so the kit's publicFiles writes every file
// artUrls lists from public/art/ into the build output at its own path and names it. The kit's
// publicFilesPlugin ships the other public files a shipped page, stylesheet or script names, the
// landing page's /site.css among them. The complete build installs before first play.
export function precachePlugin({
  buildId,
  pageHtmlFile,
  serviceWorkerSource,
}: PrecachePluginOptions): Plugin[] {
  let deferredOutputs = new Set<string>();
  let emitted: ((url: string) => Uint8Array | undefined) | undefined;
  const readJson = (url: string): unknown => {
    const source = emitted?.(url);
    if (!source) {
      throw new Error(`Boot JSON is not emitted: ${url}`);
    }
    return JSON.parse(new TextDecoder().decode(source));
  };
  // The build outputs only the game's dynamic imports reach, which the kit's publicFiles cannot
  // see because it has no bundle access.
  const deferred: Plugin = {
    apply: "build",
    generateBundle(_options, bundle) {
      // Keep the static dependencies of both HTML entry points. The game itself loads
      // after the install, so dynamic imports and their own dependencies can be archived.
      const direct = new Set(
        staticBundleDependencies(
          bundle,
          Object.values(bundle).flatMap((file) =>
            file.type === "chunk" && file.isEntry ? [file.fileName] : [],
          ),
        ),
      );
      deferredOutputs = new Set(
        Object.keys(bundle).filter(
          (name) =>
            name.startsWith("assets/") &&
            !name.startsWith("assets/art/app-icon/") &&
            !direct.has(name),
        ),
      );
    },
    name: "ada-the-navigator-deferred-outputs",
  };
  return [
    deferred,
    publicFilesPlugin(),
    kitPrecachePlugin({
      boot: (files) => bootUrls(readJson, files),
      buildId,
      groupedFirstInstall: {
        archiveOnly: (url) =>
          deferredOutputs.has(url.slice(1)) || (url.startsWith("/art/") && !DIRECT_ART.has(url)),
      },
      hashedFiles: (bundleFile) => {
        emitted = bundleFile;
        return { sounds: {}, urls: [] };
      },
      pageHtmlFile,
      policy: CACHE_POLICY,
      publicFiles: async (directory) =>
        artUrls(
          (await directory.files(`/${ART_DIRECTORY}`)).map((url) =>
            url.slice(ART_DIRECTORY.length + 2),
          ),
        ),
      serviceWorkerSource,
      updateGroup,
    }),
  ];
}

// The core art manifest, which the game reads at boot with the asset paths it names.
const CORE_MANIFEST = "/art/manifest.json";

// The files the game reads while booting after install, which weight the boot share of the one
// loading bar: the build output under /assets/, the core art manifest and the files it names.
// Core holds the boot set and the shared files (art/README.md); a few of its entries load on
// demand, so the weight is close rather than exact.
export function bootUrls(
  readJson: (url: string) => unknown,
  files: HashedFiles,
): readonly string[] {
  const listed = new Set(files.urls);
  const core = readJson(CORE_MANIFEST) as { readonly assets?: readonly { path?: unknown }[] };
  const named = (core.assets ?? []).flatMap(({ path }) =>
    typeof path === "string" && listed.has(path) ? [path] : [],
  );
  const output = files.urls.filter((url) => url.startsWith(CACHE_POLICY.hashedAssetPrefix));
  return [...new Set([...output, CORE_MANIFEST, ...named])].sort();
}
