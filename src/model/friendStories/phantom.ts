import type { PhantomFriendStep } from "../../data/friendStories/index.ts";
import { archieGone } from "../phantomDeparture.ts";
import type { FriendGalaxyRules } from "./types.ts";

export const phantomFriendRules: FriendGalaxyRules<PhantomFriendStep> = {
  due: archieGone,
  steps: {},
};
