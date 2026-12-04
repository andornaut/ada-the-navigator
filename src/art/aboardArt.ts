import type { Vec } from "../data/types.ts";
import { fields, finite, hexColour, positive } from "../lib/index.ts";
import { readShipHeadingContract } from "../model/index.ts";

// Art's aboard pages (art/aboard.md), from aboard.json, which the core manifest links as aboard:
// the galaxy's live field zoomed out behind the title ship, placed on a transparent canvas the
// story camera frames by its subject band, and the jump home's jets and field tint. The holodisk
// sequence in the same file is read with the story art.

export interface AboardArt {
  /** The transparent aboard canvas in logical px, which the story camera places. */
  readonly canvas: { readonly height: number; readonly width: number };
  /** The jump home: its title jets' Engine level and the colour the field is multiplied by. */
  readonly emergency: { readonly engineLevel: number; readonly multiply: string };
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
  const root = fields(data);
  const canvas = fields(root?.canvas);
  const emergency = fields(root?.emergency);
  const ship = fields(root?.ship);
  const centre = fields(ship?.centre);
  const subject = fields(root?.subject);
  const zoom = fields(root?.field)?.zoom;
  const [width, height] = [canvas?.width, canvas?.height];
  const [engineLevel, multiply] = [emergency?.engineLevel, emergency?.multiply];
  const [x, y, size] = [centre?.x, centre?.y, ship?.size];
  const [top, bottom] = [subject?.top, subject?.bottom];
  if (
    root?.version !== 1 ||
    !readShipHeadingContract(root.shipHeadings) ||
    !Number.isInteger(root.frame) ||
    root.frame !== titleFrame ||
    !positive(zoom) ||
    !positive(width) ||
    !positive(height) ||
    !positive(engineLevel) ||
    !Number.isInteger(engineLevel) ||
    !hexColour(multiply) ||
    !finite(x) ||
    !finite(y) ||
    !positive(size) ||
    !finite(top) ||
    !finite(bottom) ||
    top > bottom
  ) {
    return null;
  }
  return {
    canvas: { height, width },
    emergency: { engineLevel, multiply },
    fieldZoom: zoom,
    ship: { centre: { x, y }, size },
    subject: { bottom, top },
  };
}
