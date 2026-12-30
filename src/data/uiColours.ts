// The DOM UI's colours, named by role. COLOURS holds the colours art/controls.md lists; one token
// serves every role that shares its colour. UNLISTED_COLOURS holds the colours the UI draws that
// art/controls.md does not list, at their current values.

export const WARP_COLOURS = {
  arrivalBands: [
    [0, "#133342"],
    [0.23, "#40737e"],
    [0.43, "#233f60"],
    [0.65, "#4c8494"],
    [0.84, "#34596f"],
    [1, "#18304c"],
  ],
  bands: [
    [0, "#211737"],
    [0.23, "#57466e"],
    [0.43, "#302750"],
    [0.65, "#694261"],
    [0.84, "#3b3465"],
    [1, "#252044"],
  ],
  core: "#edfbff",
  currentBands: [
    "#29324e",
    "#343557",
    "#46416b",
    "#373552",
    "#292b4c",
    "#232241",
    "#15182f",
    "#0f1126",
  ],
  currentField: "#202b45",
  ice: "#a3d8ff",
} as const;

export const COLOURS = {
  /** Ada's ship blue: the shield fill and icon, her name tab and the map's ship canopy. */
  adaBlue: "#70ace8",
  /** Admiral Archie's name tab once he is named. */
  archieTab: "#d68b72",
  /** Astra's name tab. */
  astraTab: "#8fe0f2",
  /** The base space field, and the Rapid Missile disc face. */
  baseField: "#292734",
  /** The card and modal ground. */
  cardFace: "#3b3850",
  /** The card's upper-left edge, and the nested panel edge: quest detail, its column rule, quest
   * route and Exchange row. */
  cardRim: "#6b6685",
  /** Body text and row labels, the focus ring, the close X, card icons and HUD counts. */
  cream: "#ead4aa",
  /** Dad's name tab. */
  dadTab: "#d0a0fc",
  /** The flat unavailable face, also the card shade. */
  disabledFace: "#2f2d3d",
  /** Disabled labels and glyphs, and the shield bar's rim. */
  disabledLabel: "#9a96ad",
  /** HUD dividers, also the switch's off track. */
  divider: "#57536e",
  /** An empty weapon's glyph and a level 1 weapon's ring. */
  emptyGlyph: "#75748c",
  /** The Heavy Missile disc face. */
  heavyMissileFace: "#332712",
  /** The holodisk notice and map chip. */
  holodisk: "#e868c8",
  /** An idle weapon's ammunition count. */
  inactiveCount: "#b8b8b8",
  /** Outlines, fringes and button labels, and the Phaser disc face. */
  ink: "#181425",
  /** The Map's job orange: carried cargo and Penny's name tab. */
  jobOrange: "#feae34",
  /** The modal dim, #101926 at alpha 0.70. */
  modalDim: "#101926b3",
  /** Mom's name tab. */
  momTab: "#a4dc90",
  /** The Multi-Laser disc face. */
  multiLaserFace: "#241827",
  /** HUD disc faces, the Laser disc face and the quest route panel. */
  navy: "#262b44",
  /** Needle's next ring gate near the speed limit. */
  needleGateCaution: "#f2d15a",
  /** Needle's next ring gate at a passing speed. */
  needleGateGo: "#9fd98a",
  /** The ore +N tick. */
  oreTick: "#e798cd",
  /** Every pressed flat control's face: HUD and Map discs, the close X, story actions and galaxy
   * label pills. */
  pressedFace: "#3a4466",
  primaryFace: "#bfa06f",
  primaryLip: "#8a7148",
  /** The primary action's top highlight. */
  primaryRim: "#d2b886",
  /** The Projects tab while a project is unfunded. */
  projectFace: "#fa90a6",
  /** The one red for block and danger: the refusal cue and glyph, the low shield, threat marks,
   * the hit flash, the enemy hull bar and Needle's too-fast gate. */
  refusalRed: "#e4574e",
  /** Every text of an unaffordable or busy tile row. */
  rowDisabled: "#a6a2b8",
  /** A tile row's second line and Owned. */
  rowSupporting: "#c0bbd0",
  /** The Scattershot disc face. */
  scattershotFace: "#132d33",
  secondaryFace: "#9690b4",
  secondaryLip: "#5f5980",
  /** The shield's delay overlay. */
  shieldDelay: "#4f7aa6",
  /** The low shield's opaque outer panel: refusal red mixed 30% over ink. */
  shieldLowPanel: "#552831",
  /** The low shield pulse's peak: refusal red mixed 50% toward white. */
  shieldLowPeak: "#f2aba6",
  /** Stardust gold: the +N tick and the quest-completion rim. */
  stardustTick: "#f4d98a",
  /** Supporting text, idle glyphs, the weapon focus face and the unnamed voice's tab. */
  supporting: "#b8b3c9",
  /** A tile row's face. */
  tileFace: "#46425e",
  /** Tow steel: a towed craft's notice. */
  towSteel: "#b8bfc9",
  /** Titles, pressed glyphs, the switch knob and the shield flash. */
  white: "#ffffff",
} as const;

export const UNLISTED_COLOURS = {
  /** Astra's unlock tab, the trophy badge and both achievement feedback rims. */
  achievementAccent: "#efa6c4",
  /** Achievement speech and notice ground. */
  achievementPanel: "#33243b",
  achievementText: "#fff1f7",
  /** The controls overlay's inherited text colour. */
  controlsText: "#172335",
  /** The crash recovery button background on hover. */
  crashButtonHover: "#373737",
  /** The galaxy map's Earth marker land. */
  earthLand: "#8ab86b",
  /** The galaxy map's Earth marker ocean. */
  earthOcean: "#65aedd",
  /** The local map fog mask's opaque fill. */
  fogMask: "#000",
  /** The frame rate readout's panel. */
  fpsPanel: "#000000b3",
  /** The inset rule on the galaxy route map. */
  galaxyRouteInnerRule: "#4a4660",
  /** The background beyond the galaxy route sky image. */
  galaxyRouteSky: "#1f1a38",
  /** Outside the Local Map's playable diamond. */
  mapOuterBackground: "#131119",
  /** The map's point of interest lavender: the objective stroke and station chips. */
  mapPointOfInterest: "#c4afcc",
  /** The selected face and band on both maps, and the selected tracked indicator. */
  mapSelection: "#dafb66",
  /** The memory celebration's glow: light at the view's edge, bright purple further in. */
  memoryGlowEdge: "#f3e2ff",
  memoryGlowRim: "#b45cff",
  /** The page and map field ground under the game. */
  pageBackground: "#101010",
  /** The page's inherited text colour and the frame rate readout's text. */
  pageText: "#ededed",
  /** The quest detail and exchange row ground. */
  panelFace: "#302e42",
  /** The quest-completion label's cream text. */
  questCompletionText: "#fff3d1",
  /** The quiet Copy diagnostics text action in Settings. */
  settingsDiagnostics: "#d9d3ea",
  /** An unaffordable tile row's focus face and an unavailable exchange amount's face. */
  unavailableFace: "#514b68",
} as const;
