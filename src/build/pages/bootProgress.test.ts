import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { BOOT_PROGRESS, bootProgressHtml } from "./bootProgress.ts";

const PLAY_PAGE = readFileSync(new URL("../../../pages/play/index.html", import.meta.url), "utf8");

describe("the Play page's pre-script loading bar", () => {
  it("fills the page's markers with an inline style block ahead of the splash stylesheet", () => {
    const html = bootProgressHtml(PLAY_PAGE);
    expect(html).not.toContain("%BOOT_PROGRESS");
    expect(html.indexOf(`<style>\n${BOOT_PROGRESS.css}</style>`)).toBeGreaterThan(-1);
    expect(html.indexOf("<style>")).toBeLessThan(html.indexOf("bootSplash.css"));
    expect(html).toContain(BOOT_PROGRESS.html);
  });

  it("keeps style text out of attributes, so a self and hash style policy admits it", () => {
    expect(BOOT_PROGRESS.html).not.toMatch(/\sstyle=/u);
    expect(BOOT_PROGRESS.html).toMatch(/^<div id="boot-progress" class="progress-bar"/u);
    expect(BOOT_PROGRESS.html).toContain('aria-label="Ada the Navigator"');
    expect(BOOT_PROGRESS.html).toMatch(/<div class="boot-progress-rule"><\/div><\/div>$/u);
  });

  it("spans the bar's containing width and two boot units down", () => {
    expect(BOOT_PROGRESS.css).toContain("width: calc(720 * calc(100% / 720));");
    expect(BOOT_PROGRESS.css).toContain("height: calc(2 * var(--boot-unit));");
  });

  it("refuses a page with only one marker and leaves other pages alone", () => {
    expect(() => bootProgressHtml("<head><!-- %BOOT_PROGRESS_STYLE% --></head>")).toThrow(
      "or neither",
    );
    expect(bootProgressHtml("<p>No bar</p>")).toBe("<p>No bar</p>");
  });
});
