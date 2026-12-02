import {
  type JetPlume,
  jetPlumes,
  jetsInFront,
  keylineWidth,
  LIGHT_FIELD,
  readJetMouths,
  type ShipJets,
} from "../../art/index.ts";
import { readShipHeadingContract, SHIP_HEADINGS } from "../../model/shipHeadingContract.ts";
import type { Vec } from "../../model/types.ts";
import { START_SCREEN } from "../layout/index.ts";

// Art's start screen art (art/title-screen.md), from the core manifest and title-screen.json, which
// it links as titleScreen: the field, the wordmark, each paint's ship-52 and the speed jets
// at their authored depth, held still.

/** A manifest entry the title screen reads. */
export interface TitleAsset {
  readonly directionIndex?: number;
  readonly displayHeight?: number;
  readonly displayWidth?: number;
  readonly id: string;
  /** A painted ship frame's scheme; Classic frames have none. */
  readonly paint?: string;
  readonly path: string;
  readonly pivot?: Vec;
}

export interface TitleScreenArt {
  /** The space background beyond the field. */
  readonly background: string;
  /** The field image, its top-left in play-view px and its logical size. */
  readonly field: {
    readonly at: Vec;
    readonly height: number;
    readonly url: string;
    readonly width: number;
  };
  /** Plumes and optional nearer-surface masks in logical px from the ship's pivot. */
  readonly jets: readonly JetPlume[];
  /** The plumes draw above the hull, which is redrawn inside their occluders. */
  readonly frontJets?: true;
  /**
   * The width in logical px of the ink keyline round the composed hull and plumes: Ada's flight
   * keyline scaled with the ship, from the frame's flight display size to the title's.
   */
  readonly keyline: number;
  readonly pivot: Vec;
  /** Each paint's ship frame, by scheme; Classic's under null. */
  readonly ships: ReadonlyMap<string | null, string>;
  readonly wordmark: { readonly height: number; readonly url: string; readonly width: number };
}

type Fields = Record<string, unknown>;
const fields = (value: unknown): Fields | undefined =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Fields) : undefined;
const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);
const positive = (value: unknown): value is number => finite(value) && value > 0;

/**
 * The title screen's art, or null if any part is missing: title-screen.json's field, ship frame
 * and wordmark in the manifest, and a Classic frame at that heading. Jets draw only with valid
 * ship-jets data for the heading; the ship is held still, as `animated` false asks. The jets take
 * the title's own `ship.jetMouths` at that heading and the flight length curve times
 * `ship.jetLengthScale`, with the flight layers and profile.
 */
export function readTitleScreen(
  assets: readonly TitleAsset[],
  jets: ShipJets | undefined,
  data: unknown,
): TitleScreenArt | null {
  const root = fields(data);
  const field = fields(root?.field);
  const ship = fields(root?.ship);
  const wordmark = fields(root?.wordmark);
  const at = field?.at;
  const byId = (id: unknown) =>
    typeof id === "string" ? assets.find((asset) => asset.id === id) : undefined;
  const fieldAsset = byId(field?.id);
  const wordmarkAsset = byId(wordmark?.id);
  const frame = ship?.frame;
  const mouths = readJetMouths(ship?.jetMouths);
  const lengthScale = ship?.jetLengthScale;
  if (
    root?.version !== 1 ||
    !readShipHeadingContract(root?.shipHeadings) ||
    typeof root.background !== "string" ||
    !Array.isArray(at) ||
    at.length !== 2 ||
    !at.every(finite) ||
    !Number.isInteger(frame) ||
    (frame as number) < 0 ||
    (frame as number) >= SHIP_HEADINGS ||
    !finite(ship?.jetSpeed) ||
    !positive(lengthScale) ||
    !mouths ||
    !fieldAsset ||
    !positive(fieldAsset.displayWidth) ||
    !positive(fieldAsset.displayHeight) ||
    !wordmarkAsset ||
    !positive(wordmarkAsset.displayWidth) ||
    !positive(wordmarkAsset.displayHeight)
  ) {
    return null;
  }
  const frames = assets.filter(
    (asset) =>
      asset.directionIndex === frame &&
      asset.id.startsWith("ship-") &&
      !asset.id.startsWith("ship-thrust"),
  );
  const classic = frames.find((asset) => asset.paint === undefined);
  if (!classic || !positive(classic.displayWidth)) {
    return null;
  }
  const pivot = classic.pivot ?? { x: 0.5, y: 0.5 };
  const size = START_SCREEN.ship.size;
  const titleJets = jets && {
    ...jets,
    headings: jets.headings.map((own, heading) => (heading === frame ? mouths : own)),
    length: {
      ...jets.length,
      base: jets.length.base * lengthScale,
      scale: jets.length.scale * lengthScale,
    },
  };
  const plumes =
    titleJets && titleJets.headings[frame as number]
      ? jetPlumes(
          titleJets,
          { displayHeight: size, displayWidth: size, includeOccluders: true, pivot },
          frame as number,
          ship.jetSpeed,
        )
      : [];
  return {
    background: root.background,
    field: {
      at: { x: at[0] as number, y: at[1] as number },
      height: fieldAsset.displayHeight,
      url: fieldAsset.path,
      width: fieldAsset.displayWidth,
    },
    jets: plumes,
    ...(jetsInFront(titleJets, frame as number) ? { frontJets: true as const } : {}),
    keyline: (keylineWidth(LIGHT_FIELD, "ship") * size) / classic.displayWidth,
    pivot,
    ships: new Map(frames.map((asset) => [asset.paint ?? null, asset.path])),
    wordmark: {
      height: wordmarkAsset.displayHeight,
      url: wordmarkAsset.path,
      width: wordmarkAsset.displayWidth,
    },
  };
}

/** The ship frame for a paint scheme: its painted frame, else Classic's (null for Classic). */
export function titleShip(art: TitleScreenArt, paint: string | null): string {
  return (paint !== null && art.ships.get(paint)) || art.ships.get(null)!;
}

/** Jets and their authored nearer surfaces as SVG polygons in the ship frame's box. */
export function jetPolygons(art: TitleScreenArt): {
  readonly fill: string;
  readonly occluders?: readonly string[];
  readonly opacity: number;
  readonly points: string;
}[] {
  const size = START_SCREEN.ship.size;
  const origin = { x: art.pivot.x * size, y: art.pivot.y * size };
  const onFrame = (points: readonly Vec[]) =>
    points.map(({ x, y }) => `${origin.x + x},${origin.y + y}`).join(" ");
  return art.jets.map(({ alpha, color, occluders, points }) => ({
    fill: `#${color.toString(16).padStart(6, "0")}`,
    ...(occluders === undefined ? {} : { occluders: occluders.map(onFrame) }),
    opacity: alpha,
    points: onFrame(points),
  }));
}
