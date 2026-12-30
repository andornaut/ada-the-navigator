import type { ConversationLine, Speaker } from "./conversations.ts";
import { PROJECTS } from "./projects.ts";
import type { GalaxyNumber } from "./types.ts";

/** How project allies visit Ada in their own galaxies (gameplay/ships.md "Project ally visits"). */
export const ALLY_VISITS = {
  /** The chance that an ordinary enemy group which engages Ada brings an ally. */
  chance: 0.1,
  /** Running flight time between the last ally's leaving and the next roll. */
  intervalSeconds: 600,
  /** Running flight time an ally stays after the lines of its first meeting. */
  meetingSeconds: 60,
  /** Where an ally waits for Ada as she undocks, in logical pixels: this far across from her, plus its reach. */
  waitAcross: 90,
  /** How far below her it waits, so that the speech box above her does not cover it. */
  waitBelow: 24,
  /** A waiting ally follows Ada once she is this far from it, in world units. */
  waitRange: 300,
} as const;

interface ProjectFriend {
  /** The first conversation (gameplay/player-copy.md "Project ally first meetings"). */
  readonly meeting: readonly ConversationLine[];
  /** The ally in the project's details. */
  readonly name: string;
  /** What the first meeting's speaker says there until the project is funded, then after. */
  readonly promise: string;
  readonly thanks: string;
}

/** Each community project's ally, by project id. */
export const PROJECT_FRIENDS: Readonly<Record<string, ProjectFriend>> = {
  channelLights: {
    meeting: [
      { speaker: "avi", text: "Ada! I flew the whole channel in the dark!" },
      { speaker: "ada", text: "All of it? Were you scared?" },
      { speaker: "avi", text: "A little. Then I saw the lights. Now I can help you, too!" },
    ],
    name: "young Avi's glider",
    promise: "Once I can practice in the dark, I'll come fly with you!",
    thanks: "Thanks, Ada! I'll be there when you need me.",
  },
  courierSchool: {
    meeting: [
      { speaker: "pip", text: "Ada, meet our newest courier! It's their first day." },
      { mood: "happy", speaker: "ada", text: "Welcome! You'll be great." },
      { speaker: "pip", text: "I told them to ask for help and offer it, too. So call us, okay?" },
    ],
    name: "trainee's ship",
    promise: "Our new couriers will learn to help. They'll help you, too!",
    thanks: "Thanks, Ada! Our newest courier will be there for you.",
  },
  currentBuoys: {
    meeting: [
      { speaker: "whaleFamily", text: "This little ship looks after the buoys, Ada." },
      { mood: "happy", speaker: "ada", text: "I can hear them humming!" },
      {
        speaker: "whaleFamily",
        text: "So can we. If you lose your way, the ship will come find you.",
      },
    ],
    name: "buoy tender",
    promise: "Help us, and our buoy ship will look out for you, too.",
    thanks: "Thank you, Ada. Our buoy ship is looking out for you.",
  },
  dockingBay: {
    meeting: [
      { speaker: "miner", text: "First ship out of the new bay, Ada! No waiting." },
      { mood: "happy", speaker: "ada", text: "It looks great!" },
      {
        speaker: "miner",
        text: "You made room for us. If you need company out there, we'll come.",
      },
    ],
    name: "miner ship",
    promise: "Make room for us, and we'll keep you company in a fight.",
    thanks: "Thanks, Ada! You won't have to fight alone.",
  },
  greenhouseRing: {
    meeting: [
      { speaker: "grower", text: "Ada! Look, we're flying our first harvest out!" },
      { mood: "happy", speaker: "ada", text: "It smells like tomatoes!" },
      {
        speaker: "grower",
        text: "You helped us grow them! If you ever need us, call and we'll come.",
      },
      { mood: "happy", speaker: "ada", text: "I will. Thank you!" },
    ],
    name: "grower ship",
    promise: "Help us build it, and we'll fly with you when you need us!",
    thanks: "Thanks, Ada! We'll be there when you need us.",
  },
  hubRepairs: {
    meeting: [
      { speaker: "station", text: "Our tug is running again, Ada. It fixed half the hub itself." },
      { mood: "happy", speaker: "ada", text: "Good work, tug!" },
      {
        speaker: "station",
        text: "It pulls, it pushes and it never gives up. Call if you need it.",
      },
    ],
    name: "hub tug",
    promise: "Help fix the hub, and our tug will push back for you!",
    thanks: "Thanks, Ada! Our tug is ready when you need it.",
  },
  loomHall: {
    meeting: [
      { speaker: "avi", text: "We wove this ship in the new hall. We each did a bit." },
      { mood: "happy", speaker: "ada", text: "It's beautiful!" },
      { speaker: "avi", text: "It's tough, too. If you need us, we'll bring it." },
    ],
    name: "loom ship",
    promise: "We'll weave a ship in there. It can help you in a fight!",
    thanks: "Thanks, Ada! Our ship is ready to help you.",
  },
  nurseryBeacon: {
    meeting: [
      { speaker: "marlo", text: "Ada, this is my aunt. She watches over the calves." },
      { mood: "happy", speaker: "ada", text: "Hello! Are they sleeping well?" },
      {
        speaker: "marlo",
        text: "Yes, by your light. She says she'll sing for you if you need her.",
      },
    ],
    name: "nursery whale",
    promise: "My aunt can't fight, but she'll sing to help you.",
    thanks: "Thank you, Ada. My aunt will sing when you need her.",
  },
  practiceBerth: {
    meeting: [
      { speaker: "avi", text: "I missed the first turn six times, Ada." },
      { speaker: "ada", text: "What did you do?" },
      {
        speaker: "avi",
        text: "I sat at the berth and watched. Then I made it! Can I fly with you?",
      },
      { mood: "happy", speaker: "ada", text: "I'd love that." },
    ],
    name: "practice glider",
    promise: "When I get that first turn right, I'll fly with you!",
    thanks: "Thanks, Ada! I can't wait to fly with you.",
  },
  quietCrossing: {
    meeting: [
      { speaker: "whaleFamily", text: "Our Voron friends guide ships past the calves now." },
      { speaker: "ada", text: "Thank you for looking out for them." },
      { speaker: "whaleFamily", text: "They'll look out for you, too. You only have to call." },
    ],
    name: "guide craft",
    promise: "Help keep our calves safe, and our friends will help you.",
    thanks: "Thank you, Ada. Our friends will be there for you.",
  },
  routeExchange: {
    meeting: [
      { speaker: "pip", text: "Our runner carries the route notes, Ada. There's one for you!" },
      { speaker: "ada", text: "What does it say?" },
      { speaker: "pip", text: "It says, 'If you need help, we know the way.' I wrote it!" },
    ],
    name: "courier runner",
    promise: "With good notes, our runner can always find you and help!",
    thanks: "Thanks, Ada! Our runner knows how to find you now.",
  },
  salvageBeacons: {
    meeting: [
      { speaker: "salvager", text: "The beacons work, Ada! We found three lost crates already." },
      { speaker: "ada", text: "What was in them?" },
      {
        speaker: "salvager",
        text: "Socks. So many socks. If you're ever in trouble, we'll find you, too.",
      },
    ],
    name: "salvager ship",
    promise: "Help us light these, and we'll find you when there's trouble.",
    thanks: "Thanks, Ada! If there's trouble, we'll find you.",
  },
  spareBeacon: {
    meeting: [
      { speaker: "settler", text: "This ship keeps both beacons lit now, Ada." },
      { mood: "happy", speaker: "ada", text: "So nobody gets lost again." },
      { speaker: "settler", text: "Nobody. And if you need a light out there, we'll bring one." },
    ],
    name: "beacon tender",
    promise: "Help us keep the lights on, and we'll stand by you.",
    thanks: "Thanks, Ada! We'll bring a light when you need one.",
  },
  workshopCrane: {
    meeting: [
      { speaker: "workshop", text: "Like the crane ship? She can lift a whole hauler." },
      { mood: "happy", speaker: "ada", text: "She's huge!" },
      {
        speaker: "workshop",
        text: "She's strong, too. If something big gets in your way, call us.",
      },
    ],
    name: "crane ship",
    promise: "Build it with us, and our crane ship will fly at your side.",
    thanks: "Thanks, Ada! Our crane ship is ready to help you.",
  },
};

