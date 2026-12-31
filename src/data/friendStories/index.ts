import type { ConversationLine, InteractionCopy } from "../conversations.ts";
import { ROUTE_POSITION } from "../galaxies.ts";
import { jobPayPercent } from "../jobs.ts";
import type { GalaxyNumber } from "../types.ts";
import {
  ANDROMEDA_FRIEND_STORY,
  type AndromedaFriendStep,
  type FriendHomewardStep,
  type FriendLampsStep,
} from "./andromeda.ts";
import { CARTWHEEL_FRIEND_STORY, type CartwheelFriendStep } from "./cartwheel.ts";
import { NEEDLE_FRIEND_STORY, type NeedleFriendStep } from "./needle.ts";
import { PHANTOM_FRIEND_STORY, type PhantomFriendStep } from "./phantom.ts";
import { CLOVERS_SUNFLOWER } from "./sunflower.ts";
import type { FriendStory as Story, SharedFriendStep } from "./types.ts";
import { WHIRLPOOL_FRIEND_STORY, type WhirlpoolFriendStep } from "./whirlpool.ts";

export type {
  AndromedaFriendStep,
  CartwheelFriendStep,
  FriendHomewardStep,
  FriendLampsStep,
  NeedleFriendStep,
  PhantomFriendStep,
  WhirlpoolFriendStep,
};
export type {
  FriendCallStep,
  FriendPlace,
  FriendStepBase,
  FriendTalkStep,
  FriendTowStep,
  SharedFriendStep,
} from "./types.ts";

export type FriendStep =
  | AndromedaFriendStep
  | CartwheelFriendStep
  | NeedleFriendStep
  | PhantomFriendStep
  | SharedFriendStep
  | WhirlpoolFriendStep;
export type FriendStory = Story<FriendStep>;

export const FRIEND_STORIES: Readonly<Record<GalaxyNumber, FriendStory | undefined>> = {
  1: CLOVERS_SUNFLOWER,
  2: CARTWHEEL_FRIEND_STORY,
  3: WHIRLPOOL_FRIEND_STORY,
  4: NEEDLE_FRIEND_STORY,
  5: ANDROMEDA_FRIEND_STORY,
  6: PHANTOM_FRIEND_STORY,
};

/** A story's place, from its friend's, in world units. */
export const FRIEND_PLACE_DISTANCE = { max: 5000, min: 3000 } as const;

/** A story pays this many Stardust in Sunflower, and more by route as jobs do. */
const BASE_REWARD = 100;
export const friendReward = (galaxy: GalaxyNumber): number =>
  (BASE_REWARD * jobPayPercent(ROUTE_POSITION[galaxy])) / 100;

export const friendQuestId = (galaxy: GalaxyNumber): string => `friend:${galaxy}`;
export const friendCallId = (galaxy: GalaxyNumber): string => `friend:${galaxy}:call`;
export const friendOfferContext = (galaxy: GalaxyNumber): string => `friend:${galaxy}:offer`;
export const friendTalkContext = (galaxy: GalaxyNumber, step: number): string =>
  `friend:${galaxy}:talk:${step}`;

export type FriendCallContext = `friend:${number}:call:${number}`;
export const friendCallContext = (galaxy: GalaxyNumber, step: number): FriendCallContext =>
  `friend:${galaxy}:call:${step}`;
const CALL_CONTEXT = /^friend:([1-6]):call:(\d+)$/u;

/** The lines of a story call that a story's step makes, by its dialogue context. */
export function friendCallLines(context: string): readonly ConversationLine[] | undefined {
  const [, galaxy, step] = CALL_CONTEXT.exec(context) ?? [];
  const call = FRIEND_STORIES[Number(galaxy) as GalaxyNumber]?.steps[Number(step)];
  return call?.kind === "call" ? call.lines : undefined;
}

export const isFriendContext = (context: string): boolean => context.startsWith("friend:");

/** The copy of a friend's offer or step talk, by its dialogue context. */
export function friendConversation(context: string): InteractionCopy | undefined {
  const [, galaxy, step] = /^friend:([1-6]):(?:offer|talk:(\d+))$/u.exec(context) ?? [];
  const story = FRIEND_STORIES[Number(galaxy) as GalaxyNumber];
  return step === undefined ? story?.offer : story?.steps[Number(step)]?.talk;
}
