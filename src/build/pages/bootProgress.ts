import { progressBarMarkup } from "@andornaut/game-kit/runtime/web/progress/dom/progressBar";
import type { Plugin } from "vite";

import { BAR_STYLE, BAR_TIMING, FRAME, LOADING_BAR } from "../../data/loadingBar.ts";

const STYLE_MARKER = "<!-- %BOOT_PROGRESS_STYLE% -->";
const MARKUP_MARKER = "<!-- %BOOT_PROGRESS% -->";

// The Play page's loading bar before any script runs: Game Kit's pending markup with the script
// bar's look, its fill and track band 2 logical px high. Each logical px is 1/720 of the bar's
// containing width across and --boot-unit down (bootSplash.css), so the bar spans the view.
// bootSplash.css, linked after the generated rules, fixes the bar to the view, positions the ink
// rule element below the band and offsets the segment's travel.
export const BOOT_PROGRESS = progressBarMarkup({
  frame: { ...FRAME, height: LOADING_BAR.fillHeight },
  id: "boot-progress",
  label: "Ada the Navigator",
  style: BAR_STYLE,
  timing: BAR_TIMING,
  trailingHtml: '<div class="boot-progress-rule"></div>',
  unit: { x: `calc(100% / ${FRAME.width})`, y: "var(--boot-unit)" },
});

// A page's markers replaced by the bar's rules, as an inline style block the CSP admits by hash,
// and its markup. A page with one marker and not the other fails.
export function bootProgressHtml(html: string): string {
  const style = html.includes(STYLE_MARKER);
  if (style !== html.includes(MARKUP_MARKER)) {
    throw new Error(`A page must hold both ${STYLE_MARKER} and ${MARKUP_MARKER}, or neither`);
  }
  return style
    ? html
        .replace(STYLE_MARKER, () => `<style>\n${BOOT_PROGRESS.css}</style>`)
        .replace(MARKUP_MARKER, () => BOOT_PROGRESS.html)
    : html;
}

// Fills the markers before Vite processes the page, so its inline style block goes through the
// CSS pipeline and stays ahead of the linked stylesheets.
export function bootProgressPlugin(): Plugin {
  return {
    name: "ada-boot-progress",
    transformIndexHtml: { handler: bootProgressHtml, order: "pre" },
  };
}
