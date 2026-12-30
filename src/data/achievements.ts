import { GALAXY_ID, ROUTE } from "./galaxies.ts";
import { galaxyProjects } from "./projects.ts";
import { galaxyCard } from "./storybook.ts";
import type { GalaxyNumber } from "./types.ts";

/** Celebrations that wait for flight to resume after an Earth or station scene. */
export const DEFERRED_FLIGHT_ACHIEVEMENTS = ["aDifferentWay", "portOfCall", "stillFlying"] as const;
export type DeferredFlightAchievement = (typeof DEFERRED_FLIGHT_ACHIEVEMENTS)[number];

/** What one flight's combat can earn, each saved as a flag of its name. */
export const FEATS = ["notAScratch", "threeForOne", "quickWork"] as const;
export type Feat = (typeof FEATS)[number];

/** Defeats and seconds of play within one flight for Quick Work. */
export const QUICK_WORK = { defeats: 10, seconds: 10 } as const;
/** Enemies one Heavy Missile destroys for Three for One. */
export const MISSILE_DEFEATS = 3;

export type AchievementGoal =
  | { readonly kind: "prologue" }
  | { readonly kind: "differentReplay" }
  /** Landmarks charted across all six galaxies, of all their landmarks. */
  | { readonly kind: "chartAll" }
  | { readonly kind: "saleableCharts"; readonly need: number }
  | { readonly kind: "mapOne" }
  | { readonly kind: "mapAll" }
  | { readonly kind: "jobs"; readonly need: number }
  | { readonly kind: "activities"; readonly need: number }
  | { readonly kind: "captain"; readonly need: number }
  | { readonly kind: "homeAgain" }
  | { readonly kind: "builder"; readonly galaxy: GalaxyNumber }
  /** Ship paints owned, Classic included, of every paint. */
  | { readonly kind: "paints" }
  | { readonly kind: "weaponLevel" }
  | { readonly kind: "weaponsMaxed" }
  | { readonly kind: "trackLevel" }
  | { readonly kind: "tracksMaxed" }
  | { readonly kind: "defeats"; readonly need: number }
  | { readonly kind: "secondWind" }
  | { readonly kind: "feat"; readonly feat: Feat }
  | { readonly kind: "wrecksSalvaged"; readonly need: number }
  | { readonly kind: "emergencyReturns"; readonly need: number }
  | { readonly kind: "oreCollected"; readonly need: number }
  | { readonly kind: "dockedStations"; readonly need: number }
  | { readonly kind: "hostileStations"; readonly need: number };

export interface Achievement {
  readonly astra: string;
  readonly condition: string;
  /** Whether a locked entry shows its `{have}/{need}` count on the card. */
  readonly counted: boolean;
  readonly goal: AchievementGoal;
  readonly id: string;
  readonly name: string;
}

