import { ROUTE_POSITION } from "../data/galaxies.ts";
import { CHART_PRICES } from "../data/jobs.ts";
import { STATION_KEEPER_COPY } from "../data/stationCopy.ts";
import { galaxyCard } from "../data/storybook.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { landmarkById, landmarkLabel } from "./landmarks.ts";
import type { QuestEntry } from "./questDetails.ts";
import { fill } from "./shop.ts";

// Chart sales (gameplay/quests.md "Chart sales"): a landmark charted by Scan that pays no survey
// waits as an unsold chart until Ada docks at any station in its galaxy, which buys them all.

/** The Stardust one chart sells for in a galaxy, by its route position. */
export function chartPrice(galaxy: GalaxyNumber): number {
  return CHART_PRICES[ROUTE_POSITION[galaxy]];
}

/** The keeper's line for a docking that sells `charts`: one names its landmark. */
export function chartSaleLine(
  label: (key: string) => string,
  galaxy: GalaxyNumber,
  charts: readonly string[],
): string {
  const site = charts.length === 1 ? landmarkById(galaxy, charts[0]!) : undefined;
  return site
    ? fill(STATION_KEEPER_COPY.charts.one, { landmark: landmarkLabel(label, site) })
    : fill(STATION_KEEPER_COPY.charts.several, { count: charts.length });
}

/** A galaxy's unsold charts' Quests row id. */
export function chartsQuestId(galaxy: GalaxyNumber): string {
  return `charts:${galaxy}`;
}

/**
 * A galaxy's Station jobs row while it has unsold charts, with the landmark icon of its oldest
 * chart: no task slot, Drop, marker or route, since any station there buys them.
 */
export function chartsQuestEntry(
  label: (key: string) => string,
  galaxy: GalaxyNumber,
  charts: readonly string[],
): QuestEntry | null {
  const site = charts.length ? landmarkById(galaxy, charts[0]!) : undefined;
  if (!site) {
    return null;
  }
  const count = charts.length;
  const text = fill(label(count === 1 ? "chartTitle" : "chartsTitle"), {
    count,
    galaxy: galaxyCard(galaxy).name,
  });
  // The icon's location takes the row's own id, never a place's, so no landmark links to the row
  // for contextual Use or the Map.
  const id = chartsQuestId(galaxy);
  return {
    galaxy,
    id,
    line: {
      description: label("chartsAbout"),
      kind: "job",
      objectives: [{ checked: false, label: text, location: id }],
      reward: fill(label("jobReward"), { amount: count * chartPrice(galaxy) }),
      target: null,
      text,
    },
    locations: [{ id, label: landmarkLabel(label, site), symbol: site.kind }],
  };
}
