import { readFileSync } from "node:fs";

import { afterEach, expect, it, vi } from "vitest";

import { type VectorSheet, vectorSheet, vectorSheetSource } from "./sheet.ts";

const svg = "http://www.w3.org/2000/svg";
const path = "/art/enemies/capital-lance-top-sheet.svg";
const id = "enemy-capital-lance-top-0";

function root(children: readonly { readonly id: string }[]): Pick<VectorSheet, "members"> {
  return {
    members: (member) => children.filter((child) => child.id === member) as unknown as Element[],
  };
}

function frame(attributes: Record<string, string>, memberId = id) {
  const values = { x: "0", y: "0", ...attributes, id: memberId };
  return {
    cloneNode: () => {
      const remaining = new Map(Object.entries(values));
      return { remaining, removeAttribute: (key: string) => remaining.delete(key) };
    },
    getAttribute: (key: string) => (values as Record<string, string>)[key] ?? null,
    id: memberId,
    localName: "svg",
    namespaceURI: svg,
  };
}

const part = { height: 120, id, intrinsicHeight: 52.5, intrinsicWidth: 52.5, width: 120 };
const authored = { height: "52.5", viewBox: "0 0 120 120", width: "52.5" };

afterEach(() => vi.unstubAllGlobals());

function recordExtractedAttributes(): void {
  vi.stubGlobal(
    "XMLSerializer",
    class {
      serializeToString({ remaining }: { remaining: Map<string, string> }): string {
        return JSON.stringify(Object.fromEntries(remaining));
      }
    },
  );
}

it("keeps the authored intrinsic dimensions and raw viewBox of an extracted part", () => {
  recordExtractedAttributes();
  const member = frame(authored);
  const source = vectorSheetSource(root([member]), path, part);
  expect(source.startsWith("data:image/svg+xml;base64,")).toBe(true);
  expect(JSON.parse(atob(source.split(",")[1]!))).toEqual(authored);
  expect(member.getAttribute("id")).toBe(id);
});

it("extracts the exact named sibling while rejecting missing and duplicate alias members", () => {
  recordExtractedAttributes();
  const memberId = "enemy-retaliator-turret-intact-0";
  const alias = { ...part, svgSheetMember: memberId };
  const logical = frame({ ...authored, width: "120" });
  const member = frame(authored, memberId);
  const source = vectorSheetSource(root([logical, member]), path, alias);
  expect(JSON.parse(atob(source.split(",")[1]!))).toEqual(authored);
  expect(member.getAttribute("id")).toBe(memberId);

  const validLogical = frame(authored);
  expect(() => vectorSheetSource(root([validLogical]), path, alias)).toThrow(`Invalid frame ${id}`);
  expect(() => vectorSheetSource(root([member, member]), path, alias)).toThrow(
    `Invalid frame ${id}`,
  );
  expect(() =>
    vectorSheetSource(root([validLogical]), path, { ...part, svgSheetMember: "" }),
  ).toThrow(`Invalid frame ${id}`);
  expect(() =>
    vectorSheetSource(
      root([frame({ ...authored, viewBox: "0 0 52.5 52.5" }, memberId)]),
      path,
      alias,
    ),
  ).toThrow(`Invalid frame ${id}`);
});

it.each([{ viewBox: "0 0 52.5 52.5" }, { viewBox: "1 0 120 120" }, { width: "120" }])(
  "rejects a part that disagrees with its intrinsic or raw dimensions: %j",
  (changed) => {
    expect(() => vectorSheetSource(root([frame({ ...authored, ...changed })]), path, part)).toThrow(
      `Invalid frame ${id}`,
    );
  },
);

it("accepts a display-sized part authored at its raw frame size, as the fleet producer writes", () => {
  recordExtractedAttributes();
  const raw = { ...authored, height: "120", width: "120" };
  const source = vectorSheetSource(root([frame(raw)]), path, part);
  expect(JSON.parse(atob(source.split(",")[1]!))).toEqual(raw);
});

it("retains the raw intrinsic default for an existing hull or rock and rejects duplicate IDs", () => {
  vi.stubGlobal(
    "XMLSerializer",
    class {
      serializeToString = () => "<svg/>";
    },
  );
  const member = frame({ height: "120", viewBox: "0 0 120 120", width: "120" });
  const raw = { height: 120, id, width: 120 };
  expect(vectorSheetSource(root([member]), path, raw)).toBe("data:image/svg+xml;base64,PHN2Zy8+");
  expect(() => vectorSheetSource(root([member, member]), path, raw)).toThrow(`Invalid frame ${id}`);
});

