import {
  LANDMARK_GALAXIES,
  LANDMARK_NAME_FORMAT,
  LANDMARK_WORDS,
  landmarkKinds,
  landmarkNameKey,
} from "../data/jobs.ts";
import { type LabelKey, labelKey } from "../data/labels.ts";

/** Test support: every name a layout can give a landmark, with and without a qualifier word. */
export const everyLandmarkName = (label: (key: LabelKey) => string): string[] =>
  LANDMARK_GALAXIES.flatMap((galaxy) =>
    landmarkKinds(galaxy).flatMap((kind) =>
      [1, 2, 3, 4].flatMap((nth) => {
        const base = label(labelKey(landmarkNameKey(galaxy, kind, nth)));
        return [
          base,
          ...LANDMARK_WORDS.map((word) =>
            LANDMARK_NAME_FORMAT.replace("{baseName}", base).replace("{landmarkWord}", word),
          ),
        ];
      }),
    ),
  );
