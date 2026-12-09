// The close X and the switch as smooth vectors (art/controls.md, Cards and modals and Switch):
// the silhouettes, state cues and colours of the ui-close and ui-switch sheets, drawn as round-cap
// strokes, a stadium and circles instead of whole pixels.
// ui-close.svg is the X alone in black, a mask the runtime fills with each state's colour.
// ui-switch-{on,off}[-disabled].svg are full-colour 32 x 16 frames.
// Usage: node art/tools/control-glyphs-svg.ts
import { INK } from "./palette.ts";
import { svgText } from "./svg-text.ts";
import { writeUiIcon } from "./ui-icon-sources.ts";

const svg = (width: number, height: number, body: string) =>
  svgText(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">${body}</svg>`,
    2,
  );

// The close X spans 6 to 18 on its 24 frame, a 2.2 stroke with round caps, as the raster X's
// three-pixel diagonal runs.
const CLOSE = { from: 7.1, to: 16.9, stroke: 2.2 } as const;
writeUiIcon(
  "ui-close",
  svg(
    24,
    24,
    `<path d="M${CLOSE.from} ${CLOSE.from} ${CLOSE.to} ${CLOSE.to}M${CLOSE.to} ${CLOSE.from} ${CLOSE.from} ${CLOSE.to}" fill="none" stroke="#000" stroke-width="${CLOSE.stroke}" stroke-linecap="round"/>`,
  ),
);

const COLOURS = {
  on: { track: "#2f7d76", edge: "#1f5a55" },
  off: { track: "#57536e", edge: "#403d55" },
  knob: "#ffffff",
  shade: "#c9c4d8",
  face: "#2f2d3d",
  mark: "#9a96ad",
} as const;

// The ink stadium is 2 wide at the ends and 1 at the top and bottom; the track's top row takes
// the edge colour.
const [WIDTH, HEIGHT] = [32, 16];
const TRACK = { x: 2, y: 1, rx: 7 } as const;
const trackWidth = WIDTH - 2 * TRACK.x;
const trackHeight = HEIGHT - 2 * TRACK.y;
const edgeRun = Math.sqrt(TRACK.rx ** 2 - (TRACK.rx - 1) ** 2);
const [left, right] = [TRACK.x + TRACK.rx, WIDTH - TRACK.x - TRACK.rx];
const edge = `M${left - edgeRun} ${TRACK.y + 1}A${TRACK.rx} ${TRACK.rx} 0 0 1 ${left} ${TRACK.y}H${right}A${TRACK.rx} ${TRACK.rx} 0 0 1 ${right + edgeRun} ${TRACK.y + 1}Z`;

// The knob: a 1 px ink ring of outer radius 5.75, 8.5 from the track's near end. Its lower-right
// segment beyond the diagonal 2.6 from the centre takes the shade: 12 px², as on the raster knob.
const KNOB = { inset: 8.5, radius: 5.25, ring: 1, shadeAt: 2.6 } as const;
function shade(cx: number, cy: number): string {
  const r = KNOB.radius;
  const foot = KNOB.shadeAt / Math.SQRT2;
  const half = Math.sqrt(r ** 2 - KNOB.shadeAt ** 2) / Math.SQRT2;
  return `M${cx + foot + half} ${cy + foot - half}A${r} ${r} 0 0 1 ${cx + foot - half} ${cy + foot + half}Z`;
}

// The tick and cross are 1.5 round-cap strokes: on the track beside the knob, or in the disabled
// face on the knob itself.
const MARK_STROKE = 1.5;
const tick = (dx: number) => `M${4.6 + dx} 9.1 ${6.5 + dx} 11 ${11.4 + dx} 6.1`;
const cross = (dx: number) =>
  `M${19.6 + dx} 5.6 ${23.4 + dx} 10.4M${23.4 + dx} 5.6 ${19.6 + dx} 10.4`;

for (const on of [true, false]) {
  for (const disabled of [false, true]) {
    const track = on ? COLOURS.on : COLOURS.off;
    const cx = on ? WIDTH - KNOB.inset : KNOB.inset;
    const cy = HEIGHT / 2;
    // The mark's own centre is 7.5 (tick) or 21.5 (cross); disabled, it moves onto the knob.
    const mark = on ? tick(disabled ? cx - 7.5 : 0) : cross(disabled ? cx - 21.5 : 0);
    const body = [
      `<rect width="${WIDTH}" height="${HEIGHT}" rx="${HEIGHT / 2}" fill="#${INK}"/>`,
      `<rect x="${TRACK.x}" y="${TRACK.y}" width="${trackWidth}" height="${trackHeight}" rx="${TRACK.rx}" fill="${disabled ? COLOURS.face : track.track}"/>`,
      disabled ? "" : `<path d="${edge}" fill="${track.edge}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${KNOB.radius}" fill="${disabled ? COLOURS.mark : COLOURS.knob}"/>`,
      disabled ? "" : `<path d="${shade(cx, cy)}" fill="${COLOURS.shade}"/>`,
      `<circle cx="${cx}" cy="${cy}" r="${KNOB.radius}" fill="none" stroke="#${INK}" stroke-width="${KNOB.ring}"/>`,
      `<path d="${mark}" fill="none" stroke="${disabled ? COLOURS.face : COLOURS.knob}" stroke-width="${MARK_STROKE}" stroke-linecap="round" stroke-linejoin="round"/>`,
    ].join("");
    writeUiIcon(
      `ui-switch-${on ? "on" : "off"}${disabled ? "-disabled" : ""}`,
      svg(WIDTH, HEIGHT, body),
    );
  }
}
