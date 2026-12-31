import type { InteractionCopy } from "../conversations.ts";
import { ROUTE_POSITION } from "../galaxies.ts";
import { jobPayPercent } from "../jobs.ts";
import type { GalaxyNumber } from "../types.ts";
import { CLOVERS_SUNFLOWER } from "./sunflower.ts";
import type { FriendStory } from "./types.ts";

export type { FriendDecoration, FriendStep, FriendStory, FriendTowStep } from "./types.ts";

export const FRIEND_STORIES: Readonly<Partial<Record<GalaxyNumber, FriendStory>>> = {
  1: CLOVERS_SUNFLOWER,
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

export const isFriendContext = (context: string): boolean => context.startsWith("friend:");

/** The copy of a friend's offer or step talk, by its dialogue context. */
export function friendConversation(context: string): InteractionCopy | undefined {
  const [, galaxy, step] = /^friend:([1-6]):(?:offer|talk:(\d+))$/u.exec(context) ?? [];
  const story = FRIEND_STORIES[Number(galaxy) as GalaxyNumber];
  return step === undefined ? story?.offer : story?.steps[Number(step)]?.talk;
}
