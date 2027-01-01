import { randomStream } from "@andornaut/game-kit/runtime/random";

import { DESTINATIONS } from "../../data/destinations.ts";
import {
  FRIEND_PLACE_DISTANCE,
  FRIEND_STORIES,
  friendCallId,
  friendOfferContext,
  friendQuestId,
  friendReward,
  type FriendStep,
  type FriendStory,
  friendTalkContext,
} from "../../data/friendStories/index.ts";
import type { LabelKey } from "../../data/labels.ts";
import type { GalaxyNumber, GameContent, Vec } from "../../data/types.ts";
import { chapterComplete } from "../activities.ts";
import { CHARTING_RADIUS } from "../explored.ts";
import { randomPlaceOpen } from "../flight/index.ts";
import type { QuestEntry } from "../questDetails.ts";
import { fill } from "../shop.ts";
import type { DialogueState, FlightState, GalaxyProgress, GameState } from "../types.ts";
import { flightWorldContext, wrapPoint } from "../world/index.ts";
import { andromedaFriendRules } from "./andromeda.ts";
import { cartwheelFriendRules } from "./cartwheel.ts";
import { needleFriendRules } from "./needle.ts";
import { phantomFriendRules } from "./phantom.ts";
import { friendPlaceTarget, knownPlaceTarget } from "./places.ts";
import { talkRules } from "./talk.ts";
import { towRules } from "./tow.ts";
import {
  type FriendGalaxyRules,
  friendPointId,
  type FriendRun,
  type FriendStepRules,
  type FriendTarget,
} from "./types.ts";
import { whirlpoolFriendRules } from "./whirlpool.ts";

export type { FriendRun, FriendSight, FriendTarget, FriendUse } from "./types.ts";

const STEP_RULES = {
  call: { callDue: () => true },
  talk: talkRules,
  tow: towRules,
  ...andromedaFriendRules.steps,
  ...cartwheelFriendRules.steps,
  ...needleFriendRules.steps,
  ...phantomFriendRules.steps,
  ...whirlpoolFriendRules.steps,
};

const GALAXY_RULES: Partial<
  Record<GalaxyNumber, Pick<FriendGalaxyRules, "due" | "over" | "place" | "story">>
> = {
  2: cartwheelFriendRules,
  3: whirlpoolFriendRules,
  4: needleFriendRules,
  5: andromedaFriendRules,
  6: phantomFriendRules,
};

type StoryStage = Pick<GalaxyProgress, "friendStory" | "phantom">;

const storyOf = (
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "phantom">,
): FriendStory | undefined => GALAXY_RULES[galaxy]?.story?.(progress) ?? FRIEND_STORIES[galaxy];

/** The rules of a run's step kind, which take that kind's run. */
export const friendRules = ({ step }: FriendRun): FriendStepRules =>
  STEP_RULES[step.kind] as FriendStepRules;

/** What the galaxy's story leaves in the flight as a step ends. */
export const leaveFriendStep = (run: FriendRun): void =>
  GALAXY_RULES[run.flight.galaxy]?.over?.(run);

/** Where the story sends Ada now, if anywhere. */
export function friendTarget(run: FriendRun): FriendTarget | undefined {
  const { target } = friendRules(run);
  return target ? target(run) : run.step.at && friendPlaceTarget(run, run.step.at);
}

type StoryProgress = Pick<
  GalaxyProgress,
  "friendStory" | "holodisk" | "phantom" | "questComplete" | "requiredSites"
>;

/** The galaxy's story while its friend waits for Ada to accept it. */
export function friendStoryDue(
  galaxy: GalaxyNumber,
  progress: StoryProgress,
  flight?: FlightState | null,
): FriendStory | undefined {
  return chapterComplete(progress) &&
    !progress.friendStory &&
    GALAXY_RULES[galaxy]?.due?.(progress, flight) !== false
    ? storyOf(galaxy, progress)
    : undefined;
}