/** Story and collection achievements, in card order. */
const CAMPAIGN_ACHIEVEMENTS: readonly Achievement[] = [
  {
    astra: "Ready, Navigator? We've got a lot of sky to explore.",
    condition: "Finish the prologue.",
    counted: false,
    goal: { kind: "prologue" },
    id: "newNavigator",
    name: "New Navigator",
  },
  {
    astra: "The fighting’s over. Let’s get you and Penny home.",
    condition: "Complete Phantom’s final story quest.",
    counted: false,
    goal: { kind: "homeAgain" },
    id: "homeAgain",
    name: "Home Again",
  },
  {
    astra: "Same chapter, a little different this time. I like that about stories.",
    condition: "See a different choice play out in an Earth chapter replay.",
    counted: false,
    goal: { kind: "differentReplay" },
    id: "aDifferentWay",
    name: "A Different Way",
  },
  {
    astra: "Captain on the chart, then off the chart. Nice flying, Ada.",
    condition: "Defeat Captain Tally, Cadence, Redact or Claim in combat.",
    counted: false,
    goal: { kind: "captain", need: 1 },
    id: "captainsChallenge",
    name: "Captain’s Challenge",
  },
  {
    astra: "Four captains down. Penny, you can come out from under the seat now.",
    condition: "Defeat Captains Tally, Cadence, Redact and Claim in combat.",
    counted: true,
    goal: { kind: "captain", need: 4 },
    id: "clearSkies",
    name: "Clear Skies",
  },
  {
    astra: "Ten hostile stations offline. Penny, you can stop barking at the map.",
    condition: "Defeat 10 distinct hostile stations.",
    counted: true,
    goal: { kind: "hostileStations", need: 10 },
    id: "strongholdBreaker",
    name: "Stronghold Breaker",
  },
  {
    astra: "Fifty charts collected. That's a lot of exploring.",
    condition: "Collect 50 saleable charts across all galaxies.",
    counted: true,
    goal: { kind: "saleableCharts", need: 50 },
    // "cartographer" is a retired badge's id: saves that hold it must not show this one unlocked.
    id: "chartCollector",
    name: "Cartographer",
  },
  {
    astra: "You've charted every landmark in all six galaxies.",
    condition: "Chart every landmark in all six galaxies.",
    counted: true,
    goal: { kind: "chartAll" },
    id: "astrasAtlas",
    name: "Astra's Atlas",
  },
  {
    astra: "No blank spots left on this chart. Penny, you can stop looking now.",
    condition: "Reach 100% mapped in any galaxy.",
    counted: true,
    goal: { kind: "mapOne" },
    id: "fullCircle",
    name: "Full Circle",
  },
  {
    astra: "Six maps filled in. I think that calls for six treats, Penny.",
    condition: "Reach 100% mapped in all six galaxies.",
    counted: true,
    goal: { kind: "mapAll" },
    id: "sixFullCircles",
    name: "Completionist",
  },
  {
    astra: "Twenty stations. Penny’s already picked her favorite welcome mat.",
    condition: "Dock at 20 different stations.",
    counted: true,
    goal: { kind: "dockedStations", need: 20 },
    id: "portOfCall",
    name: "Port of Call",
  },
  {
    astra: "Twenty-five wrecks searched. Penny calls it fetch.",
    condition: "Salvage 25 wrecks.",
    counted: true,
    goal: { kind: "wrecksSalvaged", need: 25 },
    id: "findersKeepers",
    name: "Finders Keepers",
  },
  {
    astra: "That's your first station job finished.",
    condition: "Complete a station job.",
    counted: false,
    goal: { kind: "jobs", need: 1 },
    id: "helpingHand",
    name: "Helping Hand",
  },
  {
    astra: "Ten jobs done. We’re getting very good at showing up.",
    condition: "Complete 10 station jobs.",
    counted: true,
    goal: { kind: "jobs", need: 10 },
    id: "reliableHand",
    name: "Reliable Hand",
  },
  {
    astra: "Three different runs. Penny packs for all of them now.",
    condition: "Complete three different repeatable activities.",
    counted: true,
    goal: { kind: "activities", need: 3 },
    id: "backForMore",
    name: "Back for More",
  },
  {
    astra: "Every paint scheme is ready to wear.",
    condition: "Own every ship paint.",
    counted: true,
    goal: { kind: "paints" },
    id: "fullPalette",
    name: "Full Palette",
  },
  {
    astra: "That weapon is as tuned as it gets. Ready when you are.",
    condition: "Upgrade one weapon to its final level.",
    counted: true,
    goal: { kind: "weaponLevel" },
    id: "fullyArmed",
    name: "Fully Armed",
  },
  {
    astra: "Every weapon at its best. Good thing you only need one trigger.",
    condition: "Upgrade every weapon to its final level.",
    counted: true,
    goal: { kind: "weaponsMaxed" },
    id: "completeArsenal",
    name: "Complete Arsenal",
  },
  {
    astra: "That’s the last upgrade for this part. I can hear it humming.",
    condition: "Upgrade one piece of equipment to its final level.",
    counted: true,
    goal: { kind: "trackLevel" },
    id: "shipshape",
    name: "Shipshape",
  },
  {
    astra: "Engines, shields, beam, radar. All set. Penny inspected the seats.",
    condition: "Upgrade every piece of equipment to its final level.",
    counted: true,
    goal: { kind: "tracksMaxed" },
    id: "fullRefit",
    name: "Full Refit",
  },
  {
    astra: "A hundred enemies down. You’ve gotten good at keeping us safe.",
    condition: "Defeat 100 enemies.",
    counted: true,
    goal: { kind: "defeats", need: 100 },
    id: "seasonedPilot",
    name: "Seasoned Pilot",
  },
  {
    astra: "A thousand enemies down. I still remember the first time we flew together.",
    condition: "Defeat 1,000 enemies.",
    counted: true,
    goal: { kind: "defeats", need: 1000 },
    id: "veteranNavigator",
    name: "Veteran Navigator",
  },
  {
    astra: "Shields full again. You can let go of the seat now, Penny.",
    condition: "Recharge from 10% shields or lower to full during one flight.",
    counted: false,
    goal: { kind: "secondWind" },
    id: "secondWind",
    name: "Second Wind",
  },
  {
    astra: "A whole frigate, and not one hit on us. Penny never even ducked.",
    condition: "Defeat a frigate without taking a hit.",
    counted: false,
    goal: { feat: "notAScratch", kind: "feat" },
    id: "notAScratch",
    name: "Not a Scratch",
  },
  {
    astra: "One missile, three down. I had to count twice.",
    condition: "Defeat 3 enemies with one Heavy Missile.",
    counted: false,
    goal: { feat: "threeForOne", kind: "feat" },
    id: "threeForOne",
    name: "Three for One",
  },
  {
    astra: "Ten down in ten seconds. Penny, did you even see that?",
    condition: "Defeat 10 enemies in 10 seconds.",
    counted: false,
    goal: { feat: "quickWork", kind: "feat" },
    id: "quickWork",
    name: "Quick Work",
  },
  {
    astra: "Twenty-five emergency jumps. Penny still takes the good seat.",
    condition: "Make 25 emergency returns after shield failure.",
    counted: true,
    goal: { kind: "emergencyReturns", need: 25 },
    id: "stillFlying",
    name: "Still Flying",
  },
  {
    astra: "Five thousand ore. Penny, that’s more rocks than you’ve brought home.",
    condition: "Collect 5,000 ore.",
    counted: true,
    goal: { kind: "oreCollected", need: 5_000 },
    id: "oreAndAway",
    name: "Master Miner",
  },
];

const BUILDER_LINES: Readonly<Partial<Record<GalaxyNumber, string>>> = {
  1: "The growers, tinkerers and salvagers are all set. Even the spare parts have a home.",
  2: "The hub is fixed, and there’s room for one more ship. A little elbow room goes a long way.",
  3: "Safer routes, a little light to rest by. I hope the whale calves give it a goodnight song.",
  4: "Needle’s young pilots have a place to practice and a place to nap afterward. Both are important.",
  5: "A school, a spare light and notes to share. Andromeda’s couriers are cleared for homework.",
};

export const ACHIEVEMENTS: readonly Achievement[] = [
  ...CAMPAIGN_ACHIEVEMENTS,
  ...ROUTE.filter((galaxy) => galaxyProjects(galaxy).length > 0).map((galaxy): Achievement => {
    const { name } = galaxyCard(galaxy);
    return {
      astra: BUILDER_LINES[galaxy]!,
      condition: `Fully fund every project in ${name}.`,
      counted: true,
      goal: { galaxy, kind: "builder" },
      id: `builder:${GALAXY_ID[galaxy]}`,
      name: `${name} Builder`,
    };
  }),
];
