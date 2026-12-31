import { describe, expect, it } from "vitest";

import { ACTIVITIES, MINING_CONTRACT_SHIPMENT, SUPPLY_ITEMS } from "../../data/activities.ts";
import { CONTENT } from "../../data/content.ts";
import { deliveryDestination, DESTINATIONS, STATION_SENTENCE } from "../../data/destinations.ts";
import { FRIEND_STORIES } from "../../data/friendStories/index.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { JOB_POOL, LANDMARK_TUNING } from "../../data/jobs.ts";
import { labelKey } from "../../data/labels.ts";
import { CONVERSATION_BOX, PROJECT_FRIEND, SPACING, TYPE } from "../../data/layout.ts";
import { PHANTOM_DESTINATIONS } from "../../data/phantom.ts";
import { PROJECT_FRIENDS } from "../../data/projectAllies.ts";
import { galaxyProjects } from "../../data/projects.ts";
import { REMATCHES } from "../../data/rematches.ts";
import { GALAXIES } from "../../data/storybook.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import { galaxyRoute } from "../../model/campaignState.ts";
import { canonicalPoiName } from "../../model/poiNames.ts";
import { fill } from "../../model/shop.ts";
import { stationDisplayName } from "../../model/stations/index.ts";
import { everyLandmarkName } from "../../testing/landmarkNames.ts";
import { lineCount, measure } from "../../testing/textMetrics.ts";

// Quest details never scroll: every title fits one line, or two when it names a known station,
// and each description two (art/layout.md "Quest detail", gameplay/quests.md).

/** The title cap: TYPE.heading text room beside the chip and tracked badge, at both views. */
const TITLE_CAP = 512;
/** Lines a title naming a known station may take (gameplay/quests.md). */
const STATION_TITLE_LINES = 2;
/** The left (3/5) column's width at 874x402, the narrower view. */
const DESCRIPTION_COLUMN = 357.81;
/** The text beside the new friend's portrait in a project's details. */
const FRIEND_COLUMN = DESCRIPTION_COLUMN - CONVERSATION_BOX.portrait.frame - PROJECT_FRIEND.textGap;
/** The narrowest Jobs row text column, at 874x402 (art/layout.md "Job board row"). */
const JOB_ROW_COLUMN = 510.41;
/** Cell coordinates past the station grid's period on each side, so every label appears. */
const CELL_REACH = 20;

const label = (key: string): string => CONTENT.labels[labelKey(key)];
const titleWidth = (text: string) => measure(text, TYPE.heading.size, "bold");
const widest = (values: readonly string[]) =>
  values.reduce((best, value) => (titleWidth(value) > titleWidth(best) ? value : best));

/** A galaxy's delivery places: any station and its route's story places that take deliveries. */
const places = (galaxy: GalaxyNumber) => [
  STATION_SENTENCE,
  ...galaxyRoute(galaxy)
    .filter(deliveryDestination)
    .flatMap((id) => canonicalPoiName(CONTENT, {}, galaxy, id) ?? DESTINATIONS[id]?.sentence ?? []),
];
const settlements = PHANTOM_DESTINATIONS.map((id) => label(id));
const landmarks = everyLandmarkName(label);
const cells = Array.from({ length: 2 * CELL_REACH + 1 }, (_, index) => index - CELL_REACH);
/** Every grid station's display name, each once. */
const STATION_NAMES = [
  ...new Set(cells.flatMap((x) => cells.map((y) => stationDisplayName(`station:${x},${y}`)))),
];
/** A galaxy's delivery items, each with every known station's name. */
const stationDeliveries = (galaxy: GalaxyNumber) =>
  (JOB_POOL[galaxy]?.delivery ?? []).flatMap((item) =>
    STATION_NAMES.map((place) => ({ item, place })),
  );
const deliveryGalaxies = GALAXY_NUMBERS.filter((galaxy) => stationDeliveries(galaxy).length > 0);
/** Each supply run's item and source with every known station's name. */
const supplyRuns = Object.entries(SUPPLY_ITEMS).flatMap(([source, item]) =>
  STATION_NAMES.map((destination) => ({
    destination,
    item,
    source: canonicalPoiName(CONTENT, {}, 1, source) ?? source,
  })),
);
const chartCount = LANDMARK_TUNING.count.own.max;

/** The width model sums character advances, so the widest independent fields bound a template. */
const GENERATED: readonly (readonly [string, string])[] = [
  ...GALAXY_NUMBERS.flatMap((galaxy) => {
    const pool = JOB_POOL[galaxy];
    if (!pool) {
      return [];
    }
    const cases: (readonly [string, string])[] = [];
    if (pool.delivery.length > 0) {
      cases.push([
        `deliveryTitle (galaxy ${galaxy})`,
        fill(label("deliveryTitle"), {
          item: widest(pool.delivery),
          place: widest(places(galaxy)),
        }),
      ]);
    }
    cases.push([
      `bountyTitle (galaxy ${galaxy})`,
      fill(label("bountyTitle"), { target: pool.bounty }),
    ]);
    const rematch = REMATCHES[galaxy];
    if (rematch) {
      cases.push([
        `rematchTitle (galaxy ${galaxy})`,
        fill(label("rematchTitle"), { captain: rematch.captain }),
      ]);
    }
    if (pool.lost.length > 0) {
      cases.push([
        `searchTitle (galaxy ${galaxy})`,
        fill(label("searchTitle"), {
          item: widest(pool.lost),
        }),
      ]);
    }
    if (pool.craft.length > 0) {
      cases.push([
        `rescueTitle (galaxy ${galaxy})`,
        fill(label("rescueTitle"), {
          craft: widest(pool.craft),
        }),
      ]);
    }
    return cases;
  }),
  ["surveyTitle", fill(label("surveyTitle"), { landmark: widest(landmarks) })],
  ["chartTitle", fill(label("chartTitle"), { galaxy: widest(GALAXIES.map(({ name }) => name)) })],
  [
    "chartsTitle",
    fill(label("chartsTitle"), {
      count: chartCount,
      galaxy: widest(GALAXIES.map(({ name }) => name)),
    }),
  ],
  [
    "supplyObjective",
    fill(label("supplyObjective"), {
      destination: widest(places(1)),
      item: widest(Object.values(SUPPLY_ITEMS)),
    }),
  ],
  ["dockRepairGoal", fill(label("dockRepairGoal"), { destination: widest(settlements) })],
  [
    "contractShipmentObjective",
    fill(label("contractShipmentObjective"), {
      have: MINING_CONTRACT_SHIPMENT,
      need: MINING_CONTRACT_SHIPMENT,
    }),
  ],
];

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
  "questCarrierDetail",
  "questFoodDetail",
  "questHammerDetail",
  "questHomeDetail",
  "questHomeUnlockDetail",
  "questLampsDetail",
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

