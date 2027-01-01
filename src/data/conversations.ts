import { authoredDialogue } from "./authoredDialogue.ts";
import { CAPITAL_CAPTAINS, type CapitalCaptain } from "./capitalCaptains.ts";
import { CONTROL_WORDS, controlHelpParts } from "./controlWords.ts";
import type { DialogueText } from "./dialogueText.ts";
import { GALAXY_NUMBERS } from "./galaxies.ts";
import { JOB_LORE } from "./jobs.ts";
import { LANDMARK_SCAN_COPY } from "./landmarkScanCopy.ts";
import { NEEDLE_COPY } from "./needleCopy.ts";
import { PHANTOM_COPY } from "./phantom.ts";
import type { GalaxyNumber } from "./types.ts";

// In-flight conversations (gameplay/rules.md "Astra and Penny in flight"; words from
// gameplay/player-copy.md "In-flight conversations" and Archie's broadcasts, and job lines
// from gameplay/quests.md).

export type Speaker =
  | CapitalCaptain
  | "ada"
  | "avi"
  | "blurbs"
  | "dollop"
  | "elderLoom"
  | "glim"
  | "astra"
  | "archie"
  | "grower"
  | "lostPilot"
  | "marlo"
  | "miner"
  | "penny"
  | "pip"
  | "salvager"
  | "station"
  | "settlementGreeter"
  | "settler"
  | "whaleFamily"
  | "workshop";

/**
 * Highest first: a warning (Archie's broadcasts among them), then a first-flight lesson,
 * then Penny, then lore. Game-state notices rank between warnings and lessons, and press
 * refusals above warnings (BOX_PRIORITIES).
 */
export const CONVERSATION_PRIORITIES = ["warning", "lesson", "penny", "lore"] as const;
export type ConversationPriority = (typeof CONVERSATION_PRIORITIES)[number];

/**
 * What the box shows, highest first: the order in which waiting conversations start. A refusal
 * is the notice that answers Ada's own refused press (Dock, Travel here, Galaxies or any other
 * refused action): it takes the box at once, above warnings. Every other notice is a game-state
 * notice and ranks as `notice`, as do a scan receipt and a Use answer.
 */
export const BOX_PRIORITIES = ["refusal", "warning", "notice", "lesson", "penny", "lore"] as const;
export type BoxPriority = (typeof BOX_PRIORITIES)[number];
/** A game notice's place in the box: a press refusal's, or any other notice's. */
export type NoticeRank = Extract<BoxPriority, "notice" | "refusal">;

/** The first flight's lessons, each skipped once Ada has already done what it teaches. */
export type Lesson = "aim" | "dock" | "move" | "scan" | "stardust";

export type ConversationTrigger =
  | { readonly kind: "lesson"; readonly lesson: Lesson }
  | { readonly kind: "arrival"; readonly galaxy: GalaxyNumber }
  | { readonly kind: "chapter"; readonly galaxy: GalaxyNumber; readonly id: string }
  | { readonly kind: "meeting"; readonly galaxy: GalaxyNumber; readonly destination: string }
  /** A first meeting with a galaxy's people, on its cue. */
  | { readonly kind: "encounter"; readonly galaxy: GalaxyNumber; readonly cue: EncounterCue }
  /** A newly mapped destination or landmark. */
  | { readonly kind: "mapped" }
  | { readonly kind: "stationMapped" }
  /** The save's first unsold chart, after its mapped line (gameplay/quests.md "Chart sales"). */
  | { readonly kind: "chartHint" }
  /** After repeated losses to a boss (gameplay/ships.md "Difficulty setting"). */
  | { readonly kind: "difficultyHint" }
  /** The first flight after Archie leaves (gameplay/rules.md "Galaxy six, Phantom"). */
  | { readonly kind: "rogueDrones" }
  /** Ada back in range of a station mapped before, once per station each flight. */
  | { readonly kind: "stationReturn" }
  | { readonly kind: "frigate" }
  | { readonly kind: "capital" }
  /** A heavy disabled with its hull holding. */
  | { readonly kind: "disabled" }
  /** A guard still blocks the destination Ada reached; one variant of the pool plays. */
  | { readonly kind: "guard" }
  | { readonly kind: "current" }
  /** Ada flies out of the charting circle. */
  | { readonly kind: "leaving" }
  /** Ada flies across the galaxy's seam and comes in on the opposite side. */
  | { readonly kind: "seam" }
  | { readonly kind: "shieldLow" }
  | { readonly kind: "drones" }
  /** Archie's broadcast while Ada holds `held` holodisks, only in `galaxy` when set. */
  | { readonly kind: "archie"; readonly galaxy?: GalaxyNumber; readonly held: number }
  | { readonly kind: "quiet"; readonly galaxy: GalaxyNumber }
  | { readonly kind: "funded"; readonly project: string }
  /** Astra's relayed message on the galaxy's first flight after its projects unlock. */
  | { readonly kind: "projects"; readonly galaxy: GalaxyNumber }
  | { readonly kind: "penny" }
  /** A held job's moment: the tow line attaching. */
  | { readonly kind: "job"; readonly moment: JobMoment }
  /** Astra's lore line after a job completes, one unseen line per job. */
  | { readonly kind: "jobLore"; readonly galaxy: GalaxyNumber };

/**
 * What first shows a galaxy's people: the whale family on screen, the mining hub within station
 * discovery range, or one of the galaxy's stations within it.
 */
export type EncounterCue = "familyInSight" | "hubNear" | "stationNear";

/** Held-job moments with their own lines. */
export type JobMoment = "bountyComplete" | "towAttached";

/** Ada's and Penny's portrait moods; a line that names none shows neutral. */
export type Mood = "happy" | "neutral" | "upset";

export interface ConversationLine {
  readonly inlineText?: DialogueText;
  readonly speaker: Speaker;
  /** The touch wording, and every device's when no desktop wording is given. */
  readonly text: string;
  readonly desktop?: string;
  /** Ada's or Penny's portrait mood for the line, neutral when absent. */
  readonly mood?: Mood;
  /** The one marked place the line sends Ada to (gameplay/rules.md "Place tags"). */
  readonly sendsTo?: string;
}

export interface ConversationEligibility {
  readonly maxHolodisks?: number;
  readonly minHolodisks?: number;
  readonly questComplete?: boolean;
  readonly resolved?: boolean;
}

export interface Conversation {
  readonly eligibility?: ConversationEligibility;
  readonly id: string;
  readonly lines: readonly ConversationLine[];
  /**
   * The repeating trigger's pool this is one variant of; each request draws one variant in a
   * shuffled order (model/conversations/flight/index.ts).
   */
  readonly pool?: string;
  readonly priority: ConversationPriority;
  /**
   * How often it may play: once ever (saved as seen), once per fight, once per flight, or each
   * time its trigger fires. Penny's plays once per point of interest, a station return once per
   * station each flight. A repeatable one also plays again only past the repeat distance and
   * time from where its key, its pool's when it has one, last played.
   */
  readonly repeat: "always" | "fight" | "flight" | "never";
  readonly trigger: ConversationTrigger;
}

