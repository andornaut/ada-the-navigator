import { REPEAT_ARROW } from "./repeat-arrow.ts";
import { svgText } from "../../src/lib/svgText.ts";
import { writeUiIcon } from "./ui-icon-sources.ts";

const jobs = {
  activity: REPEAT_ARROW.d,
  delivery: "M2 4h16v3H2Z",
  hunt: "M13 8a5.3 5.3 0 1 1-10.6 0 5.3 5.3 0 0 1 10.6 0Zm-1.4 4.5 6 5.1",
  rescue: "M13 6v7a4.5 4.5 0 0 1-9 0l3-3m8-6a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  survey: "M2 5l5-2 5 2 6-2v12l-6 2-5-2-5 2Zm5-2v12m5-10v12m2-8 2 2m0-2-2 2",
} satisfies Record<string, string>;

const projects = {
  "channel-lights": "M4 16V7m12 9V7M2 17h4m8 0h4M2 6l1-2h3l1 2v3H2Zm11 0 1-2h3l1 2v3h-5Z",
  "courier-school": "M2 8l8-4 8 4-8 4Zm4 2v4c2 2 6 2 8 0v-4m3-1v5",
  "current-buoys":
    "M2 16.7q2.7-2.5 5.4 0t5.4 0 5.2 0M10 5.4v2.5M4.6 2.9q-1.7 2.1 0 4.2M15.4 2.9q1.7 2.1 0 4.2",
  "docking-bay": "M2.5 11.7V2.5h15v9.2M5.8 6.2h.01M14.2 6.2h.01",
  "greenhouse-ring": "M2 14a8 8 0 0 1 16 0Zm2 3h12m-6-4V8m0 3 3-2m-3 3-3-2",
  "hub-repairs": "M10 8a4 4 0 0 1 5-5l-2 2 1 2 2 1 2-2a4 4 0 0 1-5 5l-7 7-3-3Z",
  "loom-hall": "M2 8l8-4 8 4H2Zm2 1v7m12-7v7M2 17h16m-10 0v-5h4v5",
  "nursery-beacon":
    "M7.5 11.7l-2.1 5M12.5 11.7l2.1 5M3.3 17.5h13.4M10 1.3v1.6M3.8 3.3l1.4 1.2M16.2 3.3l-1.4 1.2",
  "practice-berth":
    "M3.9 8c1.5-1.8 3.6-3.2 6.1-3.2s4.6 1.4 6.1 3.2c-1.5 1.7-3.6 3.1-6.1 3.1S5.4 9.7 3.9 8ZM10 6.6v2.1M4 14h12l1.1 2.1H2.9Zm2 2.1v1m8-1v1",
  "quiet-crossing":
    "M1.9 15h3.2m-1.6 0V9.5m-.6 0h1.2v2H2.9ZM8 15h4m-2 0V7m-.8 0h1.6v4H9.2Zm5.7 8h3.2m-1.6 0V9.5m-.6 0h1.2v2h-1.2Z",
  "route-exchange": "M2.9 4h14.2M4 4v13m12-13v13M2.9 15h14.2M7 8v3m3-4v5m3-3v3",
  "salvage-beacons": "M6 17h8M7 14V9a3 3 0 0 1 6 0v5ZM3 6l2 2m12-2-2 2M10 2v2",
  "spare-beacon":
    "M5.4 11.7l-1.7 5M9.6 11.7l1.7 5M1.7 17.5h10.8M7.5 1.3v1.6M2.1 3.3l1.2 1.1M12.9 3.3l-1.2 1.1M16.6 10.2v4.6M14.3 12.5h4.6",
  "workshop-crane": "M4 17V3h13M4 3l6 4H4m12-4v8m-2 0h4v4h-4ZM2 17h5",
} satisfies Record<string, string>;

// Solid shapes drawn over a project's outline.
const projectFills: Readonly<Record<string, string>> = {
  "current-buoys":
    "M7.8 4.2a2.2 2.2 0 1 1 4.4 0 2.2 2.2 0 0 1-4.4 0ZM7.1 7.5h5.8l2.5 5.8q-2.5 2.1-5.4 0t-5.4 0Z",
  "docking-bay": "M10 5.8l2.2 3.8v2.9l4.2 2.9v2.1H3.6v-2.1l4.2-2.9V9.6Z",
  "nursery-beacon": "M5.8 10.8V9.2a4.2 4.2 0 0 1 8.4 0v1.6Z",
  "spare-beacon": "M3.8 10.8V9.2a3.7 3.7 0 0 1 7.4 0v1.6Z",
};

const states = [
  ["", "#ead4aa"],
  ["-disabled", "#9a96ad"],
] as const;

for (const [family, glyphs] of Object.entries({ job: jobs, project: projects })) {
  for (const [key, path] of Object.entries(glyphs)) {
    for (const [suffix, colour] of states) {
      const outline = `<path d="${path}" fill="none" stroke="${colour}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
      const fill =
        family === "job" && key === "delivery"
          ? "M3 8h14v9H3Zm4 2.5v1.6h6v-1.6Z"
          : family === "project"
            ? projectFills[key]
            : undefined;
      const detail = fill ? `<path fill="${colour}" fill-rule="evenodd" d="${fill}"/>` : "";
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">${outline}${detail}</svg>`;
      writeUiIcon(`icon-${family}-${key}${suffix}`, svgText(svg));
    }
  }
}

// The Repeatable status icon: the activity glyph's repeat arrow at 12 px, its stroke weighted as
// the 12 x 8 check beside Owned (2.4 on the 20 grid). Its cream fill is the file's default only:
// the runtime draws it as a mask in its row's text colour (art/shop.md "Repeatable mark").
writeUiIcon(
  "icon-repeat-12",
  svgText(
    `<svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 20 20" aria-hidden="true"><path d="${REPEAT_ARROW.d}" fill="none" stroke="${states[0][1]}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  ),
);
