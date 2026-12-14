import type { ConversationLine } from "./conversations.ts";

/** Live flight guidance copy (gameplay/player-copy.md "Flight guidance for searches and supplies"). */
export const FLIGHT_GUIDANCE_COPY = {
  lowAmmo: { speaker: "astra", text: "{weapon} ammo's low. The Laser's ready." },
  searchApproach: {
    speaker: "astra",
    text: "That's our search area. Look for a glint inside the ring.",
  },
  searchArea: { speaker: "penny", text: "Sniff, sniff." },
  searchAreaReply: { speaker: "ada", text: "This is the area, Penny. Let’s look for a glint." },
  shieldOre: {
    speaker: "astra",
    text: "We need ore to recharge the shield. Try breaking an asteroid.",
  },
} as const satisfies Readonly<Record<string, ConversationLine>>;

export const FLIGHT_GUIDANCE_TUNING = {
  /** Seconds of sustained fire left on a finite-ammo weapon that count as low. */
  lowAmmoSeconds: 10,
  /** World units outside a Search's search ring where Astra's approach instruction starts. */
  searchApproach: 360,
} as const;
