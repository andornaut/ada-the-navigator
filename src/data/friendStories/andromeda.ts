import type { FriendStory, SharedFriendStep } from "./types.ts";

/** The step kinds of Andromeda's story alone. */
export type AndromedaFriendStep = never;

export const ANDROMEDA_FRIEND_STORY:
  FriendStory<SharedFriendStep | AndromedaFriendStep> | undefined = undefined;
