import type { FriendStory, SharedFriendStep } from "./types.ts";

/** The step kinds of Whirlpool's story alone. */
export type WhirlpoolFriendStep = never;

export const WHIRLPOOL_FRIEND_STORY:
  FriendStory<SharedFriendStep | WhirlpoolFriendStep> | undefined = undefined;
