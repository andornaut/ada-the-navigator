import { svgText } from "../../src/lib/svgText.ts";
import { writeUiIcon } from "./ui-icon-sources.ts";

const ink = "#181425";

function stroked(path: string, colour: string, width: number): string {
  return `<path d="${path}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
}

function writeIcon(key: string, shapes: string, size = 20): void {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">${shapes}</svg>`;
  writeUiIcon(`icon-${key}`, svgText(svg));
}

// A black disc with a pink rim, so its shape reads on the item notice's ink chip, the pink
// hologram ring and the dark hub.
const holodisk = `<circle cx="10" cy="10" r="8.3" fill="#2a2536" stroke="#e868c8" stroke-width="1.5"/><circle cx="10" cy="10" r="4.9" fill="#e868c8"/><circle cx="10" cy="10" r="2" fill="${ink}"/><path d="M4.1 9a6 6 0 0 1 5.4-5.2" fill="none" stroke="#4a4358" stroke-width="1.45" stroke-linecap="round"/>`;
const rimShade = `<path d="M16.8 10.8a6.9 6.9 0 0 1-5.5 5.9" fill="none" stroke="${ink}" stroke-width="1.65" stroke-linecap="round"/>`;
// The reviewed Shop icon omits the secondary rim shade in its 16 px slot.
writeIcon("holodisk", holodisk, 16);
writeIcon("holodisk-20", holodisk + rimShade);

// The disabled counterparts keep each icon's ink edge and take the disabled mark colour, with
// the carry case's lower half shaded and its latch in the disabled face colour.
const disabledMark = "#9a96ad";
const disabledFace = "#2f2d3d";
// Any item Ada carries or looks for: a carry case, drawn centred in its frame.
const cargo = (lid: string, base: string, handle: string, latch: string) => {
  const grip = "M7 7V4.8a1.4 1.4 0 0 1 1.4-1.4h3.2A1.4 1.4 0 0 1 13 4.8V7";
  return (
    `<path d="${grip}" fill="none" stroke="${ink}" stroke-width="4"/><path d="${grip}" fill="none" stroke="${handle}" stroke-width="1.7"/>` +
    `<rect x="1.8" y="6.6" width="16.4" height="11.4" rx="1.8" fill="${lid}" stroke="${ink}" stroke-width="1.4"/>` +
    `<path d="M2.5 12.2h15v4a1.1 1.1 0 0 1-1.1 1.1H3.6a1.1 1.1 0 0 1-1.1-1.1Z" fill="${base}"/>` +
    `<rect x="8" y="10.4" width="4" height="3.8" rx="0.7" fill="${latch}"/>`
  );
};
writeIcon("cargo-20", cargo("#feae34", "#c9781c", "#ffd27a", "#fff3d6"));
writeIcon("cargo-20-disabled", cargo(disabledMark, "#77738a", disabledMark, disabledFace));

// The charts Ada holds to sell: a folded map in three panels, its trail ending at a cross.
const chart =
  `<path d="M2 4.9 7.2 2.8 12.4 4.9 18 2.8V15.1L12.4 17.2 7.2 15.1 2 17.2Z" fill="#4fd0c0" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round" paint-order="stroke"/>` +
  `<path d="M7.2 2.8 12.4 4.9V17.2L7.2 15.1Z" fill="#2b9d95"/><path d="M12.4 4.9 18 2.8V15.1L12.4 17.2Z" fill="#43c0b2"/>` +
  `<path d="M3.8 12.6 5.6 11M8.4 10.2 10.6 11.2" fill="none" stroke="#d6fff4" stroke-width="1.3" stroke-linecap="round"/>` +
  `<path d="M13.9 8.3 16.6 11.2M16.6 8.3 13.9 11.2" fill="none" stroke="#fff3d6" stroke-width="1.6" stroke-linecap="round"/>`;
writeIcon("chart-20", chart);

const tow = "M13 7.2v6a3.5 3.5 0 0 1-7 0v-1l2 2m7-9a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z";
writeIcon("tow-20", stroked(tow, ink, 4) + stroked(tow, "#b8bfc9", 1.8));
writeIcon("tow-20-disabled", stroked(tow, ink, 4) + stroked(tow, disabledMark, 1.8));
