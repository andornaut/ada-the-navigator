import { describe, expect, it } from "vitest";

import { JET_LEVELS, JET_PROFILE, jetLayers, RETRO_JET } from "../../art/tools/ship-jet-layers.ts";
import { jetLength as artJetLength, plumePolygon } from "../../art/tools/ship-plume.ts";
import mainArt from "../../public/art/ship-jets.json";
import reverseArt from "../../public/art/ship-retro-jets.json";
import { jetPlumes, readEngineJets, travelJets } from "../art/index.ts";

const main = readEngineJets(mainArt)!;
const reverse = readEngineJets(reverseArt)!;
const framePixels = { displayHeight: 96, displayWidth: 96, pivot: { x: 0, y: 0 } };

describe("reverse plume profile", () => {
  it("draws Art's full teardrop at the reverse widths, with no clip, at every heading", () => {
    const shapes = jetLayers(JET_LEVELS[0], RETRO_JET.width);
    for (const f of [0.2, 1]) {
      const jets = travelJets(main, reverse, 1, "reverse")!;
      const length = artJetLength(reverseArt.length, f);
      reverseArt.headings.forEach(({ index, mouths }) => {
        const plumes = jetPlumes(jets, framePixels, index, f);
        expect(plumes).toHaveLength(mouths.length * shapes.length);
        mouths.forEach(({ anchor, axis, half }, mouth) => {
          shapes.forEach((shape, layer) => {
            const expected = plumePolygon(
              JET_PROFILE,
              {
                anchor: anchor as [number, number],
                axis: axis as [number, number],
                half: half as [number, number],
              },
              shape,
              length,
            ).flat();
            const { points } = plumes[mouth * shapes.length + layer]!;
            const actual = points.flatMap(({ x, y }) => [x, y]);
            expect(actual).toHaveLength(expected.length);
            actual.forEach((value, at) => expect(value).toBeCloseTo(expected[at]!, 9));
          });
        });
      });
    }
  });

  it("takes the reverse geometry with its own layers at each Engine level", () => {
    for (const level of [1, 2, 3]) {
      const jets = travelJets(main, reverse, level, "reverse")!;
      expect(jets.headings).toBe(reverse.headings);
      expect(jets.layers).toEqual(reverse.engineLevels[level - 1]);
    }
  });

  it("disables the plume when the selected direction has no geometry", () => {
    expect(travelJets(main, undefined, 1, "reverse")).toBeUndefined();
    expect(travelJets(undefined, reverse, 1, "forward")).toBeUndefined();
  });
});
