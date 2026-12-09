// Pause and Menu are one modal: Pause in active flight, Menu on Start and other nonplay screens.

export type PauseAction =
  | "achievements"
  | "backToTitle"
  | "cheats"
  | "close"
  | "map"
  | "quests"
  | "resume"
  | "settings"
  | "ship";

/** Where the Paused card opens: only in flight. */
export type PausePlace = "flight";

/** The modal's context: Pause in flight, or Menu on Start or another nonplay screen. */
export type PauseContext = "nonplay" | "pause" | "start";

export interface PauseActionView {
  // Whether the action acts; an unavailable one shows the disabled face and refuses.
  readonly available: boolean;
  readonly id: PauseAction;
  readonly role: "primary" | "secondary";
}

/**
 * The local map's Galaxies: unavailable while Ada is in danger, when it refuses with the shared
 * cue. Unlike Travel here, towing never refuses it.
 */
export function galaxiesAvailable(inDanger: boolean): boolean {
  return !inDanger;
}

const LEFT_ACTIONS = ["cheats", "map", "quests", "ship"] as const;
const IN_FLIGHT_ACTIONS: readonly PauseAction[] = ["map", "quests", "ship"];

/**
 * The right column, top to bottom: Achievements, Settings, Back to title, then the primary Resume
 * and Close, of which each context shows one (pauseActionShown).
 */
const PAUSE_RIGHT_ACTIONS: readonly PauseAction[] = [
  "achievements",
  "settings",
  "backToTitle",
  "resume",
  "close",
];

/** The card's two equal columns: the game destinations on the left, the fixed list on the right. */
export type PauseColumn = "left" | "right";

export function pauseColumn(id: PauseAction): PauseColumn {
  return PAUSE_RIGHT_ACTIONS.includes(id) ? "right" : "left";
}

/**
 * Every action in DOM and keyboard order: down the left column, the game destinations sorted by
 * label, then down the fixed right column (PAUSE_RIGHT_ACTIONS). Back to title stays available in
 * danger; Map still opens, where Travel here and Galaxies are unavailable instead.
 */
export function pauseActions(
  labels: Readonly<Record<(typeof LEFT_ACTIONS)[number], string>>,
): readonly PauseActionView[] {
  const left = [...LEFT_ACTIONS].sort((a, b) => labels[a].localeCompare(labels[b]));
  return [...left, ...PAUSE_RIGHT_ACTIONS].map((id) => ({
    available: true,
    id,
    role: id === "resume" || id === "close" ? "primary" : "secondary",
  }));
}

/** Map, Quests, Ship and Resume show in flight, Close outside it, Back to title outside Start. */
export function pauseActionShown(context: PauseContext, id: PauseAction): boolean {
  if (id === "resume" || IN_FLIGHT_ACTIONS.includes(id)) {
    return context === "pause";
  }
  if (id === "close") {
    return context !== "pause";
  }
  return id !== "backToTitle" || context !== "start";
}

// The Map card says no destinations are mapped yet until a place is discovered.
export function mapShowsEmpty(places: readonly unknown[]): boolean {
  return places.length === 0;
}

// Both pointer modes keep Pause visible during gameplay when no card covers it.
export function pauseButtonShown(_coarse: boolean, pausable: boolean, cardOpen: boolean): boolean {
  return pausable && !cardOpen;
}

// What Escape does once no card is left to close: pause where the card opens, Settings where its
// own button shows (the start screen), otherwise nothing.
export function escapeTarget(
  pausable: boolean,
  settingsButton: boolean,
): "none" | "pause" | "settings" {
  if (pausable) {
    return "pause";
  }
  return settingsButton ? "settings" : "none";
}
