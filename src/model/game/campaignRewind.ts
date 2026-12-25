import { CONVERSATIONS } from "../../data/conversations.ts";
import { GALAXY_NUMBERS } from "../../data/galaxies.ts";
import { goHomeCueId } from "../../data/goHomeCopy.ts";
import { PROJECT_RELAYS, PROJECT_THANKS, projectsWelcomeKey } from "../../data/projects.ts";
import type { GameContent } from "../../data/types.ts";
import { reconcileCampaignAchievements } from "../achievements.ts";
import { newProgress } from "../progress.ts";
import type { SaveRestore } from "../saveSchema.ts";
import type { GalaxyProgress, GameSave } from "../types.ts";
import { type Entropy, GameModel, newGameState } from "./gameModel.ts";

// A rewound chapter locks its projects again, so their introductions play once more on unlock,
// and its go home line plays once more at its end.
const reopenedConversations = new Set([
  ...[...CONVERSATIONS, ...PROJECT_THANKS, ...PROJECT_RELAYS]
    .filter(({ trigger }) =>
      ["chapter", "encounter", "funded", "meeting", "projects"].includes(trigger.kind),
    )
    .map(({ id }) => id),
  ...GALAXY_NUMBERS.flatMap((galaxy) => [projectsWelcomeKey(galaxy), goHomeCueId(galaxy)]),
]);

function rewindProgress(saved: GalaxyProgress): GalaxyProgress {
  return {
    ...newProgress(),
    charted: saved.charted,
    destroyedEnemies: saved.destroyedEnemies,
    discoveries: saved.discoveries,
    explored: saved.explored,
    ...(saved.geography ? { geography: saved.geography } : {}),
    greetings: saved.greetings,
    ...(saved.hostileSites ? { hostileSites: saved.hostileSites } : {}),
    known: saved.known.filter((id) => id !== "holodisk"),
    ...(saved.markerKnowledge
      ? {
          markerKnowledge: Object.fromEntries(
            Object.entries(saved.markerKnowledge).filter(([id]) => id !== "holodisk"),
          ),
        }
      : {}),
    ...(saved.requiredSites ? { requiredSites: saved.requiredSites } : {}),
    stations: saved.stations,
    ...(saved.storyLead ? { storyLead: saved.storyLead } : {}),
    ...(saved.chartSaleReminder ? { chartSaleReminder: { ...saved.chartSaleReminder } } : {}),
    ...(saved.unsoldCharts ? { unsoldCharts: saved.unsoldCharts } : {}),
  };
}

/** A rewind starts with a validated persisted game, never the live game or its cheat snapshot. */
export function rewindCampaign(saved: GameSave): GameSave {
  const next = newGameState();
  next.achievements = saved.achievements;
  next.economy = {
    ...saved.economy,
    ...(saved.flight ? { cargo: saved.flight.cargo } : {}),
  };
  next.prologueSeen = saved.prologueSeen;
  next.seenConversations = saved.seenConversations.filter((id) => !reopenedConversations.has(id));
  next.started = saved.started;
  for (const galaxy of GALAXY_NUMBERS) {
    next.progress[galaxy] = rewindProgress(saved.progress[galaxy]);
  }
  const copy = structuredClone(next);
  reconcileCampaignAchievements({ ...saved, achievements: copy.achievements }, saved.flight);
  return copy;
}

/** Use the ordinary Earth opening and persist its new cursor for Continue. */
export function openRewoundCampaign(
  content: GameContent,
  entropy: Entropy,
  saveRestore: SaveRestore,
  saved: GameSave,
): GameModel {
  const model = new GameModel(content, entropy, saveRestore, rewindCampaign(saved));
  if (model.canContinue) {
    model.continueGame();
  } else {
    model.start();
  }
  return model;
}
