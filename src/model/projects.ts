import {
  CARTWHEEL_PREVIOUS_PROJECT_COSTS,
  type CommunityProject,
  type ProjectAlly,
  type ProjectCopy,
} from "../data/projects.ts";
import type { GalaxyProgress } from "./types.ts";

// Community projects (gameplay/economy.md "Donations"): once a galaxy's chapter is complete, its
// stations offer its projects, which Ada funds by paying their remaining Stardust cost at once.
// A funded project plays its thank-you line, changes the world at its site, counts
// toward achievements and makes one ally for the finale. No project changes combat outside it.

type ProjectFunding = Pick<GalaxyProgress, "cartwheelProjectPricing" | "donated">;
export type ProjectProgress = ProjectFunding & Pick<GalaxyProgress, "resolved" | "revealed">;

/** A funded project's world change at its site, and whether its reveal has played. */
export interface WorldChange {
  readonly project: string;
  readonly revealed: boolean;
  readonly site: string;
}

/** A project as the station shows it: what is paid, what remains, and whether it is funded. */
export interface ProjectView {
  /** Its effect line's and description's label key suffix. */
  readonly copy: ProjectCopy;
  readonly cost: number;
  readonly funded: boolean;
  readonly icon: string;
  readonly id: string;
  readonly name: string;
  readonly paid: number;
  readonly remaining: number;
}

/** A donation either funds the project or leaves it untouched. */
export type DonationResult =
  | { readonly kind: "refused" }
  | { readonly amount: number; readonly funded: true; readonly kind: "paid" };

/** The full remaining cost and Ada's balance after paying it. */
export type DonationRequest =
  | { readonly kind: "refused" }
  | {
      readonly amount: number;
      readonly kind: "confirm";
      readonly left: number;
    };

/** Projects are offered once the galaxy's chapter is complete: its space story and home page. */
export function projectsOffered(progress: ProjectProgress): boolean {
  return progress.resolved;
}

/**
 * The cost a project is funded at: an earlier, lower one where the save paid exactly that. A
 * donation pays the whole remaining cost, so no unfinished project holds exactly that amount.
 */
function fundedPrice(project: CommunityProject, progress: ProjectFunding): number {
  const { cost, id, previousCost } = project;
  const grandfathered = CARTWHEEL_PREVIOUS_PROJECT_COSTS[id];
  if (
    grandfathered !== undefined &&
    progress.cartwheelProjectPricing?.grandfathered?.includes(id)
  ) {
    return grandfathered;
  }
  return progress.donated[id] === previousCost ? Math.min(previousCost, cost) : cost;
}

/** Whether the paid amount covers the cost; a save from a higher cost may have paid more. */
export function projectFunded(project: CommunityProject, progress: ProjectFunding): boolean {
  return (progress.donated[project.id] ?? 0) >= fundedPrice(project, progress);
}

/** Each of a galaxy's projects with its progress. */
export function projectViews(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
): ProjectView[] {
  return projects.map((project) => {
    const { copy, icon, id, name } = project;
    const cost = fundedPrice(project, progress);
    const paid = Math.min(cost, progress.donated[id] ?? 0);
    return { copy, cost, funded: paid >= cost, icon, id, name, paid, remaining: cost - paid };
  });
}

export function canFundProject(view: ProjectView, balance: number): boolean {
  return !view.funded && balance >= view.remaining;
}

/**
 * The confirm for a donation toward a project, or refused when projects are not offered, the
 * project is unknown or funded, or Ada cannot cover the remaining cost.
 */
export function donationRequest(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
  balance: number,
  id: string,
): DonationRequest {
  const view = projectViews(projects, progress).find((entry) => entry.id === id);
  return view && projectsOffered(progress) && canFundProject(view, balance)
    ? { amount: view.remaining, kind: "confirm", left: balance - view.remaining }
    : { kind: "refused" };
}

/** Revalidate the full remaining payment before changing project progress. */
export function donate(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
  balance: number,
  id: string,
): DonationResult {
  const request = donationRequest(projects, progress, balance, id);
  if (request.kind === "refused") {
    return request;
  }
  if (Object.hasOwn(CARTWHEEL_PREVIOUS_PROJECT_COSTS, id)) {
    progress.cartwheelProjectPricing ??= { version: 1 };
  }
  progress.donated[id] = (progress.donated[id] ?? 0) + request.amount;
  return { amount: request.amount, funded: true, kind: "paid" };
}

/** The galaxy's funded projects, which count toward achievements. */
export function fundedProjects(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
): CommunityProject[] {
  return projects.filter((project) => projectFunded(project, progress));
}

/** The galaxy's allies for the Phantom finale: one per funded project. */
export function projectAllies(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
): { readonly ally: ProjectAlly; readonly project: string }[] {
  return fundedProjects(projects, progress).map(({ ally, id }) => ({ ally, project: id }));
}

/**
 * The galaxy's world changes: each funded project's site, where Art's change shows on every later
 * flight once its one reveal has played.
 */
export function worldChanges(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
): WorldChange[] {
  return fundedProjects(projects, progress).map(({ id, site }) => ({
    project: id,
    revealed: progress.revealed.includes(id),
    site,
  }));
}

/** Records a funded project's reveal as played; false if it is unfunded or already revealed. */
export function revealWorldChange(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
  id: string,
): boolean {
  const funded = fundedProjects(projects, progress).some((project) => project.id === id);
  if (!funded || progress.revealed.includes(id)) {
    return false;
  }
  progress.revealed.push(id);
  return true;
}
