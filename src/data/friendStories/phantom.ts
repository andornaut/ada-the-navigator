import type { FriendStory, SharedFriendStep } from "./types.ts";

/** The step kinds of Phantom's story alone. */
export type PhantomFriendStep = never;

export const PHANTOM_FRIEND_STORY: FriendStory<SharedFriendStep | PhantomFriendStep> | undefined =
  undefined;
