import type { MapSymbol } from "../data/destinations.ts";
import type { DialogueText } from "../data/dialogueText.ts";
import { STORY_ITEM_NAMES } from "../data/itemNames.ts";
import { huntsShip, type JobType } from "../data/jobs.ts";
import type { LabelKey } from "../data/labels.ts";
import { NEEDLE } from "../data/needle.ts";
import { NEEDLE_COURSE_COPY } from "../data/needleCopy.ts";
import { rematchOf } from "../data/rematches.ts";
import type { GalaxyNumber, Vec } from "../data/types.ts";
import { activityDeliveryItem } from "./activities.ts";
import { questItemPlace } from "./indicators.ts";
import { namesLandmark } from "./landmarks.ts";
import type { QuestDetails, QuestLine } from "./map.ts";
import { courseBestLine } from "./ringCourseClock.ts";
import { sentence } from "./sentence.ts";
import { fill } from "./shop.ts";
import { fillDialogueSlot } from "./taskDialogue.ts";
import type { GalaxyProgress, HeldJob, OptionalTask } from "./types.ts";

export function storyQuestId(galaxy: GalaxyNumber, stage: number): string {
  return `story:${galaxy}:${stage}`;
}

export function taskQuestId(galaxy: GalaxyNumber, task: OptionalTask): string {
  return `${task.kind}:${galaxy}:${task.id}`;
}

/** Whether a Quests row is a held activity's, which carries the Repeatable mark. */
export function activityQuestId(id: string): boolean {
  return id.startsWith("activity:");
}

export interface QuestObjective {
  readonly label: string;
  readonly checked: boolean;
  readonly count?: string;
  /** A canonical inventory category for an already named item. */
  readonly itemKind?: "carrying" | "holodisk" | "ore" | "towing";
  /** Only a discovered or step-revealed location identity, never a hidden destination. */
  readonly location?: string;
}

interface QuestObjectiveFacts {
  readonly currentItemKind?: QuestObjective["itemKind"];
  readonly objectives?: readonly QuestObjective[];
}

/** A live quest view with a stable identity and only already known location labels. */
export interface QuestEntry {
  readonly id: string;
  readonly galaxy: GalaxyNumber;
  readonly jobType?: JobType;
  readonly line: Extract<QuestLine, { kind: "friend" | "story" | "job" }> & QuestObjectiveFacts;
  readonly locations: readonly {
    readonly id: string;
    readonly label: string;
    readonly symbol?: MapSymbol;
  }[];
}

export interface QuestDetailContext {
  readonly galaxy: GalaxyNumber;
  readonly label: (key: LabelKey) => string;
  /**
   * Canonical POI name or the existing text fallback, with "the station" for a station the galaxy
   * does not know yet: for located places, and for the places a delivery or supply run
   * description names whether or not they are mapped.
   */
  readonly placeLabel: (id: string) => string;
  readonly jobText: (job: Readonly<HeldJob>) => { readonly detail: string; readonly title: string };
  readonly miningMilestones: readonly number[];
  /** Whether the galaxy after this one on the route is still locked. */
  readonly nextGalaxyLocked: boolean;
  /** What to look for in space while the story step is still "Explore the galaxy". */
  readonly openingClue: string;
}

export interface QuestDetailSnapshot {
  readonly progress: Readonly<
    Pick<
      GalaxyProgress,
      "stage" | "introduced" | "resolved" | "questComplete" | "questItem" | "deposited"
    >
  > & {
    readonly courseBest?: number;
    readonly holodisk?: boolean;
    readonly known: readonly string[];
    readonly stations: readonly string[];
  };
  readonly flight: {
    readonly cargo: number;
    readonly calf?: { readonly following: boolean };
    readonly tow?: Vec;
  };
  readonly task?: Readonly<OptionalTask>;
  /** The index of the galaxy's current story objective in its chapter's objectives. */
  readonly objectiveIndex: number;
}

/** Destination is distinct from the map's current-step target while cargo awaits collection. */
type RoutedQuestDetails = QuestDetails & QuestObjectiveFacts;

function descriptionFields(
  description: DialogueText,
): Pick<QuestDetails, "description" | "inlineDescription"> {
  return typeof description === "string"
    ? { description }
    : { description: description.text, inlineDescription: description };
}

