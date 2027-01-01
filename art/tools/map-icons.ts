import { CLOSE_GLYPH } from "./close-glyph.ts";
import { HOSTILE_STATION_GLYPH } from "./hostile-station-icon.ts";
import { svgText } from "../../src/lib/svgText.ts";
import { JOB_GLYPHS } from "./job-glyphs.ts";
import { REPEAT_ARROW, repeatArrowReach } from "./repeat-arrow.ts";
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
  // A flower side on: six petals round an open centre, a stem and two leaves.
  growers: [
    ".........##.........",
    "........####........",
    "......########......",
    ".....##########.....",
    ".....####..####.....",
    ".....###....###.....",
    ".....###....###.....",
    ".....####..####.....",
    ".....##########.....",
    "......########......",
    "........####........",
    ".........##.........",
    ".........##.........",
    ".........##.........",
    ".........##..###....",
    ".........#######....",
    "...#####.######.....",
    "....#########.......",
    ".....######.........",
    ".........##.........",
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
  // Cartwheel's mining hub: a pickaxe, its handle to the lower left.
  "mining-hub": [
    E,
    E,
    ".....########.......",
    "...############.....",
    "..####....#######...",
    ".##..........####...",
    ".#............####..",
    "..............#####.",
    ".............######.",
    "............###.###.",
    "...........###...##.",
    "..........###....##.",
    ".........###.....##.",
    "........###.......#.",
    ".......###..........",
    "......###...........",
    ".....###............",
    "....###.............",
    "....##..............",
    E,
  ],
  // A character Ada meets in space: a head over shoulders.
  person: [
    E,
    E,
    E,
    ".......######.......",
    "......########......",
    "......########......",
    "......########......",
    "......########......",
    "......########......",
    ".......######.......",
    "........####........",
    E,
    "......########......",
    "....############....",
    "...##############...",
    "...##############...",
    "...##############...",
    "...##############...",
    E,
    E,
  ],
  // A ship to find: a rocket, nose up, with a round window, two swept fins and a flame.
  ship: [
    E,
    ".........##.........",
    "........####........",
    ".......######.......",
    "......########......",
    "......###..###......",
    "......##....##......",
    "......##....##......",
    "......###..###......",
    "......########......",
    "....############....",
    "...##############...",
    "..####.######.####..",
    "..###..######..###..",
    "..##...######...##..",
    "..#....######....#..",
    E,
    "........####........",
    ".........##.........",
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
  // Landmark: a nebula, a two-armed galaxy swirl round a solid core, with two stars.
  nebula: [
    E,
    E,
    ".......#####........",
    ".....#########..##..",
    "....####...####.##..",
    "...###.......###....",
    "...##........###....",
    "..##....####.###....",
    "..##...########.....",
    "..#...#########.....",
    ".....#########...#..",
    ".....########...##..",
    "....###.####....##..",
    "....###........##...",
    "....###.......###...",
    "..##.####...####....",
    "..##..#########.....",
    "........#####.......",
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
  // Landmark, Sunflower: a seed cloud, a drift of round spores in four sizes.
  "seed-cloud": [
    E,
    E,
    "..............##....",
    "..............##....",
    ".........##.........",
    "........####......##",
    "........####......##",
    ".........##.........",
    "...##...............",
    "..####.......###....",
    "..####......#####...",
    "...##.......#####...",
    "............#####...",
    "....#####....###....",
    "...#######..........",
    "...#######.....##...",
    "...#######.....##...",
    "....#####...........",
    E,
    E,
  ],
  // Landmark, Sunflower: a sunstone, a round sun with eight long rays.
  sunstone: [
    ".........##.........",
    ".........##.........",
    "..#......##......#..",
    "..##.....##.....##..",
    "...##..........##...",
    "....#..........#....",
    "........####........",
    ".......######.......",
    "......########......",
    "####..########..####",
    "####..########..####",
    "......########......",
    ".......######.......",
    "........####........",
    "....#..........#....",
    "...##..........##...",
    "..##.....##.....##..",
    "..#......##......#..",
    ".........##.........",
    ".........##.........",
  ],
  // Landmark, Whirlpool: an ice comet, a round head trailing three parallel streaks.
  "ice-comet": [
    E,
    E,
    E,
    "...............#....",
    "..............##....",
    ".........##..##.....",
    "........##..##......",
    ".......##..##..#....",
    "......##..##..##....",
    ".....##..##..##.....",
    "...#######..##......",
    "..#######..##.......",
    "..#######.##........",
    "..#######.#.........",
    "..#######...........",
    "..#######...........",
    "...#####............",
    E,
    E,
    E,
  ],
  // Landmark, Whirlpool: an eddy, a funnel of five bands narrowing to its foot.
  eddy: [
    E,
    E,
    ".##################.",
    ".##################.",
    E,
    E,
    "....##############..",
    "....##############..",
    E,
    E,
    ".....#########......",
    ".....#########......",
    E,
    E,
    "........######......",
    "........#####.......",
    E,
    ".........##.........",
    ".........##.........",
    E,
  ],
  // Landmark, Needle: an old gate, a ring of eight carved stone blocks.
  "old-gate": [
    E,
    ".......######.......",
    "........####........",
    "....###.####.###....",
    "...####.####.####...",
    "..#####......#####..",
    "...###........###...",
    E,
    ".####..........####.",
    ".####..........####.",
    ".####..........####.",
    ".####..........####.",
    E,
    "...###........###...",
    "..#####......#####..",
    "...####.####.####...",
    "....###.####.###....",
    "........####........",
    ".......######.......",
    E,
  ],
  // Landmark, Needle: a crystal web, spokes and sagging threads spun out from the upper left.
  "crystal-web": [
    E,
    E,
    "..################..",
    "..###....##....##...",
    "..####..##....#.....",
    "..#.###.#....##.....",
    "..#..####....#......",
    "..#...###...##......",
    "..#.######..#.......",
    "..###...###.#.......",
    "..##.....####.......",
    "..#.......###.......",
    "..#....#######......",
    "..#..###....###.....",
    "..#.##.......###....",
    "..##..........##....",
    "..##................",
    "..#.................",
    E,
    E,
  ],
  // Landmark, Andromeda: a star nursery, a round of dark sky with four stars knocked out.
  "star-nursery": [
    ".........##.........",
    "......########......",
    "....############....",
    "...##############...",
    "..################..",
    "..#####.######.###..",
    ".######.#####...###.",
    ".#####...#####.####.",
    ".###.......########.",
    "######...###########",
    "#######.############",
    ".######.###########.",
    ".############.#####.",
    ".############.#####.",
    "..###.#####.....##..",
    "..###########.####..",
    "...##########.###...",
    "....############....",
    "......########......",
    ".........##.........",
  ],
  // Landmark, Andromeda: a rogue moon, a crescent with two craters knocked out.
  "rogue-moon": [
    E,
    "........#...........",
    "......###...........",
    "....#####...........",
    "...#####............",
    "...#####............",
    "..######............",
    "..######............",
    ".#######............",
    ".###..##............",
    ".###..###...........",
    ".########...........",
    "..########..........",
    "..##########........",
    "...#####.########...",
    "...####...#######...",
    "....####.#######....",
    "......########......",
    "........####........",
    E,
  ],
  // Landmark, Cartwheel: a spent mine, a rock mound round a timber-framed tunnel mouth.
  "spent-mine": [
    E,
    E,
    "........####........",
    "......########......",
    ".....##########.....",
    "....############....",
    "...##############...",
    "...###........###...",
    "..###.########.###..",
    "..###.########.###..",
    "..###.##....##.###..",
    ".####.##....##.####.",
    ".####.##....##.####.",
    ".####.##....##.####.",
    ".####.##....##.####.",
    "..###.##....##.###..",
    E,
    E,
    E,
    E,
  ],
  // Landmark, Cartwheel: a geode, a round shell with crystal teeth pointing inward.
  geode: [
    "..........#.........",
    ".......######.......",
    "......#########.....",
    "....############....",
    "...########..####...",
    "..#####..#...#####..",
    ".######......######.",
    ".######......######.",
    ".###............###.",
    ".###...........####.",
    ".####.........#####.",
    "..####........#####.",
    "..####.........###..",
    "..###...#..##..###..",
    "..#######..######...",
    "...#######.######...",
    "...#############....",
    "....############....",
    "........######......",
    E,
  ],
  // Landmark, Phantom: a ghost light, an orb between two arcs of its halo.
  "ghost-light": [
    E,
    E,
    E,
    E,
    "...#............#...",
    "...##..........##...",
    "..##...######...##..",
    "..##..########..##..",
    ".###..########..###.",
    ".##...########...##.",
    ".##...########...##.",
    ".###..########..###.",
    "..##..########..##..",
    "..##...######...##..",
    "...##..........##...",
    "...#............#...",
    E,
    E,
    E,
    E,
  ],
  // Landmark, Phantom: an echo shell, a ribbed scallop on its hinge.
  "echo-shell": [
    E,
    E,
    "......########......",
    "....############....",
    "...#.##.####.##.#...",
    "..##.##.####.##.##..",
    "..##.##.####.##.##..",
    ".###.##.####.##.###.",
    ".###.##.####.##.###.",
    ".###.##.####.##.###.",
    "..##.##.####.##.##..",
    "..###.#.####.#.###..",
    "...###.#.##.#.###...",
    "....###.#..#.###....",
    ".....####..####.....",
    "......########......",
    ".....##########.....",
    ".....##......##.....",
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

// The repeat badge (art/map.md "Symbols"): the lead badge's disc, rim and placement, carried by an
// activity's offering place. An ink disc inside a 1 px rim carries the activity icon's repeat
// arrow, scaled about its arc's centre to the badge centre. Rim and arrow are row supporting, the
// colour of the job board's Repeatable label (art/controls.md).
const REPEAT_TINT = "c0bbd0";
const REPEAT = { scale: 0.34, stroke: 1.2 } as const;
const repeatReach = repeatArrowReach() * REPEAT.scale + REPEAT.stroke / 2;
if (repeatReach > leadRadius - LEAD.rim - 1) {
  throw new Error(
    `repeat badge: the mark reaches ${repeatReach.toFixed(2)}, within 1 px of the ${leadRadius - LEAD.rim} ink disc`,
  );
}
const round3 = (value: number) => Number(value.toFixed(3));
const [arcX, arcY] = [round3(REPEAT_ARROW.centre[0]), round3(REPEAT_ARROW.centre[1])];

writeUiIcon(
  "map-repeat-badge",
  svgText(
    [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${LEAD.size}" height="${LEAD.size}" viewBox="0 0 ${LEAD.size} ${LEAD.size}" aria-hidden="true">`,
      `  <circle cx="${leadRadius}" cy="${leadRadius}" r="${leadRadius}" fill="#${REPEAT_TINT}" />`,
      `  <circle cx="${leadRadius}" cy="${leadRadius}" r="${leadRadius - LEAD.rim}" fill="#${INK}" />`,
      `  <path transform="translate(${leadRadius} ${leadRadius}) scale(${REPEAT.scale}) translate(${-arcX} ${-arcY})" d="${REPEAT_ARROW.d}" fill="none" stroke="#${REPEAT_TINT}" stroke-width="${REPEAT.stroke / REPEAT.scale}" stroke-linecap="round" stroke-linejoin="round" />`,
      "</svg>",
      "",
    ].join("\n"),
  ),
);
