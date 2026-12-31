import { MODAL_CONTENT } from "@andornaut/game-kit/runtime/modalLayout";
import type { Rect } from "@andornaut/game-kit/runtime/rect";
import {
  DIVIDER_CLEARANCE,
  dividerBandSize,
} from "@andornaut/game-kit/runtime/ui/controlPresentation";
import { HIT_RULE } from "@andornaut/game-kit/runtime/ui/hitAreas";
import {
  BUTTON_GAP,
  SMALL_BUTTON_GAP,
  STACK_BUTTON_GAP,
} from "@andornaut/game-kit/runtime/ui/spacing";
import { TOUCH_KNOB_FRAME, TOUCH_RING_FRAME } from "@andornaut/game-kit/runtime/ui/touchChrome";

import { SCREEN } from "./screen.ts";
import { COLOURS, UNLISTED_COLOURS } from "./uiColours.ts";

// The in-game interface's authored layout, in logical px of the 720x360 base view unless stated
// (art/layout.md). src/ui/layout derives positions, rects and measured sizes from these values and
// re-exports them under the same names.

// Above every page layer and the modal layer (modal.test.ts "modal stacking").
export const LOADING_LAYER = 40;

// tokens (src/ui/layout/core/tokens.ts)

export const SPACING = {
  // Between columns that are not buttons.
  columnGap: 8,
  // Between card groups and row parts.
  gap: 8,
  // From an inline icon to its label inside one control or pill.
  markGap: 6,
  // Modals and page content from the view edge.
  pageInset: 16,
  // Inside cards and the story panel, including the 2 frame.
  panelPadding: MODAL_CONTENT.padding,
  // Between rows of one list that are not buttons: item rows, text rows.
  rowGap: 4,
} as const;

// Type roles: size and line box, and weight.
export const TYPE = {
  body: { lineHeight: 20, size: 16, weight: 400 },
  // The HUD weapon counts and the course clock's best time only, the one role below 16 (art/layout.md "Type roles").
  count: { lineHeight: 14, size: 12, weight: 700 },
  heading: { lineHeight: 28, size: 24, weight: 700 },
  label: { lineHeight: 20, size: 16, weight: 700 },
  // The storybook text column.
  story: { lineHeight: 26, size: 18, weight: 400 },
} as const;

// The FPS readout's type, in device CSS px: the Game Kit readout's label role and font.
export const FPS_READOUT = {
  fontFamily: "ui-monospace, monospace",
  label: { lineHeight: 16, size: 12, weight: 400 },
} as const;

// controls (src/ui/layout/core/controls.ts)

// Standard actions: 48 high, a 44 face between a 2 top edge and a 2 lip; pressed, the face sinks
// 2 and covers the lip. Content insets 16 across and 11 down from the face, so a wrapped label
// grows the face by one 22 px line box per line. Compact faces (row
// actions and pills) are the native 28 high nine-slice frame; the compact Install action is 72
// wide, or its label plus compactInset on each side when that is wider.
export const TEXT_BUTTON = {
  compactHeight: 28,
  compactInset: 8,
  compactWidth: 72,
  height: 48,
  inset: 16,
  label: { lineHeight: 22, size: 18, weight: TYPE.label.weight },
  lipHeight: 2,
  pressedSink: 2,
  // The frame's rows above the face: a face row and the 1 px highlight line.
  topEdge: 2,
  verticalInset: 11,
} as const;

// Settings and install-step control rows: one control 48 high (growing to its text plus a row
// gap above and below), a 16 icon, a gap, the label, a gap, then the action at the right end.
export const CONTROL_ROW = {
  gap: SPACING.gap,
  height: HIT_RULE.minTarget,
  icon: 16,
  switch: { height: 16, width: 32 },
  textInset: SPACING.rowGap,
} as const;

// A control's icon inline after its name in player text (art/settings-icons.md "Inline
// controls"): 16 square, its left edge 4 after the name's last glyph, centred on the 20 line box
// that TYPE.body and TYPE.label share.
export const INLINE_CONTROL = {
  gap: 4,
  icon: 16,
  inset: (TYPE.body.lineHeight - 16) / 2,
} as const;

// The button sheets' nine-slice margins (left, top, right, bottom), as the UI manifest gives them.
export const BUTTON_SLICE = { bottom: 4, left: 2, right: 2, top: 4 } as const;

// The card frame's nine-slice edge (ui-settings-card).
export const CARD_SLICE = 2;

// A 1 px drawn line: the route map's inset rules and the galaxy preview's frame.
export const FRAME_LINE = 1;

// The ink alpha of every translucent overlay panel: the conversation box and notices, the status
// and shield pills, the shield track and the Local Map header.
export const PANEL_ALPHA = 0.65;

