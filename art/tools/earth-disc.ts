// The Use disc's Earth faces for Go home (art/controls.md "Use disc"): the Kit's ring round a
// globe seen over the Americas. Go home has no in-world callout, so the symbol is drawn here and
// not in the game's USE_SYMBOLS.
import { TOUCH_RING_FRAME, touchRingLayers } from "@andornaut/game-kit/runtime/ui/touchChrome";
import type { ChromePixelLayer } from "@andornaut/game-kit/runtime/ui/vectorChrome";

import { TOUCH_CHROME_COLOURS, type UseDiscPose } from "../../src/ui/touchChrome.ts";

const CENTRE = { x: TOUCH_RING_FRAME / 2, y: TOUCH_RING_FRAME / 2 };
const RADIUS = 18;
const SEA = 0x0099db;
const LAND = 0x63c74d;

// Land outlines in the 75 px frame, inside the globe's edge.
const LANDS: readonly (readonly (readonly [number, number])[])[] = [
  // North America
  [
    [29.9, 21.9],
    [31.7, 21.5],
    [31.9, 22],
    [32.6, 22.6],
    [35.3, 22.8],
    [36.3, 23.7],
    [34.1, 25.2],
    [34.1, 26],
    [35.7, 26.9],
    [36.1, 27.7],
    [36.9, 25.4],
    [38.5, 25.7],
    [40.6, 27.6],
    [38, 29.9],
    [35.1, 33.4],
    [35.2, 35.3],
    [34.3, 33.6],
    [30.8, 33.9],
    [30.4, 36.4],
    [32.3, 36.6],
    [33.1, 36.4],
    [32.7, 38.2],
    [34.1, 39],
    [34.7, 40.6],
    [36, 40.6],
    [35.3, 41.5],
    [28.2, 36.3],
    [27.4, 32.9],
    [26.4, 31],
    [26.8, 28.5],
    [28.3, 26.5],
    [28.5, 25.2],
    [29, 24],
    [27.8, 23.5],
  ],
  // South America
  [
    [35.6, 40.6],
    [37.5, 39.4],
    [41.2, 40.2],
    [44.2, 42.1],
    [48.3, 43.7],
    [46.9, 47],
    [43.2, 50.5],
    [39, 53.5],
    [38.2, 54.7],
    [36.9, 53.9],
    [37.8, 50.9],
    [37.8, 48.1],
    [34.7, 44.5],
  ],
  // West Africa
  [
    [51.3, 34.3],
    [51.3, 32.4],
    [51.1, 30.6],
    [51.4, 29.4],
    [51.5, 28.2],
    [52.9, 30.4],
    [53.9, 32.7],
    [54.6, 35.1],
    [55, 37.5],
    [53.6, 38.7],
    [51.9, 36.8],
  ],
  // Greenland
  [
    [38, 21.3],
    [39.5, 21],
    [42.2, 22.6],
    [42.3, 23.8],
    [41.9, 25.1],
    [38.1, 22.4],
    [37.8, 22.1],
  ],
];

/**
 * One Earth face, painted in order: the ring, the globe's 1 px ink edge, the sea and the land.
 * At rest the sea is blue and the land green. Pressed, held and refused draw the sea in the
 * ring's colour with ink land. The press frame grows only the ring.
 */
export function earthDiscLayers(pose: UseDiscPose): readonly ChromePixelLayer[] {
  const { cream, ink, refusal, white } = TOUCH_CHROME_COLOURS;
  const colour = pose === "rest" ? cream : pose === "refused" ? refusal : white;
  const rest = pose === "rest";
  return [
    ...touchRingLayers(TOUCH_CHROME_COLOURS, { colour, grow: pose === "press" ? 1 : 0 }),
    { centre: CENTRE, colour: ink, kind: "disc", radius: RADIUS + 1 },
    { centre: CENTRE, colour: rest ? SEA : colour, kind: "disc", radius: RADIUS },
    ...LANDS.map((land): ChromePixelLayer => ({
      colour: rest ? LAND : ink,
      grow: 0,
      kind: "polygon",
      points: land.map(([x, y]) => ({ x, y })),
    })),
  ];
}
