import { isRecord } from "@andornaut/game-kit/runtime/json";

/** Ada's visual heading samples. Enemy craft retain their independent heading count. */
export const SHIP_HEADINGS = 64;
export const SHIP_HEADING_VERSION = 2;

/** Player heading metadata is independent of the generic jet geometry encoding version. */
export interface ShipHeadingContract {
  readonly count: typeof SHIP_HEADINGS;
  readonly version: typeof SHIP_HEADING_VERSION;
}

export const SHIP_HEADING_CONTRACT: ShipHeadingContract = {
  count: SHIP_HEADINGS,
  version: SHIP_HEADING_VERSION,
};

/** Rejects stale or mismatched player metadata before interpreting direction indices. */
export function readShipHeadingContract(value: unknown): ShipHeadingContract | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  return value.count === SHIP_HEADINGS && value.version === SHIP_HEADING_VERSION
    ? SHIP_HEADING_CONTRACT
    : undefined;
}