// Art's focus ring outside the drawn face in every state: a 1 ink fringe, a 2 cream band, then
// ink out to the 4 outset.
export const FOCUS_RING = {
  band: 2,
  fringe: 1,
  outset: 4,
} as const;

// Price pills and the HUD Stardust pill: compact height, radius 4, 8 side padding; the count is a
// label.
export const PILL = {
  height: TEXT_BUTTON.compactHeight,
  padding: 8,
  radius: 4,
  text: TYPE.label,
} as const;

// cardFrame (src/ui/layout/core/cardFrame.ts)

// The modal card's frame and header (art/layout.md "Modals"), as Chibi's
// src/ui/layout/core/cardFrame.ts, in logical px.
export const CARD_CONTENT = {
  closeInset: 6,
  closeSize: 24,
  // The frame's nine-slice edge, counted inside the padding; a title's top gap is measured inside
  // it.
  frameBorder: CARD_SLICE,
  gap: SPACING.gap,
  lineHeight: TYPE.body.lineHeight,
  padding: MODAL_CONTENT.padding,
  rowGap: SPACING.rowGap,
} as const;

// The close X's face, closeInset in from the card's top and right edges (x measured in from the
// right edge), and its press area: hitAround(face), which may extend past the card.
export const CARD_CLOSE_ART: Rect = {
  height: CARD_CONTENT.closeSize,
  width: CARD_CONTENT.closeSize,
  x: CARD_CONTENT.closeInset,
  y: CARD_CONTENT.closeInset,
};

// art: Liberation Sans's vertical metrics in both weights, as fractions of the font size.
export const UI_FONT_FACE = {
  ascent: 1854 / 2048,
  capHeight: 1409 / 2048,
  descent: 434 / 2048,
} as const;

// contentCard (src/ui/layout/core/contentCard.ts)

// A card's scrolling region: it reserves a 6 gap and an 8 track on its right inside the padding,
// the thumb inset 1 in the track, and keeps endPad below its last control at the scroll end. A
// pointer moving further than dragThreshold scrolls and does not activate.
export const SCROLL = {
  dragThreshold: 8,
  endPad: SPACING.panelPadding,
  gap: 6,
  thumbInset: 1,
  track: 8,
} as const;

// shopCard (src/ui/layout/shopCard.ts)

// Glyph sizes inside a well: 20 icons, the 24 upgrade composite, the 32 paint swatch. Each centres
// in the 36 well, at 8, 6 and 2.
const SHOP_GLYPH = { icon: 20, swatch: 32, upgrade: 24 } as const;

const SHOP_WELL = 36;

export const SHOP_ROW = {
  // The icon-shop-check mark beside Owned and In use.
  check: { height: 8, width: 12 },
  // The item grid is a control grid of button rows: columns BUTTON_GAP apart, and the rows of
  // one column (and the job board's rows) STACK_BUTTON_GAP apart.
  columnGap: BUTTON_GAP,
  glyph: SHOP_GLYPH,
  height: TEXT_BUTTON.height,
  inset: SPACING.gap,
  markGap: SPACING.markGap,
  // The name, or the name over its level line, on body line boxes.
  nameGap: SPACING.gap,
  nameLine: TYPE.body.lineHeight,
  // The paint heading: a 20 icon, a mark gap and a label, on a 20 line, a gap above the paint rows.
  paintHeading: { gap: SPACING.gap, icon: 20, line: TYPE.label.lineHeight },
  // Price pills use the standard pill with a 16 px slot for the Stardust glyph.
  pill: { icon: 16, pill: PILL },
  rowGap: STACK_BUTTON_GAP,
  // The weapon upgrade composite: the 20 weapon glyph at (0, 4), the 12 badge at (12, 0).
  upgrade: { badge: 12, badgeX: 12, weaponY: 4 },
  well: SHOP_WELL,
  // The well's ink edge; its four corner pixels are clear.
  wellEdge: 2,
} as const;

// The buy confirm: a 56 well with the glyph at 2x by nearest neighbour (40, or 48 for the upgrade
// composite) and the swatch at 48, centred; the price as a heading with the 20 Stardust icon.
export const CONFIRM_ITEM = {
  glyphScale: 2,
  price: { icon: 20, markGap: SPACING.markGap, text: TYPE.heading },
  swatch: 48,
  well: 56,
} as const;

// The balance: the 20 Stardust icon, a mark gap and the amount as a label, on a 20 line.
export const BALANCE = { icon: 20, line: TYPE.label.lineHeight, markGap: SPACING.markGap } as const;

// itemNotice (src/ui/layout/itemNotice.ts)

