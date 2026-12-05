import { describe, expect, it } from "vitest";

import { GALAXY_MANIFESTS, publicJson } from "../../testing/publicArt.ts";
import { BAND_AREA, bandLine, bandStars, readBackdropBand } from "./backdropBand.ts";

const needle = GALAXY_MANIFESTS.get(4)!;
const file = publicJson(needle.links.needleBand!);
const band = readBackdropBand(file)!;
const { direction, point } = bandLine(band, BAND_AREA);

describe("Needle's band", () => {
  it("runs through its point in the haze's area, centred on the play view", () => {
    expect(BAND_AREA).toEqual({ height: 480, width: 960, x: -120, y: -60 });
    expect(point).toEqual({ x: 480, y: 204 });
    expect(Math.atan2(direction.y, direction.x)).toBeCloseTo((-6 * Math.PI) / 180, 9);
  });

  it("leaves out stars past the area's edge", () => {
    const narrow = { ...BAND_AREA, width: 480 };
    const kept = bandStars(band, band.specks, narrow);
    expect(kept.length).toBeGreaterThan(0);
    expect(kept.length).toBeLessThan(85);
    expect(kept.every(({ x }) => x >= 0 && x <= 480)).toBe(true);
  });

  it("reads no band from another placement or a malformed part", () => {
    const valid = file as Record<string, unknown>;
    const specks = valid.specks as Record<string, unknown>;
    for (const change of [
      { version: 2 },
      { layer: "front" },
      { anchor: "world" },
      { parallax: 0.5 },
      { color: "silver" },
      { through: [0.5] },
      { profile: [] },
      { profile: [{ alpha: 0.1, sigma: 7 }] },
      { stars: { pitch: 0 } },
      { specks: { ...specks, offsets: [] } },
      { specks: { ...specks, alpha: 1.5 } },
    ]) {
      expect(readBackdropBand({ ...valid, ...change }), JSON.stringify(change)).toBeUndefined();
    }
    expect(readBackdropBand(null)).toBeUndefined();
  });
});
