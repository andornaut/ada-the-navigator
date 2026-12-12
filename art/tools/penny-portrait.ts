// Penny's portrait sheet: Archie's face-dog-penny (art/sources/face-dog-penny.png, happy,
// neutral and upset 32 px frames) adapted to the story Penny's head. Each frame's crown is a row
// lower and rounded, its forehead a column narrower each side, each ear's outer top corner
// curves in and the collar wraps the neck with the shoulders beside it. Faces are unchanged.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { decodePng } from "@andornaut/art-kit/build/png";
import { crop } from "@andornaut/art-kit/build/raster";
import type { RgbaImage } from "@andornaut/art-kit/build/rgbaImage";

const source = fileURLToPath(new URL("../sources/face-dog-penny.png", import.meta.url));

const FRAME = 32;
/** The head is symmetric about column 16: x mirrors to 32 - x. */
const MIRROR = 32;
const KEYS: Readonly<Record<string, readonly [number, number, number]>> = {
  H: [0x18, 0x14, 0x25],
  o: [0xfe, 0xae, 0x34],
  l: [0xfe, 0xe7, 0x61],
  d: [0xf7, 0x76, 0x22],
  E: [0x73, 0x3e, 0x39],
};
/**
 * Per frame: the ears' top row and the face's top row. The forehead's inlay moves in on the rows
 * between them; rows above the ears, below the new crown, narrow by a column each side.
 */
const FRAMES = [
  { ears: 4, face: 11 },
  { ears: 5, face: 11 },
  { ears: 7, face: 9 },
] as const;
/** The happy frame's crown rows 3 and 4 from column 3: the story Penny's own. */
const HAPPY_CROWN = ["....HHHHHHlllloooHHHHHH....", "...HddddEoooooooooEddddH..."] as const;

export function pennyPortrait(): RgbaImage {
  const sheet = decodePng(readFileSync(source));
  const out = crop({ x: 0, y: 0, width: sheet.width, height: sheet.height }, sheet);
  FRAMES.forEach(({ ears, face }, f) => {
    const at = (x: number, y: number) => (y * sheet.width + f * FRAME + x) * 4;
    const pixel = (image: RgbaImage, x: number, y: number) =>
      [...image.data.subarray(at(x, y), at(x, y) + 4)] as const;
    const set = (x: number, y: number, k: string | readonly number[]) =>
      typeof k !== "string"
        ? out.data.set(k, at(x, y))
        : k === "."
          ? out.data.fill(0, at(x, y), at(x, y) + 4)
          : out.data.set([...KEYS[k]!, 255], at(x, y));
    const is = (image: RgbaImage, x: number, y: number, k: string) =>
      image.data[at(x, y) + 3] === 255 && KEYS[k]!.every((c, i) => image.data[at(x, y) + i] === c);
    // The crown: rows 1 and 2 clear, then a 7 px arc on row 2.
    for (let x = 0; x < FRAME; x++) {
      set(x, 1, ".");
      set(x, 2, x >= 13 && x <= 19 ? "H" : ".");
    }
    let first = ears;
    if (f === 0) {
      HAPPY_CROWN.forEach((row, i) => [...row].forEach((k, x) => set(3 + x, 3 + i, k)));
      first = 5;
    } else {
      // Row 3 rounds the arc out over the source row 2's coat; the rows above the ears narrow.
      for (let x = 0; x < FRAME; x++)
        set(
          x,
          3,
          (x >= 9 && x <= 12) || (x >= 20 && x <= 23)
            ? "H"
            : x >= 13 && x <= 19
              ? pixel(sheet, x <= 16 ? x - 2 : x + 2, 2)
              : ".",
        );
      for (let y = 4; y < ears; y++)
        for (let x = 0; x < FRAME; x++)
          set(
            x,
            y,
            x >= 1 && x <= 15
              ? pixel(sheet, x - 1, y)
              : x === 16
                ? pixel(sheet, x, y)
                : x >= 17 && x <= 30
                  ? pixel(sheet, x + 1, y)
                  : ".",
          );
    }
    // The forehead between the ears: each side's innermost inlay moves a column in.
    for (let y = first; y < face; y++) {
      const inlay = [...Array(FRAME).keys()].filter((x) => is(out, x, y, "E"));
      const left = inlay.filter((x) => x < 16);
      const right = inlay.filter((x) => x > 16);
      if (left.length) {
        const a = Math.max(...left);
        set(a, y, "d");
        set(a + 1, y, "E");
      }
      if (right.length) {
        const b = Math.min(...right);
        set(b, y, "d");
        set(b - 1, y, "E");
      }
    }
    // Each ear's outer top corner curves in.
    const x0 = Math.min(...[...Array(16).keys()].filter((x) => is(sheet, x, ears, "H")));
    for (const x of [x0, x0 + 1]) {
      if (f !== 0) {
        set(x, ears, ".");
        set(MIRROR - x, ears, ".");
      }
      set(x, ears + 1, "H");
      set(MIRROR - x, ears + 1, "H");
    }
    set(x0 - 1, ears + 1, ".");
    set(MIRROR - x0 + 1, ears + 1, ".");
    // The collar wraps the neck, 2 px in from each end, the shoulders beside it.
    for (const y of [25, 26]) {
      set(7, y, pixel(sheet, 7, 27));
      set(8, y, "H");
      set(24, y, "H");
      set(25, y, pixel(sheet, 25, 27));
    }
  });
  return out;
}
