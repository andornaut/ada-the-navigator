import { isPositive } from "@andornaut/game-kit/runtime/json";
import { getOrInsertComputed } from "@andornaut/game-kit/runtime/maps";
import { randomInt, randomStream } from "@andornaut/game-kit/runtime/random";
import { keysOf } from "@andornaut/game-kit/runtime/records";
import type { Rect } from "@andornaut/game-kit/runtime/rect";

import { ACTIVITIES } from "../../data/activities.ts";
import {
  ANDROMEDA_LANE_COURIER,
  ANDROMEDA_LOST_SHIPS,
  ANDROMEDA_PIP_SEARCH_LINE,
  ANDROMEDA_PIP_USE_LINES,
  ANDROMEDA_PLACES,
  ANDROMEDA_REPAIR_LABEL,
  LAMP_LIT_CUE,
} from "../../data/andromeda.ts";
import { BOSS_ESCORTS } from "../../data/bossEscorts.ts";
import {
  type CapitalBossHud,
  CARRIER_REMINDER,
  CARTWHEEL_CLAIM,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../../data/capitalBosses.ts";
import { CAST, type CastKey } from "../../data/cast.ts";
import type { CheatId } from "../../data/cheatCopy.ts";
import {
  flightQuipId,
  type FlightReaction,
  flightReactionId,
} from "../../data/contextualFlightQuips.ts";
import {
  ARCHIE_NAMED,
  CONVERSATION_TUNING,
  type ConversationLine,
  CONVERSATIONS,
  HUB_ORE_LINES,
  INTERACTION_COPY,
  type InteractionCopy,
  type InteractionLine,
  type JobMoment,
  MAPPED_PLACE_RETURN_LINE,
  MARLO_FLIGHT_COPY,
  type Mood,
  SPEAKERS,
  SUNFLOWER_APPROACH_COPY,
} from "../../data/conversations.ts";
import {
  deliveryDestination,
  DESTINATIONS,
  STATION_SENTENCE,
  stationSymbol,
} from "../../data/destinations.ts";
import type { DialogueText } from "../../data/dialogueText.ts";
import { type Difficulty, DIFFICULTY_HINT_LOSSES } from "../../data/difficulty.ts";
import { ECONOMY, type UpgradeWeapon } from "../../data/economy.ts";
import { FLIGHT_GUIDANCE_COPY, FLIGHT_GUIDANCE_TUNING } from "../../data/flightGuidance.ts";
import {
  friendCallContext,
  friendCallId,
  friendOfferContext,
  friendQuestId,
  friendReward,
  type FriendStory,
  friendTalkContext,
  isFriendContext,
} from "../../data/friendStories/index.ts";
import {
  GALAXY_COUNT,
  GALAXY_NUMBERS,
  galaxyAt,
  nextGalaxyLocked,
  ROUTE,
  ROUTE_POSITION,
  type RoutePosition,
  unlockedBy,
} from "../../data/galaxies.ts";
import { HUNTING_PACKS } from "../../data/galaxyFeatures.ts";
import { GO_HOME_LINES, goHomeCueId } from "../../data/goHomeCopy.ts";
import { carriedItemName, STORY_ITEM_NAMES } from "../../data/itemNames.ts";
import { CHART_SALE_REMINDER_SECONDS, huntsShip, JOB_TUNING } from "../../data/jobs.ts";
import { SETTLER_GREETING, settlerGreetingId } from "../../data/keepers.ts";
import { isLabelKey, type LabelKey } from "../../data/labels.ts";
import { LANDMARK_SCAN_COPY } from "../../data/landmarkScanCopy.ts";
import { LEAVING_TUNING } from "../../data/leavingLines.ts";
import { canAffordMapJump, MAP_JUMP_COST, travelState } from "../../data/mapJump.ts";
import { isNeedleCourseStart, NEEDLE } from "../../data/needle.ts";
import { NEEDLE_COURSE_COPY, NEEDLE_LEARNING } from "../../data/needleCopy.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP, PHANTOM_TUNING } from "../../data/phantom.ts";
import {
  poiAmbientLine,
  type PoiApproachKind,
  poiDiscoveryPool,
} from "../../data/poiDiscoveryLore.ts";
import { holodiskInsertion } from "../../data/premiseCopy.ts";
import { PROJECT_RELAYS, PROJECT_THANKS, projectsWelcomeKey } from "../../data/projects.ts";
import { UNNAMED_OBJECTIVES } from "../../data/questReveal.ts";
import { APPROACH_RADIUS, radarRanges } from "../../data/ranges.ts";
import type { RefusalCase } from "../../data/refusalLines.ts";
import { REMATCHES } from "../../data/rematches.ts";
import { SCREEN } from "../../data/screen.ts";
import { START_SHIP_HEADING } from "../../data/startShip.ts";
import { STATION_KEEPER_COPY } from "../../data/stationCopy.ts";
import { OVERNIGHT_SLEEP } from "../../data/storybook.ts";
import {
  isStoryCall,
  STORY_CALL_SEEN,
  STORY_CALLS,
  type StoryCall,
} from "../../data/storyCalls.ts";
import { storyLeadId, storyLeadPool } from "../../data/storyLeads.ts";
import { CARTWHEEL_STORY_SHIPS } from "../../data/storyShips.ts";
import type { DialogueCategory } from "../../data/taskCategories.ts";
import { TASK_GUIDANCE_COPY, TASK_REPEAT_ACKNOWLEDGEMENT } from "../../data/taskGuidance.ts";
import type { ChapterContent, GalaxyNumber, GameContent, Vec, Weapon } from "../../data/types.ts";
import { rotate } from "../../lib/index.ts";
import {
  type AchievementEvent,
  achievementTotals,
  achievementUnlockedPercent,
  type AchievementView,
  achievementViews,
  quickDefeats,
  reconcileCampaignAchievements,
  recordCombatDefeats,
  recordEarnedUpgrade,
  recordMappedCoverage,
} from "../achievements.ts";
import {
  acceptActivity,
  activityDeliveryItem,
  type ActivityTerms,
  chapterComplete,
  completeActivity,
  dropActivity,
  heldActivity,
  placeActivity,
  repairSettlementAvailable,
  resetCourier,
} from "../activities.ts";
import {
  type AllyVisitHost,
  awaitAda,
  dropAllyVisit,
  endVisitAtDock,
  stepAllyVisits,
} from "../allyVisits.ts";
import {
  ANDROMEDA_REDACT,
  andromedaPanel,
  andromedaStationTopic,
  chooseAndromeda,
  clearCourierPatrol,
  courierRendezvous,
  lampInReach,
  lampLaneShip,
  lampPrompt,
  type LaneLamp,
  lightNextLamp,
  lostShipDue,
  lostShipHeld,
  nextLamp,
  positionCourier,
  resolveAndromedaRedact,
  stepCourierRun,
  takeAndromedaCourierWarning,
  takeAndromedaSearchLines,
} from "../andromeda/index.ts";
import { beatsBoss, bossBattle, bossPursuit } from "../bossPursuit.ts";
import { bountyDestroyed } from "../bounty.ts";
import { calfHome, calfRouteMidpoint, placedCalf, stepCalf } from "../calf.ts";
import { galaxyRoute, newGameState } from "../campaignState.ts";
import { capitalBossActor } from "../capitalBossEncounter.ts";
import { claimAllyLines, stepClaimAllies } from "../cartwheel/allies/index.ts";
import {
  cartwheelApproachPending,
  startCartwheelApproach,
  stepCartwheelApproach,
} from "../cartwheel/approach/index.ts";
import {
  oreFieldLabel,
  oreFieldMinedOut,
  oreFieldPlace,
  oreFieldPlacesNear,
} from "../cartwheel/fields/index.ts";
import { holdingPointLeft } from "../cartwheel/holding/index.ts";
import { cartwheelMiningChoices } from "../cartwheel/mining/index.ts";
import {
  HUB_ORE_TALK,
  hubOreAsk,
  hubOreGift,
  hubOrePanel,
  hubOreThanks,
  onlyCarrierLeft,
} from "../cartwheel/oreGift.ts";
import type { ChapterContext, ChapterResult } from "../chapterProtocol.ts";
import { chartSaleLine, chartsPrice, chartsQuestEntry, chartsQuestId } from "../chartSales.ts";
import { applyEconomyCheat, economyCheatAvailable } from "../cheats.ts";
import {
  ConversationDirector,
  liveHeavy,
  pennyPoints,
  type PoiApproach,
  type PoiConfirmation,
  speakerName,
} from "../conversations/flight/index.ts";
import {
  conversationKey,
  conversationRead,
  finishedConversation,
  hasTopicList,
  interactionCopy,
} from "../conversations/interaction/index.ts";
import { worldInCurrent } from "../currents.ts";
import { atDifficulty } from "../difficulty.ts";
import { carriesStardust, type Drop, isDiscoveryCache } from "../drops.ts";
import { FIRST_LANCE_CUE, markTaughtLance } from "../earlyEncounterRuntime.ts";
import { edgeMarkerKind } from "../edgeMarkers.ts";
import type {
  ExchangeOrder,
  ExchangePreview,
  ExchangeQuote,
  ImmediateExchangeOrder,
  ImmediateExchangePreview,
  ImmediateExchangeResult,
} from "../exchange.ts";
import { explorationSiteScanned } from "../explorationState.ts";
import { exploredPercent, FLOWN_STEP, recordFlownPath } from "../explored.ts";
import {
  beginArrivalGrace,
  bountySpotClear,
  carryPickup,
  clearBeatenBoss,
  dockFlight,
  dronesNear,
  ensureDestination,
  ensureDestinationAt,
  ensureStation,
  holdCartwheelClaimField,
  inDockRange,
  leavingFormation,
  meetFirstView,
  noteGalaxyCleared,
  offerEncounterRandom,
  openCartwheelClaimField,
  pickupTouched,
  placeBounty,
  placeHuntingPack,
  questGuardPlacementContext,
  recoverExplorationWreck,
  releaseBounty,
  rematchSpotClear,
  reserveAndromedaRelaySite,
  routeBlocked,
  startAtStation,
  stepFlight,
  syncFlightRegion,
  teleport as teleportFlight,
  undockFlight,
} from "../flight/index.ts";
import {
  drawFriendPlace,
  finishedFriendStory,
  friendAboard,
  friendCalled,
  friendCallTarget,
  type FriendCraft,
  friendCraft,
  friendObjective,
  friendOfferPanel,
  friendQuestEntry,
  friendRules,
  type FriendRun,
  friendRun,
  type FriendSceneView,
  type FriendSight,
  friendStep,
  friendStoryDue,
  friendTalkPanel,
  type FriendTarget,
  friendTarget,
  type FriendUse,
  leaveFriendStep,
} from "../friendStories/index.ts";
import { drawGalaxyGeographies, layoutContext } from "../galaxyGeography.ts";
import { acknowledgeHostileStationIdentification } from "../hostileStations/index.ts";
import { materializeGeneratedHostileStations } from "../hostileStations/materialization/index.ts";
import { type IndicatorTarget, objectiveDestination, questItemDestination } from "../indicators.ts";
import type { ItemGain } from "../itemGains.ts";
import {
  acceptJob,
  type BoardContext,
  completeJob,
  dropJob,
  followTowLine,
  heldJob,
  isPostedLead,
  jobHostiles,
  jobItem,
  nearestWorldSafePlace,
  postExplorationLead,
  rerollBoards,
  stationBoard,
} from "../jobs.ts";
import { type StationGreeting, stationKeeperPersonalName } from "../keepers.ts";
import {
  flightLandmarkSites,
  landmarkById,
  landmarkCue,
  landmarkLabel,
  type LandmarkSite,
} from "../landmarks.ts";
import { landmarkScanTarget } from "../landmarkScan.ts";
import { recoverLegacyQuestGuards } from "../legacyGuardRecovery.ts";
import {
  destinationSymbol,
  type LocalMap,
  type MapContext,
  type MapPlace,
  type MapTracking,
  mapTravelTooClose,
  type PlaceTag,
  placeTag,
  type RevealedMapPlace,
  stationForMapDestination,
  UNKNOWN_SIGNAL_LABEL,
  withinChartingRadius,
} from "../map.ts";
import { markerKnowledgeStore } from "../markerBindings.ts";
import { markerActorTracked } from "../markerKnowledge.ts";
import { keepMinedOre, recordMinedOre } from "../minedOre.ts";
import {
  ensureNeedleActivityPatrols,
  retireNeedleActivityPatrols,
} from "../needle/activity/index.ts";
import { clearNeedleEnemies, ensureNeedleDebris } from "../needle/contact/index.ts";
import { setNeedleActivity } from "../needle/index.ts";
import {
  NEEDLE_CADENCE,
  needleFollowUp,
  type NeedleTrackedObjective,
  needleTrackedObjective,
} from "../needle/runtime/index.ts";
import { isOreFieldId } from "../oreFields.ts";
import type { MarkerDetails, PennyMarker, PennyPoint } from "../pennyMarkers.ts";
import { campaignAllyRoster, type PhantomAllySpec } from "../phantom/allies/index.ts";
import {
  phantomCallDue,
  type PhantomContext,
  type PhantomProgress,
  phantomQuestStarted,
  phantomSalvageFollows,
  phantomWaypoint,
  queuePhantomBlockadeCue,
  settlePhantomSurrender,
} from "../phantom/index.ts";
import { claimAllyRoster } from "../phantomAllyRoster.ts";
import {
  archieGone,
  archieLeftOn,
  clearDepartedFlagship,
  leavePhantom,
} from "../phantomDeparture.ts";
import { SEARCH_GLINT } from "../pickupBody.ts";
import { ambientSecondThread } from "../poiDiscourse.ts";
import { canonicalPoiName } from "../poiNames.ts";
import type { ProceduralPoi } from "../proceduralPois.ts";
import { holodisksHeld, talkedWithMarlo } from "../progress.ts";
import {
  type DonationRequest,
  type DonationResult,
  projectAllies,
  type ProjectView,
  type WorldChange,
} from "../projects.ts";
import { type QuestEntry, storyQuestId, taskQuestId } from "../questDetails.ts";
import type { ContextQuestDetails } from "../questObjectLinks.ts";
import { captainPlaceName, dueCaptain, storyBossOver } from "../requiredCaptains.ts";
import { rememberRequiredSite } from "../requiredEncounterPlans.ts";
import { courseBestLine, type CourseClock, courseClock } from "../ringCourseClock.ts";
import type { SaveRestore } from "../saveSchema.ts";
import {
  immutableScanOutcome,
  type ScanActionLead,
  type ScanCompletion,
  type ScanOutcome,
} from "../scanOutcomes.ts";
import { sentence } from "../sentence.ts";
import { canRechargeShield, shieldRechargeNeedsOre } from "../shieldRecharge.ts";
import { SHIP_REACH } from "../shipBody.ts";
import { SHIP_HEADINGS } from "../shipHeadingContract.ts";
import {
  fill,
  type PurchaseRequest,
  type PurchaseResult,
  restockStationShop,
  type ShopItem,
  type ShopRow,
  weaponName,
} from "../shop.ts";
import { advanceStationRestock, type StationServices } from "../stations/commerce/index.ts";
import {
  flightStationContext,
  HUB_STATION,
  type StationSite,
  worldStationById,
  worldStationsNear,
} from "../stations/index.ts";
import {
  advance,
  atRunEnd,
  boardingScene,
  canGoBack,
  currentPage,
  goBack,
  holodiskScene,
  jumpHomeScene,
  pageVariants,
  recalledPage,
  replayChapterScene,
  roomBackground,
  runTrail,
  type Scene,
  sceneEnd,
  shownChoices,
  stepOf,
  stepPage,
  type StoryChoice,
  type StoryLabels,
  type StoryPage,
  type StoryPosition,
  storyStart,
  type StoryStep,
} from "../storybook.ts";
import { readStoryCursor, type StorySceneReference } from "../storyCursor.ts";
import { storyLeadPercent, storyLeadPlaces } from "../storyLead.ts";
import {
  canReplayEarthChapter,
  dueProjectReminder,
  resolveStoryScene,
  visitRoomScene,
  waitingEarthScene,
} from "../storyScenes.ts";
import { isCartwheelDockingTalkPage, stepStoryCraft } from "../storyShips.ts";
import {
  loadedObjectsById,
  resolveIndexedTarget,
  resolveTargetObject,
  type TargetKnowledgeStore,
  TargetMarkerRegistry,
  type TargetObjectResolution,
  type TrackedTarget,
} from "../targetMarkers.ts";
import {
  firstIndex,
  type SiteIndex,
  siteIndex,
  siteIndexesNear,
  type TargetSensing,
} from "../targetSensing.ts";
import { payoutDialogue, RESCUE_LEAD_CONTEXT, savedPayoutText } from "../taskDialogue.ts";
import type {
  Aboard,
  ConversationRead,
  CourierApproach,
  DialogueState,
  FlightEvent,
  FlightInput,
  FlightState,
  GalaxyProgress,
  GameSave,
  GameState,
  GuidedCalf,
  HeldActivity,
  HeldJob,
  JobOffer,
  JobTarget,
  ShipState,
  SpaceObject,
  UseAction,
  UseOffer,
} from "../types.ts";
import { applyUpgrade, chooseAmmoPack, chooseUpgrade } from "../upgradeDrops.ts";
import { type ShipTuning, shipTuning } from "../upgrades.ts";
import { onScreen } from "../viewport.ts";
import {
  collectWeapon,
  ensureOwnedWeapons,
  lowAmmo,
  ownedWeapons,
  selectFlightWeapon,
  UPGRADE_WEAPONS,
  type WeaponChoice,
} from "../weapons.ts";
import {
  flightEncounterSeed,
  flightWorldContext,
  periodicWorldGrid,
  worldCellAt,
  worldCellKey,
  worldDelta,
  worldDistance,
  worldPoint,
} from "../world/index.ts";
import { AchievementCelebrations } from "./achievementCelebrations.ts";
import { type BossCueGalaxy, projectBossCue } from "./bossCues.ts";
import { type BossFight, projectBossFight, projectCapitalBossHud } from "./bossHud.ts";
import {
  type CapitalBossPlacement,
  capitalOutcomes,
  NAMED_CAPITAL_IDS,
  prepareCartwheelClaim,
  prepareNeedleBoss,
  prepareRedact,
  prepareSunflowerBoss,
  prepareWhirlpoolDisk,
  storyBoss,
} from "./capitalBossPlacement.ts";
import { chapterRuntime } from "./chapters.ts";
import { chartTrackStation, nearestChartStation } from "./chartTrack.ts";
import { followingCurrent, leftCurrent, leftNeedlePractice } from "./contextualFlightQuips.ts";
import { DockedServices } from "./dockedServices.ts";
import { encounterCues, stationsInRange } from "./encounterCues.ts";
import {
  admitExplorationSite,
  discoveredJobStations,
  explorationOffer,
  type ExplorationOfferContext,
  explorationSites,
} from "./explorationOffers.ts";
import {
  discoveryConfirmation,
  identifyBlockades,
  identifyRouteGuards,
  recordHubStation,
  whaleDebrisCleared,
  whaleTrapped,
} from "./flightEventRecords.ts";
import { projectFlightIndicators } from "./flightIndicators.ts";
import {
  chapterEnemyAdmission,
  drawnPointsOfInterest,
  explorationPacer,
  type ExplorationTravel,
} from "./flightStepInputs.ts";
import { dockedJobRows, type JobRow } from "./jobBoard.ts";
import {
  jobIndicator,
  jobMapTarget,
  type JobNavigationContext,
  type JobScenery,
  jobTarget,
  projectJobScenery,
} from "./jobNavigation.ts";
import { projectJobText } from "./jobText.ts";
import { launchFlight } from "./launchFlight.ts";
import {
  beginVisit,
  type LeavingLine,
  leavingLines,
  type Visit,
  type VisitCost,
  visitCost,
} from "./leavingLines.ts";
import {
  currentStoryPlace,
  type LocalMapContext,
  mapTrackingWaypoint,
  projectLocalMap,
} from "./localMapProjection.ts";
import { projectMarkerDetails } from "./markerDetails.ts";
import { knownTargetPlace, type MarkerSensingContext } from "./markerSensing.ts";
import { stepNeedleThread } from "./needleThread.ts";
import { GameNotices } from "./notices.ts";
import {
  type ContextQuestLookup,
  projectContextQuestDetails,
  projectInRangeQuestDetails,
  projectQuestDetailsFallback,
  projectQuestEntries,
  projectQuestLines,
  projectTaskObjective,
  type QuestTextContext,
} from "./questEntries.ts";
import {
  advanceRequiredRoute,
  ensureRequiredApproaches,
  ensureWhaleDebris,
  passSunflowerWaypoint,
} from "./routeUpkeep.ts";
import { type HeldFlight, saveSnapshot } from "./saveSnapshot.ts";
import { aboard, shipItemFacts } from "./shipCargo.ts";
import {
  compactStationGreeting,
  keeperAt,
  keeperLayout,
  keeperStationName,
  projectStationGreeting,
  projectStationWelcome,
  recordStationGreeting,
  resolveStationGreeting,
  type StationGreetingVisit,
} from "./stationGreeting.ts";
import {
  activityTerms,
  canTravelToStation,
  hubGiftDue,
  hubIntroductionDue,
  hubSceneDue,
  readyHubDockingScene,
  returnStationSite,
  stationSite,
  storyCardDue,
  travelStationSite,
} from "./stationVisits.ts";
import { storyCallPanel } from "./storyCalls.ts";
import {
  projectStoryView,
  storyPageCanSkip,
  storyPageContinues,
  storyRoomPage,
} from "./storyView.ts";
import {
  enemyInSight,
  projectTargetMarkers,
  scanLeadAvailable,
  type TargetMarkerContext,
} from "./targetMarkerProjection.ts";
import {
  commitTaskGuidance,
  repeatTaskGuidance,
  type TaskGuidance,
  taskGuidance,
} from "./taskGuidance.ts";
import {
  activityWaypoint,
  storyTrackTarget,
  trackedMarkers,
  type TrackedTargetContext,
} from "./trackedTargets.ts";
import {
  floatingHolodisk,
  holodiskTouched,
  holodiskWaypoint,
  whirlpoolDiskWaypoint,
} from "./whirlpoolHolodisk.ts";

export type { AchievementView } from "../achievements.ts";
export { galaxyRoute, newGameState } from "../campaignState.ts";
export { newProgress } from "../progress.ts";
export type { JobRow } from "./jobBoard.ts";

/** Story characters Ada meets in flight, not places: no map line, and their cards have no place. */
const STORY_CHARACTERS: Readonly<Partial<Record<GalaxyNumber, readonly string[]>>> = {
  3: ["whale", "family"],
  5: [ANDROMEDA_PLACES.pip, ...ANDROMEDA_LOST_SHIPS],
};
const storyCharacter = (galaxy: GalaxyNumber, id: string): boolean =>
  STORY_CHARACTERS[galaxy]?.includes(id) ?? false;
// The dialogue marker that holds the flight under the holodisk moment's story pages.
const ANDROMEDA_STATION_HINT = "Ask at a settlers’ station about the guide beacons.";
const HOLODISK_MOMENT = "holodiskMoment";
const GROWERS_APPROACH_CUE = "chapter:sunflower:growers:approach";
const SETTLER_GREETING_LINES = SETTLER_GREETING.map((text): ConversationLine => ({
  speaker: "settlementGreeter",
  text,
}));
const GROWERS_APPROACH_LINE = poiDiscoveryPool(1, { id: "growers", kind: "storyPlace" })[0]
  ?.lines[0];
const NEEDLE_PRELUDE = ["arrival:4", "meeting:4:avi"] as const;

/** What the home half shows: the start screen, a storybook page or galaxy selection. */
export type Screen = "selector" | "space" | "start" | "story";

/**
 * An unlock on the route map: the ship flies from the route position Ada last flew in to the
 * farthest it opened, past the others it opened, which show locked until then.
 */
export interface RouteFlight {
  readonly from: RoutePosition;
  readonly opened: readonly RoutePosition[];
  readonly to: RoutePosition;
}
/**
 * A story run's pages: every page of each scene it chains by the default path from its start,
 * the run's first page through its end, fixed when the run starts. A page that recalls an answer
 * is there once per line it can show. `id` changes with each run.
 */
export interface StoryRun {
  readonly id: string;
  readonly pages: readonly StoryPage[];
}
export interface StoryView {
  readonly page: StoryPage;
  readonly terminal?: true;
  /** The story run the page belongs to. */
  readonly run: StoryRun;
  readonly canGoBack: boolean;
  /**
   * Skip shows only where it passes a page Next or the named action would show: not on the
   * story run's end, the page before it or the sleep scene.
   */
  readonly canSkip: boolean;
  /** The choices shown: a choice page's, or the optional questions not yet asked. */
  readonly choices: readonly StoryChoice[];
}
/** A chapter line is story dialogue unless it names another task (gameplay/player-copy.md). */
function chapterDialogue(dialogue: DialogueState): DialogueState {
  return { ...dialogue, presentation: dialogue.presentation ?? { category: "story" } };
}
const dialogueKeys: Record<string, string> = { growers: "grower", salvagers: "salvager" };
/** Sunflower's story outposts, whose cards each play at one stage. */

export type { JobScenery } from "./jobNavigation.ts";

type ScanTarget = NonNullable<ReturnType<typeof landmarkScanTarget>>;
/**
 * What Use does now, resolved once: the shown action (contextAction, useTarget) and the press
 * (interact) both read it, so a shown action is always the one a press runs.
 */
type ContextOffer =
  | { readonly action?: undefined; readonly id?: undefined; readonly kind: "none" }
  | { readonly action: "use"; readonly id?: undefined; readonly kind: "reopen" }
  | { readonly action: "home"; readonly id?: undefined; readonly kind: "home" }
  | {
      readonly action: "tow" | "deliver";
      readonly id: string | undefined;
      readonly kind: "job";
    }
  | {
      readonly action: "deliver";
      readonly id: string;
      readonly kind: "rescueDelivery";
      readonly recipient: JobTarget;
    }
  | {
      readonly action: "scan";
      readonly id: string;
      readonly kind: "scan";
      readonly scan: ScanTarget;
    }
  | { readonly action: "light"; readonly id: string; readonly kind: "lamp" }
  | { readonly action: UseAction; readonly id: string; readonly kind: "place" }
  | {
      readonly action: "tow";
      readonly id: string;
      readonly kind: "rescueLead";
      readonly lead: JobOffer;
    }
  /** The accepted friend's story: attaches its craft, or opens the talk that takes it. */
  | (FriendUse & { readonly kind: "friend" })
  | { readonly action: "scan" | "use"; readonly id: string; readonly kind: "hint" }
  | {
      readonly action: "scan" | "use";
      readonly id: string;
      readonly kind: "guidance";
      readonly guidance: TaskGuidance;
    };
const NO_OFFER: ContextOffer = { kind: "none" };
const GO_HOME_OFFER: ContextOffer = { action: "home", kind: "home" };
/**
 * Whether Use stops to talk, which danger refuses (rules.md "Flight and combat"): Dock, Talk,
 * or Deliver at a place, a hand-off, a delivery, a found rescue's offer or a closed
 * card reopened. A story object's own Use (a holodisk, a course gate, a beacon to mend) is a story
 * beat; Tow attach, Scan, guidance and Quest details do not pause the fight.
 */
function opensConversation(offer: ContextOffer): boolean {
  switch (offer.kind) {
    case "place":
      return offer.action !== "use";
    case "reopen":
    case "rescueDelivery":
    case "rescueLead":
      return true;
    case "friend":
    case "job":
      return offer.action === "deliver" || offer.action === "talk";
    default:
      return false;
  }
}

const friendCueId = ({ flight, progress }: FriendRun, cue: string): string =>
  `friend:${flight.galaxy}:${progress.step}:${cue}`;

/** What Use shows and runs now (GameModel.useView). */
export interface UseView {
  readonly action: UseOffer;
  /** The Use symbol the disc and the in-world Use icon draw. */
  readonly glyph: UseOffer;
  /** The action's name, the accessible name of the disc and the in-world Use icon. */
  readonly label: string;
  /** The object the in-world Use icon stands over, when Use acts on one. */
  readonly targetId?: string;
}

/** The conversation line the box shows, with its speaker's name tab and portrait side. */
export interface ConversationView {
  readonly achievement?: true;
  readonly opacity?: number;
  readonly portrait?: CastKey;
  /** Flight seconds at which the final discovery line finishes fading. */
  readonly discoveryFadeEnd?: number;
  /** Seconds the line has shown, which times a speaking loop. */
  readonly elapsed: number;
  /** Changes with each line, so the box can restart its entrance. */
  readonly key: string;
  /** Ada's or Penny's portrait mood; neutral when the line names none. */
  readonly mood: Mood;
  readonly name: string;
  /** Whether Archie's tab reads his name, which switches his portrait's frame set. */
  readonly named: boolean;
  readonly side: "left" | "right";
  readonly speaker: keyof typeof SPEAKERS;
  readonly text: string;
  readonly inlineText?: DialogueText;
  readonly desktop?: string;
  /** The marked place the line sends Ada to, beside the speaker's tab. */
  readonly place?: PlaceTag;
  readonly quest?: { readonly category: DialogueCategory; readonly icon?: string };
  /** Astra's answer to a refused press, which shows over every surface. */
  readonly refusal?: true;
}

export type CompletionCue =
  { readonly kind: "quest" } | { readonly kind: "job"; readonly amount: number };

const NO_COMPLETION_CUES: readonly CompletionCue[] = [];

export type PickupFeedback = Extract<ItemGain, { readonly kind: "ammo" }>;

/** The detached facts of one paid rescue handoff, consumed by presentation only. */
export interface RescueHandoff {
  readonly galaxy: GalaxyNumber;
  readonly recipient: Readonly<JobTarget>;
  readonly contact: {
    readonly name: string;
    readonly portrait?: CastKey;
    readonly speaker: keyof typeof SPEAKERS;
  };
  readonly craft: Readonly<JobTarget> & { readonly item: string };
  readonly quest: {
    readonly id: string;
    readonly name: string;
    readonly itemText: string;
    readonly icon: { readonly symbol: "job"; readonly jobType: "rescue" };
  };
  readonly reward: { readonly kind: "stardust"; readonly amount: number };
  readonly onReceiptFinished?: () => void;
}

interface MarkedPoiVisit {
  point: Vec;
  arrived: boolean;
  heard: boolean;
}

/** What one step's flight events mapped and discovered, for the step's cues. */
interface FlightEventOutcomes {
  readonly mapped: string[];
  readonly poiConfirmations: PoiConfirmation[];
  readonly stationsDiscovered: string[];
}

/** A source of uniform unsigned 32-bit draws, read for each new flight's geography and seed. */
export type Entropy = () => number;

/** The loaded object kinds a target marker can stand for (gameplay/quests.md "Marker eligibility"). */
const MARKER_OBJECT_KINDS: ReadonlySet<SpaceObject["kind"]> = new Set([
  "destination",
  "enemy",
  "station",
]);

export class GameModel {
  private readonly currentQuipRides = new WeakMap<
    FlightState,
    { id: string; seconds: number; x: number; y: number }
  >();
  private readonly markerRegistry = new TargetMarkerRegistry();
  /**
   * What one marker or Map projection reads for each of its targets, derived once: the flight's
   * scannable sites, its loaded objects by id and its station context. Null outside one, where
   * each read derives them afresh.
   */
  private projection: {
    readonly flight: FlightState;
    objects?: ReadonlyMap<string, SpaceObject>;
    sites?: SiteIndex<LandmarkSite | ProceduralPoi>;
    stations?: ReturnType<typeof flightStationContext>;
  } | null = null;
  /**
   * What one read of the Use offer derives once (inUseRead): the nearest place, and each place's
   * offer, Scan target and Quest details. Null outside one, where each read derives them afresh.
   */
  private useRead: {
    details: Map<string | undefined, ContextQuestDetails | null>;
    nearest?: { readonly id: string | undefined };
    offers: Map<string | undefined, ContextOffer>;
    scans: Map<string | undefined, LandmarkSite | ProceduralPoi | undefined>;
  } | null = null;
  /** Each flight's scannable sites, indexed while they stay the same (siteIndexOf). */
  private readonly siteIndexes = new WeakMap<
    FlightState,
    SiteIndex<LandmarkSite | ProceduralPoi>
  >();
  /** What each flight's marker projections keep between frames (projectTargetMarkersOnce). */
  private readonly targetSensing = new WeakMap<FlightState, TargetSensing>();
  /** Ambient encounters roll from the game's entropy, unseeded (flight.ts rollEncounterCells). */
  private readonly encounterDraw = () => (this.entropy() >>> 0) / 2 ** 32;
  private readonly poiVisits = new WeakMap<FlightState, Map<string, MarkedPoiVisit>>();
  private readonly scanLeads = new WeakMap<FlightState, ScanActionLead & { origin: Vec }>();
  private readonly mapPlaceViews = new WeakMap<MapPlace, FlightState>();
  private readonly markerViews = new WeakMap<
    PennyMarker,
    {
      area: Rect;
      flight: FlightState;
      useCallout?: true;
      /** A live point this projection stopped tracking while its Details modal was open. */
      stoppedPoint?: {
        readonly id: string;
        readonly identified: boolean;
        readonly questId?: string;
      };
      /** The tracked quest whose target supplied the displayed highlight, by target id. */
      questTracks: ReadonlyMap<string, string>;
      /** Each tracked waypoint's quest, by the waypoint's id. */
      waypoints: ReadonlyMap<string, string>;
    }
  >();
  private readonly seenCaches = new Set<string>();
  /** The flights whose hub reminder about the carrier has shown. */
  private readonly carrierReminded = new WeakSet<FlightState>();
  /** Each flight's story and held task steps at the last look, to notice a completed objective. */
  private readonly questSteps = new WeakMap<
    FlightState,
    ReadonlyMap<string, { readonly step: string; readonly target?: string | undefined }>
  >();
  private scannedLandmarks: string[] = [];
  private scanOutcomes: ScanOutcome[] = [];
  private rescueHandoffs: RescueHandoff[] = [];
  private completionCues: { readonly flight: FlightState; readonly cue: CompletionCue }[] = [];
  state: GameState;
  /** The last flight step's events, for view effects; empty when no step ran. */
  flightEvents: FlightEvent[] = [];
  private readonly bossPlacement: CapitalBossPlacement;
  private readonly localMap: LocalMapContext;
  private readonly trackedTargets: TrackedTargetContext;
  private readonly markerSensingContext: MarkerSensingContext;
  private readonly explorationOffers: ExplorationOfferContext;
  private readonly markerProjection: TargetMarkerContext;
  /** The open or suspended Whirlpool dialogue's context (prepareWhirlpoolDisk). */
  private readonly whirlpoolPendingPanel = () =>
    this.state.dialogue?.context ??
    (this.suspendedInteraction?.galaxy === 3
      ? this.suspendedInteraction.dialogue.context
      : undefined);
  /** Each flight's offering places and the trigger state they were worked out for. */
  private readonly offeredPlaces = new WeakMap<
    FlightState,
    { readonly key: string; readonly places: ReadonlySet<string> }
  >();
  private content: GameContent;
  private readonly saveRestore: SaveRestore;
  private readonly entropy: Entropy;
  private readonly talk: ConversationDirector;
  private shieldOreShortage: object | undefined;
  /** The explored record and reveal radius whose mapped share this flight last recorded. */
  private mappedAt: { readonly explored: string; readonly places: number } | null = null;
  /** The explored record and reveal radius Astra's story lead was last checked for in this flight. */
  private storyLeadChecked: { readonly explored: string; readonly places: number } | null = null;
  private storyLeadDue = false;
  /** The play view of the last step. */
  /** The last lamp Astra pointed out, and the flight she did it in. */
  private promptedLamp: { readonly flight: FlightState; readonly id: string } | undefined;
  private playView: { readonly height: number; readonly width: number } = SCREEN;
  private pickupFeedback: PickupFeedback[] = [];
  /** The game notice: its text, clock, rank and spoken form (notices.ts). */
  private readonly notices = new GameNotices({
    heldFlight: () => this.heldFlight,
    screen: () => this.screen,
    state: () => this.state,
  });
  /** Held-job moments since the last flight step, for the conversation director. */
  private jobMoments: (JobMoment | "jobComplete")[] = [];
  /** A Scan added an unsold chart since the last flight step, for Astra's chart hint. */
  private chartedForSale = false;
  difficulty: Difficulty = "hard";
  /** Ada has docked in this campaign, which skips the dock lesson. */
  private hasDocked = false;
  // The docked station keeper's greeting: the keeper, this docking's lines and the one on show.
  private greeting: StationGreetingVisit | null = null;
  private readonly achievementCelebrations = new AchievementCelebrations(() => this.state);
  private achievementCovered = false;
  private previousSeed = 0;
  // Every launch shows the title. Continue restores a saved story cursor or the held flight.
  private startShown = true;
  // A flight saved mid-flight, with its notice, held off the state while the launch's start
  // screen shows so nothing in flight runs or shows; save() writes it back unchanged and
  // Continue restores it.
  private heldFlight: HeldFlight | null = null;
  private droppedStationJob: {
    readonly flight: FlightState;
    readonly station: string;
    readonly row: JobRow;
  } | null = null;
  private stationTalkVisit: {
    readonly flight: FlightState;
    readonly stationId: string;
    readonly panel: DialogueState;
    /** Quartz's answer to ore given in this visit, until Ada's ore changes or Done. */
    readonly reply?: { readonly cargo: number; readonly text: string };
  } | null = null;
  /**
   * The conversation with a topic list that Ada is reading: the copy of each of its panels so far,
   * and the panel or scene marker its last choice opened.
   */
  private thread: {
    readonly copies: readonly [InteractionCopy, ...InteractionCopy[]];
    readonly next: DialogueState | null;
    readonly root: DialogueState;
  } | null = null;
  /** A docked station's shop, projects, exchange and paints (dockedServices.ts). */
  private readonly dockedServices = new DockedServices({
    achievementCelebrations: () => this.achievementCelebrations,
    pullLoadout: () => this.pullLoadout(),
    pushLoadout: () => this.pushLoadout(),
    recordAchievement: (event) => this.recordAchievement(event),
    state: () => this.state,
    talk: () => this.talk,
    undock: () => this.undock(),
  });
  private story: StoryPosition | null = null;
  private changedReplayFrom: string | undefined;
  private choosingReplay = false;
  private heldStory: { position: StoryPosition; slept: number } | null = null;
  private readonly emergencyReferences = new WeakMap<Scene, StorySceneReference>();
  private queuedNeedleTalk = false;
  // Use presses refused so far, which the scene plays as the Use disc's refusal cue; never saved.
  private useRefusalCount = 0;
  /** Ada's visit away from flight, which leaving lines and the counters' minus sum up. */
  private visit: Visit | null = null;
  private lastVisitCost: VisitCost = { id: 0, ore: 0, settled: true, stardust: 0 };
  /**
   * The last visit's lines until they have played. A save keeps the instructions they replace, so
   * Continue plays those instead.
   */
  private leaving: {
    readonly at: number;
    readonly flight: FlightState;
    readonly id: number;
    readonly lines: readonly LeavingLine[];
    queued: boolean;
  } | null = null;
  // A closed card Use can reopen while Ada stays within Talk range of the place it opened at.
  private suspendedInteraction: {
    readonly dialogue: DialogueState;
    readonly galaxy: GalaxyNumber;
    readonly place: string;
  } | null = null;
  private depletionContinuation = false;
  private readonly playedInterludes = new Set<Scene>();

  // The galaxy map's ship, always on an open galaxy, and the locked galaxy whose panel shows
  // in its place after a tap or focus (null for the ship's own).
  private selection: RoutePosition | null = null;
  private viewing: RoutePosition | null = null;
  // The story page the galaxy map opened from at boarding, which its close X shows again.
  private boardedFrom: StoryPosition | null = null;
  // The galaxy map opened in flight from the local map's Galaxies, over the paused flight.
  private galaxyMapInFlight = false;
  /** Whether Go home opened the galaxy map in flight, rather than the local map's Galaxies. */
  private galaxyMapByGoHome = false;
  // The flight to state.newGalaxies that the galaxy map shows at boarding, fixed as it opens; the
  // opened positions show locked until it ends.
  private unlockFlight: RouteFlight | null = null;
  constructor(content: GameContent, entropy: Entropy, saveRestore: SaveRestore, saved?: unknown) {
    this.content = content;
    this.bossPlacement = { cells: new WeakMap(), content };
    this.explorationOffers = {
      content,
      current: () => this.current,
      jobContext: (flight) => this.jobContext(flight),
    };
    this.markerSensingContext = {
      current: () => this.current,
      scannedSite: (id) => this.scannedSite(id),
      sensings: this.targetSensing,
      siteIndexOf: (flight) => this.siteIndexOf(flight),
      state: () => this.state,
    };
    this.trackedTargets = {
      canonicalPoiName: (galaxy, id) => this.canonicalPoiName(galaxy, id),
      chapterContext: () => this.chapterContext(),
      current: () => this.current,
      destinationLabel: (id) => this.destinationLabel(id),
      friendTarget: (flight) => this.friendTarget(flight),
      jobObjective: () => this.jobObjective,
      label: (key) => this.label(key),
      manualTrack: (flight, revealed) => this.manualTrack(flight, revealed),
      markerPoint: (flight, id) => this.markerPoint(flight, id),
      state: () => this.state,
      trackedQuest: (flight) => this.trackedQuestTrack(flight),
      whirlpoolDiskWaypoint: (flight) => this.whirlpoolDiskWaypoint(flight),
    };
    this.localMap = {
      chapterContext: () => this.chapterContext(),
      content,
      current: () => this.current,
      destinationLabel: (id) => this.destinationLabel(id),
      destinations: () => this.destinations(),
      friendHeart: (flight) => friendCalled(flight.galaxy, this.state)?.place,
      friendTarget: (flight) => this.friendTarget(flight),
      jobMapTarget: (flight) => this.jobMapTarget(flight),
      jobObjective: () => this.jobObjective,
      jobText: (job) => this.jobText(job),
      keeperStationName: (galaxy, id) => this.keeperStationName(galaxy, id),
      label: (key) => this.label(key),
      locatedProgress: (galaxy) => this.locatedProgress(galaxy),
      markerStore: (flight) => this.markerStore(flight),
      objective: () => this.objective,
      objectiveId: (galaxy) => this.objectiveId(galaxy),
      objectiveIndex: (galaxy) => this.objectiveIndex(galaxy),
      placeLabel: (id) => this.placeLabel(id),
      questLines: (galaxy) => this.questLines(galaxy),
      repeatablePlaces: (flight) => this.repeatablePlaces(flight),
      revealedPlaces: (flight) => this.revealedPlaces(flight),
      scannableSites: (flight) => this.scannableSites(flight),
      scannedSite: (id) => this.scannedSite(id),
      state: () => this.state,
      storyLead: (flight) => this.storyLead(flight),
      trackedQuest: (flight) => this.trackedQuestTrack(flight),
      whirlpoolDiskWaypoint: (flight) => this.whirlpoolDiskWaypoint(flight),
    };
    this.markerProjection = {
      current: () => this.current,
      flightIndicators: (flight, job, needle) => this.flightIndicators(flight, job, needle),
      friendHeart: (flight) => friendCalled(flight.galaxy, this.state)?.place,
      jobIndicator: (flight) => this.jobIndicator(flight),
      localMap: this.localMap,
      markerPoint: (flight, id) => this.markerPoint(flight, id),
      markerRegistry: this.markerRegistry,
      markerSensingContext: this.markerSensingContext,
      markerStore: (flight) => this.markerStore(flight),
      needleMarkerObjective: (flight) => this.needleMarkerObjective(flight),
      projection: () => this.projection,
      repeatablePlaces: (flight) => this.repeatablePlaces(flight),
      revealedPlaces: (flight) => this.revealedPlaces(flight),
      scanLeads: this.scanLeads,
      scannedSite: (id) => this.scannedSite(id),
      state: () => this.state,
      targetObject: (flight, id) => this.targetObject(flight, id),
      trackedTargets: this.trackedTargets,
    };
    this.entropy = entropy;
    this.saveRestore = saveRestore;
    const restored = saveRestore.restoreGameSave(content, saved);
    this.state = restored ?? newGameState();
    const phantom = this.state.progress[6];
    // An older save past the start of Phantom's quest never recorded it.
    if (phantom.opened && phantomQuestStarted(phantom)) {
      phantom.introduced = true;
    }
    const navigation = restored as
      | (GameState & {
          pendingInteraction?: { dialogue?: DialogueState; galaxy?: GalaxyNumber; place?: unknown };
          depletionContinuation?: unknown;
        })
      | null;
    const pendingStory = (restored as GameSave | null)?.pendingStory;
    if (pendingStory) {
      const position = readStoryCursor(
        {
          resolve: (reference) => {
            const scene = resolveStoryScene(this.storySceneContext, reference);
            if (scene?.id === "jumpHome") {
              this.emergencyReferences.set(scene, reference);
            }
            return scene;
          },
        },
        pendingStory.cursor,
      );
      if (position) {
        this.heldStory = { position, slept: pendingStory.slept };
        this.changedReplayFrom = pendingStory.changedReplayFrom;
      }
      delete (this.state as GameSave).pendingStory;
    }
    if (this.state.flight?.galaxy === 5 && this.state.dialogue?.context === "activity:pip") {
      this.state.dialogue = this.courierUnavailableDialogue();
    }
    const pending = navigation?.pendingInteraction;
    if (
      pending?.galaxy &&
      GALAXY_NUMBERS.includes(pending.galaxy) &&
      typeof pending.place === "string" &&
      pending.dialogue &&
      // Earlier saves suspended the hub's ore panel, which has nothing left to do.
      pending.dialogue.context !== "deposit" &&
      this.saveRestore.restoreSave({ ...this.state, dialogue: pending.dialogue })
    ) {
      this.suspendedInteraction = {
        dialogue:
          pending.galaxy === 5 && pending.dialogue.context === "activity:pip"
            ? this.courierUnavailableDialogue()
            : pending.dialogue,
        galaxy: pending.galaxy,
        place: pending.place,
      };
    }
    this.depletionContinuation =
      navigation?.depletionContinuation === true && this.state.mode === "home";
    // The save's navigation fields live on the model, not in its state.
    delete (this.state as GameSave).depletionContinuation;
    delete (this.state as GameSave).pendingInteraction;
    // Saved facts restore lifetime progress without queueing new celebrations.
    reconcileCampaignAchievements(this.state, this.state.flight);
    this.achievementCelebrations.restore();
    this.talk = new ConversationDirector(
      [...CONVERSATIONS, ...PROJECT_THANKS, ...PROJECT_RELAYS],
      this.state.seenConversations,
    );
    this.talk.setEligibilityReader(() => {
      const flight = this.state.flight;
      const progress = flight && this.state.progress[flight.galaxy];
      return {
        galaxy: flight?.galaxy ?? null,
        holodisks: holodisksHeld(this.state.progress),
        questComplete: progress?.questComplete ?? false,
        resolved: progress?.resolved ?? false,
      };
    });
    if (this.state.mode === "space") {
      this.holdFlight();
    }
  }
  /**
   * Sets the flight aside for Continue (rules.md "What each event keeps"): opening the app and
   * Back to title resume it exactly, its tow, calf and carried items included.
   */
  private holdFlight(): void {
    this.rescueHandoffs = [];
    this.pickupFeedback = [];
    this.queuedNeedleTalk = false;
    const { dialogue, docked, flight, mode, notice } = this.state;
    this.heldFlight = { dialogue, docked, flight, mode, notice };
    this.state.mode = "home";
    this.state.flight = null;
    this.state.dialogue = null;
    this.state.docked = null;
    this.state.notice = "";
  }
  /** Astra's refusal of a Use press: the line and the Use disc's refusal cue. */
  private refuseUse(refusal: RefusalCase): void {
    this.notices.refuseAs(refusal);
    this.useRefusalCount++;
  }
  tickHeldFlight(seconds: number): void {
    this.notices.tickHeldFlight(seconds);
  }
  get dockedNotice(): GameNotices["dockedNotice"] {
    return this.notices.dockedNotice;
  }
  dismissNotice(): void {
    this.notices.dismissNotice();
  }
  get noticeOpacity(): number {
    return this.notices.noticeOpacity;
  }
  get noticeInlineText(): DialogueText | undefined {
    return this.notices.noticeInlineText;
  }
  get textNoticeOpacity(): number {
    return this.notices.textNoticeOpacity;
  }
  get refusalShowing(): boolean {
    return this.notices.refusalShowing;
  }
  get refusalLine(): ConversationView | null {
    return this.notices.refusalLine;
  }
  private get achievementPresentationCovered(): boolean {
    return (
      this.achievementCovered ||
      this.screen !== "space" ||
      Boolean(this.state.dialogue || this.state.docked) ||
      this.hubSceneCoversFlightDialogue
    );
  }
  /** The trophy notice follows exactly the currently shown Astra unlock line. */
  get achievementNotice(): { readonly name: string } | undefined {
    if (this.achievementPresentationCovered || this.notices.foregroundNoticeShowing) {
      return undefined;
    }
    const name = this.talk.achievementName;
    return name === undefined ? undefined : { name };
  }
  /** A warning shows in the box, over any notice but a press refusal. */
  get warningShowing(): boolean {
    return this.state.mode === "space" && this.talk.warningShowing && !this.refusalShowing;
  }
  /**
   * The line the conversation box shows now, if any: Astra's press refusal, a warning's or scan
   * receipt's, or another with no notice.
   */
  get conversation(): ConversationView | null {
    const refusal = this.refusalLine;
    if (refusal) {
      return refusal;
    }
    if (
      this.state.mode !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      this.screen !== "space"
    ) {
      return null;
    }
    const flight = this.state.flight;
    if (flight?.phantom?.blockadePhases) {
      queuePhantomBlockadeCue(this.talk, this.state.seenConversations, {
        content: this.content,
        flight,
        progress: this.current,
      });
    }
    if (this.notices.foregroundNoticeShowing && !this.talk.showsOver(this.notices.noticeRank)) {
      const spoken = this.notices.spokenNoticeShowing;
      return spoken ? this.notices.spokenNoticeView(spoken) : null;
    }
    const showing = this.talk.showing;
    if (!showing || (showing.achievement && this.achievementPresentationCovered)) {
      return null;
    }
    const { desktop, inlineText, mood = "neutral", speaker, text } = showing.line;
    const name = speakerName(this.state.progress, speaker);
    const place = flight && this.linePlace(flight, showing, name);
    const { discoveryFadeEnd } = showing;
    const trigger = showing.conversation.trigger.kind;
    const category: DialogueCategory | undefined =
      showing.taskCategory ??
      (trigger === "job" || trigger === "jobLore"
        ? "job"
        : trigger === "funded" || trigger === "projects"
          ? "project"
          : trigger === "chapter" && showing.instance.startsWith("chapter:cue:")
            ? "story"
            : undefined);
    return {
      ...(showing.achievement ? { achievement: true as const } : {}),
      ...(discoveryFadeEnd === undefined ? {} : { discoveryFadeEnd }),
      ...(desktop === undefined ? {} : { desktop }),
      ...(inlineText !== undefined &&
      (typeof inlineText === "string" ? inlineText : inlineText.text) === text
        ? { inlineText }
        : {}),
      elapsed: showing.elapsed,
      key: `${showing.instance}:${showing.lineIndex}`,
      mood,
      name,
      named: speaker === "archie" && name === ARCHIE_NAMED.name,
      ...(place ? { place } : {}),
      ...(category ? { quest: { category } } : {}),
      side: SPEAKERS[speaker].side,
      speaker,
      text,
    };
  }

  private taggedLine: {
    readonly identified: boolean;
    readonly line: ConversationLine;
    readonly place: PlaceTag | undefined;
  } | null = null;

  /**
   * The Map place the line sends Ada to, named unless Ada has yet to identify it or it is the
   * speaker. It is read once a line, and again when Ada identifies the place.
   */
  private linePlace(
    flight: FlightState,
    { line }: { readonly line: ConversationLine },
    speaker: string,
  ): PlaceTag | undefined {
    const id = line.sendsTo;
    if (id === undefined) {
      return undefined;
    }
    const identified = this.markerStore(flight).get(id) === "identified";
    if (this.taggedLine?.line !== line || this.taggedLine.identified !== identified) {
      const place = this.map?.places.find((found) => found.id === id);
      this.taggedLine = {
        identified,
        line,
        place: place && placeTag(place, speaker),
      };
    }
    return this.taggedLine.place;
  }
  /** Called only after the visible conversation box has rendered this exact line. */
  pennyNoticeDisplayed(key: string): void {
    const f = this.state.flight;
    if (!f || this.conversation?.key !== key) {
      return;
    }
    const prefix = `penny:${f.galaxy}:`;
    const instance = key.slice(0, key.lastIndexOf(":"));
    if (instance.startsWith(prefix)) {
      const id = instance.slice(prefix.length);
      const store = this.markerStore(f);
      if (this.markerPoint(f, id) && store.get(id) !== "identified") {
        store.set(id, "sensed");
      }
    }
  }

  /** Marker identification is a renderer acknowledgment, separate from chart and story progress. */
  markerTargetDisplayed(id: string): void {
    const f = this.state.flight;
    if (!f || this.screen !== "space" || this.state.dialogue || this.state.docked) {
      return;
    }
    // The family's charted waypoint can display before Sounder releases the disk body.
    if (f.galaxy === 3 && id === "holodisk" && !this.floatingHolodisk(f)) {
      return;
    }
    acknowledgeHostileStationIdentification(this.state.progress[f.galaxy], f, id);
    const store = this.markerStore(f);
    if (store.get(id) === "identified") {
      return;
    }
    const point = this.markerPoint(f, id);
    if (!point) {
      return;
    }
    store.set(id, "identified");
    const object = f.objects.find((candidate) => candidate.id === id);
    const relevant = this.poiNearby(f, point);
    const site =
      !object && !this.current.charted.includes(id)
        ? flightLandmarkSites(f).find((candidate) => candidate.id === id)
        : undefined;
    const cue =
      object?.kind === "destination" && id === "holodisk"
        ? { id, kind: "storyPlace" as const }
        : site && landmarkCue(site);
    if (cue) {
      const confirmation = this.poiVisitConfirmation(f, { cue, relevant });
      if (confirmation) {
        this.talk.poiDiscovered(
          confirmation.cue,
          confirmation.relevant,
          false,
          confirmation.onFirstShowing,
        );
      }
    }
  }

  /**
   * A drawn discovery cache can announce its discovery lore once per encounter, including
   * Continue. A cache takes no marker knowledge (gameplay/rules.md "Space encounters and
   * feedback").
   */
  discoveryCacheDisplayed(id: string): void {
    const flight = this.state.flight;
    if (
      !flight ||
      this.screen !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      this.seenCaches.has(id)
    ) {
      return;
    }
    const cache = flight.objects.find((object) => object.id === id);
    if (
      cache &&
      cache.hp > 0 &&
      isDiscoveryCache(cache) &&
      this.talk.poiDiscovered(
        { group: `${flightEncounterSeed(flight)}:${id}`, kind: "cache" },
        this.poiNearby(flight, cache),
      )
    ) {
      this.seenCaches.add(id);
    }
  }

  private poiNearby(flight: FlightState, point: Vec): () => boolean {
    return () =>
      this.state.flight === flight &&
      worldDistance(flightWorldContext(flight), flight.player, point) <=
        radarRanges(flight.levels.radar).places;
  }

  /** Use the existing marker/landmark identities and the flight's wrapped closing velocity. */
  /** `landmarks` holds at least each landmark within Penny's range, in their order. */
  private poiApproach(
    flight: FlightState,
    sensed: readonly string[],
    landmarks: readonly (LandmarkSite | ProceduralPoi)[],
  ): PoiApproach | undefined {
    if (flight.velocity.x === 0 && flight.velocity.y === 0) {
      return undefined;
    }
    const progress = this.state.progress[flight.galaxy];
    const store = this.markerStore(flight);
    const held = this.held;
    const candidates = new Map<string, PoiApproachKind>();
    if (held?.type === "delivery" && held.carrying) {
      candidates.set(held.target.id, "job");
    }
    if (this.talk.heardScanLesson) {
      for (const site of landmarks) {
        if (store.get(site.id) === "identified" && !candidates.has(site.id)) {
          candidates.set(site.id, "landmark");
        }
      }
    }
    for (const id of sensed) {
      if (!candidates.has(id) && this.talk.heardPennyPoint(id)) {
        candidates.set(id, "unknown");
      }
    }

    const closing = (id: string, kind: PoiApproachKind): number => {
      if (
        this.state.flight !== flight ||
        this.screen !== "space" ||
        this.state.dialogue ||
        this.state.docked ||
        this.hubSceneCoversFlightDialogue
      ) {
        return Infinity;
      }
      const point = this.markerPoint(flight, id);
      const identified = this.markerStore(flight).get(id) === "identified";
      if (!point) {
        return Infinity;
      }
      if (
        (kind === "unknown" && (identified || point.known)) ||
        (kind === "landmark" && (!identified || progress.charted.includes(id))) ||
        (kind === "job" &&
          (!point.known ||
            this.held?.id !== held?.id ||
            this.held?.target.id !== id ||
            !this.held.carrying))
      ) {
        return Infinity;
      }
      const delta = worldDelta(flightWorldContext(flight), flight.player, point);
      const distance = Math.hypot(delta.x, delta.y);
      return distance > this.content.tuning.talkRange &&
        distance <= radarRanges(flight.levels.radar).places &&
        delta.x * flight.velocity.x + delta.y * flight.velocity.y > 0
        ? distance
        : Infinity;
    };
    let selected: PoiApproach | undefined;
    let best = Infinity;
    for (const [id, kind] of candidates) {
      const instance = `poi:approach:${flight.galaxy}:${flightEncounterSeed(flight)}:${id}`;
      if (this.state.seenConversations.includes(instance)) {
        continue;
      }
      const distance = closing(id, kind);
      if (distance < best) {
        best = distance;
        const relevant = () => Number.isFinite(closing(id, kind));
        const presentation =
          kind === "unknown" && flight.galaxy === 5 && id === ANDROMEDA_PLACES.pip
            ? undefined
            : this.poiVisitPresentation(flight, id, relevant);
        selected = { instance, kind, relevant, ...presentation };
      }
    }
    return selected;
  }

  private coverPoiArrival(flight: FlightState, id: string): void {
    const visit = this.poiVisits.get(flight)?.get(id);
    if (visit) {
      visit.heard = true;
    }
  }

  private poiVisitPresentation(flight: FlightState, id: string, relevant?: () => boolean) {
    const visits = this.poiVisits.get(flight);
    const visit = visits?.get(id);
    if (!visit) {
      return undefined;
    }
    let showing = false;
    return {
      onFirstShowing: () => {
        showing = true;
        visit.heard = true;
      },
      relevant: () =>
        this.state.flight === flight &&
        visits?.get(id) === visit &&
        (showing || !visit.heard) &&
        relevant?.() !== false,
    };
  }

  private poiVisitConfirmation(
    flight: FlightState,
    confirmation: PoiConfirmation,
  ): PoiConfirmation | null {
    if (confirmation.cue.kind === "cache") {
      return confirmation;
    }
    const { id } = confirmation.cue;
    if (id === undefined) {
      return confirmation;
    }
    // A lost ship leaves once helped, so it is no new place on the map.
    if (ANDROMEDA_LOST_SHIPS.some((ship) => ship === id)) {
      return null;
    }
    const presentation = this.poiVisitPresentation(flight, id, confirmation.relevant);
    if (presentation && flight.galaxy === 5 && id === ANDROMEDA_PLACES.pip) {
      return null;
    }
    return { ...confirmation, ...presentation };
  }

  private poiArrivalLine(
    flight: FlightState,
    id: string,
    point: PennyPoint,
  ): ConversationLine | undefined {
    if (flight.galaxy === 5 && id === ANDROMEDA_PLACES.pip) {
      const text = this.pipGuidance();
      const checksBeacon = this.state.progress[5].introduced && this.state.progress[5].stage === 1;
      return text
        ? {
            speaker: "astra",
            text,
            ...(checksBeacon ? { sendsTo: ANDROMEDA_PLACES.beacon } : {}),
          }
        : undefined;
    }
    if (stationSymbol(point.symbol)) {
      return poiDiscoveryPool(flight.galaxy, { id, kind: "station" })[0]?.lines[0];
    }
    if (point.category === "discovery") {
      const landmark = landmarkById(flightWorldContext(flight), flight.galaxy, id);
      const authored = poiDiscoveryPool(
        flight.galaxy,
        landmark ? landmarkCue(landmark) : { id, kind: "landmark", symbol: point.symbol },
      )[0]?.lines[0];
      if (authored) {
        return authored;
      }
      if (!this.scannedSite(id)) {
        return { speaker: "astra", text: LANDMARK_SCAN_COPY.surveyAbout };
      }
      const site = this.scannableSite(flight, id);
      return site
        ? {
            speaker: "astra",
            text: LANDMARK_SCAN_COPY.outcomeRemembered.replace(
              "{target}",
              landmarkLabel((key) => this.label(key), site),
            ),
          }
        : undefined;
    }
    const resolved = resolveTargetObject(flight, id);
    if (resolved.state !== "present" || resolved.object.kind !== "destination") {
      return undefined;
    }
    const { role } = resolved.object;
    const authored = poiDiscoveryPool(flight.galaxy, {
      id,
      kind: "storyPlace",
      ...(role === ANDROMEDA_PLACES.settlement ? { role } : {}),
    })[0]?.lines[0];
    if (authored) {
      return authored;
    }
    return this.mappedPlace(flight, id) ? MAPPED_PLACE_RETURN_LINE : undefined;
  }

  /** Astra's guidance at Pip for the chapter's current stage (gameplay/player-copy.md). */
  private pipGuidance(): string | undefined {
    const progress = this.state.progress[5];
    return !progress.introduced
      ? ANDROMEDA_STATION_HINT
      : progress.stage === 1
        ? "Check the dark guide beacon first."
        : sentence(this.objectiveFor(5)) || undefined;
  }

  /**
   * Whether "Saved to the map" fits `id`: a physical destination Ada knows, with its own map
   * entry. Visual identification alone does not qualify, and story ships never do.
   */
  private mappedPlace(flight: FlightState, id: string): boolean {
    const resolved = resolveTargetObject(flight, id);
    return (
      resolved.state === "present" &&
      resolved.object.kind === "destination" &&
      this.current.known.includes(id) &&
      stationForMapDestination(flight.galaxy, id) === null &&
      !(flight.galaxy === 4 && id === "holodisk") &&
      !storyCharacter(flight.galaxy, id)
    );
  }

  private flightQuipAllowed(flight: FlightState): boolean {
    return (
      this.state.flight === flight &&
      this.screen === "space" &&
      !this.state.dialogue &&
      !this.state.docked &&
      !this.inDanger &&
      !this.hubSceneCoversFlightDialogue &&
      this.suspendedInteraction?.galaxy !== flight.galaxy
    );
  }

  private cueFlightReaction(
    flight: FlightState,
    event: FlightReaction,
    ready?: () => boolean,
  ): void {
    this.talk.flightReaction(
      event,
      () => this.state.flight === flight,
      () =>
        !this.achievementPresentationCovered &&
        this.flightQuipAllowed(flight) &&
        ready?.() !== false,
    );
  }

  private repairedBeaconQuip(flight: FlightState, point: Vec): void {
    const world = flightWorldContext(flight);
    this.talk.contextualFlightQuip(
      () =>
        this.flightQuipAllowed(flight) &&
        this.current.stage >= 6 &&
        worldDistance(world, flight.player, point) <= this.content.tuning.approachRadius,
    );
  }

  private cueContextualFlight(
    flight: FlightState,
    previous: Vec,
    events: readonly FlightEvent[],
    seconds: number,
  ): void {
    const legacySeen = this.state.seenConversations.includes(flightQuipId(flight.galaxy));
    if (
      legacySeen &&
      (flight.galaxy !== 3 ||
        this.state.seenConversations.includes(flightReactionId("whirlpoolCurrent")))
    ) {
      return;
    }
    const allowed = () => this.flightQuipAllowed(flight);
    const progress = this.current;
    if (flight.galaxy === 1) {
      if (progress.questItem === "food") {
        this.talk.contextualFlightQuip(() => allowed() && progress.questItem === "food");
      }
    } else if (flight.galaxy === 2) {
      const collected = events.some((event) => event.type === "collected" && event.fieldOre);
      if (progress.introduced && flight.cargo > 0 && collected) {
        const deposited = progress.deposited;
        this.talk.contextualFlightQuip(
          () => allowed() && flight.cargo > 0 && progress.deposited === deposited,
        );
      }
    } else if (flight.galaxy === 3) {
      const qualified = () =>
        allowed() && !this.calfAway && this.state.seenConversations.includes("current:first");
      const previousRide = this.currentQuipRides.get(flight);
      const lessonComplete =
        this.state.seenConversations.includes("current:first") &&
        !this.talk.pending("current:first");
      const id =
        lessonComplete && !this.calfAway && allowed()
          ? followingCurrent(flight, previous)
          : undefined;
      if (!id) {
        if (
          previousRide &&
          previousRide.seconds >= 2 &&
          previousRide.x === previous.x &&
          previousRide.y === previous.y &&
          leftCurrent(flight, previous, previousRide.id)
        ) {
          this.cueFlightReaction(flight, "whirlpoolCurrent");
        }
        this.currentQuipRides.delete(flight);
        return;
      }
      const ride =
        previousRide?.id === id && previousRide.x === previous.x && previousRide.y === previous.y
          ? previousRide
          : { id, seconds: 0, x: previous.x, y: previous.y };
      ride.x = flight.player.x;
      ride.y = flight.player.y;
      ride.seconds += seconds;
      this.currentQuipRides.set(flight, ride);
      if (!legacySeen && qualified() && ride.seconds >= 2) {
        this.talk.contextualFlightQuip(
          () =>
            qualified() &&
            this.currentQuipRides.get(flight) === ride &&
            ride.x === flight.player.x &&
            ride.y === flight.player.y,
        );
      }
    } else if (flight.galaxy === 4) {
      const qualified = () =>
        allowed() &&
        progress.needle?.practiceLit === NEEDLE.practiceGates &&
        !progress.needle.bobbinLit &&
        progress.needle.eyeLit === 0 &&
        !flight.needle?.startedCourse &&
        heldActivity(4, this.state)?.id !== "threadNeedle";
      if (qualified() && leftNeedlePractice(flight, previous)) {
        this.talk.contextualFlightQuip(qualified);
      }
    } else if (flight.galaxy === 5 && progress.stage >= 6 && allowed()) {
      const beacon = flight.world.notables[ANDROMEDA_PLACES.beacon];
      if (beacon) {
        this.repairedBeaconQuip(flight, beacon);
      }
    }
  }

  private cueMarkedPoiArrivals(flight: FlightState): void {
    const visits = this.poiVisits.get(flight);
    if (!visits?.size) {
      return;
    }
    const world = flightWorldContext(flight);
    const range = this.content.tuning.talkRange;
    const coversFlight = () => this.approachSpeechFits(flight);
    const currentPoint = (id: string) => {
      const point = this.markerPoint(flight, id);
      return point &&
        (point.known || this.markerStore(flight).get(id) === "identified") &&
        worldDistance(world, flight.player, point) <= range
        ? point
        : null;
    };
    for (const [id, visit] of visits) {
      const distance = worldDistance(world, flight.player, visit.point);
      if (distance > radarRanges(flight.levels.radar).places) {
        visits.delete(id);
        continue;
      }
      // Physical POIs are anchored. Keep the last shown position for the range check and
      // resolve the live target only when an unheard arrival can actually speak.
      if (distance > range) {
        if (visit.arrived) {
          visits.set(id, { arrived: false, heard: false, point: visit.point });
        }
        continue;
      }
      visit.arrived = true;
      if (
        visit.heard ||
        !coversFlight() ||
        (flight.galaxy === 1 && id === "growers" && !this.current.introduced)
      ) {
        continue;
      }
      const point = currentPoint(id);
      if (
        point &&
        flight.galaxy === 5 &&
        id === ANDROMEDA_PLACES.beacon &&
        this.current.stage >= 6
      ) {
        this.repairedBeaconQuip(flight, point);
        continue;
      }
      const line = point && this.poiArrivalLine(flight, id, point);
      if (!line) {
        continue;
      }
      const presentation = this.poiVisitPresentation(flight, id, () => {
        if (
          !coversFlight() ||
          (flight.galaxy === 5 && id === ANDROMEDA_PLACES.beacon && this.current.stage >= 6) ||
          worldDistance(world, flight.player, visit.point) > range
        ) {
          return false;
        }
        if (visit.heard) {
          return true;
        }
        const current = currentPoint(id);
        const next = current && this.poiArrivalLine(flight, id, current);
        return next?.text === line.text && next.speaker === line.speaker;
      });
      if (presentation) {
        this.talk.poiArrival(id, line, presentation);
      }
    }
  }

  /** Whether an approach line may speak: `flight` is flown in the open, with no card over it. */
  private approachSpeechFits(flight: FlightState): boolean {
    return (
      this.state.flight === flight &&
      this.screen === "space" &&
      !this.state.dialogue &&
      !this.state.docked &&
      !this.hubSceneCoversFlightDialogue &&
      this.suspendedInteraction?.galaxy !== flight.galaxy
    );
  }

  /**
   * A settlement's settler greets Ada the first time she is within Talk range of it
   * (gameplay/rules.md "Species and greeters"). The greeting is approach lore: it waits for the
   * gap behind warnings, story lines and the Munix meeting, and needs the settlement in Talk
   * range. It is saved for its settlement when its first line shows, and covers the visit's
   * approach line.
   */
  private cueSettlerGreetings(flight: FlightState): void {
    if (flight.galaxy !== 5 || !this.approachSpeechFits(flight)) {
      return;
    }
    const world = flightWorldContext(flight);
    const range = this.content.tuning.talkRange;
    for (const place of flight.objects) {
      if (
        place.kind !== "destination" ||
        place.role !== ANDROMEDA_PLACES.settlement ||
        worldDistance(world, flight.player, place) > range ||
        this.state.seenConversations.includes(settlerGreetingId(place.id))
      ) {
        continue;
      }
      this.talk.poiArrival(place.id, SETTLER_GREETING_LINES, {
        onFirstShowing: () => this.coverPoiArrival(flight, place.id),
        onceId: settlerGreetingId(place.id),
        relevant: () =>
          this.approachSpeechFits(flight) &&
          flight.objects.includes(place) &&
          worldDistance(world, flight.player, place) <= range,
      });
    }
  }

  /** Whirlpool's quest begins before Ada has talked with Marlo. */
  private beginMarloQuest(stage: 1 | 2): void {
    const progress = this.current;
    progress.stage = stage;
    if (!progress.introduced) {
      progress.introduced = true;
      progress.marloUnmet = true;
    }
  }

  /**
   * Marlo's in-flight lines (gameplay/rules.md "Marlo's rescue"): his call for help once a flight
   * while rocks trap him, which begins the quest, and his thanks when the last rock breaks. Each
   * is asked for again until it shows, so one that another line or a panel held back still plays.
   */
  private cueMarlo(f: FlightState): void {
    if (f.galaxy !== 3) {
      return;
    }
    const progress = this.current;
    const open = () => this.state.flight === f && !this.state.dialogue;
    const cue = (key: keyof typeof MARLO_FLIGHT_COPY, relevant: () => boolean, shown: () => void) =>
      this.talk.poiArrival(`marlo:${key}`, MARLO_FLIGHT_COPY[key], {
        chapterArrival: true,
        onFirstShowing: () => {
          shown();
          this.coverPoiArrival(f, "whale");
        },
        ready: () => this.approachSpeechFits(f),
        relevant: () => open() && relevant(),
      });
    if (f.marlo?.thanksDue) {
      cue(
        "rocksCleared",
        () => progress.stage === 2,
        () => delete f.marlo?.thanksDue,
      );
      return;
    }
    const whale = f.objects.find(({ id }) => id === "whale");
    const near = () =>
      whale !== undefined &&
      worldDistance(flightWorldContext(f), f.player, whale) <=
        this.content.tuning.whaleCallOutRange;
    if (!whaleTrapped(progress, f) || !near()) {
      return;
    }
    if (!progress.introduced) {
      this.withTaskGuidance(f, {}, () => this.beginMarloQuest(1));
    }
    if (!f.marlo?.called) {
      // Once called, only this showing goes on; a talk replaces the record and so ends it.
      const called = { called: true } as const;
      cue(
        "callOut",
        () => whaleTrapped(progress, f) && (f.marlo?.called ? f.marlo === called : near()),
        () => {
          f.marlo = called;
        },
      );
    }
  }

  /** Talk with Marlo until Ada finds the family, for whom he asks again on every later talk. */
  private talkWithMarlo(f: FlightState): void {
    const progress = this.current;
    const talked = talkedWithMarlo(progress);
    this.coverPoiArrival(f, "whale");
    // The talk stands in for a line that still waits or shows.
    f.marlo = { called: true };
    delete progress.marloUnmet;
    const begun = progress.introduced;
    progress.introduced = true;
    progress.stage = progress.stage >= 2 ? 3 : 1;
    ensureWhaleDebris(this.content, this.state, f);
    if (begun && !talked) {
      // Ada takes the quest on here, although it began in flight.
      this.setQuestTrack(f, storyQuestId(3, progress.stage));
    }
    if (progress.stage === 1) {
      this.exchange(talked ? "trapped" : "whale");
    } else {
      this.exchange(talked ? "freed" : "freedMeeting");
    }
  }

  private cueGrowersApproach(flight: FlightState): void {
    if (
      flight.galaxy !== 1 ||
      !GROWERS_APPROACH_LINE ||
      this.current.introduced ||
      !this.current.known.includes("growers") ||
      this.state.seenConversations.includes(GROWERS_APPROACH_CUE) ||
      this.talk.pending(GROWERS_APPROACH_CUE)
    ) {
      return;
    }
    const relevant = () =>
      this.state.flight === flight &&
      !this.current.introduced &&
      this.suspendedInteraction === null &&
      !this.state.docked &&
      this.screen === "space" &&
      this.nearest() === "growers";
    if (relevant()) {
      this.talk.poiArrival("growers", GROWERS_APPROACH_LINE, {
        onFirstShowing: () => this.coverPoiArrival(flight, "growers"),
        onceId: GROWERS_APPROACH_CUE,
        relevant,
      });
    }
  }

  private markerStore(f: FlightState): TargetKnowledgeStore {
    const progress = this.state.progress[f.galaxy];
    return markerKnowledgeStore(progress, f, (id) => {
      if (Object.hasOwn(progress.markerKnowledge ?? {}, id)) {
        return true;
      }
      if (markerActorTracked(f, id)) {
        return false;
      }
      const resolved = this.targetObject(f, id);
      if (
        resolved.state === "present" &&
        (resolved.object.kind === "destination" || resolved.object.kind === "station")
      ) {
        return true;
      }
      return (
        Boolean(worldStationById(this.stationContext(f), ECONOMY, f.galaxy, id)) ||
        this.scannableSite(f, id) !== undefined ||
        isOreFieldId(id)
      );
    });
  }

  private markerPoint(f: FlightState, id: string): PennyPoint | null {
    const progress = this.state.progress[f.galaxy];
    const resolved = this.targetObject(f, id);
    if (resolved.state === "removed" || holdingPointLeft(f.galaxy, id, progress)) {
      return null;
    }
    const object = resolved.state === "present" ? resolved.object : undefined;
    // Only destinations, stations and enemies are marker targets among loaded objects; rocks,
    // debris, hazards, wrecks and pickups keep their own cues, whatever knowledge a save holds or
    // a draw acknowledges.
    if (object && !MARKER_OBJECT_KINDS.has(object.kind)) {
      return null;
    }
    const landmark = object ? undefined : this.scannableSite(f, id);
    const station = object
      ? undefined
      : worldStationById(this.stationContext(f), ECONOMY, f.galaxy, id);
    // A Search's glint is scenery, even if an old save still knows its point ID.
    const field = object ? undefined : oreFieldPlace(f, progress, id);
    const point =
      object ??
      station ??
      landmark ??
      field ??
      (id === "holodisk" ? this.whirlpoolDiskWaypoint(f) : null);
    if (!point || (object && object.hp <= 0)) {
      return null;
    }
    const minedOut = field !== undefined && oreFieldMinedOut(this.content, f, field);
    return {
      category:
        station ||
        object?.kind === "station" ||
        (object?.kind === "destination" && deliveryDestination(id))
          ? "station"
          : landmark
            ? "discovery"
            : "objective",
      id,
      known:
        firstIndex(progress.known, id) !== undefined ||
        firstIndex(progress.stations, id) !== undefined ||
        this.scannedSite(id),
      ...(minedOut ? { minedOut } : {}),
      symbol:
        object?.kind === "enemy"
          ? storyBoss(f.galaxy, id)
            ? "destination"
            : (edgeMarkerKind(object) ?? "enemy")
          : station || object?.kind === "station"
            ? "station"
            : landmark
              ? landmark.kind
              : id === "holodisk"
                ? "holodisk"
                : (DESTINATIONS[id]?.mapKind ?? "destination"),
      x: point.x,
      y: point.y,
      ...(field ? { zone: oreFieldLabel(minedOut) } : {}),
    };
  }

  /**
   * The places the current quest steps name, at their places with their real icons
   * (gameplay/quests.md "Marker eligibility"): the story step's destination, unless the step
   * explores or searches for a place Ada has not seen, and where the held job or activity sends
   * her. A search reveals only its search area, which the map already rings; a stranded craft and
   * the holodisk keep their own waypoints.
   */
  private revealedPlaces(f: FlightState): RevealedMapPlace[] {
    const progress = this.state.progress[f.galaxy];
    const objective = this.objectiveId(f.galaxy);
    const seen =
      objective !== null &&
      (progress.known.includes(objective) || this.markerStore(f).get(objective) === "identified");
    const story =
      progress.introduced &&
      !progress.resolved &&
      (seen || !UNNAMED_OBJECTIVES[f.galaxy].includes(this.objectiveIndex(f.galaxy)))
        ? [
            objective,
            questItemDestination(f.galaxy, progress),
            ...(f.galaxy === 5 && !lampLaneShip(progress) ? [lostShipDue(progress)] : []),
          ]
        : [];
    const job = this.held?.type === "search" ? undefined : this.jobMapTarget(f)?.id;
    // A chart sale track's station before Ada discovers it (quests.md "Chart sales").
    const chartStation = chartTrackStation(f);
    const chart =
      chartStation !== null && !progress.stations.includes(chartStation) ? chartStation : undefined;
    const places: RevealedMapPlace[] = [];
    for (const id of new Set([...story, job, chart])) {
      const place = id ? this.revealedPlace(f, id) : null;
      if (place) {
        places.push(place);
      }
    }
    // A place a story line adds to the map counts as a quest reveal: Andromeda's hidden relay.
    const relay = progress.known.includes(ANDROMEDA_REDACT.relayId)
      ? progress.redact?.relay
      : undefined;
    if (f.galaxy === 5 && relay && !places.some(({ id }) => id === ANDROMEDA_REDACT.relayId)) {
      places.push({
        id: ANDROMEDA_REDACT.relayId,
        kind: "destination",
        label: this.destinationLabel(ANDROMEDA_REDACT.relayId),
        symbol: destinationSymbol(ANDROMEDA_REDACT.relayId),
        x: relay.x,
        y: relay.y,
      });
    }
    const friend = this.friendTarget(f);
    if (friend?.label !== undefined) {
      const { id, label, symbol = "destination", x, y } = friend;
      places.push({ id, kind: "destination", label, symbol, x, y });
    }
    return [...places, ...cartwheelMiningChoices(this.content, f, progress)];
  }

  /** A named place's entry: a story destination, before it is placed too, a station or a landmark. */
  private revealedPlace(f: FlightState, id: string): RevealedMapPlace | null {
    if (id === "holodisk" || stationForMapDestination(f.galaxy, id) !== null) {
      return null;
    }
    const lamp = nextLamp(f);
    if (lamp?.id === id) {
      return {
        id,
        kind: "destination",
        label: this.label("lamp"),
        symbol: "destination",
        x: lamp.x,
        y: lamp.y,
      };
    }
    const resolved = this.targetObject(f, id);
    const object = resolved.state === "present" ? resolved.object : undefined;
    const planned = Object.hasOwn(DESTINATIONS, id)
      ? this.state.progress[f.galaxy].requiredSites?.[id]
      : undefined;
    const destination = object ? (object.kind === "destination" ? object : undefined) : planned;
    if (destination) {
      const symbol = DESTINATIONS[id]?.mapKind ?? "destination";
      const { x, y } = destination;
      return { id, kind: "destination", label: this.destinationLabel(id), symbol, x, y };
    }
    // A loaded undiscovered station stays revealed, so its tracked highlight shows wherever it is
    // loaded; a discovered one keeps its own named place.
    if (
      object &&
      (object.kind !== "station" || this.state.progress[f.galaxy].stations.includes(id))
    ) {
      return null;
    }
    const station = worldStationById(this.stationContext(f), ECONOMY, f.galaxy, id);
    if (station) {
      const { x, y } = station;
      return {
        id,
        kind: "station",
        label: this.keeperStationName(f.galaxy, id),
        symbol: "station",
        x,
        y,
      };
    }
    const site = this.scannableSite(f, id);
    if (!site) {
      return null;
    }
    const label = this.canonicalPoiName(f.galaxy, id) ?? this.label(site.name);
    return { id, kind: "landmark", label, symbol: site.kind, x: site.x, y: site.y };
  }

  /** One merged registry for ordinary, sensed, quest and active encounter targets. */
  targetMarkers(
    area: Rect,
    options: { readonly readOnly?: boolean; readonly useCalloutId?: string } = {},
  ): PennyMarker[] {
    const f = this.state.flight;
    if (!f || this.screen !== "space") {
      return [];
    }
    const { markers, questTracks, useMarker, waypoints } = this.projectTargetMarkers(
      f,
      area,
      options.readOnly,
      options.useCalloutId,
    );
    const view = { area: { ...area }, flight: f, questTracks, waypoints };
    for (const marker of markers) {
      this.markerViews.set(marker, marker === useMarker ? { ...view, useCallout: true } : view);
    }
    return markers;
  }

  /** Only a placed flight marker can start an arrival visit. */
  flightMarkerShown(marker: PennyMarker): void {
    const view = this.markerViews.get(marker);
    if (
      !view ||
      marker.useCalloutOnly ||
      this.state.flight !== view.flight ||
      this.screen !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      view.waypoints.has(marker.id) ||
      marker.jobType ||
      marker.symbol === "guard" ||
      marker.symbol === "heavy" ||
      marker.symbol === "enemy"
    ) {
      return;
    }
    const visits = getOrInsertComputed(
      view.flight,
      () => new Map<string, MarkedPoiVisit>(),
      this.poiVisits,
    );
    const visit = visits.get(marker.id);
    if (visit) {
      visit.point = marker;
    } else {
      visits.set(marker.id, { arrived: false, heard: false, point: marker });
    }
  }

  private projectTargetMarkers(
    f: FlightState,
    area: Rect,
    readOnly = false,
    useCalloutId?: string,
  ) {
    return this.inProjection(f, () => {
      const projection = projectTargetMarkers(this.markerProjection, f, area, readOnly);
      const markers: PennyMarker[] = projection.markers;
      let useMarker: PennyMarker | undefined;
      if (useCalloutId && this.useTarget?.id === useCalloutId) {
        useMarker = markers.find(({ id }) => id === useCalloutId);
        if (!useMarker) {
          const point = this.markerPoint(f, useCalloutId) ?? this.useCalloutPoint(f, useCalloutId);
          if (point) {
            useMarker = {
              ...point,
              identified: point.known || projection.known.has(useCalloutId),
              onScreen: true,
              useCalloutOnly: true,
            };
            markers.push(useMarker);
          }
        }
      }
      return { ...projection, markers, useMarker };
    });
  }

  /**
   * A Use target that is no marker target of its own, for the in-world Use icon's hit target: a
   * rescue's stranded craft before hookup or the guided calf.
   */
  private useCalloutPoint(f: FlightState, id: string): PennyPoint | null {
    const { craft } = this.jobScenery;
    const at =
      (craft?.id === id ? craft : this.friendPoint(id)) ??
      (id === "activity:calf" ? f.calf : undefined);
    return at ? { category: "objective", id, known: true, symbol: "job", x: at.x, y: at.y } : null;
  }

  /**
   * Runs `read` as one projection (`projection`): it reads the same sites, objects and stations
   * for each target and moves none of them while it runs.
   */
  private inProjection<T>(flight: FlightState, read: () => T): T {
    if (this.projection) {
      return read();
    }
    this.projection = { flight };
    try {
      return read();
    } finally {
      this.projection = null;
    }
  }

  /** resolveTargetObject, by the projection's index of loaded objects inside one. */
  private targetObject(f: FlightState, id: string): TargetObjectResolution {
    const scope = this.projection;
    if (scope?.flight !== f) {
      return resolveTargetObject(f, id);
    }
    scope.objects ??= loadedObjectsById(f);
    return resolveIndexedTarget(scope.objects, f, id);
  }

  /** flightStationContext, derived once inside a projection. */
  private stationContext(f: FlightState): ReturnType<typeof flightStationContext> {
    const scope = this.projection;
    return scope?.flight === f
      ? (scope.stations ??= flightStationContext(f))
      : flightStationContext(f);
  }

  /** Resolve a displayed flight marker against current world and quest state without updating it. */
  markerDetails(marker: PennyMarker): MarkerDetails | null {
    return this.liveMarkerDetails(marker)?.details ?? null;
  }

  /** Actions for an identified quest marker, bound to the links disclosed when its card opened. */
  markerQuestActions(marker: PennyMarker, shown: ContextQuestDetails) {
    const view = this.markerViews.get(marker);
    const waypointQuest = view?.waypoints.get(marker.id);
    const liveQuest = () => {
      const live = this.liveMarkerDetails(marker, { allowTrackedLabelChange: true });
      if (
        !live ||
        live.details.kind !== "quest" ||
        shown.targetId !== marker.id ||
        live.waypointQuest !== waypointQuest ||
        (waypointQuest !== undefined &&
          (live.current.trackedLabel ?? live.current.zoneLabel) !==
            (marker.trackedLabel ?? marker.zoneLabel))
      ) {
        return null;
      }
      const { quests } = live.details.details;
      return quests.length === shown.quests.length &&
        quests.every(({ id }, index) => id === shown.quests[index]?.id)
        ? { ...live, context: live.details.details }
        : null;
    };
    const track = () => {
      const live = liveQuest();
      if (!live) {
        return null;
      }
      const { current, flight } = live;
      const point = !waypointQuest && this.markerPoint(flight, current.id);
      if (!waypointQuest && !point && !this.revealedPlace(flight, current.id)) {
        return null;
      }
      const questId = waypointQuest ?? this.markerTrackingQuest(live);
      if (questId === null) {
        return null;
      }
      const action = this.pointTrackingAction(flight, current, questId);
      return action.tracked || !questId || this.canTrackQuest(questId)
        ? { action, current, flight, point, questId }
        : null;
    };
    return {
      details: () => liveQuest()?.context ?? null,
      toggle: () => {
        const current = track();
        if (!current || !this.togglePointTrack(current.flight, current.current, current.questId)) {
          return false;
        }
        this.rememberMarkerStop(
          marker,
          current.action.tracked && (waypointQuest !== undefined || Boolean(current.point)),
          current.questId,
        );
        return true;
      },
      tracking: () => track()?.action ?? null,
    };
  }

  /** An explicit Use press bound to this displayed target and the offer shown on its card. */
  markerUse(marker: PennyMarker) {
    const readOffer = () => {
      const offer = this.contextOffer();
      const id =
        offer.kind === "job" && offer.action === "tow"
          ? this.rescueCraftId()
          : offer.kind === "reopen"
            ? this.suspendedInteraction?.place
            : offer.id;
      return offer.action !== undefined &&
        id === marker.id &&
        this.liveMarkerDetails(marker, { allowTrackedLabelChange: true })
        ? offer
        : null;
    };
    const initial = readOffer();
    if (!initial || initial.action === "dock") {
      const live = this.liveMarkerDetails(marker, { allowTrackedLabelChange: true });
      if (
        live &&
        marker.identified &&
        canTravelToStation(live.flight, this.current, marker.id) &&
        this.availablePlaceAction(marker.id) === "dock"
      ) {
        const { flight } = live;
        const applicable = () =>
          this.state.flight === flight &&
          this.screen === "space" &&
          !this.state.docked &&
          !this.state.dialogue &&
          this.availablePlaceAction(marker.id) === "dock" &&
          canTravelToStation(flight, this.current, marker.id);
        const inRange = () => inDockRange(this.content, marker.id, flight);
        // In range, Astra still answers refused presses in the usual order.
        const refusal = (): RefusalCase | null => {
          const blocked = this.dockRefusal(marker.id, flight);
          if (blocked) {
            return blocked;
          }
          const offer = this.contextOffer();
          return offer.kind === "place" && offer.id === marker.id && offer.action === "dock"
            ? null
            : "busy";
        };
        return {
          label: () => (applicable() ? this.label("dock") : null),
          reason: () => (applicable() && !inRange() ? this.label("dockOutOfRange") : null),
          run: () => {
            if (!applicable() || !inRange()) {
              return;
            }
            const refused = refusal();
            if (refused) {
              this.refuseUse(refused);
            } else {
              this.interact();
            }
          },
        };
      }
    }
    if (!initial) {
      return undefined;
    }
    const label = this.useLabel(initial);
    const available = () => {
      const current = readOffer();
      return (
        current?.kind === initial.kind &&
        current.action === initial.action &&
        this.useLabel(current) === label
      );
    };
    return {
      label: () => (available() ? label : null),
      run: () => {
        if (available()) {
          this.interact();
        }
      },
    };
  }

  /** The displayed point's tracking action, available while its disclosure stays current. */
  markerPointTracking(
    marker: PennyMarker,
  ): { readonly kind: "station" | "other"; readonly tracked: boolean } | null {
    return this.markerPointTrack(marker)?.action ?? null;
  }

  /** Toggle the displayed track without recording a discovery. */
  toggleMarkerPointTracking(marker: PennyMarker): boolean {
    const track = this.markerPointTrack(marker);
    if (!track) {
      return false;
    }
    const { action, flight, questId } = track;
    const id = marker.id;
    if (!this.togglePointTrack(flight, marker, questId)) {
      return false;
    }
    this.rememberMarkerStop(
      marker,
      action.tracked && Boolean(this.markerPoint(flight, id)),
      questId,
    );
    return true;
  }

  private rememberMarkerStop(marker: PennyMarker, stopped: boolean, questId?: string): void {
    const view = this.markerViews.get(marker);
    if (!view) {
      return;
    }
    if (stopped) {
      this.markerViews.set(marker, {
        ...view,
        stoppedPoint: { id: marker.id, identified: marker.identified, ...(questId && { questId }) },
      });
    } else {
      delete view.stoppedPoint;
    }
  }

  private markerPointTrack(marker: PennyMarker) {
    // The same modal can toggle again after its own action adds or removes an edge label.
    const live = this.liveMarkerDetails(marker, { allowTrackedLabelChange: true });
    if (!live || live.details.kind !== "point") {
      return null;
    }
    const { current, flight } = live;
    const questId = this.markerTrackingQuest(live);
    if (questId === null) {
      return null;
    }
    const action = this.pointTrackingAction(flight, current, questId);
    if (!action.tracked && !this.markerPoint(flight, current.id)) {
      return null;
    }
    return { action, flight, questId };
  }

  /** Match the displayed objective to its live quest, including a Stop from this same card. */
  private markerTrackingQuest({
    current,
    flight,
    questId: liveQuest,
    view,
  }: NonNullable<ReturnType<GameModel["liveMarkerDetails"]>>): string | undefined | null {
    const questId = view.questTracks.get(current.id);
    if (questId === liveQuest) {
      return questId;
    }
    return questId !== undefined &&
      liveQuest === undefined &&
      view.stoppedPoint?.questId === questId &&
      !this.tracking(flight) &&
      this.canTrackQuest(questId)
      ? questId
      : null;
  }

  private liveMarkerDetails(
    marker: PennyMarker,
    options: { readonly allowTrackedLabelChange?: true } = {},
  ) {
    const view = this.markerViews.get(marker);
    const flight = this.state.flight;
    if (
      !view ||
      view.flight !== flight ||
      flight.galaxy !== this.state.selectedGalaxy ||
      this.screen !== "space" ||
      this.state.docked ||
      this.state.dialogue
    ) {
      return null;
    }
    const { known, markers, questTracks, storyTargets, useMarker, ...projected } =
      this.projectTargetMarkers(flight, view.area, true, view.useCallout ? marker.id : undefined);
    let { waypoints } = projected;
    if (view.useCallout && !useMarker) {
      return null;
    }
    let current: PennyMarker | undefined = markers.find(({ id }) => id === marker.id);
    const questId = questTracks.get(marker.id);
    const stoppedQuest = view.stoppedPoint?.questId;
    const stoppedOwnQuest =
      stoppedQuest !== undefined &&
      !this.tracking(flight) &&
      questId === undefined &&
      this.canTrackQuest(stoppedQuest);
    const stoppedChart =
      options.allowTrackedLabelChange &&
      marker.identified &&
      stoppedOwnQuest &&
      stoppedQuest === chartsQuestId(flight.galaxy) &&
      stationSite(flight, marker.id) !== null;
    // Stopping a waypoint's quest ends the waypoint, so the open card keeps the marker it shows.
    if (
      options.allowTrackedLabelChange &&
      stoppedOwnQuest &&
      view.waypoints.get(marker.id) === stoppedQuest
    ) {
      current = marker;
      waypoints = new Map([...waypoints, [marker.id, stoppedQuest]]);
    }
    // Stopping a distant point can remove its edge marker while the same Details modal is open.
    // Only that marker's own successful Stop can admit an unprojected physical point here.
    if (
      (!current || (stoppedChart && !current.identified)) &&
      options.allowTrackedLabelChange &&
      view.stoppedPoint?.id === marker.id &&
      view.stoppedPoint.identified === marker.identified &&
      !waypoints.has(marker.id) &&
      (stoppedOwnQuest || !this.revealedPlaces(flight).some(({ id }) => id === marker.id))
    ) {
      const point = this.markerPoint(flight, marker.id);
      if (point) {
        current = {
          ...point,
          identified: Boolean(stoppedChart || point.known || known.has(point.id)),
        };
      }
    }
    if (
      !current ||
      current.identified !== marker.identified ||
      (!options.allowTrackedLabelChange && current.trackedLabel !== marker.trackedLabel)
    ) {
      return null;
    }
    const details = projectMarkerDetails(
      {
        idLabel: (id) => this.idLabel(id),
        label: (key) => this.label(key),
        placeName: (id) => this.canonicalPoiName(flight.galaxy, id),
        quests: () => this.quests,
        scannableSites: () => this.scannableSites(flight),
        task: () => this.state.tasks[flight.galaxy],
      },
      flight,
      { known, storyTargets, waypoints },
      current,
    );
    return { current, details, flight, questId, view, waypointQuest: waypoints.get(marker.id) };
  }

  /** Retained presentation facade; all targets now use the same registry. */
  pennyMarkers(area: Rect): PennyMarker[] {
    return this.targetMarkers(area);
  }
  /** A tap on the conversation box closes only the line on show; the next one shows at once. */
  dismissConversation(): void {
    if (
      this.notices.foregroundNoticeShowing &&
      this.notices.spokenNoticeShowing &&
      !this.talk.showsOver(this.notices.noticeRank)
    ) {
      this.dismissNotice();
      return;
    }
    this.talk.advance();
    this.flushNeedleTalk();
  }
  private flushNeedleTalk(): void {
    if (!this.queuedNeedleTalk) {
      return;
    }
    if (
      this.state.flight?.galaxy !== 4 ||
      this.suspendedInteraction ||
      this.nearest() !== "elderLoom"
    ) {
      this.queuedNeedleTalk = false;
      return;
    }
    if (
      !this.talk.beforeInteraction(NEEDLE_PRELUDE) &&
      this.state.seenConversations.includes("meeting:4:avi") &&
      !this.state.dialogue &&
      !this.state.docked
    ) {
      this.queuedNeedleTalk = false;
      const context = this.chapterContext();
      if (context) {
        this.useChapterPlace(context, "elderLoom");
      }
    }
  }
  private beginConversations(): void {
    this.calmFor = 0;
    this.shieldOreShortage = undefined;
    this.mappedAt = null;
    this.storyLeadChecked = null;
    this.storyLeadDue = false;
    this.seenCaches.clear();
    this.scannedLandmarks = [];
    this.chartedForSale = false;
    this.scanOutcomes = [];
    // A load reads earlier dockings from the greeted stations, as the achievements do.
    this.hasDocked ||= Object.values(this.state.progress).some(({ greetings }) =>
      Object.values(greetings).some((visits) => visits > 0),
    );
    // The line pools shuffle from the flight's own seed, so they never draw on launch seeds.
    this.talk.beginFlight(
      this.state.selectedGalaxy,
      { stardust: this.state.economy.stardust > 0 },
      randomStream(this.state.flight?.seed ?? 1, "line-pools"),
    );
    if (
      this.difficulty !== "easy" &&
      Object.values(this.state.progress).some(
        ({ bossLosses }) => (bossLosses ?? 0) >= DIFFICULTY_HINT_LOSSES,
      )
    ) {
      this.talk.suggestDifficulty();
    }
    const flight = this.state.flight;
    if (archieGone(this.state.progress[6]) && !(flight && archieLeftOn(flight))) {
      this.talk.warnOfRogueDrones();
    }
    // A guard is cued once, so a flight saved with its guard only sensed identifies it here.
    for (const id of flight?.guardCues ?? []) {
      identifyRouteGuards(this.markerStore(flight!), flight!, id);
    }
    if (flight && this.dockedServices.projectsUnlocked(flight.galaxy)) {
      this.talk.introduceProjects(flight.galaxy);
      // A project whose cost fell to what the save had paid is funded without a donation.
      for (const { project, revealed } of this.worldChanges(flight.galaxy)) {
        if (!revealed) {
          this.talk.thank(project);
        }
      }
    }
    const courier = ANDROMEDA_LANE_COURIER;
    if (
      this.state.flight?.galaxy === 5 &&
      this.state.progress[5].questComplete &&
      this.state.seenConversations.includes(courier.sighting)
    ) {
      this.talk.authoredCue(courier.id, courier.line);
    }
  }
  get canContinue(): boolean {
    return this.state.started || this.heldStory !== null;
  }
  /** The saved flight only when Continue directly restores open flight. */
  get continueFlight(): FlightState | undefined {
    const held = this.heldFlight;
    if (
      this.screen === "start" &&
      this.canContinue &&
      !this.heldStory &&
      held?.mode === "space" &&
      !held.docked &&
      !held.dialogue
    ) {
      return held.flight ?? undefined;
    }
    return undefined;
  }
  get continueFlightGalaxy(): GalaxyNumber | undefined {
    return this.continueFlight?.galaxy;
  }
  private get storySceneContext() {
    return {
      canReplay: (galaxy: GalaxyNumber) => canReplayEarthChapter(this.content, this.state, galaxy),
      content: this.content,
      holodisks: holodisksHeld(this.state.progress),
      labels: this.storyLabels,
    };
  }
  private resumeHeldStory(): boolean {
    const held = this.heldStory;
    if (!held) {
      return false;
    }
    this.story = held.position;
    this.slept = held.slept;
    this.heldStory = null;
    this.runScenes = [
      ...new Set([...held.position.trail.map((step) => step.scene), held.position.scene]),
    ];
    this.runs += 1;
    this.run = {
      id: `${held.position.scene.id}#${this.runs}`,
      pages: this.runScenes.flatMap((scene) => scene.pages.flatMap(pageVariants)),
    };
    this.playedInterludes.clear();
    for (const step of held.position.trail) {
      if (stepPage(step).sleep) {
        this.playedInterludes.add(step.scene);
      }
    }
    return true;
  }
  /** Which half and screen shows now. */
  get screen(): Screen {
    if (this.state.mode === "space") {
      // The holodisk moment pauses the flight under its story pages.
      return this.story?.scene.lead === "flight" ? "story" : "space";
    }
    if (this.startShown) {
      return "start";
    }
    return this.selection === null ? "story" : "selector";
  }
  private get replayChapters(): readonly GalaxyNumber[] {
    return ROUTE.filter((galaxy) => canReplayEarthChapter(this.content, this.state, galaxy));
  }
  /** The storybook page on show, with whether Previous can act. */
  get storyView(): StoryView | null {
    const position = this.story;
    if (!position || this.screen !== "story") {
      return null;
    }
    return projectStoryView(
      {
        canSkip: (page) => this.storyCanSkip(position, page),
        choosingReplay: () => this.choosingReplay,
        continues: (page) =>
          storyPageContinues(position.scene, page) ||
          (position.scene.lead === "flight" &&
            this.state.dialogue?.context === HOLODISK_MOMENT &&
            this.phantomAfterDiskDue()),
        label: (key) => this.label(key),
        recalled: (page) => recalledPage(this.state.progress, page),
        replayChoices: () =>
          this.replayChapters.map((galaxy) => ({
            label: this.content.chapters[galaxy]!.earthTitle,
          })),
        roomHasReplays: () => this.roomPage && this.replayChapters.length > 0,
        run: () => this.run,
      },
      position,
    );
  }
  private storyCanSkip(position: StoryPosition, page: StoryPage): boolean {
    return storyPageCanSkip(
      (scene) => this.playedInterludes.has(scene),
      () => this.runScenes,
      position,
      page,
    );
  }
  /** Ada's room page, where Back opens Menu unless chapter selection is open. */
  get roomPage(): boolean {
    return storyRoomPage(() => this.screen === "story", this.choosingReplay, this.story);
  }
  /** Whether the galaxy map shows: at boarding, or in flight over the local map. */
  get galaxyMapOpen(): boolean {
    return this.screen === "selector" || this.galaxyMapShownInFlight;
  }
  /** Whether the galaxy map opened in flight shows, over the paused flight's local map. */
  get galaxyMapShownInFlight(): boolean {
    return this.galaxyMapInFlight && this.state.mode === "space" && this.state.flight !== null;
  }
  /** Whether Go home opened it: Earth is selected first, and closing it returns to the flight. */
  get galaxyMapGoesHome(): boolean {
    return this.galaxyMapShownInFlight && this.galaxyMapByGoHome;
  }
  /**
   * Whether the galaxy map's default action is Stay here: in flight, with the panel on the galaxy
   * Ada is flying in.
   */
  get galaxyMapStays(): boolean {
    return this.galaxyMapShownInFlight && this.galaxyMapSelection === this.state.selectedGalaxy;
  }
  /** Whether the available Galaxy Map departure would reset an active tow or escort. */
  galaxyDepartureWarns(earth: boolean): boolean {
    const flight = this.state.flight;
    if (!this.galaxyMapShownInFlight || !flight || this.suspendedInRange()) {
      return false;
    }
    const destination = this.galaxyMapSelection;
    if (
      earth
        ? this.inDanger || this.state.dialogue !== null
        : destination === null || this.galaxyMapStays || !this.isUnlocked(destination)
    ) {
      return false;
    }
    if (flight.tow || flight.friend?.tow || flight.friend?.follower?.following) {
      return true;
    }
    const activity = heldActivity(flight.galaxy, this.state);
    if (activity?.id === "guideCalf") {
      return flight.calf?.following === true;
    }
    if (activity?.id !== "courierRun" || !activity.start || !activity.courier?.approach) {
      return false;
    }
    const { approach, position, scout } = activity.courier;
    return (
      (approach === "scout" && scout !== "depart") ||
      position.x !== activity.start.x ||
      position.y !== activity.start.y
    );
  }
  get galaxyMapQuest(): { readonly id: string; readonly kind: "story" | "job" } | null {
    const flight = this.trackingFlight;
    if (!this.galaxyMapStays || !flight) {
      return null;
    }
    const tracked = this.trackedQuestTrack(flight);
    if (!tracked) {
      return null;
    }
    if (tracked.story) {
      return { id: tracked.id, kind: "story" };
    }
    const task = this.state.tasks[flight.galaxy];
    return task?.kind === "job" && taskQuestId(flight.galaxy, task) === tracked.id
      ? { id: tracked.id, kind: "job" }
      : null;
  }
  /** The galaxy on show in the galaxy map's panel: the ship's, or a locked one viewed. */
  get galaxyMapSelection(): GalaxyNumber | null {
    const position = this.selectedPosition;
    return position === null ? null : galaxyAt(position);
  }
  /** The route position on show in the galaxy map's panel, 1 to 6. */
  get selectedPosition(): RoutePosition | null {
    return this.galaxyMapOpen ? (this.viewing ?? this.selection) : null;
  }
  /** The route position the galaxy map's ship is on, always an open galaxy. */
  get shipPosition(): RoutePosition | null {
    return this.galaxyMapOpen ? this.selection : null;
  }
  /** The unlock the galaxy map flies as it opens at boarding, until it ends or is skipped. */
  get routeFlight(): RouteFlight | null {
    return this.screen === "selector" ? this.unlockFlight : null;
  }
  isUnlocked(galaxy: number): boolean {
    return this.state.unlocked.some((id) => id === galaxy);
  }
  private readonly chapterRosters = new WeakMap<FlightState, readonly PhantomAllySpec[]>();
  private chapterContext(): PhantomContext | undefined {
    const flight = this.state.flight;
    if (!flight) {
      return undefined;
    }
    setNeedleActivity(flight, heldActivity(flight.galaxy, this.state)?.id === "threadNeedle");
    let allies = this.chapterRosters.get(flight);
    if (flight.galaxy === 6 && !allies) {
      allies = campaignAllyRoster(this.state.progress, SHIP_REACH);
      this.chapterRosters.set(flight, allies);
    }
    return {
      callAhead: (call) => this.callAhead(call),
      content: this.content,
      flight,
      progress: this.current,
      ...(allies ? { allies } : {}),
    };
  }
  private applyChapterResult(result: ChapterResult | void): void {
    if (!result) {
      return;
    }
    if (result.complete && !this.current.questComplete) {
      this.complete();
    }
    const flight = this.state.flight;
    if (flight?.galaxy === 5) {
      prepareRedact(this.bossPlacement, { content: this.content, flight, progress: this.current });
    }
    if (result.dialogue) {
      this.state.dialogue = chapterDialogue(result.dialogue);
    }
    if (result.holodisk?.handover) {
      this.takeHolodisk();
    } else if (result.holodisk && !this.current.holodisk) {
      this.recoverHolodisk();
    }
    if (result.holodiskMemory) {
      this.holodiskMoment();
    }
  }
  private get current(): GalaxyProgress {
    return this.state.progress[this.state.selectedGalaxy];
  }
  private get chapter(): ChapterContent {
    return this.chapterFor(this.state.selectedGalaxy);
  }
  private label(key: LabelKey): string {
    return this.content.labels[key];
  }
  /** A place id's label where one is declared, or the empty string: most ids have none. */
  private idLabel(id: string): string {
    return id === ANDROMEDA_REDACT.relayId
      ? ANDROMEDA_REDACT.relayLabel
      : isLabelKey(id)
        ? this.content.labels[id]
        : "";
  }
  /** How many Use presses have been refused, such as Dock in danger; the scene cues each new one. */
  get useRefusals(): number {
    return this.useRefusalCount;
  }
  get inDanger(): boolean {
    return (this.state.flight?.dangerFor ?? 0) > 0;
  }
  get objective(): string {
    return this.objectiveFor(this.state.selectedGalaxy);
  }
  /** The story's current objective as the short label that leaves a finished conversation. */
  get nextStep(): string | undefined {
    const galaxy = this.state.selectedGalaxy;
    if (
      this.state.progress[galaxy].resolved ||
      isFriendContext(this.state.dialogue?.context ?? "")
    ) {
      return undefined;
    }
    return this.chapterFor(galaxy).nextSteps[this.objectiveIndex(galaxy)];
  }
  private objectiveFor(galaxy: GalaxyNumber): string {
    return this.chapterFor(galaxy).objectives[this.objectiveIndex(galaxy)] ?? "";
  }
  private chapterFor(galaxy: GalaxyNumber): ChapterContent {
    return this.content.chapters[galaxy]!;
  }
  /** The index of a galaxy's current story objective in its chapter's objectives. */
  private objectiveIndex(galaxy: GalaxyNumber): number {
    const flight = this.state.flight;
    if (galaxy === 2 && flight?.galaxy === galaxy && cartwheelApproachPending(flight)) {
      return 5;
    }
    const context = galaxy === this.state.selectedGalaxy ? this.chapterContext() : undefined;
    const chapterIndex =
      context && chapterRuntime(context.flight.galaxy)?.objectiveIndex?.(context);
    if (chapterIndex !== undefined) {
      return chapterIndex;
    }
    const p = this.state.progress[galaxy];
    if ((galaxy === 1 || galaxy === 2) && dueCaptain(galaxy, p)) {
      return 3;
    }
    const stages: Partial<Record<GalaxyNumber, readonly number[]>> = {
      1: [0, 1, 2, 4, 5],
      2: [0, 1, 2, 4, 5, 5],
      3: [0, 1, 2, 3, 4, 5],
    };
    // After the space quest, recovering the holodisk comes before the return home.
    const last = this.chapterFor(galaxy).objectives.length - 1;
    return p.questComplete ? last - (p.holodisk ? 0 : 1) : (stages[galaxy]?.[p.stage] ?? 0);
  }
  private protectedUsePlace(flight: FlightState, id: string): boolean {
    return (
      routeBlocked(id, flight) ||
      (flight.galaxy === 5 && lostShipHeld(this.current, id)) ||
      (flight.galaxy === 6 &&
        PHANTOM_DESTINATIONS.some((site) => site === id) &&
        !this.current.phantom?.broken.includes(id))
    );
  }

  /**
   * The nearest known destination or discovered station within Talk range, its route open
   * (gameplay/rules.md "Talk range").
   */
  private nearest(): string | undefined {
    const scope = this.useRead;
    if (!scope) {
      return this.nearestPlace();
    }
    return (scope.nearest ??= { id: this.nearestPlace() }).id;
  }

  private nearestPlace(): string | undefined {
    const f = this.state.flight;
    if (!f || this.state.mode !== "space" || this.state.dialogue) {
      return undefined;
    }
    const progress = this.current;
    const world = flightWorldContext(f);
    let nearest: string | undefined;
    let reach = this.content.tuning.talkRange;
    for (const object of f.objects) {
      if (!(
        (object.kind === "destination" &&
          object.id !== ANDROMEDA_REDACT.relayId &&
          (f.galaxy !== 4 || !isNeedleCourseStart(object.id)) &&
          progress.known.includes(object.id) &&
          !this.protectedUsePlace(f, object.id)) ||
        (object.kind === "station" && progress.stations.includes(object.id))
      )) {
        continue;
      }
      const gap = worldDistance(world, f.player, object);
      if (gap <= reach && (nearest === undefined || gap < reach)) {
        nearest = object.id;
        reach = gap;
      }
    }
    return nearest;
  }
  /** Save the first visible pass even if Pip's cue waits behind other chatter. */
  andromedaCourierDisplayed(flight: FlightState): void {
    const courier = ANDROMEDA_LANE_COURIER;
    const seen = this.state.seenConversations;
    if (
      this.state.flight !== flight ||
      flight.galaxy !== 5 ||
      !this.state.progress[5].questComplete ||
      this.screen !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      seen.includes(courier.sighting)
    ) {
      return;
    }
    seen.push(courier.sighting);
    this.talk.authoredCue(courier.id, courier.line);
  }

  /** A rendered landmark may teach Scan without granting charting or survey outcomes. */
  landmarkDisplayed(id: string): void {
    const f = this.state.flight;
    if (
      !f ||
      this.screen !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      this.scannedSite(id) ||
      this.scannableSite(f, id) === undefined
    ) {
      return;
    }
    this.talk.requestScanLesson(() => this.state.flight === f && !this.scannedSite(id));
  }

  private scannableSites(flight: FlightState): readonly (LandmarkSite | ProceduralPoi)[] {
    return this.siteIndexOf(flight).list;
  }

  /** The scannable site with `id`, as scannableSites(flight).find would find it. */
  private scannableSite(flight: FlightState, id: string): LandmarkSite | ProceduralPoi | undefined {
    return this.siteIndexOf(flight).byId.get(id);
  }

  /** The flight's landmarks and exploration sites, indexed once inside a projection. */
  private siteIndexOf(flight: FlightState): SiteIndex<LandmarkSite | ProceduralPoi> {
    const scope = this.projection;
    if (scope?.flight === flight) {
      return (scope.sites ??= this.flightSiteIndex(flight));
    }
    return this.flightSiteIndex(flight);
  }

  private flightSiteIndex(flight: FlightState): SiteIndex<LandmarkSite | ProceduralPoi> {
    const index = siteIndex<LandmarkSite | ProceduralPoi>(
      flightWorldContext(flight),
      this.siteIndexes.get(flight),
      flightLandmarkSites(flight),
      explorationSites(this.current, flight),
    );
    this.siteIndexes.set(flight, index);
    return index;
  }

  private scannedSite(id: string): boolean {
    return (
      firstIndex(this.current.charted, id) !== undefined ||
      explorationSiteScanned(this.current.explorationSites?.[id])
    );
  }

  private rememberedScanSite(flight: FlightState, id: string) {
    return this.scannedSite(id) ? this.scannableSite(flight, id) : undefined;
  }

  private nearestScan(placeId: string | undefined) {
    const scope = this.useRead;
    if (!scope) {
      return this.nearestScanSite(placeId);
    }
    if (!scope.scans.has(placeId)) {
      scope.scans.set(placeId, this.nearestScanSite(placeId));
    }
    return scope.scans.get(placeId);
  }

  private nearestScanSite(placeId: string | undefined) {
    const f = this.state.flight;
    if (!f || this.state.mode !== "space" || this.state.dialogue || this.state.docked) {
      return undefined;
    }
    const context = flightWorldContext(f);
    const range = this.content.tuning.talkRange;
    // Only the landmarks and sites in the cells around Ada can lie within range.
    const index = this.siteIndexOf(f);
    const near = siteIndexesNear(index, range, f.player).map((at) => index.list[at]!);
    if (!near.length) {
      return undefined;
    }
    const charted = [...this.current.charted];
    for (const { id, opportunity, x, y } of explorationSites(this.current, f)) {
      if (!this.scannedSite(id)) {
        continue;
      }
      // An older chart can record a Scan before the player recovered this exact wreck.
      const pending =
        opportunity.kind === "salvage" &&
        worldDistance(context, f.player, { x, y }) <= range &&
        f.objects.some(
          (object) =>
            object.id === `${id}:salvage` &&
            object.hp > 0 &&
            object.enemy?.archetype === "frigate" &&
            object.enemy.disabled &&
            !object.enemy.salvaged &&
            worldDistance(context, f.player, object) <= range,
        );
      if (!pending) {
        charted.push(id);
      }
    }
    const site = landmarkScanTarget({ ...context, charted, player: f.player, range }, near);
    const place = placeId && f.objects.find(({ id }) => id === placeId);
    return site &&
      (!place || worldDistance(context, f.player, site) < worldDistance(context, f.player, place))
      ? site
      : undefined;
  }

  get bossFight(): BossFight | null {
    const flight = this.state.flight;
    return flight && projectBossFight({ flight, progress: this.current });
  }

  /** The held ring course's clock over open flight. */
  courseClock(): CourseClock | null {
    const flight = this.state.flight;
    return this.screen === "space" && !this.state.docked && flight?.galaxy === 4
      ? courseClock(this.state)
      : null;
  }

  bossHud(): CapitalBossHud | null {
    const flight = this.state.flight;
    if (this.screen !== "space" || this.state.docked || !flight) {
      return null;
    }
    return projectCapitalBossHud({ content: this.content, flight, progress: this.current });
  }

  private cueCapitalBoss(galaxy: BossCueGalaxy): void {
    const cue = projectBossCue(this.current, galaxy, this.archieNamed);
    if (cue && (!cue.needsVisibleBoss || this.bossHud())) {
      this.talk.authoredCue(cue.id, cue.lines);
    }
  }

  private resolveCartwheelClaim(flight: FlightState, outcome: "defeated" | "salvaged"): void {
    const claim = this.current.claim;
    if (claim?.phase === "active") {
      this.current.claim = { ...claim, outcome, phase: "resolved" };
      openCartwheelClaimField(this.content, flight, claim);
      this.cueCapitalBoss(2);
    }
  }

  /** Whether Mica flies with Ada in the friends' story (gameplay/quests.md "Friends' stories"). */
  private micaFlies(flight: FlightState): boolean {
    return flight.galaxy === 2 && this.friendRun(flight) !== undefined;
  }

  /**
   * Mica and Pip in the Captain Claim fight, and their arrival's lines after Claim's own
   * (gameplay/ships.md "Cartwheel allies").
   */
  private stepClaimAllies(dt: number, flight: FlightState): void {
    const { claim } = this.current;
    const seen = (id: string) => this.state.seenConversations.includes(id);
    stepClaimAllies(
      {
        claim,
        company: this.micaFlies(flight),
        farewellOver: () => seen(STORY_CALL_SEEN.claimFarewell),
        // Pip's confession, at stage 3, is where Ada meets Pip.
        roster: () => claimAllyRoster(this.state.progress[5].stage >= 3, SHIP_REACH),
      },
      dt,
      flight,
    );
    if (claim?.phase !== "active" || !flight.claimAllies?.allies.length) {
      return;
    }
    const id = `${CARTWHEEL_CLAIM.id}:arrival`;
    this.talk.poiArrival(id, claimAllyLines(flight), {
      chapterArrival: true,
      onceId: id,
      ready: () => seen(`${CARTWHEEL_CLAIM.id}:approach`),
      relevant: () =>
        this.state.flight === flight &&
        this.current.claim?.phase === "active" &&
        Boolean(flight.claimAllies?.allies.length),
    });
  }

  /** The story call to open now that Ada is out of danger (gameplay/rules.md "Story calls"). */
  private storyCallDue(flight: FlightState): StoryCall | null {
    const { rivetGift } = this.state;
    if (flight.galaxy === 1 && typeof rivetGift === "string") {
      const nearGrowers = !this.current.introduced && this.nearOutpost(flight, "growers");
      return `call:rivet:${rivetGift}${nearGrowers ? ":growers" : ""}`;
    }
    const farewell = `${CARTWHEEL_CLAIM.id}:resolved`;
    const friends = flight.claimAllies?.allies ?? [];
    if (
      flight.galaxy === 2 &&
      this.current.claim?.phase === "resolved" &&
      friends.length &&
      !this.micaFlies(flight) &&
      this.callAhead("claimFarewell") &&
      this.state.seenConversations.includes(farewell) &&
      !this.talk.pending(farewell)
    ) {
      return friends.some(({ id }) => id === "pip")
        ? "call:claimFarewell:pip"
        : "call:claimFarewell";
    }
    const run = this.friendRun(flight);
    if (run && friendRules(run).callDue?.(run)) {
      return friendCallContext(flight.galaxy, run.progress.step);
    }
    const context = flight.galaxy === 6 ? this.chapterContext() : undefined;
    const due = context && phantomCallDue(context);
    return due ? `call:${due}` : null;
  }

  /** The friend calls once, at the first calm moment after the story is due. */
  private cueFriendStory(flight: FlightState): void {
    const { galaxy } = flight;
    const story = friendStoryDue(galaxy, this.current, flight);
    const callId = friendCallId(galaxy);
    const heard = (id: string) => this.state.seenConversations.includes(id);
    if (story) {
      if (this.calmFor >= STORY_CALLS.calmSeconds && !heard(callId)) {
        this.talk.authoredCue(
          callId,
          { ...story.call, sendsTo: story.place },
          {
            onFirstShowing: () => {
              if (this.state.flight === flight && !this.tracking(flight)) {
                this.setQuestTrack(flight, friendQuestId(galaxy));
              }
            },
            relevant: () =>
              this.state.flight === flight &&
              !this.current.friendStory &&
              (heard(callId) || !this.inDanger),
          },
        );
      }
      return;
    }
    const run = this.friendRun(flight);
    const cue = run && friendRules(run).cue?.(run, this.friendSight(run));
    if (!run || !cue) {
      return;
    }
    const id = friendCueId(run, cue.id);
    if (!heard(id)) {
      this.talk.authoredCue(id, cue.line, {
        relevant: () =>
          this.state.flight === flight &&
          this.friendRun(flight)?.step === run.step &&
          cue.relevant?.() !== false,
      });
    }
  }

  private friendRun(flight: FlightState): FriendRun | undefined {
    return friendRun(this.content, flight, this.state.progress[flight.galaxy]);
  }

  private friendTarget(flight: FlightState): FriendTarget | undefined {
    const run = this.friendRun(flight);
    return run ? friendTarget(run) : friendCallTarget(flight, this.state);
  }

  private friendSight(run: FriendRun): FriendSight {
    const { flight } = run;
    return {
      collect: ({ x, y }, squeak) => {
        this.flightEvents.push({
          id: "hunt-glint",
          lostItem: true,
          ...(squeak && { squeak }),
          type: "collected",
          x,
          y,
        });
      },
      heard: (cue) => this.state.seenConversations.includes(friendCueId(run, cue)),
      onScreen: (point) =>
        onScreen(this.playView, flight.player, {
          ...worldPoint(flightWorldContext(flight), flight.player, point),
          radius: 0,
        }),
    };
  }

  /** Where the story's step is, for the in-world Use icon over its id. */
  friendPoint(id: string): Vec | undefined {
    const { flight } = this.state;
    const target = flight ? this.friendTarget(flight) : undefined;
    return target?.id === id ? target : undefined;
  }

  /** The spot of the story's hidden item while it glints. */
  get friendGlint(): Vec | undefined {
    const { flight, mode } = this.state;
    const run = flight && mode === "space" ? this.friendRun(flight) : undefined;
    return run && friendRules(run).glint?.(run);
  }

  /** The story craft in this flight, for the scene. */
  get friendCraft(): FriendCraft | null {
    const { flight, mode } = this.state;
    const run = flight && mode === "space" ? this.friendRun(flight) : undefined;
    return run ? friendCraft(run) : null;
  }

  /** The accepted or finished story of the flight's galaxy, for what the scene draws of it. */
  get friendScene(): FriendSceneView | null {
    const { flight, mode, progress } = this.state;
    const story = flight && mode === "space" ? progress[flight.galaxy].friendStory : undefined;
    return flight && story
      ? {
          finished: finishedFriendStory(flight.galaxy, { friendStory: story }) !== undefined,
          flight,
          place: story.place,
          step: story.step,
        }
      : null;
  }

  /** The place where Ada last answered Not now, until she leaves its Talk range. */
  private friendDeclined: { readonly flight: FlightState; readonly place: string } | null = null;

  /** The story due at a place, or in the hub's Talk tab, which Ada docks to reach. */
  private friendOffered(flight: FlightState, place: string): FriendStory | undefined {
    const story = friendStoryDue(flight.galaxy, this.current, flight);
    const declined = this.friendDeclined;
    const reached = place !== HUB_STATION || this.state.docked === place;
    return reached &&
      story?.place === place &&
      !(declined?.flight === flight && declined.place === place)
      ? story
      : undefined;
  }

  private inTalkRange(flight: FlightState, id: string): boolean {
    const resolved = this.targetObject(flight, id);
    return (
      resolved.state === "present" &&
      worldDistance(flightWorldContext(flight), flight.player, resolved.object) <=
        this.content.tuning.talkRange
    );
  }

  private stepFriendStory(dt: number, flight: FlightState): void {
    const declined = this.friendDeclined;
    if (declined && (declined.flight !== flight || !this.inTalkRange(flight, declined.place))) {
      this.friendDeclined = null;
    }
    const run = this.friendRun(flight);
    if (run && friendRules(run).step?.(run, dt, this.friendSight(run))) {
      this.finishFriendStep(run);
    }
  }

  /** Whether another task has a tow, a calf or a carried item with Ada. */
  private friendBlocked(flight: FlightState): boolean {
    return Boolean(flight.tow) || flight.calf?.following === true || this.carrying;
  }

  private useFriendStory(flight: FlightState): void {
    const run = this.friendRun(flight);
    if (!run) {
      return;
    }
    if (this.friendBlocked(flight)) {
      this.notices.refuse(this.label("jobBusy"), "reading");
      this.useRefusalCount++;
      return;
    }
    const outcome = friendRules(run).use?.(run);
    if (outcome === "talk") {
      this.state.dialogue = friendTalkPanel((key) => this.label(key), run);
    } else if (outcome === "over") {
      this.finishFriendStep(run);
    }
  }

  /** The offer's answer, or the last page of a step's talk. */
  private chooseFriendStory(dialogue: DialogueState, id: string): void {
    const { flight } = this.state;
    this.state.dialogue = null;
    if (!flight) {
      return;
    }
    if (dialogue.context !== friendOfferContext(flight.galaxy)) {
      const run = this.friendRun(flight);
      if (run && dialogue.context === friendTalkContext(flight.galaxy, run.progress.step)) {
        this.finishFriendStep(run);
      }
      return;
    }
    const story = friendStoryDue(flight.galaxy, this.current, flight);
    if (!story) {
      return;
    }
    const friend = flight.objects.find((object) => object.id === story.place);
    if (id === "accept" && friend) {
      this.current.friendStory = {
        place: drawFriendPlace(this.content, flight, this.current, friend),
        step: 0,
      };
      this.setQuestTrack(flight, friendQuestId(flight.galaxy));
    } else {
      this.friendDeclined = { flight, place: story.place };
    }
  }

  /** Ends the current step, and pays for the story after its last. */
  private finishFriendStep(run: FriendRun): void {
    const { flight, progress } = run;
    const { galaxy } = flight;
    const follower = flight.friend?.follower;
    leaveFriendStep(run);
    progress.step++;
    delete flight.friend;
    if (this.friendRun(flight)) {
      if (follower) {
        flight.friend = { follower };
      }
      return;
    }
    const reward = friendReward(galaxy);
    this.state.economy.stardust += reward;
    this.notices.notifyPayout(payoutDialogue(this.label("jobReward"), reward), "reading");
    this.endQuestTrack(flight, friendQuestId(galaxy));
  }

  private callAhead(call: keyof typeof STORY_CALL_SEEN): boolean {
    return !this.state.seenConversations.includes(STORY_CALL_SEEN[call]);
  }

  /** Seconds of flight out of danger with no page open. */
  private calmFor = 0;
  private stepStoryCalls(dt: number, flight: FlightState): void {
    if (this.inDanger || !this.approachSpeechFits(flight)) {
      this.calmFor = 0;
      return;
    }
    this.calmFor += dt;
    const call = this.calmFor >= STORY_CALLS.calmSeconds ? this.storyCallDue(flight) : null;
    if (call) {
      this.calmFor = 0;
      this.state.dialogue = storyCallPanel(call);
    }
  }

  /** Keeps the page a story call shows, for Continue. */
  turnCallPage(page: number): void {
    const { dialogue } = this.state;
    if (dialogue && isStoryCall(dialogue.context)) {
      dialogue.page = page;
    }
  }

  /** A story call's last page ends it, and what waited for it follows. */
  private endStoryCall(call: StoryCall): void {
    this.state.dialogue = null;
    if (isFriendContext(call)) {
      const run = this.state.flight && this.friendRun(this.state.flight);
      if (run && call === friendCallContext(run.flight.galaxy, run.progress.step)) {
        this.finishFriendStep(run);
      }
    } else if (call === "call:flagshipSurrender") {
      this.holodiskMoment();
    } else if (call.startsWith("call:rivet:")) {
      this.state.rivetGift = true;
    } else {
      this.state.seenConversations.push(
        STORY_CALL_SEEN[
          call === "call:flagshipAttack"
            ? "flagshipAttack"
            : call.startsWith("call:claimFarewell")
              ? "claimFarewell"
              : "battleAllies"
        ],
      );
    }
  }

  private allyVisitHost(flight: FlightState): AllyVisitHost {
    return {
      draw: this.encounterDraw,
      radius: SHIP_REACH,
      speechFits: () => this.approachSpeechFits(flight),
      state: this.state,
      talk: this.talk,
    };
  }

  private resolveNeedleBoss(outcome: "defeated" | "salvaged"): void {
    const boss = this.current.capitalBoss;
    if (boss?.phase === "active") {
      this.current.capitalBoss = { outcome, phase: "resolved", site: boss.site };
      this.cueCapitalBoss(4);
    }
  }

  private resolveRedact(flight: FlightState, outcome: "defeated" | "salvaged"): void {
    const progress = this.current;
    const result = resolveAndromedaRedact(progress.redact, { id: ANDROMEDA_REDACT.id, outcome });
    if (!result) {
      return;
    }
    progress.redact = result.progress;
    ensureDestinationAt(this.content, result.relay.id, result.relay, flight);
    if (!progress.known.includes(result.discovery.id)) {
      progress.known.push(result.discovery.id);
      progress.discoveries++;
      this.flightEvents.push(result.discovery);
    }
    this.cueCapitalBoss(5);
  }

  /** Whether the third memory has named Archie: it is over, or an older save has it behind it. */
  private get archieNamed(): boolean {
    const { progress, selectedGalaxy } = this.state;
    const { holodisk, needleMemoryRead } = progress[4];
    // Older saves have no completion field. The saved holodisk story cursor still gates them.
    const memoryPending =
      selectedGalaxy === 4 &&
      (this.story?.scene.id === "holodisk" ||
        this.heldStory?.position.scene.id === "holodisk" ||
        this.state.dialogue?.context === HOLODISK_MOMENT ||
        this.heldFlight?.dialogue?.context === HOLODISK_MOMENT);
    return (
      holodisk &&
      holodisksHeld(progress) >= ARCHIE_NAMED.holodisks &&
      (needleMemoryRead ?? !memoryPending)
    );
  }

  private resolveSounder(flight: FlightState, outcome: "defeated" | "disabled"): void {
    if (flight.galaxy !== 3 || this.current.sounder?.phase !== "active") {
      return;
    }
    this.current.sounder = { outcome, phase: "resolved" };
    prepareWhirlpoolDisk(this.bossPlacement, this.whirlpoolPendingPanel, this.current, flight);
    this.cueCapitalBoss(3);
  }

  private resolveSunflowerBoss(flight: FlightState, outcome: "defeated" | "salvaged"): void {
    const boss = this.current.capitalBoss;
    if (flight.galaxy === 1 && boss?.phase === "active") {
      this.current.capitalBoss = {
        cacheClaimed: false,
        outcome,
        phase: "resolved",
        site: boss.site,
      };
      prepareSunflowerBoss(this.bossPlacement, this.current, flight);
      this.cueCapitalBoss(1);
    }
  }

  private availableContextOffer(id: string | undefined): ContextOffer {
    const scope = this.useRead;
    if (!scope) {
      return this.availableOffer(id);
    }
    let offer = scope.offers.get(id);
    if (!offer) {
      offer = this.availableOffer(id);
      scope.offers.set(id, offer);
    }
    return offer;
  }

  private availableOffer(id: string | undefined): ContextOffer {
    const lamp = this.lampOffered();
    if (lamp) {
      return { action: "light", id: lamp.id, kind: "lamp" };
    }
    if (
      this.state.mode === "space" &&
      this.suspendedInRange() &&
      !this.state.dialogue &&
      !this.state.docked
    ) {
      return { action: "use", kind: "reopen" };
    }
    const flight = this.state.flight;
    const run =
      flight && this.screen === "space" && !this.state.dialogue && !this.state.docked
        ? this.friendRun(flight)
        : undefined;
    const friend = run && friendRules(run).useOffer?.(run);
    if (friend) {
      return { ...friend, kind: "friend" };
    }
    const recipient = this.rescueRecipient();
    if (recipient) {
      return { action: "deliver", id: recipient.id, kind: "rescueDelivery", recipient };
    }
    const job = this.jobUse(id);
    if (job) {
      return { action: job, id, kind: "job" };
    }
    const scan = this.nearestScan(id);
    if (scan) {
      return { action: "scan", id: scan.id, kind: "scan", scan };
    }
    const action = id === undefined ? undefined : this.availablePlaceAction(id);
    if (id !== undefined && action !== undefined) {
      return { action, id, kind: "place" };
    }
    const lead = this.rescueLeadInRange();
    return lead
      ? { action: "tow", id: lead.id.slice("lead:".length), kind: "rescueLead", lead }
      : NO_OFFER;
  }

  /** The dark lamp Use lights here, ahead of anything else it offers. */
  private lampOffered(): LaneLamp | undefined {
    const f = this.state.flight;
    return f && this.screen === "space" && !this.state.dialogue && !this.state.docked
      ? lampInReach(this.content, f)
      : undefined;
  }

  private lightLamp(): void {
    const context = this.chapterContext();
    if (!context) {
      return;
    }
    lightNextLamp(context);
    this.applyChapterResult({});
    this.talk.authoredCue(LAMP_LIT_CUE.id, LAMP_LIT_CUE.line);
  }

  /** Astra points out the next dark lamp once, as it comes on screen. */
  private promptLamp(f: FlightState): void {
    const lamp = nextLamp(f);
    if (
      !lamp ||
      (this.promptedLamp?.flight === f && this.promptedLamp.id === lamp.id) ||
      !onScreen(this.playView, f.player, {
        ...worldPoint(flightWorldContext(f), f.player, lamp),
        radius: 0,
      })
    ) {
      return;
    }
    this.promptedLamp = { flight: f, id: lamp.id };
    this.talk.authoredCue(`andromeda:${lamp.id}`, lampPrompt(f, lamp), {
      relevant: () => this.state.flight === f && nextLamp(f)?.id === lamp.id,
    });
  }

  /** The untaken posted rescue whose stranded craft Ada can take on here (quests.md "Posted leads"). */
  private rescueLeadInRange(): JobOffer | undefined {
    const f = this.state.flight;
    const boards = f && this.state.jobs.boards[f.galaxy];
    if (
      !boards ||
      f.friend?.tow ||
      this.screen !== "space" ||
      this.state.dialogue ||
      this.state.docked
    ) {
      return undefined;
    }
    const world = flightWorldContext(f);
    return Object.values(boards)
      .flat()
      .find(
        (offer) =>
          offer.type === "rescue" &&
          isPostedLead(offer) &&
          offer.id !== this.held?.id &&
          worldDistance(world, offer.target, f.player) <= JOB_TUNING.tow.attach,
      );
  }
  /** The found rescue's offer: Accept takes it and starts the tow, or refuses while Ada is busy. */
  private offerRescueLead(lead: JobOffer): void {
    const busy = this.state.tasks[this.state.selectedGalaxy];
    this.state.dialogue = {
      choices: [
        { id: "take", label: this.label("jobAccept"), ...(busy ? { refused: true } : {}) },
        { id: "skip", label: this.label("activitySkip") },
      ],
      context: `${RESCUE_LEAD_CONTEXT}${lead.id}`,
      presentation: { category: "job" },
      text: [
        fill(this.label("rescueOffer"), { craft: lead.item }),
        fill(this.label("jobReward"), { amount: lead.reward }),
      ].join("\n\n"),
      title: SPEAKERS.astra.name,
    };
  }
  /** Accepts the found rescue from its issuer's board and attaches the tow line. */
  private takeRescueLead(id: string): void {
    this.state.dialogue = null;
    const f = this.state.flight;
    const lead = this.rescueLeadInRange();
    if (f && lead?.id === id && acceptJob(f.galaxy, lead.station, id, this.state) === "accepted") {
      this.trackAccepted(f);
      this.useJob(undefined);
    }
  }

  private availablePlaceAction(id: string): UseAction | undefined {
    const context = this.chapterContext();
    return context && this.placeAction(context, id);
  }

  private placeAction(context: PhantomContext, id: string): UseAction | undefined {
    const { flight, progress } = context;
    if (this.activityDeliveryDue(flight, id)) {
      return "deliver";
    }
    if (this.friendOffered(flight, id)) {
      return "talk";
    }
    if (flight.galaxy === 6 && repairSettlementAvailable(progress, id)) {
      return this.talkOffered(flight, id) ? "talk" : undefined;
    }
    const action = chapterRuntime(flight.galaxy)?.action?.(context, id);
    if (action) {
      return action;
    }
    // The hub's conversations all open on docking (gameplay/rules.md "Giving ore").
    if (id === HUB_STATION) {
      return hubSceneDue(this.state) && !readyHubDockingScene(this.state) ? undefined : "dock";
    }
    if (progress.stations.includes(id)) {
      return "dock";
    }
    if (flight.galaxy === 1 && id === questItemDestination(flight.galaxy, progress)) {
      return "deliver";
    }
    return this.talkOffered(flight, id) ? "talk" : undefined;
  }

  /** Known, in-range places without an available interaction can answer an explicit press. */
  private useHintTarget(place: string | undefined): string | undefined {
    const flight = this.state.flight;
    if (!flight || this.screen !== "space" || this.state.docked || this.state.dialogue) {
      return undefined;
    }
    if (place !== undefined) {
      return place === HUB_STATION && hubSceneDue(this.state) ? undefined : place;
    }
    if (!this.current.charted.length && !this.current.explorationSites) {
      return undefined;
    }
    const world = flightWorldContext(flight);
    let nearest: string | undefined;
    let reach = this.content.tuning.talkRange;
    // Only the landmarks and sites in the cells around Ada can lie within range.
    const index = this.siteIndexOf(flight);
    for (const at of siteIndexesNear(index, reach, flight.player)) {
      const site = index.list[at]!;
      const gap = worldDistance(world, flight.player, site);
      if (
        gap <= reach &&
        (nearest === undefined || gap < reach) &&
        this.scannedSite(site.id) &&
        !this.protectedUsePlace(flight, site.id)
      ) {
        nearest = site.id;
        reach = gap;
      }
    }
    return nearest;
  }

  private chartSaleGuidance(flight: FlightState): TaskGuidance {
    const task = chartsQuestId(flight.galaxy);
    const station = chartTrackStation(flight);
    return taskGuidance(task, "chart", station ?? task, {
      destination: station ? this.placeLabelIn(flight.galaxy, station) : "a station",
    });
  }

  private taskGuidanceAt(
    flight: FlightState,
    id: string,
  ): Extract<ContextOffer, { kind: "guidance" }> | undefined {
    let completed = flight.taskGuidance?.completed ?? [];
    const current = completed.some(({ object }) => object === id)
      ? this.currentTaskGuidance(flight)
      : [];
    // The unsold chart itself records the completed scan, including on older saves.
    if (this.current.unsoldCharts?.includes(id)) {
      const chart = this.chartSaleGuidance(flight);
      current.push(chart);
      completed = [...completed, { object: id, task: chart.task }];
    }
    const guidance = repeatTaskGuidance(current, completed, id);
    return guidance
      ? {
          action: this.rememberedScanSite(flight, id) ? "scan" : "use",
          guidance,
          id,
          kind: "guidance",
        }
      : undefined;
  }

  private guidanceOffer(flight: FlightState, hint: string | undefined): ContextOffer | undefined {
    if (this.screen !== "space" || this.state.docked || this.state.dialogue) {
      return undefined;
    }
    const world = flightWorldContext(flight);
    if (
      flight.calf?.following &&
      this.activity?.id === "guideCalf" &&
      worldDistance(world, flight.player, flight.calf) <= this.content.tuning.talkRange
    ) {
      const offer = this.taskGuidanceAt(flight, "activity:calf");
      if (offer) {
        return offer;
      }
    }
    return hint !== undefined ? this.taskGuidanceAt(flight, hint) : undefined;
  }

  private contextOffer(): ContextOffer {
    const flight = this.state.flight;
    const place = this.nearest();
    const offer = this.availableContextOffer(place);
    if (!flight || offer.action !== undefined) {
      return offer;
    }
    const id = this.useHintTarget(place);
    const guidance = this.guidanceOffer(flight, id);
    if (guidance) {
      return guidance;
    }
    if (id === undefined) {
      return this.goHomeOffered(flight) && !this.inRangeQuestDetails(flight)
        ? GO_HOME_OFFER
        : offer;
    }
    if (this.rememberedScanSite(flight, id)) {
      return { action: "scan", id, kind: "hint" };
    }
    return this.inRangeQuestDetails(flight, id) ? offer : { action: "use", id, kind: "hint" };
  }

  /** Whether only the home resolution of a galaxy's story is left. */
  private goHomeDue(galaxy: GalaxyNumber): boolean {
    const progress = this.state.progress[galaxy];
    return chapterComplete(progress) && !progress.resolved;
  }

  /** Whether Use may offer Go home when it has nothing else to offer (rules.md "Go home"). */
  private goHomeOffered(flight: FlightState): boolean {
    return (
      this.goHomeDue(flight.galaxy) &&
      this.screen === "space" &&
      !this.state.dialogue &&
      !this.state.docked &&
      !this.inDanger &&
      !this.towing &&
      !this.carrying &&
      !this.hubSceneCoversFlightDialogue &&
      !this.current.phantom?.surrenderAftermathDue &&
      !this.talk.storyCueShowing(goHomeCueId(flight.galaxy))
    );
  }

  /** Astra's line the first time Go home shows in a galaxy; until it shows, it is offered again. */
  private cueGoHome(flight: FlightState): void {
    const { galaxy } = flight;
    const id = goHomeCueId(galaxy);
    const heard = () => this.state.seenConversations.includes(id);
    if (!this.goHomeDue(galaxy) || heard() || this.contextAction !== "home") {
      return;
    }
    this.talk.authoredCue(
      id,
      { speaker: "astra", text: GO_HOME_LINES[galaxy] },
      {
        // Once it shows, passing a place does not cut it off.
        relevant: () =>
          this.state.flight === flight &&
          (heard() ? this.goHomeDue(galaxy) : this.contextAction === "home"),
      },
    );
  }

  get contextAction(): UseOffer | undefined {
    return this.inUseRead(() => this.contextOffer().action);
  }

  /** An explicit press at a point without an available action asks for guidance. */
  private showUseHint(id: string): void {
    const flight = this.state.flight;
    if (!flight) {
      return;
    }
    // An explicit Use answer at a target counts as that visit's approach line.
    this.coverPoiArrival(flight, id);
    if (flight.galaxy === 5 && id === ANDROMEDA_PLACES.pip) {
      this.answerAtPip();
      return;
    }
    const next = this.useHintStep(flight);
    const text = this.rememberedScanSite(flight, id)
      ? `${TASK_REPEAT_ACKNOWLEDGEMENT.scan} ${next}`
      : next;
    this.sayUseAnswer(
      { speaker: "astra", text },
      () => this.state.flight === flight && this.useHintStep(flight) === next,
    );
  }

  private useHintStep(flight: FlightState): string {
    const quest = this.trackedQuestTrack(flight);
    const track = quest && !quest.story ? quest.id : null;
    if (track === chartsQuestId(flight.galaxy)) {
      return this.chartSaleGuidance(flight).text;
    }
    const storyStep =
      this.current.introduced && !this.current.resolved ? this.objectiveFor(flight.galaxy) : "";
    const friend =
      track === friendQuestId(flight.galaxy) && friendObjective(flight.galaxy, this.state);
    return (
      sentence(friend || this.taskObjective(flight.galaxy) || storyStep) ||
      TASK_GUIDANCE_COPY.explore
    );
  }

  /** Use at Pip with no conversation due: his own line on a follow leg, else Astra's guidance. */
  private answerAtPip(): void {
    const progress = this.state.progress[5];
    const stage = progress.stage as keyof typeof ANDROMEDA_PIP_USE_LINES;
    const line = progress.questComplete
      ? undefined
      : lostShipDue(progress)
        ? ANDROMEDA_PIP_SEARCH_LINE
        : ANDROMEDA_PIP_USE_LINES[stage];
    this.sayUseAnswer(
      line ?? { speaker: "astra", text: this.pipGuidance() ?? ANDROMEDA_STATION_HINT },
    );
  }

  private sayUseAnswer(line: ConversationLine, relevant?: () => boolean): void {
    // Explicit guidance replaces any earlier press's refusal notice.
    if (this.notices.noticeRank === "refusal") {
      this.dismissNotice();
    }
    this.talk.useAnswer(line, relevant);
  }
  /** The target Use acts on and its action, for the in-world Use icon above it. */
  get useTarget(): { action: UseOffer; id: string } | undefined {
    const view = this.useView;
    return view?.targetId === undefined ? undefined : { action: view.action, id: view.targetId };
  }

  /**
   * What Use shows and runs now, from the one admitted offer or the Quest details fallback: the
   * Use disc and the in-world Use icon over `targetId` both draw `glyph`, are named `label` and
   * run the same press.
   */
  get useView(): UseView | undefined {
    return this.inUseRead(() => this.readUseView());
  }

  /**
   * Runs `read` as one read of the Use offer (`useRead`): it changes nothing, so each part it
   * asks for more than once is derived once.
   */
  private inUseRead<T>(read: () => T): T {
    if (this.useRead) {
      return read();
    }
    const flight = this.state.flight;
    this.useRead = { details: new Map(), offers: new Map(), scans: new Map() };
    try {
      return flight ? this.inProjection(flight, read) : read();
    } finally {
      this.useRead = null;
    }
  }

  private readUseView(): UseView | undefined {
    const offer = this.contextOffer();
    if (offer.action === undefined) {
      const details = this.contextQuestDetails;
      return details
        ? {
            action: "use",
            glyph: "use",
            label: this.label("questDetails"),
            targetId: details.targetId,
          }
        : undefined;
    }
    const { action } = offer;
    const targetId =
      offer.kind === "job" && action === "tow"
        ? this.rescueCraftId()
        : offer.kind === "reopen"
          ? this.suspendedInteraction?.place
          : offer.id;
    return {
      action,
      glyph: action,
      label: this.useLabel(offer),
      ...(targetId === undefined ? {} : { targetId }),
    };
  }
  private readonly contextQuestLookup: ContextQuestLookup = {
    hasAvailableAction: (place) => {
      if (this.availableContextOffer(place).action !== undefined) {
        return true;
      }
      const flight = this.state.flight;
      const hint = this.useHintTarget(place);
      return Boolean(
        flight &&
        (this.guidanceOffer(flight, hint) ||
          (hint !== undefined && this.rememberedScanSite(flight, hint))),
      );
    },
    hasSuspendedInteraction: () => this.suspendedInRange(),
    hintTarget: (place) => this.useHintTarget(place),
    inRange: (flight, hint) => this.inRangeQuestDetails(flight, hint),
    inSpace: () => this.screen === "space",
    nearestPlace: () => this.nearest(),
  };

  /** Read-only Use fallback. Every available interaction takes priority on every visit. */
  get contextQuestDetails(): ContextQuestDetails | null {
    return this.inUseRead(() => projectContextQuestDetails(this.contextQuestLookup, this.state));
  }

  private inRangeQuestDetails(
    flight: FlightState,
    hintTarget?: string,
  ): ContextQuestDetails | null {
    const scope = flight === this.state.flight ? this.useRead : null;
    if (!scope) {
      return this.readInRangeQuestDetails(flight, hintTarget);
    }
    if (!scope.details.has(hintTarget)) {
      scope.details.set(hintTarget, this.readInRangeQuestDetails(flight, hintTarget));
    }
    return scope.details.get(hintTarget)!;
  }

  private readInRangeQuestDetails(
    flight: FlightState,
    hintTarget?: string,
  ): ContextQuestDetails | null {
    const progress = this.current;
    const task = this.state.tasks[flight.galaxy];
    // Only a place in range reads the known places, quests and story targets.
    let knownIds: ReadonlySet<string> | undefined;
    let quests: readonly QuestEntry[] | undefined;
    let storyTargets: readonly string[] | undefined;
    const readQuests = () => this.quests;
    const readStoryTargets = () =>
      [this.objectiveId(flight.galaxy), questItemDestination(flight.galaxy, progress)].filter(
        (id): id is string => typeof id === "string",
      );
    return projectInRangeQuestDetails(
      {
        galaxy: flight.galaxy,
        get knownIds() {
          return (knownIds ??= new Set([
            ...progress.known,
            ...progress.stations,
            ...progress.charted,
          ]));
        },
        landmarks: this.siteIndexOf(flight).landmarks,
        get quests() {
          return (quests ??= readQuests());
        },
        get storyTargets() {
          return (storyTargets ??= readStoryTargets());
        },
        ...(task ? { task } : {}),
        protectedUsePlace: (id) => this.protectedUsePlace(flight, id),
        range: this.content.tuning.talkRange,
      },
      flight,
      hintTarget,
    );
  }
  /** The Use action's name, the disc's accessible name. */
  get contextLabel(): string | undefined {
    const offer = this.contextOffer();
    return offer.action === undefined ? undefined : this.useLabel(offer);
  }

  private useLabel(offer: ContextOffer & { readonly action: UseOffer }): string {
    if (offer.kind === "guidance" && offer.action === "use") {
      return TASK_GUIDANCE_COPY.repeat;
    }
    if (
      offer.kind === "place" &&
      offer.id === ANDROMEDA_PLACES.beacon &&
      offer.action === "deliver" &&
      this.state.selectedGalaxy === 5 &&
      this.current.stage === 5
    ) {
      return ANDROMEDA_REPAIR_LABEL;
    }
    if (offer.kind === "home") {
      return this.label("goHome");
    }
    return offer.action === "scan" ? LANDMARK_SCAN_COPY.action : this.label(offer.action);
  }

  weapons(): WeaponChoice[] {
    return this.state.mode === "space" && this.state.flight ? ownedWeapons(this.state.flight) : [];
  }
  /** False when the current screen or loadout refuses the selection. */
  selectWeapon(weapon: Weapon): boolean {
    const flight = this.state.flight;
    if (this.state.mode !== "space" || this.state.dialogue || this.state.docked || !flight) {
      return false;
    }
    const selected = selectFlightWeapon(weapon, flight);
    this.pullLoadout();
    return selected;
  }
  destinations(): { id: string; label: string }[] {
    return [
      ...this.current.known.map((id) => ({
        id,
        label: this.destinationLabel(id),
      })),
      ...this.current.stations
        .filter((id) => !this.current.known.includes(id))
        .filter((id) => !this.state.flight || stationSite(this.state.flight, id) !== null)
        .map((id) => ({ id, label: this.keeperStationName(this.state.selectedGalaxy, id) })),
    ];
  }
  private canonicalPoiName(galaxy: GalaxyNumber, id: string): string | undefined {
    const flight = this.state.flight;
    if (flight?.galaxy === galaxy && isOreFieldId(id)) {
      const field = oreFieldPlace(flight, this.state.progress[galaxy], id);
      return field && oreFieldLabel(oreFieldMinedOut(this.content, flight, field));
    }
    return canonicalPoiName(
      this.content,
      layoutContext(this.state.progress[galaxy].geography),
      galaxy,
      id,
    );
  }
  private destinationLabel(id: string): string {
    return (
      this.canonicalPoiName(this.state.selectedGalaxy, id) ??
      (this.idLabel(id) ||
        (id.startsWith("settlement:")
          ? this.label("settlement")
          : (this.chapter.dialogue[dialogueKeys[id] ?? id]?.speaker ?? this.chapter.name)))
    );
  }
  /**
   * Plays every fight at the device's difficulty from now on (gameplay/ships.md "Difficulty
   * setting"). The save never holds it. A model plays at Hard, the data's own values, until told.
   */
  setDifficulty(difficulty: Difficulty): void {
    this.difficulty = difficulty;
    this.content = atDifficulty(difficulty, this.content);
  }
  /** Seconds after Ada's last damage before the shield recharges. */
  get shieldRechargeDelay(): number {
    return this.content.tuning.difficulty.shieldRechargeDelay;
  }
  /** Ada's shield capacity with bought upgrades. */
  get shieldMax(): number {
    const levels = this.state.flight?.levels ?? this.state.economy.levels;
    return shipTuning(ECONOMY, this.content, levels).shieldMax;
  }
  /** Whether the shield is regenerating: the recharge delay has passed and it is below capacity. */
  get shieldRecharging(): boolean {
    const flight = this.state.flight;
    if (!flight) {
      return false;
    }
    const ship = shipTuning(ECONOMY, this.content, flight.levels);
    return canRechargeShield(ship, flight) && flight.sinceDamage >= ship.shieldRechargeDelay;
  }
  private offerShieldOreGuidance(
    ship: ShipTuning,
    events: readonly FlightEvent[],
    flight: FlightState,
  ): void {
    if (!shieldRechargeNeedsOre(ship, flight)) {
      this.shieldOreShortage = undefined;
      return;
    }
    // A pickup can be spent and exhausted in the same step, starting a new shortage.
    if (this.shieldOreShortage && !events.some(({ type }) => type === "shieldOreSpent")) {
      return;
    }
    const shortage = {};
    this.shieldOreShortage = shortage;
    this.talk.flightGuidance(
      {
        id: "guidance:shieldOre",
        relevant: () =>
          this.shieldOreShortage === shortage &&
          this.state.flight === flight &&
          this.state.mode === "space" &&
          shieldRechargeNeedsOre(shipTuning(ECONOMY, this.content, flight.levels), flight),
      },
      FLIGHT_GUIDANCE_COPY.shieldOre,
    );
  }
  /** During a flight its loadout is authoritative; the economy mirrors it. */
  private pullLoadout(): void {
    const { economy, flight } = this.state;
    if (!flight) {
      return;
    }
    economy.ownedWeapons = [...ensureOwnedWeapons(flight)];
    economy.weapon = flight.weapon;
    economy.levels = structuredClone(flight.levels);
    if (flight.shieldRechargeCredit !== undefined) {
      economy.shieldRechargeCredit = flight.shieldRechargeCredit;
    }
    if (flight.shieldOreSpent !== undefined) {
      economy.shieldOreSpent = flight.shieldOreSpent;
    }
    for (const weapon of UPGRADE_WEAPONS) {
      economy.ammo[weapon] = flight.ammo[weapon];
    }
  }
  /** The ore aboard an ending flight, kept for the next one or lost. */
  private pullCargo(cargo: "keep" | "lose"): void {
    const { economy, flight } = this.state;
    const aboard = flight?.cargo ?? 0;
    if (cargo === "keep" && aboard > 0) {
      economy.cargo = aboard;
    } else {
      delete economy.cargo;
    }
  }
  private grantPickupAmmo(weapon: UpgradeWeapon): void {
    const before = this.state.economy.ammo[weapon];
    applyUpgrade(ECONOMY, { kind: "ammo", weapon }, this.state.economy);
    const added = this.state.economy.ammo[weapon] - before;
    this.pushLoadout();
    if (added > 0) {
      this.pickupFeedback.push({ added, kind: "ammo", weapon });
    }
  }
  /** Applied pickup feedback leaves once and is never serialized. */
  drainPickupFeedback(): readonly PickupFeedback[] {
    const feedback = this.pickupFeedback;
    this.pickupFeedback = [];
    return feedback;
  }
  /** Immutable scan facts leave once; presentation never reconstructs quest completion. */
  drainScanOutcomes(): readonly ScanOutcome[] {
    const outcomes = Object.freeze([...this.scanOutcomes]);
    this.scanOutcomes = [];
    return outcomes;
  }

  /** Completion badges belong to the flight that earned them. */
  drainCompletionCues(flight: FlightState | null): readonly CompletionCue[] {
    const cues = this.completionCues;
    if (cues.length === 0) {
      return NO_COMPLETION_CUES;
    }
    this.completionCues = [];
    return cues.filter((entry) => entry.flight === flight).map(({ cue }) => cue);
  }

  /** Paid rescue handoffs are transient and leave the model exactly once. */
  drainRescueHandoffs(): readonly RescueHandoff[] {
    const handoffs = this.rescueHandoffs;
    this.rescueHandoffs = [];
    return handoffs;
  }

  private scanActionLead(
    flight: FlightState,
    site: LandmarkSite,
    leadStation: string | undefined,
  ): ScanActionLead | undefined {
    if (leadStation !== undefined) {
      return undefined;
    }
    const store = this.markerStore(flight);
    const world = flightWorldContext(flight);
    const patrol = flight.objects
      .filter(
        (object) =>
          store.get(object.id) === "identified" && scanLeadAvailable(flight, site, object),
      )
      .sort(
        (a, b) =>
          worldDistance(world, site, a) - worldDistance(world, site, b) || a.id.localeCompare(b.id),
      )[0];
    return patrol ? { kind: "patrol", targetId: patrol.id } : undefined;
  }

  private emitScanOutcome(
    flight: FlightState,
    targetId: string,
    source: ScanOutcome["source"],
    completions: readonly ScanCompletion[],
    site = landmarkById(flightWorldContext(flight), flight.galaxy, targetId),
    leadStation?: string,
    wreckDrop?: Drop,
    chartAcquired?: true,
    leadHere?: true,
  ): void {
    if (!site) {
      return;
    }
    const actionLead =
      source === "scan" && !wreckDrop ? this.scanActionLead(flight, site, leadStation) : undefined;
    if (source === "scan") {
      if (actionLead) {
        this.scanLeads.set(flight, { ...actionLead, origin: { x: site.x, y: site.y } });
      } else {
        this.scanLeads.delete(flight);
      }
    }
    const outcome = immutableScanOutcome({
      ...(actionLead ? { actionLead } : {}),
      ...(chartAcquired ? { chartAcquired } : {}),
      completions,
      galaxy: flight.galaxy,
      ...(leadHere ? { leadHere } : {}),
      ...(leadStation === undefined ? {} : { leadStation }),
      source,
      target: {
        id: site.id,
        name: landmarkLabel((key) => this.label(key), site),
        symbol: site.kind,
      },
      targetId,
      ...(wreckDrop ? { wreckDrop } : {}),
    });
    this.scanOutcomes.push(outcome);
    this.talk.scanOutcome(outcome);
    if (
      source === "scan" &&
      !Object.hasOwn(this.current.explorationSites ?? {}, targetId) &&
      !this.talk.poiDiscovered(landmarkCue(site), this.poiNearby(flight, site), true)
    ) {
      this.scannedLandmarks.push(site.id);
    }
  }
  /** Credit only the accepted survey's actual target through the ordinary completion pipeline. */
  private reconcileScannedSurvey(
    flight: FlightState,
    source: ScanOutcome["source"],
    scannedId?: string,
  ): boolean {
    const held = this.held;
    if (
      !held ||
      held.type !== "survey" ||
      (scannedId !== undefined && held.target.id !== scannedId) ||
      !this.state.progress[flight.galaxy].charted.includes(held.target.id)
    ) {
      return false;
    }
    const quest = {
      icon: { jobType: held.type, symbol: "job" as const },
      id: taskQuestId(flight.galaxy, held),
      name: this.jobTextIn(flight.galaxy, held).title,
    };
    this.finishJob(flight);
    // A surveyed landmark pays only its job and is never sold.
    this.withdrawChart(flight.galaxy, held.target.id);
    this.emitScanOutcome(flight, held.target.id, source, [{ kind: "quest", quest }]);
    return true;
  }
  /**
   * Gives an upgrade pickup's gift, chosen from what Ada can use as she collects it and seeded
   * by the pickup; the HUD's item notice names it from what Ada then holds. A new weapon joins
   * the roster with its packs and equips immediately.
   */
  private collectUpgrade(id: string, flight: FlightState): void {
    this.pullLoadout();
    const gift = chooseUpgrade(
      ECONOMY,
      this.state.economy,
      ROUTE_POSITION[flight.galaxy],
      randomStream(flight.seed, `upgrade:${id}`),
    );
    if (!gift) {
      return;
    }
    if (gift.kind === "weapon") {
      collectWeapon(gift.weapon, flight);
      this.pullLoadout();
    } else if (gift.kind === "ammo") {
      this.grantPickupAmmo(gift.weapon);
    } else {
      applyUpgrade(ECONOMY, gift, this.state.economy);
      if (gift.kind === "weaponLevel" || gift.kind === "track") {
        recordEarnedUpgrade(this.state.achievements, gift, gift.level);
      }
      this.pushLoadout();
    }
    this.achievementCelebrations.sync();
  }
  /**
   * Gives an ammo pack pickup's pack, for an owned weapon other than Laser in any galaxy, chosen
   * by the ammo pack weights as Ada collects it and seeded by the pickup; the item notice names
   * it.
   */
  private collectAmmoPack(id: string, flight: FlightState): void {
    this.pullLoadout();
    const weapon = chooseAmmoPack(
      ECONOMY,
      this.state.economy.ownedWeapons,
      randomStream(flight.seed, `ammo:${id}`),
    );
    if (weapon) {
      this.grantPickupAmmo(weapon);
    }
  }
  /** Whether Ada is within the points of interest range of a Sunflower outpost. */
  private nearOutpost(flight: FlightState, id: string): boolean {
    const resolved = this.targetObject(flight, id);
    const site =
      this.current.requiredSites?.[id] ??
      (resolved.state === "present" ? resolved.object : undefined);
    return (
      site !== undefined &&
      worldDistance(flightWorldContext(flight), flight.player, site) <=
        radarRanges(flight.levels.radar).places
    );
  }
  /**
   * Gives Rivet's one gift a save as a found Multi-Laser (gameplay/rules.md "Rivet's gift"): when
   * Ada nears the first outpost, before its guard can see her, or at once when she has already met
   * the growers.
   */
  private giveRivetGift(flight: FlightState): void {
    if (
      flight.galaxy !== 1 ||
      this.state.rivetGift ||
      !(this.current.introduced || galaxyRoute(1).some((id) => this.nearOutpost(flight, id)))
    ) {
      return;
    }
    const before = flight.ammo.multiLaser;
    const found = collectWeapon("multiLaser", flight);
    this.state.rivetGift = found ? "multiLaser" : "ammo";
    this.pullLoadout();
    const added = flight.ammo.multiLaser - before;
    if (!found && added > 0) {
      this.pickupFeedback.push({ added, kind: "ammo", weapon: "multiLaser" });
    }
    this.achievementCelebrations.sync();
  }
  /** Purchases change the economy, which then refreshes the flight's loadout. */
  private pushLoadout(): void {
    const flight = this.state.flight;
    if (!flight) {
      return;
    }
    const economy = this.state.economy;
    const before = shipTuning(ECONOMY, this.content, flight.levels).shieldMax;
    flight.ownedWeapons = [...economy.ownedWeapons];
    flight.levels = structuredClone(economy.levels);
    for (const weapon of UPGRADE_WEAPONS) {
      flight.ammo[weapon] = economy.ammo[weapon];
    }
    // A bought shield level adds its capacity to the current charge.
    const after = shipTuning(ECONOMY, this.content, flight.levels).shieldMax;
    flight.shield = Math.min(after, flight.shield + Math.max(0, after - before));
    if (flight.shield === after && before !== after) {
      delete flight.secondWindPending;
    }
  }
  get stationServices(): StationServices | null {
    return this.dockedServices.stationServices;
  }
  shopGroups() {
    return this.dockedServices.shopGroups();
  }
  shopRows(): ShopRow[] {
    return this.dockedServices.shopRows();
  }
  requestPurchase(item: ShopItem): PurchaseRequest {
    return this.dockedServices.requestPurchase(item);
  }
  buy(item: ShopItem): PurchaseResult {
    return this.dockedServices.buy(item);
  }
  get projects(): ProjectView[] | null {
    return this.dockedServices.projects;
  }
  donationRequest(id: string): DonationRequest {
    return this.dockedServices.donationRequest(id);
  }
  donate(id: string): DonationResult {
    return this.dockedServices.donate(id);
  }
  allies(galaxy: GalaxyNumber): ReturnType<typeof projectAllies> {
    return this.dockedServices.allies(galaxy);
  }
  worldChanges(galaxy: GalaxyNumber): WorldChange[] {
    return this.dockedServices.worldChanges(galaxy);
  }
  revealWorldChange(galaxy: GalaxyNumber, id: string): boolean {
    return this.dockedServices.revealWorldChange(galaxy, id);
  }
  previewExchange(order: ExchangeOrder): ExchangePreview {
    return this.dockedServices.previewExchange(order);
  }
  confirmExchange(quote: ExchangeQuote): ExchangePreview {
    return this.dockedServices.confirmExchange(quote);
  }
  previewImmediateExchange(order: ImmediateExchangeOrder): ImmediateExchangePreview {
    return this.dockedServices.previewImmediateExchange(order);
  }
  exchangeImmediately(order: ImmediateExchangeOrder): ImmediateExchangeResult {
    return this.dockedServices.exchangeImmediately(order);
  }
  selectPaint(scheme: string): boolean {
    return this.dockedServices.selectPaint(scheme);
  }
  /**
   * The docked station's Talk: the conversation due there, rebuilt from the berth and committed
   * story state on Continue, else the finished one the station keeps, else none.
   */
  get stationTalk(): { readonly stationId: string; readonly panel: DialogueState | null } | null {
    const { docked, flight } = this.state;
    if (
      !docked ||
      !flight ||
      this.screen !== "space" ||
      this.state.dialogue ||
      !this.stationServices
    ) {
      return null;
    }
    const visit = this.stationTalkVisit;
    const next = this.dueStationTalk(flight, docked);
    // The hub's welcome stays on show until Done; then Quartz asks about ore.
    const due =
      next === HUB_ORE_TALK && visit?.panel.finished && visit.panel.context === HUB_STATION
        ? undefined
        : next;
    if (due === HUB_ORE_TALK) {
      return { panel: this.hubOreTalk(flight, docked), stationId: docked };
    }
    // Once Ada has gone home with the holodisk, no station keeps a story conversation.
    const kept =
      due === undefined && !this.current.resolved ? this.current.talks?.[docked] : undefined;
    const context = due ?? kept?.context;
    if (
      visit?.flight !== flight ||
      visit.stationId !== docked ||
      visit.panel.context !== context ||
      Boolean(visit.panel.finished) !== Boolean(kept)
    ) {
      const panel = context === undefined ? null : this.stationTalkPanel(context, flight);
      this.stationTalkVisit = panel && {
        flight,
        panel: kept ? this.finishedStationTalk(flight, panel) : panel,
        stationId: docked,
      };
    }
    return { panel: this.stationTalkVisit?.panel ?? null, stationId: docked };
  }

  /** The dialogue context of the story conversation due at a docked station. */
  private dueStationTalk(flight: FlightState, docked: string): string | undefined {
    if (flight.galaxy === 2 && docked === HUB_STATION) {
      const scene = readyHubDockingScene(this.state);
      return scene
        ? (scene.talkPage ?? CARTWHEEL_STORY_SHIPS.scenes.docking.line)
        : !hubSceneDue(this.state) && hubIntroductionDue(this.current)
          ? HUB_STATION
          : hubGiftDue(this.state)
            ? "approachGift"
            : this.friendOffered(flight, docked) && !this.shipmentReady(flight)
              ? friendOfferContext(flight.galaxy)
              : this.hubOreReply(flight) || hubOreGift(this.content, this.state, flight)
                ? HUB_ORE_TALK
                : undefined;
    }
    const topic = andromedaStationTopic(
      { content: this.content, flight, progress: this.current },
      docked,
    );
    return topic && `andromeda:${topic}`;
  }

  /** A Mining contract Ada can hand in, or Quartz's thanks for it until Done, before Mica's offer. */
  private shipmentReady(flight: FlightState): boolean {
    const gift = hubOreGift(this.content, this.state, flight);
    return (
      (gift?.shipment !== undefined && gift.amount > 0) || this.hubOreReply(flight) !== undefined
    );
  }

  private hubOreReply(flight: FlightState) {
    const reply = this.stationTalkVisit?.reply;
    return reply?.cargo === flight.cargo ? reply : undefined;
  }

  /** Quartz's ore talk, a new panel whenever its line, button or the recharge delay changes. */
  private hubOreTalk(flight: FlightState, docked: string): DialogueState {
    const gift = hubOreGift(this.content, this.state, flight);
    const visit = this.stationTalkVisit;
    const reply = this.hubOreReply(flight);
    const text = reply?.text ?? (gift ? hubOreAsk(this.content, this.current, gift) : "");
    const panel = hubOrePanel(this.shieldRechargeDelay, text, gift?.amount ?? 0);
    if (
      visit?.panel.context === HUB_ORE_TALK &&
      visit.panel.text === panel.text &&
      visit.panel.choices[0]?.label === panel.choices[0]?.label &&
      visit.panel.topicValues?.Delay === panel.topicValues?.Delay
    ) {
      return visit.panel;
    }
    this.stationTalkVisit = { flight, panel, stationId: docked, ...(reply && { reply }) };
    return panel;
  }

  /** Gives the ore the button named; Quartz answers and Ada stays docked. */
  private giveOre(flight: FlightState, docked: string): void {
    const gift = hubOreGift(this.content, this.state, flight);
    if (!gift?.amount) {
      return;
    }
    const { amount, shipment } = gift;
    flight.cargo -= amount;
    let text: string;
    if (shipment === undefined) {
      const { deposited, stage } = this.current;
      this.current.deposited += amount;
      this.reachOreMilestones(flight);
      text = hubOreThanks(this.content, { deposited, stage }, this.current);
    } else {
      if (this.visit) {
        this.visit.shipped += shipment;
      }
      this.finishActivity(flight.galaxy, "cartwheelMining");
      text = fill(HUB_ORE_LINES.shipped, { amount });
    }
    const next = hubOreGift(this.content, this.state, flight);
    this.stationTalkVisit = {
      flight,
      panel: hubOrePanel(this.shieldRechargeDelay, text, next?.amount ?? 0),
      reply: { cargo: flight.cargo, text },
      stationId: docked,
    };
  }

  /** Moves Cartwheel's story on; a scene set here plays once Ada undocks and flight time runs. */
  private reachOreMilestones(flight: FlightState): void {
    const progress = this.current;
    const [first, second, last] = this.content.tuning.miningMilestones;
    if (progress.stage === 1 && progress.deposited >= first) {
      progress.stage = 2;
      flight.storyScene = { at: flight.time, id: "blocked", lineDue: true };
      this.cueFlightReaction(flight, "cartwheelDeposit");
    } else if (progress.stage === 4 && progress.deposited >= last && !dueCaptain(2, progress)) {
      this.beginCartwheelFinalApproach(flight);
    }
    if (progress.stage === 2 && progress.deposited >= second) {
      ensureDestination(this.content, "miner", flight);
    }
  }

  private stationTalkPanel(context: string, flight: FlightState): DialogueState | null {
    const friend = isFriendContext(context) && friendStoryDue(flight.galaxy, this.current, flight);
    if (friend) {
      return friendOfferPanel((key) => this.label(key), friend);
    }
    const panel = andromedaPanel(
      { content: this.content, flight, progress: this.current },
      context,
    );
    if (panel) {
      return chapterDialogue(panel);
    }
    const entry = this.chapter.dialogue[context];
    return entry ? chapterDialogue(this.dialoguePanel(context, entry.text, entry.speaker)) : null;
  }

  /** A kept Talk conversation, rebuilt from its opening panel and the panels that follow it. */
  private finishedStationTalk(flight: FlightState, root: DialogueState): DialogueState {
    const context = { galaxy: flight.galaxy, progress: this.current };
    const copies: [InteractionCopy, ...InteractionCopy[]] = [interactionCopy(context, root)];
    let next = this.chapter.dialogue[root.context]?.then;
    while (next) {
      const panel = this.stationTalkPanel(next, flight);
      if (panel) {
        copies.push(interactionCopy(context, panel));
      }
      next = this.chapter.dialogue[next]?.then;
    }
    return { ...root, choices: [], finished: { copy: finishedConversation(copies) } };
  }

  /** The docked station's Talk tab keeps the story conversation Ada finished there. */
  private keepStationTalk(context: string): void {
    const { docked, flight } = this.state;
    if (docked && flight) {
      this.current.talks = { ...this.current.talks, [docked]: { context } };
      const panel = this.stationTalkPanel(context, flight);
      this.stationTalkVisit = panel && {
        flight,
        panel: this.finishedStationTalk(flight, panel),
        stationId: docked,
      };
    }
  }

  /** Done closes the shown Talk conversation; the next one due is built afresh. */
  closeStationTalk(): void {
    this.stationTalkVisit = null;
  }

  /** Keeps what Ada has read of a conversation, whose checkmarks are saved. */
  keepRead(context: string, read: Partial<ConversationRead>): void {
    const key = conversationKey(context);
    this.current.conversations = {
      ...this.current.conversations,
      [key]: { topics: [], ...this.current.conversations?.[key], ...read },
    };
  }

  /** Opens a conversation Ada has finished at its checked topic list, unless it offers a choice. */
  private showFinished(flight: FlightState): void {
    const panel = this.state.dialogue;
    const context = { galaxy: flight.galaxy, progress: this.current };
    if (
      !panel ||
      panel.finished ||
      panel.choices.length !== 1 ||
      panel.choices[0]!.id !== "continue" ||
      !conversationRead(context, panel.context)?.story
    ) {
      return;
    }
    const copy = interactionCopy(context, panel);
    if (hasTopicList(copy)) {
      this.state.dialogue = {
        ...panel,
        choices: [],
        finished: { copy: finishedConversation([copy]) },
      };
    }
  }

  chooseStationTalk(panel: DialogueState, id: string): void {
    this.followingQuestSteps(() => this.chooseStationTalkChoice(panel, id));
  }

  private chooseStationTalkChoice(panel: DialogueState, id: string): void {
    if (
      this.stationTalk?.panel !== panel ||
      !panel.choices.some((choice) => choice.id === id && !choice.refused)
    ) {
      return;
    }
    const flight = this.state.flight;
    if (flight && panel.context === HUB_ORE_TALK) {
      this.withTaskGuidance(flight, { object: HUB_STATION }, () =>
        this.giveOre(flight, HUB_STATION),
      );
      return;
    }
    if (
      flight?.galaxy === 2 &&
      this.state.docked === HUB_STATION &&
      panel.context === HUB_STATION &&
      id === "continue"
    ) {
      this.current.introduced = true;
      this.current.stage = Math.max(1, this.current.stage);
      this.keepStationTalk(panel.context);
      return;
    }
    if (isFriendContext(panel.context)) {
      this.chooseFriendStory(panel, id);
      return;
    }
    const scene = readyHubDockingScene(this.state);
    if (this.state.docked === HUB_STATION && (scene || hubGiftDue(this.state))) {
      if (id !== "continue") {
        return;
      }
      const next = this.chapter.dialogue[panel.context]?.then;
      if (scene && isCartwheelDockingTalkPage(next)) {
        scene.talkPage = next;
      } else if (panel.context === "approachGift") {
        if (scene) {
          scene.lineDue = false;
          delete scene.talkPage;
        }
        this.keepStationTalk(CARTWHEEL_STORY_SHIPS.scenes.docking.line);
        // Quartz's gift closes the station card for the disk's insertion.
        this.undock();
        this.recoverHolodisk();
        this.achievementCelebrations.sync();
      }
      return;
    }
    if (flight) {
      this.withTaskGuidance(
        flight,
        { acknowledged: true, object: this.state.docked ?? undefined },
        () => {
          const result = chooseAndromeda(
            { content: this.content, flight, progress: this.current },
            panel,
            id,
          );
          if (result) {
            this.applyChapterResult(result);
            this.keepStationTalk(panel.context);
          }
        },
      );
    }
  }

  /**
   * Undocking leaves Ada at rest where she docked (gameplay/economy.md), with the ally of a funded
   * project she has yet to meet waiting beside her.
   */
  undock(): void {
    if (this.state.docked && this.state.flight) {
      undockFlight(this.content, this.state.flight);
      delete this.state.flight.stationWelcome;
      if (!this.micaFlies(this.state.flight)) {
        awaitAda(this.allyVisitHost(this.state.flight), this.state.docked, this.state.flight);
      }
      this.notices.endDockedPayout();
    }
    this.state.docked = null;
    this.droppedStationJob = null;
    this.greeting = null;
    this.stationTalkVisit = null;
  }
  /**
   * Select the keeper's welcome once per docking and keep it with the docked flight.
   */
  private greet(galaxy: GalaxyNumber, id: string, chartLine?: string): void {
    // The galaxy's first greeted docking after its projects unlock announces them, once a save.
    const welcome = projectsWelcomeKey(galaxy);
    const projects =
      this.dockedServices.projectsUnlocked(galaxy) &&
      !this.state.seenConversations.includes(welcome);
    this.greeting = resolveStationGreeting(this.state, galaxy, id, {
      news: [
        ...(projects ? [STATION_KEEPER_COPY.projects] : []),
        ...(chartLine === undefined ? [] : [chartLine]),
      ],
      services: this.stationServices,
    });
    if (this.greeting) {
      recordStationGreeting(this.state, galaxy, id, this.greeting.keeper);
      if (this.state.flight) {
        this.state.flight.stationWelcome = { lines: this.greeting.lines, station: id };
      }
      if (projects) {
        this.state.seenConversations.push(welcome);
      }
    }
  }
  /**
   * Sells the galaxy's unsold charts as a docking opens the Station welcome (gameplay/quests.md
   * "Chart sales"): pays each at the galaxy's chart price and returns the keeper's chart line
   * with the amount, or undefined with none to sell.
   */
  private sellCharts(
    galaxy: GalaxyNumber,
  ): { readonly amount: number; readonly line: string } | undefined {
    const progress = this.state.progress[galaxy];
    const charts = progress.unsoldCharts ?? [];
    delete progress.unsoldCharts;
    delete progress.chartSaleReminder;
    if (!charts.length) {
      return undefined;
    }
    this.endChartTrack(galaxy);
    const amount = chartsPrice(layoutContext(progress.geography), galaxy, charts);
    this.state.economy.stardust += amount;
    return {
      amount,
      line: chartSaleLine(
        (key) => this.label(key),
        layoutContext(progress.geography),
        galaxy,
        charts,
      ),
    };
  }
  /** Removes a landmark from its galaxy's unsold charts. */
  private withdrawChart(galaxy: GalaxyNumber, id: string): void {
    const progress = this.state.progress[galaxy];
    const charts = progress.unsoldCharts?.filter((chart) => chart !== id) ?? [];
    if (charts.length) {
      progress.unsoldCharts = charts;
    } else {
      delete progress.unsoldCharts;
      delete progress.chartSaleReminder;
      this.endChartTrack(galaxy);
    }
  }
  /** Ends a galaxy's chart sale track once it has no unsold charts. */
  private endChartTrack(galaxy: GalaxyNumber): void {
    const f = this.state.flight;
    if (f?.galaxy === galaxy) {
      this.endQuestTrack(f, chartsQuestId(galaxy));
    }
  }
  /** The docked station keeper's line on show; null where the generic welcome shows. */
  get stationGreeting(): StationGreeting | null {
    const greeting = this.greeting;
    return projectStationGreeting(this.state.docked, greeting);
  }
  /** The compact Dock tab uses the personal name without changing the greeting text. */
  dockGreeting(): StationGreeting | null {
    const greeting = this.stationGreeting;
    return compactStationGreeting(this.state, greeting);
  }
  /** The ordinary Station welcome retains the selected keeper and all authored sentences. */
  dockWelcome(): StationGreeting | null {
    const greeting = this.dockGreeting();
    return greeting ? projectStationWelcome(this.greeting, greeting) : null;
  }
  get dockedStationName(): string | undefined {
    const { docked, flight } = this.state;
    return docked && flight ? this.keeperStationName(flight.galaxy, docked) : undefined;
  }
  private keeperStationName(galaxy: GalaxyNumber, id: string): string {
    return this.canonicalPoiName(galaxy, id) ?? keeperStationName(galaxy, id);
  }
  /** A tap on the keeper block: the greeting's next line, the last staying on show. */
  advanceGreeting(): void {
    const greeting = this.greeting;
    if (this.state.docked && greeting && greeting.index < greeting.lines.length - 1) {
      greeting.index += 1;
    }
  }
  private dockRefusal(id: string, flight: FlightState): RefusalCase | null {
    if (this.inDanger) {
      return "danger";
    }
    if (id === HUB_STATION && this.protectedUsePlace(flight, id)) {
      return "guarded";
    }
    return inDockRange(this.content, id, flight) ? null : "range";
  }

  /**
   * Docks at a station in Talk range: the station card opens, and a delivery job's lost item is
   * replaced at its issuing station.
   */
  private dock(id: string, f: FlightState): void {
    if (!dockFlight(this.content, id, f)) {
      return;
    }
    endVisitAtDock(this.state);
    this.state.docked = id;
    this.droppedStationJob = null;
    this.recordAchievement({ galaxy: f.galaxy, id, kind: "dockedStation" });
    this.stationTalkVisit = null;
    if (this.state.stationRestock) {
      const supply = this.dockedServices.shopSupply();
      if (supply?.visit) {
        this.pullLoadout();
        restockStationShop(
          ECONOMY,
          this.state.economy,
          this.dockedServices.shopPosition,
          supply.stock,
          supply.visit,
        );
      }
    }
    this.hasDocked = true;
    // The keeper's line names the sale too; its notice shows on the Station page.
    const sale = this.sellCharts(f.galaxy);
    this.greet(f.galaxy, id, sale?.line);
    if (sale) {
      this.notices.notifyPayout(payoutDialogue(this.label("chartsSold"), sale.amount));
      if (f.galaxy === 1 && sale.amount > 0) {
        this.cueFlightReaction(f, "sunflowerCharts");
      }
    }
    const held = this.held;
    if (held?.type === "delivery" && held.station === id) {
      held.carrying = true;
    }
  }
  /** Pending docked Talk is separate from an active scene or its blocked-approach reaction. */
  private get hubSceneCoversFlightDialogue(): boolean {
    return this.state.flight?.storyScene?.lineDue === true && !readyHubDockingScene(this.state);
  }
  /** Whether Use can hand over the activity's cargo at its accepted destination. */
  private activityDeliveryDue(flight: FlightState, id: string): boolean {
    const activity = heldActivity(flight.galaxy, this.state);
    if (!activity?.carrying || activity.target?.id !== id) {
      return false;
    }
    const progress = this.state.progress[flight.galaxy];
    return activity.id === "dockRepairRun"
      ? repairSettlementAvailable(progress, id)
      : activity.id === "supplyRun" && id !== HUB_STATION && progress.stations.includes(id);
  }
  private dialoguePanel(context: string, text: string, title = this.chapter.name): DialogueState {
    return {
      choices: [{ id: "continue", label: this.label("continue") }],
      context,
      text,
      title,
    };
  }
  private panel(
    context: string,
    text: string,
    title?: string,
    presentation?: DialogueState["presentation"],
  ): void {
    this.state.dialogue = this.dialoguePanel(context, text, title);
    if (presentation) {
      this.state.dialogue.presentation = presentation;
    }
  }
  private jobCompletionPanel(): void {
    const contact = this.notices.completionNotice?.contact;
    if (!contact) {
      return;
    }
    const { name, portrait, speaker } = contact;
    this.panel("deliver", this.state.notice, name, {
      category: "job",
      speaker: {
        displayName: name,
        portraitName: portrait
          ? CAST[portrait].name
          : speaker === "archie"
            ? name
            : SPEAKERS[speaker].name,
      },
    });
  }
  /**
   * Talk at a story place once its galaxy's chapter is complete (gameplay/quests.md "Repeatable
   * activities"): with the slot empty, its activity line with Accept and Not now; while a job or
   * another place's activity holds the slot, the same line with Accept refused; while its own
   * activity is active, that activity's objective with Drop and replacement cargo.
   * Else its story card, if one is due (storyCardDue).
   */
  private talkAt(place: string, key: string): void {
    const f = this.state.flight;
    const activity = f && placeActivity(f.galaxy, this.current, place);
    if (!f || !activity) {
      this.storyCard(place, key);
      return;
    }
    const speaker =
      this.chapter.dialogue[key]?.speaker ?? (this.idLabel(place) || this.chapter.name);
    const context = this.chapterContext();
    const extraChoices = context
      ? (chapterRuntime(f.galaxy)?.activityChoices?.(context, place) ?? [])
      : [];
    const held = heldActivity(f.galaxy, this.state);
    if (held?.place === place) {
      if (activityDeliveryItem(held) !== undefined) {
        held.carrying = true;
      }
      this.state.dialogue = this.withActivityDock(f, {
        choices: [
          { id: "drop", label: this.label("jobDrop") },
          { id: "continue", label: this.label("activityKeep") },
          ...extraChoices,
        ],
        context: `activityActive:${place}`,
        presentation: { category: "job" },
        text: sentence(this.jobObjective ?? ""),
        title: speaker,
      });
      return;
    }
    // No offer without its terms: a calf start for the family where it is this flight, or a
    // known station far enough for a supply run.
    const terms = activityTerms(this.content, this.state, f, place);
    if (!terms) {
      if (activity.id === "courierRun") {
        this.state.dialogue = this.courierUnavailableDialogue();
      } else {
        this.storyCard(place, key);
      }
      return;
    }
    const busy = this.state.tasks[f.galaxy];
    if (activity.id === "courierRun") {
      const refused = busy ? { refused: true } : {};
      this.state.dialogue = {
        choices: [
          { id: "scout", label: this.label("activityPipScout"), ...refused },
          { id: "escort", label: this.label("activityPipStay"), ...refused },
          { id: "skip", label: this.label("activitySkip") },
        ],
        context: "activity:courier",
        presentation: { category: "job" },
        text: this.label("activityPipChoice"),
        title: speaker,
      };
      return;
    }
    const lineKey = activity.places[place];
    const line = lineKey ? this.label(lineKey) : "";
    const wording =
      activity.id === "dockRepairRun"
        ? fill(line, { destination: this.placeLabelIn(f.galaxy, terms.target!.id) })
        : line;
    const best = activity.id === "threadNeedle" ? courseBestLine(this.current) : undefined;
    this.state.dialogue = {
      choices: [
        { id: "take", label: this.label("activityTake"), ...(busy ? { refused: true } : {}) },
        { id: "skip", label: this.label("activitySkip") },
        ...extraChoices,
      ],
      context: `activity:${place}`,
      presentation: { category: "job" },
      text:
        wording +
        (activityDeliveryItem({ id: activity.id, place }) !== undefined
          ? `\n\n${fill(this.label("jobReward"), { amount: terms.reward })}`
          : "") +
        (best ? `\n\n${best}` : ""),
      title: speaker,
    };
  }
  /** Plays a place's story card `key` if it is due there now (storyCardDue). */
  private storyCard(place: string, key: string): void {
    if (storyCardDue(this.content, this.state, place)) {
      this.exchange(key);
    }
  }
  /**
   * Whether Talk at a place answers now: its activity, held there, on offer or explaining a
   * missing route; else its story card when one is due.
   */
  private talkOffered(flight: FlightState, place: string): boolean {
    const activity = placeActivity(flight.galaxy, this.current, place);
    if (
      activity &&
      (heldActivity(flight.galaxy, this.state)?.place === place ||
        activity.id === "courierRun" ||
        activityTerms(this.content, this.state, flight, place))
    ) {
      return true;
    }
    return (
      Boolean(this.chapter.dialogue[dialogueKeys[place] ?? place]) &&
      storyCardDue(this.content, this.state, place)
    );
  }
  private courierUnavailableDialogue(): DialogueState {
    return {
      choices: [{ id: "continue", label: this.label("continue") }],
      context: "courierUnavailable",
      text: this.label("activityPipUnavailable"),
      title: this.label(ANDROMEDA_PLACES.pip),
    };
  }
  /**
   * The terms a place's activity would be accepted on now, or null when it makes no offer: the
   * next guide's calf start from the family where it is this flight, a supply run's destination
   * and pay from the known stations, or the activity's own reward.
   */
  /**
   * The places whose activity is offered or active, whose Map chips and edge markers carry the
   * repeat badge (gameplay/quests.md "Repeatable activities"): where Talk would show the offer
   * card now, and the place whose own activity is active. Worked out when a flight starts and
   * again when the galaxy's chapter completes, its task slot changes or Ada learns of a station,
   * never every frame.
   */
  private repeatablePlaces(f: FlightState): ReadonlySet<string> {
    const progress = this.state.progress[f.galaxy];
    const task = this.state.tasks[f.galaxy];
    const key = JSON.stringify([
      chapterComplete(progress),
      task ? [task.kind, task.id, task.kind === "activity" ? task.place : task.station] : null,
      progress.stations.length,
      f.galaxy === 6
        ? PHANTOM_DESTINATIONS.filter((id) => repairSettlementAvailable(progress, id))
        : null,
    ]);
    const cached = this.offeredPlaces.get(f);
    if (cached?.key === key) {
      return cached.places;
    }
    const activity = chapterComplete(progress) ? ACTIVITIES[f.galaxy] : undefined;
    const held = heldActivity(f.galaxy, this.state);
    const places = new Set(
      Object.keys(activity?.places ?? {}).filter(
        (place) =>
          held?.place === place || activityTerms(this.content, this.state, f, place) !== null,
      ),
    );
    this.offeredPlaces.set(f, { key, places });
    return places;
  }
  /** Accepts the offered activity, or refuses while the galaxy's slot is taken. */
  private takeActivity(place: string, courierApproach?: CourierApproach): void {
    const f = this.state.flight;
    if (!f) {
      return;
    }
    const busy = this.state.tasks[f.galaxy];
    if (busy) {
      this.notices.refuse(this.label(busy.kind === "job" ? "jobBusy" : "activityBusy"), "reading");
      return;
    }
    const terms = activityTerms(this.content, this.state, f, place);
    if (!terms) {
      if (courierApproach) {
        this.state.dialogue = this.courierUnavailableDialogue();
      }
      return;
    }
    if (
      !acceptActivity(f.galaxy, this.current, this.state, place, {
        ...terms,
        ...(courierApproach ? { courierApproach } : {}),
      })
    ) {
      return;
    }
    if (terms.start && !courierApproach) {
      this.current.guides = (this.current.guides ?? 0) + 1;
    }
    this.trackAccepted(f);
    if (heldActivity(f.galaxy, this.state)?.id === "threadNeedle") {
      setNeedleActivity(f, true);
      this.talk.authoredCue(
        "needle:firstTimedRun",
        { speaker: "elderLoom", text: NEEDLE_COURSE_COPY.firstTimedRun },
        { relevant: () => courseClock(this.state)?.time === 0 },
      );
    }
    this.state.dialogue = null;
  }
  /**
   * Returns the galaxy's held activity to its start: the guided calf goes back to its start spot
   * and its hunter pack is placed again. Leaving the galaxy (the galaxy map's Earth or Jump), a
   * shield-depletion jump and Drop use it.
   */
  resetActivity(galaxy: GalaxyNumber): void {
    const f = this.state.flight;
    const held = heldActivity(galaxy, this.state);
    if (held?.id === "courierRun") {
      resetCourier(held);
      if (f?.galaxy === galaxy && held.start) {
        positionCourier(this.content, f, held.start);
        clearCourierPatrol(this.content, f);
      }
    }
    if (held?.id === "threadNeedle") {
      held.lit = 0;
      held.cleanRun = true;
      delete held.seconds;
      if (f?.galaxy === galaxy) {
        setNeedleActivity(f, false);
        retireNeedleActivityPatrols(this.content, f);
      }
    }
    if (f?.galaxy === galaxy && held?.id === "guideCalf") {
      delete f.calf;
    }
  }
  /** Drops the held activity, losing its progress. */
  private dropHeldActivity(galaxy: GalaxyNumber): boolean {
    this.resetActivity(galaxy);
    const dropped = dropActivity(galaxy, this.state);
    if (dropped && this.visit?.flight.galaxy === galaxy) {
      this.visit.droppedActivity = true;
    }
    return dropped;
  }
  /** Pays the held activity with the job completion notice and frees the galaxy's slot. */
  private finishActivity(galaxy: GalaxyNumber, reaction?: FlightReaction): void {
    const activity = heldActivity(galaxy, this.state);
    if (!activity) {
      return;
    }
    const reward = completeActivity(galaxy, this.state);
    if (!reward) {
      return;
    }
    this.state.progress[galaxy].activityCompleted = true;
    this.state.economy.stardust += reward;
    this.notifyJobCompletion(galaxy, activity.place, reward);
    this.recordAchievement({ id: activity.id, kind: "activityCompleted" });
    const event =
      reaction ??
      (activity.id === "courierRun"
        ? "andromedaParcel"
        : activity.id === "dockRepairRun"
          ? "phantomRepair"
          : undefined);
    const flight = this.state.flight;
    if (event && flight?.galaxy === galaxy) {
      this.cueFlightReaction(flight, event);
    }
  }
  private sunflowerApproachCue(flight: FlightState, text: string, viaGrowers: boolean): void {
    this.talk.chapterCue(
      { sendsTo: viaGrowers ? "growers" : "workshop", speaker: "astra", text },
      () =>
        this.state.flight === flight &&
        this.state.progress[1].questItem === "parts" &&
        Boolean(this.state.progress[1].sunflowerViaGrowers) === viaGrowers,
    );
  }
  private sunflowerApproachChoice(): void {
    this.exchange("salvager");
    const dialogue = this.state.dialogue;
    if (dialogue && this.current.known.includes("growers")) {
      dialogue.choices = [
        { id: "continue", label: SUNFLOWER_APPROACH_COPY.direct },
        { id: "viaGrowers", label: SUNFLOWER_APPROACH_COPY.growers },
      ];
    }
  }
  private exchange(key: string): void {
    const entry = this.chapter.dialogue[key];
    if (!entry) {
      return;
    }
    this.panel(key, entry.text, entry.speaker, { category: "story" });
    if (entry.action) {
      this.state.dialogue!.choices = [{ id: "continue", label: entry.action }];
    }
    const flight = this.state.flight;
    if (
      flight?.galaxy === 3 &&
      key === "holodiskLeadSong" &&
      this.current.sounder?.phase === "hidden"
    ) {
      this.current.sounder = { phase: "revealed" };
      prepareWhirlpoolDisk(this.bossPlacement, this.whirlpoolPendingPanel, this.current, flight);
    }
  }
  private launch(): void {
    this.pickupFeedback = [];
    const flight = launchFlight(
      {
        bossPlacement: this.bossPlacement,
        content: this.content,
        draw: this.entropy,
        // Only a save that has never launched has drawn no galaxy's map yet.
        firstFlight: Object.values(this.state.progress).every(
          ({ explored, geography }) => (geography?.seed ?? null) === null && !explored,
        ),
        galaxy: this.state.selectedGalaxy,
        loadout: this.state.economy,
        pendingPanel: this.whirlpoolPendingPanel,
        previousSeed: this.previousSeed,
      },
      this.current,
    );
    drawGalaxyGeographies(this.entropy, this.state.progress);
    this.previousSeed = flightEncounterSeed(flight);
    beginArrivalGrace(this.content, flight);
    keepMinedOre(this.current, flight);
    this.state.flight = flight;
    delete this.state.economy.cargo;
    this.state.mode = "space";
    this.state.dialogue = null;
    this.state.docked = null;
    rerollBoards(this.state.selectedGalaxy, this.state);
    for (const id of this.current.known) {
      if (flight.galaxy !== 3 || id !== "holodisk") {
        ensureDestination(this.content, id, this.state.flight);
      }
    }
    this.restoreCourierPosition(flight, true);
    prepareSunflowerBoss(this.bossPlacement, this.current, flight);
    if (this.state.flight) {
      ensureWhaleDebris(this.content, this.state, this.state.flight);
    }
    const station = returnStationSite(flight, this.current);
    if (station) {
      startAtStation(this.content, station, flight);
    }
    this.beginConversations();
    const context = this.chapterContext();
    if (context) {
      chapterRuntime(context.flight.galaxy)?.init?.(context);
      clearNeedleEnemies(context.flight);
      ensureNeedleDebris(this.content, context.flight);
      syncFlightRegion(this.content, context.flight);
    }
    materializeGeneratedHostileStations(this.content, this.current, flight);
    meetFirstView(this.content, flight);
    // Keep seeded launch placement on the original basis, then turn Ada for first presentation.
    flight.facing = rotate((START_SHIP_HEADING * 2 * Math.PI) / SHIP_HEADINGS, { x: 1, y: 0 });
    this.resumeTrack(flight);
    this.reopenInteraction();
  }
  /**
   * Adds the path Ada flew this step to the galaxy's explored record, which the Map reveals. A
   * Travel or jump moves her without flying, so it adds nothing (gameplay/rules.md "Pause"). The
   * mapped share is measured only as the record or the radar's reveal grows.
   */
  private explore(f: FlightState, from: Vec): boolean {
    const delta = worldDelta(flightWorldContext(f), from, f.player);
    if (Math.hypot(delta.x, delta.y) <= FLOWN_STEP) {
      const to = { x: from.x + delta.x, y: from.y + delta.y };
      this.current.explored = recordFlownPath(this.current.explored, from, to);
    }
    const { explored } = this.current;
    const { places } = radarRanges(f.levels.radar);
    if (explored === this.mappedAt?.explored && places === this.mappedAt.places) {
      return false;
    }
    this.mappedAt = { explored, places };
    return recordMappedCoverage(places, this.state.achievements, f.galaxy, explored);
  }
  /** Whether a cheat has anything left to grant (docs/design/cheats.md "Cheats"). */
  cheatAvailable(id: CheatId): boolean {
    if (id === "unlockAllGalaxies") {
      return GALAXY_NUMBERS.some((galaxy) => !this.state.unlocked.includes(galaxy));
    }
    this.pullLoadout();
    return economyCheatAvailable(id, this.state.economy, this.dockedServices.shopPosition);
  }
  /**
   * Applies a cheat to the current play, in flight or not; false when it has nothing left to
   * grant. It acts on the real save like normal play.
   */
  cheat(id: CheatId): boolean {
    const held = this.heldFlight;
    if (held) {
      // On Start, a flight held for Continue carries the loadout and ore the cheat changes.
      const { dialogue, docked, flight, mode, notice } = this.state;
      Object.assign(this.state, held);
      this.heldFlight = null;
      try {
        return this.cheat(id);
      } finally {
        const state = this.state;
        this.heldFlight = {
          dialogue: state.dialogue,
          docked: state.docked,
          flight: state.flight,
          mode: state.mode,
          notice: state.notice,
        };
        Object.assign(this.state, { dialogue, docked, flight, mode, notice });
      }
    }
    if (!this.cheatAvailable(id)) {
      return false;
    }
    if (id === "unlockAllGalaxies") {
      this.unlock(GALAXY_NUMBERS.filter((galaxy) => !this.state.unlocked.includes(galaxy)));
      return true;
    }
    applyEconomyCheat(id, this.state, this.dockedServices.shopPosition);
    this.pushLoadout();
    return true;
  }
  /** Jumps to an unlocked galaxy's flight. */
  startGalaxy(id: GalaxyNumber): void {
    this.dropStrandedInteraction();
    if (this.suspendedInteraction && this.suspendedInteraction.galaxy !== id) {
      return;
    }
    if (!this.state.unlocked.includes(id) || this.state.mode === "space") {
      return;
    }
    this.depletionContinuation = false;
    this.changedReplayFrom = undefined;
    this.state.selectedGalaxy = id;
    if (this.state.newGalaxies?.includes(id)) {
      // Ada flew there from the galaxy map in flight, so no boarding has it left to show.
      delete this.state.newGalaxies;
    }
    this.state.started = true;
    this.startShown = false;
    this.story = null;
    this.closeSelection();
    this.launch();
  }
  private home(forced: boolean): void {
    if (!forced && this.inDanger) {
      this.notices.refuseAs("danger");
      return;
    }
    this.endFlight(forced ? "lose" : "keep");
    this.beginVisit();
  }
  /**
   * Ends the flight for Earth, Jump or the shield-failure jump (rules.md "What each event
   * keeps"): the held job keeps its carried item and the story its item. Undeposited ore stays
   * aboard for the next flight after voluntary travel and is lost on shield failure. Pickups
   * go with the flight, a towed craft returns to where it was stranded, a guided calf and Pip
   * return to their starts with the activity still held, and a scene still due its line replays
   * at the hub next time. An in-flight notice ends with its flight.
   */
  private endFlight(cargo: "keep" | "lose" = "keep"): void {
    this.rescueHandoffs = [];
    this.pickupFeedback = [];
    this.queuedNeedleTalk = false;
    this.closeGalaxyMapInFlight();
    dropAllyVisit(this.state);
    const flight = this.state.flight;
    if (flight) {
      this.current.leftAt = { x: flight.player.x, y: flight.player.y };
      if (flight.track && flight.track.kind !== "story") {
        this.current.leftTrack = flight.track;
      } else {
        delete this.current.leftTrack;
      }
      const boss = this.current.capitalBoss;
      if ((flight.galaxy === 1 || flight.galaxy === 4) && boss?.phase === "active") {
        const identity = flight.galaxy === 4 ? NEEDLE_CADENCE : SUNFLOWER_CAPITAL_BOSS;
        const leaving = leavingFormation(this.content, flight, identity.id);
        if (leaving) {
          this.current.capitalBoss = { ...boss, ...leaving, phase: "away" };
        }
      }
      if (flight.galaxy === 3 && this.current.sounder?.phase === "active") {
        const leaving = leavingFormation(this.content, flight, WHIRLPOOL_CAPITAL_BOSS.id);
        this.current.sounder = leaving
          ? { actors: [leaving.actor, ...leaving.escorts], phase: "away" }
          : { phase: "revealed" };
      }
      const redact = this.current.redact;
      if (flight.galaxy === 5 && redact?.phase === "active") {
        const leaving = leavingFormation(this.content, flight, ANDROMEDA_REDACT.id);
        if (leaving) {
          this.current.redact = { ...redact, ...leaving, phase: "away" };
        }
      }
      const claim = this.current.claim;
      if (flight.galaxy === 2 && claim?.phase === "active") {
        const leaving = leavingFormation(this.content, flight, CARTWHEEL_CLAIM.id);
        if (leaving) {
          this.current.claim = { ...claim, ...leaving, phase: "away" };
        }
      }
      this.pullCargo(cargo);
    }
    this.resetActivity(this.state.selectedGalaxy);
    // A story scene still due its line replays at the hub on the next flight.
    const scene = this.state.flight?.storyScene;
    if (scene?.lineDue) {
      this.current.replayScene = scene.id;
    }
    this.pullLoadout();
    if (this.state.flight) {
      this.previousSeed = flightEncounterSeed(this.state.flight);
      this.current.geography ??= {
        seed: this.state.flight.seed,
        sitePolicy: "legacy-fixed",
        version: 1,
      };
    }
    this.talk.endFlight();
    this.state.mode = "home";
    this.state.flight = null;
    this.state.dialogue = null;
    this.state.docked = null;
    this.state.notice = "";
  }
  returnHome(): void {
    if (this.state.dialogue) {
      return;
    }
    if (!this.inDanger && this.reopenInteraction()) {
      return;
    }
    this.home(false);
  }
  /**
   * Back to title: the start screen, where Continue resumes. From flight it first ends the flight
   * with its exact flight held, even in danger. Story pages retain their cursor and questions.
   */
  backToTitle(): void {
    if (this.screen === "start") {
      return;
    }
    const position = this.story ?? this.boardedFrom;
    if (position) {
      this.heldStory = { position, slept: this.slept };
    }
    if (this.state.mode === "space" && this.state.flight) {
      this.closeGalaxyMapInFlight();
      this.holdFlight();
    } else if (!position) {
      return;
    }
    this.story = null;
    this.choosingReplay = false;
    this.closeSelection();
    this.startShown = true;
  }
  private mapTravel(id: string) {
    const flight = this.state.flight;
    if (!flight || this.state.mode !== "space" || this.state.dialogue || this.state.docked) {
      return null;
    }
    const station = travelStationSite(flight, this.state.progress[flight.galaxy], id);
    if (!station) {
      return null;
    }
    const { reason } = travelState(this.inDanger, this.towing, this.carrying, {
      tooClose: mapTravelTooClose(flightWorldContext(flight), flight.player, station),
      travel: true,
    });
    return { flight, reason };
  }
  /**
   * The local map's refused Travel here press: Astra answers danger, a tow or a carried delivery;
   * a place too close keeps its notice.
   */
  refuseMapTravel(id: string): void {
    const reason = this.mapTravel(id)?.reason;
    if (reason) {
      this.refuseTravel(reason);
    }
  }
  private refuseTravel(reason: NonNullable<ReturnType<typeof travelState>["reason"]>): void {
    if (reason === "nearby") {
      this.notices.refuse(this.label("travelTooClose"));
    } else {
      this.notices.refuseAs(reason);
    }
  }
  canTeleport(id: string): boolean {
    const travel = this.mapTravel(id);
    return (
      travel !== null && travel.reason === null && canAffordMapJump(this.state.economy.stardust)
    );
  }
  teleport(id: string): boolean {
    const travel = this.mapTravel(id);
    if (!travel) {
      return false;
    }
    const { flight, reason } = travel;
    if (reason !== null) {
      this.refuseTravel(reason);
      return false;
    }
    const economy = this.state.economy;
    if (!canAffordMapJump(economy.stardust)) {
      return false;
    }
    ensureStation(this.content, id, flight);
    if (!teleportFlight(this.content, id, flight)) {
      return false;
    }
    economy.stardust -= MAP_JUMP_COST;
    dropAllyVisit(this.state);
    this.dropStrandedInteraction();
    // Travel ends a guide's follow: the calf waits where it is.
    if (flight.calf) {
      flight.calf.following = false;
    }
    if (flight.friend?.follower) {
      flight.friend.follower.following = false;
    }
    return true;
  }
  /**
   * Shield depletion quantum jumps Ada home and ends the flight. Its open-space enemies,
   * pickups and all undeposited ore are lost.
   * Weapons, levels, Stardust, purchases, accepted quests and story progress stay. She lands at
   * night and sleeps while Astra recharges overnight. The jump-home line shows on its page only,
   * never as a notice carried into the next flight.
   */
  private jumpHome(): void {
    if (!this.state.flight) {
      return;
    }
    const oreLost = this.state.flight.cargo > 0;
    this.recordAchievement({ kind: "emergencyReturn" });
    this.home(true);
    const line = this.label("jumpHome");
    const page = oreLost ? `${line}\n${this.label("jumpHomeOreLost")}` : line;
    this.depletionContinuation = true;
    const scene = jumpHomeScene(page, this.label("morningRecharge"));
    this.emergencyReferences.set(scene, {
      id: scene.id,
      ...(oreLost ? { variant: "oreLost" as const } : {}),
    });
    this.showScene(scene);
  }
  private complete(): void {
    const flight = this.state.flight;
    if (flight && !this.current.questComplete) {
      this.completionCues.push({ cue: { kind: "quest" }, flight });
    }
    this.current.questComplete = true;
    if (this.current.holodisk) {
      this.notices.notify(this.label("chapterComplete"), "reading");
    }
  }
  /** Recheck prior deposits when the visitor card and any earlier scene have cleared. */
  private startCartwheelApproachIfDue(flight: FlightState): void {
    if (flight.galaxy !== 2) {
      return;
    }
    const progress = this.current;
    if (
      progress.stage !== 4 ||
      progress.questComplete ||
      progress.deposited < this.content.tuning.miningMilestones[2] ||
      dueCaptain(2, progress) ||
      this.state.dialogue ||
      this.suspendedInteraction ||
      flight.storyScene?.lineDue ||
      progress.replayScene
    ) {
      return;
    }
    this.beginCartwheelFinalApproach(flight);
  }
  /** Once a flight, at the hub, while only the carrier is left before the approach together. */
  private cueCarrierReminder(flight: FlightState): void {
    const hub = () =>
      flight.objects.find(({ id, kind }) => kind === "destination" && id === HUB_STATION);
    const due = () => {
      const at = hub();
      return (
        this.state.flight === flight &&
        !this.state.docked &&
        onlyCarrierLeft(this.content, this.state.progress[2]) &&
        at !== undefined &&
        worldDistance(flightWorldContext(flight), at, flight.player) <= APPROACH_RADIUS
      );
    };
    if (flight.galaxy !== 2 || this.carrierReminded.has(flight) || !due()) {
      return;
    }
    this.talk.poiArrival("carrierReminder", CARRIER_REMINDER, {
      chapterArrival: true,
      onFirstShowing: () => {
        this.carrierReminded.add(flight);
      },
      ready: () => this.approachSpeechFits(flight),
      relevant: due,
    });
  }
  private beginCartwheelFinalApproach(flight: FlightState): void {
    this.current.stage = 5;
    flight.storyScene = startCartwheelApproach(flight.time);
    this.clearRemovedTracking(flight);
    this.complete();
  }
  /**
   * Once a galaxy's holodisk, space quest and home resolution are done, unlocks the next position
   * on the route (unlockedBy).
   */
  private unlockNext(galaxy: GalaxyNumber = this.state.selectedGalaxy): void {
    const p = this.state.progress[galaxy];
    if (!p.holodisk || !p.questComplete || !p.resolved) {
      return;
    }
    const fresh = unlockedBy(galaxy).filter((id) => !this.state.unlocked.includes(id));
    if (fresh.length === 0) {
      return;
    }
    this.unlock(fresh);
    this.state.announceGalaxy = true;
  }
  /** Opens galaxies, which the galaxy map flies to at the next boarding. */
  private unlock(fresh: readonly GalaxyNumber[]): void {
    this.state.unlocked.push(...fresh);
    this.state.newGalaxies = [...(this.state.newGalaxies ?? []), ...fresh];
  }
  private takeHolodisk(): boolean {
    const p = this.current;
    if (p.holodisk) {
      return false;
    }
    p.holodisk = true;
    const f = this.state.flight;
    if (f?.galaxy === 4) {
      p.needleMemoryRead = false;
    }
    if (f) {
      this.markerRegistry.forget({ store: this.markerStore(f) }, "holodisk");
      f.objects = f.objects.filter(
        (object) => !(object.kind === "destination" && object.id === "holodisk"),
      );
    }
    this.unlockNext();
    if (p.questComplete) {
      this.notices.notify(this.label("chapterComplete"), "reading");
    }
    return true;
  }
  private recoverHolodisk(): void {
    if (this.takeHolodisk()) {
      this.holodiskMoment();
    }
  }
  /** Counts defeats toward the lifetime total and Quick Work. */
  private countDefeats(flight: FlightState, count: number): void {
    const { achievements } = this.state;
    recordCombatDefeats(achievements, count);
    if (!achievements.quickWork && quickDefeats(flight, count)) {
      this.recordAchievement({ feat: "quickWork", kind: "featEarned" });
    }
  }
  private resolvePhantomSurrender(context: ChapterContext): void {
    if (!settlePhantomSurrender(context)) {
      return;
    }
    if (this.takeHolodisk()) {
      this.state.economy.stardust += PHANTOM_TUNING.salvageStardust;
    }
    this.complete();
    this.countDefeats(context.flight, 1);
    this.achievementCelebrations.sync();
  }

  /** However the map and docks talk ends, Archie then flies the flagship away for good. */
  private endPhantomTalk(progress: PhantomProgress): void {
    progress.aftermathComplete = true;
    delete progress.surrenderAftermathDue;
    if (this.state.flight) {
      leavePhantom(this.state.flight);
    }
    this.state.dialogue = null;
    this.achievementCelebrations.sync();
  }

  /**
   * A resumed flight in Phantom keeps the flagship only while its talks are still to end, which a
   * save from the holodisk moment on may record only in its open dialogue.
   */
  private resumePhantomTalks(flight: FlightState): void {
    const { dialogue } = this.state;
    const { phantom } = this.current;
    if (!archieGone(this.current)) {
      return;
    }
    if (
      phantom?.flagshipKnown &&
      !phantom.aftermathComplete &&
      (dialogue?.context === HOLODISK_MOMENT || dialogue?.context === "phantom.aftermath")
    ) {
      phantom.surrenderAftermathDue = true;
      return;
    }
    clearDepartedFlagship(this.content, flight);
  }

  private phantomAfterDiskDue(): boolean {
    return this.state.selectedGalaxy === 6 && this.current.holodisk && this.current.questComplete;
  }

  private showPhantomAftermath(): void {
    const copy = INTERACTION_COPY["6.phantom.aftermath"];
    if (copy) {
      this.panel("phantom.aftermath", copy.lines[0]!.text, copy.party);
    }
  }

  private pickUpWhirlpoolDisk(flight: FlightState): void {
    const disk = this.floatingHolodisk(flight);
    if (!disk || !this.takeHolodisk()) {
      return;
    }
    this.flightEvents.push({ id: disk.id, type: "collected", x: disk.x, y: disk.y });
    this.holodiskMoment();
  }
  /**
   * The holodisk moment's story pages over the paused flight. Its dialogue marker holds the
   * flight and keeps the moment in the save, so a reload shows it again from its first page.
   */
  private holodiskMoment(): void {
    const { holodisk } = this.content.premise;
    this.state.dialogue = { choices: [], context: HOLODISK_MOMENT, text: "", title: "" };
    const held = holodisksHeld(this.state.progress);
    this.showScene(
      holodiskScene(holodiskInsertion(held, holodisk), holodisk.memories[held - 1] ?? ""),
    );
  }

  /** Advances flight and reports whether the simulation took health from Ada's shield. */
  step(
    dt: number,
    input: FlightInput,
    openQuestDetails?: (details: ContextQuestDetails) => void,
    desktopDialogue = false,
    achievementCovered = false,
  ): boolean {
    this.achievementCovered = achievementCovered;
    this.flightEvents = [];
    const f = this.state.flight;
    if (
      !f ||
      this.state.mode !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      !isPositive(dt)
    ) {
      return false;
    }
    this.settleVisit(f);
    this.dropStrandedInteraction();
    if (input.use && this.suspendedInteraction) {
      // Reopening the card is a Use action that opens it, which danger refuses.
      if (this.inDanger) {
        this.refuseUse("danger");
      } else {
        this.reopenInteraction();
      }
      return false;
    }
    if (!this.questSteps.has(f)) {
      this.followQuestSteps();
    }
    const noticeAtStart = this.notices.noticeClock;
    const runtime = chapterRuntime(f.galaxy);
    const context = runtime && this.chapterContext();
    if (context) {
      setNeedleActivity(f, heldActivity(f.galaxy, this.state)?.id === "threadNeedle");
      runtime?.beforeStep?.(context, dt);
    }
    const previousChapterPosition = runtime?.afterStep ? { ...f.player } : undefined;
    if (this.state.flight) {
      ensureRequiredApproaches(this.content, this.state, this.state.flight);
    }
    this.giveRivetGift(f);
    prepareSunflowerBoss(this.bossPlacement, this.current, f);
    prepareCartwheelClaim(this.bossPlacement, this.current, f);
    prepareWhirlpoolDisk(this.bossPlacement, this.whirlpoolPendingPanel, this.current, f);
    const sounderFighting =
      f.galaxy === 3 &&
      this.current.sounder?.phase === "active" &&
      capitalBossActor(f, WHIRLPOOL_CAPITAL_BOSS.id)?.enemy?.archetype === "capital";

    const previousFreshDistance = f.freshDistance;
    const flownFrom = { ...f.player };
    const travel: ExplorationTravel = {};
    const world = flightWorldContext(f);
    const grid = periodicWorldGrid(world, this.content.tuning.chunkSize);
    const cellOf = (point: Vec) => worldCellKey(grid, worldCellAt(grid, point));
    const pacingActive = f.topology && this.current.geography?.seed === f.seed;
    const flightTimeBeforeStep = f.time;
    const admitEnemy = chapterEnemyAdmission(input, f, this.current);
    const pointsOfInterest = drawnPointsOfInterest(this.scannableSites(f));
    const combatInput = {
      ...input,
      bossPursuit: (flight: FlightState) => bossPursuit(flight, this.current),
      pointsOfInterest,
      ...(f.galaxy === 2 && this.current.known.includes(HUB_STATION)
        ? { cartwheelHubKnown: true }
        : {}),
    };
    offerEncounterRandom(f, this.encounterDraw);
    noteGalaxyCleared(this.current.resolved, f);
    const armed =
      f.weapon === "laser"
        ? null
        : { ammo: f.ammo[f.weapon], low: lowAmmo(f.weapon, f), weapon: f.weapon };
    const shieldBeforeStep = f.shield;
    const events = stepFlight(
      this.content,
      dt,
      admitEnemy ? { ...combatInput, admitEnemy } : combatInput,
      f,
      pacingActive ? explorationPacer(this.state, f, travel, cellOf) : undefined,
    );
    // Capture damage before a pickup can add shield health or depletion can end the flight.
    const shieldLost = f.shield < shieldBeforeStep;
    if (this.state.stationRestock) {
      advanceStationRestock(this.state.stationRestock, f.time - flightTimeBeforeStep);
    }
    const { attempt, nearRoute } = travel;
    if (nearRoute && attempt && cellOf(f.player) === attempt.cell) {
      const inRegion = (point: Vec) => nearRoute(point) === (attempt.region === "near");
      if (inRegion(f.player)) {
        admitExplorationSite(this.explorationOffers, f, inRegion, attempt);
      }
    }
    this.carryStoryPickups(dt, f);
    const finishedMap = this.explore(f, flownFrom);
    this.flightEvents = events;
    this.pullLoadout();
    const outcomes = this.applyFlightEvents(f, events, context, sounderFighting, finishedMap);
    if (!outcomes) {
      return shieldLost;
    }
    const { mapped, poiConfirmations, stationsDiscovered } = outcomes;
    // However the hub became known, it is one of Cartwheel's discovered stations.
    if (recordHubStation(this.current, f)) {
      stationsDiscovered.push(HUB_STATION);
    }
    this.stepJob(f);
    this.stepFriendStory(dt, f);
    this.stepCalf(dt, f);
    this.advanceCourier(f, f.time - flightTimeBeforeStep);
    this.stepChapter(f, runtime, context, dt, previousChapterPosition, events);
    materializeGeneratedHostileStations(this.content, this.current, f);
    this.cueMarlo(f);
    // A completed hop must be observed before clearing its location as untargetable.
    this.followQuestSteps();
    this.clearRemovedTracking(f);
    const jobMoments = this.jobMoments;
    this.jobMoments = [];
    const chartedForSale = this.chartedForSale;
    this.chartedForSale = false;
    const near = (range: number) => (object: { x: number; y: number }) =>
      Math.hypot(object.x - f.player.x, object.y - f.player.y) <= range;
    const held = this.notices.noticeShowing ? this.notices.noticeRank : null;
    const foreground = this.notices.foregroundNoticeShowing ? held : null;
    // Count the step only for a notice that was already present and is still uncovered.
    const clock = this.notices.noticeClock;
    if (
      held &&
      clock === noticeAtStart &&
      !this.notices.noticeCovered &&
      this.screen === "space" &&
      !this.talk.showsOver(held)
    ) {
      clock.elapsedMs += dt * 1000;
      if (clock.elapsedMs >= clock.holdMs + clock.fadeMs - 1e-6) {
        this.dismissNotice();
      }
    }
    // An object loaded now is read at the next projection, even one it has unloaded by then.
    const sensing = this.targetSensing.get(f);
    if (sensing) {
      for (const { id } of f.objects) {
        sensing.loaded.add(id);
      }
    }
    const { approach, unknownPoi } = this.sensePoints(f);
    this.cueGrowersApproach(f);
    this.cueSettlerGreetings(f);
    this.cueMarkedPoiArrivals(f);
    this.cueContextualFlight(f, flownFrom, events, f.time - flightTimeBeforeStep);
    if (f.galaxy === 1 || f.galaxy === 3) {
      this.cueCapitalBoss(f.galaxy);
    }
    stepAllyVisits(this.allyVisitHost(f), f.time - flightTimeBeforeStep, f);
    if (f.galaxy === 2) {
      this.cueCapitalBoss(2);
      this.stepClaimAllies(f.time - flightTimeBeforeStep, f);
      stepCartwheelApproach(f);
      stepStoryCraft(this.current, f.time - flightTimeBeforeStep, f);
      const scene = f.storyScene;
      const blocked = CARTWHEEL_STORY_SHIPS.scenes.blocked;
      if (
        scene?.id === "blocked" &&
        scene.lineDue &&
        !this.suspendedInteraction &&
        f.time >= scene.at + blocked.duration
      ) {
        const reaction = this.chapter.dialogue[blocked.line];
        if (reaction) {
          this.talk.authoredCue(
            "chapter:cartwheel:firstDeposit",
            { speaker: "ada", text: reaction.text },
            {
              onFirstShowing: () => {
                scene.lineDue = false;
              },
              relevant: () =>
                this.state.flight === f && f.storyScene === scene && !this.state.docked,
            },
          );
        }
      }
    }
    const achievementPresentationCovered = this.achievementPresentationCovered;
    if (!achievementPresentationCovered) {
      this.achievementCelebrations.offer(this.talk);
    }
    const view = {
      height: input.viewportHeight ?? SCREEN.height,
      width: input.viewportWidth ?? SCREEN.width,
    };
    this.playView = view;
    this.offerStoryLead(f);
    this.offerSearchGuidance(f);
    this.offerLowAmmoGuidance(f, armed);
    const ship = shipTuning(ECONOMY, this.content, f.levels);
    this.offerShieldOreGuidance(ship, events, f);
    if (!this.offerLeavingLines(f)) {
      this.offerTaskGuidance(f);
    }
    this.offerChartSaleReminder(f, f.time - flightTimeBeforeStep);
    this.cueGoHome(f);
    const heavyInSight = (archetype: "capital" | "frigate", object: SpaceObject) =>
      liveHeavy(archetype, object) &&
      enemyInSight(view, f, this.markerStore(f).get(object.id) === "identified", object);
    this.talk.step(dt, foreground, {
      achievementCovered: achievementPresentationCovered,
      aimed: Math.hypot(input.aim.x, input.aim.y) > 0,
      capitalInSight: f.objects.some(
        (object) => object.id !== NAMED_CAPITAL_IDS[f.galaxy] && heavyInSight("capital", object),
      ),
      chartedForSale,
      collectedStardust: events.some((event) => event.type === "stardust"),
      desktopDialogue,
      docked: this.hasDocked,
      dronesNear: dronesNear(f),
      encounters: encounterCues(f),
      flownFrom,
      frigatesInSight: f.objects
        .filter((object) => heavyInSight("frigate", object))
        .map(({ id }) => ({
          id,
          live: () =>
            this.state.flight === f &&
            f.objects.some((object) => object.id === id && heavyInSight("frigate", object)),
        })),
      guardCues: events.flatMap((event) =>
        event.type === "guardCue"
          ? [{ destination: event.id, pick: randomStream(f.seed, `guard-line:${event.id}`)() }]
          : [],
      ),
      heavyDisabled: events.some(
        (event) =>
          event.type === "enemyDisabled" &&
          event.id !== SUNFLOWER_CAPITAL_BOSS.id &&
          event.id !== WHIRLPOOL_CAPITAL_BOSS.id &&
          event.id !== PHANTOM_FLAGSHIP &&
          event.id !== NEEDLE_CADENCE.id &&
          event.id !== ANDROMEDA_REDACT.id &&
          event.id !== CARTWHEEL_CLAIM.id,
      ),
      holodisks: holodisksHeld(this.state.progress),
      inCurrent: worldInCurrent(flightWorldContext(f), f.galaxy, 0, f.player),
      inDanger: this.inDanger,
      jobMoments,
      moved: Math.hypot(input.move.x, input.move.y) > 0,
      // The hub counts as a station for returns, but its mapping is a new place's.
      newStation: stationsDiscovered.some((id) => id !== HUB_STATION),
      newlyMapped: mapped,
      pennyPoints: unknownPoi,
      pennyTargetInRange: (id) => {
        if (this.state.flight !== f) {
          return false;
        }
        const point = this.markerPoint(f, id);
        return (
          point !== null &&
          (id !== "holodisk" || this.holodiskWaypoint) &&
          worldDistance(flightWorldContext(f), f.player, point) <=
            radarRanges(f.levels.radar).places
        );
      },
      position: f.player,
      ...(approach ? { poiApproach: approach } : {}),
      poiAmbient: () => {
        if (
          this.state.flight !== f ||
          this.screen !== "space" ||
          this.state.dialogue ||
          this.state.docked ||
          this.hubSceneCoversFlightDialogue
        ) {
          return undefined;
        }
        const second = ambientSecondThread(f.galaxy, this.state.progress[f.galaxy]);
        return second === undefined ? undefined : poiAmbientLine(f.galaxy, second);
      },
      poiConfirmations: poiConfirmations.flatMap((confirmation) => {
        const covered = this.poiVisitConfirmation(f, confirmation);
        return covered ? [covered] : [];
      }),
      poiVisit: (id) => this.poiVisitPresentation(f, id),
      ...(f.galaxy === 6
        ? {
            quietFlightQuip: () => {
              const progress = this.current;
              return (
                this.flightQuipAllowed(f) &&
                progress.questComplete &&
                progress.holodisk &&
                progress.phantom?.aftermathComplete === true
              );
            },
          }
        : {}),
      shieldFraction: ship.shieldMax > 0 ? f.shield / ship.shieldMax : 1,
      stardustInSight: f.objects.some(
        (object) => carriesStardust(object) && near(CONVERSATION_TUNING.stardustSightRange)(object),
      ),
      stationsDiscovered,
      stationsNear: stationsInRange(f)
        .filter(({ id }) => this.current.stations.includes(id))
        .map(({ id }) => id),
      world: flightWorldContext(f),
    });
    this.startCartwheelApproachIfDue(f);
    this.cueCarrierReminder(f);
    this.flushNeedleTalk();
    this.stepStoryCalls(dt, f);
    this.cueFriendStory(f);
    const sensed = this.talk.takeSensed();
    const prefix = `penny:${f.galaxy}:`;
    for (const instance of sensed) {
      if (instance.startsWith(prefix)) {
        const id = instance.slice(prefix.length);
        if (this.markerPoint(f, id) && this.markerStore(f).get(id) !== "identified") {
          this.markerStore(f).set(id, "sensed");
        }
      }
    }
    this.achievementCelebrations.sync();
    if (this.suspendedInteraction) {
      return shieldLost;
    }
    if (runtime) {
      if (input.use && !this.state.dialogue) {
        this.interact(openQuestDetails);
      }
      return shieldLost;
    }
    if (passSunflowerWaypoint(this.content, this.current, f)) {
      this.sunflowerApproachCue(f, SUNFLOWER_APPROACH_COPY.growersPassed, false);
    }
    advanceRequiredRoute(
      this.content,
      (flight) => this.revealedPlaces(flight),
      this.state,
      previousFreshDistance,
      f,
    );
    if (input.use) {
      this.interact(openQuestDetails);
    }
    return shieldLost;
  }
  /**
   * Applies one step's flight events to the campaign and returns what they mapped and discovered.
   * Null when the shield depleted, which has ended the flight.
   */
  private applyFlightEvents(
    f: FlightState,
    events: FlightEvent[],
    context: PhantomContext | undefined,
    sounderFighting: boolean,
    finishedMap: boolean,
  ): FlightEventOutcomes | null {
    const mapped: string[] = this.scannedLandmarks.splice(0);
    const stationsDiscovered: string[] = [];
    const poiConfirmations: PoiConfirmation[] = mapped.map((id) => ({
      cue: { id, kind: "storyPlace" },
    }));
    // Apply durable outcomes from the entire physics step before a depletion can end the flight.
    let defeated: Set<string> | undefined;
    let oreCollected = 0;
    for (const event of events) {
      if (event.type === "enemyDestroyed") {
        (defeated ??= new Set()).add(event.id);
      } else if (event.type === "collected") {
        oreCollected += event.ore ?? 0;
      }
    }
    recordMinedOre(
      f,
      events.flatMap((event) => (event.type === "asteroidDestroyed" ? [event.id] : [])),
    );
    if (oreCollected > 0) {
      this.recordAchievement({ amount: oreCollected, kind: "oreCollected" });
    }
    if (defeated) {
      this.countDefeats(f, defeated.size);
    }
    if (events.some((event) => beatsBoss(f.galaxy, event))) {
      delete this.current.bossLosses;
    }
    const hunt = this.held;
    if (hunt && huntsShip(hunt.type) && bountyDestroyed(f, hunt)) {
      this.finishJob(f);
    }
    for (const outcome of capitalOutcomes(this.current, f, events, sounderFighting)) {
      switch (outcome.kind) {
        case "phantomSurrendered":
          if (context) {
            this.resolvePhantomSurrender(context);
          }
          break;
        case "sounder":
          this.resolveSounder(f, outcome.outcome);
          break;
        case "sunflower":
          this.resolveSunflowerBoss(f, "defeated");
          break;
        case "sunflowerCacheClaimed": {
          const boss = this.current.capitalBoss;
          if (boss?.phase === "resolved") {
            boss.cacheClaimed = true;
            if (this.pointTracked(f, SUNFLOWER_CAPITAL_BOSS.routeId)) {
              delete f.track;
            }
          }
          break;
        }
        case "needle":
          this.resolveNeedleBoss("defeated");
          break;
        case "redact":
          this.resolveRedact(f, "defeated");
          break;
        case "claim":
          this.resolveCartwheelClaim(f, "defeated");
          break;
      }
    }
    identifyBlockades(
      this.markerStore(f),
      this.content.tuning.talkRange,
      this.state.progress[6].phantom?.broken ?? [],
      f,
    );
    for (const event of events) {
      if (
        event.type === "lanceTell" &&
        !this.state.seenConversations.includes(FIRST_LANCE_CUE.id)
      ) {
        const { beam } = event;
        markTaughtLance(beam);
        this.talk.encounterCue(FIRST_LANCE_CUE.id, FIRST_LANCE_CUE.line, () => {
          const ship = f.objects.find((object) => object.id === beam.ownerId);
          return this.state.flight === f && (ship?.hp ?? 0) > 0 && !ship?.enemy?.disabled;
        });
      }
      if (event.type === "bossWaveLaunched") {
        const { waveLine } = BOSS_ESCORTS.get(event.id)!;
        this.talk.bossWaveCue(`${event.id}:wave:${event.wave}`, waveLine, () => {
          const boss = capitalBossActor(f, event.id);
          return this.state.flight === f && (boss?.hp ?? 0) > 0 && !boss?.enemy?.disabled;
        });
      }
      if (event.type === "cartwheelPatrolWarning") {
        this.talk.chapterCue({
          speaker: "astra",
          text: "Patrol ahead. Use the rocks for cover or take the marked route around.",
        });
      }
      if (event.type === "guardCue") {
        identifyRouteGuards(this.markerStore(f), f, event.id);
      }
      if (
        event.type === "enemyDestroyed" ||
        event.type === "collected" ||
        event.type === "debrisCleared" ||
        event.type === "asteroidDestroyed"
      ) {
        this.markerRegistry.forget({ store: this.markerStore(f) }, event.id);
      }
      if (event.type === "hostileStationDefeated") {
        this.recordAchievement({ id: event.id, kind: "hostileStationDefeated" });
      }
      if (event.type === "featEarned") {
        this.recordAchievement({ feat: event.feat, kind: "featEarned" });
      }
      if (event.type === "shieldRecoveredFromCritical") {
        this.recordAchievement({ kind: "shieldRecoveredFromCritical" });
      }
      if (event.type === "depleted") {
        if (finishedMap || defeated) {
          this.achievementCelebrations.sync();
        }
        if (bossBattle(f)) {
          this.current.bossLosses = (this.current.bossLosses ?? 0) + 1;
        }
        this.jumpHome();
        return null;
      }
      if (event.type === "stardust") {
        this.state.economy.stardust += event.amount;
      }
      if (event.type === "outOfAmmo") {
        this.notices.notify(
          fill(this.label("outOfAmmo"), { weapon: weaponName(this.content.labels, event.weapon) }),
        );
      }
      if (event.type === "stationDiscovered" && !this.current.stations.includes(event.id)) {
        this.current.stations.push(event.id);
        stationsDiscovered.push(event.id);
        const station = worldStationById(flightStationContext(f), ECONOMY, f.galaxy, event.id);
        if (station) {
          poiConfirmations.push({
            cue: { id: event.id, kind: "station" },
            relevant: this.poiNearby(f, station),
          });
        }
      }
      if (event.type === "enemyDestroyed") {
        this.current.destroyedEnemies++;
      }
      if (event.type === "upgradeCollected") {
        this.collectUpgrade(event.id, f);
      }
      if (event.type === "ammoCollected") {
        this.collectAmmoPack(event.id, f);
      }
      // Touching the guarded holodisk recovers it, like a pickup; it never becomes a travel
      // destination.
      if (event.type === "discovered" && event.id === "holodisk" && f.galaxy === 3) {
        if (this.holodiskWaypoint && this.holodiskTouched(f)) {
          this.pickUpWhirlpoolDisk(f);
        }
        continue;
      }
      if (
        event.type === "discovered" &&
        !this.current.known.includes(event.id) &&
        !(f.galaxy === 5 && lostShipHeld(this.current, event.id))
      ) {
        this.current.known.push(event.id);
        this.current.discoveries++;
        const confirmed = discoveryConfirmation(this.current, f, event.id);
        if (confirmed) {
          const { place, role } = confirmed;
          mapped.push(event.id);
          poiConfirmations.push({
            cue: { id: event.id, kind: "storyPlace", ...(role ? { role } : {}) },
            ...(place ? { relevant: this.poiNearby(f, place) } : {}),
          });
        }
      }
      if (event.type === "debrisCleared" && whaleDebrisCleared(this.current, f, event.id)) {
        this.withTaskGuidance(f, {}, () => this.beginMarloQuest(2));
        f.marlo = { ...f.marlo, thanksDue: true };
      }
    }
    return { mapped, poiConfirmations, stationsDiscovered };
  }
  /** One flight step of the galaxy's chapter runtime after the simulation, with its cues. */
  private stepChapter(
    f: FlightState,
    runtime: ReturnType<typeof chapterRuntime>,
    context: PhantomContext | undefined,
    dt: number,
    previousChapterPosition: Vec | undefined,
    events: FlightEvent[],
  ): void {
    if (context && previousChapterPosition) {
      const eyeLit = this.current.needle?.eyeLit ?? 0;
      const arrival = runtime?.afterStep?.(context, dt, previousChapterPosition, events);
      if (f.galaxy === 6 && !this.current.introduced) {
        this.current.introduced =
          phantomQuestStarted(this.current) ||
          storyLeadPlaces(6).some((id) => this.placeOnScreen(f, id));
      }
      const eyeComplete =
        f.galaxy === 4 &&
        eyeLit < NEEDLE.eyeGates &&
        this.current.needle?.eyeLit === NEEDLE.eyeGates;
      if (arrival) {
        this.talk.poiArrival(arrival.place, arrival.line, {
          chapterArrival: true,
          onFirstShowing: () => this.coverPoiArrival(f, arrival.place),
          onceId: arrival.id,
          relevant: () =>
            this.state.flight === f &&
            this.screen === "space" &&
            !this.state.dialogue &&
            !this.state.docked &&
            !this.suspendedInteraction &&
            arrival.relevant(),
        });
      }
      if (f.galaxy === 5) {
        const lines = takeAndromedaSearchLines(f);
        if (lines) {
          this.talk.chapterCue(lines);
        }
        this.promptLamp(f);
        const warning = takeAndromedaCourierWarning(f);
        if (warning) {
          const stage = this.current.stage;
          this.talk.encounterCue(
            "chapter:encounter:andromedaCourier",
            warning,
            () => this.state.flight === f && this.current.stage === stage,
          );
        }
      }
      if (f.galaxy === 4) {
        prepareNeedleBoss(this.bossPlacement, context);
        this.cueCapitalBoss(4);
      } else if (f.galaxy === 5) {
        prepareRedact(this.bossPlacement, context);
        this.cueCapitalBoss(5);
      }
      const course = stepNeedleThread(this.content, this.state, previousChapterPosition, f, dt);
      if (course) {
        if (course.missed) {
          this.talk.chapterCue({ speaker: "elderLoom", text: NEEDLE_LEARNING.tooFast });
        }
        if (course.finished) {
          this.finishActivity(f.galaxy, course.cleanRun ? "needleCleanCourse" : undefined);
          if (course.finishLine) {
            this.talk.chapterCue({ speaker: "astra", text: course.finishLine });
          }
          setNeedleActivity(f, false);
          retireNeedleActivityPatrols(this.content, f);
        } else {
          ensureNeedleActivityPatrols(this.content, f);
        }
      }
      for (const cue of f.needle?.chatter.splice(0) ?? []) {
        this.talk.chapterCue({
          speaker: cue.speaker === "loom" ? "elderLoom" : cue.speaker,
          text: cue.text,
        });
      }
      if (eyeComplete) {
        this.cueFlightReaction(f, "needleEye");
      }
    }
  }
  /** Marks each place within Penny's range as sensed and returns her approach and the points. */
  private sensePoints(f: FlightState) {
    return this.inProjection(f, () => {
      // Only the landmarks and sites in the cells around Ada can lie within Penny's range.
      const index = this.siteIndexOf(f);
      const range = radarRanges(f.levels.radar).places;
      const near = siteIndexesNear(index, range, f.player);
      const worldSide = flightWorldContext(f).worldSide;
      const sensed = pennyPoints(
        {
          flight: f,
          holodiskWaypoint: this.holodiskWaypoint,
          progress: this.current,
          range,
          worldSide,
        },
        near.map((at) => index.list[at]!).filter(({ id }) => !this.scannedSite(id)),
      );
      // Stations load as objects only within the respawn radius, so the undiscovered ones beyond
      // it come from the flight's station layout: each one within Penny's range gains its marker
      // and map entry now, and her line waits until it loads.
      const loaded = new Set(f.objects.map(({ id }) => id));
      const stations = pennyPoints(
        {
          flight: { objects: [], player: f.player },
          holodiskWaypoint: false,
          progress: this.current,
          range,
          worldSide,
        },
        worldStationsNear(this.stationContext(f), ECONOMY, f.galaxy, range, f.player).filter(
          ({ id }) => !loaded.has(id) && !this.current.stations.includes(id),
        ),
      );
      // Sensing is the range alone: each place within it gains its `?` marker and map entry,
      // whether or not Penny's line has played for it.
      const sensingStore = this.markerStore(f);
      for (const id of [...sensed, ...stations]) {
        if (sensingStore.get(id) === undefined && this.markerPoint(f, id)) {
          sensingStore.set(id, "sensed");
        }
      }
      // An ore field gains them too, with no line: Cartwheel holds hundreds.
      for (const { id } of oreFieldPlacesNear(
        f,
        this.current,
        range,
        (id) => sensingStore.get(id) === undefined,
      )) {
        sensingStore.set(id, "sensed");
      }
      const landmarks = near.flatMap((at) =>
        at < index.landmarks.length ? [index.list[at]!] : [],
      );
      return { approach: this.poiApproach(f, sensed, landmarks), unknownPoi: sensed };
    });
  }
  /** The places the direction indicators mark (indicators.ts). */
  get indicatorTargets(): IndicatorTarget[] {
    const f = this.state.flight;
    if (!f || this.state.mode !== "space") {
      return [];
    }
    return this.flightIndicators(f, this.jobIndicator(f), this.needleMarkerObjective(f));
  }
  needleMarkerObjective(f: FlightState): NeedleTrackedObjective | null {
    if (f.galaxy !== 4 || heldActivity(f.galaxy, this.state)?.id === "threadNeedle") {
      return null;
    }
    return needleTrackedObjective({ content: this.content, flight: f, progress: this.current });
  }
  private flightIndicators(
    f: FlightState,
    job: IndicatorTarget | null,
    needle: NeedleTrackedObjective | null,
  ): IndicatorTarget[] {
    const progress = this.current;
    const chapter = chapterRuntime(f.galaxy);
    const storyObjective = this.objectiveId(f.galaxy);
    return projectFlightIndicators(
      {
        chapterWaypoint: () => {
          const context = this.chapterContext();
          return context && f.galaxy === 6 ? phantomWaypoint(context) : null;
        },
        hasChapter: chapter !== undefined,
        holodiskWaypoint: () => this.holodiskWaypoint,
        progress,
        storyObjective,
        whirlpoolDiskWaypoint: () => this.whirlpoolDiskWaypoint(f),
      },
      f,
      job,
      needle,
    );
  }
  /**
   * The pause menu's Map of the current galaxy (map.ts), or null outside a flight: with its
   * charted landmarks (landmarks.ts) and the held job's target.
   */
  get map(): LocalMap | null {
    const f = this.state.flight;
    if (!f || this.state.mode !== "space") {
      return null;
    }
    return this.inProjection(f, () => {
      const { map } = projectLocalMap(this.localMap, f);
      for (const place of map.places) {
        this.mapPlaceViews.set(place, f);
      }
      return map;
    });
  }

  /** The selected place's tracking action, using its projected disclosure. */
  mapTracking(place: MapPlace): MapTracking | null {
    const flight = this.trackingFlight;
    return flight &&
      this.mapPlaceViews.get(place) === flight &&
      place.hostileStationStatus !== "removed"
      ? this.pointTrackingAction(flight, place, this.mapTrackingQuest(flight, place))
      : null;
  }

  private currentMapPlace(flight: FlightState, place: MapPlace): MapPlace | undefined {
    if (this.mapPlaceViews.get(place) !== flight) {
      return undefined;
    }
    const current = this.map?.places.find(({ id }) => id === place.id);
    return current &&
      place.identified === current.identified &&
      place.symbol === current.symbol &&
      current.hostileStationStatus !== "removed" &&
      this.targetObject(flight, current.id).state !== "removed"
      ? current
      : undefined;
  }

  /** Revalidate the same live links before opening Quest Details from the Map. */
  mapPlaceQuests(place: MapPlace): readonly QuestEntry[] {
    const flight = this.trackingFlight;
    const current = flight ? this.currentMapPlace(flight, place) : undefined;
    const links = current?.questLinks ?? [];
    if (
      !current?.identified ||
      !links.length ||
      links.length !== place.questLinks?.length ||
      links.some(({ id }, index) => id !== place.questLinks?.[index]?.id)
    ) {
      return [];
    }
    return this.quests.filter(
      ({ galaxy, id }) => galaxy === flight?.galaxy && links.some((link) => link.id === id),
    );
  }

  /** Toggle the tracking action for a live Map place. */
  toggleMapTracking(place: MapPlace): boolean {
    const flight = this.trackingFlight;
    const current = flight ? this.currentMapPlace(flight, place) : undefined;
    if (!flight || !current) {
      return false;
    }
    const waypoint =
      current.identified &&
      (!this.markerPoint(flight, current.id) ||
        current.id === chartTrackStation(flight) ||
        Boolean(current.optionalEncounter) ||
        current.kind === "holodisk" ||
        current.kind === "hostileStation");
    return this.togglePointTrack(flight, current, this.mapTrackingQuest(flight, current), waypoint);
  }

  /** Resolve tracking by the selected point's live objective, independently of Details links. */
  private mapTrackingQuest(flight: FlightState, place: MapPlace): string | undefined {
    const { id, identified } = place;
    if (!identified || this.pointTracked(flight, id)) {
      return undefined;
    }

    const { galaxy } = flight;
    const task = this.state.tasks[galaxy];
    const held = task && taskQuestId(galaxy, task);
    // The Map keeps the Search's search-area marker even when its flight indicator is hidden.
    const target = (quest: string, story: boolean) =>
      quest === held && task?.kind === "job" && task.type === "search"
        ? this.jobMapTarget(flight)?.id
        : this.questStepTarget(flight, quest, story);
    const tracked = this.trackedQuestTrack(flight);
    if (tracked && target(tracked.id, tracked.story) === id) {
      return tracked.id;
    }

    const story = this.storyQuest(galaxy);
    const atStop = [
      story && story !== tracked?.id && target(story, true) === id && story,
      held && held !== tracked?.id && target(held, false) === id && held,
    ].filter((quest): quest is string => typeof quest === "string");
    return atStop.length === 1 ? atStop[0] : undefined;
  }

  private pointTrackingAction(
    flight: FlightState,
    point: Pick<PennyMarker, "id" | "identified" | "symbol">,
    quest?: string,
  ) {
    const station =
      point.identified && (stationSymbol(point.symbol) || point.symbol === "hostileStation");
    return {
      kind: station ? ("station" as const) : ("other" as const),
      tracked: quest ? this.isTrackedQuest(quest) : this.pointTracked(flight, point.id),
    };
  }

  /** Apply an admitted point action: track its quest or the point itself, or stop that track. */
  private togglePointTrack(
    flight: FlightState,
    point: Pick<PennyMarker, "id" | "identified" | "symbol">,
    quest: string | undefined,
    waypoint = false,
  ): boolean {
    const { id } = point;
    const action = this.pointTrackingAction(flight, point, quest);
    if (quest) {
      return action.tracked
        ? this.stopTrackingQuest(quest)
        : this.startQuestTrack(flight, quest, action.kind === "station" ? id : undefined);
    }
    if (action.tracked) {
      delete flight.track;
    } else {
      flight.track = { id, kind: "point", ...(waypoint ? { waypoint: true } : {}) };
      this.followQuestSteps(true);
    }
    return true;
  }

  /** Whether the track is the point `id` itself, whatever task it turns out to serve. */
  private pointTracked(f: FlightState, id: string): boolean {
    return f.track?.kind === "point" && f.track.id === id;
  }

  /** Read guidance from a retained world point or a currently admitted Map waypoint. */
  private manualTrack(
    f: FlightState,
    revealed: readonly RevealedMapPlace[],
  ): (TrackedTarget & { waypoint?: PennyPoint }) | undefined {
    const track = f.track?.kind === "point" ? f.track : undefined;
    const id = track?.id;
    if (!id || this.targetObject(f, id).state === "removed") {
      return undefined;
    }
    const point = this.markerPoint(f, id);
    const named = revealed.find((place) => place.id === id);
    const known = point?.known || this.markerStore(f).get(id) === "identified";
    const mapped =
      track.waypoint && (!point || point.symbol === "hostileStation" || (!known && !named))
        ? mapTrackingWaypoint(this.localMap, f, id)
        : undefined;
    if (!point && !mapped && !named) {
      return undefined;
    }
    const site = this.scannableSite(f, id);
    const label =
      named?.label ??
      mapped?.label ??
      (!known
        ? UNKNOWN_SIGNAL_LABEL
        : (this.canonicalPoiName(f.galaxy, id) ??
          (site
            ? this.label(site.name)
            : stationSymbol(point?.symbol)
              ? this.label("station")
              : this.destinationLabel(id))));
    const waypoint = named ?? mapped;
    return {
      category: currentStoryPlace(this.localMap, f, id) ? "story" : "generic",
      id,
      label,
      manual: true,
      ...(waypoint ? { revealed: true } : {}),
      ...(!point && waypoint
        ? {
            waypoint: {
              category: "objective",
              id,
              known: true,
              symbol: waypoint.symbol,
              x: waypoint.x,
              y: waypoint.y,
            },
          }
        : {}),
    };
  }

  /** The same next hop the marker would show if this quest were selected. */
  private questStepTarget(f: FlightState, id: string, story: boolean): string | undefined {
    const store = this.markerStore(f);
    const known = {
      has: (target: string) =>
        knownTargetPlace(this.markerSensingContext, f, store, store.rank?.(target), target) !==
        null,
    };
    const storyTargets = [
      this.objectiveId(f.galaxy),
      questItemDestination(f.galaxy, this.current),
    ].filter((target): target is string => Boolean(target));
    return trackedMarkers(
      { ...this.trackedTargets, trackedQuest: () => ({ id, story }) },
      f,
      known,
      storyTargets,
      this.jobIndicator(f),
      this.needleMarkerObjective(f),
      this.revealedPlaces(f),
    )[0]?.id;
  }

  /**
   * Follow an advancing quest selected directly or through its previous tracked location;
   * `recordOnly` records the current steps without following them.
   */
  private followQuestSteps(recordOnly = false): void {
    const f = this.state.flight;
    if (!f || f.galaxy !== this.state.selectedGalaxy) {
      return;
    }
    const story = this.storyQuest(f.galaxy);
    const task = this.state.tasks[f.galaxy];
    const held = task ? taskQuestId(f.galaxy, task) : null;
    const point = f.track?.kind === "point" ? f.track.id : undefined;
    const previous = this.questSteps.get(f);
    const steps = new Map<string, { step: string; target?: string | undefined }>();
    const advancedFromPoint: string[] = [];
    const entries = this.questLines(f.galaxy).filter(({ id }) => id === story || id === held);
    for (const { id, line } of entries) {
      const isStory = id === story;
      const key = isStory ? "story" : id;
      const checked = line.objectives?.filter((objective) => objective.checked).length ?? 0;
      const index = isStory ? this.objectiveIndex(f.galaxy) : 0;
      const step = `${id}#${index}#${checked}`;
      const target = point === undefined ? undefined : this.questStepTarget(f, id, isStory);
      steps.set(key, { step, target });
      if (recordOnly || !previous) {
        continue;
      }
      const before = previous.get(key);
      const changed = before !== undefined && before.step !== step;
      if (
        changed &&
        point !== undefined &&
        before.target === point &&
        // The story's next stop can appear only later, such as after the dialogue that names it.
        (target === undefined ? isStory : this.targetObject(f, target).state !== "removed")
      ) {
        advancedFromPoint.push(id);
      }
      // A quest that began in flight, without a talk, leaves another track alone.
      const takenOn =
        before === undefined &&
        isStory &&
        ((f.galaxy !== 6 && !this.current.marloUnmet) ||
          !this.tracking(f) ||
          point === "whale" ||
          (point !== undefined &&
            storyLeadPlaces(6).includes(point) &&
            (this.current.phantom?.broken.includes(point) === true ||
              this.placeOnScreen(f, point))));
      if ((takenOn || (changed && !this.tracking(f))) && this.trackedQuestTrack(f)?.id !== id) {
        this.setQuestTrack(f, id);
      }
    }
    this.questSteps.set(f, steps);
    // A single observed advancement can disambiguate a shared location.
    const advanced = advancedFromPoint.length === 1 ? advancedFromPoint[0] : undefined;
    if (advanced !== undefined && f.track?.kind === "point" && f.track.id === point) {
      this.setQuestTrack(f, advanced);
    }
  }

  /** Notes the state a visit starts from, before the action that opens it. */
  private openVisit(): void {
    const { flight } = this.state;
    if (flight && this.visit?.flight !== flight) {
      this.visit = beginVisit(this.lastVisitCost.id + 1, this.state, flight);
    }
  }

  /** Flight has resumed: the visit's cost shows on the counters and its lines wait their delay. */
  private settleVisit(flight: FlightState): void {
    const { visit } = this;
    this.visit = null;
    if (visit?.flight !== flight) {
      return;
    }
    this.lastVisitCost = visitCost(this.state, visit, true);
    const { galaxy } = flight;
    const storyStep = () => `${this.state.progress[galaxy].stage}:${this.objectiveIndex(galaxy)}`;
    const lines = leavingLines(
      {
        nextStep: () => this.storyNextStep(flight),
        oreGoals: this.content.tuning.miningMilestones,
        route: () => {
          const viaGrowers = () =>
            galaxy === 1 && this.state.progress[1].sunflowerViaGrowers === true;
          return viaGrowers()
            ? {
                category: "story",
                line: {
                  sendsTo: "growers",
                  speaker: "astra",
                  text: SUNFLOWER_APPROACH_COPY.growersGuidance,
                },
                relevant: viaGrowers,
              }
            : undefined;
        },
        state: this.state,
        storyStep,
        taskTitle: (task) =>
          task.kind === "job" ? this.jobText(task).title : (ACTIVITIES[galaxy]?.name ?? ""),
      },
      visit,
    );
    if (lines.length) {
      this.leaving = {
        at: flight.time + LEAVING_TUNING.delaySeconds,
        flight,
        id: visit.id,
        lines,
        queued: false,
      };
    }
  }

  /** The waiting instruction of an acknowledged story step, as a leaving line. */
  private storyNextStep(flight: FlightState): LeavingLine | undefined {
    const task = `story:${flight.galaxy}`;
    const receipt = flight.taskGuidance?.pending.find((pending) => pending.task === task);
    const current = () =>
      this.currentTaskGuidance(flight).find(
        (guidance) => guidance.task === task && guidance.key === receipt?.key,
      );
    const guidance = receipt && !receipt.confirmation && current();
    return guidance
      ? {
          category: "story",
          line: { sendsTo: guidance.target, speaker: "astra", text: guidance.text },
          relevant: () => current() !== undefined,
          task,
        }
      : undefined;
  }

  /** Queues the visit's lines after their delay; true while any still waits or shows. */
  private offerLeavingLines(flight: FlightState): boolean {
    const { leaving } = this;
    if (!leaving) {
      return false;
    }
    const cue = (index: number) => `leaving:${leaving.id}:${index}`;
    if (
      leaving.flight !== flight ||
      (leaving.queued && !leaving.lines.some((_, index) => this.talk.pending(cue(index))))
    ) {
      this.leaving = null;
      return false;
    }
    if (!leaving.queued && flight.time >= leaving.at) {
      leaving.queued = true;
      for (const [index, { category, line, relevant, task }] of leaving.lines.entries()) {
        this.talk.taskGuidanceCue(
          {
            category,
            id: cue(index),
            onFirstShowing: () => {
              const { taskGuidance } = flight;
              if (taskGuidance) {
                taskGuidance.pending = taskGuidance.pending.filter(
                  (receipt) => receipt.task !== task,
                );
              }
            },
            relevant: () => this.state.flight === flight && relevant(),
          },
          line,
        );
      }
    }
    return true;
  }

  /** What Ada has given in the open visit, else in the last one. */
  get visitCost(): VisitCost {
    const { visit } = this;
    return visit && visit.flight === this.state.flight
      ? visitCost(this.state, visit, false)
      : this.lastVisitCost;
  }

  /** Runs a player action between two looks at the quests' steps. */
  private followingQuestSteps(action: () => void): void {
    this.openVisit();
    this.followQuestSteps();
    action();
    this.followQuestSteps();
  }

  /**
   * Tracks what Ada tracked as her last flight here ended (quests.md "Tracked quest objective").
   * A finished quest or a place that is gone leaves the new flight on the story quest.
   */
  private resumeTrack(f: FlightState): void {
    const { leftTrack } = this.current;
    delete this.current.leftTrack;
    if (!leftTrack) {
      return;
    }
    const arrival = f.track!;
    // The chart sale's held station and a tracked point resolve against the flight's own track.
    f.track = leftTrack;
    const kept =
      leftTrack.kind === "quest"
        ? this.taskTrackQuests(f.galaxy).includes(leftTrack.id)
        : leftTrack.kind !== "point" || this.pointRemains(f, leftTrack.id);
    if (!kept) {
      f.track = arrival;
    }
    this.clearRemovedTracking(f);
    f.track ??= arrival;
  }

  /** Whether a point tracked in an earlier flight is still a place in this one. */
  private pointRemains(f: FlightState, id: string): boolean {
    const revealed = this.revealedPlaces(f);
    const resolved = this.targetObject(f, id);
    // An ordinary enemy's id names another ship in a new flight; a boss is a revealed place.
    const enemy = resolved.state === "present" && resolved.object.kind === "enemy";
    return enemy
      ? revealed.some((place) => place.id === id) ||
          mapTrackingWaypoint(this.localMap, f, id) !== undefined
      : this.manualTrack(f, revealed) !== undefined;
  }

  private clearRemovedTracking(f: FlightState): void {
    const other = f.track?.kind === "point" ? f.track : undefined;
    const held = other && !other.waypoint ? heldJob(f.galaxy, this.state) : undefined;
    if (
      other &&
      (this.targetObject(f, other.id).state === "removed" ||
        holdingPointLeft(f.galaxy, other.id, this.state.progress[f.galaxy]) ||
        (held?.type === "search" && other.id === `job:${held.id}`) ||
        (other.waypoint &&
          !this.markerPoint(f, other.id) &&
          !mapTrackingWaypoint(this.localMap, f, other.id) &&
          !this.revealedPlaces(f).some(({ id }) => id === other.id)))
    ) {
      delete f.track;
    }
  }

  /** The current objective's destination in a galaxy, if it has one (indicators.ts). */
  private objectiveId(galaxy: GalaxyNumber): string | null {
    const context = this.chapterContext();
    if (context && context.flight.galaxy === galaxy) {
      const runtime = chapterRuntime(galaxy);
      if (runtime?.objective) {
        return runtime.objective(context);
      }
    }
    const p = this.current;
    return objectiveDestination(galaxy, p, p.deposited >= this.content.tuning.miningMilestones[1]);
  }
  private get holodiskWaypoint(): boolean {
    return holodiskWaypoint(this.state);
  }

  private whirlpoolDiskWaypoint(flight: FlightState): Vec | null {
    return whirlpoolDiskWaypoint(this.state, flight);
  }

  private floatingHolodisk(f: FlightState): SpaceObject | undefined {
    return floatingHolodisk(this.state, f);
  }

  private holodiskTouched(f: NonNullable<GameState["flight"]>): boolean {
    return holodiskTouched(this.state, this.content, f);
  }
  /**
   * The pickups the model holds outside the flight's objects, the floating holodisk and a search's
   * lost item, move as every pickup does: currents leave them in place and the tractor beam pulls
   * them.
   */
  private carryStoryPickups(dt: number, f: FlightState): void {
    const ship = shipTuning(ECONOMY, this.content, f.levels);
    const disk = this.floatingHolodisk(f);
    if (disk) {
      carryPickup(ship, dt, f, disk);
    }
    const held = this.held;
    if (held?.type === "search" && held.spot) {
      carryPickup(ship, dt, f, held.spot);
    }
  }
  closeInteraction(): void {
    const dialogue = this.state.dialogue;
    const flight = this.state.flight;
    if (dialogue?.finished) {
      this.state.dialogue = null;
      return;
    }
    if (
      !dialogue ||
      !flight ||
      dialogue.context === HOLODISK_MOMENT ||
      isStoryCall(dialogue.context) ||
      this.suspendedInteraction
    ) {
      return;
    }
    const { phantom, questComplete } = this.current;
    if (dialogue.context === "phantom.aftermath" && questComplete && phantom) {
      this.endPhantomTalk(phantom);
      return;
    }
    this.state.dialogue = null;
    // The card belongs to the place Ada is at, where it opened: the flight holds while it shows.
    // A card with no place, as at a story character or in open space, is dropped when closed.
    const place = this.nearest();
    if (place !== undefined && !storyCharacter(flight.galaxy, place)) {
      this.suspendedInteraction = { dialogue, galaxy: flight.galaxy, place };
    }
  }
  /**
   * Whether Ada is within Talk range of the place the closed card opened at, in flight or in the
   * flight held for Continue.
   */
  private suspendedInRange(): boolean {
    const pending = this.suspendedInteraction;
    const held = this.heldFlight;
    const flight =
      this.state.mode === "space" ? this.state.flight : held?.mode === "space" ? held.flight : null;
    if (!pending || !flight || flight.galaxy !== pending.galaxy) {
      return false;
    }
    const place = flight.objects.find(({ id }) => id === pending.place);
    return (
      place !== undefined &&
      worldDistance(flightWorldContext(flight), flight.player, place) <=
        this.content.tuning.talkRange
    );
  }
  /** Leaving Talk range of its place drops a closed card, which then blocks nothing. */
  private dropStrandedInteraction(): void {
    if (this.suspendedInteraction && !this.suspendedInRange()) {
      this.suspendedInteraction = null;
    }
  }
  /** Add the current Dock choice to a new card or an older serialized held-activity card. */
  private withActivityDock(flight: FlightState, dialogue: DialogueState): DialogueState {
    const place = heldActivity(flight.galaxy, this.state)?.place;
    return place &&
      dialogue.context === `activityActive:${place}` &&
      stationSite(flight, place) &&
      !dialogue.choices.some(({ id }) => id === "dock")
      ? { ...dialogue, choices: [{ id: "dock", label: this.label("dock") }, ...dialogue.choices] }
      : dialogue;
  }

  /** Refresh generated wording in a saved activity card without rebuilding its choices. */
  private restoreActivityDialogue(flight: FlightState, dialogue: DialogueState): DialogueState {
    const restored = this.withActivityDock(flight, dialogue);
    const { galaxy } = flight;
    const held = heldActivity(galaxy, this.state);
    const dropping = dialogue.context === "activityDrop";
    if (
      (held?.id === "supplyRun" || held?.id === "dockRepairRun") &&
      (dropping || dialogue.context === `activityActive:${held.place}`)
    ) {
      const objective = this.taskObjective(galaxy);
      if (objective) {
        return { ...restored, text: dropping ? objective : sentence(objective) };
      }
    }
    const place = /^activity:(.+)$/u.exec(dialogue.context)?.[1];
    if (
      place &&
      placeActivity(galaxy, this.state.progress[galaxy], place)?.id === "dockRepairRun"
    ) {
      const target = activityTerms(this.content, this.state, flight, place)?.target;
      if (target) {
        const line = fill(this.label("dockRepairOffer"), {
          destination: this.placeLabelIn(galaxy, target.id),
        });
        const reward = dialogue.text.indexOf("\n\n");
        return { ...restored, text: line + (reward < 0 ? "" : dialogue.text.slice(reward)) };
      }
    }
    return restored;
  }

  reopenInteraction(): boolean {
    this.dropStrandedInteraction();
    const pending = this.suspendedInteraction;
    const flight = this.state.flight;
    if (
      !pending ||
      this.state.mode !== "space" ||
      flight?.galaxy !== pending.galaxy ||
      this.state.dialogue ||
      this.state.docked
    ) {
      return false;
    }
    this.suspendedInteraction = null;
    this.state.dialogue = this.restoreActivityDialogue(flight, pending.dialogue);
    return true;
  }
  interact(openQuestDetails?: (details: ContextQuestDetails) => void): void {
    this.followingQuestSteps(() => this.interactNearest(openQuestDetails));
  }

  private interactNearest(openQuestDetails?: (details: ContextQuestDetails) => void): void {
    if (
      this.state.mode !== "space" ||
      !this.state.flight ||
      this.state.dialogue ||
      this.state.docked
    ) {
      return;
    }
    const offer = this.contextOffer();
    const flight = this.state.flight;
    if (this.inDanger && opensConversation(offer)) {
      this.refuseUse("danger");
      return;
    }
    switch (offer.kind) {
      case "reopen":
        this.reopenInteraction();
        return;
      case "job":
        if (offer.action === "tow") {
          this.withTaskGuidance(flight, { object: this.rescueCraftId() }, () =>
            this.useJob(offer.id),
          );
        } else {
          this.useJob(offer.id);
        }
        return;
      case "lamp":
        this.lightLamp();
        return;
      case "friend":
        this.useFriendStory(flight);
        return;
      case "rescueDelivery":
        this.deliverRescue(this.state.flight, offer.recipient);
        return;
      case "scan":
        this.withTaskGuidance(flight, { acknowledged: true, object: offer.id }, () => {
          this.useScan(flight, offer.scan);
        });
        return;
      case "place":
        this.withTaskGuidance(flight, { object: offer.id }, () => {
          this.usePlace(flight, offer.id, offer.action);
          this.showFinished(flight);
        });
        return;
      case "rescueLead":
        this.offerRescueLead(offer.lead);
        return;
      case "guidance":
        if (offer.action === "scan" && this.notices.noticeRank === "refusal") {
          this.dismissNotice();
        }
        if (
          flight.taskGuidance?.pending.some(
            ({ key, task }) => task === offer.guidance.task && key === offer.guidance.key,
          )
        ) {
          this.offerTaskGuidance(flight);
        } else {
          this.queueTaskGuidance(flight, offer.guidance, { completedObject: offer.id });
        }
        return;
      case "hint":
        this.showUseHint(offer.id);
        return;
      case "home":
        this.openGalaxyMap(true);
        return;
      case "none": {
        // Quest details through contextual Use, which the scene shows as its own Use.
        const id = this.nearest();
        const details = projectQuestDetailsFallback(
          this.contextQuestLookup,
          this.state.flight,
          id,
          this.useHintTarget(id),
        );
        if (details) {
          openQuestDetails?.(details);
        }
      }
    }
  }
  /** Scan at a landmark or exploration site. */
  private useScan(flight: FlightState, scan: ScanTarget): void {
    const sites = this.current.explorationSites;
    const site = sites?.[scan.id];
    if (sites && site !== undefined) {
      let leadStation: string | undefined;
      let leadHere: true | undefined;
      if (typeof site !== "boolean" && (site.kind === "rescue" || site.kind === "search")) {
        const stations = discoveredJobStations(this.current, flight);
        const lead = explorationOffer(
          this.explorationOffers,
          flight,
          "scan",
          scan,
          site.kind,
          stations,
        );
        if (!lead) {
          this.sayUseAnswer({ speaker: "astra", text: this.label("searchScanRetry") });
          return;
        }
        postExplorationLead(flight.galaxy, this.state, lead);
        leadStation = this.placeLabelIn(flight.galaxy, lead.station);
        leadHere = lead.type === "rescue" && !this.state.tasks[flight.galaxy] ? true : undefined;
      }
      const wreck = explorationSites(this.current, flight).some(
        ({ id, opportunity }) => id === scan.id && opportunity.kind === "salvage",
      );
      const recovered = wreck ? recoverExplorationWreck(this.content, flight, scan.id) : undefined;
      const charted = this.scannedSite(scan.id);
      if (wreck && !charted) {
        this.recordAchievement({ kind: "wreckScanned" });
      }
      const paid =
        wreck &&
        !recovered &&
        flight.objects.some(({ enemy, id }) => id === `${scan.id}:salvage` && enemy?.salvaged);
      if (!charted) {
        this.current.explorationSites = {
          ...sites,
          [scan.id]: typeof site === "boolean" ? true : { ...site, scanned: true },
        };
      }
      this.talk.completeScanLesson();
      this.emitScanOutcome(
        flight,
        scan.id,
        !recovered && (charted || paid) ? "remembered" : "scan",
        [],
        scan,
        leadStation,
        recovered,
        undefined,
        leadHere,
      );
      return;
    }
    this.current.charted.push(scan.id);
    this.talk.completeScanLesson();
    this.recordAchievement({
      galaxy: flight.galaxy,
      id: scan.id,
      kind: "landmarkCharted",
    });
    if (landmarkById(flightWorldContext(flight), flight.galaxy, scan.id)?.kind === "wreck") {
      this.recordAchievement({ kind: "wreckScanned" });
    }
    if (!this.reconcileScannedSurvey(flight, "scan", scan.id)) {
      // A chart that pays no survey sells at the galaxy's stations (quests.md "Chart sales").
      const charts = (this.current.unsoldCharts ??= []);
      charts.push(scan.id);
      this.recordAchievement({ galaxy: flight.galaxy, id: scan.id, kind: "chartAcquired" });
      this.chartedForSale = true;
      if (!this.current.chartSaleReminder || this.current.chartSaleReminder.played) {
        this.current.chartSaleReminder = { remaining: CHART_SALE_REMINDER_SECONDS };
      }
      this.emitScanOutcome(flight, scan.id, "scan", [], scan, undefined, undefined, true);
    }
    this.stepJob(flight);
    if (flight.galaxy === 5 && this.current.stage >= 6) {
      this.cueFlightReaction(flight, "andromedaChart");
    }
  }
  /** Use at a place with an available action (availablePlaceAction). */
  private usePlace(f: FlightState, id: string, action: UseAction): void {
    const chapterContext = this.chapterContext();
    if (
      f.galaxy === 4 &&
      id === "elderLoom" &&
      !this.current.needle?.met &&
      (!this.state.seenConversations.includes("meeting:4:avi") ||
        this.talk.pending("meeting:4:avi"))
    ) {
      this.talk.encounter("stationNear");
      this.queuedNeedleTalk = true;
      this.talk.beforeInteraction(NEEDLE_PRELUDE);
      return;
    }
    if (action === "deliver" && this.activityDeliveryDue(f, id)) {
      this.finishActivity(f.galaxy);
      this.jobCompletionPanel();
      return;
    }
    const friend = this.friendOffered(f, id);
    if (friend) {
      this.state.dialogue = friendOfferPanel((key) => this.label(key), friend);
      return;
    }
    if (chapterContext && this.useChapterPlace(chapterContext, id)) {
      return;
    }
    if (id !== HUB_STATION && this.current.stations.includes(id)) {
      this.dock(id, f);
      return;
    }
    const destination = f.objects.find(
      (object) => object.kind === "destination" && object.id === id,
    );
    if (destination) {
      destination.persistent = true;
    }
    const p = this.current;
    if (f.galaxy === 1) {
      if (id === "growers" && (!p.introduced || p.stage === 1)) {
        if (!p.introduced) {
          this.coverPoiArrival(f, id);
          p.introduced = true;
          p.stage = Math.max(1, p.stage);
        }
        p.questItem = "food";
        this.exchange("grower");
      } else if (id === "workshop" && p.stage === 1 && p.questItem === "food") {
        p.stage = 2;
        p.questItem = "toolkit";
        this.exchange("workshop");
        this.cueFlightReaction(f, "sunflowerDelivery");
      } else if (id === "workshop" && p.stage === 2) {
        p.questItem = "toolkit";
        this.exchange("workshop");
      } else if (id === "salvagers" && p.stage === 2 && p.questItem === "toolkit") {
        p.stage = 3;
        p.questItem = "parts";
        prepareSunflowerBoss(this.bossPlacement, p, f);
        this.sunflowerApproachChoice();
      } else if (id === "salvagers" && p.stage === 3) {
        p.questItem = "parts";
        this.sunflowerApproachChoice();
      } else if (id === "workshop" && p.stage === 3 && p.questItem === "parts") {
        delete p.sunflowerViaGrowers;
        p.stage = 4;
        p.questItem = null;
        this.complete();
        // The workshop hands over the holodisk in the same conversation, so Close and Skip still
        // reach it.
        this.takeHolodisk();
        this.exchange("deliveryComplete");
      } else {
        this.talkAt(id, dialogueKeys[id] ?? id);
      }
    } else if (f.galaxy === 2) {
      if (id === HUB_STATION) {
        this.dock(id, f);
      } else if (
        id === "miner" &&
        p.stage === 2 &&
        p.deposited >= this.content.tuning.miningMilestones[1]
      ) {
        p.stage = 3;
        prepareCartwheelClaim(this.bossPlacement, this.current, f);
        this.exchange("miner");
      } else if (id === "visitors" && p.stage === 3) {
        p.stage = 4;
        this.exchange("visitors");
      } else {
        this.talkAt(id, id);
      }
    } else if (id === "whale" && p.stage <= 3) {
      this.talkWithMarlo(f);
    } else if (id === "family" && p.stage === 3) {
      p.stage = 4;
      this.exchange("family");
    } else if (id === "whale" && p.stage === 4) {
      p.stage = 5;
      p.sounder = { phase: "hidden" };
      this.complete();
      this.exchange("reunion");
      this.cueFlightReaction(f, "whirlpoolReunion");
    } else {
      this.talkAt(id, id);
    }
  }
  /** Dispatches the place already selected by an explicit press. */
  private useChapterPlace(context: ChapterContext, id: string): boolean {
    const { flight, progress } = context;
    const runtime = chapterRuntime(flight.galaxy);
    if (runtime && placeActivity(flight.galaxy, progress, id)) {
      this.talkAt(id, id);
      return true;
    }
    if (andromedaStationTopic(context, id) && stationSite(flight, id)) {
      this.dock(id, flight);
      return true;
    }
    const result = runtime?.use?.(context, id);
    if (result === undefined) {
      return false;
    }
    if (result.useRefused) {
      this.sayUseAnswer({ speaker: "astra", text: sentence(this.objective) });
      this.useRefusalCount++;
    } else {
      this.applyChapterResult(result);
    }
    return true;
  }
  /** The current galaxy's held station job. */
  private get held(): HeldJob | undefined {
    return heldJob(this.state.selectedGalaxy, this.state);
  }
  /** Known outposts in the flight: delivery destinations and tow safe places. */
  private outposts(flight: FlightState): JobTarget[] {
    return flight.objects
      .filter(
        (object) =>
          object.kind === "destination" &&
          object.id !== "holodisk" &&
          this.current.known.includes(object.id),
      )
      .map(({ id, x, y }) => ({ id, x, y }));
  }
  /**
   * Where a towed craft is safe (quests.md "Rescue and tow"): any known station or outpost in
   * the galaxy, with the hub listed once as the outpost it also is.
   */
  private towPlaces(flight: FlightState): JobTarget[] {
    const outposts = this.outposts(flight).filter(({ id }) => deliveryDestination(id));
    const ids = this.state.progress[flight.galaxy].stations;
    const stations = [...new Set(ids)]
      .filter((id) => !outposts.some((outpost) => outpost.id === id))
      .flatMap((id) => stationSite(flight, id) ?? []);
    return [...outposts, ...stations.map(({ id, x, y }) => ({ id, x, y }))];
  }

  private jobContext(flight: FlightState): BoardContext {
    return {
      galaxy: flight.galaxy,
      hostiles: jobHostiles(flight),
      landmarks: flightLandmarkSites(flight),
      outposts: this.outposts(flight),
      progress: this.current,
      stationSite: (id) => stationSite(flight, id),
      ...(this.current.resolved
        ? { bountyClear: (spot: Vec) => bountySpotClear(this.content, flight, spot) }
        : {}),
      ...this.rematchTerms(flight),
    };
  }
  /**
   * The captain the galaxy's boards offer again: once Phantom's chapter is complete, unless the
   * galaxy's own story boss is still to be fought (quests.md "Captain rematches").
   */
  private rematchTerms(flight: FlightState): Pick<BoardContext, "rematch"> {
    const rematch = REMATCHES[flight.galaxy];
    if (
      !rematch ||
      !chapterComplete(this.state.progress[6]) ||
      !storyBossOver(flight.galaxy, this.current)
    ) {
      return {};
    }
    const { id, ship } = rematch;
    return {
      rematch: {
        clear: (spot, escorts) => rematchSpotClear(this.content, flight, id, escorts, spot),
        escorts: BOSS_ESCORTS.get(id)!.initial,
        ship,
      },
    };
  }
  /** Plays a line of the held rematch, once for each time Ada accepts it. */
  private cueRematch(galaxy: GalaxyNumber, job: HeldJob, moment: "approach" | "resolved"): void {
    const rematch = REMATCHES[galaxy];
    if (rematch) {
      this.talk.authoredCue(`rematch:${galaxy}:${job.id}:${moment}`, rematch[moment]);
    }
  }
  private jobStation(job: HeldJob): StationSite | null {
    const f = this.state.flight;
    return f && f.galaxy === this.state.selectedGalaxy
      ? stationSite(f, job.station)
      : worldStationById(
          layoutContext(this.current.geography),
          ECONOMY,
          this.state.selectedGalaxy,
          job.station,
        );
  }
  private placeLabel(id: string): string {
    return this.questPlaceLabelIn(this.state.selectedGalaxy, id);
  }
  /**
   * A place's name in job titles, objectives, quest details and their route labels
   * (gameplay/quests.md "Repeatable activities"): an unknown station's sentence name, else its
   * canonical name or sentence fallback, read afresh on each call.
   */
  private questPlaceLabelIn(galaxy: GalaxyNumber, id: string): string {
    return id.startsWith("station:") && !this.knownStation(galaxy, id)
      ? STATION_SENTENCE
      : this.placeLabelIn(galaxy, id);
  }
  /**
   * Set while knownStation reads the quest reveals. The reveals read the held job's title, which
   * then uses discovery alone; the reveal keeps only that target's ID.
   */
  private locatingStations = false;
  /**
   * Whether a galaxy knows a station as its quest details locate places: discovered, or revealed
   * in flight by a current quest step (locatedProgress).
   */
  private knownStation(galaxy: GalaxyNumber, id: string): boolean {
    if (this.state.progress[galaxy].stations.includes(id)) {
      return true;
    }
    if (this.locatingStations) {
      return false;
    }
    this.locatingStations = true;
    try {
      return this.locatedProgress(galaxy).stations.includes(id);
    } finally {
      this.locatingStations = false;
    }
  }

  private placeLabelIn(galaxy: GalaxyNumber, id: string): string {
    const name =
      captainPlaceName(id) ??
      this.canonicalPoiName(galaxy, id) ??
      (storyCharacter(galaxy, id) ? DESTINATIONS[id]?.sentence : undefined) ??
      this.idLabel(id);
    if (name) {
      return name;
    }
    if (id.startsWith("station:")) {
      return STATION_SENTENCE;
    }
    if (id.startsWith("settlement:")) {
      return this.label("settlement");
    }
    const chapter = this.chapterFor(galaxy);
    return chapter.dialogue[dialogueKeys[id] ?? id]?.speaker ?? chapter.name;
  }
  /** A job's title and one line of detail (gameplay/quests.md "Player strings"). */
  jobText(job: JobOffer): { readonly detail: string; readonly title: string } {
    return this.jobTextIn(this.state.selectedGalaxy, job);
  }
  private jobTextIn(
    galaxy: GalaxyNumber,
    job: JobOffer,
  ): { readonly detail: string; readonly title: string } {
    return projectJobText(
      (key) => this.label(key),
      (id) => this.questPlaceLabelIn(galaxy, id),
      (id) => this.canonicalPoiName(galaxy, id),
      { ...job, item: jobItem(galaxy, job) },
    );
  }
  /**
   * The docked station's offers in board order, with the held job marked Active. Offers
   * refuse while the galaxy's optional task slot is taken.
   */
  jobBoard(): JobRow[] {
    const f = this.state.flight;
    const site = f && this.state.docked && stationSite(f, this.state.docked);
    if (!f || !site) {
      return [];
    }
    const board = stationBoard(this.jobContext(f), this.state, site);
    const held = this.held;
    const busy = Boolean(this.state.tasks[f.galaxy]);
    const activity = this.activity;
    const featured = activity ?? this.boardActivity(f, site.id);
    const dropped = this.droppedStationJob;
    return dockedJobRows(
      {
        activity: featured
          ? {
              ...featured,
              ...(activity?.id === "dockRepairRun"
                ? {
                    goal: this.taskObjective(f.galaxy) ?? this.label("dockRepairGoal"),
                  }
                : {}),
              held: Boolean(activity),
            }
          : null,
        busy,
        ...(dropped?.flight === f && dropped.station === site.id
          ? { droppedRemote: dropped.row }
          : {}),
        galaxy: f.galaxy,
        held,
        jobText: (job) => this.jobText(job),
        label: (key) => this.label(key),
        ...(held && held.station !== site.id
          ? { remoteIssuer: this.placeLabelIn(f.galaxy, held.station) }
          : {}),
      },
      board,
    );
  }
  /** The canonical quest ID of the exact job held at a docked Station Jobs board. */
  stationJobQuest(id: string): string | null {
    const flight = this.trackingFlight;
    const held = this.held;
    return flight && this.state.docked !== null && held?.id === id
      ? taskQuestId(flight.galaxy, held)
      : null;
  }
  /** Why a board's Accept refuses while the slot is taken: an activity, else a held job. */
  get jobBusyLine(): string {
    return this.label(this.activity ? "activityBusy" : "jobBusy");
  }
  /** Accepts an offer on the docked station's board, with no confirm. */
  acceptJob(id: string): "accepted" | "busy" | "missing" {
    const station = this.state.docked;
    const f = this.state.flight;
    if (!station || !f || !this.stationServices) {
      return "missing";
    }
    const offered = this.boardActivity(f, station);
    if (offered?.id === id) {
      if (this.state.tasks[f.galaxy]) {
        return "busy";
      }
      this.takeActivity(station);
      return heldActivity(f.galaxy, this.state) ? "accepted" : "missing";
    }
    const accepted = acceptJob(f.galaxy, station, id, this.state);
    if (accepted === "accepted") {
      // A dropped offer can be accepted again with the same ID. Re-arm its area guidance while
      // keeping saved beats for jobs that simply resume.
      const held = heldJob(f.galaxy, this.state);
      if (held?.type === "rematch") {
        clearBeatenBoss(this.content, f, held);
        const lines = `rematch:${f.galaxy}:`;
        this.state.seenConversations = this.state.seenConversations.filter(
          (cue) => !cue.startsWith(lines),
        );
      }
      if (held?.type === "search") {
        const seen = this.state.seenConversations;
        for (const cue of ["searchApproach", "searchArea"]) {
          const index = seen.indexOf(`guidance:${cue}:${f.galaxy}:${id}`);
          if (index !== -1) {
            seen.splice(index, 1);
          }
        }
      }
      this.trackAccepted(f);
      this.reconcileScannedSurvey(f, "remembered");
    }
    return accepted;
  }
  /** Accepting a job or activity tracks it (quests.md "Tracked quest objective"). */
  private trackAccepted(f: FlightState): void {
    const task = this.state.tasks[f.galaxy];
    if (task) {
      this.setQuestTrack(f, taskQuestId(f.galaxy, task));
    }
  }
  /**
   * Makes a quest the track, replacing whatever was tracked. The story quest is tracked by its
   * galaxy so the track follows its steps. A chart sale takes the station it guides to now and
   * holds it until the charts sell (quests.md "Chart sales").
   */
  private setQuestTrack(f: FlightState, id: string, station?: string): void {
    if (id === this.storyQuest(f.galaxy)) {
      f.track = { kind: "story" };
      return;
    }
    const held =
      id === chartsQuestId(f.galaxy)
        ? (station ?? nearestChartStation(this.state.progress[f.galaxy].stations, f))
        : station;
    f.track = { id, kind: "quest", ...(held ? { station: held } : {}) };
  }
  /** A tracked quest that ends leaves nothing tracked; an untracked one leaves the track alone. */
  private endQuestTrack(f: FlightState, id: string): void {
    if (f.track?.kind === "quest" && f.track.id === id) {
      delete f.track;
    }
  }
  /**
   * The galaxy's activity a docked station offers on its board, with its reward: the hub's
   * mining contract once the chapter is complete. Null at any other station.
   */
  private boardActivity(f: FlightState, station: string): (ActivityTerms & { id: string }) | null {
    const activity = placeActivity(f.galaxy, this.current, station);
    const terms = activity && activityTerms(this.content, this.state, f, station);
    return activity && terms ? { ...terms, id: activity.id } : null;
  }
  /**
   * Drops the task in the galaxy's slot: an activity, losing its progress, or the held job, whose
   * towed craft goes back to where it was stranded and whose hunted ship leaves the world or
   * flies on as an ordinary capital.
   */
  dropJob(): boolean {
    if (this.dropHeldActivity(this.state.selectedGalaxy)) {
      return true;
    }
    const held = this.held;
    const dropped = dropJob(this.state.selectedGalaxy, this.state);
    const { docked, flight } = this.state;
    if (dropped && flight) {
      if (held && flight.galaxy === this.state.selectedGalaxy) {
        this.endQuestTrack(flight, taskQuestId(flight.galaxy, held));
        if (docked && docked !== held.station) {
          this.droppedStationJob = {
            flight,
            row: {
              ...this.jobText(held),
              id: held.id,
              kind: "job",
              reward: held.reward,
              state: "dropped",
              stationNotice: fill(this.label("jobDroppedAt"), {
                station: this.placeLabelIn(flight.galaxy, held.station),
              }),
              type: held.type,
            },
            station: docked,
          };
        }
        this.markerRegistry.forget({ store: this.markerStore(flight) }, `job:${held.id}`);
        if (huntsShip(held.type)) {
          releaseBounty(this.content, flight, held);
        }
      }
      delete flight.tow;
    }
    return dropped;
  }
  /** The held job's objective, shown beside the story objective and labelled Job. */
  get jobObjective(): string | null {
    return this.taskObjective(this.state.selectedGalaxy);
  }
  /** The flight in the selected galaxy, where Ada tracks quests, or null. */
  private get trackingFlight(): FlightState | null {
    const flight = this.state.flight;
    return flight && this.state.mode === "space" && flight.galaxy === this.state.selectedGalaxy
      ? flight
      : null;
  }
  /** The galaxy's active story quest, which a story track follows, or null. */
  private storyQuest(galaxy: GalaxyNumber): string | null {
    const progress = this.state.progress[galaxy];
    return progress.introduced && !progress.resolved ? storyQuestId(galaxy, progress.stage) : null;
  }
  /** The galaxy's jobs, activities and chart sales Ada can track. */
  private taskTrackQuests(galaxy: GalaxyNumber): string[] {
    const task = this.state.tasks[galaxy];
    return [
      ...(task ? [taskQuestId(galaxy, task)] : []),
      ...(this.state.progress[galaxy].unsoldCharts?.length ? [chartsQuestId(galaxy)] : []),
      ...(friendStep(galaxy, this.state.progress[galaxy]) || friendCalled(galaxy, this.state)
        ? [friendQuestId(galaxy)]
        : []),
    ];
  }
  /**
   * The tracked quest while it is active (gameplay/quests.md "Tracked quest objective"): the
   * story quest at its current step, or another quest Ada can still track. Null while a point or
   * nothing is tracked, or once the tracked quest ended.
   */
  private trackedQuestTrack(
    f: FlightState,
  ): { readonly id: string; readonly story: boolean } | null {
    const { track } = f;
    if (track?.kind === "story") {
      const story = this.storyQuest(f.galaxy);
      return story === null ? null : { id: story, story: true };
    }
    return track?.kind === "quest" && this.taskTrackQuests(f.galaxy).includes(track.id)
      ? { id: track.id, story: false }
      : null;
  }
  /** Whether something is tracked: an active tracked quest or a point. */
  private tracking(f: FlightState): boolean {
    return f.track?.kind === "point" || this.trackedQuestTrack(f) !== null;
  }
  /** The tracked quest in the current galaxy, or null while a point or nothing is tracked. */
  get trackedQuest(): string | null {
    const f = this.trackingFlight;
    return (f && this.trackedQuestTrack(f)?.id) ?? null;
  }
  /** Whether a quest is tracked: its Quests row and Quest Details show the tracked badge. */
  isTrackedQuest(id: string): boolean {
    return this.trackedQuest === id;
  }
  /** An untracked active quest in the current galaxy that Ada can track. */
  canTrackQuest(id: string): boolean {
    const f = this.trackingFlight;
    return Boolean(
      f &&
      !this.isTrackedQuest(id) &&
      (id === this.storyQuest(f.galaxy) || this.taskTrackQuests(f.galaxy).includes(id)),
    );
  }
  /** Tracks a quest, replacing whatever was tracked; an already tracked one stays. */
  trackQuest(id: string): boolean {
    const f = this.trackingFlight;
    return f ? this.startQuestTrack(f, id) : false;
  }

  private startQuestTrack(f: FlightState, id: string, station?: string): boolean {
    if (!this.canTrackQuest(id) && !this.isTrackedQuest(id)) {
      return false;
    }
    if (this.trackedQuestTrack(f)?.id !== id) {
      this.setQuestTrack(f, id, id === chartsQuestId(f.galaxy) ? station : undefined);
    }
    return true;
  }
  /** Untracks a tracked quest, leaving nothing tracked until Ada tracks or accepts something. */
  stopTrackingQuest(id: string): boolean {
    const f = this.trackingFlight;
    if (!f || !this.isTrackedQuest(id)) {
      return false;
    }
    delete f.track;
    return true;
  }
  private questText(galaxy: GalaxyNumber): QuestTextContext {
    return {
      galaxy,
      jobText: (job) => this.jobTextIn(galaxy, job),
      label: (key) => this.label(key),
      placeLabel: (id) => this.questPlaceLabelIn(galaxy, id),
    };
  }
  private taskObjective(galaxy: GalaxyNumber): string | null {
    return projectTaskObjective(this.questText(galaxy), this.state);
  }
  private questLines(galaxy: GalaxyNumber): Omit<QuestEntry, "locations">[] {
    return projectQuestLines(
      {
        ...this.questText(galaxy),
        miningMilestones: this.content.tuning.miningMilestones,
        nextGalaxyLocked: nextGalaxyLocked(galaxy, this.state.unlocked),
        openingClue: this.chapterFor(galaxy).openingClue,
        storyObjective: () => this.objectiveFor(galaxy),
        storyObjectiveIndex: () => this.objectiveIndex(galaxy),
        taskObjective: () => this.taskObjective(galaxy),
      },
      {
        ...this.state,
        progress: { ...this.state.progress, [galaxy]: this.locatedProgress(galaxy) },
      },
    );
  }
  /**
   * A galaxy's progress as quest details read it: the places its current steps reveal in flight
   * are located there as discovered ones are, with no change to discovery or the map's percent.
   */
  private locatedProgress(galaxy: GalaxyNumber): GalaxyProgress {
    const progress = this.state.progress[galaxy];
    const f = this.state.flight;
    const revealed =
      f && f.galaxy === galaxy && this.state.mode === "space"
        ? this.revealedPlaces(f).filter(({ id }) => id !== this.friendTarget(f)?.id)
        : [];
    if (!revealed.length) {
      return progress;
    }
    const ids = (station: boolean) =>
      revealed.filter(({ kind }) => (kind === "station") === station).map(({ id }) => id);
    return {
      ...progress,
      known: [...new Set([...progress.known, ...ids(false)])],
      stations: [...new Set([...progress.stations, ...ids(true)])],
    };
  }

  /**
   * Accepted tasks, introduced and unresolved story quests, and unsold chart rows,
   * derived without switching galaxies.
   */
  get quests(): readonly QuestEntry[] {
    const entries = projectQuestEntries(
      {
        placeLabel: (galaxy, id) => this.questPlaceLabelIn(galaxy, id),
        questLines: (galaxy) => this.questLines(galaxy),
      },
      Object.fromEntries(
        GALAXY_NUMBERS.map((galaxy) => [galaxy, this.locatedProgress(galaxy)]),
      ) as Record<GalaxyNumber, GalaxyProgress>,
    );
    const label = (key: LabelKey) => this.label(key);
    return [
      ...entries,
      ...GALAXY_NUMBERS.flatMap(
        (galaxy) =>
          chartsQuestEntry(
            label,
            layoutContext(this.state.progress[galaxy].geography),
            galaxy,
            this.state.progress[galaxy].unsoldCharts ?? [],
          ) ?? [],
      ),
      ...GALAXY_NUMBERS.flatMap(
        (galaxy) =>
          friendQuestEntry(label, (id) => this.questPlaceLabelIn(galaxy, id), galaxy, this.state) ??
          [],
      ),
    ];
  }
  get aboardQuestId(): string | null {
    if (!this.aboard) {
      return null;
    }
    const galaxy = this.state.flight?.galaxy;
    if (
      galaxy &&
      !this.carrying &&
      !this.state.flight?.tow &&
      friendAboard(this.state.flight, this.state.progress[galaxy])
    ) {
      return friendQuestId(galaxy);
    }
    const kind = this.carrying || this.towing ? "job" : "story";
    return (
      this.quests.find((entry) => entry.galaxy === galaxy && entry.line.kind === kind)?.id ?? null
    );
  }
  /** The current galaxy's accepted activity. */
  private get activity(): HeldActivity | undefined {
    return heldActivity(this.state.selectedGalaxy, this.state);
  }
  /** Whether Whirlpool's guided calf is away from its family: while Guide a calf is held. */
  get calfAway(): boolean {
    return heldActivity(3, this.state)?.id === "guideCalf";
  }
  /** The guided calf in this flight, for the scene. */
  get guidedCalf(): Readonly<GuidedCalf> | null {
    return this.state.mode === "space" ? (this.state.flight?.calf ?? null) : null;
  }
  get aboard(): Aboard | null {
    return aboard(this.state);
  }
  /** The Ship card's facts: what Ada carries this flight and her ship's levels and weapons. */
  get ship(): ShipState {
    const { economy, flight } = this.state;
    const { carrying, towing } = shipItemFacts(() => this.quests, this.state);
    const levels = (this.state.mode === "space" && flight?.levels) || economy.levels;
    return {
      aboard: this.aboard,
      carrying,
      engine: levels.engine,
      holodisks: Object.values(this.state.progress).filter((progress) => progress.holodisk).length,
      ore: this.state.mode === "space" ? (flight?.cargo ?? 0) : 0,
      paint: economy.paint,
      radar: levels.radar,
      shield: levels.shield,
      stardust: economy.stardust,
      towing,
      tractor: levels.tractor,
      weapons: this.weapons().map((choice) => ({
        ammo: choice.ammo,
        id: choice.id,
        level: levels.weapons[choice.id],
      })),
    };
  }
  /** Whether a tow line is attached, which refuses Travel. */
  get towing(): boolean {
    return (
      this.state.mode === "space" &&
      Boolean(this.state.flight?.tow ?? this.state.flight?.friend?.tow)
    );
  }
  /** Carrying a delivery item locks Travel while Ada is in flight. */
  get carrying(): boolean {
    if (this.state.mode !== "space" || !this.state.flight) {
      return false;
    }
    const activity = this.activity;
    return Boolean(
      (this.held?.type === "delivery" && this.held.carrying) ||
      (activity?.carrying && activityDeliveryItem(activity) !== undefined),
    );
  }
  /** Find an eligible place within both Ada's interaction range and the craft's reach. */
  private rescueRecipient(): JobTarget | null {
    const f = this.state.flight;
    if (
      !f?.tow ||
      this.state.mode !== "space" ||
      this.state.dialogue ||
      this.state.docked ||
      this.held?.type !== "rescue"
    ) {
      return null;
    }
    const { tow } = f;
    const world = flightWorldContext(f);
    const recipients = this.towPlaces(f).filter(
      (place) =>
        worldDistance(world, f.player, place) <= this.content.tuning.talkRange &&
        worldDistance(world, tow, place) <= JOB_TUNING.tow.complete &&
        !this.protectedUsePlace(f, place.id),
    );
    return nearestWorldSafePlace(world, recipients, f.player);
  }

  private taskContact(galaxy: GalaxyNumber, id: string): RescueHandoff["contact"] {
    const keeper = keeperAt(this.state, galaxy, id);
    if (keeper?.key === "archie") {
      return { name: speakerName(this.state.progress, "archie"), speaker: "archie" };
    }
    if (keeper) {
      return {
        name: stationKeeperPersonalName(keeperLayout(this.state, galaxy), galaxy, id),
        portrait: keeper.key,
        speaker: "station",
      };
    }
    const authored = this.chapterFor(galaxy).dialogue[dialogueKeys[id] ?? id]?.speaker;
    if (!authored) {
      return { name: SPEAKERS.astra.name, speaker: "astra" };
    }
    const speaker = keysOf(SPEAKERS).find((key) => SPEAKERS[key].name === authored) ?? "station";
    const portrait = keysOf(CAST).find((key) => CAST[key].name === authored);
    return { name: authored, ...(portrait === undefined ? {} : { portrait }), speaker };
  }

  private deliverRescue(flight: FlightState, recipient: JobTarget): void {
    const held = this.held;
    const tow = flight.tow;
    if (held?.type !== "rescue" || !tow) {
      return;
    }
    const craft = Object.freeze({
      ...tow,
      id: held.target.id || `job:${held.id}`,
      item: held.item,
    });
    const quest = Object.freeze({
      icon: Object.freeze({ jobType: "rescue" as const, symbol: "job" as const }),
      id: taskQuestId(flight.galaxy, held),
      itemText: held.item.replace(/^(?:an?) /u, "the "),
      name: this.jobTextIn(flight.galaxy, held).title,
    });
    const contact = Object.freeze(this.taskContact(flight.galaxy, recipient.id));
    const amount = this.finishJob(flight);
    if (amount !== undefined) {
      this.rescueHandoffs.push(
        Object.freeze({
          contact,
          craft,
          galaxy: flight.galaxy,
          ...(!isPostedLead(held)
            ? { onReceiptFinished: () => this.cueFlightReaction(flight, "rescue") }
            : {}),
          quest,
          recipient: Object.freeze(recipient),
          reward: Object.freeze({ amount, kind: "stardust" }),
        }),
      );
    }
  }

  /** What the Use button does for the held job here, if anything: Tow or Deliver. */
  private jobUse(place: string | undefined): "tow" | "deliver" | null {
    const f = this.state.flight;
    const held = this.held;
    if (!f || this.state.mode !== "space" || this.state.dialogue || this.state.docked) {
      return null;
    }
    if (!held) {
      return null;
    }
    if (
      held.type === "rescue" &&
      !f.tow &&
      !f.friend?.tow &&
      worldDistance(flightWorldContext(f), held.target, f.player) <= JOB_TUNING.tow.attach
    ) {
      return "tow";
    }
    // A delivery bound for a station or an outpost hands over with Use, before Dock.
    if (held.type === "delivery" && held.carrying && place === held.target.id) {
      return "deliver";
    }
    return null;
  }
  private rescueCraftId(): string | undefined {
    const held = this.held;
    return held?.type === "rescue" ? held.target.id || `job:${held.id}` : undefined;
  }

  private currentTaskGuidance(flight: FlightState): TaskGuidance[] {
    const progress = this.current;
    const guidance: TaskGuidance[] = [];
    const story = this.storyTaskGuidance(flight);
    if (story) {
      guidance.push(story);
    }
    const held = this.state.tasks[flight.galaxy];
    if (!held) {
      return guidance;
    }
    const task = taskQuestId(flight.galaxy, held);
    if (held.kind === "job" && held.type === "search") {
      guidance.push(taskGuidance(task, "search", `job:${held.id}`));
      return guidance;
    }
    // The marker leads to a point in space, so no line names the giver's place instead. Courier
    // run's scout does return to its giver.
    if (
      held.kind === "activity" &&
      held.courier?.scout !== "return" &&
      activityWaypoint(this.trackedTargets, flight, held)
    ) {
      return guidance;
    }
    const next = jobTarget(this.jobNavigation, flight);
    if (!next) {
      return guidance;
    }
    const { id } = next;
    const known = progress.known.includes(id) || progress.stations.includes(id);
    if (held.kind === "job" && held.type === "rescue" && flight.tow) {
      guidance.push(
        taskGuidance(task, "tow", id, {
          destination: this.placeLabelIn(flight.galaxy, id),
          item: `the ${carriedItemName(held.item).toLowerCase()}`,
        }),
      );
    } else if (
      held.kind === "job" &&
      held.type === "survey" &&
      !this.scannedSite(id) &&
      this.markerStore(flight).get(id) === "identified"
    ) {
      const name = this.canonicalPoiName(flight.galaxy, id);
      if (name) {
        const destination = `the ${name}`;
        guidance.push(taskGuidance(task, "scan", id, { destination, target: destination }));
      }
    } else if (known) {
      const destination = this.placeLabelIn(flight.galaxy, id);
      const item =
        held.kind === "job" && held.type === "delivery" && held.carrying
          ? held.item
          : held.kind === "activity" && held.carrying
            ? activityDeliveryItem(held)
            : undefined;
      if (item) {
        guidance.push(
          taskGuidance(task, "deliver", id, {
            action: this.label("deliver"),
            destination,
            item: `the ${carriedItemName(item).toLowerCase()}`,
          }),
        );
      } else {
        guidance.push(taskGuidance(task, "visit", id, { destination }));
      }
    }
    return guidance;
  }

  private storyTaskGuidance(flight: FlightState): TaskGuidance | undefined {
    const progress = this.current;
    // Phantom’s objective lazily initializes its progress. Guidance is a reader only.
    if (
      progress.resolved ||
      (flight.galaxy === 3 && progress.introduced && progress.stage === 1) ||
      (flight.galaxy === 6 && !progress.phantom)
    ) {
      return undefined;
    }
    const context = { content: this.content, flight, progress };
    const runtime = chapterRuntime(flight.galaxy);
    const objective = runtime?.objective
      ? runtime.objective(context)
      : objectiveDestination(
          flight.galaxy,
          progress,
          progress.deposited >= this.content.tuning.miningMilestones[1],
        );
    const itemTarget = questItemDestination(flight.galaxy, progress);
    const needle = this.needleMarkerObjective(flight);
    const tracked = storyTrackTarget(
      this.trackedTargets,
      flight,
      { has: (id) => progress.known.includes(id) || progress.stations.includes(id) },
      [objective, itemTarget].filter((id): id is string => id !== null),
      needle,
      () =>
        UNNAMED_OBJECTIVES[flight.galaxy].includes(this.objectiveIndex(flight.galaxy)) ||
        !progress.introduced
          ? []
          : [objective, itemTarget].flatMap((id) => {
              const place = id ? this.revealedPlace(flight, id) : null;
              return place ?? [];
            }),
    );
    // Rings, approaches, the song and the floating holodisk already have authored guidance.
    if (!tracked || needle || (tracked.id !== objective && tracked.id !== itemTarget)) {
      return undefined;
    }
    const target = tracked.id;
    // Astra points out each lamp herself.
    if (this.protectedUsePlace(flight, target) || nextLamp(flight)?.id === target) {
      return undefined;
    }
    const task = `story:${flight.galaxy}`;
    const destination = this.placeLabelIn(flight.galaxy, target);
    const action = this.placeAction(context, target);
    const item = progress.questItem ? STORY_ITEM_NAMES[progress.questItem] : undefined;
    if (item && itemTarget === target && action === "deliver") {
      return taskGuidance(task, "deliver", target, {
        action: this.useLabel({ action, id: target, kind: "place" }),
        destination,
        item: `the ${item.toLowerCase()}`,
      });
    }
    if (action === "talk") {
      const contact = this.taskContact(flight.galaxy, target);
      if (contact.speaker !== "astra") {
        // A character's marker already carries the contact's name.
        return contact.name === destination
          ? taskGuidance(task, "visit", target, { destination })
          : taskGuidance(task, "talk", target, { contact: contact.name, destination });
      }
    }
    // Interactions without a matching line retain their own authored copy.
    return action === "dock" || (!action && tracked.waypoint)
      ? taskGuidance(task, "visit", target, { destination })
      : undefined;
  }

  private withTaskGuidance(
    flight: FlightState,
    source: {
      readonly acknowledged?: boolean;
      readonly object?: string | undefined;
      readonly instruction?: { readonly task: string; readonly target: string };
    },
    commit: () => void,
  ): void {
    const previous = this.currentTaskGuidance(flight);
    const heldBefore = this.state.tasks[flight.galaxy];
    const dialogue = this.state.dialogue;
    commit();
    if (this.state.flight !== flight) {
      return;
    }
    const held = this.state.tasks[flight.galaxy];
    if (held && held.id !== heldBefore?.id && flight.taskGuidance) {
      const task = taskQuestId(flight.galaxy, held);
      flight.taskGuidance.completed = flight.taskGuidance.completed.filter(
        (link) => link.task !== task,
      );
      flight.taskGuidance.pending = flight.taskGuidance.pending.filter(
        (receipt) => receipt.task !== task,
      );
    }
    const current = this.currentTaskGuidance(flight);
    const shown = this.state.dialogue;
    // These authored exchanges explicitly name the carried item and its destination.
    const authored =
      shown && shown !== dialogue
        ? ({ grower: "workshop", salvager: "workshop", workshop: "salvagers" } as const)[
            shown.context as "grower" | "workshop" | "salvager"
          ]
        : undefined;
    const instruction =
      source.instruction ??
      (flight.galaxy === 1 && authored ? { target: authored, task: "story:1" } : undefined);
    this.recordTaskGuidance(
      flight,
      {
        ...source,
        acknowledged: Boolean(source.acknowledged || (shown && shown !== dialogue)),
        ...(instruction ? { instruction } : {}),
      },
      previous,
      current,
    );
  }

  private recordTaskGuidance(
    flight: FlightState,
    source: {
      readonly acknowledged?: boolean;
      readonly instruction?: { readonly task: string; readonly target: string };
      readonly object?: string | undefined;
    },
    previous: readonly TaskGuidance[],
    current: readonly TaskGuidance[],
  ): void {
    const receipts = flight.taskGuidance ?? { completed: [], pending: [] };
    const held = this.state.tasks[flight.galaxy];
    const activeTasks = new Set([
      ...(this.current.resolved ? [] : [`story:${flight.galaxy}`]),
      ...(held ? [taskQuestId(flight.galaxy, held)] : []),
    ]);
    commitTaskGuidance(receipts, previous, current, {
      acknowledged: source.acknowledged ?? false,
      activeTasks,
      ...(source.instruction ? { instruction: source.instruction } : {}),
      ...(source.object !== undefined ? { object: source.object } : {}),
    });
    if (receipts.completed.length || receipts.pending.length) {
      flight.taskGuidance = receipts;
    } else {
      delete flight.taskGuidance;
    }
  }

  private queueTaskGuidance(
    flight: FlightState,
    guidance: TaskGuidance,
    {
      completedObject,
      onFirstShowing,
    }: {
      readonly completedObject?: string;
      readonly onFirstShowing?: () => void;
    } = {},
  ): void {
    const text =
      completedObject === undefined
        ? guidance.text
        : `${this.repeatTaskAcknowledgement(completedObject)} ${guidance.text}`;
    this.talk.taskGuidanceCue(
      {
        category: guidance.category,
        id: this.taskGuidanceId(guidance),
        ...(onFirstShowing ? { onFirstShowing } : {}),
        relevant: () => {
          if (this.state.flight !== flight) {
            return false;
          }
          if (completedObject !== undefined) {
            const current = this.taskGuidanceAt(flight, completedObject)?.guidance;
            return current?.key === guidance.key && current.task === guidance.task;
          }
          return this.currentTaskGuidance(flight).some(
            ({ key, task }) => key === guidance.key && task === guidance.task,
          );
        },
      },
      { sendsTo: guidance.target, speaker: "astra", text },
    );
  }

  private repeatTaskAcknowledgement(object: string): string {
    if (this.scannedSite(object)) {
      return TASK_REPEAT_ACKNOWLEDGEMENT.scan;
    }
    if (object === "activity:calf") {
      return TASK_REPEAT_ACKNOWLEDGEMENT.calf;
    }
    return TASK_REPEAT_ACKNOWLEDGEMENT.done;
  }

  private taskGuidanceId({ key, task }: TaskGuidance): string {
    return `task:guidance:${task}:${key}`;
  }

  private offerChartSaleReminder(flight: FlightState, elapsed: number): void {
    const progress = this.state.progress[flight.galaxy];
    const reminder = progress.chartSaleReminder;
    if (!reminder || reminder.played || !progress.unsoldCharts?.length) {
      return;
    }
    reminder.remaining = Math.max(0, reminder.remaining - elapsed);
    if (reminder.remaining > 0) {
      return;
    }
    this.talk.flightGuidance(
      {
        id: `guidance:chart-sale:${flight.galaxy}`,
        onFirstShowing: () => {
          reminder.played = true;
        },
        relevant: () =>
          this.state.flight === flight &&
          !this.state.docked &&
          progress.chartSaleReminder === reminder &&
          Boolean(progress.unsoldCharts?.length),
      },
      { speaker: "astra", text: this.label("chartReminder") },
    );
  }

  private offerTaskGuidance(flight: FlightState): void {
    const receipts = flight.taskGuidance;
    if (
      !receipts?.pending.length ||
      this.screen !== "space" ||
      this.state.dialogue ||
      this.state.docked
    ) {
      return;
    }
    const current = this.currentTaskGuidance(flight);
    receipts.pending = receipts.pending.filter(({ key, task }) =>
      current.some((next) => next.key === key && next.task === task),
    );
    const next = receipts.pending[0];
    const guidance =
      next && current.find(({ key, task }) => key === next.key && task === next.task);
    if (!next || !guidance) {
      return;
    }
    const confirmationId = `${this.taskGuidanceId(guidance)}:confirmation`;
    if (next.confirmation === "pending") {
      this.talk.taskGuidanceCue(
        {
          category: guidance.category,
          id: confirmationId,
          onFinished: () => {
            delete next.confirmation;
          },
          relevant: () => this.state.flight === flight && receipts.pending.includes(next),
        },
        { speaker: "astra", text: TASK_GUIDANCE_COPY.confirm },
      );
    } else {
      this.queueTaskGuidance(flight, guidance, {
        onFirstShowing: () => {
          receipts.pending = receipts.pending.filter((receipt) => receipt !== next);
        },
      });
    }
  }

  /** Use for the held job: attaches the tow line or delivers to a station or an outpost. */
  private useJob(place: string | undefined): boolean {
    const use = this.jobUse(place);
    const f = this.state.flight;
    const held = this.held;
    if (!use || !f || !held) {
      return false;
    }
    if (use === "tow") {
      f.tow = { x: held.target.x, y: held.target.y };
      const tow = CONVERSATIONS.find(
        ({ trigger }) => trigger.kind === "job" && trigger.moment === "towAttached",
      );
      this.panel("tow", tow?.lines[0]?.text ?? this.label("tow"), "Astra", { category: "job" });
    } else {
      this.finishJob(f);
      this.jobCompletionPanel();
    }
    return true;
  }
  private notifyJobCompletion(
    galaxy: GalaxyNumber,
    giver: string | undefined,
    amount: number,
    completedJob = false,
  ): void {
    this.notices.notifyPayout(payoutDialogue(this.label("jobComplete"), amount), "reading");
    const flight = this.state.flight;
    const showJobBadge = completedJob && flight?.galaxy === galaxy;
    if (flight?.galaxy === galaxy) {
      this.completionCues.push({
        cue: showJobBadge ? { amount, kind: "job" } : { kind: "quest" },
        flight,
      });
    }
    this.notices.spokenNotice = {
      clock: this.notices.noticeClock,
      ...(showJobBadge ? { completionBadge: true } : {}),
      contact: giver
        ? this.taskContact(galaxy, giver)
        : { name: SPEAKERS.astra.name, speaker: "astra" },
      quest: "job",
      sequence: ++this.notices.spokenSequence,
      text: this.state.notice,
    };
  }
  /** Pays the held job and refills its board slot. Rescue acknowledgement follows the handoff. */
  private finishJob(flight: FlightState): number | undefined {
    const held = this.held;
    if (!held) {
      return undefined;
    }
    const reward = completeJob(this.jobContext(flight), this.jobStation(held), this.state);
    this.state.progress[flight.galaxy].lastCompletedStationJob = held.type;
    this.endQuestTrack(flight, taskQuestId(flight.galaxy, held));
    this.markerRegistry.forget({ store: this.markerStore(flight) }, `job:${held.id}`);
    delete flight.tow;
    if (huntsShip(held.type)) {
      releaseBounty(this.content, flight, held);
    }
    if (held.type === "bounty") {
      this.jobMoments.push("bountyComplete");
    } else if (held.type === "rematch") {
      this.cueRematch(flight.galaxy, held, "resolved");
    }
    this.state.economy.stardust += reward;
    if (held.type !== "rescue") {
      this.notifyJobCompletion(flight.galaxy, held.station, reward, true);
      this.jobMoments.push("jobComplete");
    }
    this.recordAchievement({ kind: "jobCompleted" });
    return reward;
  }
  /** A galaxy's first story place while the story's first step still explores for it. */
  private firstStoryPlace(f: FlightState): string | undefined {
    if (this.objectiveIndex(f.galaxy) !== 0) {
      return undefined;
    }
    const id = this.objectiveId(f.galaxy) ?? galaxyRoute(f.galaxy)[0];
    return id !== undefined && storyLeadPlaces(f.galaxy).includes(id) ? id : undefined;
  }

  /** Whether a place stands in the play view, by its hull. */
  private placeOnScreen(f: FlightState, id: string): boolean {
    const resolved = this.targetObject(f, id);
    return (
      resolved.state === "present" &&
      onScreen(this.playView, f.player, {
        ...worldPoint(flightWorldContext(f), f.player, resolved.object),
        radius: resolved.object.radius,
      })
    );
  }

  /** The first story place off screen before its quest starts, and whether Ada has seen it. */
  private leadPlace(f: FlightState): (Vec & { id: string; seen: boolean }) | undefined {
    const id = this.firstStoryPlace(f);
    const resolved = id === undefined ? undefined : this.targetObject(f, id);
    if (resolved?.state !== "present" || this.placeOnScreen(f, resolved.object.id)) {
      return undefined;
    }
    const { id: place, x, y } = resolved.object;
    const seen =
      this.state.progress[f.galaxy].known.includes(place) ||
      this.markerStore(f).get(place) === "identified";
    return { id: place, seen, x, y };
  }

  /**
   * The story place Astra's lead has put on the map, until Ada has found it and the story moves on
   * (gameplay/rules.md "Unfound story place").
   */
  private storyLead(f: FlightState): string | undefined {
    const progress = this.state.progress[f.galaxy];
    const id = progress.storyLead;
    return id !== undefined &&
      ((!progress.known.includes(id) && this.markerStore(f).get(id) !== "identified") ||
        this.objectiveIndex(f.galaxy) === 0)
      ? id
      : undefined;
  }

  /**
   * Astra's lead to the first story place, once the mapped share reaches the galaxy's draw or Ada
   * flies out of the charting circle, where the share stops growing. The share is measured only as
   * the explored record or the radar's reveal grows.
   */
  private offerStoryLead(f: FlightState): void {
    const progress = this.state.progress[f.galaxy];
    if (progress.storyLead !== undefined) {
      return;
    }
    const { explored } = progress;
    const { places } = radarRanges(f.levels.radar);
    if (explored !== this.storyLeadChecked?.explored || places !== this.storyLeadChecked.places) {
      this.storyLeadChecked = { explored, places };
      this.storyLeadDue ||= exploredPercent(places, explored) >= storyLeadPercent(f.galaxy, f.seed);
    }
    this.storyLeadDue ||= !withinChartingRadius(f.player);
    const place = this.storyLeadDue ? this.leadPlace(f) : undefined;
    if (!place) {
      return;
    }
    this.talk.guidancePool(storyLeadId(f.galaxy), storyLeadPool(f.galaxy, place.seen, place.id), {
      onFirstShowing: () => this.revealStoryLead(f),
      // Seen since it was queued, the place takes a line of the other set.
      relevant: () =>
        this.state.flight === f &&
        (progress.storyLead !== undefined || this.leadPlace(f)?.seen === place.seen),
    });
  }

  /** Puts the place on the map where it stands, and tracks it over nothing or the story quest. */
  private revealStoryLead(f: FlightState): void {
    const place = this.leadPlace(f);
    if (!place) {
      return;
    }
    const progress = this.state.progress[f.galaxy];
    rememberRequiredSite(progress, place.id, place);
    progress.storyLead = place.id;
    if (!this.tracking(f) || this.trackedQuestTrack(f)?.story) {
      f.track = { id: place.id, kind: "point" };
    }
  }

  /** Astra's approach instruction, followed by Penny and Ada near the marked search area. */
  private offerSearchGuidance(f: FlightState): void {
    const held = heldJob(f.galaxy, this.state);
    if (held?.type !== "search" || !held.spot) {
      return;
    }
    const area = held.target;
    const approachId = `guidance:searchApproach:${f.galaxy}:${held.id}`;
    const searchId = `guidance:searchArea:${f.galaxy}:${held.id}`;
    const approach = JOB_TUNING.search.radius + FLIGHT_GUIDANCE_TUNING.searchApproach;
    const inRange = () => worldDistance(flightWorldContext(f), area, f.player) <= approach;
    if (!inRange()) {
      return;
    }
    const relevant = () => {
      const current = heldJob(f.galaxy, this.state);
      return (
        this.state.flight === f &&
        current === held &&
        current.target === area &&
        current.spot !== undefined &&
        inRange()
      );
    };
    this.talk.flightGuidance(
      { id: approachId, once: true, relevant },
      FLIGHT_GUIDANCE_COPY.searchApproach,
    );
    if (this.state.seenConversations.includes(approachId) && !this.talk.pending(approachId)) {
      this.talk.flightGuidance(
        { id: searchId, once: true, relevant },
        FLIGHT_GUIDANCE_COPY.searchArea,
        FLIGHT_GUIDANCE_COPY.searchAreaReply,
      );
    }
  }
  /** Astra's warning when a fired attack crosses down to the low-ammo threshold. */
  private offerLowAmmoGuidance(
    f: FlightState,
    armed: { readonly ammo: number; readonly low: boolean; readonly weapon: UpgradeWeapon } | null,
  ): void {
    if (
      !armed ||
      armed.low ||
      f.weapon !== armed.weapon ||
      f.ammo[armed.weapon] >= armed.ammo ||
      !lowAmmo(armed.weapon, f)
    ) {
      return;
    }
    const { weapon } = armed;
    this.talk.flightGuidance(
      {
        id: `guidance:lowAmmo:${weapon}`,
        relevant: () => this.state.flight === f && f.weapon === weapon && lowAmmo(weapon, f),
      },
      {
        speaker: FLIGHT_GUIDANCE_COPY.lowAmmo.speaker,
        text: fill(FLIGHT_GUIDANCE_COPY.lowAmmo.text, {
          weapon: weaponName(this.content.labels, weapon),
        }),
      },
    );
  }
  /** One flight step of the held job: surveys, the tow line, the search and the hunted ship. */
  private stepJob(f: FlightState): void {
    const held = this.held;
    if (!held) {
      return;
    }
    if (held.type === "survey" && this.current.charted.includes(held.target.id)) {
      this.reconcileScannedSurvey(f, "remembered");
    } else if (held.type === "rescue" && f.tow) {
      f.tow = followTowLine(flightWorldContext(f), f.player, f.tow);
    } else if (held.type === "search") {
      if (
        !held.entered &&
        worldDistance(flightWorldContext(f), held.target, f.player) <= JOB_TUNING.search.radius
      ) {
        held.entered = true;
      }
      const { pickupRadius } = this.content.tuning.flight;
      // The lost item is touched as its glint is drawn, with the pickups' shared reach.
      if (
        held.spot &&
        pickupTouched(this.content, f, held.spot, pickupRadius, SEARCH_GLINT ?? null)
      ) {
        this.flightEvents.push({
          id: "hunt-glint",
          lostItem: true,
          type: "collected",
          ...held.spot,
        });
        this.finishJob(f);
      }
    } else if (huntsShip(held.type)) {
      placeBounty(this.content, f, held);
      if (held.type === "rematch" && this.bossHud()) {
        this.cueRematch(f.galaxy, held, "approach");
      }
    }
  }
  /**
   * One flight step of Guide a calf: the calf waits at its start with its hunter pack at the
   * midpoint home, placed again after a reset, then follows Ada and completes at the family.
   */
  private stepCalf(dt: number, f: FlightState): void {
    const activity = heldActivity(f.galaxy, this.state);
    const family = f.objects.find((o) => o.kind === "destination" && o.id === "family");
    if (activity?.id !== "guideCalf" || !activity.start || !family) {
      return;
    }
    if (!f.calf) {
      f.calf = placedCalf(family, activity.start);
      const next = randomStream(f.seed, `calf-pack:${this.current.guides ?? 0}`);
      const [fewest, most] = HUNTING_PACKS.count;
      placeHuntingPack(
        this.content,
        "hunt:calf",
        calfRouteMidpoint(family, activity.start),
        randomInt(next, fewest, most + 1),
        f,
      );
    }
    const calf = f.calf;
    const following = calf.following;
    stepCalf(flightWorldContext(f), f.galaxy, this.content.tuning.physics, dt, f.player, calf);
    if (calfHome(family, calf)) {
      delete f.calf;
      this.finishActivity(f.galaxy);
    } else if (!following && calf.following) {
      const task = taskQuestId(f.galaxy, activity);
      if (
        !f.taskGuidance?.completed.some(
          (link) => link.object === "activity:calf" && link.task === task,
        )
      ) {
        const current = this.currentTaskGuidance(f);
        this.recordTaskGuidance(
          f,
          { object: "activity:calf" },
          current.filter((next) => next.task !== task),
          current,
        );
      }
    }
  }
  private restoreCourierPosition(flight: FlightState, newFlight = false): void {
    if (flight.galaxy !== 5) {
      return;
    }
    const held = heldActivity(5, this.state);
    if (held?.id === "courierRun" && held.courier?.approach) {
      positionCourier(this.content, flight, held.courier.position);
    } else if (newFlight && this.state.progress[5].resolved) {
      const pip = flight.objects.find(({ id }) => id === ANDROMEDA_PLACES.pip);
      if (pip) {
        positionCourier(
          this.content,
          flight,
          courierRendezvous(this.content, flight, pip, ACTIVITIES[5]!.reward!),
        );
      }
    }
  }

  private advanceCourier(flight: FlightState, seconds: number): void {
    const held = heldActivity(flight.galaxy, this.state);
    if (held?.id !== "courierRun" || !held.courier?.approach) {
      return;
    }
    const result = stepCourierRun(this.content, flight, held, seconds);
    if (result.spotted) {
      this.talk.chapterCue({ speaker: "astra", text: this.label("courierPatrolSpotted") });
    }
    if (result.complete) {
      this.resetActivity(flight.galaxy);
      this.finishActivity(flight.galaxy);
    }
  }

  private readonly jobNavigation: JobNavigationContext = {
    held: () => this.held,
    jobObjective: () => this.jobObjective,
    scannableSites: (flight) => this.scannableSites(flight),
    scannedSite: (id) => this.scannedSite(id),
    state: () => this.state,
    towPlaces: (flight) => this.towPlaces(flight),
  };
  private jobIndicator(f: FlightState): IndicatorTarget | null {
    return jobIndicator(this.jobNavigation, f);
  }
  private jobMapTarget(f: FlightState): MapContext["job"] {
    return jobMapTarget(this.jobNavigation, f);
  }
  /** Landmarks and the held job's craft, search area and glint, for the scene. */
  get jobScenery(): JobScenery {
    const scenery = projectJobScenery(this.jobNavigation, this.state);
    const { flight, mode } = this.state;
    const target = flight && mode === "space" ? this.friendTarget(flight) : undefined;
    if (target?.area === undefined) {
      return scenery;
    }
    const { area: radius, id, x, y } = target;
    const glint = this.friendGlint;
    return {
      ...scenery,
      friendArea: { radius, x, y },
      glint: glint ? { id, x: glint.x, y: glint.y } : scenery.glint,
    };
  }
  /** Whether an offered generic continuation opens another page in the current dialogue flow. */
  dialogueContinues(panel: DialogueState): boolean {
    const flight = this.state.flight;
    const context = flight ? { content: this.content, flight, progress: this.current } : undefined;
    if (context?.flight.galaxy === 4 && panel.context.startsWith("needle.")) {
      return needleFollowUp(context, panel.context) !== undefined;
    }
    if (context?.flight.galaxy === 6 && panel.context === "phantom.flagshipSalvage") {
      return phantomSalvageFollows(context);
    }
    return (
      this.chapter.dialogue[panel.context]?.then !== undefined ||
      panel.context === "holodiskHandover" ||
      (context?.flight.galaxy === 5 &&
        (panel.context === "andromeda:holodisk" || panel.context === "andromeda:repaired") &&
        context.progress.holodisk)
    );
  }

  /**
   * Takes a conversation card's choice (choose), and keeps a conversation with a topic list open
   * at that list once its outcome is committed (gameplay/rules.md "Returning to the topic list").
   */
  converse(id: string): void {
    const panel = this.state.dialogue;
    const { flight } = this.state;
    if (!panel || !flight) {
      return;
    }
    // Read before the choice, whose outcome can change the lines.
    const copy = interactionCopy({ galaxy: flight.galaxy, progress: this.current }, panel);
    const before = this.thread?.next === panel ? this.thread : null;
    this.choose(id);
    if (isFriendContext(panel.context) && id === "skip") {
      this.thread = null;
      return;
    }
    const next = this.state.dialogue;
    if (next === panel) {
      return;
    }
    this.thread = hasTopicList(copy)
      ? { copies: [copy], next, root: panel }
      : before && { copies: [...before.copies, copy], next, root: before.root };
    if (!next) {
      this.finishThread();
    }
  }

  /** Reopens the thread's conversation at its topic list, with the outcome committed. */
  private finishThread(memory?: InteractionLine): void {
    const { thread } = this;
    if (thread) {
      this.keepRead(thread.root.context, { story: true });
    }
    if (thread && this.state.mode === "space") {
      this.state.dialogue = {
        ...thread.root,
        choices: [],
        finished: { copy: finishedConversation(thread.copies, memory) },
      };
    }
    this.thread = null;
  }

  choose(id: string): void {
    this.followingQuestSteps(() => this.chooseDialogue(id));
  }

  private chooseDialogue(id: string): void {
    const dialogue = this.state.dialogue;
    const flight = this.state.flight;
    if (flight && dialogue?.choices.some((choice) => choice.id === id && !choice.refused)) {
      const salvageRoute = flight.galaxy === 1 && dialogue.context === "salvager";
      this.withTaskGuidance(
        flight,
        {
          acknowledged: true,
          ...(salvageRoute
            ? {
                instruction: {
                  target:
                    id === "viaGrowers"
                      ? "growers"
                      : (dueCaptain(1, this.current)?.id ?? "workshop"),
                  task: "story:1",
                },
                object: "salvagers",
              }
            : {}),
        },
        () => this.chooseInteraction(id),
      );
    } else {
      this.chooseInteraction(id);
    }
  }

  private chooseInteraction(id: string): void {
    const dialogue = this.state.dialogue;
    if (!dialogue) {
      return;
    }
    const selected = dialogue.choices.find((choice) => choice.id === id);
    if (!selected) {
      return;
    }
    if (selected.refused) {
      const busy = this.state.tasks[this.state.selectedGalaxy];
      if (
        busy &&
        (dialogue.context.startsWith("activity:") ||
          dialogue.context.startsWith(RESCUE_LEAD_CONTEXT))
      ) {
        this.notices.refuse(
          this.label(busy.kind === "job" ? "jobBusy" : "activityBusy"),
          "reading",
        );
      }
      return;
    }
    if (
      dialogue.context === "phantom.aftermath" &&
      id === "continue" &&
      this.state.selectedGalaxy === 6 &&
      this.current.questComplete &&
      this.current.holodisk &&
      this.current.phantom
    ) {
      this.endPhantomTalk(this.current.phantom);
      return;
    }
    if (isStoryCall(dialogue.context)) {
      this.endStoryCall(dialogue.context);
      return;
    }
    if (isFriendContext(dialogue.context)) {
      this.chooseFriendStory(dialogue, id);
      return;
    }
    const context = this.chapterContext();
    if (context) {
      const { flight, progress } = context;
      const freed = progress.phantom?.freed.length ?? 0;
      const result = chapterRuntime(flight.galaxy)?.choose?.(context, dialogue, id);
      if (result !== undefined) {
        this.state.dialogue = null;
        this.applyChapterResult(result);
        const settlements = progress.phantom?.freed;
        if (flight.galaxy === 6 && freed === 0 && settlements?.length === 1) {
          const settlement = settlements[0]!;
          const point =
            flight.objects.find((object) => object.id === settlement) ??
            flight.world.notables[settlement];
          if (point) {
            this.cueFlightReaction(
              flight,
              "phantomSettlement",
              () =>
                worldDistance(flightWorldContext(flight), point, flight.player) >
                this.content.tuning.talkRange,
            );
          }
        }
        return;
      }
    }
    if (id === "optional") {
      const entry = this.chapter.dialogue[dialogue.context];
      if (entry?.optional) {
        this.panel(dialogue.context, entry.optional, entry.speaker, dialogue.presentation);
      }
      return;
    }
    const flight = this.state.flight;
    // The visit that hands over the tools says the route in its leaving lines.
    const toldLeaving = this.visit !== null && this.visit.before.stage < 3;
    if (
      dialogue.context === "salvager" &&
      flight?.galaxy === 1 &&
      this.current.stage === 3 &&
      this.current.questItem === "parts"
    ) {
      if (id === "viaGrowers" && this.current.known.includes("growers")) {
        this.current.sunflowerViaGrowers = true;
        if (!toldLeaving) {
          this.sunflowerApproachCue(flight, SUNFLOWER_APPROACH_COPY.growersGuidance, true);
        }
      } else if (
        id === "continue" &&
        dialogue.choices.some((choice) => choice.id === "viaGrowers")
      ) {
        delete this.current.sunflowerViaGrowers;
        if (!toldLeaving) {
          this.sunflowerApproachCue(flight, SUNFLOWER_APPROACH_COPY.directGuidance, false);
        }
      }
    }
    if (dialogue.context === "activity:courier" && (id === "scout" || id === "escort")) {
      this.takeActivity(ANDROMEDA_PLACES.pip, id);
      return;
    }
    if (dialogue.context.startsWith(RESCUE_LEAD_CONTEXT) && id === "take") {
      this.takeRescueLead(dialogue.context.slice(RESCUE_LEAD_CONTEXT.length));
      return;
    }
    const offered = /^activity:(.+)$/.exec(dialogue.context);
    if (offered && id === "take") {
      this.takeActivity(offered[1]!);
      return;
    }
    const activePlace = /^activityActive:(.+)$/u.exec(dialogue.context)?.[1];
    if (activePlace && id === "dock") {
      if (
        flight &&
        this.screen === "space" &&
        !this.state.docked &&
        heldActivity(flight.galaxy, this.state)?.place === activePlace
      ) {
        const refusal = this.dockRefusal(activePlace, flight);
        if (refusal) {
          this.refuseUse(refusal);
        } else {
          this.dock(activePlace, flight);
          if (this.state.docked === activePlace) {
            this.state.dialogue = null;
          }
        }
      }
      return;
    }
    if (activePlace && id === "drop") {
      this.state.dialogue = {
        choices: [
          { id: "confirmDrop", label: this.label("jobDrop") },
          { id: "cancel", label: this.label("jobDropCancel") },
        ],
        context: "activityDrop",
        text: this.jobObjective ?? "",
        title: this.label("activityDrop"),
      };
      return;
    }
    if (dialogue.context === "activityDrop" && id === "confirmDrop") {
      this.dropHeldActivity(this.state.selectedGalaxy);
      this.state.dialogue = null;
      return;
    }
    if (dialogue.context === "holodiskHandover") {
      this.holodiskMoment();
      return;
    }
    // A panel that hands on to another speaker's shows it next, one speaker a panel.
    const next = id === "continue" ? this.chapter.dialogue[dialogue.context]?.then : undefined;
    if (next) {
      this.exchange(next);
      return;
    }
    this.state.dialogue = null;
    if (flight && dialogue.context === "visitors") {
      this.startCartwheelApproachIfDue(flight);
    }
  }
  /** Start: galaxy one's home opening, then the prologue, until the first flight begins. */
  start(): void {
    if (this.screen !== "start" || this.canContinue) {
      return;
    }
    this.state.progress[1].opened = false;
    this.startShown = false;
    this.beginVisit();
  }
  /**
   * Continue: a flight saved mid-flight resumes exactly as saved; otherwise a home visit, any
   * waiting home scene first, then Ada's room page.
   */
  continueGame(): void {
    if (this.screen !== "start" || !this.canContinue) {
      return;
    }
    this.startShown = false;
    if (this.heldFlight) {
      Object.assign(this.state, this.heldFlight);
      this.heldFlight = null;
      if (this.noticeInlineText === undefined) {
        const { docked, notice } = this.state;
        const inlineText =
          savedPayoutText(this.label("chartsSold"), notice) ??
          (docked ? savedPayoutText(this.label("jobComplete"), notice) : undefined);
        if (inlineText) {
          this.notices.noticeClock = { ...this.notices.noticeClock, inlineText, payout: true };
        }
      }
      this.stationTalkVisit = null;
      if (this.state.docked || this.state.dialogue) {
        this.openVisit();
      }
      const { docked, flight } = this.state;
      if (flight) {
        if (this.state.dialogue) {
          this.state.dialogue = this.restoreActivityDialogue(flight, this.state.dialogue);
        }
        keepMinedOre(this.current, flight);
        const claim = this.current.claim;
        if (flight.galaxy === 2 && claim?.phase === "active") {
          holdCartwheelClaimField(flight, claim.fieldId);
        }
        prepareSunflowerBoss(this.bossPlacement, this.current, flight);
        prepareCartwheelClaim(this.bossPlacement, this.current, flight);
        recoverLegacyQuestGuards(questGuardPlacementContext(this.content, flight));
        prepareWhirlpoolDisk(this.bossPlacement, this.whirlpoolPendingPanel, this.current, flight);
      }
      if (docked && flight && !this.greeting) {
        const saved = flight.stationWelcome;
        this.greeting = resolveStationGreeting(this.state, flight.galaxy, docked, {
          continuing: true,
          ...(saved?.station === docked ? { savedLines: saved.lines } : {}),
          services: this.stationServices,
        });
      }
      this.beginConversations();
      const chapter = this.chapterContext();
      if (chapter) {
        if (chapter.flight.galaxy === 5 && this.current.redact) {
          reserveAndromedaRelaySite(chapter.flight, this.current.redact.relay);
        }
        chapterRuntime(chapter.flight.galaxy)?.init?.(chapter);
        prepareRedact(this.bossPlacement, chapter);
        if (chapter.flight.galaxy === 4 && dueCaptain(4, this.current)) {
          prepareNeedleBoss(this.bossPlacement, chapter);
        }
        if (chapter.flight.galaxy === 6) {
          this.resolvePhantomSurrender(chapter);
          this.resumePhantomTalks(chapter.flight);
        }
      }
      // Restoring legacy outcomes does not celebrate them again. A survey still
      // waiting for its first payout can complete during reconciliation.
      this.completionCues = [];
      if (flight) {
        this.restoreCourierPosition(flight);
        this.reconcileScannedSurvey(flight, "remembered");
        this.clearRemovedTracking(flight);
      }
      if (flight) {
        this.startCartwheelApproachIfDue(flight);
      }
      if (this.resumeHeldStory()) {
        return;
      }
      // A legacy holodisk moment without a cursor resumes from its first page.
      if (this.state.dialogue?.context === HOLODISK_MOMENT) {
        this.holodiskMoment();
      }
      return;
    }
    if (!this.resumeHeldStory()) {
      this.beginVisit();
    }
  }
  /**
   * Restart clears story progress, galaxies, holodisks, Stardust and purchases and replays from
   * Start. Device settings are stored apart from the save.
   */
  restart(): void {
    if (this.screen !== "start") {
      return;
    }
    const achievements = structuredClone(this.state.achievements);
    reconcileCampaignAchievements(
      { ...this.state, achievements },
      this.heldFlight?.flight ?? this.state.flight,
    );
    // Retired Penny point IDs belong to the old campaign.
    achievements.found = [];
    achievements.sensed = [];
    this.state = { ...newGameState(), achievements };
    // The director follows the new campaign's list; the old list stays with its saved documents.
    this.talk.restart(this.state.seenConversations);
    this.achievementCelebrations.restore();
    this.hasDocked = false;
    this.jobMoments = [];
    this.completionCues = [];
    this.greeting = null;
    this.stationTalkVisit = null;
    this.droppedStationJob = null;
    this.rescueHandoffs = [];
    this.suspendedInteraction = null;
    this.pickupFeedback = [];
    this.depletionContinuation = false;
    this.playedInterludes.clear();
    this.heldFlight = null;
    this.heldStory = null;
    this.changedReplayFrom = undefined;
    this.unlockFlight = null;
    this.story = null;
    this.choosingReplay = false;
    this.closeSelection();
    this.startShown = true;
  }
  /** Next, or the page's named action; on the sleep scene, a tap once its skip delay passes. */
  storyNext(): void {
    if (this.sleeping && this.slept < OVERNIGHT_SLEEP.skipAfterSeconds) {
      return;
    }
    if (
      this.story &&
      this.screen === "story" &&
      !this.choosingReplay &&
      !currentPage(this.story).choices
    ) {
      const changed = this.changedReplayFrom !== undefined;
      this.changedReplayFrom = undefined;
      this.moveStory(advance(this.story));
      if (changed) {
        this.recordAchievement({ kind: "differentReplayAdvanced" });
      }
    }
  }
  /** A choice page's choice, by its index. */
  storyChoose(index: number): void {
    const position = this.story;
    if (!position || this.screen !== "story" || !Number.isInteger(index) || index < 0) {
      return;
    }
    if (this.choosingReplay) {
      const galaxy = this.replayChapters[index];
      if (galaxy !== undefined) {
        this.choosingReplay = false;
        this.showScene(
          replayChapterScene(this.content, galaxy),
          [...position.trail, stepOf(position)],
          true,
        );
      }
      return;
    }
    if (this.roomPage) {
      if (index === 0 && this.replayChapters.length > 0) {
        this.choosingReplay = true;
      }
      return;
    }
    const choice = shownChoices(position)[index];
    if (!choice) {
      return;
    }
    const { effect, replayGalaxy } = position.scene;
    const galaxy =
      replayGalaxy ?? (effect && effect.kind !== "prologue" ? effect.galaxy : undefined);
    if (
      galaxy !== undefined &&
      choice.next &&
      (position.page === "opening" || position.page === "resolution")
    ) {
      const progress = this.state.progress[galaxy];
      const previous = progress.earthAnswers?.[position.page];
      this.changedReplayFrom =
        replayGalaxy !== undefined && previous !== choice.next ? previous : undefined;
      progress.earthAnswers = { ...progress.earthAnswers, [position.page]: choice.next };
    }
    this.moveStory(advance(position, index));
  }
  storyPrevious(): void {
    if (this.choosingReplay) {
      this.choosingReplay = false;
      return;
    }
    if (this.story && this.screen === "story" && canGoBack(this.story)) {
      if (currentPage(this.story).sleep) {
        this.playedInterludes.add(this.story.scene);
      }
      let previous = goBack(this.story);
      while (currentPage(previous).sleep && canGoBack(previous)) {
        previous = goBack(previous);
      }
      if (this.story.scene.replayGalaxy !== undefined && previous.page === "room") {
        this.finishReplay(this.story);
      } else if (!currentPage(previous).sleep) {
        this.changedReplayFrom = undefined;
        this.story = previous;
        this.showPage();
      }
    }
  }
  /** Skip follows Next through scene boundaries, stopping for an explicit unresolved choice. */
  storySkip(): void {
    const from = this.story;
    if (!from || this.screen !== "story" || this.sleeping || this.choosingReplay) {
      return;
    }
    if (from.scene.replayGalaxy !== undefined) {
      this.finishReplay(from);
      return;
    }
    const visited = new Set<string>();
    while (this.story && this.screen === "story") {
      const position = this.story;
      const page = currentPage(position);
      if (page.choices?.length) {
        return;
      }
      const key = `${position.scene.id}:${position.page}`;
      if (visited.has(key)) {
        throw new Error(`Story continuation cycle at ${key}`);
      }
      visited.add(key);
      this.moveStory(advance(position));
    }
  }

  /**
   * Right (1) and Left (-1): the ship to the next or previous open galaxy in route order,
   * skipping locked ones; at either end it stays. The panel returns to the ship's galaxy.
   */
  stepGalaxy(delta: 1 | -1): void {
    if (this.selection === null || !this.galaxyMapOpen) {
      return;
    }
    this.finishRouteFlight();
    this.viewing = null;
    for (let at = this.selection + delta; at >= 1 && at <= GALAXY_COUNT; at += delta) {
      if (this.isUnlocked(galaxyAt(at as RoutePosition))) {
        this.selection = at as RoutePosition;
        return;
      }
    }
  }
  /**
   * A tap or focus on a route position's marker: an open galaxy takes the ship there; a locked
   * one shows its panel while the ship stays.
   */
  viewGalaxy(position: RoutePosition): void {
    if (this.selection === null || !this.galaxyMapOpen) {
      return;
    }
    this.finishRouteFlight();
    if (this.isUnlocked(galaxyAt(position))) {
      this.selection = position;
      this.viewing = null;
    } else {
      this.viewing = position;
    }
  }
  /**
   * The local map's Galaxies: the galaxy map over the paused flight, its ship on the galaxy Ada is
   * flying in. Refused in danger (galaxiesAvailable); towing never refuses it. `goHome` when Use's
   * Go home opens it.
   */
  openGalaxyMap(goHome = false): boolean {
    if (!this.inDanger && this.reopenInteraction()) {
      return false;
    }
    const f = this.state.flight;
    if (this.state.mode !== "space" || !f || this.state.dialogue || this.state.docked) {
      return false;
    }
    if (this.inDanger) {
      this.notices.refuseAs("danger");
      return false;
    }
    this.selection = ROUTE_POSITION[this.state.selectedGalaxy];
    this.viewing = null;
    this.galaxyMapInFlight = true;
    this.galaxyMapByGoHome = goHome;
    return true;
  }
  /** Stay here, and the galaxy map's close X, back and Escape in flight: the local map again. */
  private closeGalaxyMapInFlight(): void {
    if (this.galaxyMapInFlight) {
      this.galaxyMapInFlight = false;
      this.selection = null;
      this.viewing = null;
    }
  }
  /**
   * The galaxy map's close X, back and Escape, one step back: in flight, the local map or the
   * flight it opened from; at boarding, the last boarding page, with its run's Previous intact.
   */
  closeGalaxyMap(): void {
    if (this.galaxyMapShownInFlight) {
      this.closeGalaxyMapInFlight();
    } else if (this.screen === "selector" && this.boardedFrom) {
      const from = this.boardedFrom;
      this.closeSelection();
      this.story = from;
      this.showPage();
    }
  }
  /**
   * Leaves the galaxy map at boarding; an unlock flight it showed is done. Every flight start
   * passes here, so a galaxy map opened in a flight that ended otherwise never reopens.
   */
  private closeSelection(): void {
    if (this.selection !== null && !this.galaxyMapInFlight) {
      this.endUnlockFlight();
    }
    this.galaxyMapInFlight = false;
    this.selection = null;
    this.viewing = null;
    this.boardedFrom = null;
  }
  /** Ends the unlock flight, or skips it: the ship on the farthest galaxy it opened. */
  finishRouteFlight(): void {
    if (this.unlockFlight && this.screen === "selector") {
      this.selection = this.unlockFlight.to;
      this.viewing = null;
      this.endUnlockFlight();
    }
  }
  private endUnlockFlight(): void {
    this.unlockFlight = null;
    delete this.state.newGalaxies;
  }
  /** Whether the galaxy map marks the galaxy: Ada can pay for one of its projects now. */
  projectToFund(galaxy: GalaxyNumber): boolean {
    return this.dockedServices.projectToFund(galaxy);
  }
  /** Whether only the home resolution of the galaxy before it on the route keeps `galaxy` locked. */
  opensAfterHome(galaxy: GalaxyNumber): boolean {
    return (
      !this.isUnlocked(galaxy) &&
      GALAXY_NUMBERS.some((id) => unlockedBy(id).includes(galaxy) && this.goHomeDue(id))
    );
  }
  /** The galaxy map's refused Jump press on a locked galaxy: Astra answers it. */
  refuseLockedJump(): void {
    const galaxy = this.galaxyMapSelection;
    if (galaxy !== null && !this.isUnlocked(galaxy)) {
      this.notices.refuseAs(this.opensAfterHome(galaxy) ? "lockedHome" : "locked");
    }
  }
  /**
   * Jump: the selected galaxy's flight; a locked galaxy refuses. In flight, Stay here on the
   * galaxy Ada is flying in closes the galaxy map and resumes the same flight; another galaxy
   * ends the flight, story progress saved, and starts its own.
   */
  jump(): boolean {
    const galaxy = this.galaxyMapSelection;
    this.dropStrandedInteraction();
    if (this.suspendedInteraction && galaxy !== this.suspendedInteraction.galaxy) {
      return false;
    }
    if (galaxy === null || !this.isUnlocked(galaxy)) {
      return false;
    }
    if (this.galaxyMapStays) {
      this.closeGalaxyMapInFlight();
      return true;
    }
    if (this.galaxyMapShownInFlight) {
      this.endFlight();
    }
    this.startGalaxy(galaxy);
    return true;
  }
  /**
   * Earth: Ada's room, at boarding without a jump; in flight it ends the flight, story progress
   * saved and no sleep scene.
   */
  leaveCockpit(): void {
    if (this.galaxyMapShownInFlight) {
      this.returnHome();
    } else if (this.screen === "selector") {
      this.closeSelection();
      this.beginVisit();
    }
  }
  private get storyLabels(): StoryLabels {
    return { next: this.label("next"), pickUpRock: this.label("pickUpRock") };
  }
  /**
   * A home visit: waiting scenes, then Ada's room; an empty visit adds Penny's line. `trail`
   * continues a story run that leads into the visit; a visit from the start screen or galaxy
   * selection starts one.
   */
  private beginVisit(trail: readonly StoryStep[] = [], startsRun = trail.length === 0): void {
    this.closeSelection();
    this.showScene(
      waitingEarthScene(this.content, this.state) ??
        visitRoomScene(this.content, this.storyLabels, this.state.prologueSeen, trail, true),
      trail,
      startsRun,
    );
  }
  /**
   * A scene's first page; `trail` carries the story run's earlier pages. A run starts with an
   * empty trail, or with the one page whose named action ended the run before it.
   */
  private showScene(
    scene: Scene,
    trail: readonly StoryStep[] = [],
    startsRun = trail.length === 0,
  ): void {
    this.changedReplayFrom = undefined;
    this.story = storyStart(scene, trail);
    if (startsRun && !this.simulating) {
      this.playedInterludes.clear();
      this.runs += 1;
      this.runScenes = this.chainedScenes(scene);
      this.run = {
        id: `${scene.id}#${this.runs}`,
        pages: [...trail.map(stepPage), ...this.runScenes.flatMap(({ pages }) => pages)].flatMap(
          pageVariants,
        ),
      };
    }
    this.showPage();
  }
  /** The story run on show, and how many have started. */
  private run: StoryRun = { id: "", pages: [] };
  /** The story run's scenes in the order it chains them. */
  private runScenes: readonly Scene[] = [];
  private runs = 0;
  /** A copy that follows a run's scenes without starting runs of its own. */
  private simulating = false;
  /**
   * Every scene the run starting at scene chains by the default path, as moveStory follows it:
   * each scene's end applies its effect to a copy of the state, which picks the next.
   */
  private chainedScenes(scene: Scene): readonly Scene[] {
    if (scene.replayGalaxy !== undefined) {
      return [scene];
    }
    const copy = new GameModel(
      this.content,
      this.entropy,
      this.saveRestore,
      JSON.stringify(this.state),
    );
    copy.simulating = true;
    copy.depletionContinuation = this.depletionContinuation;
    copy.startShown = false;
    copy.story = storyStart(scene);
    const scenes = [scene];
    // A run chains only a few scenes; the bound only guards a cycle.
    for (let steps = 0; copy.story && steps < 32; steps++) {
      const end = sceneEnd(copy.story);
      if (atRunEnd(end) && !copy.depletionContinuation) {
        break;
      }
      copy.story = end;
      copy.moveStory(null);
      if (copy.story) {
        scenes.push(copy.story.scene);
      }
    }
    return scenes;
  }
  private showPage(): void {
    this.slept = 0;
    if (this.story && currentPage(this.story).announces) {
      this.state.announceGalaxy = false;
    }
    if (this.story && currentPage(this.story).projects !== undefined) {
      delete this.state.projectReminder;
    }
  }
  /** Seconds the sleep scene on show has played; any other page resets it. */
  private slept = 0;
  get sleeping(): boolean {
    return Boolean(this.story && this.screen === "story" && currentPage(this.story).sleep);
  }
  /** Plays the sleep scene on, moving to morning once its `sleepSeconds` are up. */
  storyTick(sleepSeconds: number, seconds: number): void {
    if (!this.sleeping || !isPositive(seconds)) {
      return;
    }
    this.slept += seconds;
    if (this.slept >= sleepSeconds) {
      this.moveStory(advance(this.story!));
    }
  }
  /**
   * Moves to a page, or past a scene's end to what the scene leads to. The scene's effect applies
   * as it ends; the next scene continues the story run's trail unless the run ended there.
   */
  private moveStory(next: StoryPosition | null): void {
    const position = this.story;
    if (position && currentPage(position).sleep) {
      this.playedInterludes.add(position.scene);
    }
    const destination =
      next && currentPage(next).sleep && this.playedInterludes.has(next.scene)
        ? advance(next)
        : next;
    if (destination) {
      this.story = destination;
      this.showPage();
      return;
    }
    if (!position) {
      return;
    }
    if (position.scene.replayGalaxy !== undefined) {
      this.finishReplay(position);
      return;
    }
    const ended = position.scene;
    const trail = this.depletionContinuation
      ? [...position.trail, stepOf(position)]
      : runTrail(position);
    const startsRun = Boolean(ended.endsRun) && !this.depletionContinuation;
    this.applyEffect(ended);
    if (ended.lead === "home") {
      this.showScene(
        waitingEarthScene(this.content, this.state) ??
          visitRoomScene(this.content, this.storyLabels, this.state.prologueSeen, trail, false),
        trail,
        startsRun,
      );
    } else if (ended.lead === "visit") {
      this.beginVisit(trail, startsRun);
    } else if (ended.lead === "board") {
      const reminder = dueProjectReminder(this.state);
      if (reminder === undefined) {
        delete this.state.projectReminder;
      }
      this.showScene(
        boardingScene(
          this.content,
          this.state.announceGalaxy,
          roomBackground(trail.map(stepPage)),
          reminder,
        ),
        trail,
        startsRun,
      );
    } else if (ended.lead === "flight") {
      // Back to the flight the moment paused.
      this.story = null;
      const moment = this.state.dialogue;
      if (moment?.context === HOLODISK_MOMENT) {
        this.state.dialogue = null;
        if (
          ended.id === "holodisk" &&
          position.page === "holodisk:memory" &&
          this.state.selectedGalaxy === 4 &&
          this.current.holodisk &&
          holodisksHeld(this.state.progress) >= ARCHIE_NAMED.holodisks
        ) {
          this.current.needleMemoryRead = true;
        }
        if (this.phantomAfterDiskDue()) {
          this.showPhantomAftermath();
        } else if (this.thread?.next === moment) {
          const { speaker = "", text } = ended.pages.at(-1)!;
          this.finishThread({ speaker, text });
        }
      }
    } else {
      this.openSelection(position);
    }
  }
  private finishReplay(position: StoryPosition): void {
    const index = position.trail.findLastIndex(({ page }) => page === "room");
    const room = position.trail[index];
    if (room) {
      this.showScene(room.scene, position.trail.slice(0, index), true);
    }
  }
  private applyEffect(scene: Scene): void {
    const effect = scene.effect;
    if (
      (effect?.kind === "opened" && this.state.progress[effect.galaxy].opened) ||
      (effect?.kind === "resolved" && this.state.progress[effect.galaxy].resolved) ||
      (effect?.kind === "prologue" && this.state.prologueSeen)
    ) {
      return;
    }
    if (effect?.kind === "opened") {
      this.state.progress[effect.galaxy].opened = true;
    } else if (effect?.kind === "resolved") {
      this.state.progress[effect.galaxy].resolved = true;
      this.state.projectReminder = effect.galaxy;
      this.unlockNext(effect.galaxy);
    } else if (effect?.kind === "prologue") {
      this.state.prologueSeen = true;
    }
    this.achievementCelebrations.sync();
  }
  /** Records an achievement event from a system that counts toward one (data/achievements.ts). */
  recordAchievement(event: AchievementEvent): void {
    this.achievementCelebrations.record(event);
  }
  get achievementUnlockedPercent(): number {
    return achievementUnlockedPercent(this.state.achievements);
  }
  /** The Achievements card's entries, in Gameplay's table order. */
  get achievements(): readonly AchievementView[] {
    return achievementViews(achievementTotals(this.state.progress), this.state.achievements);
  }
  /**
   * Galaxy selection, the ship on the galaxy Ada last flew in, from which the first boarding
   * after an unlock flies it to the farthest new one. `from` is the story page it opened from,
   * which its close X shows again.
   */
  private openSelection(from: StoryPosition): void {
    this.depletionContinuation = false;
    this.boardedFrom = from;
    this.story = null;
    this.viewing = null;
    this.selection = ROUTE_POSITION[this.state.selectedGalaxy];
    const opened = this.state.newGalaxies?.map((id) => ROUTE_POSITION[id]);
    this.unlockFlight = opened
      ? { from: this.selection, opened, to: Math.max(...opened) as RoutePosition }
      : null;
  }
  saveDocument(): GameSave {
    this.dropStrandedInteraction();
    this.pullLoadout();
    return saveSnapshot(
      {
        changedReplayFrom: this.changedReplayFrom,
        depletionContinuation: this.depletionContinuation,
        emergency: (scene) => this.emergencyReferences.get(scene),
        heldFlight: this.heldFlight,
        pendingInteraction: this.suspendedInteraction,
        story: this.story ? { position: this.story, slept: this.slept } : this.heldStory,
      },
      this.notices.spokenNoticeShowing?.completionBadge
        ? { ...this.state, notice: "" }
        : this.state,
    );
  }
  save(): string {
    return JSON.stringify(this.saveDocument());
  }
}
