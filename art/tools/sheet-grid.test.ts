import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { hullGrid, packHullRoots } from "./hull-roots.ts";
import { isSheetFile, SHEET_EDGE, shelves, splitSheetFile, squareGrid } from "./sheet-grid.ts";

const ART = fileURLToPath(new URL("../../public/art/", import.meta.url));

test("every shipped SVG document fits the sheet edge on both axes", () => {
  const files = readdirSync(ART, { recursive: true, encoding: "utf8" }).filter((file) =>
    file.endsWith(".svg"),
  );
  assert.ok(files.some(isSheetFile));
  for (const file of files) {
    const root = /<svg\b[^>]*>/u.exec(readFileSync(`${ART}${file}`, "utf8"))?.[0] ?? "";
    const [width, height] = ["width", "height"].map((name) =>
      Number(new RegExp(` ${name}="([\\d.]+)"`, "u").exec(root)?.[1]),
    );
    assert.ok(width! > 0 && height! > 0, `${file} names its size`);
    assert.ok(width! <= SHEET_EDGE && height! <= SHEET_EDGE, `${file} is ${width} by ${height}`);
  }
});

test("shelves keep one row when the roots fit and wrap before the edge", () => {
  assert.deepEqual(
    shelves([
      [100, 40],
      [200, 60],
    ]),
    { at: [[0, 0] as const, [100, 0] as const], width: 300, height: 60 },
  );
  const wrapped = shelves(Array.from({ length: 12 }, () => [176, 120] as const));
  assert.equal(wrapped.width, 176 * 11);
  assert.equal(wrapped.height, 240);
  assert.deepEqual(wrapped.at[11], [0, 120]);
  assert.throws(() => shelves([[SHEET_EDGE + 1, 10]]), RangeError);
  assert.throws(() => shelves(Array.from({ length: 3 }, () => [SHEET_EDGE, 1000] as const)));
});

test("a hull too large for four columns splits into sheets of whole rows", () => {
  assert.deepEqual(hullGrid(512), { columns: 4, perSheet: 16, sheets: 1 });
  assert.deepEqual(hullGrid(528), { columns: 3, perSheet: 9, sheets: 2 });
  assert.deepEqual(squareGrid(256, 16, 16), { columns: 8, perSheet: 64, sheets: 1 });
  assert.throws(() => squareGrid(SHEET_EDGE + 1, 1), RangeError);
  const frame = (size: number) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"></svg>`;
  const share = packHullRoots(
    528,
    Array.from({ length: 7 }, (_, index) => ({ id: `hull-${index + 9}`, svg: frame(528) })),
  );
  assert.match(share, /^<svg [^>]*width="1584" height="1584"/u);
  assert.match(share, /<svg id="hull-15" x="0" y="1056" /u);
  assert.throws(() => packHullRoots(512, [{ id: "hull-0", svg: frame(512) }]));
});

test("a split set's sheets are numbered and a whole set keeps its file", () => {
  assert.equal(splitSheetFile("fleetCapital-sheet.svg", 0, 1), "fleetCapital-sheet.svg");
  assert.equal(splitSheetFile("fleetCapital-sheet.svg", 1, 2), "fleetCapital-sheet-1.svg");
  assert.ok(isSheetFile("fleetCapital-sheet-1.svg") && isSheetFile("fleetCapital-sheet.svg"));
  assert.ok(!isSheetFile("fleetCapital-jets.json"));
});
