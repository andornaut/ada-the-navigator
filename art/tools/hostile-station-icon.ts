// The hostile station's Map glyph on the shared 20 px grid: "#" is an opaque pixel, "." is clear.
// Four crossed beams with a blunt pod on each end, round a hub with an open core.
// art/tools/map-icons.ts writes it as map-hostile-station with the
// other map symbols, so the edge marker and the Map chip draw the same mask.
const E = "....................";

export const HOSTILE_STATION_GLYPH = [
  E,
  "....#..........#....",
  "...###........###...",
  "..#####......#####..",
  ".######......######.",
  "..######.##.######..",
  "...##############...",
  ".....##########.....",
  "......###..###......",
  ".....###....###.....",
  ".....###....###.....",
  "......###..###......",
  ".....##########.....",
  "...##############...",
  "..######.##.######..",
  ".######......######.",
  "..#####......#####..",
  "...###........###...",
  "....#..........#....",
  E,
] as const;
