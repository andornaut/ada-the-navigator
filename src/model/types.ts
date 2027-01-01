import type { Feat } from "../data/achievements.ts";
import type { ActivityId } from "../data/activities.ts";
import type { CrystalFlag } from "../data/asteroidCatalog.ts";
import type { InteractionCopy, RivetGift } from "../data/conversations.ts";
import type { UpgradeWeapon } from "../data/economy.ts";
import type { EnemyActorKind } from "../data/enemyActors.ts";
import type { HeavyHullProfile, OrdinaryHeavy } from "../data/enemyIdentity.ts";
import type { JobType, LandmarkKind } from "../data/jobs.ts";
import type { TaskReward } from "../data/questRewards.ts";
import type { StationStage } from "../data/stationCopy.ts";
import type { StorySceneId } from "../data/storyShips.ts";
import type { DialogueCategory } from "../data/taskCategories.ts";
import type { GalaxyNumber, Vec, Weapon } from "../data/types.ts";
import type { AchievementState } from "./achievements.ts";
import type { EnemyState } from "./ai/index.ts";
import type { AllyVisit } from "./allyVisitState.ts";
import type { AndromedaRedactProgress } from "./andromeda/relay/index.ts";
import type { AndromedaProgress } from "./andromeda/state/index.ts";
import type { bossPursuit } from "./bossPursuit.ts";
import type {
  CapitalBossProgress,
  CartwheelClaimProgress,
  RequiredCapitalBossProgress,
} from "./capitalBossEncounter.ts";
import type { CartwheelMiningPatrol } from "./cartwheel/patrol/index.ts";
import type { EnemyBeam } from "./enemyBeamState.ts";
import type { ExplorationSites, ExplorationState } from "./explorationState.ts";
import type { NeedleChapterProgress, NeedleFlight } from "./needle/state/index.ts";
import type { AllyWing } from "./phantom/allies/index.ts";
import type { PhantomFlight, PhantomProgress } from "./phantom/state/index.ts";
import type { ProjectileFade } from "./playerProjectiles.ts";
import type { StationRestockState } from "./stations/commerce/index.ts";
import type { StoryCursor } from "./storyCursor.ts";
import type { StoryCraft, StorySceneState } from "./storyShips.ts";
import type { TargetKnowledgeRecord } from "./targetMarkers.ts";
import type { FlightTopology } from "./world/index.ts";

/** What Use does here: the disc's symbol, and its name the disc's accessible name. */
export type UseAction = "deliver" | "dock" | "light" | "salvage" | "scan" | "talk" | "tow" | "use";

/** What Use can offer: an action, or Go home, which has no target and so no in-world Use icon. */
export type UseOffer = UseAction | "home";

export interface FlightInput {
  /** Model-owned combat admission for authored phases. Withheld ships still move and collide. */
  admitEnemy?: (flight: FlightState, enemy: SpaceObject) => boolean;
  /** Model-owned: how a boss fighting Ada and its formation pursue her this step. */
  bossPursuit?: (flight: FlightState) => ReturnType<typeof bossPursuit>;
  /** Cartwheel may reassign one new ordinary fighter allocation after Ada knows its hub. */
  cartwheelHubKnown?: boolean;
  /** Explicit fire request; absent preserves the legacy aim-to-fire control. */
  fire?: boolean;
  /** Explicit hull steering; absent preserves automatic facing along movement. */
  turn?: -1 | 0 | 1;
  /** Direct speed fraction; absent preserves the touch stick's response curve. */
  throttle?: number;
  move: Vec;
  aim: Vec;
  use: boolean;
  viewportHeight?: number;
  viewportWidth?: number;
  /**
   * The safe game area inside the device-safe insets, in game-area px from its top-left corner
   * (safeGameArea); absent, the whole game area. Its edge caps enemy preferred ranges.
   */
  safeArea?: {
    readonly height: number;
    readonly width: number;
    readonly x: number;
    readonly y: number;
  };
  /**
   * Takes the whole step at once, as a late frame does; absent, flight takes it in slices of
   * SIMULATION_STEP_SECONDS.
   */
  wholeStep?: boolean;
  /** The device's reduced-motion setting, which times and places destruction drops. */
  reducedMotion?: boolean;
  /** The drawn landmarks and exploration sites used for rock passage. */
  pointsOfInterest?: readonly PassageSite[];
}
/** A drawn landmark or exploration site. Wreck sites draw below passing rocks. */
export interface PassageSite extends Vec {
  readonly kind: LandmarkKind;
  readonly wreck?: boolean;
}
export type ObjectKind =
  "rock" | "enemy" | "hazard" | "pickup" | "destination" | "debris" | "station" | "wreck";
