/** The model: Phaser-free state, rules and procedural systems, and the types they share. */
export { activityOfferName, heldActivity, validActivity } from "./activities.ts";
export { validAllyVisit, validMetAllies } from "./allyVisitState.ts";
export { rollAsteroidLoot } from "./asteroidLoot.ts";
export { ASTEROID_SHAPES, drawnSilhouette, rockFrame, scenerySilhouette } from "./asteroids.ts";
export { galaxyRoute, newGameState } from "./campaignState.ts";
export { validCartwheelApproach } from "./cartwheel/approach/index.ts";
export { chartingDashesNear } from "./chartingLine.ts";
export { chartsQuestId } from "./chartSales.ts";
export { type ChunkCache, planChunkCaches } from "./chunkCaches.ts";
export {
  conversationRead,
  type InteractionContext,
  InteractionConversation,
  interactionCopy,
  linearDialogueContinuation,
} from "./conversations/interaction/index.ts";
export { closestOnSegment, type Parts, partsReach, worldParts } from "./convex.ts";
export {
  type Current,
  flowFraction,
  pointOnCurrent,
  streakFrame,
  worldCurrentsNear,
  worldNearestOnCurrent,
} from "./currents.ts";
export { debrisFrameIndex, debrisPieceIndex, wearsWheelRim } from "./debrisBody.ts";
export {
  carriesStardust,
  discoveryStardust,
  isDiscoveryCache,
  rollAmmoDrop,
  rollEnemyDrop,
  rollSalvageDrop,
  splitResourcePickup,
} from "./drops.ts";
export { taughtLance } from "./earlyEncounterRuntime.ts";
export {
  type EdgeMarker,
  edgeMarkerKind,
  edgePoint,
  GAME_AREA,
  gameAreaPoint,
  inGameArea,
} from "./edgeMarkers.ts";
export { BEAM_TIMING } from "./enemyBeamState.ts";
export { enemyHull, enemyPartOutline, enemyPhysicalBody, enemyReachAbove } from "./enemyBody.ts";
export { enemyEquipmentDefinition } from "./enemyEquipment.ts";
export { capHull } from "./enemyHullRecovery.ts";
export {
  EXCHANGE_AMOUNTS,
  type ExchangeAmount,
  type ExchangeRefusal,
  type ExchangeResource,
  type ImmediateExchangeOrder,
  type ImmediateExchangePreview,
  type ImmediateExchangeResult,
} from "./exchange.ts";
export {
  dropRetiredExplorationSites,
  validExplorationSites,
  validExplorationState,
} from "./explorationState.ts";
export {
  CHARTING_RADIUS,
  EXPLORED_CELL,
  recordFlownPath,
  validExploredRecord,
} from "./explored.ts";
export {
  armDirection,
  armPoint,
  placeFreed,
  scatterLayout,
  storyPlacePoint,
  type TrailArm,
  type TrailLayout,
  trailLayout,
  type TrailPlace,
} from "./featureTrails.ts";
export { flyAlong, type FlyingShip, shipInView } from "./friendlyFlight.ts";
export { GLIM_MOORED, glimHome, glimShip } from "./friendStories/glim.ts";
export type { FriendSceneView } from "./friendStories/index.ts";
export { friendBobbinRings, reedFacing } from "./friendStories/reed.ts";
export { validFriendProgress } from "./friendStories/saved.ts";
export { friendPointId } from "./friendStories/types.ts";
export { requiredFrigateEscortId } from "./frigateEscorts.ts";
export { freshGalaxyGeography, layoutContext, validGalaxyGeography } from "./galaxyGeography.ts";
export {
  ACTIVE_CHUNK_RADIUS,
  archivedObjectIds,
  encounterOf,
  liveEnemy,
  persistentObject,
} from "./geography.ts";
export { type GainSnapshot, gainSnapshot, type ItemGain, itemGains } from "./itemGains.ts";
export {
  acceptJob,
  type BoardContext,
  completeJob,
  heldJob,
  type JobBook,
  nearestSafePlace,
  pullTow,
  stationBoard,
} from "./jobs.ts";
export { type KeeperKey, type StationGreeting } from "./keepers.ts";
export {
  chartLandmarks,
  isLandmark,
  landmarkById,
  landmarkSites,
  namesLandmark,
} from "./landmarks.ts";
export {
  CHARTING_ORIGIN,
  type LocalMap,
  type MapPlace,
  type MapPlaceType,
  type MapTrackFace,
  mapTravelTooClose,
  type PlaceTag,
  placeType,
} from "./map.ts";
export { markerObjectTracked, validMarkerActors, validTargetKnowledge } from "./markerKnowledge.ts";
export { validMinedOre } from "./minedOre.ts";
export { nosePoint, SHIP_NOSE, shipHeading, shipSilhouette } from "./nose.ts";
export { ORE_FIELD_ROLE, type OreField, oreFieldOfRock, worldOreFieldsNear } from "./oreFields.ts";
export { type PennyMarker } from "./pennyMarkers.ts";
export { discoveryCacheReach, orePickupFrameSize, stardustPickupFrameSize } from "./pickupBody.ts";
export { projectileOpacity } from "./playerProjectiles.ts";
export { holodisksHeld } from "./progress.ts";
export { canFundProject, projectFunded } from "./projects.ts";
export { activityQuestId, type QuestEntry, type QuestObjective } from "./questDetails.ts";
export { type ContextQuestDetails } from "./questObjectLinks.ts";
export { storyBossOver } from "./requiredCaptains.ts";
export { requiredPlanConsistent, requiredPlanObjects } from "./requiredEncounterPlans.ts";
export { requiredRolePlanConsistent } from "./requiredRolePlans.ts";
export { type CourseClock, courseTimeText } from "./ringCourseClock.ts";
export { seededRockOre } from "./rockLoot.ts";
export { rockPassing } from "./rockPassage.ts";
export { MOVING_ROCK_PREFIX } from "./rockRicochet.ts";
export { routeGuardEvidence } from "./routeGuardEvidence.ts";
export { SAVE_VERSION, type SaveRestore } from "./saveSchema.ts";
export { type ScanOutcome, type ScanQuestIdentity } from "./scanOutcomes.ts";
export {
  readShipHeadingContract,
  SHIP_HEADINGS,
  type ShipHeadingContract,
} from "./shipHeadingContract.ts";
export { hullOffset } from "./shipPhysics.ts";
export {
  fill,
  itemAbout,
  itemName,
  onSale,
  packCount,
  type ShopItem,
  type ShopRow,
  shopRowState,
  stationShopRows,
  stationStock,
  weaponName,
} from "./shop.ts";
export {
  currentPage,
  openingScene,
  resolutionScene,
  roomBackground,
  showsStoryNext,
  type StoryChoice,
  type StoryPage,
} from "./storybook.ts";
export { readStoryCursor } from "./storyCursor.ts";
export { storyLeadPlaces } from "./storyLead.ts";
export { canReplayEarthChapter, resolveStoryScene } from "./storyScenes.ts";
export {
  drawnHeading,
  drawnStoryShips,
  hubBay,
  hubWorn,
  isCartwheelDockingTalkPage,
  validStoryCraft,
} from "./storyShips.ts";
export { type TargetMarker } from "./targetMarkers.ts";
export { fillDialogueSlot } from "./taskDialogue.ts";
export {
  type Aboard,
  type AmmoCounts,
  type AnyRequiredEncounterPlan,
  type DialogueState,
  type EconomyState,
  type FlightEvent,
  type FlightInput,
  type FlightState,
  type GalaxyProgress,
  type GameSave,
  type GameState,
  type JobTarget,
  type PersistentWorldState,
  type RequiredEncounterPlan,
  type RequiredRoleEncounterPlan,
  type ShipItemFact,
  type SpaceObject,
  type UpgradeLevels,
  type UseAction,
  type UseOffer,
} from "./types.ts";
export { applyUpgrade, chooseAmmoPack, chooseUpgrade, type UpgradeGift } from "./upgradeDrops.ts";
export { newEconomy, shipTuning } from "./upgrades.ts";
export { chunkCoordinates, validVisitedPages } from "./visited.ts";
export { type WeaponImpact } from "./weaponImpacts.ts";
export {
  addPacks,
  addWeaponGrant,
  addWorldAmmo,
  clampAmmo,
  noAmmo,
  UPGRADE_WEAPONS,
} from "./weapons.ts";
