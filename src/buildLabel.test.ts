/// <reference types="@andornaut/game-kit/build/buildInfo" />
import { readFileSync } from "node:fs";

import { CI_COMMIT_VARIABLE } from "@andornaut/game-kit/build/buildVersion";
import { buildLabel } from "@andornaut/game-kit/runtime/web/buildLabel";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BUILD_LABEL } from "./buildLabel.ts";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };
const SHA = "0123456789abcdef0123456789abcdef01234567";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("the build label", () => {
  it("shows package.json's version and this build's commit in the kit's format", () => {
    expect(__APP_VERSION__).toBe(version);
    expect(BUILD_LABEL).toBe(`v${version} · ${__COMMIT__}`);
    expect(buildLabel("1.2.3", "89abcdef")).toBe("v1.2.3 · 89abcdef");
    // The checks pass the checked revision, so this run's build names it.
    const given = process.env[CI_COMMIT_VARIABLE];
    expect(__COMMIT__).toBe(given ? given.slice(0, 8) : __COMMIT__);
    expect(__COMMIT__).toMatch(/^(?:[0-9a-f]{8}|dev)$/);
  });

  // Each config loads the build entry's modules afresh, so each mode has its own test.
  // The first fresh load of vite.config.ts and its plugins takes about 3 s locally.
  it(
    "builds with the deploy gate's commit, shortened to 8 characters",
    { timeout: 30_000 },
    async () => {
      vi.stubEnv(CI_COMMIT_VARIABLE, SHA);
      const { default: pending } = await import("../vite.config.ts");
      const config = await pending({ command: "serve", mode: "test" });
      const devPrecache = (config.plugins as { name: string; apply?: unknown }[]).find(
        (plugin) => plugin.name === "game-kit-precache",
      );
      expect(devPrecache?.apply).toBe("build");
      expect(config.define).toMatchObject({
        __APP_VERSION__: JSON.stringify(version),
        __BUILD_ID__: "undefined",
        __COMMIT__: JSON.stringify("01234567"),
      });
    },
  );

  it("applies the precache producer to a production build", async () => {
    vi.stubEnv(CI_COMMIT_VARIABLE, SHA);
    const { default: pending } = await import("../vite.config.ts");
    const production = await pending({ command: "build", mode: "production" });
    const precache = (production.plugins as { name: string; apply?: unknown }[]).find(
      (plugin) => plugin.name === "game-kit-precache",
    );
    expect(precache?.apply).toBe("build");
  });
});
