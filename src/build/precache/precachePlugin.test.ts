import type { PrecachePluginOptions } from "@andornaut/game-kit/build/precachePlugin";
import { expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({ options: undefined as PrecachePluginOptions | undefined }));
vi.mock("@andornaut/game-kit/build/precachePlugin", () => ({
  precachePlugin: (options: PrecachePluginOptions) => {
    captured.options = options;
    return { name: "public-precache-port" };
  },
}));
import { bootUrls, precachePlugin } from "./precachePlugin.ts";

it("forwards the build identity, boot files and grouped first install to the kit's producer", async () => {
  const full = "1".repeat(40);
  const discovery = {
    sounds: {},
    urls: ["/art/a.svg", "/art/manifest.json", "/art/z.svg", "/assets/main.js", "/play/"],
  };
  precachePlugin({
    buildId: full,
    pageHtmlFile: "play/index.html",
    serviceWorkerSource: "/source/worker.ts",
  });
  const options = captured.options!;
  expect(options.buildId).toBe(full);
  expect(options.packs).toBeUndefined();
  expect(Object.hasOwn(options, "wholeBuild")).toBe(false);
  expect(options.omitDecodedGroupCopies).toBeUndefined();
  expect(options.groupedFirstInstall!.deferDynamicImports).toBe(true);
  const archiveOnly = (url: string) =>
    options.groupedFirstInstall!.archiveOnly!({ isEmittedOutsideStaticClosure: () => false }, url);
  expect(archiveOnly("/art/manifest.json")).toBe(true);
  expect(archiveOnly("/art/previews/card-sunflower.png")).toBe(true);
  for (const direct of [
    "/play/",
    "/assets/play-Abc012_-.js",
    "/sw.js",
    "/site.css",
    "/art/portraits/ada.png",
    "/art/ui/fonts/adaui/AdaUI-Bold.woff2",
    "/art/ui/fonts/adaui/AdaUI-Regular.woff2",
    "/art/ui/icons/icons-16x16.svg",
  ]) {
    expect(archiveOnly(direct)).toBe(false);
  }
  const updateGroup = (url: string) => options.updateGroup!({ isDynamicOnly: () => false }, url);
  const playGroup = updateGroup("/play/");
  expect(updateGroup("/assets/play-Abc012_-.js")).toBe(playGroup);
  expect(updateGroup("/assets/play-wxy98745.js")).toBe(playGroup);
  for (const separate of [
    "/",
    "/assets/play.js",
    "/assets/play-Abc012_-.css",
    "/assets/play-feature-Abc012_-.js",
    "/assets/launch-Abc012_-.js",
    "/assets/main-Abc012_-.js",
  ]) {
    expect(updateGroup(separate)).not.toBe(playGroup);
  }
  expect(updateGroup("/assets/main-Abc012_-.js")).toBe(updateGroup("/assets/main-wxy98745.js"));
  expect(updateGroup("/assets/launch-Abc012_-.js")).not.toBe(
    updateGroup("/assets/main-Abc012_-.js"),
  );
  expect(updateGroup("/assets/art/app-icon/mask-Abc012_-.svg")).toBe("app-icons");
  expect(updateGroup("/art/previews/card-sunflower.png")).toBe("art:previews:0");
  expect(updateGroup("/art/manifest.json")).toMatch(/^art:core:[0-2]$/u);
  expect(updateGroup("/art/whales/whale-0.svg")).toMatch(/^art:whales:[0-3]$/u);
  expect(Object.hasOwn(options, "verifiedJsonBodies")).toBe(false);
  const files = vi.fn(async () => ["/art/app-icon/mask.svg", "/art/z.svg", "/art/a.svg"]);
  expect(await options.publicFiles!({ files, read: vi.fn() })).toEqual([
    "/art/a.svg",
    "/art/z.svg",
  ]);
  expect(files).toHaveBeenCalledWith("/art");
  options.hashedFiles!((url) =>
    url === "/art/manifest.json"
      ? new TextEncoder().encode('{"assets":[{"path":"/art/a.svg"},{"path":"/art/gone.svg"}]}')
      : undefined,
  );
  expect(options.boot!(discovery)).toEqual(["/art/a.svg", "/art/manifest.json", "/assets/main.js"]);
});

it("weights boot by the build output, the core art manifest and the files core names", () => {
  const read = vi.fn(() => ({ assets: [{ path: "/art/b.svg" }, { path: 3 }, {}] }));
  expect(
    bootUrls(read, { sounds: {}, urls: ["/art/b.svg", "/art/c.svg", "/assets/x.css"] }),
  ).toEqual(["/art/b.svg", "/art/manifest.json", "/assets/x.css"]);
  expect(read).toHaveBeenCalledWith("/art/manifest.json");
});

it("preserves the public production rejection for missing clean Git identity", async () => {
  const actual = await vi.importActual<typeof import("@andornaut/game-kit/build/precachePlugin")>(
    "@andornaut/game-kit/build/precachePlugin",
  );
  const plugin = actual.precachePlugin({
    buildId: "2".repeat(40),
    pageHtmlFile: "play/index.html",
    policy: { cacheNamePrefix: "test-", hashedAssetPrefix: "/assets/" },
    serviceWorkerSource: "/source/worker.ts",
  });
  const hook = plugin.configResolved as (config: {
    build: { assetsDir: string };
    define: object;
    root: string;
  }) => void;
  const config = {
    build: { assetsDir: "assets" },
    define: {},
    root: "/tmp/no-release-git-identity",
  };
  expect(() => hook(config)).toThrow("matching clean source and full buildId");
});
