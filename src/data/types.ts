import type { DifficultyTuning } from "./difficulty.ts";
import type { Labels } from "./labels.ts";
import type { ShipPhysics } from "./shipPhysics.ts";

export interface Vec {
  x: number;
  y: number;
}

export type GalaxyNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type Weapon =
  "laser" | "rapidMissile" | "multiLaser" | "heavyMissile" | "scattershot" | "phaser";
/** Weapons only enemies carry (gameplay/ships.md "Enemy weapons"). */
export type EnemyOnlyWeapon = "chargedLance" | "mineLayer" | "ringBurst";
/** Any weapon an enemy fires: the shared weapons and the enemy-only ones. */
export type EnemyWeapon = Weapon | EnemyOnlyWeapon;
/** A weapon level; level 1 is the base and levels 2 and 3 are bought or reached by position. */
/** Equipped enemy tier. Ada's combat levels are defined by the weapon catalogue. */
export type WeaponLevel = 1 | 2 | 3;

/**
 * Asteroid ricochet values. Two touching rocks share an impulse along the contact normal of
 * their drawn outlines, each changing velocity by the impulse over its mass, its drawn area.
 */
export interface RockRicochet {
  /** Share of the closing speed along the contact normal that the rocks separate with. */
  readonly restitution: number;
  /** The fastest a rock leaves a ricochet, in world units per second. */
  readonly maxSpeed: number;
  /** Seconds a struck static rock drifts, slowing evenly, before it rests where it settles. */
  readonly settleSeconds: number;
}

/** Text that recalls a saved Earth answer: a line per answer, in choice order, or the plain one. */
export interface RecalledText {
  readonly answers: readonly [string, string];
  /** The galaxy whose chapter asked. */
  readonly galaxy: GalaxyNumber;
  /** Shown while the choice has no saved answer. */
  readonly plain: string;
  /** Which of the chapter's two choices it recalls. */
  readonly scene: "opening" | "resolution";
}
/** An Earth page's text, the same for everyone or by an earlier answer. */
export type EarthText = string | RecalledText;
/** An Earth page beside a chapter's choices; narration has no speaker. */
export interface EarthLine {
  /** Where the page is; its scene's location unless given. */
  readonly background?: Background;
  readonly speaker?: string;
  readonly text: EarthText;
}

/** A chapter's Earth scenes. */
export interface EarthChapter {
  readonly earthTitle: string;
  readonly opening: EarthText;
  /** One branch page per opening choice, in choice order, before the story rejoins. */
  readonly openingBranches: readonly [string, string];
  readonly openingChoices: readonly [string, string];
  /** Pages after either branch page, where the story rejoins, each at its own location. */
  readonly openingRejoin?: readonly EarthLine[];
  /** Ada's room on the way aboard after the opening; the ordinary text unless given. */
  readonly room?: EarthText;
  /** A page before the resolution's choice page. */
  readonly resolutionArrival?: EarthText;
  readonly resolution: EarthText;
  /** One branch page per resolution choice, in choice order, before the closing. */
  readonly resolutionBranches: readonly [string, string];
  readonly resolutionChoices: readonly [string, string];
  /** Ordered pages after either resolution branch. */
  readonly resolutionRejoin?: readonly EarthLine[];
  readonly closing: EarthText;
  /** Ordered speaker pages after the chapter's closing narration. */
  readonly closingLines?: readonly EarthLine[];
}

/** A chapter in space. */
export interface SpaceChapter {
  name: string;
  /** Quest details' text for the first objective, "Explore the galaxy": what to look for in space. */
  openingClue: string;
  objectives: readonly string[];
  /** Each objective as a short button label, for leaving a finished story conversation. */
  nextSteps: readonly string[];
  /**
   * Space dialogue panels by key, one speaker each; narration has none and shows the chapter's
   * panel title. `then` names the panel Continue shows next; `action` is the named action that
   * replaces Next on the way there.
   */
  dialogue: Readonly<
    Record<
      string,
      { action?: string; speaker?: string; text: string; optional?: string; then?: string }
    >
  >;
}
export type ChapterContent = EarthChapter & SpaceChapter;

/** A dialogue panel; narration has no speaker. */
export interface PremiseLine {
  speaker?: string;
  text: string;
}
/**
 * A storybook location with Art's background image: the Earth scenes (Ada's room also before the
 * rock is polished and with the recorder, Grandma's garden also with the tray spilled and
 * replanted).
 */
export type ArtBackground =
  | "adaRoom"
  | "adaRoomInvitations"
  | "adaRoomMorning"
  | "adaRoomMorningCats"
  | "adaRoomNight"
  | "adaRoomNightGlowing"
  | "adaRoomParty"
  | "adaRoomPartyAda"
  | "adaRoomRecorder"
  | "adaRoomRecorderDad"
  | "adaRoomSleep"
  | "adaRoomUnpolished"
  | "adaRoomUnpolishedCats"
  | "concertHall"
  | "frontDoor"
  | "frontDoorMom"
  | "gardenLot"
  | "gardenLotRain"
  | "grandmaGarden"
  | "grandmaGardenReplanted"
  | "grandmaGardenSpilled"
  | "kitchen"
  | "park"
  | "schoolHallway"
  | "schoolyard"
  | "schoolyardFriends";
/**
 * Aboard: Ada's ship from outside over the galaxy's live field on every page set on the ship, and
 * with the emergency jump's jets and tint on the jump-home page. No background image.
 */
export type AboardBackground = "aboard" | "aboardEmergency";
/** A storybook page's location. */
export type Background = AboardBackground | ArtBackground;

