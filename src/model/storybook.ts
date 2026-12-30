import { clampIndex } from "@andornaut/game-kit/runtime/arrays";

import { type Background, CHAPTER_BACKGROUNDS } from "../data/storybook.ts";
import type {
  ChapterContent,
  EarthLine,
  EarthText,
  GalaxyNumber,
  GameContent,
  RecalledText,
} from "../data/types.ts";

/** A choice and the page it leads to; without one, the choice ends the scene. */
export interface StoryChoice {
  readonly completed?: true;
  readonly label: string;
  readonly next?: string;
}
/** One storybook page: a location background with its text or dialogue panel. */
export interface StoryPage {
  readonly id: string;
  readonly background: Background;
  /** The chapter's panel title heading the text, on opening, resolution and closing pages. */
  readonly heading?: string;
  /** The speaker's name tab on a dialogue page; narration has none. */
  readonly speaker?: string;
  /** The page's text; where it recalls an answer, its plain line. */
  readonly text: string;
  /** The saved answer the page's text recalls, read as the page shows (recalledPage). */
  readonly recall?: RecalledText;
  /** A choice page's two or three choices, each leading to its branch; the first is the default. */
  readonly choices?: readonly StoryChoice[];
  /**
   * Optional questions stay available after completion. The named action moves on.
   */
  readonly questions?: readonly StoryChoice[];
  /** The page after this one; absent on the scene's last page and on choice pages. */
  readonly next?: string;
  /** A named action shown in Next's place, such as "Pick up the rock.". */
  readonly action?: string;
  readonly showActionWithChoices?: true;
  /** Named return action for a picker opened from another page. */
  readonly previousAction?: string;
  /** Showing this page uses up the once-only new galaxy announcement. */
  readonly announces?: boolean;
  /** Astra's project reminder for this finished galaxy; showing the page uses it up. */
  readonly projects?: GalaxyNumber;
  /**
   * The overnight recharge's sleep scene: no panel, moving on by itself after OVERNIGHT_SLEEP's
   * seconds, or at a tap once its skip delay has passed.
   */
  readonly sleep?: boolean;
  readonly replay?: true;
  /** The holodisk's insertion into Astra's drive, where Art's holodisk sequence plays. */
  readonly holodisk?: boolean;
  /** How strongly Astra's growing memory glows round the view, 0 to 1. */
  readonly memoryGlow?: number;
  /** Leaving this page plays the memory burst over the change to the game. */
  readonly memoryBurst?: true;
}
export type SceneEffect =
  | { readonly kind: "opened"; readonly galaxy: GalaxyNumber }
  | { readonly kind: "prologue" }
  | { readonly kind: "resolved"; readonly galaxy: GalaxyNumber };
/**
 * What follows a scene: more Earth scenes (`visit` arrives home as any visit does, waiting scenes
 * first), boarding aboard, galaxy selection, or the flight the scene paused.
 */
export type SceneLead = "home" | "board" | "flight" | "select" | "visit" | "replay";
export interface Scene {
  readonly id: string;
  /** In reading order; the first page opens the scene. */
  readonly pages: readonly StoryPage[];
  /** The scene's last page, where Skip arrives. */
  readonly last: string;
  /** Applied when the scene ends. */
  readonly effect?: SceneEffect;
  readonly lead: SceneLead;
  readonly replayGalaxy?: GalaxyNumber;
  /** Ada's room: the chapter whose opening led here, which gives the room its line. */
  readonly chapter?: GalaxyNumber;
  /**
   * The story run ends on this scene's last page, where play resumes (Ada's room with its named
   * action): Skip stops there and hides on it, and the scene it leads to starts a new run.
   */
  readonly endsRun?: boolean;
}
/** A page of the story run: its scene, its id and the questions asked by then. */
export interface StoryStep {
  readonly asked: readonly string[];
  readonly page: string;
  readonly scene: Scene;
}
/**
 * A place in a story run: the page on show, with the questions asked in its scene, and its
 * ancestors in the run from the run's first page to its parent, across scene boundaries, for
 * Previous. Where branches rejoin, the chain holds the branch page Ada came through.
 */
