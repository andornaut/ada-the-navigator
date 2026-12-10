import { describe, expect, it } from "vitest";

import {
  MINING_CONTRACT_DEPOSITS,
  MINING_CONTRACT_SHIPMENT,
  SUPPLY_ITEMS,
} from "../../data/activities.ts";
import { CONTENT } from "../../data/content.ts";
import { deliveryDestination, DESTINATIONS, STATION_SENTENCE } from "../../data/destinations.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { JOB_POOL } from "../../data/jobs.ts";
import { TYPE } from "../../data/layout.ts";
import { PHANTOM_DESTINATIONS } from "../../data/phantom.ts";
import { STATION_NAME_WORDS } from "../../data/stationCopy.ts";
import { GALAXIES } from "../../data/storybook.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { galaxyRoute } from "../../model/campaignState.ts";
import { landmarkLabel, landmarkSites } from "../../model/landmarks.ts";
import { fill } from "../../model/shop.ts";
import { lineCount, measure } from "../../testing/textMetrics.ts";

// Quest details never scroll: every title fits one line and each description two (art/layout.md
// "Quest detail", gameplay/quests.md).

/** The title cap: TYPE.heading text room beside the chip and tracked badge, at both views. */
const TITLE_CAP = 512;
/** The left (3/5) column's width at 874x402, the narrower view. */
const DESCRIPTION_COLUMN = 357.81;

const label = (key: string): string => {
  const text = CONTENT.labels[key];
  if (text === undefined) {
    throw new Error(`Missing label ${key}`);
  }
  return text;
};
const titleWidth = (text: string) => measure(text, TYPE.heading.size, "bold");
const widest = (values: readonly string[]) =>
  values.reduce((best, value) => (titleWidth(value) > titleWidth(best) ? value : best));

/** A galaxy's delivery places: any station and its route's story places that take deliveries. */
const places = (galaxy: GalaxyNumber) => [
  STATION_SENTENCE,
  ...galaxyRoute(galaxy)
    .filter(deliveryDestination)
    .flatMap((id) => DESTINATIONS[id]?.sentence ?? []),
];
const settlements = PHANTOM_DESTINATIONS.map((id) => label(id));
const landmarks = GALAXY_NUMBERS.flatMap((galaxy) =>
  landmarkSites(galaxy).map((site) => landmarkLabel(label, site)),
);
const chartCount = Math.max(...GALAXY_NUMBERS.map((galaxy) => landmarkSites(galaxy).length));
const stations = STATION_NAME_WORDS.flatMap((column) =>
  STATION_NAME_WORDS.map((row) => `${column === row ? column : `${column} ${row}`} Station`),
);

/** Each generated title template, filled with its widest values. */
const GENERATED: readonly (readonly [string, string])[] = [
  ...GALAXY_NUMBERS.flatMap((galaxy) => {
    const pool = JOB_POOL[galaxy];
    return pool
      ? [
          ...pool.delivery.flatMap((item) =>
            places(galaxy).map((place) => [
              "deliveryTitle",
              fill(label("deliveryTitle"), { item, place }),
            ]),
          ),
          ...pool.lost.map((item) => ["huntTitle", fill(label("huntTitle"), { item })]),
          ...pool.craft.map((craft) => ["rescueTitle", fill(label("rescueTitle"), { craft })]),
        ]
      : [];
  }),
  ["surveyTitle", fill(label("surveyTitle"), { landmark: widest(landmarks) })],
  ...GALAXIES.flatMap(({ name: galaxy }) => [
    ["chartTitle", fill(label("chartTitle"), { galaxy })],
    ["chartsTitle", fill(label("chartsTitle"), { count: chartCount, galaxy })],
  ]),
  ["questLeadPosted", fill(label("questLeadPosted"), { station: widest(stations) })],
  ...Object.values(SUPPLY_ITEMS).flatMap((item) =>
    places(1).map((destination) => [
      "supplyObjective",
      fill(label("supplyObjective"), { destination, item }),
    ]),
  ),
  ...settlements.map((destination) => [
    "dockRepairGoal",
    fill(label("dockRepairGoal"), { destination }),
  ]),
  [
    "contractObjective",
    fill(label("contractObjective"), {
      have: MINING_CONTRACT_DEPOSITS,
      need: MINING_CONTRACT_DEPOSITS,
    }),
  ],
  [
    "contractShipmentObjective",
    fill(label("contractShipmentObjective"), {
      have: MINING_CONTRACT_SHIPMENT,
      need: MINING_CONTRACT_SHIPMENT,
    }),
  ],
].map(([source, text]) => [source!, text!] as const);

/** Each authored Quest details title. */
const AUTHORED: readonly (readonly [string, string])[] = [
  ...GALAXY_NUMBERS.flatMap((galaxy) =>
    (CONTENT.chapters[galaxy]?.objectives ?? []).map(
      (text, index) => [`chapter ${galaxy} objective ${index}`, text] as const,
    ),
  ),
  ...["calfFind", "calfGuide", "courierGoal", "needleGoal"].map(
    (key) => [key, label(key)] as const,
  ),
];

/** Story quest descriptions, each in the left column. */
const DESCRIPTIONS = [
  "questExploreDetail",
  "questFoodDetail",
  "questRegularsDetail",
  "questSparePartsDetail",
  "questToolkitDetail",
] as const;

describe("Quest details titles", () => {
  it.each([...AUTHORED, ...GENERATED])("%s fits one line: %s", (_source, text) => {
    expect(titleWidth(text)).toBeLessThanOrEqual(TITLE_CAP);
  });

  it.each(DESCRIPTIONS)("%s fits two lines of the description column", (key) => {
    expect(
      lineCount(label(key), TYPE.body.size, "regular", () => DESCRIPTION_COLUMN),
    ).toBeLessThanOrEqual(2);
  });
});
