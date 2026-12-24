/// <reference types="@andornaut/game-kit/build/buildInfo" />
import { readFileSync } from "node:fs";

import { CI_COMMIT_VARIABLE } from "@andornaut/game-kit/build/buildVersion";
import { buildLabel } from "@andornaut/game-kit/runtime/web/buildLabel";
import { describe, expect, it } from "vitest";

import { BUILD_LABEL } from "./buildLabel.ts";

const { version } = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as { version: string };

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
});