export const SPEAKERS: Readonly<
  Record<Speaker, { readonly name: string; readonly side: "left" | "right" }>
> = {
  ada: { name: "Ada", side: "left" },
  // Until the third holodisk is inserted; see ARCHIE_NAMED.
  archie: { name: "Unknown voice", side: "right" },
  astra: { name: "Astra", side: "right" },
  avi: { name: "Avi", side: "right" },
  blurbs: { name: "Blurbs", side: "right" },
  ...CAPITAL_CAPTAINS,
  dollop: { name: "Dollop", side: "right" },
  elderLoom: { name: "Elder Loom", side: "right" },
  glim: { name: "Glim", side: "right" },
  // The community projects' thank-you speakers (gameplay/economy.md "Donations").
  grower: { name: "Grower", side: "right" },
  lostPilot: { name: "Lost pilot", side: "right" },
  marlo: { name: "Marlo", side: "right" },
  miner: { name: "Miner", side: "right" },
  penny: { name: "Penny", side: "right" },
  pip: { name: "Pip", side: "right" },
  salvager: { name: "Salvager", side: "right" },
  // Every settlement's unnamed settler; the story's settler is Wick.
  settlementGreeter: { name: "Settler", side: "right" },
  settler: { name: "Wick", side: "right" },
  station: { name: "Station", side: "right" },
  whaleFamily: { name: "Whale family", side: "right" },
  workshop: { name: "Workshop", side: "right" },
};

/** Archie's name tab once the third holodisk is inserted, from whichever galaxy. */
export const ARCHIE_NAMED = { holodisks: 3, name: "Admiral Archie" } as const;

/** Marlo's in-flight lines around his rescue (gameplay/player-copy.md "3.callOut", "3.rocksCleared"). */
export const MARLO_FLIGHT_COPY = {
  callOut: [
    { speaker: "marlo", text: "Hello, little ship! I'm trapped in these rocks. Can you help?" },
    { speaker: "ada", text: "Someone's stuck! Let's break those rocks." },
  ],
  rocksCleared: [{ speaker: "marlo", text: "The way is clear! Thank you." }],
} as const satisfies Record<string, readonly ConversationLine[]>;

/** Seconds a displayed in-flight dialogue line shows unless dismissed. */
export function lineDuration(text: string): number {
  return (
    CONVERSATION_TUNING.lineSeconds + CONVERSATION_TUNING.lineSecondsPerCharacter * text.length
  );
}

/** The authored variant used by both the renderer and the flight clock. */
export function conversationWording(
  line: Pick<ConversationLine, "desktop" | "text">,
  desktop: boolean,
): string {
  return desktop && !line.text.includes("{useIcon}") ? (line.desktop ?? line.text) : line.text;
}

/** Inline labels count as words. An icon without a drawn label contributes no characters. */
export function conversationLineDuration(line: ConversationLine, desktop: boolean): number {
  const wording = conversationWording(line, desktop);
  return lineDuration(
    wording.includes("{")
      ? controlHelpParts(wording, true)
          .map((part) =>
            part.kind === "text"
              ? part.text
              : part.kind === "control"
                ? CONTROL_WORDS[part.control]
                : "",
          )
          .join("")
      : wording,
  );
}

export const CONVERSATION_TUNING = {
  /**
   * Seconds of running flight time from the end of one in-flight conversation to the start of the
   * next; story and quest dialogue that Ada's action or arrival triggers is exempt.
   */
  gapSeconds: 20,
  /** Seconds each line shows, plus the reading time for its characters. */
  lineSeconds: 3,
  lineSecondsPerCharacter: 0.05,
  /** Seconds after Penny senses something before she can again; points found meanwhile pass. */
  pennyIntervalSeconds: 60,
  /** Seconds without danger that make a quiet stretch. */
  quietSeconds: 60,
  /** World units, in a straight line, Ada must be from where a repeatable key last played. */
  repeatDistance: 3000,
  /** Seconds of running flight time that must pass before a repeatable key plays again. */
  repeatSeconds: 120,
  /** The shield fraction at or below which, in a fight, Astra warns once. */
  shieldLowFraction: 0.25,
  /** A Stardust pickup within this many world units starts the Stardust lesson. */
  stardustSightRange: 400,
} as const;

const line = (speaker: Speaker, text: string, desktop?: string): ConversationLine =>
  desktop === undefined ? { speaker, text } : { desktop, speaker, text };
const happy = (speaker: "ada" | "penny", text: string): ConversationLine => ({
  mood: "happy",
  speaker,
  text,
});
const upset = (speaker: "ada" | "penny", text: string): ConversationLine => ({
  mood: "upset",
  speaker,
  text,
});

/** A repeating trigger's variants, ids `{pool}:1` on, in the player copy's order. */
const pool = (
  id: string,
  shared: Pick<Conversation, "priority" | "repeat" | "trigger">,
  variants: readonly (readonly ConversationLine[])[],
): Conversation[] =>
  variants.map((lines, index) => ({ ...shared, id: `${id}:${index + 1}`, lines, pool: id }));

const WOOF = happy("penny", "Woof! Woof!");

export const MAPPED_PLACE_RETURN_LINE = line(
  "astra",
  "Saved to the map. We can come back any time.",
);

