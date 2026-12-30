import {
  isNonEmptyString,
  isNonnegativeSafeInteger,
  isRecord,
} from "@andornaut/game-kit/runtime/json";

import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import type { GalaxyNumber } from "../data/types.ts";
import {
  pagesLeadingTo,
  type Scene,
  stepOf,
  type StoryPosition,
  type StoryStep,
} from "./storybook.ts";

const ROOM_BACKGROUNDS = [
  "adaRoom",
  "adaRoomMorningCats",
  "adaRoomNight",
  "adaRoomParty",
  "adaRoomRecorder",
  "adaRoomInvitations",
] as const;
type StoryRoomBackground = (typeof ROOM_BACKGROUNDS)[number];

export function isStoryRoomBackground(value: unknown): value is StoryRoomBackground {
  return ROOM_BACKGROUNDS.some((background) => background === value);
}

export interface StorySceneReference {
  readonly id: string;
  readonly variant?: "firstLaunch" | "announce" | "oreLost";
  readonly background?: StoryRoomBackground;
  /** The finished galaxy a boarding's project reminder names. */
  readonly projects?: GalaxyNumber;
  /** The chapter whose opening led to Ada's room, where it gives the room its line. */
  readonly chapter?: GalaxyNumber;
}

/**
 * A scene of a saved story run: its last page shown (the page on show in the current scene), its
 * asked questions and the branch page Ada came through at each rejoin on the way there.
 */
export interface StoryCursorScene {
  readonly scene: StorySceneReference;
  readonly page: string;
  readonly asked: readonly string[];
  readonly branches: readonly string[];
}

export interface StoryCursor {
  readonly version: 1;
  readonly current: StoryCursorScene;
  /** The run's earlier scenes, in order. */
  readonly earlier: readonly StoryCursorScene[];
}

function record(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): Record<string, unknown> | null {
  if (!isRecord(value)) {
    return null;
  }
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) {
    return null;
  }
  const keys = Reflect.ownKeys(value);
  const result: Record<string, unknown> = Object.create(null);
  for (const key of keys) {
    if (typeof key !== "string" || (!required.includes(key) && !optional.includes(key))) {
      return null;
    }
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
      return null;
    }
    result[key] = descriptor.value;
  }
  return required.every((key) => Object.hasOwn(result, key)) ? result : null;
}

function list(value: unknown): readonly unknown[] | null {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) {
    return null;
  }
  const length = Object.getOwnPropertyDescriptor(value, "length")?.value;
  if (!isNonnegativeSafeInteger(length) || Reflect.ownKeys(value).length !== length + 1) {
    return null;
  }
  const result: unknown[] = [];
  for (let index = 0; index < length; index++) {
    const descriptor = Object.getOwnPropertyDescriptor(value, String(index));
    if (!descriptor || !("value" in descriptor) || !descriptor.enumerable) {
      return null;
    }
    result.push(descriptor.value);
  }
  return result;
}

function reference(value: unknown): StorySceneReference | null {
  const ref = record(value, ["id"], ["variant", "background", "projects", "chapter"]);
  if (!ref || !isNonEmptyString(ref.id)) {
    return null;
  }
  const variant = ref.variant;
  const background = ref.background;
  const projects = GALAXY_NUMBERS.find((galaxy) => galaxy === ref.projects);
  const chapter = GALAXY_NUMBERS.find((galaxy) => galaxy === ref.chapter);
  if (
    (Object.hasOwn(ref, "projects") && projects === undefined) ||
    (Object.hasOwn(ref, "chapter") && chapter === undefined)
  ) {
    return null;
  }
  if (
    variant !== undefined &&
    variant !== "firstLaunch" &&
    variant !== "announce" &&
    variant !== "oreLost"
  ) {
    return null;
  }
  if (background !== undefined && !isStoryRoomBackground(background)) {
    return null;
  }
  if (
    (Object.hasOwn(ref, "variant") && variant === undefined) ||
    (Object.hasOwn(ref, "background") && background === undefined)
  ) {
    return null;
  }
  return {
    id: ref.id,
    ...(variant === undefined ? {} : { variant }),
    ...(background === undefined ? {} : { background }),
    ...(projects === undefined ? {} : { projects }),
    ...(chapter === undefined ? {} : { chapter }),
  };
}

const identity = (ref: StorySceneReference): string =>
  JSON.stringify([
    ref.id,
    ref.variant ?? null,
    ref.background ?? null,
    ref.projects ?? null,
    ref.chapter ?? null,
  ]);

