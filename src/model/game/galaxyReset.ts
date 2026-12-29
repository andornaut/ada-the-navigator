import { WHIRLPOOL_CAPITAL_BOSS } from "../../data/capitalBosses.ts";
import { CONVERSATIONS } from "../../data/conversations.ts";
import { GALAXY_ID } from "../../data/galaxies.ts";
import { galaxyProjects } from "../../data/projects.ts";
import type { GalaxyNumber, GameContent } from "../../data/types.ts";
import { reconcileCampaignAchievements } from "../achievements.ts";
import { dropAllyVisit } from "../allyVisits.ts";
import { FIRST_LANCE_CUE } from "../earlyEncounterRuntime.ts";
import { freshGalaxyGeography } from "../galaxyGeography.ts";
import { newProgress } from "../progress.ts";
import type { SaveRestore } from "../saveSchema.ts";
import type { GameSave } from "../types.ts";
import { type Entropy, GameModel } from "./gameModel.ts";

/** The seen ids, or their prefixes, that hold neither their galaxy's number nor its name. */
const UNMARKED_IDS: Readonly<Partial<Record<GalaxyNumber, readonly string[]>>> = {
  3: ["current:first", WHIRLPOOL_CAPITAL_BOSS.id],
  4: [FIRST_LANCE_CUE.id],
};

/**
 * Whether a seen conversation id belongs to `galaxy`: its conversation or funded project does, or
 * the id holds the galaxy's name or, as its first number, the galaxy's.
 */
function seenIn(galaxy: GalaxyNumber): (id: string) => boolean {
  const own = new Set([
    ...CONVERSATIONS.filter(({ trigger }) => "galaxy" in trigger && trigger.galaxy === galaxy).map(
      ({ id }) => id,
    ),
    ...galaxyProjects(galaxy).map(({ id }) => `funded:${id}`),
  ]);
  const unmarked = UNMARKED_IDS[galaxy] ?? [];
  return (id) =>
    own.has(id) ||
    unmarked.some((prefix) => id.startsWith(prefix)) ||
    id.toLowerCase().includes(GALAXY_ID[galaxy]) ||
    // An Archie broadcast's number counts holodisks.
    (!id.startsWith("archie:") &&
      id.split(":").find((part) => /^\d+$/u.test(part)) === String(galaxy));
}

/**
 * The save with its selected galaxy as new and drawn from `seed`, and Ada at home. It takes a
 * validated persisted game, never the live one. The galaxy's Earth opening counts as played, and
 * any held story page is dropped: scenes still waiting play on the next visit home.
 */
export function resetGalaxy(saved: GameSave, seed: number): GameSave {
  const next = structuredClone(saved);
  const galaxy = next.selectedGalaxy;
  // Credits what the save proves before the record that proves it goes.
  reconcileCampaignAchievements(next, next.flight);
  if (next.flight) {
    next.economy.cargo = next.flight.cargo;
  }
  dropAllyVisit(next);
  next.progress[galaxy] = {
    ...newProgress(),
    geography: freshGalaxyGeography(seed),
    opened: true,
  };
  delete next.jobs.boards[galaxy];
  delete next.tasks[galaxy];
  for (const key of Object.keys(next.stationRestock?.stations ?? {})) {
    if ((JSON.parse(key) as [GalaxyNumber, string])[0] === galaxy) {
      delete next.stationRestock!.stations[key];
    }
  }
  const seenHere = seenIn(galaxy);
  next.seenConversations = next.seenConversations.filter((id) => !seenHere(id));
  delete next.pendingStory;
  delete next.pendingInteraction;
  delete next.depletionContinuation;
  return { ...next, dialogue: null, docked: null, flight: null, mode: "home", notice: "" };
}

/** The reset save's game, on a new flight at the galaxy's start. */
export function openResetGalaxy(
  content: GameContent,
  entropy: Entropy,
  saveRestore: SaveRestore,
  saved: GameSave,
): GameModel {
  const model = new GameModel(content, entropy, saveRestore, resetGalaxy(saved, entropy()));
  model.startGalaxy(saved.selectedGalaxy);
  return model;
}
