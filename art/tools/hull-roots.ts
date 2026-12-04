import { ENEMY_HEADINGS } from "./projection.ts";
import { squareGrid } from "./sheet-grid.ts";

const SHEET_COLUMNS = 4;

// How a hull's 16 headings of `frame` px pack: four to a row where four fit, and as many to a
// sheet as fit SHEET_EDGE, in `sheets` sheets.
export const hullGrid = (frame: number) => squareGrid(frame, ENEMY_HEADINGS, SHEET_COLUMNS);

// One sheet of a hull's heading roots in hullGrid's rows, each nested root keeping its id: all
// 16, or one sheet's share of a hull split across sheets.
export function packHullRoots(
  frame: number,
  sources: readonly { id: string; svg: string }[],
): string {
  const namespace = 'xmlns="http://www.w3.org/2000/svg"';
  const root = (width: number, height: number) =>
    `<svg ${namespace} width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`;
  const { columns, perSheet, sheets } = hullGrid(frame);
  const count = sources.length;
  if (sheets === 1 ? count !== ENEMY_HEADINGS : count < 1 || count > perSheet) {
    throw new Error(`A hull sheet of ${frame} px frames needs 16 headings or a split share`);
  }
  const roots = sources.map(({ id, svg }, index) => {
    if (!svg.startsWith(root(frame, frame)) || !svg.endsWith("</svg>")) {
      throw new Error(`Invalid raw SVG dimensions for ${id}`);
    }
    const x = (index % columns) * frame;
    const y = Math.floor(index / columns) * frame;
    return `<svg id="${id}" x="${x}" y="${y}" ${svg.slice("<svg ".length)}`;
  });
  const width = frame * Math.min(columns, count);
  const height = frame * Math.ceil(count / columns);
  return `${root(width, height)}${roots.join("")}</svg>\n`;
}