// The item notice's chip (art/layout.md "Item notice"), in logical px from the HUD rect's top-left
// corner: 24 high, its top HUD rect top + 32.5 (2 below the status pill), opaque ink
// with a 1 rim inside the edge, holding the 20 icon PILL.padding in, a mark gap, then the label
// and PILL.padding. It centres across on where its gain lands, clamped between the pill's left
// edge and SPACING.pageInset left of the leftmost weapon target.
export const ITEM_NOTICE = {
  /** The appear's start offset: out from under the pill. */
  appearDrop: -8,
  /** The fly's control point lies this far below its start. */
  flyDip: 6,
  height: 24,
  icon: 20,
  markGap: SPACING.markGap,
  padding: PILL.padding,
  radius: PILL.radius,
  rim: 1,
  /** A holodisk's notice rises this far as it fades in place. */
  rise: 4,
  /** The collapsed square round the icon. */
  square: 24,
  top: 32.5,
} as const;

// playView (src/ui/layout/core/playView.ts)

// HUD controls' safe-rect margin, and the gap between HUD buttons.
export const CONTROL_EDGE = 8;

// The HUD edge: from the game area's top and side edges to the drawn art (never a press area) of
// the outermost element on each top corner, the same on both sides and the top, as in Chibi.
export const HUD_EDGE = 12;

// Margins of the safe rects: the bare safe edge (the shield bar and the sticks' bottom); HUD
// controls; modals and page content.
export const SAFE_MARGIN = { edge: 0, hud: CONTROL_EDGE, page: SPACING.pageInset } as const;

// The pause button on the HUD rect's top-left corner: the 35 frame, its 33 disc drawn 1 inside it
// on the corner, in the press area hitAround(frame) (52.5). Relative to the corner.
export const PAUSE_ART: Rect = { height: 35, width: 35, x: -1, y: -1 };

// The HUD's disc buttons (the weapons, and the start screen's Settings), Chibi's SKILL_BUTTON: a
// 48 target that is the press area, a 33 disc centred in it with a 1 ink edge in every state,
// and a 20 glyph centred on the disc. The discs are small buttons, so neighbouring discs sit
// SMALL_BUTTON_GAP apart: targets gap (9) apart, a 57 pitch.
const HUD_DISC = 33;

const HUD_TARGET = HIT_RULE.minTarget;

export const HUD_BUTTON = {
  annulus: 4,
  disc: HUD_DISC,
  edge: 1,
  gap: SMALL_BUTTON_GAP - (HUD_TARGET - HUD_DISC),
  glyph: 20,
  target: HUD_TARGET,
} as const;

// The weapon count pill (art/layout.md "Weapon count pill"): a pill under each
// non-Laser disc, height high with radius corners and padding at each end around the count in
// TYPE.count, centred on the disc, its top `top` below the target's top, 3.5 below the disc;
// the conversation box's top sits clearance below its bottom.
export const HUD_AMMO_COUNT = { clearance: 5, height: 14, padding: 4, radius: 4, top: 44 } as const;

// A weapon disc's level marks: level 2 to 4's pips, or the final level's star. Pip centres
// sit on the lower annulus stroke's centre, derived from the canonical disc and annulus.
// The star sits `rise` above that line, clear of the ammo count.
export const HUD_WEAPON_LEVEL = {
  below: (HUD_BUTTON.disc - HUD_BUTTON.annulus) / 2,
  halo: { blur: 2, spread: 1 },
  outline: 1,
  pip: { outline: 1, pitch: 7, size: 4 },
  star: { ink: 6.5, outline: 1, radius: 5, rise: 1.1 },
} as const;

// A compact icon keeps its 20 px slot while leaving room for the level marks below the glyph. The
// star's box drops `drop` below the pips' bottom, so it covers little of the glyph.
export const COMPACT_LEVEL_PIPS = {
  glyph: 16,
  outline: 1,
  pitch: 5,
  size: 3,
  slot: 20,
  star: { drop: 2, ink: 5.25, outline: 1, radius: 4 },
} as const;

// Where a disc and a glyph sit inside their target.
export const HUD_BUTTON_INSET = {
  disc: (HUD_BUTTON.target - HUD_BUTTON.disc) / 2,
  glyph: (HUD_BUTTON.target - HUD_BUTTON.glyph) / 2,
} as const;

// The HUD button row, from the HUD rect's top-right corner: its targets reach the disc inset past
// the corner, so the outermost disc's drawn edge and every disc's drawn top sit on the rect, and
// each disc centres on the row's centre line, the pause disc's centre. bottom is the targets'.
export const HUD_ROW = {
  bottom: HUD_BUTTON.target - HUD_BUTTON_INSET.disc,
  centre: HUD_BUTTON.disc / 2,
  reach: HUD_BUTTON_INSET.disc,
} as const;

// Storybook Skip: the standard-height action starts inside the HUD rect. While Settings shows it ends
// SMALL_BUTTON_GAP left of its disc, whose drawn right edge is on the HUD rect's top-right corner;
// otherwise Skip's drawn right edge is on that corner. Offsets from that corner.
export const STORY_SKIP = {
  right: { besideSettings: HUD_BUTTON.disc + SMALL_BUTTON_GAP, corner: 0 },
  top: Math.max(0, HUD_ROW.centre - TEXT_BUTTON.height / 2),
} as const;

