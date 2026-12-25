import { readdirSync, readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { vectorSheet, vectorSheetSource } from "./sheet.ts";

const svg = "http://www.w3.org/2000/svg";
const path = "/art/enemies/capital-lance-top-sheet.svg";
const id = "enemy-capital-lance-top-0";
const part = { height: 120, id, intrinsicHeight: 52.5, intrinsicWidth: 52.5, width: 120 };
const raw = { height: 120, id, width: 120 };
const authored = { height: "52.5", viewBox: "0 0 120 120", width: "52.5" };
const body = `<title>a &amp; b</title><svg id="${id}"/><path d="M0,0" x="3" data-note="a > b"/>`;

const written = (attributes: Record<string, string>) =>
  Object.entries(attributes)
    .map(([name, value]) => ` ${name}="${value}"`)
    .join("");
const frame = (attributes: Record<string, string>, member = id) =>
  `<svg id="${member}" x="4" y="0" xmlns="${svg}"${written(attributes)}>${body}</svg>`;
const sheet = (...frames: string[]) => vectorSheet(`<svg xmlns="${svg}">${frames.join("")}</svg>`);
const decoded = (source: string) => {
  expect(source.startsWith("data:image/svg+xml;base64,")).toBe(true);
  return atob(source.split(",")[1]!);
};
const alone = (attributes: Record<string, string>) =>
  `<svg xmlns="${svg}"${written(attributes)}>${body}</svg>`;

it("cuts a frame out with its own size, viewBox and content, without its place", () => {
  expect(decoded(vectorSheetSource(sheet(frame(authored)), path, part))).toBe(alone(authored));
});

it("gives a frame the SVG namespace when only the sheet declares it", () => {
  const bare = sheet(frame(authored).replace(` xmlns="${svg}"`, ""));
  expect(decoded(vectorSheetSource(bare, path, part))).toBe(alone(authored));
});

it("extracts the exact named sibling while rejecting missing and duplicate alias members", () => {
  const memberId = "enemy-retaliator-turret-intact-0";
  const alias = { ...part, svgSheetMember: memberId };
  const logical = frame({ ...authored, width: "120" });
  const member = frame(authored, memberId);
  expect(decoded(vectorSheetSource(sheet(logical, member), path, alias))).toBe(alone(authored));
  for (const [frames, asked] of [
    [[frame(authored)], alias],
    [[member, member], alias],
    [[frame(authored)], { ...part, svgSheetMember: "" }],
    [[frame({ ...authored, viewBox: "0 0 52.5 52.5" }, memberId)], alias],
  ] as const) {
    expect(() => vectorSheetSource(sheet(...frames), path, asked)).toThrow(`Invalid frame ${id}`);
  }
});

it.each([
  { viewBox: "0 0 52.5 52.5" },
  { viewBox: "1 0 120 120" },
  { width: "120" },
  { overflow: "visible" },
])("rejects a frame with a wrong size or an attribute no sheet writes: %j", (changed) => {
  const changedSheet = sheet(frame({ ...authored, ...changed }));
  expect(() => vectorSheetSource(changedSheet, path, part)).toThrow(`Invalid frame ${id}`);
});

it("rejects a frame whose sheet declares a prefix it would lose", () => {
  const prefixed = vectorSheet(
    `<svg xmlns="${svg}" xmlns:xlink="http://www.w3.org/1999/xlink">${frame(authored)}</svg>`,
  );
  expect(() => vectorSheetSource(prefixed, path, part)).toThrow(`Invalid frame ${id}`);
});

it("accepts a display-sized part authored at its raw frame size, as the fleet producer writes", () => {
  const size = { ...authored, height: "120", width: "120" };
  expect(decoded(vectorSheetSource(sheet(frame(size)), path, part))).toBe(alone(size));
  expect(decoded(vectorSheetSource(sheet(frame(size)), path, raw))).toBe(alone(size));
});

it.each(["", "<!doctype html><p>Not found</p>", "<svg><svg id='a'>", "<svg></svg></svg>"])(
  "takes no sheet from text that is no whole SVG: %j",
  (text) => {
    expect(vectorSheet(text)).toBeUndefined();
    expect(() => vectorSheetSource(vectorSheet(text), path, part)).toThrow(
      `Invalid vector sheet: ${path}`,
    );
  },
);

it("cuts every named frame out of every shipped sheet", () => {
  const art = new URL("../../../public/art/", import.meta.url);
  const files = readdirSync(art, { recursive: true }).filter((file) =>
    String(file).endsWith("-sheet.svg"),
  );
  expect(files.length).toBeGreaterThan(200);
  for (const file of files) {
    const text = readFileSync(new URL(String(file), art), "utf8");
    const shipped = vectorSheet(text);
    const ids = Array.from(text.matchAll(/<svg\b[^>]*\sid="([^"]*)"/gu), ([, member]) => member!);
    expect(ids.filter((member) => !shipped?.frame(member))).toEqual([]);
  }
});

it("places each frame where its sheet holds it", () => {
  const placed = vectorSheet(
    `<svg xmlns="${svg}" width="30" height="9"><svg id="a" width="10" height="9"/>` +
      `<svg id="b" x="10" y="2" width="20" height="7"><path stroke-width="3"/></svg></svg>`,
  )!;
  expect(placed.size).toEqual({ height: 9, width: 30 });
  expect(placed.box("a")).toEqual({ height: 9, width: 10, x: 0, y: 0 });
  expect(placed.box("b")).toEqual({ height: 7, width: 20, x: 10, y: 2 });
  expect(placed.box("c")).toBeUndefined();
});