describe("Opening clues", () => {
  it.each(GALAXY_NUMBERS)("galaxy %i's fits two lines of the description column", (galaxy) => {
    const { openingClue } = CONTENT.chapters[galaxy]!;
    expect(
      lineCount(openingClue, TYPE.body.size, "regular", () => DESCRIPTION_COLUMN),
    ).toBeLessThanOrEqual(2);
  });
});

it.each(Object.values(FRIEND_STORIES).filter((story) => story !== undefined))(
  "the friend's story $title fits two lines of the description column",
  ({ description }) => {
    expect(
      lineCount(description, TYPE.body.size, "regular", () => DESCRIPTION_COLUMN),
    ).toBeLessThanOrEqual(2);
  },
);

describe("Project details", () => {
  it.each(GALAXY_NUMBERS.flatMap(galaxyProjects))(
    "fits $name's description and its friend's lines on two lines each, and the friend's name on one",
    ({ copy, id }) => {
      const lines = (text: string, column: number) =>
        lineCount(text, TYPE.body.size, "regular", () => column);
      expect(lines(label(`projectAbout${copy}`), DESCRIPTION_COLUMN)).toBeLessThanOrEqual(2);
      const { name, promise, thanks } = PROJECT_FRIENDS[id]!;
      expect(
        measure(fill(label("projectFriend"), { ally: name }), TYPE.label.size, "bold"),
      ).toBeLessThanOrEqual(FRIEND_COLUMN);
      for (const line of [promise, thanks]) {
        expect(lines(`"${line}"`, FRIEND_COLUMN)).toBeLessThanOrEqual(2);
      }
    },
  );
});

it.each(["projectNotEnoughStardust", "projectUnavailable"] as const)(
  "says %s on one line of the project details",
  (key) => {
    expect(lineCount(label(key), TYPE.body.size, "regular", () => DESCRIPTION_COLUMN)).toBe(1);
  },
);

describe("Known station names in job and quest copy", () => {
  const titleLines = (text: string) => lineCount(text, TYPE.heading.size, "bold", () => TITLE_CAP);
  const descriptionLines = (text: string) =>
    lineCount(text, TYPE.body.size, "regular", () => DESCRIPTION_COLUMN);

  it("covers every grid station label", () => {
    expect(STATION_NAMES.length).toBeGreaterThan(1);
    expect(STATION_NAMES.every((name) => name.endsWith(" Station"))).toBe(true);
  });

  it.each(deliveryGalaxies)(
    "galaxy %i delivery titles fit two title lines and one Jobs row line",
    (galaxy) => {
      for (const values of stationDeliveries(galaxy)) {
        const title = fill(label("deliveryTitle"), values);
        expect(titleLines(title), title).toBeLessThanOrEqual(STATION_TITLE_LINES);
        expect(measure(title, TYPE.body.size, "bold"), title).toBeLessThanOrEqual(JOB_ROW_COLUMN);
      }
    },
  );

  it.each(deliveryGalaxies)(
    "galaxy %i delivery descriptions fit two lines of the description column",
    (galaxy) => {
      for (const values of stationDeliveries(galaxy)) {
        const text = fill(label("questDeliveryDetail"), values);
        expect(descriptionLines(text), text).toBeLessThanOrEqual(2);
      }
    },
  );

  it("every activity's board row fits its goal and its name with the Repeatable mark on one line each", () => {
    // The mark is its 12 icon, SPACING.markGap and the word (art/shop.md "Repeatable mark").
    const mark = 12 + SPACING.markGap + measure(label("repeatable"), TYPE.label.size, "regular");
    for (const { goal, name } of Object.values(ACTIVITIES)) {
      const title = fill(label(goal), {
        destination: widest(PHANTOM_DESTINATIONS.map((id) => DESTINATIONS[id]?.sentence ?? id)),
        need: MINING_CONTRACT_SHIPMENT,
      });
      expect(measure(title, TYPE.body.size, "bold"), title).toBeLessThanOrEqual(JOB_ROW_COLUMN);
      const line =
        measure(name, TYPE.body.size, "bold") + measure(" · ", TYPE.body.size, "regular") + mark;
      expect(line, name).toBeLessThanOrEqual(JOB_ROW_COLUMN);
    }
  });

  it("supply run titles fit two title lines and descriptions two description lines", () => {
    for (const values of supplyRuns) {
      const title = fill(label("supplyObjective"), values);
      expect(titleLines(title), title).toBeLessThanOrEqual(STATION_TITLE_LINES);
      const text = fill(label("questSupplyDetail"), values);
      expect(descriptionLines(text), text).toBeLessThanOrEqual(2);
    }
  });
});