/** A destroyed enemy breaking apart before it releases its drops. */
interface WreckState {
  archetype: EnemyActorKind;
  age: number;
  facing: Vec;
  readonly hullProfile?: HeavyHullProfile;
  /** Last hull and mount aim, with the intact state of each mount. */
  readonly aim?: Vec;
  readonly mounts?: readonly { readonly aim: Vec; readonly id: string; readonly intact: boolean }[];
  /** Whether the wreck has released its drops; it stays until its destruction ends. */
  released?: boolean;
  /** Whether a missile blast destroyed it. */
  blasted?: boolean;
}
/**
 * When a released pickup starts to draw and, for a wreck's drop, where it left from for the
 * view's settle. Without `from` it appears in place.
 */
export interface PickupRelease {
  at: number;
  from?: Vec;
}
export interface SpaceObject extends Vec {
  id: string;
  kind: ObjectKind;
  /** Asteroid variant id for a rock with a polygon collision shape. */
  asteroid?: string;
  /**
   * A crystal rock's flag, set where the rock is placed (art/asteroids.md "Crystal rocks"): it
   * draws the plain rock's variant for the flag and yields ore (gameplay/economy.md). Absent is
   * plain.
   */
  crystals?: CrystalFlag;
  /** Seeded drift path of an asteroid around its anchor `x`, `y`. */
  orbit?: Vec & { phase: number; radius: number; rate: number };
  /** A river piece's seed phase and its current distance along the path and exit tangent. */
  river?: { arc: number; current: string; distance?: number; maxHp?: number };
  /** The spin frame an ore field rock starts on (art/cartwheel-props.md "Ore field"). */
  spinStart?: number;
  /** The frame a rock that never spins holds (art/whirlpool.md "Marlo's rocks"). */
  stillFrame?: number;
  radius: number;
  hp: number;
  role?: string;
  persistent?: boolean;
  enemy?: EnemyState;
  velocity?: Vec;
  /** Seconds until a struck static rock, slowing evenly, comes to rest. */
  settle?: number;
  routeId?: string;
  behavior?: "pursue" | "shoot" | "guard";
  /** An upgrade pickup; its gift is chosen when Ada collects it. */
  upgrade?: true;
  /** An ammo pack pickup; its weapon is chosen when Ada collects it. */
  ammoPack?: true;
  cooldown?: number;
  /** Stardust carried by a Stardust pickup. */
  amount?: number;
  wreck?: WreckState;
  release?: PickupRelease;
}
interface PendingPellet {
  /** Flight seconds remaining before launch. */
  delay: number;
  shot: Shot;
}
export interface Shot extends Vec {
  /** Optional visual provenance retained when the selected weapon changes. */
  effectFamily?: import("./weaponImpacts.ts").ImpactFamily;
  projectile?: "bolt" | "missile" | "dot";
  /** An enemy-only weapon's bolt, which draws as its own. */
  enemyWeapon?: "ringBurst";
  /** HP a hit removes. */
  damage: number;
  /** World radius of a player missile's blast, which damages every enemy in it. */
  blast?: number;
  fade?: ProjectileFade;
  /** A Multi-Laser bolt's volley, for drawing only. */
  fan?: import("./playerProjectiles.ts").BoltFan;
  id: string;
  velocity: Vec;
  enemy: boolean;
  /** An ally fired it, so it never provokes a retaliator. */
  ally?: true;
  life: number;
  piercing: boolean;
  hitIds: string[];
}
/** A laid enemy mine (gameplay/ships.md "Enemy weapons"), still until it bursts or fades. */
export interface Mine extends Vec {
  /** Seconds since it was laid. */
  age: number;
  damage: number;
  /** Its fizzle at the end of its life, or its pop, still playing; it no longer collides. */
  end?: { age: number; kind: "fizzle" | "pop" };
  id: string;
  /** The ship that laid it. */
  ownerId: string;
}
/** Only inactive notable records and permanent defeat tombstones survive chunk eviction. */
export interface PersistentWorldState {
  version: 1;
  notables: Record<string, SpaceObject | null>;
}
/** Hidden required actors have one owner until their complete plan is materialized. */
export interface RequiredEncounterPlan {
  site: SpaceObject;
  leader: SpaceObject;
  support: SpaceObject[];
}
/** G3 authored encounters retain their source ordering and complete individual actor states. */
interface WhirlpoolRequiredRoleEncounterPlan {
  role: "whirlpool-capital" | "whirlpool-holodisk" | "whirlpool-sounder";
  site: SpaceObject;
  actors: readonly SpaceObject[];
}
/** The hub is Cartwheel's only authored guarded destination. */
interface CartwheelRequiredRoleEncounterPlan {
  role: "cartwheel-capital";
  site: SpaceObject;
  actors: readonly [SpaceObject];
}
export type RequiredRoleEncounterPlan =
  WhirlpoolRequiredRoleEncounterPlan | CartwheelRequiredRoleEncounterPlan;
