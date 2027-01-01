import { HUB_ORE_LINES } from "../../data/conversations.ts";
import { RECHARGE_DELAY_WORDS } from "../../data/difficulty.ts";
import { LABELS } from "../../data/labels.ts";
import type { GameContent } from "../../data/types.ts";
import { chapterComplete, heldActivity } from "../activities.ts";
import { type CaptainProgress, dueCaptain } from "../requiredCaptains.ts";
import { fill } from "../shop.ts";
import type { DialogueState, FlightState, GalaxyProgress, GameState } from "../types.ts";

/** The hub's Talk about ore, the only place Ada gives any (gameplay/rules.md "Giving ore"). */
export const HUB_ORE_TALK = "hubOre";
export const GIVE_ORE = "giveOre";

interface OreGift {
  /** What the button gives now; 0 offers no button. */
  readonly amount: number;
  /** A mining contract's whole load, absent for the story's pile. */
  readonly shipment?: number;
}

/** What the hub takes from Ada now, or null when neither the story nor a contract wants ore. */
export function hubOreGift(
  content: GameContent,
  state: GameState,
  flight: FlightState,
): OreGift | null {
  const progress = state.progress[2];
  const held = heldActivity(2, state);
  if (held?.id === "miningContract" && held.shipmentOre !== undefined) {
    const shipment = held.shipmentOre;
    return { amount: flight.cargo >= shipment ? shipment : 0, shipment };
  }
  if (!progress.introduced || chapterComplete(progress)) {
    return null;
  }
  const left = content.tuning.miningMilestones[2] - progress.deposited;
  return { amount: progress.questComplete ? 0 : Math.max(0, Math.min(flight.cargo, left)) };
}

/** Whether only the carrier keeps the regulars from flying in together. */
export const onlyCarrierLeft = (
  content: GameContent,
  progress: CaptainProgress & Pick<GalaxyProgress, "deposited">,
): boolean =>
  progress.stage === 4 &&
  progress.deposited >= content.tuning.miningMilestones[2] &&
  dueCaptain(2, progress) !== undefined;

/** The goal the story's pile counts to next, by the mining step the story is at. */
function nextGoal(
  content: GameContent,
  { deposited, stage }: Pick<GalaxyProgress, "deposited" | "stage">,
): number | undefined {
  const step = stage <= 1 ? 0 : stage === 2 ? 1 : 2;
  return content.tuning.miningMilestones.slice(step).find((ore) => ore > deposited);
}

/** Quartz's line before Ada gives ore. */
export function hubOreAsk(
  content: GameContent,
  progress: CaptainProgress & Pick<GalaxyProgress, "deposited">,
  gift: OreGift,
): string {
  if (gift.shipment !== undefined) {
    return fill(HUB_ORE_LINES.contract, { amount: gift.shipment });
  }
  if (gift.amount > 0) {
    return HUB_ORE_LINES.carrying;
  }
  if (onlyCarrierLeft(content, progress)) {
    return HUB_ORE_LINES.carrier;
  }
  const goal = nextGoal(content, progress);
  return goal === undefined || progress.questComplete
    ? HUB_ORE_LINES.enough
    : fill(HUB_ORE_LINES.none, { left: goal - progress.deposited });
}

/** Quartz's answer to ore given to the story's pile, by the goal it was counting to. */
export function hubOreThanks(
  content: GameContent,
  before: Pick<GalaxyProgress, "deposited" | "stage">,
  progress: CaptainProgress & Pick<GalaxyProgress, "deposited">,
): string {
  const total = progress.deposited;
  if (onlyCarrierLeft(content, progress)) {
    return fill(HUB_ORE_LINES.reachedCarrier, { total });
  }
  const goal = nextGoal(content, before);
  return goal === undefined || total >= goal
    ? fill(HUB_ORE_LINES.reached, { total })
    : fill(HUB_ORE_LINES.more, { goal, total });
}

/** `rechargeDelay` is the seconds Ada's shield waits at the current difficulty. */
export function hubOrePanel(rechargeDelay: number, text: string, amount: number): DialogueState {
  return {
    choices: amount > 0 ? [{ id: GIVE_ORE, label: fill(LABELS.giveOre, { amount }) }] : [],
    context: HUB_ORE_TALK,
    presentation: { category: "story" },
    text,
    title: "Quartz",
    topicValues: { Delay: RECHARGE_DELAY_WORDS[rechargeDelay] ?? String(rechargeDelay) },
  };
}
