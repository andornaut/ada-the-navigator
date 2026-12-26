import { svgText } from "../../src/lib/svgText.ts";
import { writeUiIcon } from "./ui-icon-sources.ts";

const equipment = {
  "icon-shop-engine-tuning": "M4 14a7 7 0 1 1 12 0Zm6-2 3-4M2 17h16",
  "icon-shop-radar":
    "M5.8 14.2a6 6 0 0 1 0-8.4M14.2 5.8a6 6 0 0 1 0 8.4M3 17a9.9 9.9 0 0 1 0-14M17 3a9.9 9.9 0 0 1 0 14",
  "icon-shop-shield": "M10 2l7 3v5c0 4-3 6.5-7 8.5C6 16.5 3 14 3 10V5Z",
  "icon-shop-ship-paint": "M2 3h13v5H2Zm13 2h3v6l-8 2v5",
  "icon-shop-tractor-beam": "M7.5 7.9 4.2 17.5m8.3-9.6 3.3 9.6",
};
const states = [
  ["", "#ead4aa"],
  ["-disabled", "#9a96ad"],
] as const;

for (const [key, path] of Object.entries(equipment)) {
  for (const [suffix, colour] of states) {
    const outline = `<path d="${path}" fill="none" stroke="${colour}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`;
    const shapes =
      key === "icon-shop-shield"
        ? `<g transform="translate(0 -.5)">${outline}<path fill="${colour}" d="M10 2v16.5C6 16.5 3 14 3 10V5Z"/></g>`
        : key === "icon-shop-tractor-beam"
          ? `${outline}<path fill="${colour}" d="M3.3 6.2Q5.8 5 7.1 5a3 3 0 0 1 5.8 0q1.3 0 3.8 1.2ZM7.9 13.3l1.7-1.7 2.1.6.8 1.9-1.5 1.7-2.2-.3Z"/>`
          : key === "icon-shop-radar"
            ? `${outline}<circle cx="10" cy="10" r="2" fill="${colour}"/>`
            : outline;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">${shapes}</svg>`;
    writeUiIcon(`${key}${suffix}`, svgText(svg));
  }
}
