import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

import { beforeAll, describe, expect, it } from "vitest";

import { ECONOMY } from "../data/economy.ts";
import { GALAXY_SIDE } from "../data/world.ts";
import { NOTCH_VIEW } from "../testing/deviceViews.ts";
import { HUB_STATION, stationDisplayName, stationWords } from "./stations/index.ts";
import { canonicalCell, periodicWorldGrid } from "./world/index.ts";

const require = createRequire(import.meta.url);
const { decompress } = require("wawoff2") as {
  decompress(font: Uint8Array): Promise<Uint8Array>;
};

// Every identity a galaxy can name: each canonical cell of its periodic station grid, and
// Cartwheel's hub.
const PERIOD = periodicWorldGrid({ worldSide: GALAXY_SIDE }, ECONOMY.station.cellSize).periodCells!;
const IDS = [
  ...Array.from({ length: PERIOD * PERIOD }, (_, index) => {
    const cell = canonicalCell(PERIOD, { x: index % PERIOD, y: Math.floor(index / PERIOD) });
    return `station:${cell.x},${cell.y}`;
  }),
  HUB_STATION,
];

// The Station title's font size: TYPE.heading, 24 bold (art/layout.md "Type roles").
const HEADING_SIZE = 24;

// The Station card's title room at each view (art/layout.md "Station pages"): the 688 card less
// 173 each side for the balances, or the notched phone's 671.64 card.
const TITLE_ROOMS = { "1280x720": 342, "720x360": 342, [NOTCH_VIEW.name]: 325.64 } as const;

/** Each character's advance in logical px at TYPE.heading, from AdaUI Bold's cmap and hmtx. */
function headingAdvances(font: Uint8Array): (character: string) => number {
  const view = new DataView(font.buffer, font.byteOffset, font.byteLength);
  const tables = new Map<string, number>();
  for (let i = 0; i < view.getUint16(4); i++) {
    const record = 12 + i * 16;
    tables.set(
      String.fromCharCode(...font.subarray(record, record + 4)),
      view.getUint32(record + 8),
    );
  }
  const table = (tag: string) => {
    const offset = tables.get(tag);
    if (offset === undefined) {
      throw new RangeError(`Font has no ${tag} table`);
    }
    return offset;
  };
  const cmap = table("cmap");
  let format4: number | undefined;
  for (let i = 0; i < view.getUint16(cmap + 2); i++) {
    const record = cmap + 4 + i * 8;
    const offset = cmap + view.getUint32(record + 4);
    if (view.getUint16(record) === 3 && view.getUint16(record + 2) === 1) {
      format4 ??= view.getUint16(offset) === 4 ? offset : undefined;
    }
  }
  if (format4 === undefined) {
    throw new RangeError("Font has no Windows Unicode format 4 cmap subtable");
  }
  const segments = view.getUint16(format4 + 6) / 2;
  const glyph = (code: number) => {
    for (let segment = 0; segment < segments; segment++) {
      const end = view.getUint16(format4 + 14 + segment * 2);
      if (code > end) {
        continue;
      }
      const startAt = format4 + 16 + segments * 2 + segment * 2;
      const start = view.getUint16(startAt);
      if (code < start) {
        return 0;
      }
      const delta = view.getInt16(startAt + segments * 2);
      const rangeAt = startAt + segments * 4;
      const range = view.getUint16(rangeAt);
      if (range === 0) {
        return (code + delta) & 0xffff;
      }
      const index = view.getUint16(rangeAt + range + (code - start) * 2);
      return index === 0 ? 0 : (index + delta) & 0xffff;
    }
    return 0;
  };
  const metrics = view.getUint16(table("hhea") + 34);
  const hmtx = table("hmtx");
  const em = view.getUint16(table("head") + 18);
  return (character) => {
    const id = glyph(character.codePointAt(0)!);
    expect(id, `AdaUI Bold maps ${JSON.stringify(character)}`).not.toBe(0);
    return (view.getUint16(hmtx + Math.min(id, metrics - 1) * 4) * HEADING_SIZE) / em;
  };
}

describe("procedural station identity labels", () => {
  let advance: (character: string) => number;
  beforeAll(async () => {
    const bytes = readFileSync(
      new URL("../../public/art/ui/fonts/adaui/AdaUI-Bold.woff2", import.meta.url),
    );
    advance = headingAdvances(await decompress(bytes));
  });

  it.each([
    ["station:0,0", "Flint"],
    ["station:0,-1", "Iris Haven"],
    ["station:-1,0", "Lake Iris"],
    ["station:0,1", "Lark Juniper"],
    ["station:1,0", "Juniper Iris"],
    ["station:-1,-1", "Rook"],
    ["station:-7,-7", "Aster"],
    ["station:-1,2", "Lake Kite"],
    ["station:-7,7", "Birch Pebble"],
  ])("gives %s its stable label", (id, expected) => {
    expect(stationWords(id)).toBe(expected);
    expect(stationDisplayName(id)).toBe(`${expected} Station`);
  });

  it("reserves every single-word stem for its diagonal cell", () => {
    const stems = IDS.filter((id) => id !== HUB_STATION)
      .map(stationWords)
      .map((words) => words.split(" "));
    const single = stems.filter((words) => words.length === 1).flat();
    const compound = new Set(stems.filter((words) => words.length > 1).flat());
    expect(single).toHaveLength(PERIOD);
    expect(single.filter((word) => compound.has(word))).toEqual([]);
  });

  it("names a cell by its canonical cell in the periodic grid", () => {
    expect(stationWords("station:8,0")).toBe(stationWords("station:-7,0"));
    expect(stationDisplayName(`station:${PERIOD},${-PERIOD}`)).toBe("Flint Station");
    expect(() => stationWords("station:-0,0")).toThrow(RangeError);
    expect(() => stationWords("station:future:0,0")).toThrow(RangeError);
  });

  it("gives every identity a unique name of at most four words on one title row", () => {
    const names = IDS.map(stationDisplayName);
    expect(names).toHaveLength(226);
    expect(new Set(names).size).toBe(IDS.length);
    for (const name of names) {
      expect(name.split(" ").length, name).toBeLessThanOrEqual(4);
      expect(name).toMatch(/ Station$|^The Mining Hub$/u);
      const width = [...name].reduce((sum, character) => sum + advance(character), 0);
      for (const [view, room] of Object.entries(TITLE_ROOMS)) {
        expect(width, `${name} at ${view}`).toBeLessThanOrEqual(room);
      }
    }
  });
});
