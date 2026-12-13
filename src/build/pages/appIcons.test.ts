import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { decodePng } from "@andornaut/art-kit/build/png";
import { webManifestPlugin } from "@andornaut/game-kit/build/webManifestPlugin";
import { expect, it } from "vitest";

import { HOME_COPY } from "../../data/homeCopy.ts";
import { homePageHtml } from "./homePage.ts";

const root = fileURLToPath(new URL("../../..", import.meta.url));

type GenerateBundle = (
  this: { error(message: string): never },
  options: unknown,
  bundle: Record<string, { source: string | Uint8Array; type: "asset" }>,
) => void;

// The manifest and the pages as the build writes them, with the landing page's copy filled in.
function manifestJson() {
  const fileName = "manifest.webmanifest";
  const bundle = {
    [fileName]: {
      source: readFileSync(resolve(root, "public", fileName), "utf8"),
      type: "asset" as const,
    },
  };
  const plugin = webManifestPlugin({ value: HOME_COPY.description });
  const generateBundle = plugin.generateBundle as GenerateBundle;
  generateBundle.call(
    {
      error(message) {
        throw new Error(message);
      },
    },
    {},
    bundle,
  );
  return JSON.parse(String(bundle[fileName].source));
}
const pageHtml = (page: string) =>
  homePageHtml(HOME_COPY, readFileSync(resolve(root, page), "utf8"));

// A PNG's width x height.
function pngSize(file: Buffer): string {
  const { height, width } = decodePng(file);
  return `${width}x${height}`;
}

interface ManifestIcon {
  purpose: string;
  sizes: string;
  src: string;
  type: string;
}

it("uses one play-route app identity", () => {
  const manifest = manifestJson();
  expect(manifest.id).toBe("/play/");
  expect(manifest.start_url).toBe("/play/");
  expect(manifest.scope).toBe("/");
  expect(
    new URL(manifest.start_url, "https://example.invalid").pathname.startsWith(manifest.scope),
  ).toBe(true);
});

it("gives both pages the manifest's theme colour, so the installed app's colour never changes", () => {
  const manifest = manifestJson();
  expect(manifest.background_color).toBe(manifest.theme_color);
  for (const page of ["pages/index.html", "pages/play/index.html"]) {
    const html = pageHtml(page);
    const colours = [...html.matchAll(/<meta\s+name="theme-color"\s+content="([^"]+)"/gu)];
    expect(
      colours.map((match) => match[1]),
      page,
    ).toEqual([manifest.theme_color]);
  }
});

it("names the installed app in full and describes it as the landing page does", () => {
  const manifest = manifestJson();
  const landing = pageHtml("pages/index.html");
  const description = /<meta\s+name="description"\s+content="([^"]+)"/u.exec(landing)?.[1];
  expect(manifest.name).toBe("Ada the Navigator");
  expect(manifest.short_name).toBe(manifest.name);
  expect(description).toBeDefined();
  expect(manifest.description).toBe(description);
  expect(description).toBe(HOME_COPY.description);
  expect(landing).toContain(`<p class="site-subline">${HOME_COPY.description}</p>`);
});

it.each(["pages/index.html", "pages/play/index.html"])(
  "lets %s run as a full-screen home-screen app under the game's name",
  (page) => {
    const html = pageHtml(page);
    const meta = Object.fromEntries(
      Array.from(
        html.matchAll(/<meta\s+name="([^"]+)"\s+content="([^"]*)"/gu),
        ([, name, content]) => [name, content],
      ),
    );
    expect(meta).toMatchObject({
      "apple-mobile-web-app-capable": "yes",
      "apple-mobile-web-app-status-bar-style": "black-translucent",
      "apple-mobile-web-app-title": "Ada the Navigator",
      "mobile-web-app-capable": "yes",
      "theme-color": "#292734",
    });
  },
);

it("declares correctly sized local any and maskable PNGs", () => {
  const manifest = manifestJson();
  const icons = manifest.icons as ManifestIcon[];
  expect(icons.map(({ purpose, sizes }) => `${purpose}:${sizes}`).sort()).toEqual([
    "any:192x192",
    "any:512x512",
    "maskable:512x512",
  ]);
  for (const icon of icons) {
    expect(icon.src.startsWith("/art/app-icon/")).toBe(true);
    expect(icon.type).toBe("image/png");
    expect(pngSize(readFileSync(resolve(root, "public", `.${icon.src}`)))).toBe(icon.sizes);
  }
  const favicon = readFileSync(resolve(root, "public/art/app-icon/favicon.ico"));
  expect(favicon.readUInt16LE(0)).toBe(0);
  expect(favicon.readUInt16LE(2)).toBe(1);
  const sizes = Array.from({ length: favicon.readUInt16LE(4) }, (_, index) => {
    const start = 6 + index * 16;
    return `${favicon[start] || 256}x${favicon[start + 1] || 256}`;
  });
  expect(sizes.sort()).toEqual(["16x16", "32x32"]);
});

it.each(["pages/index.html", "pages/play/index.html"])(
  "links %s to the favicon and sized PNG icons that exist",
  (page) => {
    const html = readFileSync(resolve(root, page), "utf8");
    const links = Array.from(
      html.matchAll(/<link\s+rel="(icon|apple-touch-icon)"[^>]*>/gu),
      ([tag]) => ({
        href: /href="([^"]+)"/u.exec(tag)?.[1] ?? "",
        rel: /rel="([^"]+)"/u.exec(tag)?.[1] ?? "",
        sizes: /sizes="([^"]+)"/u.exec(tag)?.[1] ?? "",
      }),
    );
    expect(links.map(({ rel, sizes }) => `${rel}:${sizes}`)).toEqual([
      "icon:any",
      "icon:32x32",
      "icon:16x16",
      "apple-touch-icon:180x180",
    ]);
    for (const { href, sizes } of links) {
      expect(href.startsWith("/art/app-icon/")).toBe(true);
      const file = readFileSync(resolve(root, "public", `.${href}`));
      if (sizes !== "any") {
        expect(pngSize(file), href).toBe(sizes);
      }
    }
  },
);