export interface StoryPosition extends StoryStep {
  readonly trail: readonly StoryStep[];
}

export interface StoryLabels {
  readonly boardingAction?: string;
  readonly next: string;
  readonly pickUpRock: string;
}

function lookup(scene: Scene, id: string): StoryPage {
  const page = scene.pages.find((candidate) => candidate.id === id);
  if (!page) {
    throw new Error(`Unknown page ${id} in ${scene.id}`);
  }
  return page;
}

export function currentPage(position: StoryPosition): StoryPage {
  return lookup(position.scene, position.page);
}

/** Whether the page offers the ordinary Next button rather than an authored action. */
export function showsStoryNext(page: StoryPage): boolean {
  return !page.sleep && !page.action && !page.choices?.length && !page.questions?.length;
}

/** The page's choices, including completed optional threads. */
export function shownChoices(position: StoryPosition): readonly StoryChoice[] {
  const page = currentPage(position);
  return (
    page.choices ??
    (page.questions ?? []).map((question) =>
      question.next && position.asked.includes(question.next)
        ? { ...question, completed: true }
        : question,
    )
  );
}

/**
 * The pages that lead to a page in its scene: by Next, a choice or a question. An answer's Next
 * back to its question page returns to an ancestor, so the answer does not lead to it.
 */
export function pagesLeadingTo(scene: Scene, id: string): readonly string[] {
  const answers = new Set(lookup(scene, id).questions?.map(({ next }) => next));
  return scene.pages
    .filter(
      (page) =>
        (page.next === id && !answers.has(page.id)) ||
        [...(page.choices ?? []), ...(page.questions ?? [])].some(({ next }) => next === id),
    )
    .map((page) => page.id);
}

/** The page a position shows, as a step of the run's trail. */
export function stepOf(position: StoryPosition): StoryStep {
  return { asked: position.asked, page: position.page, scene: position.scene };
}

/**
 * A scene's first page. `trail` holds the run's pages shown before it: empty when the scene
 * starts a run, so Previous is disabled there.
 */
export function storyStart(scene: Scene, trail: readonly StoryStep[] = []): StoryPosition {
  const first = scene.pages[0];
  if (!first) {
    throw new Error(`Empty scene ${scene.id}`);
  }
  return { asked: [], page: first.id, scene, trail };
}

/**
 * The trail the scene after this position's continues. Past a run's end the next run starts on
 * this page, whose named action began it, so Previous on the next page returns here.
 */
export function runTrail(position: StoryPosition): readonly StoryStep[] {
  return position.scene.endsRun ? [stepOf(position)] : [...position.trail, stepOf(position)];
}

/** A trail step's page. */
export function stepPage(step: StoryStep): StoryPage {
  return lookup(step.scene, step.page);
}

/** Previous is disabled only on the story run's first page. */
export function canGoBack(position: StoryPosition): boolean {
  return position.trail.length > 0;
}

/** The current page's parent, in this scene or an earlier one of the run. */
export function goBack(position: StoryPosition): StoryPosition {
  const step = position.trail.at(-1);
  if (!step) {
    return position;
  }
  return {
    ...step,
    asked: step.scene === position.scene ? position.asked : step.asked,
    trail: position.trail.slice(0, -1),
  };
}

/** Whether the run ends on this page: the last page of a scene that ends it. */
export function atRunEnd(position: StoryPosition): boolean {
  return Boolean(position.scene.endsRun) && position.page === position.scene.last;
}

/**
 * The page a forward step reaches: a new child of the current page, or, when an answer returns to
 * its question page, that ancestor with its own parent chain, so Previous never reaches the
 * answer Ada left.
 */
