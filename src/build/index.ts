// What vite.config.ts's plugins take from the repository's code, in one module so the kit's
// gameViteConfig loads it through a single Vite module runner, which resolves @andornaut/game-kit
// as the app does.
export { authoredGeometryChunk } from "./authoredGeometry.ts";
export { downloadSizeAssetsPlugin } from "./downloadSizeAssets.ts";
export { bootProgressPlugin } from "./pages/bootProgress.ts";
export { homePagePlugin, webManifestPlugin } from "./pages/homePage.ts";
export { ICONS } from "./pages/icons.ts";
export { sitePages } from "./pages/sitePages.ts";
export { PHASER_BUILD } from "./phaserBuild.ts";
export { precachePlugin } from "./precache/precachePlugin.ts";
export {
  generatedStylesheetModulePlugin,
  generatedStylesheetTransformPlugin,
} from "@andornaut/game-kit/build/generatedStylesheetPlugin";
export { hashedIconsPlugin } from "@andornaut/game-kit/build/hashedIconsPlugin";
export { phaserBuildPlugin } from "@andornaut/game-kit/build/phaserBuildPlugin";
export {
  CLOUDFLARE_ANALYTICS_DIRECTIVES,
  GAME_FILE_RULES,
  PLAY_PAGE_RULE,
} from "@andornaut/game-kit/build/securityHeaders";
export { securityHeadersPlugin } from "@andornaut/game-kit/build/securityHeadersPlugin";