// The storybook panel's highest top: the HUD row's bottom plus a gap, from the HUD rect's top, so
// the panel never runs under Skip or the settings button.
export const STORY_PANEL_TOP =
  Math.max(HUD_ROW.bottom, STORY_SKIP.top + TEXT_BUTTON.height) + SPACING.gap;

// TYPE.label's advance, in font units, for each character a count holds (Liberation Sans Bold,
// 2048 units per em): its digits are tabular, every one 1139, as is k; m is 1821 and the point 569.
export const COUNT_ADVANCE = { ".": 569, digit: 1139, k: 1139, m: 1821, "×": 1196 } as const;

export const COUNT_EM = TYPE.label.size / 2048;

// From the status pill's bottom edge to a +N tick's line box top.
const TICK_GAP = 3;

// The status pill's authored parts (src/ui/layout/core/playView.ts STATUS_PILL adds its x): PILL's
// height and radius, padded `padding` at each end, tighter than PILL.padding; each count iconGap
// from its icon, each divider dividerGap from its neighbours.
export const STATUS_PILL_LAYOUT = {
  cargoIcon: 20,
  divider: { height: 16, width: 1 },
  dividerGap: DIVIDER_CLEARANCE,
  iconGap: SPACING.rowGap,
  // The narrowest slot: one digit, so "0" keeps its icon and gap.
  minCount: COUNT_ADVANCE.digit * COUNT_EM,
  // Whole ore paid per shield-recharge HUD debit tick.
  ore: { oreSpendBatch: 10 },
  padding: 6,
  pill: PILL,
  stardustIcon: 20,
  tick: {
    gap: TICK_GAP,
    outline: 1,
    rise: 4,
    // From the count's line box top: the count's line, the pill's padding below it and the gap.
    top: (PILL.height + TYPE.label.lineHeight) / 2 + TICK_GAP,
  },
  xAlone: 0,
  y: HUD_ROW.centre - PILL.height / 2,
} as const;

// The bottom controls line (playView.ts controlsBottom): this far above the view's bottom, inside
// the bottom safe inset. The shield pill sits on the HUD rect's bottom edge instead.
export const CONTROLS_BOTTOM = 40;

// The least gap from each stick's drawn ring and the shield pill to the game
// area's edge (art/layout.md "Stick area margin"). Here rather than touchControls.ts, which
// imports this module, so the shield pill can read it.
export const STICK_AREA_MARGIN = 8;

// The shield pill (art/layout.md "Shield pill"): one PILL at the bottom centre holding the 20
// shield icon, an icon gap and the bar, whose length follows Shield level (SHIELD_BARS), by 12
// (a 1 rim, 1 ink, then the fill area 4 shorter by 8 at inset 2). Its padding is measured to
// drawn pixels: the icon's drawn pixels span x 3 to 17 in its 20 box, so padding.left 5 and
// iconGap 3 leave 8 and 6 to them, and padding.right 8 follows the bar; the pill is the bar plus
// 36 wide. It centres across on the HUD rect (the view's centre, as the rect mirrors), so a longer
// bar grows both ways; its drawn bottom sits on the HUD rect's bottom edge, HUD_EDGE above the
// game area's bottom as the pause disc's drawn top sits HUD_EDGE below its top, on touch and
// desktop.
export const SHIELD_BARS = [120, 180, 240, 300, 360] as const;

export const SHIELD_PILL = {
  bar: { height: 12, inset: 2, rim: 1 },
  bars: SHIELD_BARS,
  // The thin timer fill spans the main border's outer edges. gap is the equal dark-background
  // padding around the main border and between its bottom and the timer fill.
  delayStrip: { edge: 1, gap: 1, height: 1 },
  // The leading edge inside the fill's right end while the shield regenerates.
  edge: 2,
  icon: HUD_BUTTON.glyph,
  iconGap: 3,
  // Below this share of capacity the shield is low.
  low: 0.25,
  padding: { left: 5, right: 8 },
  pill: PILL,
} as const;

// conversationBox (src/ui/layout/conversationBox.ts)

const CONVERSATION_PORTRAIT_SLOT = 48;

const CONVERSATION_FRAME_EDGE = 2;

const CONVERSATION_FRAME = CONVERSATION_PORTRAIT_SLOT + 2 * CONVERSATION_FRAME_EDGE;

const CONVERSATION_PADDING = 4;

const CONVERSATION_TAB = {
  edge: 1,
  height: 20,
  inset: SPACING.gap,
  overhang: 10,
  radius: 2,
};