function moveTo(position: StoryPosition, next: string | undefined): StoryPosition | null {
  if (next === undefined) {
    return null;
  }
  const { scene, trail } = position;
  const ancestor = trail.findLastIndex((step) => step.scene === scene && step.page === next);
  return ancestor >= 0 && trail.slice(ancestor).every((step) => step.scene === scene)
    ? { ...position, page: next, trail: trail.slice(0, ancestor) }
    : { ...position, page: next, trail: [...trail, stepOf(position)] };
}

/**
 * The page reached by a shown choice or Next, or null when the scene ends. On a choice page Next
 * takes the default, the first choice; on a question page Next is Continue.
 */
export function advance(position: StoryPosition, choice?: number): StoryPosition | null {
  const page = currentPage(position);
  if (page.choices && page.choices.length > 0) {
    const index = clampIndex(page.choices.length, choice ?? 0);
    return moveTo(position, page.choices[index]?.next);
  }
  const question = choice === undefined ? undefined : shownChoices(position)[choice];
  if (question?.next !== undefined) {
    return moveTo(position, question.next);
  }
  const next = moveTo(position, page.next);
  if (
    next &&
    currentPage(next).questions?.some(({ next: answer }) => answer === page.id) &&
    !position.asked.includes(page.id)
  ) {
    return { ...next, asked: [...position.asked, page.id] };
  }
  return next;
}

/**
 * The scene's last page by the default path (a choice page's first choice, a question page's
 * Continue, no optional question asked).
 */
export function sceneEnd(position: StoryPosition): StoryPosition {
  let here = position;
  for (let steps = 0; here.page !== here.scene.last; steps++) {
    const next = advance(here);
    if (!next || steps > position.scene.pages.length) {
      throw new Error(`No default path to the end of ${position.scene.id}`);
    }
    here = next;
  }
  return here;
}

/** Text as a page's fields: the plain line, with the answer to recall if any. */
function earthText(text: EarthText): Pick<StoryPage, "recall" | "text"> {
  return typeof text === "string" ? { text } : { recall: text, text: text.plain };
}

/** An authored choice's branch page ids, in choice order; saves keep them as answers. */
const branchId = (scene: RecalledText["scene"], index: number) => `${scene}:branch:${index}`;

/** A page with the line for the latest answer it recalls, or its plain line without one. */
export function recalledPage(
  progress: Readonly<
    Record<GalaxyNumber, { readonly earthAnswers?: { opening?: string; resolution?: string } }>
  >,
  page: StoryPage,
): StoryPage {
  const { recall, ...shown } = page;
  if (!recall) {
    return page;
  }
  const answer = progress[recall.galaxy].earthAnswers?.[recall.scene];
  const index = recall.answers.findIndex((_, choice) => branchId(recall.scene, choice) === answer);
  return { ...shown, text: recall.answers[index] ?? recall.plain };
}

/** A page once per line it can show, so a run is measured alike whatever Ada answers. */
export function pageVariants(page: StoryPage): readonly StoryPage[] {
  const { recall, ...shown } = page;
  return recall ? [recall.plain, ...recall.answers].map((text) => ({ ...shown, text })) : [page];
}

/** A premise line as a page, at its own background or the scene's. */
function linePage(
  background: Background,
  id: string,
  next: string | undefined,
  step: EarthLine,
): StoryPage {
  return {
    background: step.background ?? background,
    id,
    ...(next ? { next } : {}),
    ...(step.speaker ? { speaker: step.speaker } : {}),
    ...earthText(step.text),
  };
}

/** A galaxy's chapter and Earth scenes. */
function builtChapter(
  content: GameContent,
  galaxy: GalaxyNumber,
): [ChapterContent, NonNullable<(typeof CHAPTER_BACKGROUNDS)[GalaxyNumber]>] {
  const chapter = content.chapters[galaxy];
  const backgrounds = CHAPTER_BACKGROUNDS[galaxy];
  if (!chapter || !backgrounds) {
    throw new RangeError(`Galaxy ${galaxy} has no chapter`);
  }
  return [chapter, backgrounds];
}

