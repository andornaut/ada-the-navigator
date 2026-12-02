import { LIGHT_FIELD } from "../../art/index.ts";
import { fromAreaLeft, fromAreaTop, START_SCREEN, units } from "../layout/index.ts";
import { createShipTailView } from "../shipTailView.ts";
import { jetPolygons, type TitleScreenArt, titleShip } from "./titleScreen.ts";

const { ship } = START_SCREEN;
const SVG = "http://www.w3.org/2000/svg";
let nextJetMask = 0;
let nextKeyline = 0;

export const TITLE_SHIP_STYLE = `
.ada-story-ship .ada-start-keyline,
.ada-story-ship .ada-start-jets,
.ada-story-ship .ada-start-ship,
.ada-start .ada-start-keyline,
.ada-start .ada-start-jets,
.ada-start .ada-start-ship{
  position:absolute;
  left:${fromAreaLeft(ship.centre.x - ship.size / 2)};
  top:${fromAreaTop(ship.centre.y - ship.size / 2)};
  width:${units(ship.size)};
  height:${units(ship.size)};
  overflow:visible;
  image-rendering:pixelated
}
`;

/**
 * The ink keyline under the homepage ship: the composed hull and plumes at alpha 0.5 or more,
 * grown by `art.keyline` in all eight directions (a square kernel).
 */
function keylineView(
  art: TitleScreenArt,
  hull: string,
  polygons: ReturnType<typeof jetPolygons>,
): SVGSVGElement {
  const node = document.createElementNS(SVG, "svg");
  node.classList.add("ada-start-keyline");
  node.setAttribute("aria-hidden", "true");
  node.setAttribute("viewBox", `0 0 ${ship.size} ${ship.size}`);
  const id = `ada-start-keyline-${nextKeyline++}`;
  const filter = document.createElementNS(SVG, "filter");
  filter.setAttribute("id", id);
  filter.setAttribute("color-interpolation-filters", "sRGB");
  const solid = document.createElementNS(SVG, "feComponentTransfer");
  solid.setAttribute("in", "SourceAlpha");
  solid.setAttribute("result", "solid");
  const threshold = document.createElementNS(SVG, "feFuncA");
  threshold.setAttribute("type", "discrete");
  // Alpha under 0.5 (Art's keyline source threshold) maps to 0, and 0.5 or more to 1.
  threshold.setAttribute("tableValues", "0 1");
  solid.append(threshold);
  const grown = document.createElementNS(SVG, "feMorphology");
  grown.setAttribute("in", "solid");
  grown.setAttribute("operator", "dilate");
  grown.setAttribute("radius", String(art.keyline));
  grown.setAttribute("result", "grown");
  const ink = document.createElementNS(SVG, "feFlood");
  ink.setAttribute("flood-color", `#${LIGHT_FIELD.ink.toString(16).padStart(6, "0")}`);
  const cut = document.createElementNS(SVG, "feComposite");
  cut.setAttribute("in2", "grown");
  cut.setAttribute("operator", "in");
  filter.append(solid, grown, ink, cut);
  const defs = document.createElementNS(SVG, "defs");
  defs.append(filter);
  const group = document.createElementNS(SVG, "g");
  group.setAttribute("filter", `url(#${id})`);
  const image = document.createElementNS(SVG, "image");
  image.setAttribute("href", hull);
  image.setAttribute("width", String(ship.size));
  image.setAttribute("height", String(ship.size));
  group.append(image);
  for (const { opacity, points } of polygons) {
    const polygon = document.createElementNS(SVG, "polygon");
    polygon.setAttribute("points", points);
    polygon.setAttribute("fill-opacity", String(opacity));
    group.append(polygon);
  }
  node.append(defs, group);
  return node;
}

/**
 * The homepage ship and its plumes over their one ink keyline, with the hull redrawn inside the
 * occluders of front plumes.
 */
export function titleShipView(art: TitleScreenArt, paint: string | null): readonly Element[] {
  const jetSvg = () => {
    const node = document.createElementNS(SVG, "svg");
    node.classList.add("ada-start-jets");
    node.setAttribute("aria-hidden", "true");
    node.setAttribute("viewBox", `0 0 ${ship.size} ${ship.size}`);
    return node;
  };
  const jets = jetSvg();
  const polygons = jetPolygons(art);
  const front =
    art.frontJets || polygons.some(({ occluders }) => occluders !== undefined) ? jetSvg() : null;
  front?.classList.add("ada-start-jets-front");
  const masks = new Map<string, string>();
  // Include every plume's extent so a mask never clips exhaust outside the sprite frame.
  const coordinates = polygons.flatMap(({ points }) =>
    points.split(" ").map((point) => point.split(",").map(Number)),
  );
  const xs = coordinates.map(([x]) => x!);
  const ys = coordinates.map(([, y]) => y!);
  for (const { fill, occluders, opacity, points } of polygons) {
    const polygon = document.createElementNS(SVG, "polygon");
    polygon.setAttribute("points", points);
    polygon.setAttribute("fill", fill);
    polygon.setAttribute("fill-opacity", String(opacity));
    if (art.frontJets && front) {
      front.append(polygon);
    } else if (occluders !== undefined && front) {
      const signature = JSON.stringify(occluders);
      let id = masks.get(signature);
      if (!id) {
        id = `ada-title-jet-mask-${nextJetMask++}`;
        masks.set(signature, id);
        const mask = document.createElementNS(SVG, "mask");
        mask.setAttribute("id", id);
        mask.setAttribute("maskUnits", "userSpaceOnUse");
        mask.setAttribute("maskContentUnits", "userSpaceOnUse");
        const rect = document.createElementNS(SVG, "rect");
        for (const [name, value] of Object.entries({
          height: Math.max(...ys) - Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          x: Math.min(...xs),
          y: Math.min(...ys),
        })) {
          mask.setAttribute(name, String(value));
          rect.setAttribute(name, String(value));
        }
        rect.setAttribute("fill", "white");
        mask.append(rect);
        for (const points of occluders) {
          const cover = document.createElementNS(SVG, "polygon");
          cover.setAttribute("points", points);
          cover.setAttribute("fill", "black");
          mask.append(cover);
        }
        const defs = document.createElementNS(SVG, "defs");
        defs.append(mask);
        front.append(defs);
      }
      polygon.setAttribute("mask", `url(#${id})`);
      front.append(polygon);
    } else {
      jets.append(polygon);
    }
  }
  const frame = document.createElement("img");
  frame.className = "ada-start-ship";
  frame.alt = "";
  frame.setAttribute("aria-hidden", "true");
  const hull = titleShip(art, paint);
  frame.src = hull;
  const parts: Element[] = [keylineView(art, hull, polygons), jets, frame];
  if (front) {
    parts.push(front);
  }
  if (art.frontJets) {
    const tail = createShipTailView(ship.size);
    tail.root.classList.add("ada-start-jets", "ada-start-tail");
    tail.set(
      frame.src,
      polygons.flatMap(({ occluders }) => occluders ?? []),
    );
    parts.push(tail.root);
  }
  return parts;
}