export const CONVERSATION_BOX = {
  height: CONVERSATION_FRAME + 2 * CONVERSATION_PADDING,
  // At most this many wrapped lines; the text never shrinks.
  lines: 2,
  maxWidth: 480,
  // The name tab's label, a mark gap inside each side of the tab.
  name: TYPE.label,
  // Notices: no portrait or tab, their lines centred a gap inside each side.
  noticeInset: SPACING.gap,
  padding: CONVERSATION_PADDING,
  // The ink panel, translucent so space shows through; text, tab and portrait stay opaque.
  panel: { alpha: PANEL_ALPHA, ink: COLOURS.ink },
  // A 22 compact frame at 2x, centred in the navy slot inside the 2 ink frame edge.
  portrait: {
    art: 44,
    edge: CONVERSATION_FRAME_EDGE,
    face: COLOURS.navy,
    frame: CONVERSATION_FRAME,
    slot: CONVERSATION_PORTRAIT_SLOT,
  },
  // Ada's ship pivots on the play view's centre; its highest drawn hull point across the 64
  // headings (heading 8) is this far above the pivot.
  ship: { hullRise: 12.48 },
  // Space kept clear between the box's bottom and the top of Ada's ship.
  shipClearance: 24,
  tab: { ...CONVERSATION_TAB, labelInset: SPACING.markGap },
  text: TYPE.body,
  // The text column's gap from the portrait frame and from the panel's far edge.
  textGap: SPACING.gap,
  // From the HUD rect's top: the weapon count pills' bottom (the targets reach HUD_ROW.reach above
  // the rect) plus HUD_AMMO_COUNT.clearance, + 55.5. The tab, overhang above it, clears the status
  // pill and its +N tick, and starts clear of every weapon column across (art/layout.md "Tab
  // clearance").
  top: -HUD_ROW.reach + HUD_AMMO_COUNT.top + HUD_AMMO_COUNT.height + HUD_AMMO_COUNT.clearance,
} as const;

// The new friend in a project's details (art/projects.md "New friend"): the conversation box's
// portrait, with the friend's name and line beside it. A project row's face is the same at 1x,
// after the well.
export const PROJECT_FRIEND = {
  portrait: CONVERSATION_BOX.portrait,
  row: { art: 22, nameGap: 12, unfundedBrightness: 0.62 },
  textGap: 12,
} as const;

// storyPage (src/ui/layout/storyPage.ts)

// The storybook page panel (art/layout.md "Storybook page"), in logical px: a light spread with a
// text column and a choice column side by side, the available rect's width up to maxWidth,
// centred, its bottom on the available rect's bottom, panel padding inside, no dim. It is only as
// tall as its page needs, up to its top cap; past that only the text column scrolls. The column
// gap holds a 1 rule in the card rim, 12 from each column. The choice column is as wide as its
// actions, at most half the inner width less the gap (dialogueChoiceWidth); the text column takes
// the rest. A portrait is the 32 storybook frame at 2x in a 68 frame.
export const STORY_PANEL = {
  columnGap: dividerBandSize(FRAME_LINE),
  maxWidth: 760,
  padding: SPACING.panelPadding,
  pageControls: ["previous", "next"],
  portrait: { frame: 68, image: 64, inset: 2 },
  rule: { colour: COLOURS.cardRim, width: FRAME_LINE },
} as const;

// A storybook background's canvas in logical px (art/storybook.md), centred across the view and
// scaled by max(1, viewW / width, viewH / height) so it always covers.
export const STORY_BACKGROUND = { height: 540, width: 960 } as const;

// startScreen (src/ui/layout/startScreen.ts)

const START_CENTRE = SCREEN.width / 2;

const START_BUTTON_WIDTH = 192;

const START_WORDMARK = { height: 102, width: 270 } as const;

const START_WORDMARK_TOP = SPACING.pageInset;

// Keep the actions below the ship and reserve a body line for the status note.
const START_ACTIONS_TOP =
  SCREEN.height -
  TEXT_BUTTON.height -
  SPACING.gap -
  TYPE.body.lineHeight -
  SPACING.pageInset -
  SPACING.rowGap;

export const START_SCREEN = {
  actions: {
    height: TEXT_BUTTON.height,
    // Restart left and Continue right of the centre, BUTTON_GAP apart; Start alone on the centre.
    left: {
      continue: START_CENTRE + BUTTON_GAP / 2,
      restart: START_CENTRE - START_BUTTON_WIDTH - BUTTON_GAP / 2,
      start: START_CENTRE - START_BUTTON_WIDTH / 2,
    },
    top: START_ACTIONS_TOP,
    width: START_BUTTON_WIDTH,
  },
  // One body line box, a gap below the action row, centred on the game area.
  note: {
    centre: START_CENTRE,
    height: TYPE.body.lineHeight,
    top: START_ACTIONS_TOP + TEXT_BUTTON.height + SPACING.gap,
  },
  // The selected paint's ship-52, its 96 frame drawn 280 square on this centre; its speed jets
  // draw behind it at the same scale.
  ship: { centre: { x: START_CENTRE, y: SCREEN.height / 2 }, frame: 96, size: 280 },
  wordmark: {
    ...START_WORDMARK,
    left: START_CENTRE - START_WORDMARK.width / 2,
    top: START_WORDMARK_TOP,
  },
} as const;