/** Mark the item only in the stage's authored clause, leaving other occurrences alone. */
function storyCargoDescription(description: string, clause: string, item: string): DialogueText {
  const authored = fill(clause, { item });
  const start = description.indexOf(authored);
  if (start < 0 || start !== description.lastIndexOf(authored)) {
    return description;
  }
  const nounStart = start + clause.indexOf("{item}");
  return {
    icons: [{ end: nounStart + item.length, icon: "cargo", start: nounStart }],
    text: description,
  };
}

/**
 * An item's name inside an objective sentence. Capitalized display names belong to the status
 * pill, Ship card and item notices (gameplay/player-copy.md "Carried item names").
 */
function sentenceName(name: string): string {
  return name.charAt(0).toLowerCase() + name.slice(1);
}

/** The Mining Hub's "Ask the regulars to approach together" objective. */
const REGULARS_OBJECTIVE = 4;
/** Its "Beat the Outrigger Carrier" objective. */
const CARRIER_OBJECTIVE = 3;
/** Andromeda's step while a lost ship follows its lamps. */
const LAMPS_OBJECTIVE = 5;
/** The Outposts' "Beat Hammer" objective. */
const HAMMER_OBJECTIVE = 3;

/** Presentation only: no economy, task, progress or fog mutation. */
export function questDetails(
  context: QuestDetailContext,
  snapshot: QuestDetailSnapshot,
): {
  readonly storyDetails?: RoutedQuestDetails;
  readonly jobDetails?: RoutedQuestDetails;
} {
  const { flight, progress, task } = snapshot;
  const text = (key: LabelKey, tokens: Readonly<Record<string, string | number>> = {}) =>
    fill(context.label(key), tokens);
  const known = (id: string) => progress.known.includes(id) || progress.stations.includes(id);
  const visible = (id: string): string | null => (known(id) ? id : null);
  const count = (current: number, required: number) => text("questProgress", { current, required });
  const carrying = (item: string, carried: boolean) =>
    text(carried ? "questDeliver" : "questCollect", { item });
  const delivery = (item: string, carried: boolean): readonly QuestObjective[] => [
    { checked: carried, itemKind: "carrying", label: text("questCollect", { item }) },
    { checked: false, itemKind: "carrying", label: text("questDeliver", { item }) },
  ];
  const ore = sentenceName(context.label("ore"));
  const storyItem = (item: string) => `the ${sentenceName(STORY_ITEM_NAMES[item]!)}`;
  const mining = (deposited: number, required: number): readonly QuestObjective[] => [
    {
      checked: deposited > 0 || flight.cargo > 0,
      itemKind: "ore",
      label: text("questCollect", { item: ore }),
    },
    {
      checked: deposited >= required,
      count: count(deposited, required),
      itemKind: "ore",
      label: text("questDeliver", { item: ore }),
    },
  ];
  let storyDetails: RoutedQuestDetails | undefined;
  if (!progress.resolved && !progress.questComplete && snapshot.objectiveIndex === 0) {
    // Every galaxy's first objective, "Explore the galaxy", names no place, so it has no route.
    storyDetails = { description: context.openingClue };
  } else if (!progress.resolved && !progress.questComplete && progress.introduced) {
    if (context.galaxy === 1 && snapshot.objectiveIndex === HAMMER_OBJECTIVE) {
      storyDetails = { description: context.label("questHammerDetail") };
    } else if (context.galaxy === 1) {
      // These are the three exchanges performed by interact, including replacement cargo.
      const exchange = (
        [
          {
            clause: "Take their {item} to the workshop",
            item: "food",
            key: "questFoodDetail",
            noun: "food",
            source: "growers",
          },
          {
            clause: "Take its {item} to the salvagers",
            item: "toolkit",
            key: "questToolkitDetail",
            noun: "tool kit",
            source: "workshop",
          },
          {
            clause: "have {item} to spare",
            item: "parts",
            key: "questSparePartsDetail",
            noun: "parts",
            source: "salvagers",
          },
        ] as const
      )[progress.stage - 1];
      if (exchange) {
        const carried = progress.questItem === exchange.item;
        const destination = questItemPlace(exchange.item);
        storyDetails = {
          ...descriptionFields(
            storyCargoDescription(context.label(exchange.key), exchange.clause, exchange.noun),
          ),
          destination: destination === null ? null : visible(destination),
          nextStep: carrying(storyItem(exchange.item), carried),
          objectives: [
            ...["food", "toolkit"].slice(0, progress.stage - 1).map((item): QuestObjective => ({
              checked: true,
              itemKind: "carrying",
              label: text("questDeliver", { item: storyItem(item) }),
            })),
            ...delivery(storyItem(exchange.item), carried),
          ],
          progress: count(Number(carried), 1),
          requirements: [
            progress.stage < 2
              ? { checked: progress.questItem === "food", label: context.label("questFoodAboard") }
              : { checked: true, label: context.label("questFoodDelivered") },
            ...(progress.stage >= 2
              ? [{ checked: progress.stage >= 3, label: context.label("questToolkitDelivered") }]
              : []),
            ...(progress.stage >= 3
              ? [
                  {
                    checked: progress.questItem === "parts",
                    label: context.label("questSparePartsAboard"),
                  },
                ]
              : []),
          ],
          source: visible(exchange.source),
        };
      }
    } else if (context.galaxy === 5 && snapshot.objectiveIndex === LAMPS_OBJECTIVE) {
      storyDetails = { description: context.label("questLampsDetail") };
    } else if (context.galaxy === 2 && snapshot.objectiveIndex === CARRIER_OBJECTIVE) {
      storyDetails = { description: context.label("questCarrierDetail") };
    } else if (context.galaxy === 2 && snapshot.objectiveIndex === REGULARS_OBJECTIVE) {
      storyDetails = { description: context.label("questRegularsDetail") };
    } else if (context.galaxy === 2) {
      const index = ({ 1: 0, 2: 1, 4: 2 } as Readonly<Record<number, number>>)[progress.stage];
      const required = index === undefined ? undefined : context.miningMilestones[index];
      if (required !== undefined) {
        storyDetails = {
          nextStep: carrying(flight.cargo > 0 ? `${flight.cargo} ${ore}` : ore, flight.cargo > 0),
          objectives: mining(progress.deposited, required),
          progress: count(progress.deposited, required),
          requirements: [
            {
              count: count(progress.deposited, required),
              label: context.label("questOreDeposited"),
            },
          ],
        };
      }
    }
  }
  if (!progress.resolved && progress.introduced && progress.questComplete && context.galaxy === 1) {
    storyDetails = {
      objectives: ["food", "toolkit", "parts"].map((item) => ({
        checked: true,
        itemKind: "carrying" as const,
        label: text("questDeliver", { item: storyItem(item) }),
      })),
    };
  }
  // Cartwheel's current step is the approach that ends with the gift, not the disk itself.
  if (
    !progress.resolved &&
    progress.introduced &&
    progress.questComplete &&
    !progress.holodisk &&
    context.galaxy !== 2
  ) {
    storyDetails = { ...storyDetails, currentItemKind: "holodisk" };
  }
  if (!progress.resolved && progress.introduced && progress.questComplete && progress.holodisk) {
    // Every galaxy's last objective, "Go home to Earth when ready".
    storyDetails = {
      ...storyDetails,
      description: context.label(
        context.nextGalaxyLocked ? "questHomeUnlockDetail" : "questHomeDetail",
      ),
    };
  }
  let jobDetails: RoutedQuestDetails | undefined;
  if (task) {
    const reward = text("jobReward", { amount: task.reward });
    const activityItem = task.kind === "activity" ? activityDeliveryItem(task) : undefined;
    if (task.kind === "job") {
      const key = (
        {
          bounty: "questBountyDetail",
          delivery: "questDeliveryDetail",
          rematch: "questRematchDetail",
          rescue: "questRescueDetail",
          search: "questSearchDetail",
          survey: "questSurveyDetail",
        } as const
      )[task.type];
      const landmark =
        task.type === "survey" && namesLandmark(context.galaxy, task.target.id)
          ? context.placeLabel(task.target.id)
          : undefined;
      const template = context.label(key);
      const values = {
        captain: task.type === "rematch" ? (rematchOf(task.item)?.captain ?? "") : "",
        craft: task.item.replace(/^(?:a|an)\s+/iu, ""),
        item: task.item,
        landmark: landmark ?? context.label("questExplore"),
        // The same name as the title; only the endpoint lines withhold unmapped places.
        place: task.type === "delivery" ? context.placeLabel(task.target.id) : "",
      };
      const description =
        task.type === "survey" || huntsShip(task.type)
          ? fill(template, values)
          : fillDialogueSlot(
              template,
              values,
              task.type === "rescue" ? "craft" : "item",
              task.type === "rescue" ? "towing" : "cargo",
            );
      jobDetails = {
        ...descriptionFields(description || context.jobText(task).detail),
        ...(task.type === "rescue"
          ? {
              requirements: [
                { checked: flight.tow !== undefined, label: context.label("questTowLineAttached") },
              ],
            }
          : {}),
        reward,
      };
      if (task.type === "search") {
        jobDetails = {
          ...jobDetails,
          objectives: [
            { checked: task.entered === true, label: "Find the search area" },
            {
              checked: false,
              itemKind: "carrying",
              // The lost item takes "the", as in questSearchDetail.
              label: text("questCollect", { item: `the ${task.item}` }),
            },
          ],
        };
      } else if (task.type === "rescue") {
        jobDetails = {
          ...jobDetails,
          objectives: [
            { checked: flight.tow !== undefined, itemKind: "towing", label: "Attach the tow line" },
            { checked: false, itemKind: "towing", label: context.jobText(task).title },
          ],
        };
      } else if (huntsShip(task.type)) {
        jobDetails = {
          ...jobDetails,
          objectives: [{ checked: false, label: context.jobText(task).title }],
        };
      } else if (task.type === "survey") {
        jobDetails = {
          ...jobDetails,
          objectives: [
            {
              checked: false,
              label: context.jobText(task).title,
              ...(known(task.target.id) ? { location: task.target.id } : {}),
            },
          ],
        };
      }
      if (task.type === "delivery") {
        jobDetails = {
          ...jobDetails,
          destination: visible(task.target.id),
          nextStep: carrying(task.item, task.carrying === true),
          objectives: delivery(task.item, task.carrying === true),
          progress: count(Number(task.carrying === true), 1),
          source: visible(task.station),
        };
      }
    } else if (activityItem !== undefined) {
      // Every settlement shares one sentence name, so the Dock repair run names none.
      const key = task.id === "dockRepairRun" ? "questDockRepairDetail" : "questSupplyDetail";
      jobDetails = {
        ...descriptionFields(
          fillDialogueSlot(
            context.label(key),
            {
              destination: context.placeLabel(task.target?.id ?? ""),
              item: activityItem,
              source: context.placeLabel(task.place),
            },
            "item",
            "cargo",
          ),
        ),
        destination: task.target ? visible(task.target.id) : null,
        nextStep: carrying(activityItem, task.carrying === true),
        objectives: delivery(activityItem, task.carrying === true),
        progress: count(Number(task.carrying === true), 1),
        reward,
        source: visible(task.place),
      };
    } else if (task.id === "miningContract" && task.shipmentOre !== undefined) {
      const have = Math.min(flight.cargo, task.shipmentOre);
      const progress = count(have, task.shipmentOre);
      const description = sentence(text("contractShipmentGoal", { need: task.shipmentOre }));
      jobDetails = {
        description,
        objectives: [
          {
            checked: have === task.shipmentOre,
            count: progress,
            label: context.label("questOreAboard"),
          },
          { checked: false, label: description, location: task.place },
        ],
        progress,
        requirements: [{ count: progress, label: context.label("questOreAboard") }],
        reward,
      };
    } else if (task.id === "threadNeedle") {
      const progress = count(task.lit ?? 0, NEEDLE.activityGates);
      const best = courseBestLine(snapshot.progress);
      jobDetails = {
        ...(best === undefined ? {} : { description: best }),
        objectives: [
          {
            checked: task.lit === NEEDLE.activityGates,
            count: progress,
            label: context.label("needleGoal"),
          },
          ...(task.cleanRun === undefined
            ? []
            : [{ checked: task.cleanRun, label: NEEDLE_COURSE_COPY.cleanRun }]),
        ],
        progress,
        reward,
      };
    } else if (task.id === "guideCalf") {
      jobDetails = {
        description: text("questCalfDetail"),
        nextStep: context.label(flight.calf?.following ? "calfGuide" : "calfFind"),
        objectives: [
          { checked: flight.calf?.following === true, label: context.label("calfFind") },
          { checked: false, label: context.label("calfGuide") },
        ],
        reward,
      };
    }
  }
  return {
    ...(jobDetails ? { jobDetails } : {}),
    ...(storyDetails ? { storyDetails } : {}),
  };
}
