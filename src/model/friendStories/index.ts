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
import { friendCraftId, towRules } from "./tow.ts";
import type { FriendRun, FriendStepRules } from "./types.ts";

export type { FriendRun, FriendTarget, FriendUse } from "./types.ts";

const STEP_RULES: { readonly [Kind in FriendStep["kind"]]: FriendStepRules } = { tow: towRules };

export const friendRules = ({ step }: FriendRun): FriendStepRules => STEP_RULES[step.kind];

type StoryProgress = Pick<GalaxyProgress, "friendStory" | "holodisk" | "questComplete">;

/** The galaxy's story while its friend waits for Ada to accept it. */
export function friendStoryDue(
  galaxy: GalaxyNumber,
  progress: StoryProgress,
): FriendStory | undefined {
  return chapterComplete(progress) && !progress.friendStory ? FRIEND_STORIES[galaxy] : undefined;
}

/** The place that carries the heart: the friend has called and the story has yet to start. */
export function friendHeartPlace(
  galaxy: GalaxyNumber,
  state: Pick<GameState, "progress" | "seenConversations">,
): string | undefined {
  const story = friendStoryDue(galaxy, state.progress[galaxy]);
  return story && state.seenConversations.includes(friendCallId(galaxy)) ? story.place : undefined;
}

/** The accepted story's current step, until its last page. */
export const friendStep = (
  galaxy: GalaxyNumber,
  { friendStory }: Pick<GalaxyProgress, "friendStory">,
): FriendStep | undefined => friendStory && FRIEND_STORIES[galaxy]?.steps[friendStory.step];

/** The accepted story's current step in this flight, until its last page. */
export function friendRun(
  content: GameContent,
  flight: FlightState,
  { friendStory: progress }: Pick<GalaxyProgress, "friendStory">,
): FriendRun | undefined {
  const story = FRIEND_STORIES[flight.galaxy];
  const step = friendStep(flight.galaxy, { friendStory: progress! });
  return progress && step && { content, flight, progress, step, story: story! };
}

/** The galaxy's story while it is accepted and unfinished, in flight or not. */
function acceptedStory(
  galaxy: GalaxyNumber,
  { friendStory }: Pick<GalaxyProgress, "friendStory">,
): FriendStory | undefined {
  const story = FRIEND_STORIES[galaxy];
  return story && friendStory && friendStory.step < story.steps.length ? story : undefined;
}

/** The finished story, whose change stays for good. */
export function finishedFriendStory(
  galaxy: GalaxyNumber,
  { friendStory }: Pick<GalaxyProgress, "friendStory">,
): FriendStory | undefined {
  const story = FRIEND_STORIES[galaxy];
  return friendStory?.step === story?.steps.length ? story : undefined;
}

/** The story's place, drawn once: at its distance from the friend's and clear as story places are. */
export function drawFriendPlace(content: GameContent, flight: FlightState, friend: Vec): Vec {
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
): DialogueState =>
  panel(friendTalkContext(story.galaxy, progress.step), step.talk, [
    { id: "continue", label: label("continue") },
  ]);

/** The accepted story's Quests row, with the places its steps name. */
export function friendQuestEntry(
  label: (key: LabelKey) => string,
  placeLabel: (id: string) => string,
  galaxy: GalaxyNumber,
  progress: Pick<GalaxyProgress, "friendStory">,
): QuestEntry | null {
  const story = acceptedStory(galaxy, progress);
  if (!story) {
    return null;
  }
  const done = progress.friendStory!.step;
  const { deliverTo } = story.steps[done]!;
  return {
    galaxy,
    id: friendQuestId(galaxy),
    line: {
      destination: deliverTo,
      kind: "friend",
      objectives: story.steps.map(({ objective }, index) => ({
        checked: index < done,
        label: objective,
      })),
      reward: fill(label("jobReward"), { amount: friendReward(galaxy) }),
      target: null,
      text: story.title,
    },
    locations: [
      {
        id: deliverTo,
        label: placeLabel(deliverTo),
        symbol: DESTINATIONS[deliverTo]?.mapKind ?? "destination",
      },
    ],
  };
}

/** A story's craft for the scene, on its tow line or where it drifts. */
export interface FriendCraft extends Vec {
  readonly id: string;
  readonly item: string;
  readonly towing: boolean;
}

export function friendCraft({ flight, progress, step }: FriendRun): FriendCraft {
  const tow = flight.friend?.tow;
  const { x, y } = tow ?? progress.place;
  return { id: friendCraftId(flight.galaxy), item: step.craft, towing: Boolean(tow), x, y };
}
