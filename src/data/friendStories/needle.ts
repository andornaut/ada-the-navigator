import type { FriendStory, SharedFriendStep } from "./types.ts";

/** The step kinds of Needle's story alone. */
export type NeedleFriendStep = never;

export const NEEDLE_FRIEND_STORY: FriendStory<SharedFriendStep | NeedleFriendStep> | undefined =
  undefined;