// touchControls (src/ui/layout/touchControls.ts)

// The touch chrome's frames (src/ui/touchChrome.ts), the Kit's: the ring and Use frame, the knob.
export const TOUCH_CHROME_FRAME = TOUCH_RING_FRAME;
export { TOUCH_KNOB_FRAME };

// The UI manifest sheet each kind reads its frames, tags and timing from. Both rings use the
// move hint's frames; the aim ring omits the chevrons.
export const TOUCH_CHROME_SHEETS = {
  aim: "ui-move-hint",
  knob: "ui-move-knob",
  move: "ui-move-hint",
} as const;

export type TouchChromeKind = keyof typeof TOUCH_CHROME_SHEETS;

// The on-screen joysticks (art/layout.md "HUD and overlays", Sticks), in logical canvas px: 75
// frames, each ring's drawn edge side in from the screen's outer left (move) or right (aim)
// edge and bottom (50) above the screen's bottom, ignoring safe insets, moved inward only as far
// as needed to stay STICK_AREA_MARGIN inside the game area. Move input reaches full speed
// moveReach from the touch-down point, past a moveDeadZone, where the move stick's speed line
// stops.
export const TOUCH_STICK = {
  bottom: 50,
  frame: TOUCH_CHROME_FRAME,
  moveDeadZone: 2.4,
  moveReach: 65,
  side: 80,
} as const;

// Art draws each ring 1 inside its frame, so a frame's centre pixel is this far from the drawn
// edge on each side.
export const STICK_DRAWN_HALF = (TOUCH_STICK.frame - 1) / 2 - 1;

// The Use disc (art/layout.md "HUD and overlays", Use), Chibi's touch Use button: a 75 frame
// whose centre is equally left of and above the aim ring's rest centre.
// Its press area is a circle of radius TOUCH_CIRCLE_RADIUS (63) plus the 37 hint radius about the
// centre, cut on the line midway to the aim ring's centre, so the aim stick keeps its reach.
export const USE_DISC = {
  frame: TOUCH_CHROME_FRAME,
  fromAim: { x: -80, y: -80 },
  radius: 63 + 37,
} as const;

// Hit feedback uses displayed CSS pixels and milliseconds. Each hit restarts the flash.
// Reduced motion skips both the flash and the camera shake (art/layout.md "Hit flash").
export const HIT_FLASH = {
  colour: COLOURS.refusalRed,
  duration: 360,
  fadeExponent: 1.2,
  peak: 195,
  poses: [
    { inset: 0, ms: 0, x: 0, y: 0 },
    { inset: 0, ms: 36, x: 0, y: 0 },
    { inset: 2, ms: 62, x: 2, y: -1 },
    { inset: 2, ms: 88, x: -2, y: 1 },
    { inset: 2, ms: 114, x: 1, y: 2 },
    { inset: 1, ms: 140, x: -1, y: -1 },
    { inset: 0, ms: 166, x: 0, y: 0 },
  ],
  width: 6,
} as const;
export const HIT_SHAKE = { duration: 150, offset: 8 } as const;

// mapScreen (src/ui/map/layout/mapScreen.ts)

/**
 * The local map's HUD row labels' TYPE.label widths, up to the quarter pixel (art/map.md "Quests
 * and Galaxies"): both buttons take the wider plus TEXT_BUTTON.inset each side.
 */
export const MAP_HUD_LABEL_WIDTHS = { galaxies: 66, quests: 54.25 } as const;

export const MAP_PANEL = {
  /** Chip to the text block (SPACING.gap). */
  markGap: SPACING.gap,
  /** SPACING.panelPadding, including the 2 frame. */
  padding: SPACING.panelPadding,
  /** Row to the reason line (SPACING.gap). */
  reasonGap: SPACING.gap,
  /** The panel's row, TEXT_BUTTON.height. */
  row: TEXT_BUTTON.height,
  /** The two 20 lines' top inside the 48 row. */
  textTop: 4,
} as const;

