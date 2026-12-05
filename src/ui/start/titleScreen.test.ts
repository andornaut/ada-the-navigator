import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { readAboardArt } from "../../art/aboardArt.ts";
import { engineJets, readEngineJets } from "../../art/index.ts";
import { START_SCREEN } from "../layout/startScreen.ts";
import { START_SCREEN_CLASS, START_SCREEN_STYLE } from "./startScreen.ts";
import { jetPolygons, readTitleScreen, type TitleAsset, titleShip } from "./titleScreen.ts";

const publicJson = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../public${path}`, import.meta.url), "utf8"));
const manifest = publicJson("/art/manifest.json") as { assets: TitleAsset[]; titleScreen: string };
const data = publicJson(manifest.titleScreen) as Record<string, unknown>;
// The title ship's jets draw at Engine level 1.
const jets = engineJets(readEngineJets(publicJson("/art/ship-jets.json"))!, 1);
const art = readTitleScreen(manifest.assets, jets, data)!;
type Fields = Record<string, unknown>;
const ship = data.ship as Fields & { jetMouths: Fields[] };
/** title-screen.json with its ship's jetMouths changed by `change`. */
const withMouths = (change: (mouth: Fields, index: number) => Fields) => ({
  ...data,
  ship: { ...ship, jetMouths: ship.jetMouths.map(change) },
});

describe("title screen art", () => {
  it("draws the jump home's title ship with aboard.json's Engine level jets", () => {
    const aboard = readAboardArt(
      (data.ship as Fields).frame,
      publicJson((publicJson("/art/manifest.json") as { aboard: string }).aboard),
    )!;
    const engine = readEngineJets(publicJson("/art/ship-jets.json"))!;
    const fills = (level: number) =>
      [
        ...new Set(
          jetPolygons(readTitleScreen(manifest.assets, engineJets(engine, level), data)!).map(
            ({ fill }) => fill,
          ),
        ),
      ].sort();
    // Ordinary and holodisk pages: Engine 1's blue; the jump home: Engine 2's red, as Art lists.
    expect(fills(1)).toEqual(["#2585d0", "#64caff"]);
    expect(fills(aboard.emergency.engineLevel)).toEqual(["#da4531", "#fcbd9f"]);
  });

  it("draws the selected paint's ship-52, Classic's before a paint or for an unknown one", () => {
    expect(titleShip(art, null)).toBe("/art/ship-52.svg");
    const cobalt = manifest.assets.find(({ id }) => id === "ship-cobalt-52")!;
    expect(titleShip(art, "cobalt")).toBe(cobalt.path);
    expect(titleShip(art, "unknown")).toBe("/art/ship-52.svg");
  });

  it.each([
    ["a zero jetLengthScale", { jetLengthScale: 0 }],
    ["a non-numeric jetLengthScale", { jetLengthScale: "1.3" }],
    ["empty jetMouths", { jetMouths: [] }],
    ["a malformed mouth", { jetMouths: [{ anchor: [1], axis: [0, 1], half: [1, 0] }] }],
  ])("reads no art from %s", (_, change) => {
    const changed = { ...data, ship: { ...ship, ...change } };
    expect(readTitleScreen(manifest.assets, jets, changed)).toBeNull();
  });

  it("keeps full-frame jet coordinates aligned when the manifest sprite pivot changes", () => {
    const assets = manifest.assets.map((asset) =>
      asset.id === "ship-52" ? { ...asset, pivot: { x: 0.2, y: 0.8 } } : asset,
    );
    const shifted = readTitleScreen(assets, jets, data)!;
    const expected = jetPolygons(art);
    for (const [index, polygon] of jetPolygons(shifted).entries()) {
      const points = polygon.points.split(/[ ,]/u).map(Number);
      const original = expected[index]!.points.split(/[ ,]/u).map(Number);
      points.forEach((point, coordinate) => expect(point).toBeCloseTo(original[coordinate]!, 10));
    }
  });

  it("moves authored per-mouth occluders into the same full title frame as their plume", () => {
    const occluders = [
      [
        { x: 12, y: 30 },
        { x: 20, y: 30 },
        { x: 20, y: 40 },
      ],
    ];
    const authored = occluders.map((polygon) => polygon.map(({ x, y }) => [x, y]));
    const masked = withMouths((mouth, index) =>
      index === 0 ? { ...mouth, occluders: authored } : mouth,
    );
    const assets = manifest.assets.map((asset) =>
      asset.id === "ship-52" ? { ...asset, pivot: { x: 0.2, y: 0.8 } } : asset,
    );
    const title = readTitleScreen(assets, jets, masked)!;
    const polygons = jetPolygons(title);
    const expected = occluders.map((polygon) =>
      polygon
        .map(
          ({ x, y }) =>
            `${(x * START_SCREEN.ship.size) / jets.frame},${(y * START_SCREEN.ship.size) / jets.frame}`,
        )
        .join(" "),
    );
    expect(polygons[0]!.occluders).toHaveLength(expected.length);
    polygons[0]!.occluders!.forEach((polygon, index) => {
      const coordinates = polygon.split(/[ ,]/u).map(Number);
      const wanted = expected[index]!.split(/[ ,]/u).map(Number);
      coordinates.forEach((coordinate, point) =>
        expect(coordinate).toBeCloseTo(wanted[point]!, 10),
      );
    });
    const untouched = jetPolygons(readTitleScreen(assets, jets, data)!)[3]!;
    expect(polygons[3]!.occluders).toEqual(untouched.occluders);
  });

  it("reads no art from malformed data", () => {
    expect(readTitleScreen(manifest.assets, jets, { ...data, version: 2 })).toBeNull();
    expect(
      readTitleScreen(manifest.assets, jets, { ...data, field: { at: [0], id: "title-field" } }),
    ).toBeNull();
    expect(
      readTitleScreen(manifest.assets, jets, { ...data, wordmark: { id: "missing" } }),
    ).toBeNull();
    expect(
      readTitleScreen(manifest.assets, jets, { ...data, ship: { frame: 99, jetSpeed: 0.8 } }),
    ).toBeNull();
    expect(readTitleScreen(manifest.assets, jets, null)).toBeNull();
    // Without valid jets the ship still draws, with none.
    expect(readTitleScreen(manifest.assets, undefined, data)?.jets).toEqual([]);
  });
});

describe("start screen style", () => {
  const rule = (selector: string) => {
    const start = START_SCREEN_STYLE.indexOf(`${selector}{`);
    expect(start, selector).toBeGreaterThanOrEqual(0);
    return START_SCREEN_STYLE.slice(start, START_SCREEN_STYLE.indexOf("}", start));
  };

  it("covers the play area under the HUD row's nav discs", () => {
    expect(START_SCREEN_CLASS).toBe("ada-start");
    const root = rule(`.${START_SCREEN_CLASS}`);
    expect(root).toContain("inset:0");
    // The controls overlay, with Achievements and Settings, draws at z-index 10.
    expect(root).toContain("z-index:4");
  });
});
