import { existsSync } from "node:fs";
import { join } from "node:path";

import { hashedIconUrl } from "@andornaut/game-kit/build/hashedIcons";
import { describe, expect, it } from "vitest";

import { CACHE_POLICY } from "../../pwa/cache/index.ts";
import { ICONS } from "./icons.ts";

const REPO = join(import.meta.dirname, "../../..");
// hashedIconsPlugin fails the build on a page or web app manifest icon ICONS does not list.
describe("ICONS", () => {
  it.each(ICONS)("has %s under public/", (url) => {
    expect(existsSync(join(REPO, "public", url))).toBe(true);
  });

  it("renames each icon to a URL the worker serves cache-first", () => {
    const hashed = ICONS.map((url) => hashedIconUrl("assets", url, "Ab12Cd34"));
    expect(hashed.filter((url) => !url.startsWith(CACHE_POLICY.hashedAssetPrefix))).toEqual([]);
  });
});
