import { ECONOMY } from "../../data/economy.ts";
import {
  MINING_HUB_NAME,
  STATION_ALTERNATE_COLUMN_WORDS,
  STATION_EQUAL_INDEX_WORDS,
  STATION_NAME_WORDS,
} from "../../data/stationCopy.ts";
import { GALAXY_SIDE } from "../../data/world.ts";
import { canonicalCell, periodicWorldGrid } from "../world/index.ts";
import { HUB_STATION } from "./primary/index.ts";

const PERIOD = periodicWorldGrid({ worldSide: GALAXY_SIDE }, ECONOMY.station.cellSize).periodCells!;
// A canonical cell coordinate runs from -OFFSET to PERIOD - 1 - OFFSET (canonicalCell).
const OFFSET = PERIOD - Math.ceil(PERIOD / 2);

/**
 * Procedural station labels come from the canonical cell. An alternate column distinguishes
 * swapped indices, and equal indices use a reserved one-word label.
 */
export function stationWords(id: string): string {
  const match = /^station:(-?(?:0|[1-9]\d*)),(-?(?:0|[1-9]\d*))$/.exec(id);
  if (!match || match[1] === "-0" || match[2] === "-0") {
    throw new RangeError(`No station label for ${JSON.stringify(id)}`);
  }
  const cell = canonicalCell(PERIOD, { x: Number(match[1]), y: Number(match[2]) });
  const column = cell.x + OFFSET;
  const row = cell.y + OFFSET;
  const baseRow = STATION_NAME_WORDS[row];
  if (baseRow === undefined || STATION_NAME_WORDS[column] === undefined) {
    throw new RangeError(`No station words reach ${JSON.stringify(id)}`);
  }
  if (column === row) {
    return STATION_EQUAL_INDEX_WORDS[column]!;
  }
  const columnWord =
    column < row ? STATION_ALTERNATE_COLUMN_WORDS[column] : STATION_NAME_WORDS[column];
  return `${columnWord} ${baseRow}`;
}

/** A station's display name: its label words and "Station", one title row at 24 px. */
export function stationDisplayName(id: string): string {
  return id === HUB_STATION ? MINING_HUB_NAME : `${stationWords(id)} Station`;
}
