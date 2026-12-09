import { asRecord, isFiniteNumber, isPositive } from "@andornaut/game-kit/runtime/json";

import type { Vec } from "../data/types.ts";
import { readShipHeadingContract } from "../model/index.ts";

// Art's aboard pages (art/aboard.md), from aboard.json, which the core manifest links as aboard:
// the galaxy's live field zoomed out behind the title ship, placed on a transparent canvas the
// story camera frames by its subject band, and the jump home's jets. The holodisk
// sequence in the same file is read with the story art.

export interface AboardArt {
  /** The transparent aboard canvas in logical px, which the story camera places. */
  readonly canvas: { readonly height: number; readonly width: number };
  /** The jump home's title jets' Engine level. */
  readonly emergency: { readonly engineLevel: number };
  /** The live field's scale, as a share of play scale. */
  readonly fieldZoom: number;
  /** The ship's frame box on the canvas: its centre and its square size, logical px. */
  readonly ship: { readonly centre: Vec; readonly size: number };
  /** The canvas rows the story camera centres in the strip above the panel. */
  readonly subject: { readonly bottom: number; readonly top: number };
}

/**
 * Art's aboard data, or null if any part is missing or its ship frame is not the title's
 * (`titleFrame`, title-screen.json `ship.frame`).
 */
export function readAboardArt(titleFrame: unknown, data: unknown): AboardArt | null {
  const root = asRecord(data);
  const canvas = asRecord(root?.canvas);
  const emergency = asRecord(root?.emergency);
  const ship = asRecord(root?.ship);
  const centre = asRecord(ship?.centre);
  const subject = asRecord(root?.subject);
  const zoom = asRecord(root?.field)?.zoom;
  const [width, height] = [canvas?.width, canvas?.height];
  const engineLevel = emergency?.engineLevel;
  const [x, y, size] = [centre?.x, centre?.y, ship?.size];
  const [top, bottom] = [subject?.top, subject?.bottom];
  if (
    root?.version !== 1 ||
    !readShipHeadingContract(root.shipHeadings) ||
    !Number.isInteger(root.frame) ||
    root.frame !== titleFrame ||
    !isPositive(zoom) ||
    !isPositive(width) ||
    !isPositive(height) ||
    !isPositive(engineLevel) ||
    !Number.isInteger(engineLevel) ||
    !isFiniteNumber(x) ||
    !isFiniteNumber(y) ||
    !isPositive(size) ||
    !isFiniteNumber(top) ||
    !isFiniteNumber(bottom) ||
    top > bottom
  ) {
    return null;
  }
  return {
    canvas: { height, width },
    emergency: { engineLevel },
    fieldZoom: zoom,
    ship: { centre: { x, y }, size },
    subject: { bottom, top },
  };
}
