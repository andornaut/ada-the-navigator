import type { Rect } from "@andornaut/game-kit/runtime/rect";

import { SAFE_MARGIN, STORY_BACKGROUND, STORY_PANEL } from "../../data/layout.ts";
import { SCREEN } from "../../data/screen.ts";
import { type Insets, playView, safeRect, type Size } from "./core/index.ts";
export { STORY_BACKGROUND, STORY_PANEL } from "../../data/layout.ts";

export const STORY_CHOICE_GAP = 16;
export const STORY_CHOICE_QUEST_ICON_SIZE = 16;
export const STORY_TOPIC_PREVIOUS_MIN = 96;
export const STORY_TOPIC_PREVIOUS_SHARE = 0.38;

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

/** The panel and its columns for a logical view and its logical safe insets. */
export function storyPanelLayout(insets: Insets, view: Size): StoryPanelLayout {
  const available = safeRect(insets, SAFE_MARGIN.page, view);
  const width = Math.min(available.width, SCREEN.width);
  const x = available.x + (available.width - width) / 2;
  const { columnGap, padding, rule } = STORY_PANEL;
  const inner = width - 2 * padding;
  const choiceWidth = storyChoiceWidth(inner);
  const text = { width: inner - columnGap - choiceWidth, x: x + padding };
  return {
    bottom: available.y + available.height,
    choice: { width: choiceWidth, x: text.x + text.width + columnGap },
    panel: { width, x },
    rule: text.x + text.width + (columnGap - rule.width) / 2,
    text,
  };
}

/** A canvas's cover scale: never below 1, and enough to cover the view. */
export function storyBackgroundScale(view: Size, canvas: Size = STORY_BACKGROUND): number {
  return Math.max(1, view.width / canvas.width, view.height / canvas.height);
}

// The offset that puts `centre` at `target`, kept within the overhang so the canvas still covers.
const framed = (centre: number, length: number, target: number, view: number): number =>
  Math.min(0, Math.max(view - length, target - centre));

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

/** Cover the Earth art window with an existing backdrop, keeping its canonical game-area centre. */
export function storyBackdropRect(view: Size, image: Size): Rect {
  const area = playView(view);
  const across = area.x + SCREEN.width / 2;
  const down = area.y + SCREEN.height / 2;
  const horizontal = 2 * Math.max(across, view.width - across);
  const vertical = 2 * Math.max(down, view.height - down);
  const scale = Math.max(1, horizontal / image.width, vertical / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { height, width, x: SCREEN.width / 2 - width / 2, y: SCREEN.height / 2 - height / 2 };
}