export type AnyRequiredEncounterPlan = RequiredEncounterPlan | RequiredRoleEncounterPlan;
export interface HostileStationSiteState {
  point: Vec;
  identified: boolean;
}
export interface HostileStationEncounterState {
  bodyId: string;
  defenderIds: string[];
  rewarded: boolean;
}
interface TaskGuidanceReceipt {
  readonly key: string;
  readonly task: string;
  confirmation?: "pending";
}

export interface FlightTaskGuidance {
  completed: { readonly object: string; readonly task: string }[];
  pending: TaskGuidanceReceipt[];
}

/**
 * The one track (gameplay/quests.md "Tracked quest objective"): the galaxy's story quest at its
 * current step; another quest by id, with the station a chart sale holds; or a point by identity.
 * A Map waypoint with no world object carries the `waypoint` flag.
 */
export type FlightTrack =
  | { readonly kind: "story" }
  | { readonly kind: "quest"; readonly id: string; readonly station?: string }
  | { readonly kind: "point"; readonly id: string; readonly waypoint?: true };

export interface FlightState {
  taskGuidance?: FlightTaskGuidance;
  /** The selected welcome for the current docking, kept across Continue. */
  stationWelcome?: { readonly station: string; readonly lines: readonly string[] };
  cartwheelMiningPatrol?: CartwheelMiningPatrol;
  exploration?: ExplorationState;
  hostileStations?: Record<string, HostileStationEncounterState>;
  requiredPlans?: Record<string, AnyRequiredEncounterPlan>;
  topology?: FlightTopology;
  needle?: NeedleFlight;
  phantom?: PhantomFlight;
  /** Mica and Pip in the Captain Claim fight, absent while neither is there. */
  claimAllies?: AllyWing;
  /** A project's ally flying with Ada in its own galaxy (allyVisits.ts). */
  allyVisit?: AllyVisit;
  /** The groups that have engaged Ada and had their one roll for a visit (allyVisits.ts). */
  engagedGroups?: string[];
  /** Station starts and Travel arrivals; encounters stay clear of them as of the origin. */
  arrivals?: Vec[];
  world: PersistentWorldState;
  visited: Record<string, string>;
  combat?: {
    /** A fresh ambient encounter's first-fire deadline, or null before entering view. */
    ambientFireAt?: Record<string, number | null>;
    initialPackSizes: Record<string, number>;
    /** New ordinary leader packs use stable profiles. Older count-only packs stay stock. */
    profiledPacks?: Record<string, OrdinaryHeavy>;
    routeEncounters: string[];
    /** Whale destinations whose hunting pack has been placed this flight. */
    huntingPacks?: string[];
    unloadedPackMembers?: Record<string, number>;
  };
  galaxy: GalaxyNumber;
  seed: number;
  /** The seed that lays out the galaxy's places; absent, its fixed seeds do. */
  layoutSeed?: number;
  /** The layout seed also draws the places a "seeded" layout keeps from its galaxy's fixed seeds. */
  whole?: true;
  /** Independent enemy identity seed; absent legacy flights use their existing seed. */
  encounterSeed?: number;
  markerActors?: { encounterSeed: number; knowledge: TargetKnowledgeRecord };
  /**
   * Ada's one track this visit (gameplay/quests.md "Tracked quest objective"); absent, nothing is
   * tracked.
   */
  track?: FlightTrack;
  time: number;
  /** Cartwheel's story ship scene started this flight, if any. */
  storyScene?: StorySceneState;
  /** Cartwheel's story ships as they fly round the hub (storyShips.ts). */
  storyCraft?: StoryCraft;
  player: Vec;
  velocity: Vec;
  /**
   * The engine's movement request at the last step, in world axes: the requested direction
   * scaled by the requested fraction of Ada's top speed (rules.md "Flight and combat"). Absent
   * with no movement request. It drives her thrust jets; velocity carries the inertia.
   */
  thrust?: Vec;
  facing: Vec;
  shield: number;
  sinceDamage: number;
  /** A new save's first flight, protected until Ada steers (flight/lifecycle.ts). */
  awaitsSteering?: true;
  /** Marlo's in-flight lines: his call for help has played, and his thanks have yet to. */
  marlo?: { called?: true; thanksDue?: true };
  /** Survived damage at critical shields during this flight. */
  secondWindPending?: true;
  /** Each frigate Ada has damaged this flight: whether no enemy has hit her since. */
  frigateDuels?: Record<string, boolean>;
  /** Flight times of the latest defeats, oldest first, while they can count for Quick Work. */
  recentDefeats?: number[];
  /** Unused paid recharge as a fraction of maximum capacity, at most 0.01. */
  shieldRechargeCredit?: number;
  /** Cumulative whole ore paid for recharge, including credit not consumed yet. */
  shieldOreSpent?: number;
  /** Flight time of the last scenery bump that dealt damage (rules.md "bump damage"). */
  lastBump?: number;
  /** Flight time of the last closing enemy hull impact that dealt damage (rules.md). */
  lastShipImpact?: number;
  /** Seconds Ada has been in danger without a break (rules.md), 0 outside danger. */
  dangerFor: number;
  cargo: number;
  weapon: Weapon;
  ownedWeapons?: Exclude<Weapon, "laser">[];
  /** Destinations whose blocking guard is cued and not yet re-armed (flight.ts cueGuards). */
  guardCues?: string[];
  /**
   * Each remote summons by its cue destination: the flight time it began, or null once released
   * and waiting for Ada to leave Talk range before the cue re-arms (flight.ts releaseRemoteSummons).
   */
  guardSummons?: Record<string, number | null>;
  /**
   * Ambient encounter lattice cells rolled since Ada last came within the respawn radius of them,
   * by cell `i,j`: the pack the roll placed, or null for none (flight.ts rollEncounterCells).
   */
  encounterCells?: Record<string, string | null>;
  /** Cued guards flying toward Ada until they are on screen. */
  summonedGuards?: string[];
  /** The ship's bought upgrade levels, mirrored from the economy for this flight. */
  levels: UpgradeLevels;
  /** Shots left per upgrade weapon, mirrored from the economy; granted weapons keep their own. */
  ammo: AmmoCounts;
  friend?: FriendFlight;
  /** The towed craft's position while a rescue job's tow line is attached. */
  tow?: Vec;
  /** Guide a calf's calf in this flight, once placed at its start (model/calf.ts). */
  calf?: GuidedCalf;
  fireCooldown: number;
  /** Enemy mines laid this flight. */
  mines: Mine[];
  objects: SpaceObject[];
  shots: Shot[];
  pendingPellets?: PendingPellet[];
  /** Live enemy tells and beams. Saves keep only pending ordinary attacks here. */
  enemyBeams?: EnemyBeam[];
  chunks: string[];
  freshChunk: string | null;
  freshDistance: number;
  nextId: number;
}
export interface GalaxyGeography {
  readonly version: 1;
  seed: number | null;
  readonly sitePolicy: "legacy-fixed" | "seeded";
  /**
   * What the seed lays out: "whole" for every place; "seeded" for all but the currents, ore fields,
   * landmark and keeper names and chart prices, which keep the galaxy's fixed seeds; absent for none.
   */
  layout?: "seeded" | "whole";
}

