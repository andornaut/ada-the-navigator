import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { projectAllies } from "./projects.ts";
import type { GameState } from "./types.ts";

export interface PhantomAllySpec {
  id: string;
  galaxy: GalaxyNumber;
  behavior: "escort" | "chase" | "whale";
  song?: boolean;
  radius: number;
}
export interface AllyEligibility {
  galaxy: GalaxyNumber;
  activityCompleted: boolean;
  projects: readonly {
    project: string;
    ally: "chase" | "current" | "escort";
  }[];
}
const quests: Partial<Record<GalaxyNumber, Pick<PhantomAllySpec, "id" | "behavior" | "song">>> = {
  1: { behavior: "escort", id: "clover" },
  2: { behavior: "chase", id: "mica" },
  3: { behavior: "whale", id: "marlo", song: true },
  4: { behavior: "escort", id: "reed" },
  5: { behavior: "escort", id: "pip" },
};
/**
 * The friends who join the Captain Claim fight as escorts, whatever Ada has funded or finished
 * (gameplay/ships.md "Cartwheel allies").
 */
export function claimAllyRoster(metPip: boolean, radius: number): PhantomAllySpec[] {
  return [
    { behavior: "escort", galaxy: 2, id: "mica", radius },
    ...(metPip ? [{ behavior: "escort", galaxy: 5, id: "pip", radius } as const] : []),
  ];
}
/** Eligibility is explicit per galaxy; aggregate historical activity totals do not imply it. */
export function phantomAllyRoster(
  galaxies: readonly AllyEligibility[],
  radius: number,
): PhantomAllySpec[] {
  return galaxies.flatMap(({ activityCompleted, galaxy, projects }) => {
    const quest = quests[galaxy];
    return [
      ...projects.map(({ ally, project }): PhantomAllySpec => ({
        behavior: ally === "current" ? "whale" : ally,
        galaxy,
        id: `project:${galaxy}:${project}`,
        radius,
      })),
      ...(activityCompleted && quest ? [{ ...quest, galaxy, radius }] : []),
    ];
  });
}
/** The full eligible roster for this campaign, before any per-wave slot limit. */
export function campaignAllyRoster(
  progress: GameState["progress"],
  radius: number,
): PhantomAllySpec[] {
  return phantomAllyRoster(
    GALAXY_NUMBERS.filter((galaxy) => galaxy !== 6).map((galaxy) => ({
      activityCompleted: progress[galaxy].activityCompleted === true,
      galaxy,
      projects: projectAllies(galaxyProjects(galaxy), progress[galaxy]),
    })),
    radius,
  );
}

/** Every possible ally identity, using the same eligibility rules as the finale. */
export const FINALE_ALLY_IDS: ReadonlySet<string> = new Set(
  phantomAllyRoster(
    GALAXY_NUMBERS.filter((galaxy) => galaxy !== 6).map((galaxy) => ({
      activityCompleted: true,
      galaxy,
      projects: galaxyProjects(galaxy).map(({ ally, id }) => ({ ally, project: id })),
    })),
    0,
  ).map(({ id }) => id),
);
