// The storybook data the composition producer does not build: the rock glow transition and the
// galaxy map's Ada and Penny sprites on its ground strip. `node art/tools/storybook.ts` writes
// the two sprites to public/art/story/, their root manifest rows and story-transition.json.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { adaSkywatch, pennySitting, type Sprite } from "./family-sprites.ts";
import { editManifest } from "./manifest.ts";
import { type RgbaImage, writePng } from "./paint.ts";
import { json } from "./projection.ts";
import { FIGURES as ROUTE_FIGURES } from "./route-sky.ts";

const art = fileURLToPath(new URL("../../public/art/", import.meta.url));

/* Rock glow transition: the rock's glow washes Ada's room, then the ship from outside */

// Each step cross-fades from the previous image to its background over fadeMs, then holds;
// fadeMs 0 is a cut. The aboard backdrop is aboard.ts's `aboard`.
const step = (background: string, fadeMs: number, holdMs: number) => ({
  background,
  fadeMs,
  holdMs,
});
// The glow from a room to the aboard backdrop, which every aboard page shares, standing or
// seated. Needle boards from the recorder room, whose frames keep the recorder on the desk.
const rockGlow = (room = "story-ada-room") => ({
  from: room,
  steps: [
    step(`${room}-glow-1`, 320, 0),
    step(`${room}-glow-2`, 320, 0),
    step(`${room}-glow-3`, 400, 480),
    step("aboard", 0, 0),
  ],
  reducedMotion: [step("aboard", 400, 0)],
});

const TRANSITION = {
  version: 1,
  rockGlow: rockGlow(),
  rockGlowRecorder: rockGlow("story-ada-room-recorder"),
  rockGlowInvitations: rockGlow("story-ada-room-invitations"),
  rockGlowParty: rockGlow("story-ada-room-party"),
};

/* The galaxy map's pixel sprites over its ground */

const SKYWATCH_ID = "story-ada-skywatch";
const PENNY_SITTING_ID = "story-penny-sitting";

const storyPath = (id: string) => `/art/story/${id.replace(/^story-/, "")}.png`;

interface Placed {
  image: RgbaImage;
  at: { x: number; y: number };
  scale: number;
}

// Top-left, in whole logical px, for a sprite at `scale` whose foot centre (its centre line, on
// its bottom row) stands on the canvas point `p`.
const standing = ({ image, centre }: Sprite, p: { x: number; y: number }, scale: number) => ({
  x: Math.round(p.x - centre * scale),
  y: Math.round(p.y) - image.height * scale,
});

// Ada and Penny on the route-ground canvas, each standing on her foot point at scale 1.
function skywatchSprites(): Record<string, Placed> {
  const ada = adaSkywatch();
  const penny = pennySitting();
  return {
    [SKYWATCH_ID]: { image: ada.image, at: standing(ada, ROUTE_FIGURES.ada, 1), scale: 1 },
    [PENNY_SITTING_ID]: {
      image: penny.image,
      at: standing(penny, ROUTE_FIGURES.penny, 1),
      scale: 1,
    },
  };
}

const spriteEntry = (id: string, { at, image, scale }: Placed) => ({
  id,
  path: storyPath(id),
  width: image.width,
  height: image.height,
  displayWidth: image.width * scale,
  displayHeight: image.height * scale,
  facing: "front",
  pivot: { x: 0, y: 0 },
  at,
  scale,
  sampling: "nearest",
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const sprites = skywatchSprites();
  for (const [id, { image }] of Object.entries(sprites)) {
    writePng(`${art}${storyPath(id).slice("/art/".length)}`, image);
  }
  // Each sprite's row keeps its place among the story rows.
  editManifest("core", (manifest) => {
    manifest.assets = manifest.assets.map((asset) =>
      sprites[asset.id] ? spriteEntry(asset.id, sprites[asset.id]!) : asset,
    );
  });
  writeFileSync(`${art}story-transition.json`, json(TRANSITION));
}
