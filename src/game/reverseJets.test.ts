import { describe, expect, it } from "vitest";

import { RETRO_JET } from "../../art/tools/ship-jet-layers.ts";
import rearArt from "../../public/art/ship-jets.json";
import retroArt from "../../public/art/ship-retro-jets.json";
import { engineJets, jetsInFront, jetTriangles, readEngineJets } from "../art/index.ts";
import { engineThrust } from "../model/flight/index.ts";
import { SHIP_HEADINGS } from "../model/nose.ts";

const rear = readEngineJets(rearArt)!;
const retro = readEngineJets(retroArt)!;

describe("request-directed ship jets", () => {
  it.each([8, 16, 32, 48, 56])(
    "selects front jets only for a movement request behind heading %s",
    (heading) => {
      const angle = (heading * 2 * Math.PI) / SHIP_HEADINGS;
      const facing = { x: Math.cos(angle), y: Math.sin(angle) };
      const ahead = { x: facing.x * 0.5, y: facing.y * 0.5 };
      expect(engineThrust({ facing, thrust: ahead })?.direction).toBe("forward");
      expect(engineThrust({ facing, thrust: { x: -ahead.x, y: -ahead.y } })?.direction).toBe(
        "reverse",
      );
    },
  );

  it("leaves a sideways request on rear jets", () => {
    expect(engineThrust({ facing: { x: 1, y: 0 }, thrust: { x: 0, y: 1 } })?.direction).toBe(
      "forward",
    );
  });
});

describe("canonical reverse jet data", () => {
  it("reads the teardrop at the retro share of the forward widths and the retro reach", () => {
    expect(retro.headings).toHaveLength(SHIP_HEADINGS);
    expect(retro.headings.every((mouths) => mouths.length === 2)).toBe(true);
    expect(retro.frame).toBe(rear.frame);
    expect(retro.profile).toEqual(rear.profile);
    expect(retro.length).toEqual({
      base: RETRO_JET.reach * RETRO_JET.length.base,
      exponent: 1,
      scale: RETRO_JET.reach * RETRO_JET.length.scale,
    });
    for (const level of [1, 2, 3]) {
      const forward = engineJets(rear, level).layers;
      const reverse = engineJets(retro, level).layers;
      expect(reverse.map(({ colors, length, name }) => ({ colors, length, name }))).toEqual(
        forward.map(({ colors, length, name }) => ({ colors, length, name })),
      );
      reverse.forEach((layer, index) =>
        expect(layer.width).toBeCloseTo(forward[index]!.width * RETRO_JET.width, 6),
      );
    }
  });

  it("draws behind the hull, with no occluders, at every heading", () => {
    for (let heading = 0; heading < SHIP_HEADINGS; heading++) {
      expect(retro.headings[heading]!.every((mouth) => mouth.occluders === undefined)).toBe(true);
      expect(jetsInFront(retro, heading)).toBe(false);
    }
  });

  it("projects the opposite exhaust direction while retaining the existing speed and rest rules", () => {
    const display = { displayHeight: 42, displayWidth: 42, pivot: { x: 0.5, y: 0.5 } };
    for (let heading = 0; heading < SHIP_HEADINGS; heading++) {
      const axis = rear.headings[heading]![0]!.axis;
      for (const mouth of retro.headings[heading]!) {
        expect(mouth.axis.x * axis.x + mouth.axis.y * axis.y).toBeLessThan(0);
      }
      expect(jetTriangles(engineJets(retro, 1), display, heading, 0)).toEqual([]);
      const triangles = jetTriangles(engineJets(retro, 1), display, heading, 1);
      expect(triangles.length).toBeGreaterThan(0);
      expect(
        triangles.every(({ points }) =>
          points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)),
        ),
      ).toBe(true);
    }
  });
});