/**
 * A chapter's home opening: its narration and choices, each with a branch page before the story
 * rejoins as the scene ends. On the first launch, chapter one's opening is framed by Grandma's
 * garden: the arrival pages before it and her farewell after the branch.
 */
export function openingScene(
  content: GameContent,
  galaxy: GalaxyNumber,
  firstLaunch = false,
): Scene {
  const [chapter, { opening: background }] = builtChapter(content, galaxy);
  const framed = firstLaunch && galaxy === 1;
  const arrival = framed ? content.premise.gardenArrival : [];
  const arrivalPages = arrival.map((step, index) => ({
    ...linePage(
      background,
      `opening:arrival:${index}`,
      index + 1 < arrival.length ? `opening:arrival:${index + 1}` : "opening",
      step,
    ),
    heading: chapter.earthTitle,
  }));
  const farewell = framed ? "opening:farewell" : undefined;
  // Either branch rejoins on the chapter's rejoin pages (Cartwheel's dinner), then the farewell.
  const rejoin = chapter.openingRejoin ?? [];
  const rejoinIds = rejoin.map((_, index) => `opening:rejoin:${index}`);
  const after = [...rejoinIds, ...(farewell ? [farewell] : [])];
  return {
    effect: { galaxy, kind: "opened" },
    id: `opening:${galaxy}`,
    last: after.at(-1) ?? "opening:branch:0",
    lead: "home",
    pages: [
      ...arrivalPages,
      {
        background,
        choices: chapter.openingChoices.map((label, index) => ({
          label,
          next: branchId("opening", index),
        })),
        heading: chapter.earthTitle,
        id: "opening",
        ...earthText(chapter.opening),
      },
      ...chapter.openingBranches.map((text, index): StoryPage => ({
        background,
        heading: chapter.earthTitle,
        id: branchId("opening", index),
        ...(after[0] ? { next: after[0] } : {}),
        text,
      })),
      ...rejoin.map((step, index) => ({
        ...linePage(background, rejoinIds[index]!, after[index + 1], step),
        heading: chapter.earthTitle,
      })),
      ...(farewell
        ? [
            {
              ...linePage(background, farewell, undefined, content.premise.gardenFarewell),
              heading: chapter.earthTitle,
            },
          ]
        : []),
    ],
  };
}

/** A chapter's home resolution: any arrival page, its narration and choices, each with a branch
 * page before the closing. */
export function resolutionScene(content: GameContent, galaxy: GalaxyNumber): Scene {
  const [chapter, backgrounds] = builtChapter(content, galaxy);
  const rejoin = chapter.resolutionRejoin ?? [];
  const closing = chapter.closingLines ?? [];
  return {
    effect: { galaxy, kind: "resolved" },
    id: `resolution:${galaxy}`,
    last: closing.length ? `closing:${closing.length - 1}` : "closing",
    lead: "home",
    pages: [
      ...(chapter.resolutionArrival
        ? [
            {
              background: backgrounds.resolution,
              heading: chapter.earthTitle,
              id: "resolution:arrival",
              next: "resolution",
              ...earthText(chapter.resolutionArrival),
            },
          ]
        : []),
      {
        background: backgrounds.resolution,
        choices: chapter.resolutionChoices.map((label, index) => ({
          label,
          next: branchId("resolution", index),
        })),
        heading: chapter.earthTitle,
        id: "resolution",
        ...earthText(chapter.resolution),
      },
      ...chapter.resolutionBranches.map((text, index): StoryPage => ({
        background: backgrounds.resolution,
        heading: chapter.earthTitle,
        id: branchId("resolution", index),
        next: rejoin.length ? "resolution:rejoin:0" : "closing",
        text,
      })),
      ...rejoin.map((line, index) => ({
        ...linePage(
          backgrounds.resolution,
          `resolution:rejoin:${index}`,
          index + 1 < rejoin.length ? `resolution:rejoin:${index + 1}` : "closing",
          line,
        ),
        heading: chapter.earthTitle,
      })),
      {
        background: backgrounds.closing,
        heading: chapter.earthTitle,
        id: "closing",
        ...(closing.length ? { next: "closing:0" } : {}),
        ...earthText(chapter.closing),
      },
      ...closing.map((line, index) => ({
        ...linePage(
          backgrounds.closing,
          `closing:${index}`,
          index + 1 < closing.length ? `closing:${index + 1}` : undefined,
          line,
        ),
        heading: chapter.earthTitle,
      })),
    ],
  };
}