export const MAP_SYMBOL = {
  ada: {
    /** Ink keyline outside the hull: a 3 ink stroke under the fill. */
    keyline: 1.5,
    /** Arrow box, centred on Ada's position. */
    size: 36,
  },
  /** Disc diameter. */
  chip: 28,
  /** Ink edge inside the disc. */
  edge: 1,
  /** Ink glyph mask, centred. */
  glyph: 20,
  /** Press area: hitAround of the chip, HIT_RULE.minTarget. */
  hit: 48,
  objective: {
    /**
     * The indicator's drawing box around the chip centre: across, down, and its top above it; the
     * ink stroke's extent round the triangle, plus 1 each way.
     */
    box: { height: 23, top: 44, width: 18 },
    /** Half the triangle's base width. */
    half: 6,
    /** Ink stroke under the lavender one, and the ink fill over both. */
    ink: 4,
    /** Tip to base: the base sits `tip + length` above the chip centre. */
    length: 18,
    stroke: 2,
    /** Indicator tip above the chip centre. */
    tip: 23,
  },
  /**
   * An offered or active activity's badge on its offering place's chip (map-repeat-badge.svg),
   * always in the upper-left corner.
   */
  repeat: {
    /** The forced-colours arrow: icon-repeat-12's 20 grid at the badge's 0.34. */
    arrow: 6.8,
    offset: { x: -9, y: -9 },
    rim: 1,
    size: 12,
  },
  /** A chip keeps clear 20 from its centre, 2 beyond the focus ring's outer ink at 18. */
  ring: {
    reserve: 20,
  },
} as const;

const QUEST_LINE_CHIP = 28;
const QUEST_LINE_INSET =
  (TEXT_BUTTON.height - TEXT_BUTTON.topEdge - TEXT_BUTTON.lipHeight - QUEST_LINE_CHIP) / 2;

// MAP_SCREEN's authored parts; src/ui/map/layout/mapScreen.ts adds chartRadius, hudRow.
export const MAP_SCREEN_LAYOUT = {
  /** Whirlpool's currents on the Map (art/map.md "Currents"), sizes in logical px. */
  currents: {
    alpha: 0.3,
    /** Each arm's reach back along the flow and to the side. */
    chevron: { back: 3, side: 2.5 },
    /** Chevrons show within this many zoom steps of the closest view. */
    chevronSteps: 1.5,
    /** The lines show from this many zoom steps in from the farthest view. */
    shownSteps: 0.5,
    width: 1,
  },
  /** Movement past this pans and never selects (SCROLL.dragThreshold). */
  dragThreshold: SCROLL.dragThreshold,
  /** Chip radius plus SPACING.gap: symbols keep this far inside the fit region. */
  fitMargin: 22,
  fog: {
    /** Gaussian edge sigma as a share of the reveal's on-screen x radius. */
    feather: 0.16,
    /** Sigma never below this. */
    minFeather: 3,
  },
  header: {
    /** Ink panel alpha, the HUD panel's. */
    alpha: PANEL_ALPHA,
    /** The divider between the name and the percent. */
    divider: { height: 16, width: 1 },
    /** Clearance on either side of both header dividers. */
    dividerGap: DIVIDER_CLEARANCE,
    /** The HUD row: HUD_BUTTON.target. */
    height: HUD_BUTTON.target,
    /** The percent's 20 line box top when the galaxy has no landmarks. */
    labelTop: 14,
    /** The name's 28 line box top. */
    nameTop: 10,
    padding: 8,
    /** Pip diameter. */
    pip: 8,
    /** Pip centre to centre. */
    pipPitch: 11,
    /** An unfilled pip's ring. */
    pipRing: 1,
    /** Pips in the row, one per tenth of the survey, always drawn at full size. */
    pips: 10,
    radius: 4,
    /** The pips to the percent's line box (SPACING.rowGap). */
    stackGap: SPACING.rowGap,
    /** The column's top: (48 - 30) / 2 for the 6 pips, the gap and the 20 line. */
    stackTop: 9,
  },
  /** The opening box is at least this many projected units across and down. */
  minBox: { height: 6000, width: 12000 },
  /** Inward steps from the playable world extent filling the field. */
  minZoomStepsAboveWorldFit: 1,
  /**
   * The shared Quests list's line buttons (art/map.md "Shared Quests"): a chip slot
   * (MAP_SYMBOL.chip) from the face's inset, markGap, then the label on textColumn.
   */
  quests: {
    chip: QUEST_LINE_CHIP,
    inset: QUEST_LINE_INSET,
    markGap: SPACING.markGap,
    textColumn: QUEST_LINE_INSET + QUEST_LINE_CHIP + SPACING.markGap,
  },
  tools: {
    /** Tool targets top to top: HUD_BUTTON.target + HUD_BUTTON.gap, so the small discs keep
     * SMALL_BUTTON_GAP apart. */
    pitch: HUD_BUTTON.target + HUD_BUTTON.gap,
  },
  /** Wheel deltaY px per zoom step. */
  wheelStep: 100,
  /** Steps removed from the closest view. */
  zoomInStepsRemoved: 2,
  /** Additional outward steps from the charting-circle fit. */
  zoomOutStepsAdded: 1,
  /** One zoom step. */
  zoomStep: 1.5,
} as const;

