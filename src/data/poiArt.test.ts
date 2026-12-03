import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { GALAXY_ID } from "./galaxies.ts";
import { type DrawnRect, POI_ART } from "./poiArt.ts";

interface Asset {
  readonly destination?: string;
  readonly displayHeight: number;
  readonly displayWidth: number;
  readonly id: string;
  readonly outpost?: string;
  readonly pivot: { readonly x: number; readonly y: number };
  readonly station?: string;
}

const art = (path: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../public/art/${path}`, import.meta.url), "utf8"));
const assets = (path: string) => (art(path) as { assets: Asset[] }).assets;
// To the thousandth, halves away from zero on either side of the pivot.
const round = (value: number) => (Math.sign(value) * Math.round(Math.abs(value) * 1000)) / 1000 + 0;

/** The union of the frames' extents about their pivots, as the scene draws them. */
function drawn(frames: readonly Asset[]): DrawnRect {
  expect(frames.length).toBeGreaterThan(0);
  let [left, right, top, bottom] = [0, 0, 0, 0];
  for (const { displayHeight: h, displayWidth: w, pivot } of frames) {
    left = Math.min(left, -pivot.x * w);
    right = Math.max(right, (1 - pivot.x) * w);
    top = Math.min(top, -pivot.y * h);
    bottom = Math.max(bottom, (1 - pivot.y) * h);
  }
  return { bottom: round(bottom), left: round(left), right: round(right), top: round(top) };
}

it("matches Art's station, outpost and landmark art (src/art/stationArt.ts)", () => {
  const core = assets("manifest.json");
  const byId = new Map(core.map((asset) => [asset.id, asset]));
  const stations: Record<string, DrawnRect> = {};
  const outposts: Record<string, DrawnRect> = {};
  for (const [galaxy, name] of Object.entries(GALAXY_ID)) {
    const own = assets(`${name}/manifest.json`);
    const station = own.filter((a) => a.destination === "station" || a.station !== undefined);
    const hub = own.filter((a) => a.destination === "hub");
    stations[galaxy] = drawn(
      station.length
        ? station
        : hub.length
          ? hub
          : [byId.get("station-a")!, byId.get("station-b")!],
    );
    for (const role of new Set(own.flatMap((a) => a.outpost ?? []))) {
      outposts[role] = drawn(own.filter((a) => a.outpost === role));
    }
  }
  const jobs = (
    art("jobs.json") as {
      landmarks: Record<string, { frames?: string[]; galaxy?: string; layers?: { id: string }[] }>;
    }
  ).landmarks;
  // A galaxy's own kinds draw from that galaxy's manifest, the shared kinds from core.
  const landmarks = Object.fromEntries(
    Object.entries(jobs).map(([kind, { frames, galaxy, layers }]) => {
      const source = galaxy
        ? new Map(assets(`${galaxy}/manifest.json`).map((asset) => [asset.id, asset]))
        : byId;
      const ids = frames ?? layers!.map(({ id }) => id);
      return [kind, drawn(ids.map((id) => source.get(id)!))];
    }),
  );
  expect(Object.keys(landmarks)).toHaveLength(15);
  expect(POI_ART).toEqual({ landmarks, outposts, stations });
});
