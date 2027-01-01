import type { CommunityProject, ProjectAlly, ProjectCopy } from "../data/projects.ts";
import type { GalaxyProgress } from "./types.ts";

// Community projects (gameplay/economy.md "Donations"): once a galaxy's chapter is complete, its
// stations offer its projects, which Ada funds by paying their remaining Stardust cost at once.
// A funded project plays its thank-you line, changes the world at its site, counts
// toward achievements and makes one ally, who joins the finale and visits Ada in the
// project's galaxy.

type ProjectFunding = Pick<GalaxyProgress, "donated">;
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

/** Whether the paid amount covers the cost; a save may have paid more before the cost fell. */
export function projectFunded(
  { cost, id }: Pick<CommunityProject, "cost" | "id">,
  progress: ProjectFunding,
): boolean {
  return (progress.donated[id] ?? 0) >= cost;
}

/** Whether a galaxy offers projects and one still needs Stardust. */
export function projectsUnfunded(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
): boolean {
  return projectsOffered(progress) && projects.some((project) => !projectFunded(project, progress));
}

/** Whether a galaxy offers a project that Ada can pay for now. */
export function projectsAffordable(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
  balance: number,
): boolean {
  return (
    projectsOffered(progress) &&
    projectViews(projects, progress).some((view) => canFundProject(view, balance))
  );
}

/** The project a keeper names: the first Ada can afford, else the cheapest left to fund. */
export function invitedProject(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
  balance: number,
): ProjectView | undefined {
  const left = projectViews(projects, progress).filter(({ funded }) => !funded);
  return (
    left.find((view) => canFundProject(view, balance)) ??
    left.toSorted((a, b) => a.remaining - b.remaining)[0]
  );
}

/** Each of a galaxy's projects with its progress. */
export function projectViews(
  projects: readonly CommunityProject[],
  progress: ProjectProgress,
): ProjectView[] {
  return projects.map((project) => {
    const { copy, cost, icon, id, name } = project;
    const funded = projectFunded(project, progress);
    const paid = funded ? cost : (progress.donated[id] ?? 0);
    return { copy, cost, funded, icon, id, name, paid, remaining: cost - paid };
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
  progress.donated[id] = (progress.donated[id] ?? 0) + request.amount;
  return { amount: request.amount, funded: true, kind: "paid" };
}

/** The galaxy's funded projects, which count toward achievements. */
export function fundedProjects(
  projects: readonly CommunityProject[],
  progress: ProjectFunding,
): CommunityProject[] {
  return projects.filter((project) => projectFunded(project, progress));
}

/** The galaxy's allies: one per funded project. */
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