// galaxyMap (src/ui/layout/galaxyMap.ts)

/**
 * The arc the markers sit on (art/layout.md "Marker centres"): the circle through route
 * positions 1 and 6 whose top is `top`, its radius (half chord² + rise²) / (2 rise) about the
 * point that far below the top, and the six centres at equal angles off vertical across it.
 */
export const GALAXY_MAP_ARC_POINTS = {
  first: { x: 96, y: 122 },
  last: { x: 624, y: 122 },
  top: { x: 360, y: 46 },
};

// The route sky (top-centre on the play view's top-centre) and ground (bottom on the view's
// bottom), at 2 image px per logical px; the figures on the ground at their canvas points.
export const GALAXY_MAP_SKY = {
  ground: { height: 120, width: 960 },
  sky: { height: 540, width: 960 },
  // Past the sky, the view shows its top colour.
  top: UNLISTED_COLOURS.galaxyRouteSky,
} as const;

/** The sky and ground's left edge in play-view px: centred on the play view. */
export const GALAXY_MAP_SKY_LEFT = (SCREEN.width - GALAXY_MAP_SKY.sky.width) / 2;

const GALAXY_MAP_CAPTURE = { frame: FRAME_LINE, height: 90, width: 180 } as const;

const GALAXY_MAP_PANEL_PADDING = SPACING.gap;

const GALAXY_MAP_CAPTURE_GAP = 12;

export const GALAXY_MAP_PANEL = {
  capture: { ...GALAXY_MAP_CAPTURE, frameColor: COLOURS.ink },
  // The supporting colour for "Galaxy {number}" and locked text.
  colors: {
    flavor: COLOURS.cream,
    locked: COLOURS.supporting,
    name: COLOURS.white,
    number: COLOURS.supporting,
  },
  height: 112,
  // SPACING.gap with the 2 px frame inside it (art/layout.md "Exceptions").
  padding: GALAXY_MAP_PANEL_PADDING,
  rowGap: SPACING.rowGap,
  text: {
    left:
      GALAXY_MAP_PANEL_PADDING +
      GALAXY_MAP_CAPTURE.width +
      2 * GALAXY_MAP_CAPTURE.frame +
      GALAXY_MAP_CAPTURE_GAP,
    width: 404,
  },
  width: 614,
} as const;

export const GALAXY_MAP_ACTIONS = {
  // The one destination action, a primary centred on the view across. Its width fits its label
  // plus the standard insets, at most the panel's width.
  height: TEXT_BUTTON.height,
} as const;

export const GALAXY_MAP_MOVE = {
  // The unlock's arrival crossfades the panel.
  arrival: { panel: 160 },
  // A reduced-motion unlock: the ship fades out, the markers switch, the ship fades in.
  reduced: { fade: 150 },
  // The unlock: the markers crossfade and their legs draw over 300 ms, a ring pulses in the
  // farthest new marker's hue over 400 ms, then the ship flies to it at 180 px/s, clamped so
  // the whole unlock takes at most 2.4 s (gameplay/rules.md).
  unlock: {
    depart: 0.4,
    fade: 0.3,
    max: 2.4,
    min: 0.8,
    pulse: { alpha: 0.8, from: 13, to: 26, width: 2 },
    speed: 180,
  },
} as const;

// GALAXY_MAP's authored parts; src/ui/layout/galaxyMap.ts adds centres.
export const GALAXY_MAP_LAYOUT = {
  colors: { cream: COLOURS.cream, grey: COLOURS.supporting, ink: COLOURS.ink },
  // Each name on an ink pill: 20 high, the label plus 8 wide, its top 20 below the centre.
  label: { alpha: 0.85, height: 20, lockedInkLift: 4.4, padding: 4, radius: 4, top: 20 },
  // A radius 12 disc with a 1.5 ink edge over an ink backing disc, radius 15 at 0.85.
  marker: {
    backing: { alpha: 0.85, radius: 15 },
    disc: 12,
    edge: 1.5,
  },
  // The arc stops 15 from each marker centre and takes the destination's open or locked style.
  path: {
    locked: { color: COLOURS.supporting, kind: "dashes", off: 4, on: 6, width: 2 },
    open: { color: COLOURS.cream, kind: "solid", width: 4 },
    trim: 15,
  },
  // A 48 press area centred on each marker.
  press: 48,
  // The available rect's inset rules: 1 px, the inner 3 inside the outer.
  rules: {
    inner: UNLISTED_COLOURS.galaxyRouteInnerRule,
    inset: 3,
    outer: COLOURS.cardRim,
    width: FRAME_LINE,
  },
  // The ship frame drawn 42, the game area's in-flight size, on (centre x, centre y - 33).
  ship: { lift: 33, size: 42 },
} as const;
