import { GALAXY_ID, ROUTE } from "./galaxies.ts";
import { galaxyProjects } from "./projects.ts";
import { galaxyCard } from "./storybook.ts";
import type { GalaxyNumber } from "./types.ts";

export type AchievementGoal =
  | { readonly kind: "prologue" }
  | { readonly kind: "chapter"; readonly galaxy: GalaxyNumber }
  | { readonly kind: "blockade" }
  /** Landmarks charted in the galaxy with the most charted, of that galaxy's landmarks. */
  | { readonly kind: "chartOne" }
  /** Landmarks charted across all six galaxies, of all their landmarks. */
  | { readonly kind: "chartAll" }
  | { readonly kind: "jobs"; readonly need: number }
  /** Station jobs and repeatable activities together. */
  | { readonly kind: "helps"; readonly need: number }
  | { readonly kind: "allies" }
  | { readonly kind: "builder"; readonly galaxy: GalaxyNumber }
  | { readonly kind: "projects"; readonly need?: number }
  | { readonly kind: "pennyFinds"; readonly need: number }
  /** Ship paints owned, Classic included, of every paint. */
  | { readonly kind: "paints" };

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
    astra: "The outposts can share food, tools and parts now.",
    condition: "Complete the Sunflower chapter.",
    counted: false,
    goal: { galaxy: 1, kind: "chapter" },
    id: "gardenBegins",
    name: "The Garden Begins",
  },
  {
    astra: "The whale and its family are together again.",
    condition: "Complete the Whirlpool chapter.",
    counted: false,
    goal: { galaxy: 3, kind: "chapter" },
    id: "timeToExplore",
    name: "Time to Explore",
  },
  {
    astra: "You found your rhythm through the Eye.",
    condition: "Complete the Needle chapter.",
    counted: false,
    goal: { galaxy: 4, kind: "chapter" },
    id: "steadyHands",
    name: "Steady Hands",
  },
  {
    astra: "Pip told the settlers, and together you lit the beacon again.",
    condition: "Complete the Andromeda chapter.",
    counted: false,
    goal: { galaxy: 5, kind: "chapter" },
    id: "truthTeller",
    name: "Truth Teller",
  },
  {
    astra: "Mica and the other miners can dock together now.",
    condition: "Complete the Cartwheel chapter.",
    counted: false,
    goal: { galaxy: 2, kind: "chapter" },
    id: "roomForEveryone",
    name: "Room for Everyone",
  },
  {
    astra: "All three blockades are clear. Ships can reach the settlements.",
    condition: "Clear all three blockades in Phantom.",
    counted: false,
    goal: { kind: "blockade" },
    id: "blockadeBreaker",
    name: "Blockade Breaker",
  },
  {
    astra: "You charted every landmark in this galaxy.",
    condition: "Chart every landmark in one galaxy.",
    counted: true,
    goal: { kind: "chartOne" },
    id: "cartographer",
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
    astra: "That's your first station job finished.",
    condition: "Complete a station job.",
    counted: false,
    goal: { kind: "jobs", need: 1 },
    id: "helpingHand",
    name: "Helping Hand",
  },
  {
    astra: "Twenty-five jobs done. A lot of people have counted on you.",
    condition: "Complete 25 station jobs or repeatable activities.",
    counted: true,
    goal: { kind: "helps", need: 25 },
    id: "goodNeighbor",
    name: "Good Neighbor",
  },
  {
    astra: "Every ally is ready to answer our call.",
    condition: "Make every optional ally: quest and project allies.",
    counted: true,
    goal: { kind: "allies" },
    id: "friendsEverywhere",
    name: "Friends Everywhere",
  },
  {
    astra: "Your first community project is ready.",
    condition: "Fund a community project.",
    counted: false,
    goal: { kind: "projects", need: 1 },
    id: "goodCause",
    name: "Good Cause",
  },
  {
    astra: "Every community project is funded.",
    condition: "Fund every community project.",
    counted: true,
    goal: { kind: "projects" },
    id: "communityBuilder",
    name: "Community Builder",
  },
  {
    astra: "Penny's nose led us to ten discoveries.",
    condition: "Reach 10 things Penny sensed.",
    counted: true,
    goal: { kind: "pennyFinds", need: 10 },
    id: "goodNose",
    name: "Good Nose",
  },
  {
    astra: "Every paint scheme is ready to wear.",
    condition: "Own every ship paint.",
    counted: true,
    goal: { kind: "paints" },
    id: "fullPalette",
    name: "Full Palette",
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

/** A Penny find: a point she sensed that Ada then reaches within this many world units. */
export const PENNY_FIND_RANGE = 160;
