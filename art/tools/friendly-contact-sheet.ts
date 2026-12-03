// Review sheet of the friendly object producer: `node art/tools/friendly-contact-sheet.ts <dir>
// [scale ...]` writes `<dir>/friendly-objects.svg`, every frame of each object at the given display
// scales (1 and 2 by default) on its galaxy's field with the 1 px ink keyline; the objects every
// galaxy shows are on the lightest field and on Phantom's. A 42 px square beside each row is Ada's
// frame. The ring gate rows show each axis lit and dark with a stand-in for Ada between the back
// and front layers, then each layer alone. `<dir>/friendly-craft.svg` shows each craft's 16
// headings at the same scales on its home galaxy's field, blink frames B after frames A, and the
// finale allies again on Phantom's field. `<dir>/friendly-pickup-loops.svg` shows each animated
// pickup's strip, frame by frame, at 1x and 4x on the lightest field and on Phantom's, with its
// loop's timings.
import { mkdirSync, writeFileSync } from "node:fs";

import { DISPLAY_SCALE } from "./crafts.ts";
import { type CraftFrame, type DrawnCraft, drawnCrafts } from "./friendly-craft.ts";
import { type DrawnObject, drawnObjects, drawGates, type GateFrame } from "./friendly.ts";

const INK = "#181425";
const FIELDS = {
  sunflower: { name: "Sunflower", field: "#D8C994", edge: INK },
  cartwheel: { name: "Cartwheel", field: "#BC9D90", edge: INK },
  whirlpool: { name: "Whirlpool", field: "#B8CEC4", edge: INK },
  needle: { name: "Needle", field: "#C6BBA6", edge: INK },
  andromeda: { name: "Andromeda", field: "#9298B5", edge: INK },
  phantom: { name: "Phantom", field: "#514955", edge: INK },
} as const;
type Field = keyof typeof FIELDS;
const GAP = 8;
const LABEL = 14;
const ADA = 42;

