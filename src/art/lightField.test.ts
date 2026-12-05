import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { GALAXY_ID, GALAXY_NUMBERS } from "../data/galaxies.ts";
import {
  alphaTopRow,
  blastEdges,
  inkEdges,
  joinsJets,
  KEYLINE_ALPHA,
  LIGHT_FIELD,
  lightGalaxy,
  readLightField,
  readLightGalaxies,
  thresholdSilhouette,
} from "./index.ts";
import { beam, beamKeys, blast, EFFECT_COLOURS } from "./weaponEffects.ts";

const galaxies: unknown = JSON.parse(
  readFileSync(new URL("../../public/art/galaxies.json", import.meta.url), "utf8"),
);
const INK = 0x181425;

describe("light-field rule", () => {
  it("finds a frame's topmost row at alpha 0.5 or more", () => {
    const data = new Uint8ClampedArray(4 * 3 * 4);
    // Row 1 holds alpha 127, under 0.5; row 2 holds 128.
    data[4 * (1 * 3 + 2) + 3] = 127;
    data[4 * (2 * 3 + 0) + 3] = 128;
    expect(alphaTopRow(data, 3, 4, KEYLINE_ALPHA)).toBe(2);
    expect(alphaTopRow(new Uint8ClampedArray(4 * 3 * 4), 3, 4, KEYLINE_ALPHA)).toBe(4);
  });

  it("uses canonical per-galaxy light flags and never applies at home", () => {
    const light = readLightGalaxies(galaxies);
    const source = (galaxies as { galaxies: Record<string, { tint: { light: boolean } }> })
      .galaxies;
    const expected = GALAXY_NUMBERS.filter(
      (galaxy) => source[GALAXY_ID[galaxy]]!.tint.light === true,
    );
    expect([...light]).toEqual(expected);
    for (const galaxy of GALAXY_NUMBERS) {
      expect(lightGalaxy(light, galaxy)).toBe(expected.includes(galaxy));
    }
    const mixed = readLightGalaxies({
      galaxies: {
        cartwheel: { tint: { light: false } },
        phantom: { tint: { light: true } },
        sunflower: { tint: { light: true } },
      },
    });
    expect([...mixed]).toEqual([1, 6]);
    expect(lightGalaxy(mixed, 2)).toBe(false);
    expect([
      ...readLightGalaxies({ galaxies: { sunflower: { tint: { light: "true" } } } }),
    ]).toEqual([]);
    expect(lightGalaxy(light, null)).toBe(false);
    expect(lightGalaxy(light, undefined)).toBe(false);
    // A field that lists no galaxy has no light galaxy.
    expect(lightGalaxy(readLightGalaxies({ galaxies: {} }), 1)).toBe(false);
  });

  it("reads no rule from malformed data", () => {
    const rule = (galaxies as { lightField: Record<string, unknown> }).lightField;
    expect(readLightField({ lightField: { ...rule, ink: "ink" } })).toBeUndefined();
    expect(readLightField({ lightField: { ...rule, jets: { enemy: [] } } })).toBeUndefined();
    expect(readLightField({ lightField: { ...rule, keyline: 0 } })).toBeUndefined();
    expect(readLightField({ lightField: { ...rule, markerOutline: 0 } })).toBeUndefined();
    expect(
      readLightField({ lightField: { ...rule, destinationKeyline: { kinds: [], width: 0 } } }),
    ).toBeUndefined();
    expect(
      readLightField({ lightField: { ...rule, jetKeyline: { exempt: ["ship"] } } }),
    ).toBeUndefined();
    expect(readLightField(null)).toBeUndefined();
    expect(readLightGalaxies(null).size).toBe(0);
  });

  it("joins every keylined craft's jets to its keyline, Ada's too", () => {
    expect(LIGHT_FIELD.jetKeyline).toEqual({ exempt: [], join: true });
    for (const kind of [
      "ship",
      "fighter",
      "frigate",
      "capital",
      "archie",
      "platform",
      "storyCraft",
    ]) {
      expect(joinsJets(LIGHT_FIELD, kind), kind).toBe(true);
    }
    expect(
      joinsJets({ ...LIGHT_FIELD, jetKeyline: { exempt: ["ship"], join: true } }, "ship"),
    ).toBe(false);
    expect(joinsJets(LIGHT_FIELD, "holodiskBeacon")).toBe(false);
    expect(joinsJets({ ...LIGHT_FIELD, jetKeyline: { exempt: [], join: false } }, "fighter")).toBe(
      false,
    );
  });

  it("cuts the keyline source at alpha 0.5 into opaque ink, so the grown edge is crisp", () => {
    expect(KEYLINE_ALPHA).toBe(0.5);
    // Four pixels: clear, just under the cut, at the cut and opaque.
    const pixels = new Uint8ClampedArray([
      255, 255, 255, 0, 10, 200, 30, 127, 10, 200, 30, 128, 1, 2, 3, 255,
    ]);
    expect(thresholdSilhouette(INK, KEYLINE_ALPHA, { data: pixels, height: 1, width: 4 })).toEqual({
      height: 1,
      width: 3,
      x: 1,
      y: 0,
    });
    expect([...pixels]).toEqual([
      0x18, 0x14, 0x25, 0, 0x18, 0x14, 0x25, 0, 0x18, 0x14, 0x25, 255, 0x18, 0x14, 0x25, 255,
    ]);
  });

  it("keeps one transparent texel around a solid pixel and handles an empty mask", () => {
    const data = new Uint8ClampedArray(7 * 5 * 4);
    const image = { data, height: 5, width: 7 };
    expect(thresholdSilhouette(INK, KEYLINE_ALPHA, image)).toEqual({
      height: 1,
      width: 1,
      x: 0,
      y: 0,
    });
    data[(2 * 7 + 4) * 4 + 3] = 255;
    expect(thresholdSilhouette(INK, KEYLINE_ALPHA, image)).toEqual({
      height: 3,
      width: 3,
      x: 3,
      y: 1,
    });
  });

  it("edges a blast's ring stroke and its outer flash burst in ink, never the debris", () => {
    const at = { x: 0, y: 0 };
    const shapes = blast(at, 60, false, 10);
    const ring = shapes.find((shape) => shape.kind === "ellipse" && shape.part === "ring")!;
    const flash = shapes.filter((shape) => shape.kind === "polygon" && shape.part === "flash");
    expect(flash).toHaveLength(2);
    expect(shapes.some((shape) => shape.kind === "polygon" && shape.part === undefined)).toBe(true);
    expect(blastEdges(INK, 1, shapes)).toEqual(inkEdges(INK, 1, [ring, flash[0]!]));
    expect(blastEdges(INK, 1, shapes)[0]).toEqual({
      ...ring,
      colour: INK,
      stroke: (ring as { stroke: number }).stroke + 2,
    });
    // After the flash, and under reduced motion, only the ring takes an edge.
    expect(blastEdges(INK, 1, blast(at, 60, false, 150))).toHaveLength(1);
    expect(blastEdges(INK, 1, blast(at, 60, true, 10))).toEqual([
      expect.objectContaining({ colour: INK, part: "ring" }),
    ]);
  });

  it("grows the Phaser's amber band and outer bloom disc by the field edge, at every motion", () => {
    const from = { x: 0, y: 0 };
    const to = { x: 100, y: 0 };
    const { w } = beamKeys(40);
    const full = beam(from, to, true, false, 40);
    // The amber band and the 5 w amber bloom disc take the edge; cream and white take none.
    expect(full.edged).toEqual([full.shapes[0], full.shapes[3]]);
    expect(full.edged.every((shape) => shape.colour === EFFECT_COLOURS.amber)).toBe(true);
    const [band, side] = inkEdges(INK, LIGHT_FIELD.phaser.edge, full.edged);
    expect(band).toMatchObject({ colour: INK, kind: "polygon" });
    expect(inkEdges(INK, LIGHT_FIELD.phaser.edge, full.edged).at(-1)).toEqual({
      ...full.shapes[3],
      colour: INK,
      radius: 5 * w + 1,
    });
    expect(side).toMatchObject({ colour: INK, kind: "line", width: 2 });
    // Reduced motion keeps the edge on its amber band and draws no bloom.
    const still = beam(from, to, true, true, 0);
    expect(still.edged).toEqual([still.shapes[0]]);
    expect(still.shapes.some((shape) => shape.kind === "disc")).toBe(false);
  });
});
