// The pixel-art story scenes the composition producer builds. `node art/tools/pixel-scenes.ts
// <directory>` writes each scene's native PNG and its 1920 by 1080 base for inspection.
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { writePng } from "./paint.ts";
import { CONCERT_HALL } from "./pixel-concert-hall.ts";
import { HOUSE } from "./pixel-house.ts";
import { PARK } from "./pixel-park.ts";
import { exportScene, type PixelScene } from "./pixel-scene.ts";
import { SCHOOL_HALLWAY } from "./pixel-school-hallway.ts";

export const PIXEL_SCENES: readonly PixelScene[] = [PARK, ...HOUSE, SCHOOL_HALLWAY, CONCERT_HALL];

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const directory = process.argv[2];
  if (!directory) throw new Error("Pass an output directory");
  mkdirSync(directory, { recursive: true });
  for (const { draw, id } of PIXEL_SCENES) {
    const canvas = draw();
    writePng(`${directory}/${id}-native.png`, canvas.image(), true);
    writePng(`${directory}/${id}.png`, exportScene(canvas), true);
  }
}
