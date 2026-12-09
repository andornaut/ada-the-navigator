import { clamp, clampFromMinimum } from "@andornaut/game-kit/runtime/numbers";
import type { EdgeBox, Rect, Size } from "@andornaut/game-kit/runtime/rect";
import { hudRect, NO_INSETS, playView } from "@andornaut/game-kit/runtime/view/playView";

import { STORY_BACKGROUND, STORY_PANEL } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { HUD_AREA, PLAY_AREA, STORY_SKIP } from "./core/index.ts";
export { STORY_BACKGROUND, STORY_PANEL } from "../../data/layout.ts";

export const STORY_CHOICE_QUEST_ICON_SIZE = 16;

/**
 * A background's subject box on its canvas, logical px (art/storybook.md): the rows its key objects
 * span, and the columns when Art gives them.
 */
export interface SubjectBand {
  readonly bottom: number;
  readonly left?: number;
  readonly right?: number;
  readonly top: number;
}

/** A story scene for the camera: its canvas size and its subject box, if any. */
export interface StoryScene {
  readonly canvas: Size;
  readonly subject: SubjectBand | null;
}

/** A column of the panel: its left edge and width in the logical view. */
export interface StoryColumn {
  readonly width: number;
  readonly x: number;
}

/** The panel's rect across and its bottom, its columns and its rule, in the logical view. */
export interface StoryPanelLayout {
  readonly bottom: number;
  readonly choice: StoryColumn;
  readonly panel: StoryColumn;
  readonly rule: number;
  readonly text: StoryColumn;
}

/** The choice column's width for an inner width: its share of the rest past the gap, clamped. */
export function storyChoiceWidth(inner: number): number {
  const { choiceColumn, columnGap } = STORY_PANEL;
  return Math.min(
    choiceColumn.max,
    Math.max(choiceColumn.min, choiceColumn.share * (inner - columnGap)),
  );
}

/**
 * The bottom spread's panel and its columns for a logical view and its logical safe insets, as the
 * storybook draws it (art/layout.md "Storybook page"): each side at the greater of its centred
 * gutter round the 720 game width and its safe inset, the bottom on the bottom inset. The copy
 * starts the padding inside the game area's left edge; the choice column ends at Skip's right
 * edge, on the HUD rect's right edge (a story page shows the Menu disc, not Settings), or as far
 * inside the panel's right edge as the copy starts inside its left, where that is further in.
 */
export function storyPanelLayout(insets: EdgeBox, view: Size): StoryPanelLayout {
  const { columnGap, padding, rule } = STORY_PANEL;
  const gutter = (view.width - SCREEN.width) / 2;
  const left = Math.max(gutter, insets.left);
  const right = Math.max(gutter, insets.right);
  const hud = hudRect(HUD_AREA, insets, view);
  const textInset = padding + playView(PLAY_AREA, NO_INSETS, view).x - gutter;
  const action = Math.max(
    view.width - hud.x - hud.width + STORY_SKIP.right.corner,
    right + textInset,
  );
  const x = left + textInset;
  const inner = view.width - action - x;
  const choiceWidth = storyChoiceWidth(inner);
  const text = { width: inner - columnGap - choiceWidth, x };
  return {
    bottom: view.height - insets.bottom,
    choice: { width: choiceWidth, x: text.x + text.width + columnGap },
    panel: { width: view.width - left - right, x: left },
    rule: text.x + text.width + (columnGap - rule.width) / 2,
    text,
  };
}

/**
 * The panel's top for its content height: at least half the view tall, growing upward to the top
 * cap, `top` below the HUD rect's top (STORY_PANEL_TOP, or STORY_ROOM_PANEL_TOP on Ada's room page).
 */
export function storyPanelTop(insets: EdgeBox, view: Size, height: number, top: number): number {
  const bottom = view.height - insets.bottom;
  const cap = Math.max(hudRect(HUD_AREA, insets, view).y + top, insets.top);
  return Math.max(cap, bottom - clampFromMinimum(height, bottom - cap, view.height / 2));
}

/** A canvas's cover scale: never below 1, and enough to cover the view. */
export function storyBackgroundScale(view: Size, canvas: Size = STORY_BACKGROUND): number {
  return Math.max(1, view.width / canvas.width, view.height / canvas.height);
}

// The offset that puts `centre` at `target`, kept within the overhang so the canvas still covers.
const framed = (centre: number, length: number, target: number, view: number): number =>
  clamp(view - length, 0, target - centre);

/**
 * The story camera: the canvas's rect in the logical view. The canvas is cover-scaled and its
 * subject box centred in the visible strip, the view above `stripTop` (the run's tallest panel
 * top on that background) or the whole view without a panel, each axis clamped to the canvas's
 * overhang so it still covers. A subject without columns centres the canvas across; a scene
 * without a subject centres it both ways.
 */
export function storyCamera(view: Size, stripTop: number | null, scene: StoryScene): Rect {
  const { canvas, subject } = scene;
  const scale = storyBackgroundScale(view, canvas);
  const width = canvas.width * scale;
  const height = canvas.height * scale;
  const across =
    subject?.left === undefined || subject.right === undefined
      ? canvas.width / 2
      : (subject.left + subject.right) / 2;
  const down = subject ? (subject.top + subject.bottom) / 2 : canvas.height / 2;
  const strip = subject ? (stripTop ?? view.height) : view.height;
  return {
    height,
    width,
    x: framed(scale * across, width, view.width / 2, view.width),
    y: framed(scale * down, height, strip / 2, view.height),
  };
}

/**
 * Cover the Earth art window with an existing backdrop, keeping its canonical game-area centre:
 * a rect in world logical px for a camera that scales the world by `zoom` about that centre, so
 * the image draws at no less than its own size on screen.
 */
export function storyBackdropRect(view: Size, image: Size, zoom = 1): Rect {
  const area = playView(PLAY_AREA, NO_INSETS, view);
  const across = area.x + SCREEN.width / 2;
  const down = area.y + SCREEN.height / 2;
  const horizontal = 2 * Math.max(across, view.width - across);
  const vertical = 2 * Math.max(down, view.height - down);
  const scale = Math.max(1, horizontal / image.width, vertical / image.height) / zoom;
  const width = image.width * scale;
  const height = image.height * scale;
  return { height, width, x: SCREEN.width / 2 - width / 2, y: SCREEN.height / 2 - height / 2 };
}