it.each([
  ["/art/enemies/fleetFighter-sheet.svg", "enemy-fighter", 16, 80, 80],
  ["/art/asteroids/asteroid-m1-sheet.svg", "asteroid-m1", 24, 236, 145],
] as const)("retains every shipped member in %s", (path, prefix, count, width, height) => {
  recordExtractedAttributes();
  const art = readFileSync(new URL(`../../../public${path}`, import.meta.url), "utf8");
  const members = Array.from(art.matchAll(/<svg ([^>]*\bid="[^"]+"[^>]*)>/gu), ([, tag]) => {
    const attrs = Object.fromEntries(
      Array.from(tag!.matchAll(/([\w:-]+)="([^"]*)"/gu), ([, key, value]) => [key, value]),
    );
    return frame(attrs, attrs.id);
  });
  const keys = Array.from({ length: count }, (_, index) => `${prefix}-${index}`);
  expect(members.map(({ id }) => id)).toEqual(keys);
  const document = root(members);
  for (const id of keys) {
    const decoded = vectorSheetSource(document, path, { height, id, width });
    expect(JSON.parse(atob(decoded.split(",")[1]!))).toEqual({
      height: String(height),
      viewBox: `0 0 ${width} ${height}`,
      width: String(width),
      xmlns: svg,
    });
  }
});

/** Records the text each frame is parsed from; the parsed root holds one child per frame opened. */
function recordParsedText(): string[] {
  const parsed: string[] = [];
  vi.stubGlobal(
    "DOMParser",
    class {
      parseFromString(text: string) {
        parsed.push(text);
        const ids = Array.from(text.matchAll(/<svg id="([^"]*)"/gu), ([, member]) => member);
        return { documentElement: { children: ids.slice(0, 1).map((member) => ({ id: member })) } };
      }
    },
  );
  return parsed;
}

it("parses each frame alone, from its own text inside the sheet's root", () => {
  const parsed = recordParsedText();
  const open = `<svg xmlns="${svg}" width="20">`;
  const nested = `<svg id="b" data-note="a > b"><svg id="a"/><path d="M0,0"/></svg>`;
  const sheet = vectorSheet(`${open}<svg id="a"/>${nested}<svg id="a"><g/></svg></svg>\n`)!;
  expect(parsed).toEqual([]);
  expect(sheet.members("b")).toHaveLength(1);
  expect(sheet.members("a")).toHaveLength(2);
  expect(sheet.members("missing")).toEqual([]);
  expect(parsed).toEqual(
    [nested, `<svg id="a"/>`, `<svg id="a"><g/></svg>`].map((span) => `${open}${span}</svg>`),
  );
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

it("takes a plain frame's own text, without its place in the sheet, and parses no other", () => {
  const parsed = recordParsedText();
  const size = `width="20" height="7" viewBox="0 0 20 7"`;
  const body = `<title>a &amp; b</title><path d="M0,0" x="3"/>`;
  const sheet = (attributes: string, root = "") =>
    vectorSheet(
      `<svg xmlns="${svg}"${root}><svg id="a" x="4" y="0" ${attributes}>${body}</svg></svg>`,
    );
  const plain = { height: 7, id: "a", width: 20 };
  const source = vectorSheetSource(sheet(`xmlns="${svg}" ${size}`), path, plain);
  expect(atob(source.split(",")[1]!)).toBe(`<svg xmlns="${svg}" ${size}>${body}</svg>`);
  expect(() =>
    vectorSheetSource(sheet(`xmlns="${svg}" ${size}`), path, { ...plain, width: 21 }),
  ).toThrow("Invalid frame a");
  expect(parsed).toEqual([]);
  for (const other of [
    sheet(size),
    sheet(`xmlns="${svg}" ${size} overflow="visible"`),
    sheet(`xmlns="${svg}" ${size}`, ` xmlns:xlink="http://www.w3.org/1999/xlink"`),
  ]) {
    expect(other!.plain!("a")).toBeUndefined();
  }
});

it("places each frame where its sheet holds it", () => {
  const sheet = vectorSheet(
    `<svg xmlns="${svg}" width="30" height="9"><svg id="a" width="10" height="9"/>` +
      `<svg id="b" x="10" y="2" width="20" height="7"><path stroke-width="3"/></svg></svg>`,
  )!;
  expect(sheet.size).toEqual({ height: 9, width: 30 });
  expect(sheet.box("a")).toEqual({ height: 9, width: 10, x: 0, y: 0 });
  expect(sheet.box("b")).toEqual({ height: 7, width: 20, x: 10, y: 2 });
  expect(sheet.box("c")).toBeUndefined();
});