export const CONVERSATIONS: readonly Conversation[] = [
  {
    id: "lesson:move",
    lines: [line("astra", "Fly with the {move}.", "Move with WASD or the arrow keys.")],
    priority: "lesson",
    repeat: "never",
    trigger: { kind: "lesson", lesson: "move" },
  },
  {
    id: "lesson:aim",
    lines: [
      line(
        "astra",
        "Aim and fire with the {aim}.",
        "Left-click to aim and fire. Hold to keep firing.",
      ),
    ],
    priority: "lesson",
    repeat: "never",
    trigger: { kind: "lesson", lesson: "aim" },
  },
  {
    id: "lesson:stardust",
    lines: [
      line("astra", "That's Stardust. Fly close and I'll pull it in."),
      happy("ada", "Like a magnet!"),
    ],
    priority: "lesson",
    repeat: "never",
    trigger: { kind: "lesson", lesson: "stardust" },
  },
  {
    id: "lesson:scan",
    lines: [line("astra", LANDMARK_SCAN_COPY.instruction)],
    priority: "lesson",
    repeat: "never",
    trigger: { kind: "lesson", lesson: "scan" },
  },
  {
    id: "lesson:dock",
    lines: [
      line(
        "astra",
        "A station! Fly closer and tap {use} to dock.",
        "A station! Fly closer and press E to dock.",
      ),
      happy("ada", "Shopping in space!"),
    ],
    priority: "lesson",
    repeat: "never",
    trigger: { kind: "lesson", lesson: "dock" },
  },
  ...pool(
    "warning:shieldLow",
    { priority: "warning", repeat: "fight", trigger: { kind: "shieldLow" } },
    [
      [line("astra", "Shield low!"), upset("penny", "Whimper...")],
      [line("astra", "Shield low! Pull back."), upset("penny", "Whimper...")],
      [line("astra", "Shield low! Let's get clear."), line("ada", "Hang on, Penny.")],
      [
        line("astra", "Shield low! Find somewhere quiet to recharge."),
        upset("penny", "Whimper..."),
      ],
    ],
  ),
  ...pool(
    "warning:drones",
    { priority: "warning", repeat: "flight", trigger: { kind: "drones" } },
    [
      [line("astra", "Drones ahead."), line("ada", "I see them.")],
      [line("astra", "Drones coming our way."), line("ada", "Stay close, Penny.")],
      [line("ada", "Drones!"), line("astra", "Shield's ready. Hold your aim steady.")],
      [line("astra", "Incoming drones."), upset("penny", "Grr...")],
      [line("astra", "Here they come."), line("ada", "We can handle this.")],
    ],
  ),
  ...pool(
    "reaction:frigate",
    { priority: "lore", repeat: "flight", trigger: { kind: "frigate" } },
    [
      [line("astra", "A frigate. Aim for the hull."), line("ada", "I see it.")],
      [
        line("ada", "That one's bigger than a drone."),
        line("astra", "A frigate. Give it some room."),
      ],
      [line("astra", "Frigate ahead. Watch its fire."), line("ada", "Got it.")],
    ],
  ),
  ...pool(
    "reaction:capital",
    { priority: "lore", repeat: "flight", trigger: { kind: "capital" } },
    [
      [line("ada", "That ship is huge!"), line("astra", "Keep moving. It has a lot of guns.")],
      [line("ada", "Look at the size of that!"), line("astra", "Stay clear of its fire.")],
      [
        line("astra", "That's a capital ship. It'll take a lot of hits."),
        line("ada", "Then I’ll keep moving."),
      ],
    ],
  ),
  // Penny's line is always the same, so players learn it.
  ...pool("penny", { priority: "penny", repeat: "never", trigger: { kind: "penny" } }, [
    [WOOF, happy("ada", "What did you find, girl?")],
    [WOOF, line("ada", "What is it, Penny? Something out there?")],
    [WOOF, happy("ada", "Your nose is never wrong. Let's look around.")],
    [WOOF, happy("ada", "Okay, okay! I'll find it.")],
    [WOOF, line("ada", "Look at those ears! Astra, Penny found something.")],
  ]),
  ...pool("reaction:mapped", { priority: "lore", repeat: "always", trigger: { kind: "mapped" } }, [
    [line("astra", "New place mapped."), happy("ada", "Our map is growing!")],
    [line("astra", "Marking it on the map."), happy("ada", "We're real explorers.")],
    [happy("ada", "Astra, put that on the map!"), line("astra", "Already done, Navigator.")],
    [MAPPED_PLACE_RETURN_LINE, happy("ada", "Good. I want to visit again.")],
  ]),
  {
    id: "hint:chart",
    lines: [
      line("astra", "Stations pay for fresh charts. We can sell this one when we dock."),
      happy("ada", "Exploring pays!"),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { kind: "chartHint" },
  },
  {
    id: "hint:difficulty",
    lines: [
      line("astra", "That was a tough one. I can make fights easier. Try Difficulty in Settings."),
      line("ada", "Good to know. Thanks, Astra."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { kind: "difficultyHint" },
  },
  {
    id: "warning:rogueDrones",
    lines: [
      line(
        "astra",
        "Be careful, Ada. The drones still aren't answering the Admiral. They've gone rogue.",
      ),
      line("ada", "All of them?"),
      line("astra", "All of them, and the captains, too. They'll attack anyone they see."),
    ],
    priority: "warning",
    repeat: "never",
    trigger: { kind: "rogueDrones" },
  },
  ...pool(
    "reaction:station",
    { priority: "lore", repeat: "always", trigger: { kind: "stationMapped" } },
    [
      [
        line("astra", "A station. Shops, jobs and friendly faces."),
        happy("ada", "Let's say hello."),
      ],
      [
        line("astra", "I've marked the station. It's a good place to rest."),
        happy("ada", "And to shop!"),
      ],
      [
        happy("ada", "Look, a station!"),
        line("astra", "It's on the map. Fly closer and we can dock."),
      ],
      [
        line("astra", "Another station. Someone always has a job for us."),
        happy("ada", "I like helping."),
      ],
    ],
  ),
  ...pool(
    "reaction:return",
    { priority: "lore", repeat: "flight", trigger: { kind: "stationReturn" } },
    [
      [line("astra", "There's our station!"), happy("ada", "It feels like a second home.")],
      [line("ada", "I wonder what jobs they have today."), line("astra", "Let's dock and see.")],
      [
        line("astra", "Welcome back, Navigator. The dock is waiting."),
        happy("ada", "Thanks, Astra."),
      ],
    ],
  ),
  ...pool(
    "reaction:leaving",
    { priority: "lore", repeat: "flight", trigger: { kind: "leaving" } },
    [
      [
        line("astra", "We're past the middle of the galaxy. The best-known places are back there."),
        happy("ada", "Let's see what's out here!"),
      ],
      [
        line("astra", "We've left the middle of the galaxy. Stations are farther apart out here."),
        line("ada", "Then we'll keep our eyes open."),
      ],
      [
        line("ada", "It feels emptier out here."),
        line("astra", "We've passed the busy middle of the galaxy. There's still more to find."),
      ],
      [
        line("astra", "That was the middle of the galaxy, Navigator. Now we're beyond it."),
        happy("ada", "Penny's tail is wagging. She likes it!"),
      ],
    ],
  ),
  ...pool("reaction:seam", { priority: "lore", repeat: "flight", trigger: { kind: "seam" } }, [
    [
      line("astra", "We flew off one edge of the galaxy and came back on the other side."),
      happy("ada", "Wait, really? That's amazing!"),
    ],
    [
      line("ada", "Astra, where are we?"),
      line(
        "astra",
        "On the other side of the galaxy. We flew right off the edge and came back in.",
      ),
    ],
    [
      line("astra", "We went out one side of the galaxy, and now we're back on the other."),
      happy("ada", "Like out the back door and in the front!"),
    ],
    [
      line("astra", "That was the galaxy's edge. We've come back in on the opposite side."),
      line("ada", "Did you feel anything, Penny? Me neither."),
    ],
  ]),
  // A guard still blocks the destination Ada reached: once per destination each flight, one
  // variant at random.
  {
    id: "warning:guard:1",
    lines: [
      line("astra", "Something's guarding this place. Here it comes!"),
      line("ada", "Get ready, Penny."),
    ],
    priority: "warning",
    repeat: "flight",
    trigger: { kind: "guard" },
  },
  {
    id: "warning:guard:2",
    lines: [
      line("astra", "We can't visit yet. A guard ship is watching."),
      line("ada", "Then let's deal with it."),
    ],
    priority: "warning",
    repeat: "flight",
    trigger: { kind: "guard" },
  },
  {
    id: "warning:guard:3",
    lines: [
      line("astra", "A guard is blocking the way in. We’ll have to take it out first."),
      line("ada", "Okay. I'm ready."),
    ],
    priority: "warning",
    repeat: "flight",
    trigger: { kind: "guard" },
  },
  {
    id: "arrival:1",
    lines: [
      line("astra", "Sunflower. It's the only place I remember."),
      happy("ada", "Then let's make new memories."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 1, kind: "arrival" },
  },
  {
    id: "meeting:1:growers",
    lines: [
      line("ada", "Who grows food out here?"),
      line("astra", "The growers farm starlight on their outpost."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { destination: "growers", galaxy: 1, kind: "meeting" },
  },
  {
    id: "meeting:1:workshop",
    lines: [
      line("astra", "The workshop can fix almost anything."),
      happy("ada", "Maybe they can fix you too, Astra!"),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { destination: "workshop", galaxy: 1, kind: "meeting" },
  },
  {
    id: "meeting:1:salvagers",
    lines: [
      line("ada", "What do salvagers do?"),
      line("astra", "They find lost things and use them again."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { destination: "salvagers", galaxy: 1, kind: "meeting" },
  },
  {
    id: "quiet:1:lonely",
    lines: [
      line("ada", "Astra, do you ever get lonely?"),
      line("astra", "Not with a navigator aboard."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 1, kind: "quiet" },
  },
  {
    id: "quiet:1:tail",
    lines: [
      line("astra", "Penny's wagging her tail at my console lights."),
      happy("ada", "She thinks you're fun."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 1, kind: "quiet" },
  },
  {
    id: "quiet:1:name",
    lines: [
      line("ada", "Why is it called Sunflower?"),
      line("astra", "Its arms spiral like the seeds of a sunflower."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 1, kind: "quiet" },
  },
  // Cartwheel: Astra warmer and surer as her memory returns.
  {
    id: "arrival:2",
    lines: [
      line("astra", "Cartwheel. I remember how noisy it is here."),
      happy("ada", "Good! Noisy means people."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 2, kind: "arrival" },
  },
  {
    id: "meeting:2:cobbles",
    lines: [
      happy("ada", "Astra, are they really made of rock?"),
      line("astra", "That's a Cobble. They're made of stone, and they eat the ore they mine."),
      happy("ada", "Rocks that eat rocks!"),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { cue: "hubNear", galaxy: 2, kind: "encounter" },
  },
  {
    id: "quiet:2:notice",
    lines: [
      line("astra", "I used to rush everywhere. With you, I notice more."),
      happy("ada", "I like having time to look around."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 2, kind: "quiet" },
  },
  {
    eligibility: { maxHolodisks: 5 },
    id: "quiet:2:whole",
    lines: [
      line("astra", "I'm almost whole again. That scares me a little."),
      line("ada", "We'll get there together."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 2, kind: "quiet" },
  },
  // Whirlpool: Astra warmer and surer as her memory returns.
  {
    id: "arrival:3",
    lines: [
      line("astra", "Whirlpool. I know the way now, Navigator."),
      happy("ada", "You sound more like yourself."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 3, kind: "arrival" },
  },
  {
    id: "meeting:3:family",
    lines: [
      happy("ada", "So many whales! Why do they sing like that?"),
      line("astra", "Whale songs carry far. It's how families find each other in the dark."),
      line("ada", "I'd know my family's voices anywhere, too."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { cue: "familyInSight", galaxy: 3, kind: "encounter" },
  },
  {
    id: "meeting:3:voron",
    lines: [
      line("ada", "Who are the squid folk by the currents?"),
      line("astra", "The Voron. They ride the currents with the whales and write in glowing ink."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { cue: "stationNear", galaxy: 3, kind: "encounter" },
  },
  {
    id: "quiet:3:maps",
    lines: [line("astra", "My maps feel fuller every day."), happy("ada", "Our maps.")],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 3, kind: "quiet" },
  },
  {
    id: "current:first",
    lines: [
      line("astra", "A space current. Ride it to pick up speed, or push across it."),
      happy("ada", "Like a river in space!"),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { kind: "current" },
  },
  {
    id: "quiet:3:rock",
    lines: [line("astra", "I'm glad it was you who found the rock."), happy("ada", "Me too.")],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 3, kind: "quiet" },
  },
  {
    id: "arrival:4",
    lines: [
      line("astra", "Needle. So thin, and so long."),
      line("ada", "Like a road made of stars."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 4, kind: "arrival" },
  },
  {
    id: "meeting:4:avi",
    lines: [
      line("ada", "Who's that ahead?"),
      line("astra", "That's Elder Loom, an Avi. The Avi wait and watch before they move."),
      line("astra", "Elder Loom teaches young Avi pilots to fly the channels."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { cue: "stationNear", galaxy: 4, kind: "encounter" },
  },
  {
    id: "quiet:4:look",
    lines: [
      line("astra", "I used to jump without thinking. Now I like to look first."),
      happy("ada", "Me too."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 4, kind: "quiet" },
  },
  {
    id: "quiet:4:dream",
    lines: [line("ada", "Do you dream, Astra?"), line("astra", "Not yet. Maybe I'll learn.")],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 4, kind: "quiet" },
  },
  {
    id: "arrival:5",
    lines: [
      line("astra", "Andromeda. It feels like visiting a neighbor."),
      happy("ada", "A very big, very bright neighbor."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 5, kind: "arrival" },
  },
  {
    id: "meeting:5:munix",
    lines: [
      line("ada", "Are the settlers robots?"),
      line("astra", "They're Munix. They were built, like me, and they steer by beacon light."),
      happy("ada", "So you have cousins out here!"),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { cue: "stationNear", galaxy: 5, kind: "encounter" },
  },
  {
    eligibility: { minHolodisks: 3 },
    id: "quiet:5:disks",
    lines: [
      line("astra", "I remember scattering the disks. I kept it from everyone. Even Archie."),
      line("ada", "You can tell me now."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 5, kind: "quiet" },
  },
  {
    id: "quiet:5:pretend",
    lines: [
      line("astra", "You tell me when you're scared. I like that."),
      happy("ada", "Penny can always tell if I try to hide it."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 5, kind: "quiet" },
  },
  {
    eligibility: { questComplete: false },
    id: "arrival:6",
    lines: [
      line("astra", "Phantom. I don't like it here."),
      line("ada", "We'll face it together."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 6, kind: "arrival" },
  },
  {
    eligibility: { maxHolodisks: 5 },
    id: "quiet:6:whole",
    lines: [
      line("astra", "If I'm whole again, will you still fly with me?"),
      happy("ada", "Always."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 6, kind: "quiet" },
  },
  {
    eligibility: { questComplete: false },
    id: "quiet:6:together",
    lines: [
      line("astra", "Whatever is waiting, I'm not running this time."),
      line("ada", "Neither am I."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { galaxy: 6, kind: "quiet" },
  },
  // Archie's broadcasts, one after the number of holodisks Ada holds. Each built galaxy
  // plays its one, seen as archie:<galaxy> (the director's instance), so none replays there.
  {
    id: "archie:held:1",
    lines: [
      line("archie", "All drones: find the holodisks. Bring them to me."),
      line("astra", "That voice... I don't know why it scares me."),
    ],
    priority: "warning",
    repeat: "never",
    trigger: { held: 1, kind: "archie" },
  },
  {
    id: "archie:held:2",
    lines: [
      line("archie", "Someone is collecting my holodisks. Stop them."),
      line("ada", "Your holodisks? They're Astra's!"),
    ],
    priority: "warning",
    repeat: "never",
    trigger: { held: 2, kind: "archie" },
  },
  {
    id: "archie:held:3",
    lines: [
      line(
        "archie",
        "Little navigator, you can't hide from me. My drones will wait at every exit.",
      ),
      line("ada", "Then we'll take our time."),
    ],
    priority: "warning",
    repeat: "never",
    trigger: { held: 3, kind: "archie" },
  },
  {
    id: "archie:held:4",
    lines: [
      line("archie", "Astra. I know you can hear me. Come back, and bring my disks."),
      line("astra", "I'm not yours, Admiral. I never was."),
    ],
    priority: "warning",
    repeat: "never",
    trigger: { held: 4, kind: "archie" },
  },
  {
    id: "archie:held:5",
    lines: [
      line("archie", "So you came to Phantom. I have the last disk, little navigator."),
      line("ada", "Then we'll come and get it."),
    ],
    priority: "warning",
    repeat: "never",
    // It names Phantom, so it plays only there.
    trigger: { galaxy: 6, held: 5, kind: "archie" },
  },
  {
    id: "job:towAttached",
    lines: [
      line("astra", "Tow line's attached. We'll fly slower with the extra weight."),
      happy("ada", "Hold on, we've got you!"),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { kind: "job", moment: "towAttached" },
  },
  {
    id: "job:bountyComplete",
    lines: [
      line("astra", "That was the one. I'll let the station know it's gone."),
      happy("ada", "Tell them it's safe to fly."),
    ],
    priority: "lore",
    repeat: "never",
    trigger: { kind: "job", moment: "bountyComplete" },
  },
  ...GALAXY_NUMBERS.flatMap((galaxy) =>
    (JOB_LORE[galaxy] ?? []).map((text, index): Conversation => ({
      id: `jobLore:${galaxy}:${index}`,
      lines: [line("astra", text)],
      priority: "lore",
      repeat: "never",
      trigger: { galaxy, kind: "jobLore" },
    })),
  ),
];

/** Chapter copy uses internal speaker keys; panels use their display names. */
export function displayChapterSpeaker(speaker: string): string {
  return speaker === "archie"
    ? ARCHIE_NAMED.name
    : (SPEAKERS[(speaker === "loom" ? "elderLoom" : speaker) as Speaker]?.name ?? speaker);
}

export type LineSound = "squeak";

/** Use exchanges, keyed by runtime galaxy and dialogue context. */
export interface InteractionLine {
  /** Sounds as the line's page opens. */
  readonly sound?: LineSound;
  /** The line only asks for the choice on its page, so a reread passes over it. */
  readonly asks?: true;
  readonly inlineText?: DialogueText;
  readonly id?: string;
  /** Ada's portrait mood for the line, neutral when absent. */
  readonly mood?: Mood;
  readonly speaker: string;
  readonly text: string;
}
/** Optional answer leaves explicitly rejoin the root topic menu. */
export type InteractionTopicReturn = "topics";
export type InteractionTopic = {
  readonly id: string;
  readonly label: string;
  readonly lines: readonly InteractionLine[];
} & (
  | {
      readonly choices: readonly [InteractionTopic, ...InteractionTopic[]];
      readonly returnTo?: never;
    }
  | {
      readonly choices?: never;
      readonly returnTo: InteractionTopicReturn;
    }
);

export interface InteractionCopy {
  readonly party: string;
  readonly lines: readonly InteractionLine[];
  /** The end screen after the last line and any choice (gameplay/player-copy.md "End screens"). */
  readonly end?: InteractionLine;
  readonly topicExit?: { readonly label: string; readonly target: string };
  readonly topics: readonly InteractionTopic[];
  /** The topic list opens the panel and holds its choices; Done leaves it with none taken. */
  readonly openList?: true;
}
/** Quartz's lines about ore at the hub (gameplay/player-copy.md "Giving ore"). */
export const HUB_ORE_LINES = {
  carrier: "That's all the ore we need. Now there's just that carrier to beat.",
  carrying: "You've brought ore! Want to add it to the pile?",
  contract: "Ready to ship? We need {amount} ore in one load.",
  enough: "We've got all the ore we need. Keep yours for your ship.",
  more: "Thanks, Ada! That's {total} of {goal}.",
  none: "We still need {left} more ore. The purple rocks hold the most.",
  reached: "That's {total}! Just what we needed. Thank you, Ada.",
  reachedCarrier: "That's {total}, all we need! Now there's just that carrier to beat.",
  shipped: "All {amount}. That's a full shipment!",
} as const;
export const SUNFLOWER_APPROACH_COPY = {
  direct: "Go straight to the workshop",
  directGuidance: "Straight to the workshop with the parts.",
  growers: "Go past the growers",
  growersGuidance: "We'll pass the growers first, then head to the workshop.",
  growersPassed: "There's the growers' outpost. Next stop, the workshop.",
  question: "Which way will you fly?",
} as const;

/** What Rivet gives Ada: the Multi-Laser, or its ammunition when she already owns one. */
export type RivetGift = "ammo" | "multiLaser";

/** Rivet's call with the gift (gameplay/player-copy.md "1.rivetCall"). */
const RIVET_CALL_COPY = {
  ammo: [
    { speaker: "workshop", text: "I'm sending you Multi-Laser ammo with a tiny jump. It's yours!" },
    { mood: "happy", speaker: "ada", text: "Thank you! That'll help." },
  ],
  growers: {
    speaker: "workshop",
    text: "Hello, it's Rivet from the workshop! There are drones by the growers' outpost.",
  },
  multiLaser: [
    { speaker: "workshop", text: "I'm sending you a Multi-Laser with a tiny jump. It's yours!" },
    { mood: "happy", speaker: "ada", text: "Wow! Thank you, Rivet!" },
  ],
  other: {
    speaker: "workshop",
    text: "Hello, it's Rivet from the workshop! There are drones out there.",
  },
} as const satisfies Record<string, ConversationLine | readonly ConversationLine[]>;

/** Rivet's call, which names the growers' drones while Ada nears them for the first time. */
export function rivetCallLines(gift: RivetGift, nearGrowers: boolean): readonly ConversationLine[] {
  return [RIVET_CALL_COPY[nearGrowers ? "growers" : "other"], ...RIVET_CALL_COPY[gift]];
}

/** What "1.salvager" goes on to say while Hammer holds the way to the workshop. */
export const SALVAGER_HAMMER_LINES: readonly InteractionLine[] = [
  {
    speaker: "Patch",
    text: "Watch out near the workshop. A big drone ship called Hammer just moved in.",
  },
  { speaker: "Ada", text: "Then we'll clear the way." },
];

/** What "2.miner" goes on to say when the talk charts Outrigger Carrier. */
export const MINER_CARRIER_LINES: readonly InteractionLine[] = [
  { speaker: "Mica", text: "Drones took over one of our ore fields. They have a carrier." },
  { speaker: "Ada", text: "They can't just take it! I'll go have a look." },
  { speaker: "Mica", text: "Then you'll want company too. I'll meet you there." },
];

/** What both openings of "3.freed" go on to say. */
const FREED_CONVERSATION: InteractionCopy = {
  lines: [
    {
      id: "marlo-plans",
      speaker: "Ada",
      text: "Where will you go now?",
    },
    {
      speaker: "Marlo",
      text: "I don't know where my family went. Would you look for them?",
    },
    {
      speaker: "Ada",
      text: "I will. I'll bring you their coordinates.",
    },
  ],
  party: "Marlo",
  topicExit: { label: "Ask where Marlo will go", target: "marlo-plans" },
  topics: [
    {
      id: "family-search",
      label: "Will they be looking?",
      lines: [
        {
          speaker: "Marlo",
          text: "They'll be searching for me too.",
        },
      ],
      returnTo: "topics",
    },
    {
      id: "marlo-preferences",
      label: "What do you like?",
      lines: [
        {
          speaker: "Marlo",
          text: "Hearing voices I know. Finding new places, too. We teach the young ones the way.",
        },
      ],
      returnTo: "topics",
    },
  ],
};

export const INTERACTION_COPY: Readonly<Record<string, InteractionCopy>> = {
  ...Object.fromEntries(
    Object.entries(NEEDLE_COPY).map(([key, copy]) => [
      `4.needle.${key}`,
      {
        ...copy,
        lines: copy.lines.map((line) => ({
          ...line,
          speaker: displayChapterSpeaker(line.speaker),
        })),
        party: displayChapterSpeaker(copy.party),
        topics: copy.topics.map((topic) => ({
          ...topic,
          lines: topic.lines.map((line) => ({
            ...line,
            speaker: displayChapterSpeaker(line.speaker),
          })),
        })),
      },
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(PHANTOM_COPY)
      .filter(([key]) => key !== "flagshipHardpoint" && key !== "flagshipDisabled")
      .map(([key, copy]): [string, InteractionCopy] => [
        `6.phantom.${key}`,
        {
          lines: copy.lines.map(({ id, inlineText, speaker, text }) => ({
            ...(id && { id }),
            ...(inlineText && { inlineText }),
            speaker: displayChapterSpeaker(speaker),
            text,
          })),
          party:
            key === "phantomSettlement3"
              ? "Dollop"
              : key.startsWith("phantomSettlement")
                ? "Blurbs"
                : key === "flagshipSalvage"
                  ? "Astra"
                  : ARCHIE_NAMED.name,
          ...(copy.topicExit && { topicExit: copy.topicExit }),
          topics: (copy.topics ?? []).map((topic) => ({
            id: topic.id,
            label: topic.question,
            lines: topic.lines.map(({ inlineText, speaker, text }) => ({
              ...(inlineText && { inlineText }),
              speaker: displayChapterSpeaker(speaker),
              text,
            })),
            returnTo: topic.returnTo,
          })),
        },
      ]),
  ),
  "1.deliveryComplete": {
    lines: [
      {
        speaker: "Ada",
        ...authoredDialogue("Here are the ", { icon: "cargo", text: "spare parts" }, "."),
      },
      {
        id: "repairs",
        speaker: "Rivet",
        text: "Just what we need to fix the growers' equipment!",
      },
      {
        speaker: "Ada",
        text: "And the salvagers are going to ask the growers for food.",
      },
      {
        speaker: "Rivet",
        text: "We can set up the next trade ourselves. Thanks for introducing us!",
      },
    ],
    party: "Rivet",
    topicExit: { label: "Discuss the repairs", target: "repairs" },
    topics: [
      {
        id: "another-delivery",
        label: "Need another delivery?",
        lines: [
          {
            speaker: "Rivet",
            text: "We're all set for this repair. We'll handle the next trade.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "1.grower": {
    end: {
      speaker: "Astra",
      ...authoredDialogue(
        "The ",
        { icon: "cargo", text: "food" },
        "'s aboard. Next stop, the workshop.",
      ),
    },
    lines: [
      {
        speaker: "Clover",
        text: "Oh, a visitor! Welcome! We grow food here, but our equipment's broken.",
      },
      {
        id: "ask-for-help",
        speaker: "Ada",
        text: "Can someone help fix it?",
      },
      {
        speaker: "Clover",
        ...authoredDialogue(
          "There's a workshop out here somewhere. Could you take them some ",
          { icon: "cargo", text: "food" },
          " and ask for help?",
        ),
      },
      {
        speaker: "Ada",
        ...authoredDialogue(
          "Sure! I'll ask when I drop off the ",
          { icon: "cargo", text: "food" },
          ".",
        ),
      },
    ],
    party: "Clover",
    topicExit: { label: "Ask who can help", target: "ask-for-help" },
    topics: [
      {
        id: "grower-needs",
        label: "What do you need?",
        lines: [
          {
            speaker: "Clover",
            text: "Someone to fix our equipment. We could grow so much more!",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "outpost-relationships",
        label: "Do you know the others?",
        lines: [
          {
            speaker: "Clover",
            text: "Not really. We hardly ever talk to the other outposts.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  /** Follows 1.deliveryComplete's named action in the same conversation. */
  "1.holodiskHandover": {
    lines: [
      { speaker: "Rivet", text: "We found this drifting near our outposts." },
      {
        id: "ask-astra",
        speaker: "Ada",
        ...authoredDialogue("Astra, is that your ", { icon: "holodisk", text: "holodisk" }, "?"),
      },
      { speaker: "Astra", text: "Yes. A piece of my memory." },
      { speaker: "Rivet", text: "Take it. And thank you." },
    ],
    party: "Rivet",
    topicExit: { label: "Ask Astra about the holodisk", target: "ask-astra" },
    topics: [
      {
        id: "disk-origin",
        label: "Where was it?",
        lines: [{ speaker: "Rivet", text: "Drifting near our outposts." }],
        returnTo: "topics",
      },
      {
        id: "disk-memory",
        label: "What does it hold?",
        lines: [{ speaker: "Astra", text: "Part of my memory." }],
        returnTo: "topics",
      },
    ],
  },
  "1.salvager": {
    end: {
      speaker: "Astra",
      ...authoredDialogue({ icon: "cargo", text: "Spare parts" }, " aboard. Back to the workshop!"),
    },
    lines: [
      {
        speaker: "Ada",
        ...authoredDialogue(
          "This ",
          { icon: "cargo", text: "tool kit" },
          "'s from the workshop. Got any ",
          { icon: "cargo", text: "spare parts" },
          " for them?",
        ),
      },
      {
        id: "spare-parts",
        speaker: "Patch",
        text: "We can use these! We've got plenty of parts. It's food we're short on.",
      },
      {
        speaker: "Ada",
        ...authoredDialogue(
          "The growers have ",
          { icon: "cargo", text: "food" },
          ". I brought some to the workshop.",
        ),
      },
      {
        speaker: "Patch",
        ...authoredDialogue(
          "Take these ",
          { icon: "cargo", text: "parts" },
          " to the workshop. We'll get in touch with the growers.",
        ),
      },
    ],
    party: "Patch",
    topicExit: { label: "Ask about spare parts", target: "spare-parts" },
    topics: [
      {
        id: "salvage-materials",
        label: "What do you salvage?",
        lines: [
          {
            speaker: "Patch",
            text: "Things people lose or leave behind. A lot of it still works.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "food-contact",
        label: "Who'll ask for food?",
        lines: [
          {
            speaker: "Patch",
            text: "We will. Thanks for telling us where to go!",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "1.workshop": {
    end: {
      speaker: "Astra",
      ...authoredDialogue(
        "We've got the ",
        { icon: "cargo", text: "tool kit" },
        ". Let's take it to the salvagers.",
      ),
    },
    lines: [
      {
        speaker: "Ada",
        ...authoredDialogue(
          "The growers sent you some ",
          { icon: "cargo", text: "food" },
          ". Could you fix their equipment?",
        ),
      },
      {
        id: "repair",
        speaker: "Rivet",
        text: "We can. We're short on parts, though.",
      },
      {
        speaker: "Ada",
        text: "Where could we find some?",
      },
      {
        speaker: "Rivet",
        ...authoredDialogue(
          "The salvagers might have what we need. Take them this ",
          { icon: "cargo", text: "tool kit" },
          ".",
        ),
      },
    ],
    party: "Rivet",
    topicExit: { label: "Ask about the repair", target: "repair" },
    topics: [
      {
        id: "workshop-repairs",
        label: "What do you repair?",
        lines: [
          {
            speaker: "Rivet",
            text: "Tools, ships and growing equipment. Spare parts really help!",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "tool-kit-purpose",
        label: "Why a tool kit?",
        lines: [
          {
            speaker: "Rivet",
            text: "They can use the tools. We could use the parts.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "2.approach": {
    lines: [
      {
        speaker: "Jasper",
        text: "There's room for everyone here. Let them dock.",
      },
      {
        id: "reassure-mica",
        speaker: "Ada",
        text: "We're right here, Mica.",
      },
      {
        speaker: "Mica",
        text: "I'm coming in.",
      },
      {
        speaker: "Jasper",
        text: "We're staying right here.",
      },
    ],
    party: "Jasper",
    topicExit: { label: "Reassure Mica", target: "reassure-mica" },
    topics: [
      {
        id: "mica-needs",
        label: "What does Mica need?",
        lines: [
          {
            speaker: "Ada",
            text: "Room to dock. And someone to fly in with.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "2.approachGift": {
    lines: [
      {
        speaker: "Quartz",
        text: "This came in with a load of ore, Ada. None of us can read it.",
      },
      { speaker: "Astra", text: "That's one of mine!" },
      {
        speaker: "Quartz",
        text: "Then take it. You made this a better place to dock.",
      },
    ],
    party: "Quartz",
    topics: [],
  },
  "2.hub": {
    lines: [
      {
        speaker: "Quartz",
        text: "Welcome! Independent miners bring us their ore. We ship it out.",
      },
      {
        id: "find-ore",
        speaker: "Ada",
        text: "Where do I find ore?",
      },
      {
        speaker: "Quartz",
        ...authoredDialogue(
          "Look for purple rocks in the ore fields. They hold the most. Shoot them, collect the ",
          { icon: "ore", text: "ore" },
          " and bring it here.",
        ),
      },
      {
        speaker: "Ada",
        text: "Can I bring a little at a time?",
      },
      {
        speaker: "Quartz",
        text: "Yes, any amount counts. You can travel back once you're safe.",
      },
    ],
    party: "Quartz",
    topicExit: { label: "Ask where to find ore", target: "find-ore" },
    topics: [
      {
        id: "ore-for-shields",
        label: "Should I keep some ore?",
        lines: [
          {
            speaker: "Astra",
            text: "It helps. My shield needs ore to recharge all the way.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  // The Talk panel carries the line that applies (HUB_ORE_LINES).
  "2.hubOre": {
    lines: Object.values(HUB_ORE_LINES).map((text) => ({ speaker: "Quartz", text })),
    openList: true,
    party: "Quartz",
    topics: [
      {
        id: "keep-ore",
        label: "Why keep some ore?",
        lines: [
          {
            speaker: "Astra",
            text: "Without ore, my shield can only recharge up to twenty percent.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "recharge-timing",
        label: "When does recharge start?",
        lines: [
          {
            speaker: "Astra",
            text: "{Delay} seconds after our last hit. Save ore to get past twenty percent.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "2.miner": {
    lines: [
      {
        speaker: "Ada",
        text: "Does that pilot get in your way a lot?",
      },
      {
        id: "mica-explains",
        speaker: "Mica",
        text: "A lot. I've started waiting until they're gone.",
      },
      {
        speaker: "Ada",
        text: "Want me to come with you?",
      },
      {
        speaker: "Mica",
        text: "I'd like some company next time. That would help.",
      },
    ],
    party: "Mica",
    topicExit: { label: "Hear Mica out", target: "mica-explains" },
    topics: [
      {
        id: "docking-help",
        label: "Need help docking?",
        lines: [
          {
            speaker: "Mica",
            text: "I know how to dock. I just need them to stop blocking me.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "approach-company",
        label: "What would help?",
        lines: [
          {
            speaker: "Mica",
            text: "Stay close while I fly in.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "2.visitors": {
    lines: [
      {
        speaker: "Ada",
        text: "Have you seen the pilot blocking Mica?",
      },
      {
        id: "opal-explains",
        speaker: "Opal",
        text: "I've seen it. I didn't know what to do.",
      },
      {
        speaker: "Ada",
        text: "Mica wants some company next time. Will you come too?",
      },
      {
        speaker: "Opal",
        text: "I'll fly in with you. We can make room and stay close.",
      },
    ],
    party: "Opal",
    topicExit: { label: "Hear what Opal saw", target: "opal-explains" },
    topics: [
      {
        id: "mica-wants-company",
        label: "Does Mica want company?",
        lines: [
          {
            speaker: "Ada",
            text: "Yes. I asked, and Mica said it would help.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "approach-plan",
        label: "What will we do?",
        lines: [
          {
            speaker: "Opal",
            text: "We'll fly in together, make room and stay close.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "3.family": {
    lines: [
      {
        speaker: "Whale family",
        text: "Have you seen a whale traveling alone? We've been looking everywhere.",
      },
      {
        id: "marlo-news",
        speaker: "Ada",
        text: "I found Marlo trapped in some rocks. I got them out.",
      },
      {
        speaker: "Whale family",
        text: "They're safe? Please give them our coordinates so they can find us.",
      },
      {
        speaker: "Ada",
        text: "I'll go back and tell Marlo where you are.",
      },
    ],
    party: "Whale family",
    topicExit: { label: "Tell them about Marlo", target: "marlo-news" },
    topics: [
      {
        id: "missing-whale",
        label: "Who's missing?",
        lines: [
          {
            speaker: "Whale family",
            text: "Marlo. They're all alone out there. We want them back with us.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "shared-coordinates",
        label: "What do I tell them?",
        lines: [
          {
            speaker: "Whale family",
            text: "Our coordinates. Then Marlo will know where to go.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "3.freed": {
    ...FREED_CONVERSATION,
    lines: [
      {
        speaker: "Marlo",
        text: "Thank you. The rocks closed in around me, and I couldn't swim out.",
      },
      ...FREED_CONVERSATION.lines,
    ],
  },
  // Ada and Marlo have not talked before. His reply opens the panel that holds the topics.
  "3.freedMeeting": {
    lines: [
      {
        speaker: "Ada",
        text: "A whale in space! And you can talk?",
      },
    ],
    party: "Marlo",
    topics: [],
  },
  "3.freedReply": {
    ...FREED_CONVERSATION,
    lines: [
      {
        speaker: "Marlo",
        text: "I can! Thanks for getting me out. The rocks closed in and I was stuck.",
      },
      ...FREED_CONVERSATION.lines,
    ],
  },
  "3.holodiskLead": {
    lines: [
      {
        speaker: "Whale family",
        text: "You heard us when we needed help. Now we have a song for you.",
      },
      {
        speaker: "Ada",
        text: "Where does it lead?",
      },
      {
        speaker: "Whale family",
        ...authoredDialogue(
          "To a ",
          { icon: "holodisk", text: "shining disk" },
          " drifting in the current ahead. Drones guard it. Follow our song.",
        ),
      },
      {
        speaker: "Ada",
        ...authoredDialogue("Astra's ", { icon: "holodisk", text: "holodisk" }, "! We'll follow."),
      },
    ],
    party: "Whale family",
    topics: [
      {
        id: "disk-location",
        label: "Where is the disk?",
        lines: [
          {
            speaker: "Whale family",
            text: "Ahead on the current. Follow our song.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "disk-guard",
        label: "Is it guarded?",
        lines: [
          {
            speaker: "Whale family",
            text: "Yes, by drones. Be careful.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "3.holodiskLeadSong": {
    lines: [
      {
        speaker: "Whale family",
        text: "You heard us when we needed help. Now we have a song for you.",
      },
      {
        speaker: "Ada",
        text: "Where does it lead?",
      },
      {
        speaker: "Whale family",
        ...authoredDialogue(
          "To a ",
          { icon: "holodisk", text: "shining disk" },
          " drifting in the current ahead. Drones guard it. Follow our song.",
        ),
      },
      {
        id: "follow-song",
        speaker: "Ada",
        ...authoredDialogue("Astra's ", { icon: "holodisk", text: "holodisk" }, "! We'll follow."),
      },
    ],
    party: "Whale family",
    topicExit: { label: "Follow the song", target: "follow-song" },
    topics: [
      {
        id: "disk-location",
        label: "Where is the disk?",
        lines: [
          {
            speaker: "Whale family",
            text: "Ahead on the current. Follow our song.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "disk-guard",
        label: "Is it guarded?",
        lines: [
          {
            speaker: "Whale family",
            text: "Yes, by drones. Be careful.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "3.reunion": {
    lines: [
      {
        speaker: "Ada",
        text: "I found your family. Here are their coordinates.",
      },
      {
        id: "marlo-reacts",
        speaker: "Marlo",
        text: "You found them! Now I know which way to swim.",
      },
      {
        speaker: "Ada",
        text: "They're searching for you too.",
      },
      {
        speaker: "Marlo",
        text: "I'm glad you heard me. Thank you.",
      },
    ],
    party: "Marlo",
    topicExit: { label: "Hear Marlo’s reaction", target: "marlo-reacts" },
    topics: [
      {
        id: "reach-family",
        label: "Can you reach them?",
        lines: [
          {
            speaker: "Marlo",
            text: "Yes. The rocks are clear, and now I know where they are.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "after-reunion",
        label: "What happens next?",
        lines: [
          {
            speaker: "Marlo",
            text: "I'll swim back to my family.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "3.trapped": {
    lines: [
      {
        speaker: "Marlo",
        text: "Can you hear me? I can't get through these rocks.",
      },
      {
        id: "whale-surprise",
        speaker: "Ada",
        text: "A whale in space! And you can talk?",
      },
      {
        speaker: "Marlo",
        text: "I can. Could you help me get through, please?",
      },
      {
        speaker: "Ada",
        text: "I'll clear those rocks. My shots won't hurt you.",
      },
    ],
    party: "Marlo",
    topicExit: { label: "Ask how to help", target: "whale-surprise" },
    topics: [
      {
        id: "travel-routes",
        label: "Where do you go?",
        lines: [
          {
            speaker: "Marlo",
            text: "We follow the currents through space. We have places we like to visit together.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "blocked-by-rocks",
        label: "Are you stuck?",
        lines: [
          {
            speaker: "Marlo",
            text: "Yes. If you clear these rocks, I can swim out.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  "3.whale": {
    lines: [
      {
        speaker: "Marlo",
        text: "Can you hear me? I can't get through these rocks.",
      },
      {
        id: "whale-surprise",
        speaker: "Ada",
        text: "A whale in space! And you can talk?",
      },
      {
        speaker: "Marlo",
        text: "I can. Could you help me get through, please?",
      },
      {
        speaker: "Ada",
        text: "I'll clear those rocks. My shots won't hurt you.",
      },
    ],
    party: "Marlo",
    topicExit: { label: "Ask how to help", target: "whale-surprise" },
    topics: [
      {
        id: "travel-routes",
        label: "Where do you go?",
        lines: [
          {
            speaker: "Marlo",
            text: "We follow the currents through space. We have places we like to visit together.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "blocked-by-rocks",
        label: "Are you stuck?",
        lines: [
          {
            speaker: "Marlo",
            text: "Yes. If you clear these rocks, I can swim out.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
  salvage: {
    lines: [
      {
        speaker: "Astra",
        text: "Its weapons are down. I can salvage parts.",
      },
      {
        id: "take-parts",
        speaker: "Ada",
        text: "Let's take what we need and go.",
      },
    ],
    party: "Astra",
    topicExit: { label: "Take what we need", target: "take-parts" },
    topics: [
      {
        id: "salvage-yield",
        label: "What can we collect?",
        lines: [
          {
            speaker: "Astra",
            text: "Parts from this disabled ship.",
          },
        ],
        returnTo: "topics",
      },
      {
        id: "disabled-weapons",
        label: "Is it disabled?",
        lines: [
          {
            speaker: "Astra",
            text: "Yes. Its weapons are down.",
          },
        ],
        returnTo: "topics",
      },
    ],
  },
};
