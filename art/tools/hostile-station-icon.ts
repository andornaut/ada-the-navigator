// The hostile station's Map glyph on the shared 20 px grid: "#" is an opaque pixel, "." is clear.
// A 2 px hexagonal ring round a solid hexagonal core, with a 3 px square gun pod on each of the
// ring's four side corners. art/tools/map-icons.ts writes it as map-hostile-station with the
// other map symbols, so the edge marker and the Map chip draw the same mask.
const E = "....................";

export const HOSTILE_STATION_GLYPH = [
  E,
  E,
  ".........##.........",
  ".......######.......",
  ".###.####..####.###.",
  ".######......######.",
  ".####..........####.",
  "...##....##....##...",
  "...##..######..##...",
  "...##..######..##...",
  "...##..######..##...",
  "...##..######..##...",
  "...##....##....##...",
  ".####..........####.",
  ".######......######.",
  ".###.####..####.###.",
  ".......######.......",
  ".........##.........",
  E,
  E,
] as const;
