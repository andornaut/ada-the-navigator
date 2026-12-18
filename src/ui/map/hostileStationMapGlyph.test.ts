import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { CONTENT } from "../../data/content.ts";
import { HOSTILE_STATION_COPY } from "../../data/hostileStationCopy.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import type { HostileStationMapStatus, KnownHostileStationMapPlace } from "../../model/map.ts";
import { MAP_COLORS, MAP_GLYPHS } from "./layout/mapScreen.ts";
import { createMapPresentationRevision } from "./mapRenderQueue.ts";
import {
  chipGlyph,
  MAP_SCREEN_STYLE,
  MAP_THREAT_OUTLINE,
  mapScreenLabels,
  placeLines,
  travelState,
} from "./mapScreen.ts";

it("uses the native hostile-station asset while retaining friendly station identity", () => {
  expect(chipGlyph({ identified: true, symbol: "hostileStation" })).toBe("map-hostile-station");
  expect(chipGlyph({ identified: true, symbol: "station" })).toBe("map-station");
  expect(MAP_GLYPHS.hostileStation).not.toBe(MAP_GLYPHS.station);
  const source = readFileSync(
    new URL(`../../../public${uiIconUrl("map-hostile-station")}`, import.meta.url),
    "utf8",
  );
  // The shared 20 px sheet holds it with every other map glyph.
  expect(uiIconUrl("map-hostile-station")).toBe(
    uiIconUrl("map-station").replace("map-station", "map-hostile-station"),
  );
  expect(source).toContain('<view id="map-hostile-station"');
});

it("presents canonical identified rows without granting services in any current body state", () => {
  const labels = mapScreenLabels(CONTENT.labels);
  const statuses: readonly HostileStationMapStatus[] = [
    "present",
    "disabled",
    "removed",
    "unresolved",
  ];
  for (const hostileStationStatus of statuses) {
    const row: KnownHostileStationMapPlace = {
      hostileStationStatus,
      id: "hostile-site:5:1",
      identified: true,
      job: false,
      kind: "hostileStation",
      label: HOSTILE_STATION_COPY.label,
      objective: false,
      symbol: "hostileStation",
      travel: false,
      x: 300,
      y: 400,
    };
    expect(row.label).toBe("Hostile station");
    expect(chipGlyph(row)).toBe("map-hostile-station");
    expect(placeLines(labels, { x: 0, y: 0 }, null, GALAXY_SIDE, row)).toEqual([
      labels.typeLine
        .replace("{type}", labels.types.station)
        .replace("{distance}", labels.distance.replace("{distance}", "6K")),
    ]);
    for (const inDanger of [false, true]) {
      expect(travelState(inDanger, true, true, row).offered).toBe(false);
    }
  }
});

it("invalidates a retained identified row when only authoritative body status changes", () => {
  const revision = createMapPresentationRevision();
  const state = { map: { places: [{ hostileStationStatus: "present", id: "hostile-site:5:1" }] } };
  expect(revision.changed({}, state)).toBe(true);
  expect(revision.changed({}, structuredClone(state))).toBe(false);
  for (const status of ["disabled", "removed", "unresolved", "present"]) {
    state.map.places[0]!.hostileStationStatus = status;
    expect(revision.changed({}, state)).toBe(true);
    expect(revision.changed({}, structuredClone(state))).toBe(false);
  }
});

it("edges a hostile station's chip white on a dark field, selected or not, ink on a light one", () => {
  expect(MAP_THREAT_OUTLINE).toBe("#ffffff");
  const chip = '.ada-map-places .ada-map-place[data-symbol="hostileStation"]';
  expect(MAP_SCREEN_STYLE).toContain(
    `.ada-map-screen:not([data-light="true"]) ${chip}{\n    --map-place-rim:${MAP_THREAT_OUTLINE}`,
  );
  // Selection reuses the ordinary chip edge.
  expect(MAP_SCREEN_STYLE).toContain("box-shadow:var(--map-chip-edge);");
  expect(MAP_SCREEN_STYLE).not.toContain("box-shadow:var(--map-chip-edge),0 0 0");
  expect(MAP_SCREEN_STYLE).toContain(`var(--map-place-rim,${MAP_COLORS.ink})`);
});
