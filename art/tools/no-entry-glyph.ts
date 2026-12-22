import { readFileSync } from "node:fs";

import { EDGE_MARKER_GLYPHS } from "../../src/data/edgeMarkers.ts";
import { svgText } from "../../src/lib/svgText.ts";
import { writeUiIcon } from "./ui-icon-sources.ts";

// The refusal glyph (art/controls.md "Refusal notice"): the guard's no-entry sign from the edge
// markers (art/space-palette.md "Threat discs"), drawn at its 1x size as a UI icon. A threat red
// disc carries an ink bar across its centre over an ink disc one outline wider, the same
// geometry and colours the guard's marker draws in space. Writes public/art/ui/icons/ui-no-entry.svg.
const art = new URL("../../public/art/", import.meta.url);
const palette = JSON.parse(readFileSync(new URL("space-palette.json", art), "utf8")) as {
  colors: { threat: string };
};
const galaxies = JSON.parse(readFileSync(new URL("galaxies.json", art), "utf8")) as {
  lightField: { ink: string; markerOutline: number };
};

const { bar, disc } = EDGE_MARKER_GLYPHS.guard;
const { ink, markerOutline } = galaxies.lightField;
const red = palette.colors.threat.toLowerCase();
const size = disc + 2 * markerOutline;
const centre = size / 2;

// The bar's corners stay inside the red disc, so the bar never meets the ink outline.
const cornerReach = Math.hypot(bar.width / 2, bar.height / 2);
if (cornerReach >= disc / 2) {
  throw new Error(`no-entry glyph: the bar reaches ${cornerReach.toFixed(2)} past the disc`);
}

writeUiIcon(
  "ui-no-entry",
  svgText(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true">`,
      `  <circle cx="${centre}" cy="${centre}" r="${centre}" fill="${ink}" />`,
      `  <circle cx="${centre}" cy="${centre}" r="${disc / 2}" fill="${red}" />`,
      `  <rect x="${centre - bar.width / 2}" y="${centre - bar.height / 2}" width="${bar.width}" height="${bar.height}" fill="${ink}" />`,
      "</svg>",
      "",
    ].join("\n"),
  ),
);
