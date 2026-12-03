import { CLOSE_GLYPH } from "./close-glyph.ts";
import { HOSTILE_STATION_GLYPH } from "./hostile-station-icon.ts";
import { svgText } from "./svg-text.ts";
import { JOB_GLYPHS } from "./job-glyphs.ts";
import { writeUiIcon } from "./ui-icon-sources.ts";

// Map glyphs on the 20 px grid: "#" is an opaque pixel, "." is clear. One grid per map symbol
// and map tool writes its mask SVG (public/art/ui/icons/map-<id>.svg). Symbols draw in ink on
// their chip's face and tools in their HUD_BUTTON state colour (art/map.md); the fill below is
// each file's default colour only, since the runtime draws every glyph as a mask.
const INK = "181425";
const CREAM = "ead4aa";
const E = "....................";

// Every opaque pixel lies inside this radius of the grid's centre, so a symbol glyph stays on its
// 28 chip's face, clear of the 1 ink edge (face radius 13).
const FACE_RADIUS = 13;

const SYMBOLS: Readonly<Record<string, readonly string[]>> = {
  // The Jobs category: a briefcase with a centered, two-pixel handle stroke.
  job: [
    E,
    E,
    E,
    ".......######.......",
    ".......######.......",
    ".......##..##.......",
    ".......##..##.......",
    "....############....",
    "...##############...",
    "...##############...",
    "...##############...",
    "...#............#...",
    "...##############...",
    "...##############...",
    "...##############...",
    "...##############...",
    "....############....",
    E,
    E,
    E,
  ],
  // A mast and dome over an elliptical ring, as the in-world station.
  station: [
    E,
    E,
    ".........##.........",
    ".........##.........",
    ".........##.........",
    "........####........",
    ".......######.......",
    ".......######.......",
    "......########......",
    "...##############...",
    "..####.######.####..",
    ".###...######...###.",
    ".##....######....##.",
    ".###............###.",
    "..####........####..",
    "...##############...",
    "......########......",
    E,
    E,
    E,
  ],
  // A sunflower head: an 8 px disc in eight teardrop petals.
  growers: [
    E,
    "........####........",
    ".......######.......",
    "...##...####...##...",
    "..####...##...####..",
    "..#####......#####..",
    "...###..####..###...",
    ".......######.......",
    ".##...########...##.",
    "####..########..####",
    "####..########..####",
    ".##...########...##.",
    ".......######.......",
    "...###..####..###...",
    "..#####......#####..",
    "..####...##...####..",
    "...##...####...##...",
    ".......######.......",
    "........####........",
    E,
  ],
  // A wrench on the diagonal, its open jaw toward the top right.
  workshop: [
    E,
    E,
    "............###.....",
    "..........#####.....",
    "..........####......",
    ".........####...##..",
    ".........#####.###..",
    ".........#########..",
    "..........#######...",
    ".........########...",
    "........###.###.....",
    ".......###..........",
    "......###...........",
    ".....###............",
    "....###.............",
    "...###..............",
    "...##...............",
    E,
    E,
    E,
  ],
  // An electromagnet: a horseshoe with gapped pole tips.
  salvagers: [
    E,
    E,
    E,
    "...####......####...",
    "...####......####...",
    "...####......####...",
    E,
    "...####......####...",
    "...####......####...",
    "...####......####...",
    "...####......####...",
    "...####......####...",
    "...####......####...",
    "....####....####....",
    "....############....",
    ".....##########.....",
    ".......######.......",
    E,
    E,
    E,
  ],
  // A story destination without its own glyph: a swallowtail flag on a footed pole.
  destination: [
    E,
    E,
    ".....##.............",
    ".....############...",
    ".....###########....",
    ".....##########.....",
    ".....#########......",
    ".....##########.....",
    ".....###########....",
    ".....############...",
    ".....##.............",
    ".....##.............",
    ".....##.............",
    ".....##.............",
    ".....##.............",
    ".....##.............",
    "....######..........",
    "....######..........",
    E,
    E,
  ],
  // The holodisk: a pearl disc's band around a spindle hole.
  holodisk: [
    E,
    E,
    E,
    "......########......",
    ".....##########.....",
    "....###......###....",
    "...###...##...###...",
    "...##..######..##...",
    "...##..######..##...",
    "...##.###..###.##...",
    "...##.###..###.##...",
    "...##..######..##...",
    "...##..######..##...",
    "...###...##...###...",
    "....###......###....",
    ".....##########.....",
    "......########......",
    E,
    E,
    E,
  ],
  // Landmark: a nebula, a cloud with two stars.
  nebula: [
    E,
    E,
    E,
    "...............##...",
    "...##..........##...",
    "...##...............",
    "..........##........",
    "........######......",
    ".......########.....",
    ".......########.....",
    ".....##########.....",
    "....############....",
    "....#############...",
    "....#############...",
    "....#############...",
    ".....############...",
    E,
    E,
    E,
    E,
  ],
  // Landmark: a wreck, a hull split in two with debris.
  wreck: [
    E,
    E,
    E,
    E,
    "..##................",
    "..#####....###......",
    "..#######..#######..",
    "..######...#######..",
    "..######....#####...",
    "..######.....###....",
    "..#######....##.....",
    "..########...#......",
    "..#######.......##..",
    "..#######.......##..",
    "..#######...........",
    "..#####......##.....",
    "..###........##.....",
    E,
    E,
    E,
  ],
  // Landmark: a beacon, a mast with a lamp and two pairs of signal arcs.
  beacon: [
    E,
    E,
    "...#............#...",
    "..##..#......#..##..",
    ".##..##..##..##..##.",
    ".##..#..####..#..##.",
    ".##..#..####..#..##.",
    ".##..##..##..##..##.",
    "..##..#..##..#..##..",
    "...#.....##.....#...",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    "......########......",
    "......########......",
    E,
    E,
  ],
  // The hostile station: a hexagonal ring and core with four corner pods
  // (art/tools/hostile-station-icon.ts).
  "hostile-station": HOSTILE_STATION_GLYPH,
  // A target not yet identified: a question mark, a hooked 2 px stroke over a 2 px dot.
  unknown: [
    E,
    E,
    ".......######.......",
    "......########......",
    ".....###....###.....",
    ".....##......##.....",
    ".............##.....",
    "............###.....",
    "...........###......",
    "..........###.......",
    ".........###........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    E,
    E,
    ".........##.........",
    ".........##.........",
    E,
    E,
  ],
  // A discovery cache: icon-stardust-20's four-point star with concave shoulders
  // (art/tools/currency-svg.ts) as one silhouette, symmetric under a quarter turn.
  stardust: [
    E,
    E,
    ".........##.........",
    ".........##.........",
    ".........##.........",
    "........####........",
    "........####........",
    ".......######.......",
    ".....##########.....",
    "..################..",
    "..################..",
    ".....##########.....",
    ".......######.......",
    "........####........",
    "........####........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    E,
    E,
  ],
};

