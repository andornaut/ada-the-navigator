// The placement of nested roots on the shipped SVG sheets. The loader extracts each root on its
// own by id, so a root's place on its sheet never changes what it draws; the edge bounds the
// sheet document a device parses.

// The longest edge of a shipped SVG sheet, in logical px, on either axis.
export const SHEET_EDGE = 2048;

// How `count` square frames of `frame` px pack: `columns` to a row (at most `preferred`), up to
// `perSheet` to a sheet within SHEET_EDGE, in `sheets` sheets.
export function squareGrid(frame: number, count: number, preferred = count) {
  const fit = Math.floor(SHEET_EDGE / frame);
  if (fit < 1) {
    throw new RangeError(`A ${frame} px frame passes the ${SHEET_EDGE} px sheet edge`);
  }
  const columns = Math.min(preferred, fit);
  const perSheet = columns * fit;
  return { columns, perSheet, sheets: Math.ceil(count / perSheet) };
}

// Each root's place in rows filled left to right, a row wrapping before a root would pass
// SHEET_EDGE, and the sheet's size: one row as wide as its roots when they fit.
export function shelves(sizes: readonly (readonly [number, number])[]) {
  let [x, y, row, width] = [0, 0, 0, 0];
  const at = sizes.map(([w, h]) => {
    if (w > SHEET_EDGE || h > SHEET_EDGE) {
      throw new RangeError(`A ${w} by ${h} px root passes the ${SHEET_EDGE} px sheet edge`);
    }
    if (x > 0 && x + w > SHEET_EDGE) {
      [x, y, row] = [0, y + row, 0];
    }
    const place = [x, y] as const;
    x += w;
    row = Math.max(row, h);
    width = Math.max(width, x);
    return place;
  });
  const height = y + row;
  if (height > SHEET_EDGE) {
    throw new RangeError(
      `${sizes.length} roots pass the ${SHEET_EDGE} px sheet edge; split the set`,
    );
  }
  return { at, width, height };
}

// The file of sheet `index` of a set split across `count` sheets: the set's own file when it
// fits one sheet, else `<stem>-sheet-<index>.svg`.
export function splitSheetFile(file: string, index: number, count: number): string {
  if (!file.endsWith("-sheet.svg")) throw new Error(`Not a sheet file: ${file}`);
  return count === 1 ? file : `${file.slice(0, -".svg".length)}-${index}.svg`;
}

// Whether a file name is a shipped SVG sheet, whole or one of a split set.
export const isSheetFile = (file: string) => /-sheet(?:-\d+)?\.svg$/u.test(file);
