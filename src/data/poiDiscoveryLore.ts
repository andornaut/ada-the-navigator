import type { Conversation, ConversationLine } from "./conversations.ts";
import deck from "./poiFlavourCopy.json" with { type: "json" };
import type { GalaxyNumber } from "./types.ts";

export type PoiLoreCue =
  | { readonly id?: string; readonly kind: "station" }
  | { readonly group?: string; readonly kind: "cache" }
  | { readonly id: string; readonly kind: "storyPlace"; readonly role?: string }
  | {
      readonly id: string;
      readonly kind: "landmark";
      /** The key of a name that no other landmark of the galaxy shares. */
      readonly name?: string;
      readonly symbol: string;
    };

type AuthoredLine = { readonly speaker: string; readonly text: string };
function find<T>(pools: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(pools, key) ? pools[key] : undefined;
}

function pool(galaxy: GalaxyNumber, cue: PoiLoreCue) {
  const copy = deck[galaxy];
  switch (cue.kind) {
    case "cache":
    case "station":
      return { key: cue.kind, lines: copy[cue.kind] };
    case "storyPlace": {
      const key = cue.role ?? cue.id;
      return { key: `storyPlace:${key}`, lines: find(copy.storyPlace, key) };
    }
    default: {
      const named = Object.entries(copy.namedLandmark).find(
        ([, { nameKey }]) => nameKey === cue.name,
      );
      return named
        ? { key: `namedLandmark:${named[0]}`, lines: named[1].variants }
        : {
            key: `generatedLandmark:${cue.symbol}`,
            lines: find(copy.generatedLandmark, cue.symbol),
          };
    }
  }
}

function boundLine(line: AuthoredLine): ConversationLine {
  const { speaker, text } = line;
  if (speaker !== "ada" && speaker !== "astra") {
    throw new Error(`Unknown discovery speaker ${speaker}`);
  }
  return { speaker, text };
}

/** One single-line conversation per authored variant, using the lore priority. */
export function poiDiscoveryPool(galaxy: GalaxyNumber, cue: PoiLoreCue): readonly Conversation[] {
  const { key, lines } = pool(galaxy, cue);
  const id = `poi:${galaxy}:${key}`;
  return (
    lines?.map((line, index) => ({
      id: `${id}:${index}`,
      lines: [boundLine(line)],
      pool: id,
      priority: "lore",
      repeat: "always",
      trigger: { kind: cue.kind === "station" ? "stationMapped" : "mapped" },
    })) ?? []
  );
}

export type PoiApproachKind = "unknown" | "landmark" | "job";

const APPROACH_COPY: Readonly<Record<PoiApproachKind, readonly ConversationLine[]>> = {
  job: [
    { speaker: "ada", text: "That's our delivery stop. I'll bring us in." },
    { speaker: "ada", text: "I think we're headed the right way. I'll take it slowly." },
  ],
  landmark: [
    { speaker: "astra", text: "We can take a closer look when you're ready." },
    { speaker: "astra", text: "Come a bit closer and I can get a better reading." },
  ],
  unknown: [
    { speaker: "ada", text: "Something's out there. Let's have a look." },
    { speaker: "ada", text: "I can't make it out yet. Can we get a little closer?" },
  ],
};

const AMBIENT_COPY = {
  1: [
    [
      "The growers have food, and the folks at the workshop can fix tools.",
      "I bet they'd get a lot done together.",
    ],
    "I wonder who fixes things when the growers' tools break.",
  ],
  2: [
    "Just getting one load to the dock sounds like a lot of work.",
    "I wonder how the crews take turns when the dock gets busy.",
  ],
  3: [
    "If Marlo calls, I bet the family knows that voice right away.",
    "If I got lost out here, I'd want someone to call back too.",
  ],
  4: [
    "Elder Loom makes it sound simple. One gate, then the next.",
    "I think slow and steady sounds right.",
  ],
  5: [
    "One lamp can be the difference between finding your stop and flying right past it.",
    "I wonder how Pip finds the next stop if the guide light is out.",
  ],
  6: [
    "It's a long way between settlements. It helps to know who's at the other end.",
    "I wonder if anyone's keeping a light on at the next stop.",
  ],
} as const;

export function poiApproachPool(
  galaxy: GalaxyNumber,
  kind: PoiApproachKind,
): readonly Conversation[] {
  const pool = `poi:approach:${kind}`;
  return APPROACH_COPY[kind].map((line, index) => ({
    id: `${pool}:${index}`,
    lines: [line],
    pool,
    priority: "lore",
    repeat: "never",
    trigger: { galaxy, id: pool, kind: "chapter" },
  }));
}

export function poiAmbientLine(galaxy: GalaxyNumber, secondKnown: boolean): Conversation {
  const copy = AMBIENT_COPY[galaxy][secondKnown ? 0 : 1];
  const lines = typeof copy === "string" ? [copy] : copy;
  return {
    id: `poi:ambient:${galaxy}:${secondKnown ? "known" : "possible"}`,
    lines: lines.map((text) => ({ speaker: "ada", text })),
    priority: "lore",
    repeat: "never",
    trigger: { galaxy, kind: "quiet" },
  };
}
