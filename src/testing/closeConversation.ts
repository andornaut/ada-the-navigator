import type { ConversationDirector } from "../model/conversations/flight/index.ts";
import type { GameModel } from "../model/game/index.ts";

/** Taps through every remaining line of the conversation showing, leaving later ones waiting. */
export function closeTalk(talk: ConversationDirector): void {
  const { conversation, lineIndex } = talk.showing ?? {};
  for (let line = lineIndex ?? 0; line < (conversation?.lines.length ?? 0); line++) {
    talk.advance();
  }
}

/** `closeTalk` through the game, as Ada's taps on the box do it. */
export function closeConversation(model: GameModel): void {
  const showing = () => model.conversation?.key.replace(/:\d+$/u, "");
  const instance = showing();
  // The dismissal also clears a spoken notice, so it runs once even with no conversation.
  model.dismissConversation();
  while (showing() !== undefined && showing() === instance) {
    model.dismissConversation();
  }
}