function main() {
  const [out, ...rest] = process.argv.slice(2);
  if (!out) throw new Error("Usage: node art/tools/friendly-contact-sheet.ts <dir> [scale ...]");
  const scales = rest.length ? rest.map(Number) : [1, 2];
  const objects = drawnObjects();
  const bands: { field: Field; members: DrawnObject[] }[] = [
    ...(["sunflower", "phantom"] as const).map((field) => ({
      field,
      members: objects.filter(({ manifest }) => manifest === "core"),
    })),
    ...(["sunflower", "cartwheel", "whirlpool", "andromeda", "needle", "phantom"] as const).map(
      (field) => ({
        field,
        members: objects.filter(({ manifest }) => manifest === field),
      }),
    ),
  ];
  const parts: string[] = [];
  let y = 0;
  let width = 0;
  for (const { field, members } of bands) {
    const { name, field: fill, edge } = FIELDS[field];
    const top = y;
    const rows: string[] = [];
    y += GAP;
    for (const object of members) {
      rows.push(
        `<text x="${GAP}" y="${y + 10}" font-family="DejaVu Sans" font-size="10" fill="${edge}">${name}: ${object.name} (${object.drawn.map(({ id }) => id).join(", ")})</text>`,
      );
      y += LABEL;
      let x = GAP;
      let tall = ADA;
      rows.push(
        `<rect x="${x + 0.5}" y="${y + 0.5}" width="${ADA}" height="${ADA}" fill="none" stroke="${edge}" stroke-opacity="0.4"/>`,
      );
      x += ADA + GAP;
      for (const scale of scales) {
        const [w, h] = [
          object.width * DISPLAY_SCALE * scale,
          object.height * DISPLAY_SCALE * scale,
        ];
        for (const { silhouette, svg } of object.drawn) {
          const inner = svg.replace(/^<svg[^>]*>|<title>.*?<\/title>|<\/svg>$/gu, "");
          // One display px of edge at 1x, outside the silhouette.
          const keyline = `<path d="${silhouette}" fill="none" stroke="${edge}" stroke-width="${2 / DISPLAY_SCALE}" stroke-linejoin="miter" stroke-miterlimit="2.5"/>`;
          rows.push(
            `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${object.width} ${object.height}" overflow="visible">${keyline}${inner}</svg>`,
          );
          x += w + GAP;
        }
        tall = Math.max(tall, h);
      }
      width = Math.max(width, x);
      y += tall + GAP;
    }
    parts.push(`<rect x="0" y="${top}" width="100%" height="${y - top}" fill="${fill}"/>`, ...rows);
  }
  // Ring gates on Needle's field.
  {
    const { name, field: fill, edge } = FIELDS.needle;
    const gates = drawGates();
    const frame = 288;
    const top = y;
    const rows: string[] = [];
    const layerArt = ({ silhouette, svg }: GateFrame, x: number, size: number) => {
      const inner = svg.replace(/^<svg[^>]*>|<title>.*?<\/title>|<\/svg>$/gu, "");
      const keyline = `<path d="${silhouette}" fill="none" stroke="${edge}" stroke-width="${2 / DISPLAY_SCALE}" stroke-linejoin="miter" stroke-miterlimit="2.5"/>`;
      return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${frame} ${frame}" overflow="visible">${keyline}${inner}</svg>`;
    };
    // A 42 px dart heading screen right: Ada's frame size, not her art.
    const ada = (x: number, size: number, scale: number) => {
      const [cx, cy] = [x + size / 2, y + size / 2];
      const p = (dx: number, dy: number) => `${cx + dx * scale},${cy + dy * scale}`;
      return `<polygon points="${p(-17, -8)} ${p(19, 0)} ${p(-17, 8)} ${p(-11, 0)}" fill="#FFFFFF" stroke="${edge}" stroke-width="${scale}"/><circle cx="${cx - 2 * scale}" cy="${cy}" r="${3.5 * scale}" fill="#2585D0"/>`;
    };
    y += GAP;
    for (const scale of scales) {
      const size = frame * DISPLAY_SCALE * scale;
      for (const [label, state, layers, ship] of [
        ["lit, Ada between the layers", "lit", ["back", "front"], true],
        ["dark, Ada between the layers", "dark", ["back", "front"], true],
        ["lit back layer", "lit", ["back"], false],
        ["lit front layer", "lit", ["front"], false],
      ] as const) {
        rows.push(
          `<text x="${GAP}" y="${y + 10}" font-family="DejaVu Sans" font-size="10" fill="${edge}">${name}: ring gate, ${label}, axes 0 to 4, ${scale}x</text>`,
        );
        y += LABEL;
        let x = GAP;
        for (let orientation = 0; orientation < 5; orientation++) {
          const pick = (layer: string) =>
            gates.frames.find(
              (f) => f.state === state && f.orientation === orientation && f.layer === layer,
            )!;
          rows.push(layerArt(pick(layers[0]), x, size));
          if (ship) rows.push(ada(x, size, scale));
          if (layers[1]) rows.push(layerArt(pick(layers[1]), x, size));
          x += size + GAP;
        }
        width = Math.max(width, x);
        y += size + GAP;
      }
    }
    parts.push(`<rect x="0" y="${top}" width="100%" height="${y - top}" fill="${fill}"/>`, ...rows);
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(
    `${out}/friendly-objects.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(width, 420)}" height="${y}">${parts.join("")}</svg>\n`,
  );
}

// Every craft's headings, eight to a row.
function craftSheet(out: string, scales: readonly number[]) {
  const crafts = drawnCrafts();
  const parts: string[] = [];
  const perRow = 8;
  let y = 0;
  let width = 420;
  const band = (field: Field, members: readonly DrawnCraft[], yaws: readonly number[]) => {
    const { name, field: fill, edge } = FIELDS[field];
    const top = y;
    const rows: string[] = [];
    const art = ({ silhouette, svg }: CraftFrame, frame: number, x: number, size: number) => {
      const inner = svg.replace(/^<svg[^>]*>|<title>.*?<\/title>|<\/svg>$/gu, "");
      const keyline = `<path d="${silhouette}" fill="none" stroke="${edge}" stroke-width="${2 / DISPLAY_SCALE}" stroke-linejoin="miter" stroke-miterlimit="2.5"/>`;
      return `<svg x="${x}" y="${y}" width="${size}" height="${size}" viewBox="0 0 ${frame} ${frame}" overflow="visible">${keyline}${inner}</svg>`;
    };
    y += GAP;
    for (const craft of members) {
      const [x0, y0, x1, y1] = craft.frames[0]!.drawn;
      const drawn = `${Math.round((x1 - x0) * DISPLAY_SCALE)} x ${Math.round((y1 - y0) * DISPLAY_SCALE)}`;
      rows.push(
        `<text x="${GAP}" y="${y + 10}" font-family="DejaVu Sans" font-size="10" fill="${edge}">${name}: ${craft.title} (craft-${craft.name}), frame ${craft.frame}, drawn ${drawn} px at heading 0</text>`,
      );
      y += LABEL;
      const shown = craft.frames.filter(({ yaw }) => yaws.includes(yaw));
      for (const scale of scales) {
        const size = craft.frame * DISPLAY_SCALE * scale;
        for (let start = 0; start < shown.length; start += perRow) {
          let x = GAP;
          if (scale === scales[0] && start === 0) {
            rows.push(
              `<rect x="${x + 0.5}" y="${y + 0.5}" width="${ADA}" height="${ADA}" fill="none" stroke="${edge}" stroke-opacity="0.4"/>`,
            );
          }
          x += ADA + GAP;
          for (const frame of shown.slice(start, start + perRow)) {
            rows.push(art(frame, craft.frame, x, size));
            x += size + GAP;
          }
          width = Math.max(width, x);
          y += Math.max(size, start === 0 ? ADA : 0) + GAP;
        }
      }
    }
    parts.push(`<rect x="0" y="${top}" width="100%" height="${y - top}" fill="${fill}"/>`, ...rows);
  };
  const all = Array.from({ length: 16 }, (_, yaw) => yaw);
  for (const field of [
    "sunflower",
    "cartwheel",
    "whirlpool",
    "needle",
    "andromeda",
    "phantom",
  ] as const) {
    band(
      field,
      crafts.filter(({ galaxy }) => galaxy === field),
      all,
    );
  }
  band(
    "phantom",
    crafts.filter(({ galaxy, manifest }) => manifest === "phantom" && galaxy !== "phantom"),
    [0, 4, 8, 12],
  );
  writeFileSync(
    `${out}/friendly-craft.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}">${parts.join("")}</svg>\n`,
  );
}

// Each animated pickup's strip frames at 1x and 4x, on a light field and on Phantom's.
function pickupLoops(out: string) {
  const strips = drawnObjects().filter(({ strip, drawn }) => strip && drawn.length > 1);
  const parts: string[] = [];
  let y = 0;
  let width = 760;
  for (const field of ["sunflower", "phantom"] as const) {
    const { name, field: fill, edge } = FIELDS[field];
    const top = y;
    const rows: string[] = [];
    y += GAP;
    for (const object of strips) {
      const row = object.row as {
        frames: Record<string, number>;
        loop?: { frame: number; name: string; ms: number }[];
        climb?: { ms: number; lit?: string }[];
      };
      const timing = row.loop
        ? row.loop.map((step) => `${step.frame} ${step.name} ${step.ms} ms`)
        : row.climb!.map(({ ms, lit }) => `${row.frames[lit ?? "rest"]} ${lit ?? "rest"} ${ms} ms`);
      rows.push(
        `<text x="${GAP}" y="${y + 10}" font-family="DejaVu Sans" font-size="10" fill="${edge}">${name}: ${object.name} (${object.drawn[0]!.id}), ${object.drawn.length} strip frames; loop: ${timing.join(", ")}</text>`,
      );
      y += LABEL;
      let x = GAP;
      let tall = 0;
      for (const scale of [1, 4]) {
        const [w, h] = [
          object.width * DISPLAY_SCALE * scale,
          object.height * DISPLAY_SCALE * scale,
        ];
        for (const { silhouette, svg } of object.drawn) {
          const inner = svg.replace(/^<svg[^>]*>|<title>.*?<\/title>|<\/svg>$/gu, "");
          const keyline = `<path d="${silhouette}" fill="none" stroke="${edge}" stroke-width="${2 / DISPLAY_SCALE / scale}" stroke-linejoin="miter" stroke-miterlimit="2.5"/>`;
          rows.push(
            `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="0 0 ${object.width} ${object.height}" overflow="visible">${keyline}${inner}</svg>`,
          );
          x += w + GAP;
        }
        x += GAP * 2;
        tall = Math.max(tall, h);
      }
      width = Math.max(width, x);
      y += tall + GAP;
    }
    parts.push(`<rect x="0" y="${top}" width="100%" height="${y - top}" fill="${fill}"/>`, ...rows);
  }
  writeFileSync(
    `${out}/friendly-pickup-loops.svg`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}">${parts.join("")}</svg>\n`,
  );
}

main();
{
  const [out, ...rest] = process.argv.slice(2);
  craftSheet(out!, rest.length ? rest.map(Number) : [1, 2]);
  pickupLoops(out!);
}
