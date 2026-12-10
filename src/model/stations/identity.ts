import { ECONOMY } from "../../data/economy.ts";
import { STATION_NAME_WORDS } from "../../data/stationCopy.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { canonicalCell, periodicWorldGrid } from "../world/index.ts";
import { HUB_STATION } from "./primary/index.ts";

// The word that names no cell coordinate: the widest, since two of it overflow the phone's
// title row. It leads each named station's label, so those never meet a cell's.
const NAMED_WORD = "Glimmer";
const CELL_WORDS = STATION_NAME_WORDS.filter((word) => word !== NAMED_WORD);
// Named stations in a fixed order; each takes NAMED_WORD and the cell word at its index.
const NAMED_STATIONS = [HUB_STATION] as const;
const PERIOD = periodicWorldGrid({ worldSide: GALAXY_SIDE }, ECONOMY.station.cellSize).periodCells!;
// A canonical cell coordinate runs from -OFFSET to PERIOD - 1 - OFFSET (canonicalCell).
const OFFSET = PERIOD - Math.ceil(PERIOD / 2);
if (NAMED_STATIONS.length > CELL_WORDS.length) {
  throw new RangeError("Station words cannot name every named station");
}

/**
 * A station's label words: a cell's column word then its row word, from its canonical cell in
 * the galaxy's periodic station grid, or a named station's NAMED_WORD and its own word. Labels are
 * unique within a galaxy and stable; they repeat across galaxies.
 */
export function stationWords(id: string): string {
  const named = NAMED_STATIONS.indexOf(id as (typeof NAMED_STATIONS)[number]);
  if (named >= 0) {
    return `${NAMED_WORD} ${CELL_WORDS[named]!}`;
  }
  const match = /^station:(-?(?:0|[1-9]\d*)),(-?(?:0|[1-9]\d*))$/.exec(id);
  if (!match || match[1] === "-0" || match[2] === "-0") {
    throw new RangeError(`No station label for ${JSON.stringify(id)}`);
  }
  const cell = canonicalCell(PERIOD, { x: Number(match[1]), y: Number(match[2]) });
  const column = CELL_WORDS[cell.x + OFFSET];
  const row = CELL_WORDS[cell.y + OFFSET];
  // A grid wider than the word list, such as a test world, names only the cells words reach.
  if (column === undefined || row === undefined) {
    throw new RangeError(`No station words reach ${JSON.stringify(id)}`);
  }
  // A cell whose column and row words match uses the word once.
  return column === row ? column : `${column} ${row}`;
}

/** A station's display name: its label words and "Station", one title row at 24 px. */
export function stationDisplayName(id: string): string {
  return `${stationWords(id)} Station`;
}
