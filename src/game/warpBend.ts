import { WARP_BEND_FILTER_ID } from "../data/warpView.ts";

const SVG = "http://www.w3.org/2000/svg";
const FIELD_SIDE = 65;
// The 8-bit displacement channels need room for the strongest bend. Decode with the same range.
const FIELD_RANGE = 0.8;

interface Viewport {
  readonly height: number;
  readonly width: number;
}

interface WarpBend {
  readonly height: number;
  readonly svg: SVGSVGElement;
  readonly warp: SVGFEDisplacementMapElement;
  readonly width: number;
}

const bends = new WeakMap<HTMLCanvasElement, WarpBend>();

/** Inverse samples twist around the ship and pull inward at the edges to keep the world filled. */
export function writeWarpBendField({ height, width }: Viewport, data: Uint8ClampedArray): void {
  const scale = Math.max(width, height) * FIELD_RANGE;
  for (let row = 0; row < FIELD_SIDE; row++) {
    const y = (2 * row + 1) / FIELD_SIDE - 1;
    for (let column = 0; column < FIELD_SIDE; column++) {
      const x = (2 * column + 1) / FIELD_SIDE - 1;
      const radius = Math.hypot(x, y);
      const edge = Math.max(Math.abs(x), Math.abs(y));
      const angle = 2.1 * Math.min(1, 2 * radius) * (1 - edge ** 2) ** 2;
      const inward = 1 - 0.12 * radius ** 2;
      const sampleX = inward * (x * Math.cos(angle) - y * Math.sin(angle));
      const sampleY = inward * (x * Math.sin(angle) + y * Math.cos(angle));
      const offset = (row * FIELD_SIDE + column) * 4;
      data[offset] = 128 + (127 * width * (sampleX - x)) / scale;
      data[offset + 1] = 128 + (127 * height * (sampleY - y)) / scale;
      data[offset + 3] = 255;
    }
  }
}

function createBend({ height, width }: Viewport, document: Document): WarpBend | undefined {
  const field = document.createElement("canvas");
  field.width = FIELD_SIDE;
  field.height = FIELD_SIDE;
  const context = field.getContext("2d");
  if (!context) {
    return undefined;
  }
  const image = context.createImageData(FIELD_SIDE, FIELD_SIDE);
  writeWarpBendField({ height, width }, image.data);
  context.putImageData(image, 0, 0);

  const svg = document.createElementNS(SVG, "svg");
  svg.classList.add("ada-warp-filter");
  svg.setAttribute("aria-hidden", "true");
  const filter = document.createElementNS(SVG, "filter");
  filter.id = WARP_BEND_FILTER_ID;
  filter.setAttribute("color-interpolation-filters", "sRGB");
  const texture = document.createElementNS(SVG, "feImage");
  const region = { height: "100%", width: "100%", x: "0%", y: "0%" };
  for (const [name, value] of Object.entries(region)) {
    filter.setAttribute(name, value);
    texture.setAttribute(name, value);
  }
  texture.setAttribute("href", field.toDataURL());
  texture.setAttribute("preserveAspectRatio", "none");
  // The byte midpoint 128 maps to exactly 0.5, the SVG filter's neutral displacement.
  const channels = document.createElementNS(SVG, "feComponentTransfer");
  channels.setAttribute("result", "bend");
  for (const name of ["feFuncR", "feFuncG"] as const) {
    const channel = document.createElementNS(SVG, name);
    channel.setAttribute("type", "linear");
    channel.setAttribute("slope", String(255 / 254));
    channel.setAttribute("intercept", String(-1 / 254));
    channels.append(channel);
  }
  const warp = document.createElementNS(SVG, "feDisplacementMap");
  warp.setAttribute("in", "SourceGraphic");
  warp.setAttribute("in2", "bend");
  warp.setAttribute("xChannelSelector", "R");
  warp.setAttribute("yChannelSelector", "G");
  filter.append(texture, channels, warp);
  svg.append(filter);
  return { height, svg, warp, width };
}

/** One compositor filter for the active world layer, rebuilt only when its viewport changes. */
export function setWarpBend(host: HTMLElement, canvas: HTMLCanvasElement, amount: number): void {
  let bend = bends.get(canvas);
  if (amount === 0) {
    bend?.svg.remove();
    bends.delete(canvas);
    return;
  }
  const { clientHeight: height, clientWidth: width } = host;
  if (!bend || bend.width !== width || bend.height !== height) {
    bend?.svg.remove();
    bends.delete(canvas);
    if (width === 0 || height === 0) {
      return;
    }
    bend = createBend({ height, width }, host.ownerDocument);
    if (!bend) {
      return;
    }
    host.append(bend.svg);
    bends.set(canvas, bend);
  }
  bend.warp.setAttribute("scale", String(Math.max(width, height) * FIELD_RANGE * amount));
}
