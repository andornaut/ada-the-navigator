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

const IN_FLIGHT_ACTIONS: readonly PauseAction[] = ["map", "quests", "ship"];

// Pause's two equal columns and the Menu's one column, each a fixed list from top to bottom
// (art/layout.md "Cards"); each context shows its own actions (pauseActionShown).
const PAUSE_COLUMNS: readonly (readonly PauseAction[])[] = [
  ["cheats", "map", "quests", "ship"],
  ["achievements", "settings", "backToTitle", "resume", "close"],
];
const MENU_COLUMNS: readonly (readonly PauseAction[])[] = [
  ["achievements", "cheats", "settings", "backToTitle", "close"],
];

/**
 * Every action, in Pause's column order. Back to title stays available in danger; Map still
 * opens, where Travel here and Galaxies are unavailable instead.
 */
export function pauseActions(): readonly PauseActionView[] {
  return PAUSE_COLUMNS.flat().map((id) => ({
    available: true,
    id,
    role: id === "resume" || id === "close" ? "primary" : "secondary",
  }));
}

/**
 * The context's shown actions by column, each top to bottom, in DOM and keyboard order: Pause's
 * two equal columns, or the Menu's one column.
 */
export function pauseColumns(context: PauseContext): readonly (readonly PauseAction[])[] {
  return (context === "pause" ? PAUSE_COLUMNS : MENU_COLUMNS).map((column) =>
    column.filter((id) => pauseActionShown(context, id)),
  );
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
