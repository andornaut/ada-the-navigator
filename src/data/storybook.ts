import { GALAXY_ID } from "./galaxies.ts";
import type { AboardBackground, ArtBackground, Background, GalaxyNumber } from "./types.ts";

export type { AboardBackground, ArtBackground, Background } from "./types.ts";

/** Each chapter's Earth scenes and their locations. */
export const CHAPTER_BACKGROUNDS: Readonly<
  Partial<
    Record<
      GalaxyNumber,
      {
        readonly closing: Background;
        readonly opening: Background;
        readonly resolution: Background;
      }
    >
  >
> = {
  1: { closing: "gardenLot", opening: "grandmaGarden", resolution: "gardenLot" },
  2: { closing: "schoolyardFriends", opening: "schoolHallway", resolution: "schoolyardFriends" },
  3: { closing: "park", opening: "frontDoor", resolution: "frontDoor" },
  4: { closing: "concertHall", opening: "adaRoomRecorder", resolution: "adaRoomRecorder" },
  5: {
    closing: "grandmaGardenReplanted",
    opening: "grandmaGardenSpilled",
    resolution: "grandmaGardenSpilled",
  },
  6: { closing: "adaRoomNightGlowing", opening: "adaRoomPartyAda", resolution: "gardenLotRain" },
};

/**
 * Each location's background in Art's root manifest, by asset id (art/storybook.md). Ada's room
 * through the overnight recharge is night, asleep (a composite: the night with the sleeping
 * figures over it) and morning (a composite: Ada's waking sprite over it); the concert hall is a
 * composite with Ada's playing sprite.
 */
export const BACKGROUND_ART: Readonly<Record<ArtBackground, string>> = {
  adaRoom: "story-ada-room",
  adaRoomInvitations: "story-ada-room-invitations",
  adaRoomMorning: "story-ada-room-morning",
  adaRoomMorningCats: "story-ada-room-morning-cats",
  adaRoomNight: "story-ada-room-night",
  adaRoomNightGlowing: "story-ada-room-night-glowing",
  adaRoomParty: "story-ada-room-party",
  adaRoomPartyAda: "story-ada-room-party-ada",
  adaRoomRecorder: "story-ada-room-recorder",
  adaRoomRecorderDad: "story-ada-room-recorder-dad",
  adaRoomSleep: "story-ada-room-sleep",
  adaRoomUnpolished: "story-ada-room-unpolished",
  adaRoomUnpolishedCats: "story-ada-room-unpolished-cats",
  concertHall: "story-concert-hall",
  frontDoor: "story-front-door",
  frontDoorMom: "story-front-door-mom",
  gardenLot: "story-community-garden",
  gardenLotRain: "story-community-garden-rain",
  grandmaGarden: "story-grandma-garden",
  grandmaGardenReplanted: "story-grandma-garden-replanted",
  grandmaGardenSpilled: "story-grandma-garden-spilled",
  kitchen: "story-kitchen",
  park: "story-park",
  schoolHallway: "story-school-hallway",
  schoolyard: "story-schoolyard",
  schoolyardFriends: "story-schoolyard-friends",
};

/** The aboard pages, which draw the title ship over the galaxy's live field (art/aboard.md). */
export const ABOARD_BACKGROUNDS: readonly AboardBackground[] = ["aboard", "aboardEmergency"];

/** Whether a page is set aboard, with no background image. */
export function isAboard(background: Background): background is AboardBackground {
  return (ABOARD_BACKGROUNDS as readonly Background[]).includes(background);
}

/**
 * The ids Art's story transitions (story-transition.json) give the aboard pages' field and ship,
 * which a transition cuts or fades to as it would to an image.
 */
export const ABOARD_STEP_IDS: Readonly<Record<AboardBackground, string>> = {
  aboard: "aboard",
  aboardEmergency: "aboard-emergency",
};

/** A background's id in Art's story files: its manifest image's, or an aboard step's. */
export function backgroundId(background: Background): string {
  return isAboard(background) ? ABOARD_STEP_IDS[background] : BACKGROUND_ART[background];
}

/**
 * The overnight recharge's sleep scene (gameplay/rules.md): 2 to 3 seconds that a tap skips
 * after a moment. It lasts as long as Art's overnight sequence (story-overnight.json), or its
 * reduced-motion one; `seconds` holds while that art is missing.
 */
export const OVERNIGHT_SLEEP = { seconds: 2.5, skipAfterSeconds: 0.5 } as const;

/** Astra's speaker name. */
export const ASTRA = "Astra";

/** One galaxy in galaxy selection, after Chibi's stage cards. */
export interface GalaxyCard {
  /** Gameplay's flavor line (player-copy.md). */
  readonly flavor: string;
  /** The galaxy's numeric id. */
  readonly galaxy: GalaxyNumber;
  /** The galaxy's stable id (galaxies.ts GALAXY_ID), which also names its preview cards. */
  readonly id: string;
  readonly name: string;
}

/**
 * The six galaxies in route order (galaxies.ts). Needle, Andromeda and Phantom are placeholders
 * under Art's ids, so their art replaces them in place.
 */
export const GALAXIES: readonly GalaxyCard[] = [
  {
    flavor: "Scattered outposts grow, build and salvage, each on their own.",
    galaxy: 1,
    id: GALAXY_ID[1],
    name: "Sunflower",
  },
  {
    flavor: "Swirling debris, and a song somewhere in the dark.",
    galaxy: 3,
    id: GALAXY_ID[3],
    name: "Whirlpool",
  },
  {
    flavor: "A thin silver line of stars, where nothing can be rushed.",
    galaxy: 4,
    id: GALAXY_ID[4],
    name: "Needle",
  },
  {
    flavor: "A great bright spiral, close enough to feel like a neighbor.",
    galaxy: 5,
    id: GALAXY_ID[5],
    name: "Andromeda",
  },
  {
    flavor: "A busy mining hub where every rock is worth something.",
    galaxy: 2,
    id: GALAXY_ID[2],
    name: "Cartwheel",
  },
  {
    flavor: "Faint and ghostly, and something in it is watching.",
    galaxy: 6,
    id: GALAXY_ID[6],
    name: "Phantom",
  },
];

/** A galaxy's selector card. */
export function galaxyCard(galaxy: GalaxyNumber): GalaxyCard {
  return GALAXIES.find((card) => card.galaxy === galaxy)!;
}
