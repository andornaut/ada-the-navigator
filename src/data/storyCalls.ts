import { CARTWHEEL_CLAIM, CLAIM_ALLY_COPY } from "./capitalBosses.ts";
import { CAST, SPEAKER_CAST } from "./cast.ts";
import {
  type ConversationLine,
  displayChapterSpeaker,
  type InteractionCopy,
  rivetCallLines,
  type Speaker,
} from "./conversations.ts";
import { type FriendCallContext, friendCallLines } from "./friendStories/index.ts";
import { PHANTOM_COPY, type PhantomLine } from "./phantom.ts";

// Quest conversations that come to Ada in flight, on the pages of Talk (gameplay/rules.md "Story
// calls").

export const STORY_CALLS = {
  /** Seconds out of danger before a call opens. */
  calmSeconds: 1,
  /** Seconds before a call's first page takes a press. */
  guardSeconds: 0.5,
} as const;

/** The seen ids of the calls that play once a save. Rivet's call is recorded with his gift. */
export const STORY_CALL_SEEN = {
  battleAllies: "chapter:phantom:call:allies",
  claimFarewell: `${CARTWHEEL_CLAIM.id}:farewell`,
  flagshipAttack: "chapter:phantom:call:attack",
} as const;

const claimFarewell: readonly (ConversationLine & { readonly withPip?: true })[] =
  CLAIM_ALLY_COPY.farewell;
const phantomLines = (
  key: "battleAllies" | "battleAlone" | "flagshipAttack" | "flagshipSurrender",
) => PHANTOM_COPY[key]!.lines;

/** Every call, with the lines its variant says. A dialogue's context names it. */
const CALL_LINES = {
  "call:battleAllies": phantomLines("battleAllies"),
  "call:battleAlone": phantomLines("battleAlone"),
  "call:claimFarewell": claimFarewell.filter(({ withPip }) => !withPip),
  "call:claimFarewell:pip": claimFarewell,
  "call:flagshipAttack": phantomLines("flagshipAttack"),
  "call:flagshipSurrender": phantomLines("flagshipSurrender"),
  "call:rivet:ammo": rivetCallLines("ammo", false),
  "call:rivet:ammo:growers": rivetCallLines("ammo", true),
  "call:rivet:multiLaser": rivetCallLines("multiLaser", false),
  "call:rivet:multiLaser:growers": rivetCallLines("multiLaser", true),
} as const;
type ChapterCall = keyof typeof CALL_LINES;
export type StoryCall = ChapterCall | FriendCallContext;

const isChapterCall = (context: string): context is ChapterCall =>
  Object.hasOwn(CALL_LINES, context);

/** The named action of a call's last page, in place of Done. */
export const STORY_CALL_ACTIONS: Readonly<Partial<Record<StoryCall, string>>> = {
  "call:flagshipSurrender": "Take the holodisk",
};

export function isStoryCall(context: string): context is StoryCall {
  return isChapterCall(context) || friendCallLines(context) !== undefined;
}

function callerName(speaker: string): string {
  const cast = SPEAKER_CAST[speaker as Speaker];
  return cast ? CAST[cast].name : displayChapterSpeaker(speaker);
}

/** The pages of a call, one line to each. */
export function storyCallCopy(call: StoryCall): InteractionCopy {
  const said = isChapterCall(call) ? CALL_LINES[call] : friendCallLines(call)!;
  const lines = said.map(({ inlineText, mood, speaker, text }: ConversationLine | PhantomLine) => ({
    ...(inlineText && { inlineText }),
    ...(mood && { mood }),
    speaker: callerName(speaker),
    text,
  }));
  // Whoever answers Ada first names the card.
  const party = lines.find(({ speaker }) => speaker !== "Ada")!.speaker;
  return { lines, party, topics: [] };
}
