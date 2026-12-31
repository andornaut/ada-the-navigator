// Node types for this config file only, so browser code type-checks without Node globals.
/// <reference types="node" />

import { gameViteConfig } from "@andornaut/game-kit/build/gameConfig";
import { webManifestPlugin } from "@andornaut/game-kit/build/webManifestPlugin";
import type { ConfigEnv } from "vite";

import { authoredGeometryChunk } from "./src/build/authoredGeometry.ts";
import type * as ConfigModules from "./src/build/index.ts";
import { testProjects } from "./src/build/testProjects.ts";

// The landing page at / and the game at /play/, from pages/.
// authoredGeometryChunk keeps the authored geometry JSON in its own chunk (src/build/authoredGeometry.ts).
// homePagePlugin fills the landing page's copy (src/data/homeCopy.ts).
// bootProgressPlugin writes the Play page's pre-script loading bar (src/build/pages/bootProgress.ts).
// sitePages, on the dev server only, redirects /play to /play/.
// phaserBuildPlugin, in a build only, bundles Phaser from its source without the namespaces the
// game does not use and without the Canvas renderer (PHASER_BUILD in src/build/phaserBuild.ts).
// The generated stylesheet plugins evaluate the layout tokens in the build: the HTML interface's
// and crash screen's stylesheets as the CSS modules virtual:ada-ui.css and virtual:ada-crash.css,
// which the build links as files the CSP's style-src 'self' allows, and the boot splash colours
// substituted into the linked bootSplash.css, which paints before any script runs.
// hashedIconsPlugin writes each icon under a content-hashed name in /assets/ and points the built
// pages and /manifest.webmanifest there (ICONS in src/build/pages/icons.ts); webManifestPlugin then fills
// the manifest's description, before precachePlugin reads it.
// precachePlugin writes /sw.js, the router service worker, and the build manifest and pointer
// under /.game-kit/ that the page installs from, and ships public/art/ and the other public files
// the shipped pages name (publicFilesPlugin), never Vite's copy of the whole public directory.
// securityHeadersPlugin writes /_headers, the response headers with each page's CSP: the Kit's
// game file rules and base policy, with optional Cloudflare Web Analytics on the landing page only.
export default ({ command }: ConfigEnv) =>
  gameViteConfig<typeof ConfigModules>({
    chunkGroups: [authoredGeometryChunk(import.meta.dirname)],
    // The trimmed Phaser chunk alone is about 1 MB minified, so the 500 kB default always warns.
    // Set just above it so that growth in Phaser or game code still warns.
    chunkSizeWarningLimit: 1100,
    configModules: "src/build/index.ts",
    pages: {
      main: "pages/index.html",
      play: "pages/play/index.html",
    },
    plugins: (modules, repoPath, metadata) => [
      modules.homePagePlugin(),
      modules.bootProgressPlugin(),
      modules.sitePages(),
      modules.phaserBuildPlugin(modules.PHASER_BUILD),
      modules.generatedStylesheetTransformPlugin({
        exportName: "BOOT_SPLASH_COLOURS",
        prefix: "ada-boot",
        source: repoPath("src/ui/layout/bootSplashColours.ts"),
        stubStylesheetImports: true,
        stylesheet: repoPath("src/ui/layout/bootSplash.css"),
      }),
      modules.generatedStylesheetModulePlugin({
        exportName: "UI_STYLESHEET",
        id: "virtual:ada-crash.css",
        source: repoPath("src/ui/layout/crashRecovery.ts"),
        stubStylesheetImports: true,
      }),
      modules.generatedStylesheetModulePlugin({
        exportName: "UI_STYLESHEET",
        id: "virtual:ada-ui.css",
        source: repoPath("src/ui/stylesheet.ts"),
        stubStylesheetImports: true,
      }),
      modules.hashedIconsPlugin({ icons: modules.ICONS }),
      webManifestPlugin({ value: modules.HOME_COPY.description }),
      ...modules.precachePlugin({
        ...(command === "build" ? { buildId: metadata.buildId } : {}),
        pageHtmlFile: "play/index.html",
        serviceWorkerSource: repoPath("src/entry/serviceWorker.ts"),
      }),
      modules.downloadSizeAssetsPlugin(),
      modules.securityHeadersPlugin({
        fileRules: modules.GAME_FILE_RULES,
        heading:
          "Written by the build from Game Kit's game file rules and base policy, and the hashes " +
          "of each page's inline blocks.",
        pageRules: [
          {
            comment: "The landing page with optional platform analytics.",
            directives: modules.CLOUDFLARE_ANALYTICS_DIRECTIVES,
            path: "/",
          },
          modules.PLAY_PAGE_RULE,
        ],
      }),
    ],
    previewHost: undefined,
    repoRoot: import.meta.dirname,
    // GitHub's machine can take three times as long as this one, so only a stuck test reaches this.
    testTimeout: 30_000,
  }).then((config) => ({
    ...config,
    test: {
      ...config.test,
      // Workers that share modules hold more; a heap limit keeps four of them, and Vitest, inside
      // the check container's 4 GB.
      execArgv: ["--max-old-space-size=640"],
      // Each project names its own files; Vitest would add the shared list to them.
      include: [],
      projects: testProjects(import.meta.dirname),
      setupFiles: ["src/testSetup.ts"],
    },
  }));
