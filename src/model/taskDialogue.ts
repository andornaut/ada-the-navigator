import { ACTIVITIES, SUPPLY_ITEMS } from "../data/activities.ts";
import { CONTENT } from "../data/content.ts";
import type { DialogueIcon, DialogueInlineIcon, DialogueText } from "../data/dialogueText.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { sentence } from "./sentence.ts";
import { fill } from "./shop.ts";
import type { DialogueState } from "./types.ts";

/** Starts the card context of a rescue offered at its craft, before the job's id. */
export const RESCUE_LEAD_CONTEXT = "rescueLead:";

type MarkedText = Exclude<DialogueText, string>;
type Values = Readonly<Record<string, string | number>>;

/** Decorate the actual substitution, even when another substitution has the same words. */
export function fillDialogueSlot(
  template: string,
  values: Values,
  key: string,
  icon: DialogueIcon,
): DialogueText {
  const text = fill(template, values);
  const value = values[key];
  const fragments = template.split(`{${key}}`);
  if (value === undefined || String(value).length === 0 || fragments.length < 2) {
    return text;
  }
  const width = String(value).length;
  let end = 0;
  const icons = fragments.slice(0, -1).map((fragment) => {
    const start = end + fill(fragment, values).length;
    end = start + width;
    return { end, icon, start };
  });
  return { icons, text };
}

/** Keep the signed amount and the currency name in the same decorated phrase. */
export function payoutDialogue(template: string, amount: number): DialogueText {
  const phrase = /\+?\{amount\} Stardust/u.exec(template)?.[0];
  return phrase && Number.isSafeInteger(amount) && amount > 0
    ? fillDialogueSlot(
        template.replace(phrase, "{payout}"),
        { payout: fill(phrase, { amount }) },
        "payout",
        "stardust",
      )
    : fill(template, { amount });
}

/** Read a single field from a known complete sentence. */
function slot(template: string, text: string, key: string): string | undefined {
  const [before, after, extra] = template.split(`{${key}}`);
  if (
    before === undefined ||
    after === undefined ||
    extra !== undefined ||
    !text.startsWith(before) ||
    !text.endsWith(after) ||
    text.length <= before.length + after.length
  ) {
    return undefined;
  }
  return text.slice(before.length, text.length - after.length);
}

/** Restore decoration from an exact payout template without interpreting other amounts. */
export function savedPayoutText(template: string, text: string): MarkedText | undefined {
  const amount = slot(template, text, "amount");
  if (
    amount === undefined ||
    !/^[1-9]\d*$/u.test(amount) ||
    !Number.isSafeInteger(Number(amount))
  ) {
    return undefined;
  }
  const marked = payoutDialogue(template, Number(amount));
  return typeof marked === "string" || marked.text !== text ? undefined : marked;
}

function namedCargo(
  template: string,
  text: string,
  phrase: string,
  values: Values,
): DialogueInlineIcon | undefined {
  const inTemplate = template.toLowerCase().indexOf(phrase);
  if (inTemplate < 0 || fill(template, values) !== text) {
    return undefined;
  }
  const start = fill(template.slice(0, inTemplate), values).length;
  return { end: start + phrase.length, icon: "cargo", start };
}

/** The reward icon of an offer whose text ends with its reward on a line of its own. */
function quotedReward(text: string): readonly DialogueInlineIcon[] | undefined {
  const offset = text.lastIndexOf("\n\n") + 2;
  return offset < 2
    ? undefined
    : savedPayoutText(CONTENT.labels.jobReward, text.slice(offset))?.icons.map((span) => ({
        ...span,
        end: span.end + offset,
        start: span.start + offset,
      }));
}

function deliveryActivityText(
  galaxy: number,
  context: string,
  text: string,
): MarkedText | undefined {
  const match = /^activity(Active)?:(.+)$/u.exec(context);
  const place = match?.[2];
  const activity = ACTIVITIES[galaxy as GalaxyNumber];
  const label = place && activity?.places[place];
  const supply = place && activity?.id === "supplyRun" ? SUPPLY_ITEMS[place] : undefined;
  const repair = activity?.id === "dockRepairRun";
  if (!label || (!supply && !repair)) {
    return undefined;
  }
  const active = match?.[1] !== undefined;
  const divider = active ? -1 : text.lastIndexOf("\n\n");
  if (!active && divider < 0) {
    return undefined;
  }
  const line = active ? text : text.slice(0, divider);
  // The active panel speaks the activity's title as a sentence.
  const current = active
    ? sentence(CONTENT.labels[repair ? "dockRepairGoal" : "supplyObjective"])
    : CONTENT.labels[label];
  // Pending offers persist their original prose. Keep their cargo and payout spans on Continue.
  const template =
    repair && !active && slot(current, line, "destination") === undefined
      ? "The dock at {destination} needs repair parts. Can you take a crate over?"
      : current;
  const itemTemplate = supply && active ? fill(template, { item: supply }) : template;
  const destination = slot(itemTemplate, line, "destination");
  if (itemTemplate.includes("{destination}") && (!destination || destination.includes("\n"))) {
    return undefined;
  }
  const values: Values = destination === undefined ? {} : { destination };
  if (fill(itemTemplate, values) !== line) {
    return undefined;
  }

  let icons: readonly DialogueInlineIcon[];
  if (active && supply) {
    const marked = fillDialogueSlot(template, { ...values, item: supply }, "item", "cargo");
    icons = typeof marked === "string" ? [] : marked.icons;
  } else {
    const item = namedCargo(template, line, supply ?? "repair parts", values);
    icons = item ? [item] : [];
  }
  if (!active) {
    const quote = quotedReward(text);
    if (!quote) {
      return undefined;
    }
    icons = [...icons, ...quote];
  }
  return icons.length ? { icons, text } : undefined;
}

/** Saved panels remain plain strings. Only the exact task copy regains its decoration. */
export function taskPanelInlineText(
  galaxy: number,
  panel: Pick<DialogueState, "context" | "text">,
): MarkedText | undefined {
  if (panel.context.startsWith(RESCUE_LEAD_CONTEXT)) {
    const icons = quotedReward(panel.text);
    return icons && { icons, text: panel.text };
  }
  return panel.context === "deliver"
    ? savedPayoutText(CONTENT.labels.jobComplete, panel.text)
    : deliveryActivityText(galaxy, panel.context, panel.text);
}
