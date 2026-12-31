import type { FriendStory, SharedFriendStep } from "./types.ts";

/** The step kinds of Cartwheel's story alone. */
export type CartwheelFriendStep = never;

export const CARTWHEEL_FRIEND_STORY:
  FriendStory<SharedFriendStep | CartwheelFriendStep> | undefined = undefined;
