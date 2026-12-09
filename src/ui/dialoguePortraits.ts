import { keysOf } from "@andornaut/game-kit/runtime/records";
import { createDecodedImageCache } from "@andornaut/game-kit/runtime/web/ui/dom/imageReady";

import { CAPITAL_CAPTAINS } from "../data/capitalCaptains.ts";
import {
  CAST,
  castFrames,
  type CastKey,
  castPortrait,
  type CastPortraitSheet,
  SPEAKER_CAST,
  STORY_CAST,
} from "../data/cast.ts";
import { ARCHIE_NAMED, type Mood, SPEAKERS } from "../data/conversations.ts";
import type { ConversationLineView } from "./conversation/index.ts";
import { COLOURS, units } from "./layout/index.ts";

export const COMPACT_PORTRAITS = {
  ada: { frames: 2, moods: { happy: 0, neutral: 1 }, url: "/art/portraits/ada-compact.png" },
  archie: {
    frames: 10,
    speaking: { named: [6, 7, 8, 9], unknown: [1, 2, 3, 4] },
    url: "/art/portraits/archie-compact.png",
  },
  astra: { frames: 5, speaking: [1, 2, 3, 4], url: "/art/portraits/astra-compact.png" },
  penny: {
    frames: 3,
    moods: { happy: 0, neutral: 1, upset: 2 },
    url: "/art/portraits/penny-compact.png",
  },
} as const;

/** The tab fill of a story speaker with no tab of their own, unnamed Archie's. */
export const AWAITING_TAB = COLOURS.supporting;

/** Each speaking frame's time. */
export const SPEAKING_FRAME_MS = 120;

const PORTRAIT_CROP_IMAGE = "--ada-portrait-crop-image";
const portraitPages = new WeakMap<Document, ReturnType<typeof createDecodedImageCache>>();
const portraitCrops = new Map<string, Promise<string>>();
const selectedCrops = new WeakMap<HTMLElement, CastPortraitSheet>();

function readPortraitPage(document: Document, url: string): Promise<HTMLImageElement> {
  let load = portraitPages.get(document);
  if (!load) {
    load = createDecodedImageCache(document);
    portraitPages.set(document, load);
  }
  return load(url);
}

/** A packed crop is decoded at its original size so CSS retains the authored frame offsets. */
export function selectPortraitCrop(face: HTMLElement, sheet: CastPortraitSheet | undefined): void {
  const crop = sheet?.crop;
  if (!sheet || !crop) {
    selectedCrops.delete(face);
    return;
  }
  if (selectedCrops.get(face) === sheet) {
    return;
  }
  selectedCrops.set(face, sheet);
  face.style.removeProperty(PORTRAIT_CROP_IMAGE);
  const document = face.ownerDocument;
  const { height, width, x, y } = crop;
  const cropKey = `${sheet.url}#${x},${y},${width},${height}`;
  let image = portraitCrops.get(cropKey);
  if (!image) {
    image = readPortraitPage(document, sheet.url).then((page) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      // This scratch crop is serialized immediately and never displayed as a canvas.
      const context = canvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        throw new Error("Unable to read the portrait crop");
      }
      context.drawImage(page, x, y, width, height, 0, 0, width, height);
      return `url("${canvas.toDataURL()}")`;
    });
    portraitCrops.set(cropKey, image);
    void image.catch(() => portraitCrops.delete(cropKey));
  }
  void image.then(
    (url) => {
      if (selectedCrops.get(face) === sheet) {
        face.style.setProperty(PORTRAIT_CROP_IMAGE, url);
      }
    },
    () => undefined,
  );
}

/** Scale a source frame to the existing square portrait slot. */
export function portraitBackground(sheet: CastPortraitSheet, image: number, frame = 0): string {
  const { crop, frames, url } = sheet;
  const source = crop ? `var(${PORTRAIT_CROP_IMAGE}, none)` : `url('${url}')`;
  const x = frame ? units(-frame * image) : "0";
  return `${source} ${x} 0 / ${units(frames * image)} ${units(image)} no-repeat`;
}

/**
 * The sheet frame the box shows for line: Ada's or Penny's mood (neutral where the sheet has no
 * such mood), or Astra's or Archie's speaking loop timed from the line's start, held on its
 * first frame under reduced motion.
 */
export function portraitFrame(
  reducedMotion: boolean,
  line: Pick<ConversationLineView, "elapsed" | "mood" | "named" | "speaker">,
): number {
  const loop = (frames: readonly number[]): number =>
    frames[
      reducedMotion
        ? 0
        : Math.floor((line.elapsed * 1000) / SPEAKING_FRAME_MS + 1e-9) % frames.length
    ]!;
  if (line.speaker === "ada" || line.speaker === "penny") {
    const moods: Readonly<Partial<Record<Mood, number>>> = COMPACT_PORTRAITS[line.speaker].moods;
    return moods[line.mood] ?? moods.neutral!;
  }
  if (SPEAKER_CAST[line.speaker]) {
    return castFrames(SPEAKER_CAST[line.speaker]!).neutral;
  }
  if (line.speaker === "astra") {
    return loop(COMPACT_PORTRAITS.astra.speaking);
  }
  return line.speaker === "archie"
    ? loop(COMPACT_PORTRAITS.archie.speaking[line.named ? "named" : "unknown"])
    : -1;
}