/** A visit's one line and Ada's answer. */
interface VisitExchange {
  readonly answer: string;
  readonly line: string;
}
type VisitMoment = "arrival" | "farewell";

/** The lines a visit draws one of at each moment, spoken by whoever spoke at the first meeting. */
export const ALLY_VISIT_COPY: Readonly<Record<VisitMoment, readonly VisitExchange[]>> = {
  arrival: [
    { answer: "Yes, please!", line: "Need a hand, Ada?" },
    { answer: "You came!", line: "We saw the fight. We've got your back!" },
    { answer: "Let's do this together!", line: "You're not alone out here, Ada!" },
  ],
  farewell: [
    { answer: "You too! Thank you!", line: "Fly safe, Ada!" },
    { answer: "Thanks for the help!", line: "All clear! Back to work for us." },
    { answer: "See you!", line: "Good flying, Ada. See you soon!" },
  ],
};

/** The nursery whale's own lines, which Marlo speaks. */
export const WHALE_VISIT_COPY: Readonly<Record<VisitMoment, readonly VisitExchange[]>> = {
  arrival: [{ answer: "Thank you both!", line: "My aunt heard you, Ada. She's coming to sing." }],
  farewell: [{ answer: "Tell them I said hi!", line: "She's going back to the calves now." }],
};

/** Who speaks for a project's ally: the first meeting's speaker. */
export const friendSpeaker = (project: string): Speaker =>
  PROJECT_FRIENDS[project]!.meeting.find(({ speaker }) => speaker !== "ada")!.speaker;

const whaleProjects: ReadonlySet<string> = new Set(
  Object.values(PROJECTS)
    .flat()
    .filter(({ ally }) => ally === "current")
    .map(({ id }) => id),
);

/** What `project`'s ally and Ada say at `moment` of a visit, for a draw in [0, 1). */
export function allyVisitLines(
  draw: number,
  moment: VisitMoment,
  project: string,
): readonly ConversationLine[] {
  const pool = (whaleProjects.has(project) ? WHALE_VISIT_COPY : ALLY_VISIT_COPY)[moment];
  const { answer, line } = pool[Math.floor(draw * pool.length)]!;
  return [
    { speaker: friendSpeaker(project), text: line },
    { mood: "happy", speaker: "ada", text: answer },
  ];
}

/** The ally id of a galaxy's project, shared with the Phantom finale. */
export const projectAllyId = (galaxy: GalaxyNumber, project: string): string =>
  `project:${galaxy}:${project}`;