const TOOLS: Readonly<Record<string, readonly string[]>> = {
  close: CLOSE_GLYPH,
  "zoom-in": [
    E,
    E,
    E,
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    "...##############...",
    "...##############...",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    E,
    E,
    E,
  ],
  "zoom-out": [
    E,
    E,
    E,
    E,
    E,
    E,
    E,
    E,
    E,
    "...##############...",
    "...##############...",
    E,
    E,
    E,
    E,
    E,
    E,
    E,
    E,
    E,
  ],
  // A crosshair: a ring, a centre dot and four ticks.
  recentre: [
    E,
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".......######.......",
    ".....##########.....",
    ".....##......##.....",
    "....##........##....",
    "....##........##....",
    ".#####...##...#####.",
    ".#####...##...#####.",
    "....##........##....",
    "....##........##....",
    ".....##......##.....",
    ".....##########.....",
    ".......######.......",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    E,
  ],
};

// Horizontal runs of "#" as one closed path, so the mask stays on whole pixels at any scale.
function path(rows: readonly string[]): string {
  return rows
    .flatMap((row, y) =>
      [...row.matchAll(/#+/g)].map(
        ({ 0: run, index: x }) => `M${x} ${y}h${run.length}v1h-${run.length}Z`,
      ),
    )
    .join("");
}

function svg(rows: readonly string[], colour: string): string {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">',
    `  <path fill="#${colour}" d="${path(rows)}" />`,
    "</svg>",
    "",
  ].join("\n");
}

