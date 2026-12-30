import { GALAXY_NUMBERS, ROUTE } from "../data/galaxies.ts";
import { holodiskInsertion } from "../data/premiseCopy.ts";
import { galaxyProjects } from "../data/projects.ts";
import type { GalaxyNumber, GameContent } from "../data/types.ts";
import { projectsUnfunded } from "./projects.ts";
import {
  boardingScene,
  holodiskScene,
  jumpHomeScene,
  openedChapter,
  openingScene,
  prologueScene,
  replayChapterScene,
  resolutionScene,
  roomBackground,
  roomScene,
  type Scene,
  stepPage,
  type StoryLabels,
  type StoryStep,
} from "./storybook.ts";
import { isStoryRoomBackground, type StorySceneReference } from "./storyCursor.ts";
import type { GameState } from "./types.ts";

export function canReplayEarthChapter(
  content: GameContent,
  state: GameState,
  galaxy: GalaxyNumber,
): boolean {
  return state.prologueSeen && Boolean(content.chapters[galaxy]) && state.progress[galaxy].resolved;
}

/** The first Earth scene waiting in route order, with resolutions before openings. */
export function waitingEarthScene(
  content: GameContent,
  state: Readonly<Pick<GameState, "progress" | "prologueSeen" | "unlocked">>,
): Scene | null {
  const resolution = ROUTE.find((id) => {
    const progress = state.progress[id];
    return progress.questComplete && !progress.resolved;
  });
  if (resolution !== undefined) {
    return resolutionScene(content, resolution);
  }
  const opening = ROUTE.find((id) => state.unlocked.includes(id) && !state.progress[id].opened);
  return opening === undefined ? null : openingScene(content, opening, !state.prologueSeen);
}

/** The finished galaxy Astra's project reminder names, while a board it points to needs Stardust. */
export function dueProjectReminder({
  progress,
  projectReminder,
}: Readonly<Pick<GameState, "progress" | "projectReminder">>): GalaxyNumber | undefined {
  const boards = projectReminder === 6 ? GALAXY_NUMBERS : [projectReminder];
  return boards.some(
    (galaxy) => galaxy !== undefined && projectsUnfunded(galaxyProjects(galaxy), progress[galaxy]),
  )
    ? projectReminder
    : undefined;
}

/** After Earth scenes, show the prologue once and Ada's room on subsequent visits. */
export function visitRoomScene(
  content: GameContent,
  labels: StoryLabels,
  prologueSeen: boolean,
  trail: readonly StoryStep[],
  empty: boolean,
): Scene {
  return prologueSeen
    ? roomScene(
        content,
        labels,
        empty,
        roomBackground(trail.map(stepPage)),
        empty ? undefined : openedChapter(trail),
      )
    : prologueScene(content, labels);
}

export interface StorySceneContext {
  readonly content: GameContent;
  readonly holodisks: number;
  readonly labels: StoryLabels;
  readonly canReplay?: (galaxy: GalaxyNumber) => boolean;
}

/** References select existing authored factories without saving their text or applying effects. */
export function resolveStoryScene(
  context: StorySceneContext,
  reference: StorySceneReference,
): Scene | null {
  const { content, holodisks, labels } = context;
  const { background, chapter: opened, id, projects, variant } = reference;
  if (projects !== undefined && id !== "boarding") {
    return null;
  }
  // Only a chapter with a room line names itself on the room.
  if (opened !== undefined && (id !== "room" || !content.chapters[opened]?.room)) {
    return null;
  }
  if (id === "room" || id === "room:empty") {
    return variant === undefined
      ? roomScene(content, labels, id === "room:empty", background, opened)
      : null;
  }
  if (id === "boarding") {
    return variant === undefined || variant === "announce"
      ? boardingScene(content, variant === "announce", background, projects)
      : null;
  }
  if (background !== undefined) {
    return null;
  }
  if (id === "prologue") {
    return variant === undefined ? prologueScene(content, labels) : null;
  }
  if (id === "jumpHome") {
    if (variant !== undefined && variant !== "oreLost") {
      return null;
    }
    const line = content.labels.jumpHome;
    const ore = content.labels.jumpHomeOreLost;
    const morning = content.labels.morningRecharge;
    if (!line || !ore || !morning) {
      return null;
    }
    return jumpHomeScene(variant === "oreLost" ? `${line}\n${ore}` : line, morning);
  }
  if (id === "holodisk") {
    return variant === undefined && holodisks > 0 && holodisks <= GALAXY_NUMBERS.length
      ? holodiskScene(
          holodiskInsertion(holodisks, content.premise.holodisk),
          content.premise.holodisk.memories[holodisks - 1] ?? "",
        )
      : null;
  }
  const replay = /^replay:([1-6])$/u.exec(id);
  if (replay) {
    const galaxy = Number(replay[1]) as GalaxyNumber;
    return variant === undefined && context.canReplay?.(galaxy)
      ? replayChapterScene(content, galaxy)
      : null;
  }
  const chapter = /^(opening|resolution):([1-6])$/u.exec(id);
  if (!chapter) {
    return null;
  }
  const galaxy = Number(chapter[2]) as GalaxyNumber;
  if (!content.chapters[galaxy]) {
    return null;
  }
  if (chapter[1] === "resolution") {
    return variant === undefined ? resolutionScene(content, galaxy) : null;
  }
  return variant === undefined || (galaxy === 1 && variant === "firstLaunch")
    ? openingScene(content, galaxy, variant === "firstLaunch")
    : null;
}

/** The emergency scene's loss variant is supplied from its actual outcome by the model. */
export function referenceStoryScene(
  context: { readonly emergency: (scene: Scene) => StorySceneReference | undefined },
  scene: Scene,
): StorySceneReference {
  if (scene.id === "jumpHome") {
    const reference = context.emergency(scene);
    if (!reference) {
      throw new RangeError("Missing emergency story reference");
    }
    return reference;
  }
  if (scene.id === "room" || scene.id === "room:empty") {
    const background = scene.pages[0]?.background;
    if (!isStoryRoomBackground(background)) {
      throw new RangeError("Invalid room story background");
    }
    return {
      background,
      id: scene.id,
      ...(scene.chapter === undefined ? {} : { chapter: scene.chapter }),
    };
  }
  if (scene.id === "opening:1" && scene.pages.some((page) => page.id === "opening:farewell")) {
    return { id: scene.id, variant: "firstLaunch" };
  }
  if (scene.id === "boarding") {
    const background = scene.pages.find((page) => page.speaker === undefined)?.background;
    if (background !== undefined && !isStoryRoomBackground(background)) {
      throw new RangeError("Invalid boarding story background");
    }
    const projects = scene.pages.find((page) => page.projects !== undefined)?.projects;
    return {
      id: scene.id,
      ...(projects === undefined ? {} : { projects }),
      ...(scene.pages.some((page) => page.announces) ? { variant: "announce" as const } : {}),
      ...(background === undefined ? {} : { background }),
    };
  }
  return { id: scene.id };
}