// Each speaker's name tab fill (art/controls.md "Conversation box").
export const TAB_COLOURS = {
  ada: COLOURS.adaBlue,
  archie: COLOURS.supporting,
  archieNamed: COLOURS.archieTab,
  astra: COLOURS.astraTab,
  penny: COLOURS.jobOrange,
  ...Object.fromEntries(Object.keys(CAPITAL_CAPTAINS).map((speaker) => [speaker, AWAITING_TAB])),
  ...Object.fromEntries(
    Object.entries(SPEAKER_CAST).map(([speaker, key]) => [speaker, CAST[key].tab]),
  ),
} as Readonly<Record<string, string>>;

/** Semantic family addresses keep their dialogue text while profiles supply the name tabs. */
export const FAMILY_PORTRAITS = {
  dad: { address: "Dad", frames: 2, name: "Bini", neutral: 1, url: "/art/portraits/mr-b.png" },
  mom: { address: "Mom", frames: 2, name: "Trista", neutral: 1, url: "/art/portraits/trista.png" },
} as const;

export function familyPortrait(name: string | undefined): keyof typeof FAMILY_PORTRAITS | null {
  return (
    keysOf(FAMILY_PORTRAITS).find(
      (key) =>
        name === key ||
        name === FAMILY_PORTRAITS[key].address ||
        name === FAMILY_PORTRAITS[key].name,
    ) ?? null
  );
}

export function storySpeakerName(name: string): string {
  const family = familyPortrait(name);
  return family ? FAMILY_PORTRAITS[family].name : name;
}

// The speakers with a portrait sheet: the conversation box's own and the cast's.
export type StoryPortraitId =
  keyof typeof COMPACT_PORTRAITS | keyof typeof FAMILY_PORTRAITS | CastKey;

// The cast keys whose story pages speak (data/cast.ts STORY_CAST).
const STORY_CAST_KEYS = keysOf(CAST);

// Each speaker's 32 portrait sheet for the storybook panel (art/conversation.md "Sizes"): the same
// frames as the compact sheet, drawn at 2x in the 68 frame.
export const STORY_PORTRAITS: Readonly<Partial<Record<StoryPortraitId, CastPortraitSheet>>> = {
  ada: { frames: 2, url: "/art/portraits/ada.png" },
  archie: { frames: 10, url: "/art/portraits/archie.png" },
  astra: { frames: 5, url: "/art/portraits/astra.png" },
  penny: { frames: 3, url: "/art/portraits/penny.png" },
  ...FAMILY_PORTRAITS,
  ...Object.fromEntries(STORY_CAST_KEYS.map((key) => [key, castPortrait(key, false)])),
};

/** A story page speaker with a portrait, on its side, with whether Archie is named. */
export interface StoryPortrait {
  readonly named: boolean;
  readonly side: "left" | "right";
  readonly speaker: StoryPortraitId;
}

/** The portrait for a page's speaker name; null for narration or a speaker Art has not drawn. */
export function storyPortrait(name: string | undefined): StoryPortrait | null {
  const family = familyPortrait(name);
  if (family) {
    return { named: false, side: "right", speaker: family };
  }
  if (name === ARCHIE_NAMED.name) {
    return { named: true, side: SPEAKERS.archie.side, speaker: "archie" };
  }
  const cast =
    name === undefined
      ? undefined
      : (STORY_CAST[name] ??
        (Object.entries(CAST).find(([, member]) => member.name === name)?.[0] as
          CastKey | undefined));
  if (cast) {
    return { named: false, side: "right", speaker: cast };
  }
  const speaker = keysOf(COMPACT_PORTRAITS).find((id) => SPEAKERS[id].name === name);
  return speaker ? { named: false, side: SPEAKERS[speaker].side, speaker } : null;
}

// The tab fills of speakers who appear only on story pages (art/controls.md).
export const STORY_TAB_COLOURS: Readonly<Record<string, string>> = {
  Dad: COLOURS.dadTab,
  Mom: COLOURS.momTab,
};

/** The speaker's name tab fill: their story, cast or conversation tab, or the neutral one. */
export function storyTabColour(name: string): string {
  const family = familyPortrait(name);
  const story = STORY_TAB_COLOURS[family ? FAMILY_PORTRAITS[family].address : name];
  if (story) {
    return story;
  }
  const cast =
    STORY_CAST[name] ??
    (Object.entries(CAST).find(([, member]) => member.name === name)?.[0] as CastKey | undefined);
  if (cast) {
    return CAST[cast].tab;
  }
  if (name === ARCHIE_NAMED.name) {
    return TAB_COLOURS.archieNamed ?? AWAITING_TAB;
  }
  const speaker = keysOf(SPEAKERS).find((id) => SPEAKERS[id].name === name);
  return (speaker && TAB_COLOURS[speaker]) ?? AWAITING_TAB;
}

/**
 * The sheet frame a page's portrait shows elapsed seconds after the page appears: a cast
 * member's one neutral frame, Ada's and Penny's neutral face, or Astra's or Archie's
 * speaking loop at 120 ms a frame, held on its first frame under reduced motion.
 */
export function storyPortraitFrame(
  reducedMotion: boolean,
  portrait: StoryPortrait,
  elapsed: number,
): number {
  const { speaker } = portrait;
  if (speaker === "mom" || speaker === "dad") {
    return FAMILY_PORTRAITS[speaker].neutral;
  }
  if (!Object.hasOwn(COMPACT_PORTRAITS, speaker)) {
    return castFrames(speaker as CastKey).neutral;
  }
  return portraitFrame(reducedMotion, {
    ...portrait,
    elapsed,
    mood: "neutral",
    speaker: speaker as keyof typeof COMPACT_PORTRAITS,
  });
}
