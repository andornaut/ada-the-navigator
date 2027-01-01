import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import paints from "../../public/art/ship-paint.json";
import { SHIPPED_SHIP_SOURCES } from "../testing/shippedShipSources.ts";
import {
  readShipMaterialPalettes,
  readShipMaterials,
  SHIP_MATERIAL_SLOTS,
  ShipMaterialSources,
} from "./shipMaterials.ts";

const draws = () => [
  { alpha: 1, path: 0, slot: "top" },
  { alpha: 1, path: 1, slot: "engineOpening" },
  { alpha: 1, path: 2, slot: "accentLeft" },
];
const fixture = () => ({
  palettePath: "/art/ship-paint.json",
  paths: ["M0,0L2,0L1,2Z", "M3,0L4,0L4,1Z", "M0,0L2,0L2,2L0,2Z"],
  ship: {
    displayScale: 0.4375,
    frame: 96,
    headings: Array.from({ length: 64 }, (_, index) => ({ draws: draws(), index })),
    pivot: [0.5, 0.5],
  },
  shipHeadings: { count: 64, version: 2 },
  slots: [...SHIP_MATERIAL_SLOTS],
  version: 2,
});

describe("semantic ship material sources", () => {
  it("fills each ordered draw from the selected paint's slot colour", () => {
    const materials = readShipMaterials(fixture());
    const palettes = readShipMaterialPalettes(
      paints.schemes.map(({ id }) => id),
      paints,
    );
    expect(materials).toBeDefined();
    expect(palettes).toBeDefined();
    const sources = new ShipMaterialSources(materials!, palettes!);
    const classic = sources.ship("classic", 0)!;
    const cobalt = sources.ship("cobalt", 0)!;
    expect(classic.svg).toContain(
      '<path fill="#ffffff" d="M0,0L2,0L1,2Z"/>\n<path fill="#86deff" d="M3,0L4,0L4,1Z"/>\n' +
        '<path fill="#1a418f" d="M0,0L2,0L2,2L0,2Z"/>',
    );
    expect(cobalt.svg).toContain(
      '<path fill="#6f9ff0" d="M0,0L2,0L1,2Z"/>\n<path fill="#e4f6ff" d="M3,0L4,0L4,1Z"/>\n' +
        '<path fill="#0e1a46" d="M0,0L2,0L2,2L0,2Z"/>',
    );
    expect(sources.ship("cobalt", 0)).toBe(cobalt);
    expect(sources.ship("cobalt", 63)).toBeDefined();
    expect(sources.ship("cobalt", 64)).toBeUndefined();
  });

  it("draws every shipped heading in every paint from the 15 slots", () => {
    const sources = SHIPPED_SHIP_SOURCES!;
    for (const { id } of paints.schemes) {
      for (let heading = 0; heading < 64; heading++) {
        expect(sources.ship(id, heading)?.svg).toMatch(/<path fill="#[0-9a-f]{6}"/u);
      }
    }
    expect(sources.standaloneClassic(40)!.svg).toContain("<title>Ship 40 idle</title>");
  });

  it("reads Art's 15 slots in order and rejects the earlier schema", () => {
    const shipped = JSON.parse(
      readFileSync(new URL("../../public/art/ship-materials.json", import.meta.url), "utf8"),
    ) as { slots: string[] };
    expect(SHIP_MATERIAL_SLOTS).toEqual(shipped.slots);
    expect(readShipMaterials({ ...fixture(), version: 1 })).toBeUndefined();
    const reordered = fixture();
    reordered.slots.reverse();
    expect(readShipMaterials(reordered)).toBeUndefined();
    const profiled = fixture();
    Reflect.set(profiled.ship.headings[0]!, "profiles", { distinct: draws() });
    Reflect.deleteProperty(profiled.ship.headings[0]!, "draws");
    expect(readShipMaterials(profiled)).toBeUndefined();
    const unknownSlot = fixture();
    unknownSlot.ship.headings[0]!.draws[0]!.slot = "frontSides";
    expect(readShipMaterials(unknownSlot)).toBeUndefined();
  });

  it("rejects incomplete heading geometry, foreign XML, and changed opacity", () => {
    const partial = fixture();
    partial.ship.headings.pop();
    expect(readShipMaterials(partial)).toBeUndefined();
    const foreignXml = fixture();
    foreignXml.paths[0] = "<script>alert(1)</script>";
    expect(readShipMaterials(foreignXml)).toBeUndefined();
    // An empty path draws nothing and is retained; a path that is not path data is refused.
    const empty = fixture();
    empty.paths[0] = "";
    expect(readShipMaterials(empty)?.paths[0]).toBe("");
    const text = fixture();
    text.paths[0] = "hello";
    expect(readShipMaterials(text)).toBeUndefined();
    const changedAlpha = fixture();
    changedAlpha.ship.headings[0]!.draws[0]!.alpha = 0.5;
    expect(readShipMaterials(changedAlpha)).toBeUndefined();
  });

  it("does not synthesize a missing paint or accept invalid material colours", () => {
    const ids = paints.schemes.map(({ id }) => id);
    expect(readShipMaterialPalettes([...ids, "unknown"], paints)).toBeUndefined();
    const invalid = structuredClone(paints);
    invalid.schemes[0]!.engineOpening = "red";
    expect(readShipMaterialPalettes(ids, invalid)).toBeUndefined();
    const missing = structuredClone(paints);
    Reflect.deleteProperty(missing.schemes[1]!, "accentRight");
    expect(readShipMaterialPalettes(ids, missing)).toBeUndefined();
  });
});
