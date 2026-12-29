import { randomStream } from "@andornaut/game-kit/runtime/random";

import { CHART_PRICE_RANGE } from "../data/jobs.ts";
import type { LabelKey } from "../data/labels.ts";
import { drawReward } from "../data/questRewards.ts";
import { STATION_KEEPER_COPY } from "../data/stationCopy.ts";
import { galaxyCard } from "../data/storybook.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { landmarkById, landmarkLabel } from "./landmarks.ts";
import type { QuestEntry } from "./questDetails.ts";
import { fill } from "./shop.ts";
import { identityStream, type LayoutContext } from "./world/index.ts";

// Chart sales (gameplay/quests.md "Chart sales"): a landmark charted by Scan that pays no survey
// waits as an unsold chart until Ada docks at any station in its galaxy, which buys them all.

/** The Stardust a chart sells for: drawn from the chart price range by its layout and landmark. */
export function chartPrice(layout: LayoutContext, galaxy: GalaxyNumber, chart: string): number {
  return drawReward(
    CHART_PRICE_RANGE,
    randomStream(identityStream(layout, galaxy), `chart:${chart}`),
  );
}

/** What a galaxy's station pays for `charts` together. */
export function chartsPrice(
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  charts: readonly string[],
): number {
  return charts.reduce((sum, chart) => sum + chartPrice(layout, galaxy, chart), 0);
}

/** The keeper's line for a docking that sells `charts`, with the amount: one names its landmark. */
export function chartSaleLine(
  label: (key: LabelKey) => string,
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  charts: readonly string[],
): string {
  const amount = chartsPrice(layout, galaxy, charts);
  const site = charts.length === 1 ? landmarkById(layout, galaxy, charts[0]!) : undefined;
  return site
    ? fill(STATION_KEEPER_COPY.charts.one, { amount, landmark: landmarkLabel(label, site) })
    : fill(STATION_KEEPER_COPY.charts.several, { amount, count: charts.length });
}

const chartSalePatterns = Object.values(STATION_KEEPER_COPY.charts).map(
  (template) =>
    new RegExp(
      `^${template
        .split(/(\{amount\} Stardust|\{\w+\})/u)
        .map((part) => {
          if (part === "{amount} Stardust") {
            return "(?<payout>[1-9]\\d* Stardust)";
          }
          if (part === "{count}") {
            return "[1-9]\\d*";
          }
          if (part === "{landmark}") {
            return ".+";
          }
          return part.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
        })
        .join("")}$`,
      "du",
    ),
);

/** Find the currency phrase in a saved keeper receipt using the sale's authored templates. */
export function chartSalePayoutRange(
  line: string,
): readonly [start: number, end: number] | undefined {
  for (const pattern of chartSalePatterns) {
    const range = pattern.exec(line)?.indices?.groups?.payout;
    if (range) {
      return range;
    }
  }
  return undefined;
}

/** A galaxy's unsold charts' Quests row id. */
export function chartsQuestId(galaxy: GalaxyNumber): string {
  return `charts:${galaxy}`;
}

/**
 * A galaxy's Station jobs row while it has unsold charts, with the Survey job icon: no task slot,
 * Drop or route, and no place linked, since any station there buys them. Tracking it on the job
 * track guides to one held station.
 */
export function chartsQuestEntry(
  label: (key: LabelKey) => string,
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  charts: readonly string[],
): QuestEntry | null {
  const count = charts.length;
  if (!count) {
    return null;
  }
  const text = fill(label(count === 1 ? "chartTitle" : "chartsTitle"), {
    count,
    galaxy: galaxyCard(galaxy).name,
  });
  return {
    galaxy,
    id: chartsQuestId(galaxy),
    jobType: "survey",
    line: {
      description: label("chartsAbout"),
      kind: "job",
      objectives: [{ checked: false, label: text }],
      reward: fill(label("jobReward"), { amount: chartsPrice(layout, galaxy, charts) }),
      target: null,
      text,
    },
    locations: [],
  };
}