/** Optional Earth chapter run without mandatory scene effects. */
export function replayChapterScene(content: GameContent, galaxy: GalaxyNumber): Scene {
  const opening = openingScene(content, galaxy);
  const resolution = resolutionScene(content, galaxy);
  const next = resolution.pages[0]!.id;
  return {
    id: `replay:${galaxy}`,
    last: resolution.last,
    lead: "replay",
    pages: [
      ...opening.pages.map((page) => ({
        ...page,
        replay: true as const,
        ...(!page.next && !page.choices ? { next } : {}),
      })),
      ...resolution.pages.map((page) => ({ ...page, replay: true as const })),
    ],
    replayGalaxy: galaxy,
  };
}

/**
 * The prologue: the park where Ada finds the rock, her room as she polishes it and as it glows,
 * then aboard, where Astra's optional questions return to their list until Ada takes the seat.
 */
export function prologueScene(content: GameContent, labels: StoryLabels): Scene {
  const { prologue } = content.premise;
  const pages: StoryPage[] = [];
  prologue.forEach((step, index) => {
    const id = `prologue:${index}`;
    const following = index + 1 < prologue.length ? `prologue:${index + 1}` : undefined;
    const line = {
      background: step.background ?? "aboard",
      ...(step.speaker ? { speaker: step.speaker } : {}),
    };
    if (step.questions) {
      pages.push({
        ...line,
        action: labels.boardingAction ?? "Sit down",
        id,
        ...(following ? { next: following } : {}),
        questions: step.questions.map(({ question }, choice) => ({
          label: question,
          next: `${id}:answer:${choice}`,
        })),
        showActionWithChoices: true,
        text: step.text,
      });
      step.questions.forEach(({ answer }, choice) => {
        pages.push({ ...line, id: `${id}:answer:${choice}`, next: id, text: answer });
      });
      return;
    }
    pages.push({
      ...line,
      id,
      ...(step.choice ? { action: step.choice } : {}),
      ...(following ? { next: following } : {}),
      text: step.text,
    });
  });
  return {
    effect: { kind: "prologue" },
    id: "prologue",
    last: pages.at(-1)?.id ?? "prologue:0",
    lead: "select",
    pages,
  };
}

/**
 * The holodisk moment aboard, paused over the flight (gameplay/rules.md): the insertion lines,
 * Art's holodisk sequence playing on the first, then Astra's memory line for how many holodisks
 * she now holds. The purple glow grows page by page and bursts as the flight resumes.
 */
export function holodiskScene(
  inserted: readonly { readonly speaker?: string; readonly text: string }[],
  memory: string,
): Scene {
  const lines = [...inserted, { speaker: inserted.at(-1)?.speaker, text: memory }];
  const ids = lines.map((_, index) =>
    index < inserted.length ? `holodisk:${index}` : "holodisk:memory",
  );
  return {
    id: "holodisk",
    last: "holodisk:memory",
    lead: "flight",
    pages: lines.map((line, index): StoryPage => ({
      background: "aboard",
      ...(index === 0 ? { holodisk: true } : {}),
      id: ids[index]!,
      ...(index + 1 === lines.length ? { memoryBurst: true } : {}),
      memoryGlow: (index + 1) / lines.length,
      ...(index + 1 < lines.length ? { next: ids[index + 1] } : {}),
      ...(line.speaker ? { speaker: line.speaker } : {}),
      text: line.text,
    })),
  };
}

