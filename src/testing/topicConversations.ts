import { ANDROMEDA_CONVERSATIONS } from "../data/andromeda.ts";
import { INTERACTION_COPY } from "../data/conversations.ts";
import type { DialogueState, InteractionContext } from "../model/index.ts";

export interface TopicConversationVisit {
  readonly context: InteractionContext;
  readonly panel: DialogueState;
}

/**
 * Test support: every production conversation with a topic list, each on a single Continue panel
 * resolved through `interactionCopy`. Covers each scoped Use copy, the holodisk handover's three
 * givers, Andromeda's question exchanges at each stage that shows them, and each Phantom
 * settlement in every rescue order.
 */
export function topicConversationVisits(): TopicConversationVisit[] {
  const panel: DialogueState = {
    choices: [{ id: "continue", label: "Continue" }],
    context: "holodiskHandover",
    text: "",
    title: "Salvager",
  };
  const visits: TopicConversationVisit[] = Object.entries(INTERACTION_COPY)
    .filter(([key, copy]) => copy.topics.length && key !== "3.holodiskLead")
    .map(([key]) => {
      const scoped = /^(\d)\.(.+)$/u.exec(key);
      return {
        context: Number(scoped?.[1] ?? 1),
        panel: { ...panel, context: scoped?.[2] ?? key },
      };
    });
  for (const title of ["Grower", "Salvager", "Workshop"]) {
    visits.push({ context: 1, panel: { ...panel, title } });
  }
  for (const [key, copy] of Object.entries(ANDROMEDA_CONVERSATIONS)) {
    if (!("questions" in copy)) {
      continue;
    }
    for (const stage of key === "confession" ? [1, 2] : [0]) {
      visits.push({
        context: { galaxy: 5, progress: { stage } },
        panel: { ...panel, context: `andromeda:${key}` },
      });
    }
  }
  const settlements = ["phantomSettlement1", "phantomSettlement2", "phantomSettlement3"];
  for (const id of settlements) {
    const others = settlements.filter((other) => other !== id);
    for (let order = 0; order < settlements.length; order++) {
      const phantom = { broken: settlements, flagshipKnown: false, freed: others.slice(0, order) };
      visits.push({
        context: { galaxy: 6, progress: { phantom, stage: 0 } },
        panel: { ...panel, context: `phantom.${id}` },
      });
    }
  }
  return visits;
}