/** An ore field with mined rocks (model/minedOre.ts). */
export interface MinedOreField {
  /** No rock was left when Ada mined the last one. */
  exhausted?: true;
  readonly id: string;
  /** Other fields mined out since Ada last mined a rock here. */
  others: number;
  /** The mined rocks, by their place in the field's layout. */
  rocks: number[];
}

export interface GalaxyProgress {
  /** The friend's story here, absent until Ada accepts it. */
  friendStory?: FriendProgress;
  /** Cartwheel's ore fields with mined rocks that have yet to return. */
  minedOre?: MinedOreField[];
  /** The spare-parts approach still guides Ada to the Growers before the Workshop. */
  sunflowerViaGrowers?: true;
  capitalBoss?: CapitalBossProgress;
  claim?: CartwheelClaimProgress;
  /** The required captain had room nowhere, so the quest goes on without the fight. */
  captainReleased?: true;
  sounder?: RequiredCapitalBossProgress;
  explorationSites?: ExplorationSites;
  /** Permanent geographic knowledge, independent of current encounter bodies or outcomes. */
  hostileSites?: Record<string, HostileStationSiteState>;
  /** Canonical required-site points; planning alone grants no discovery or marker knowledge. */
  requiredSites?: Record<string, Vec>;
  /** The unfound story place Astra has put on the map, its point in requiredSites. */
  storyLead?: string;
  markerKnowledge?: TargetKnowledgeRecord;
  /** Persistent geography; null seed explicitly records unavailable legacy history. */
  geography?: GalaxyGeography;
  andromeda?: AndromedaProgress;
  redact?: AndromedaRedactProgress;
  needle?: NeedleChapterProgress;
  /** The third disk's memory finished on the Needle flight. */
  needleMemoryRead?: boolean;
  /** Needle only: the best Thread the needle time in tenths of a second. */
  courseBest?: number;
  phantom?: PhantomProgress;
  /** At least one repeatable activity completed here, for this galaxy's quest ally, if it has one. */
  activityCompleted?: boolean;
  /** The last station job completed in this galaxy. Missing legacy history stays unknown. */
  /** Phantom only: dockings Admiral Archie has greeted; absent until his introduction. */
  archieGreetings?: number;
  lastCompletedStationJob?: JobType;
  stage: number;
  introduced: boolean;
  /** Whirlpool's quest has begun, and Ada has yet to talk with Marlo; absent once she has. */
  marloUnmet?: true;
  questComplete: boolean;
  resolved: boolean;
  known: string[];
  deposited: number;
  questItem: string | null;
  discoveries: number;
  destroyedEnemies: number;
  /** Discovered station ids, which are travel destinations. */
  stations: string[];
  /**
   * How many dockings each station's keeper has greeted, by station id: 1 after the first, full
   * greeting, then one more per later line (model/keepers.ts). Restart clears it.
   */
  greetings: Record<string, number>;
  /** Times Ada's shield has failed against the galaxy's boss; absent at none and once it is beaten. */
  bossLosses?: number;
  /** Dockings at each station within the last quest stage its keepers greeted Ada in. */
  stageGreetings?: { readonly stage: StationStage; readonly visits: Record<string, number> };
  /**
   * The last finished story conversation each station's Talk tab keeps, by station id: its opening
   * dialogue context. Restart clears it.
   */
  talks?: Record<string, { readonly context: string }>;
  /** What Ada has read of each conversation with a topic list, by conversation key. */
  conversations?: Record<string, ConversationRead>;
  /** The galaxy's holodisk is recovered and inserted into Astra's drive. */
  holodisk: boolean;
  /** The chapter's mandatory home opening has played. */
  opened: boolean;
  /** The branch page of Ada's latest answer in each Earth scene; none until she answers. */
  earthAnswers?: { opening?: string; resolution?: string };
  /** Stardust paid toward each of the galaxy's community projects, by project id. */
  donated: Record<string, number>;
  /** Charted landmark ids (model/landmarks.ts). */
  charted: string[];
  /**
   * Charted landmarks not yet sold, in charting order (gameplay/quests.md "Chart sales"); absent
   * with none. A charted landmark not listed has sold or paid its survey.
   */
  unsoldCharts?: string[];
  chartSaleReminder?: { remaining: number; played?: true };
  /** Funded projects whose world change has played its reveal, in reveal order. */
  revealed: string[];
  /** Projects whose allies Ada has met, the one she has not flown with for longest first. */
  metAllies?: string[];
  /**
   * The Map's explored record across flights: the cells of the wrapped galaxy Ada's flown path
   * has crossed, run-length encoded (model/explored.ts). Restart clears it.
   */
  explored: string;
  /** Where Ada was when her last flight here ended, whose nearest known station the next starts at. */
  leftAt?: Vec;
  /** What Ada tracked as her last flight here ended, for the next; absent for the story quest. */
  leftTrack?: FlightTrack;
  /** A story ship scene cut short by the end of a flight, replayed at the hub. */
  replayScene?: StorySceneId;
  /** Guides of the calf accepted so far, which seed the next calf's start; absent before one. */
  guides?: number;
}
/** A friend's story Ada has accepted (gameplay/quests.md "Friends' stories"). */
export interface FriendProgress {
  /** Andromeda's lane to the Last Lamp: where Ada took the letter, and how many lamps are lit. */
  lane?: { readonly from: Vec; readonly lit: number };
  /** Where the story sends Ada, drawn as she accepts. */
  readonly place: Vec;
  /** Finished steps; all of them, and the story is over. */
  step: number;
}
/** A friend's story in one flight, whose step starts over when the flight ends. */
export interface FriendFlight {
  /** What a step has counted, such as rings cleared or lamps lit. */
  count?: number;
  /** The friend who flies or swims with Ada, kept from one step to the next. */
  follower?: GuidedCalf;
  /** The step's drones have been placed. */
  pack?: true;
  /** The towed craft's position while the tow line is attached. */
  tow?: Vec;
}
/** A job's fixed place: a station, outpost or landmark by id, or a spot ("" id). */
export interface JobTarget extends Vec {
  id: string;
}
/** A station job on offer (gameplay/quests.md "Station jobs"); its targets are fixed when made. */
export interface JobOffer extends TaskReward {
  id: string;
  type: JobType;
  /** The issuing station. */
  station: string;
  /** The pool item it names: a delivery's cargo, a stranded craft, a lost item or a bounty ship. */
  item: string;
  /**
   * A survey's landmark, a delivery's destination, a rescue's stranded craft, a Search area
   * centre or the spot where a bounty's ship is placed.
   */
  target: JobTarget;
  /** A lost item's spot inside its search area. */
  spot?: Vec;
}
/** What Ada carries for a job or an activity, or tows for a rescue: its kind and its name. */
export interface Aboard {
  kind: "carrying" | "towing";
  name: string;
}
/** A derived carried/towed identity and its currently live quest, never saved separately. */
export interface ShipItemFact {
  readonly id: string;
  readonly name: string;
  readonly questId?: string;
}
/** The Ship card's facts (gameplay/rules.md "Pause"): what Ada carries and how she is fitted. */
export interface ShipState {
  readonly carrying: readonly ShipItemFact[];
  readonly towing: ShipItemFact | null;
  aboard: Aboard | null;
  engine: number;
  /** Holodisks recovered across the galaxies. */
  holodisks: number;
  /** Ore carried this flight. */
  ore: number;
  /** The ship paint's id. */
  paint: string;
  radar: number;
  shield: number;
  stardust: number;
  tractor: number;
  /** Owned weapons in the HUD weapon icons' order, with levels and shots left (null: unlimited). */
  weapons: { id: Weapon; level: number; ammo: number | null }[];
}
/** The held job and how far it has come. */
export interface HeldJob extends JobOffer {
  kind: "job";
  /** A delivery's item is aboard; a lost one is replaced at the issuing station. */
  carrying?: boolean;
  /** Ada has entered the marked Search area. */
  entered?: boolean;
}
/** An accepted repeatable activity (data/activities.ts) and how far it has come. */
export type CourierApproach = "scout" | "escort";