// The farthest corner of an opaque pixel from the grid's centre.
function reach(rows: readonly string[]): number {
  let far = 0;
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === "#") {
        const dx = Math.max(Math.abs(x - 10), Math.abs(x + 1 - 10));
        const dy = Math.max(Math.abs(y - 10), Math.abs(y + 1 - 10));
        far = Math.max(far, Math.hypot(dx, dy));
      }
    });
  });
  return far;
}

function check(id: string, rows: readonly string[]): void {
  if (rows.length !== 20 || rows.some((row) => row.length !== 20 || /[^#.]/.test(row))) {
    throw new Error(`${id}: the glyph must be 20 rows of 20 "#" or "." cells`);
  }
}

// A held job's own spot (a rescue's craft, a hunt's search area) carries its job type's glyph,
// the board row's grid (art/tools/job-glyphs.ts), as map-job-<type>. Activities have no Map
// mark of their own: the Quests modal shows an activity's target chip.
const JOB_SYMBOLS = Object.fromEntries(
  Object.entries(JOB_GLYPHS)
    .filter(([type]) => type !== "activity")
    .map(([type, rows]) => [`job-${type}`, rows]),
);

for (const [id, rows] of Object.entries({ ...SYMBOLS, ...JOB_SYMBOLS })) {
  check(id, rows);
  if (reach(rows) > FACE_RADIUS) {
    throw new Error(`${id}: a pixel reaches ${reach(rows).toFixed(2)} past the chip face`);
  }
  writeUiIcon(`map-${id}`, svgText(svg(rows, INK)));
}

for (const [id, rows] of Object.entries(TOOLS)) {
  check(id, rows);
  writeUiIcon(`map-${id}`, svgText(svg(rows, CREAM)));
}

// The lead badge (art/map.md "Symbols"): a two-colour 12 px disc drawn above an issuer's
// chip, centred at LEAD.offset from the chip centre. An ink disc inside a 1 px job-orange rim
// carries a job-orange "!" of whole-pixel runs, so it is a coloured SVG rather than a mask.
const JOB = "feae34";
const LEAD = { size: 12, rim: 1, offset: 9, keepClear: 19 } as const;
const LEAD_MARK = [
  "............",
  "............",
  "............",
  ".....##.....",
  ".....##.....",
  ".....##.....",
  "............",
  ".....##.....",
  ".....##.....",
  "............",
  "............",
  "............",
];

const leadRadius = LEAD.size / 2;
const leadReach = Math.hypot(LEAD.offset, LEAD.offset) + leadRadius;
if (leadReach > LEAD.keepClear) {
  throw new Error(
    `lead badge: reaches ${leadReach.toFixed(2)} past the ${LEAD.keepClear} keep-clear`,
  );
}
// Every mark pixel keeps at least 1 px of ink between it and the rim.
LEAD_MARK.forEach((row, y) => {
  [...row].forEach((cell, x) => {
    if (cell !== "#") return;
    const dx = Math.max(Math.abs(x - leadRadius), Math.abs(x + 1 - leadRadius));
    const dy = Math.max(Math.abs(y - leadRadius), Math.abs(y + 1 - leadRadius));
    if (Math.hypot(dx, dy) > leadRadius - LEAD.rim - 1) {
      throw new Error("lead badge: the mark must stay 1 px inside the ink disc");
    }
  });
});

writeUiIcon(
  "map-lead-badge",
  svgText(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${LEAD.size}" height="${LEAD.size}" viewBox="0 0 ${LEAD.size} ${LEAD.size}" aria-hidden="true">`,
      `  <circle cx="${leadRadius}" cy="${leadRadius}" r="${leadRadius}" fill="#${JOB}" />`,
      `  <circle cx="${leadRadius}" cy="${leadRadius}" r="${leadRadius - LEAD.rim}" fill="#${INK}" />`,
      `  <path fill="#${JOB}" d="${path(LEAD_MARK)}" />`,
      "</svg>",
      "",
    ].join("\n"),
  ),
);