/** Where Ada finds the friend who has called, until she accepts. */
export const friendCallTarget = (
  flight: FlightState,
  state: CallState,
): FriendTarget | undefined => {
  const story = friendCalled(flight.galaxy, state);
  return story && knownPlaceTarget(flight, story.place);
};

type CallState = Pick<GameState, "flight" | "progress" | "seenConversations">;

/** The story whose friend has called and which Ada has yet to accept: its place carries the heart. */
export function friendCalled(galaxy: GalaxyNumber, state: CallState): FriendStory | undefined {
  return state.seenConversations.includes(friendCallId(galaxy))
    ? friendStoryDue(galaxy, state.progress[galaxy], state.flight)
    : undefined;
}

/** The accepted story's current step, until its last page. */
export const friendStep = (galaxy: GalaxyNumber, progress: StoryStage): FriendStep | undefined =>
  progress.friendStory && storyOf(galaxy, progress)?.steps[progress.friendStory.step];

/** The accepted story's current step in this flight, until its last page. */
export function friendRun(
  content: GameContent,
  flight: FlightState,
  galaxyProgress: StoryStage,
): FriendRun | undefined {
  const { friendStory: progress } = galaxyProgress;
  const story = storyOf(flight.galaxy, galaxyProgress);
  const step = friendStep(flight.galaxy, galaxyProgress);
  return progress && step && { content, flight, progress, step, story: story! };
}

/** The galaxy's story while it is accepted and unfinished, in flight or not. */
function acceptedStory(galaxy: GalaxyNumber, progress: StoryStage): FriendStory | undefined {
  const { friendStory } = progress;
  const story = storyOf(galaxy, progress);
  return story && friendStory && friendStory.step < story.steps.length ? story : undefined;
}

/** The finished story, whose change stays for good. */
export function finishedFriendStory(
  galaxy: GalaxyNumber,
  progress: StoryStage,
): FriendStory | undefined {
  const { friendStory } = progress;
  const story = storyOf(galaxy, progress);
  return friendStory?.step === story?.steps.length ? story : undefined;
}

/**
 * The story's own point, drawn once: where the galaxy's rules put it, or at its distance from the
 * friend's place and clear as story places are.
 */
export function drawFriendPlace(
  content: GameContent,
  flight: FlightState,
  galaxyProgress: GalaxyProgress,
  friend: Vec,
): Vec {
  const own = GALAXY_RULES[flight.galaxy]?.place?.(flight, galaxyProgress);
  if (own) {
    return { x: own.x, y: own.y };
  }
  const next = randomStream(flight.seed, `friend:${flight.galaxy}:place`);
  const { worldSide } = flightWorldContext(flight);
  const { max, min } = FRIEND_PLACE_DISTANCE;
  let point: Vec = friend;
  for (let attempt = 0; attempt < 200; attempt++) {
    const distance = min + next() * (max - min);
    const angle = next() * Math.PI * 2;
    point = {
      x: friend.x + Math.cos(angle) * distance,
      y: friend.y + Math.sin(angle) * distance,
    };
    if (worldSide !== undefined) {
      point = wrapPoint(worldSide, point);
    }
    if (
      Math.hypot(point.x, point.y) <= CHARTING_RADIUS &&
      randomPlaceOpen(content, flight, point)
    ) {
      break;
    }
  }
  return { x: point.x, y: point.y };
}

const panel = (
  context: string,
  { lines, party }: FriendStory["offer"],
  choices: DialogueState["choices"],
): DialogueState => ({
  choices,
  context,
  presentation: { category: "story" },
  text: lines[0]!.text,
  title: party,
});

export const friendOfferPanel = (
  label: (key: LabelKey) => string,
  { accept, galaxy, offer }: FriendStory,
): DialogueState =>
  panel(friendOfferContext(galaxy), offer, [
    { id: "accept", label: accept },
    { id: "skip", label: label("activitySkip") },
  ]);