export interface HeldActivity extends TaskReward {
  kind: "activity";
  id: ActivityId;
  /** The story place that offered it. */
  place: string;
  /** A courier escort resumes at its saved position with its one patrol. */
  courier?: {
    approach?: CourierApproach;
    patrolSpawned: boolean;
    position: Vec;
    scout?: "depart" | "patrol" | "return";
  };
  /** Gates lit in the held Thread the needle run, separate from the chapter's gates. */
  lit?: number;
  /** Clean-run eligibility, absent for attempts saved before rejected crossings were recorded. */
  cleanRun?: boolean;
  /** Seconds in play since the held run's first ring; absent before it and on an untimed run. */
  seconds?: number;
  /** A mining contract's ore due in a single shipment. */
  shipmentOre?: number;
  /** A supply run's item is aboard; a lost one is replaced through Talk at the issuer. */
  carrying?: boolean;
  /** The calf's start offset or the courier's route origin. */
  start?: Vec;
  /** A supply run's destination station, fixed when accepted. */
  target?: JobTarget;
}
/** The guided calf: where it is, how it moves and whether it follows Ada. */
export interface GuidedCalf extends Vec {
  following: boolean;
  velocity: Vec;
}
/** A galaxy's one optional task: a held station job or an accepted repeatable activity. */
export type OptionalTask = HeldActivity | HeldJob;
interface JobsState {
  /** Each station's offers in slot order, by galaxy and station id. */
  boards: Partial<Record<GalaxyNumber, Record<string, JobOffer[]>>>;
  /** Jobs made so far, which seeds the next. */
  made: number;
}
/** Shots left for each upgrade weapon; Laser is unlimited. No cap. */
export type AmmoCounts = Record<UpgradeWeapon, number>;
export interface UpgradeLevels {
  weapons: Record<Weapon, number>;
  /** The Shield upgrade, which sets both its capacity and its recharge. */
  shield: number;
  engine: number;
  tractor: number;
  /** The Radar level, which sets the marker, sensing and reveal ranges (data/ranges.ts). */
  radar: number;
}
/** Stardust and purchases, kept across flights with story progress. */
export interface EconomyState {
  stardust: number;
  ownedWeapons: UpgradeWeapon[];
  weapon: Weapon;
  levels: UpgradeLevels;
  ammo: AmmoCounts;
  paints: string[];
  paint: string;
  /** Undeposited ore kept aboard between flights, carried to any galaxy; absent with none. */
  cargo?: number;
  /** Paid shield credit and ore spending retained between flights. */
  shieldRechargeCredit?: number;
  shieldOreSpent?: number;
}
export interface DialogueChoice {
  id: string;
  label: string;
  /** A choice that cannot act looks disabled, stays tappable and plays the shared refusal. */
  refused?: boolean;
}
/** The checkmarks a conversation keeps: its story option's, and the ids of its read topics. */
export interface ConversationRead {
  readonly story?: true;
  readonly topics: readonly string[];
}
export interface DialogueState {
  presentation?: {
    readonly category: DialogueCategory;
    readonly speaker?: { readonly displayName: string; readonly portraitName: string };
  };
  title: string;
  text: string;
  choices: DialogueChoice[];
  context: string;
  /** The page a story call shows, which Continue returns to. */
  page?: number;
  /**
   * The conversation's outcome is committed and Ada can read it again from its topic list: the
   * whole thread as plain pages. Never saved.
   */
  finished?: { readonly copy: InteractionCopy };
  /** What its topics' answers fill in for their `{name}` places. Never saved. */
  topicValues?: Readonly<Record<string, string>>;
}
export interface GameState {
  /** Current save format; only the explicitly supported prior geography format migrates. */
  version: 14;
  mode: "home" | "space";
  selectedGalaxy: GalaxyNumber;
  unlocked: GalaxyNumber[];
  /** Galaxies unlocked that the galaxy map has yet to fly to, at the next boarding. */
  newGalaxies?: GalaxyNumber[];
  progress: Record<GalaxyNumber, GalaxyProgress>;
  flight: FlightState | null;
  dialogue: DialogueState | null;
  /** The station whose card is open; action pauses as in a conversation. */
  docked: string | null;
  economy: EconomyState;
  stationRestock?: StationRestockState;
  /** Running flight seconds until an ally may visit again; absent once they have passed. */
  allyVisitWait?: number;
  notice: string;
  /**
   * What Rivet has given Ada, once per save, while the call that names it has not shown; true once
   * it has.
   */
  rivetGift?: RivetGift | true;
  /** The prologue plays once. */
  prologueSeen: boolean;
  /** Astra announces a newly unlocked galaxy once, at the next boarding. */
  announceGalaxy: boolean;
  /** The galaxy just finished, whose project board Astra points to at the next boarding. */
  projectReminder?: GalaxyNumber;
  /** The first flight has begun, so the start screen offers Continue and Restart. */
  started: boolean;
  /** In-flight conversations already shown, which do not repeat (data/conversations.ts). */
  seenConversations: string[];
  /** Station job boards; Restart clears them. */
  jobs: JobsState;
  /** Each galaxy's one optional task, such as a held station job; Restart clears them. */
  tasks: Partial<Record<GalaxyNumber, OptionalTask>>;
  /** Unlocked achievements and their counts, which Restart keeps. */
  achievements: AchievementState;
}
/** The effective persisted model state, including suspended interaction and story continuation. */
export interface GameSave extends GameState {
  pendingStory?: { changedReplayFrom?: string; cursor: StoryCursor; slept: number } | undefined;
  depletionContinuation?: boolean | undefined;
  pendingInteraction?: { dialogue: DialogueState; galaxy: GalaxyNumber } | undefined;
}