function validStep(
  scene: Scene,
  page: unknown,
  askedValue: unknown,
): { page: string; asked: readonly string[] } | null {
  const asked = list(askedValue);
  if (
    typeof page !== "string" ||
    !scene.pages.some((candidate) => candidate.id === page) ||
    !asked
  ) {
    return null;
  }
  const targets = new Set(
    scene.pages.flatMap(
      (candidate) =>
        candidate.questions?.flatMap((question) =>
          question.next === undefined ? [] : [question.next],
        ) ?? [],
    ),
  );
  const seen = new Set<string>();
  for (const id of asked) {
    if (
      typeof id !== "string" ||
      !targets.has(id) ||
      !scene.pages.some((candidate) => candidate.id === id) ||
      seen.has(id)
    ) {
      return null;
    }
    seen.add(id);
  }
  return { asked: [...seen], page };
}

/**
 * A scene's pages from its first to `page`, each the parent of the next: at a rejoin, the one of
 * `branches` that leads to it. Null unless the chain reaches the first page and uses every branch.
 */
function sceneChain(scene: Scene, page: string, branches: readonly string[]): string[] | null {
  const chain = [page];
  let used = 0;
  let leading = pagesLeadingTo(scene, page);
  while (leading.length > 0) {
    const taken = leading.length === 1 ? leading : leading.filter((id) => branches.includes(id));
    const parent = taken.length === 1 ? taken[0]! : undefined;
    if (parent === undefined || chain.includes(parent)) {
      return null;
    }
    used += leading.length > 1 ? 1 : 0;
    chain.unshift(parent);
    leading = pagesLeadingTo(scene, parent);
  }
  return chain[0] === scene.pages[0]?.id && used === branches.length ? chain : null;
}

/**
 * Store references and navigation state without copying authored pages or applying effects. Each
 * scene of the run keeps its last page, its asked questions and the branch page Ada came through
 * at each rejoin, from which the reader rebuilds the parent chain.
 */
export function storyCursor(
  context: { readonly reference: (scene: Scene) => StorySceneReference },
  position: StoryPosition,
): StoryCursor {
  const runs: StoryStep[][] = [];
  for (const step of [...position.trail, stepOf(position)]) {
    const run = runs.at(-1);
    if (run?.[0]!.scene === step.scene) {
      run.push(step);
    } else {
      runs.push([step]);
    }
  }
  const scenes = runs.map((run): StoryCursorScene => {
    const end = run.at(-1)!;
    const ref = reference(context.reference(end.scene));
    const valid = validStep(end.scene, end.page, end.asked);
    const branches = run
      .slice(0, -1)
      .filter((_, index) => pagesLeadingTo(end.scene, run[index + 1]!.page).length > 1)
      .map(({ page }) => page);
    if (!ref || ref.id !== end.scene.id || !valid || !sceneChain(end.scene, end.page, branches)) {
      throw new RangeError("Invalid story cursor step");
    }
    return { ...valid, branches, scene: ref };
  });
  const current = scenes.pop()!;
  return { current, earlier: scenes, version: 1 };
}

/** Resolve only canonical references; identical references share one scene per decode. */
export function readStoryCursor(
  context: { readonly resolve: (reference: StorySceneReference) => Scene | null },
  value: unknown,
): StoryPosition | null {
  try {
    const cursor = record(value, ["version", "current", "earlier"]);
    const earlier = cursor && list(cursor.earlier);
    if (!cursor || cursor.version !== 1 || !earlier) {
      return null;
    }
    const scenes = new Map<string, Scene>();
    const decode = (value: unknown): StoryStep[] | null => {
      const step = record(value, ["scene", "page", "asked", "branches"]);
      const ref = step && reference(step.scene);
      const branches = step && list(step.branches);
      if (!step || !ref || !branches?.every((id) => typeof id === "string")) {
        return null;
      }
      const key = identity(ref);
      let scene = scenes.get(key);
      if (!scene) {
        const resolved = context.resolve(ref);
        if (!resolved || resolved.id !== ref.id) {
          return null;
        }
        scene = resolved;
        scenes.set(key, scene);
      }
      const valid = validStep(scene, step.page, step.asked);
      const chain = valid && sceneChain(scene, valid.page, branches as string[]);
      return chain ? chain.map((page) => ({ asked: valid.asked, page, scene })) : null;
    };
    const steps: StoryStep[] = [];
    for (const saved of [...earlier, cursor.current]) {
      const run = decode(saved);
      if (!run) {
        return null;
      }
      steps.push(...run);
    }
    const current = steps.pop()!;
    return { ...current, trail: steps };
  } catch {
    return null;
  }
}