/** A prologue panel. Its choice replaces Continue; its optional questions never gate progress. */
export interface PrologueStep extends PremiseLine {
  /** Where the page is; aboard unless given. */
  background?: Background;
  choice?: string;
  questions?: readonly { question: string; answer: string }[];
}
/** Ada, Astra and the ship between chapters. */
export interface PremiseContent {
  /** The boarding panels before each later chapter's jump. */
  boarding: readonly PremiseLine[];
  /** Replaces the last boarding line once, at the first boarding after a galaxy unlocks. */
  boardingNewGalaxy: Required<PremiseLine>;
  /** Astra's page after the welcome at the first boarding after each galaxy is finished. */
  projectReminders: Readonly<Record<GalaxyNumber, string>>;
  /** Ada's room on a home visit with no new scene, before "Pick up the rock.". */
  emptyHome: string;
  /** First launch only: Grandma's garden before chapter one's opening. */
  gardenArrival: readonly PrologueStep[];
  /** First launch only: Grandma's line after chapter one's opening branch, still in the garden. */
  gardenFarewell: PrologueStep;
  holodisk: {
    /** Plays as each recovered holodisk is inserted into Astra's drive. */
    inserted: readonly PremiseLine[];
    /** Astra's lines as her memory grows, in the same order as `memories`. */
    growth: readonly string[];
    /** Astra's memory lines in the order holodisks are inserted: the Nth plays the Nth. */
    memories: readonly string[];
    /** The holodisk's name in the hub's purchase confirm. */
    name: string;
  };
  /**
   * Plays once, after galaxy one's home opening and before the first flight: the park, Ada's
   * room, then aboard with Astra's optional questions.
   */
  prologue: readonly PrologueStep[];
  /** Ada's room before a named action that takes her aboard. */
  roomRock: string;
}

export interface GameContent {
  /** Each galaxy's chapter. */
  chapters: Readonly<Partial<Record<GalaxyNumber, ChapterContent>>>;
  premise: PremiseContent;
  labels: Labels;
  /** The start screen's update offer. */
  update: { accept: string; cancel: string; title: string };
  tuning: {
    chunkSize: number;
    /** Fraction of Ada's maximum speed requested by the smallest movement input past the dead zone. */
    minSpeedFraction: number;
    /** Exponent applied to movement deflection before scaling toward Ada's maximum speed. */
    speedCurveExponent: number;
    /** Ada's ship physics at her base engine. */
    physics: ShipPhysics;
    /** The shield's capacity at its base level, in HP; 1 damage removes 1 HP. */
    shieldMax: number;
    /** The shares and recharge delay of the difficulty played. */
    difficulty: DifficultyTuning;
    /** Seconds the base shield takes to refill from empty, whatever its capacity. */
    shieldFillSeconds: number;
    /** Damage a traveling debris rock or a marked hazard deals per hit. */
    hazardDamage: number;
    /**
     * World units beyond half the game area's width that the battle square reaches from
     * Ada along each axis; the shield never recharges while an attacker is inside it.
     */
    battleMargin: number;
    miningMilestones: readonly [number, number, number];
    introFreshDistance: number;
    encounterFreshDistance: number;
    /**
     * A friendly destination's exclusion zone and the arrival clearance around each launch and
     * arrival point: placement and movement only, with no protection.
     */
    exclusionRadius: number;
    /** Ada within this of a place has approached it: the hub replays a cut scene, a cache lights. */
    approachRadius: number;
    /**
     * Talk range, centre to centre: Use at a destination, its discovery, and Salvage on a
     * disabled heavy (gameplay/rules.md).
     */
    talkRange: number;
    /** The least distance between a flight's destinations; story places keep STORY_SPACING. */
    storySpacing: number;
    /** Ada's distance from Marlo at which he calls for help. */
    whaleCallOutRange: number;
    /** The rocks round Marlo: each one's world angle and distance from him, and the frame it holds. */
    whaleDebris: {
      angle: number;
      asteroid: string;
      distance: number;
      frame: number;
      hp: number;
    }[];
    flight: {
      objectsPerChunk: number;
      spawnWeights: { rock: number; enemy: number; pickup: number };
      rockHp: number;
      enemyHp: number;
      playerShotDamage: number;
      pursuitSpeedFactor: number;
      damageInterval: number;
      enemyFireInterval: number;
      /** Ada's base projectile speed, whatever her engine level; weapon speed ratios multiply it. */
      projectileSpeed: number;
      projectileLifetime: number;
      enemyProjectileLifetime: number;
      shipRadius: number;
      enemyRadius: number;
      rockRadius: number;
      /** Share of the approaching speed returned when a ship bounces off scenery. */
      sceneryRestitution: number;
      /** Minimum speed away from scenery after a bounce, in world units per second. */
      sceneryRecoil: number;
      /** Asteroid ricochet (gameplay/rules.md "Space encounters and feedback"). */
      rockRicochet: RockRicochet;
      /** No encounter ship is placed this close to a flight's start or a jump arrival. */
      arrivalCalm: number;
      /**
       * Seconds of flight time after a launch, quantum jump arrival, Travel arrival or undocking
       * during which Ada is protected (gameplay/rules.md "Protection").
       */
      arrivalGrace: number;
      pickupRadius: number;
      pieceRadius: number;
      /**
       * How far past Ada's drawn ship every pickup collects, in world units on the world plane
       * from its drawn outline: the one pickup rule (gameplay/rules.md forgiving contacts).
       */
      pickupMargin: number;
      /** The seconds a collected pickup takes to zip into the ship, drawn only. */
      pickupZip: number;
      engagementChunks: number;
    };
  };
}