export type FlightEvent =
  | { type: "depleted" }
  | { type: "shieldRecoveredFromCritical" }
  /** Ada earned a feat a single hit decides (gameplay/quests.md "Achievements"). */
  | { type: "featEarned"; feat: Exclude<Feat, "quickWork"> }
  | { type: "cartwheelPatrolWarning" }
  /** A ship began a charged lance's tell at Ada. */
  | { type: "lanceTell"; beam: EnemyBeam }
  /** The equipped weapon ran out of ammunition and Ada switched to Laser. */
  | { type: "outOfAmmo"; weapon: Exclude<Weapon, "laser"> }
  | { type: "stardust"; amount: number }
  /** Actual ore paid this step and its persisted cumulative total, for each ten-ore HUD tick. */
  | { type: "shieldOreSpent"; amount: number; total: number }
  | { type: "stationDiscovered"; id: string }
  | { id: string; type: "enemyDestroyed" }
  | { id: string; type: "hostileStationDefeated" }
  /** Ada collected an upgrade pickup. */
  | { id: string; type: "upgradeCollected" }
  | { id: string; type: "ammoCollected" }
  /** A heavy's last weapon hardpoint was destroyed while its hull holds. */
  | { id: string; type: "enemyDisabled" }
  | { id: string; type: "enemySurrendered" }
  /** A boss launched its wave of this number, counted from 1. */
  | { id: string; type: "bossWaveLaunched"; wave: number }
  /** An authored boss lost its first working hardpoint without resolving the fight on that hit. */
  | { id: string; type: "enemyFirstHardpointLost" }
  /** The Outrigger lost a working Mine Layer and is still armed. */
  | { hardpointId: string; id: string; type: "enemyMineLayerDisabled" }
  | { type: "debrisCleared"; id: string }
  /** Visible river retirement. Only the view draws what remains. */
  | { type: "riverDebrisRetired"; id: string; x: number; y: number; velocity: Vec }
  /** A destroyed rock, for the view's break at its pivot; it changes no state. */
  | {
      type: "asteroidDestroyed";
      asteroid: string;
      /** The rock's crystals flag, so the break draws its variant; absent for a plain rock. */
      crystals?: CrystalFlag;
      id: string;
      x: number;
      y: number;
    }
  | { type: "discovered"; id: string }
  /** A pickup collected at contact, for the view's zip into the ship; it changes no state. */
  | {
      type: "collected";
      id: string;
      fieldOre?: true;
      lostItem?: true;
      ore?: number;
      /** It squeaks in place of the pickup tone. */
      squeak?: true;
      x: number;
      y: number;
    }
  /** Ada came within Talk range of a destination its guard still blocks, first time this flight. */
  | { id: string; type: "guardCue" };