export const friendTalkPanel = (
  label: (key: LabelKey) => string,
  { progress, step, story }: FriendRun,
): DialogueState | null =>
  step.talk
    ? panel(friendTalkContext(story.galaxy, progress.step), step.talk, [
        { id: "continue", label: label("continue") },
      ])
    : null;

/** The step whose objective the story is on: a step without one belongs to the one before it. */
const objectiveStep = (story: FriendStory, step: number): number =>
  story.steps.findLastIndex(({ objective }, index) => objective !== undefined && index <= step);

/** The story's objective now, for Astra's hints: a called friend's, or the accepted story's. */
export function friendObjective(galaxy: GalaxyNumber, state: CallState): string | undefined {
  const progress = state.progress[galaxy];
  const story = acceptedStory(galaxy, progress);
  return story
    ? story.steps[objectiveStep(story, progress.friendStory!.step)]?.objective
    : friendCalled(galaxy, state)?.waiting;
}

/** The story's Quests row from the friend's call to its last step, with the place it sends Ada. */
export function friendQuestEntry(
  label: (key: LabelKey) => string,
  placeLabel: (id: string) => string,
  galaxy: GalaxyNumber,
  state: CallState,
): QuestEntry | null {
  const progress = state.progress[galaxy];
  const accepted = acceptedStory(galaxy, progress);
  const story = accepted ?? friendCalled(galaxy, state);
  if (!story) {
    return null;
  }
  const current = accepted ? objectiveStep(story, progress.friendStory!.step) : 0;
  const at = accepted ? story.steps[current]?.at : { id: story.place };
  const location =
    at &&
    ("id" in at
      ? {
          id: at.id,
          label: placeLabel(at.id),
          symbol: DESTINATIONS[at.id]?.mapKind ?? "destination",
        }
      : {
          id: friendPointId(galaxy),
          label: at.label,
          symbol: at.symbol ?? ("destination" as const),
        });
  return {
    galaxy,
    id: friendQuestId(galaxy),
    line: {
      description: story.description,
      ...(location ? { destination: location.id } : {}),
      kind: "friend",
      objectives: accepted
        ? story.steps.flatMap(({ objective }, index) =>
            objective === undefined ? [] : [{ checked: index < current, label: objective }],
          )
        : [{ checked: false, label: story.waiting }],
      reward: fill(label("jobReward"), { amount: friendReward(galaxy) }),
      target: null,
      text: story.title,
    },
    locations: location ? [location] : [],
  };
}

/** What a story has aboard Ada's ship: its craft on the tow line, or an item she carries. */
export function friendAboard(
  flight: FlightState | null,
  progress: StoryStage,
): { readonly item: string; readonly kind: "carrying" | "towing" } | undefined {
  const step = flight ? friendStep(flight.galaxy, progress) : undefined;
  if (step?.craft !== undefined && flight?.friend?.tow) {
    return { item: step.craft, kind: "towing" };
  }
  return step?.carries === undefined ? undefined : { item: step.carries, kind: "carrying" };
}

/** A story's craft for the scene, on its tow line or where it drifts. */
export interface FriendCraft extends Vec {
  readonly id: string;
  readonly item: string;
  readonly towing: boolean;
}

export function friendCraft({ flight, progress, step }: FriendRun): FriendCraft | null {
  if (step.craft === undefined) {
    return null;
  }
  const tow = flight.friend?.tow;
  const { x, y } = tow ?? progress.place;
  return { id: friendPointId(flight.galaxy), item: step.craft, towing: Boolean(tow), x, y };
}

/** The galaxy's accepted or finished story, for the scene to draw what is its own. */
export interface FriendSceneView {
  readonly finished: boolean;
  readonly flight: FlightState;
  /** The story's own point. */
  readonly place: Vec;
  /** The current step's index; the count of steps once finished. */
  readonly step: number;
}
