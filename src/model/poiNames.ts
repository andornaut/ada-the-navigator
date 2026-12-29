import { ANDROMEDA_LOST_SHIPS, ANDROMEDA_PLACES } from "../data/andromeda.ts";
import { ANDROMEDA_REDACT } from "../data/capitalBosses.ts";
import type { LabelKey } from "../data/labels.ts";
import { NEEDLE_PLACES } from "../data/needle.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import type { GalaxyNumber, GameContent } from "../data/types.ts";
import { landmarkById, landmarkLabel } from "./landmarks.ts";
import { HUB_STATION, stationDisplayName } from "./stations/index.ts";
import type { LayoutContext } from "./world/index.ts";

const outpostNames: Readonly<Partial<Record<string, string>>> = {
  growers: "Growers' Outpost",
  salvagers: "Salvagers' Yard",
  workshop: "The Workshop",
};

const placeLabelKeys: Readonly<Partial<Record<GalaxyNumber, readonly LabelKey[]>>> = {
  4: NEEDLE_PLACES,
  5: [ANDROMEDA_PLACES.beacon, ...ANDROMEDA_LOST_SHIPS],
  6: [...PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP],
};

/** Resolve a named POI independently of discovery, positioning and conversation speakers. */
export function canonicalPoiName(
  content: Pick<GameContent, "labels">,
  layout: LayoutContext,
  galaxy: GalaxyNumber,
  id: string,
): string | undefined {
  if (galaxy === 2 && id === HUB_STATION) {
    return stationDisplayName(id);
  }
  if (id.startsWith("station:")) {
    try {
      return stationDisplayName(id);
    } catch (error) {
      if (error instanceof RangeError) {
        return undefined;
      }
      throw error;
    }
  }
  if (id.startsWith("landmark:")) {
    const site = landmarkById(layout, galaxy, id);
    return site ? landmarkLabel((key) => content.labels[key], site) : undefined;
  }
  if (galaxy === 1 && Object.hasOwn(outpostNames, id)) {
    return outpostNames[id];
  }
  if (galaxy === 5 && id === ANDROMEDA_REDACT.relayId) {
    return ANDROMEDA_REDACT.relayLabel;
  }
  if ((galaxy === 3 || galaxy === 4) && id === "holodisk") {
    return content.labels.mapHolodiskWaypoint;
  }
  const place = placeLabelKeys[galaxy]?.find((key) => key === id);
  return place ? content.labels[place] : undefined;
}