/**
 * The emergency jump's overnight recharge: the jump-home line aboard in the emergency jump's red,
 * the sleep scene in Ada's room, then morning with its narration; the visit's waiting scenes
 * follow.
 */
export function jumpHomeScene(jumpHome: string, morning: string): Scene {
  return {
    id: "jumpHome",
    last: "morning",
    lead: "visit",
    pages: [
      { background: "aboardEmergency", id: "jumpHome", next: "sleep", text: jumpHome },
      { background: "adaRoomSleep", id: "sleep", next: "morning", sleep: true, text: "" },
      { background: "adaRoomMorningCats", id: "morning", text: morning },
    ],
  };
}

/**
 * Ada's room with the glowing rock, after a scene that leads aboard; empty visits show Penny.
 * `chapter`, whose opening led here, gives the room its line.
 */
export function roomScene(
  content: GameContent,
  labels: StoryLabels,
  empty: boolean,
  background: Background = "adaRoom",
  chapter?: GalaxyNumber,
): Scene {
  const line = chapter === undefined ? undefined : content.chapters[chapter]?.room;
  return {
    ...(chapter === undefined || line === undefined ? {} : { chapter }),
    endsRun: true,
    id: empty ? "room:empty" : "room",
    last: "room",
    lead: "board",
    pages: [
      {
        action: labels.pickUpRock,
        background,
        id: "room",
        showActionWithChoices: true,
        ...earthText(line ?? (empty ? content.premise.emptyHome : content.premise.roomRock)),
      },
    ],
  };
}

/** The chapter whose opening most recently played in a run, on the way to Ada's room. */
export function openedChapter(trail: readonly StoryStep[]): GalaxyNumber | undefined {
  const effect = trail.findLast(({ scene }) => scene.effect?.kind === "opened")?.scene.effect;
  return effect?.kind === "opened" ? effect.galaxy : undefined;
}

/** The latest explicit room variant in a visit, with ordinary daylight for a new visit. */
export function roomBackground(pages: readonly StoryPage[]): Background {
  return pages.reduce<Background>((light, page) => {
    if (page.background === "adaRoomPartyAda" || page.background === "adaRoomParty") {
      return "adaRoomParty";
    }
    if (page.background === "adaRoomInvitations" || page.background === "adaRoomRecorder") {
      return page.background;
    }
    if (page.background === "adaRoomMorning" || page.background === "adaRoomMorningCats") {
      return "adaRoomMorningCats";
    }
    if (
      page.background === "adaRoomNight" ||
      page.background === "adaRoomNightGlowing" ||
      page.background === "adaRoomSleep"
    ) {
      return "adaRoomNight";
    }
    return light;
  }, "adaRoom");
}

/**
 * Boarding, after Ada's room page: the narration as she lifts the rock, then Astra's line
 * aboard; once after a galaxy unlocks, Astra announces it instead. `projects`, a galaxy just
 * finished, adds her project reminder.
 */
export function boardingScene(
  content: GameContent,
  announce: boolean,
  background: Background = "adaRoom",
  projects?: GalaxyNumber,
): Scene {
  const { boarding, boardingNewGalaxy, projectReminders } = content.premise;
  const shown = [
    ...boarding.map((line, index) =>
      index === boarding.length - 1 && announce ? { ...boardingNewGalaxy, announces: true } : line,
    ),
    ...(projects === undefined
      ? []
      : [{ projects, speaker: "Astra", text: projectReminders[projects] }]),
  ];
  const pages = shown.map((line, index): StoryPage => ({
    ...("announces" in line ? { announces: true } : {}),
    ...("projects" in line ? { projects: line.projects } : {}),
    background: line.speaker === undefined ? background : "aboard",
    id: `boarding:${index}`,
    ...(index + 1 < shown.length ? { next: `boarding:${index + 1}` } : {}),
    ...(line.speaker ? { speaker: line.speaker } : {}),
    text: line.text,
  }));
  return { id: "boarding", last: `boarding:${shown.length - 1}`, lead: "select", pages };
}
