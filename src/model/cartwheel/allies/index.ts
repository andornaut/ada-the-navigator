import { CARTWHEEL_CLAIM, CLAIM_ALLY_COPY } from "../../../data/capitalBosses.ts";
import type { ConversationLine } from "../../../data/conversations.ts";
import { bossFights } from "../../bossPursuit.ts";
import { capitalBossActor, type CartwheelClaimProgress } from "../../capitalBossEncounter.ts";
import {
  changeAllies,
  type PhantomDeparture,
  rotatePhantomAllies,
  stepDepartures,
} from "../../phantom/allies/index.ts";
import type { PhantomAllySpec } from "../../phantomAllyRoster.ts";
import { storyCraftAt } from "../../storyShips.ts";
import type { FlightState } from "../../types.ts";

/** Mica's ship as Ada sees it at the hub, from where it sets out to join her. */
function micaAtHub(flight: FlightState): PhantomDeparture[] {
  const ship = storyCraftAt(flight, "miner");
  return ship ? [{ age: 0, id: "mica", ...ship }] : [];
}

/**
 * Brings the allies in while Captain Claim's carrier fights Ada, and sends them out when it gives
 * up or, once it is destroyed, when the farewell has ended (gameplay/ships.md "Cartwheel allies").
 * Allies still flying out turn back, a visiting one leaves first, and Mica's ship comes from the
 * hub when Ada can see it there. Outside the fight Mica alone flies with Ada while `company` holds,
 * in the friends' story.
 */
export function stepClaimAllies(
  {
    claim,
    company,
    farewellOver,
    roster,
  }: {
    readonly claim: CartwheelClaimProgress | undefined;
    readonly company: boolean;
    readonly farewellOver: () => boolean;
    readonly roster: () => readonly PhantomAllySpec[];
  },
  dt: number,
  flight: FlightState,
): void {
  const wing = flight.claimAllies;
  if (wing) {
    stepDepartures(dt, flight, wing);
  }
  const carrier =
    claim?.phase === "active" ? capitalBossActor(flight, CARTWHEEL_CLAIM.id) : undefined;
  const fights = Boolean(carrier?.enemy && bossFights(carrier));
  if (fights || company) {
    const specs = fights ? roster() : roster().filter(({ id }) => id === "mica");
    // Mica, already with Ada as the fight begins, is joined by the others and stays after it.
    if (wing?.allies.length !== specs.length && !flight.allyVisit) {
      const next = wing ?? { allies: [], departures: micaAtHub(flight) };
      changeAllies(flight, next, rotatePhantomAllies(specs, 0, flight, next));
      flight.claimAllies = next;
    }
    return;
  }
  if (wing?.allies.length) {
    if (claim?.phase === "resolved" && !farewellOver()) {
      wing.close = true;
    } else {
      changeAllies(flight, wing);
    }
  }
  if (wing && !wing.allies.length && !wing.departures?.length) {
    delete flight.claimAllies;
  }
}

/** The allies' lines as they arrive, without Pip's when Pip is not there. */
export function claimAllyLines({
  claimAllies,
}: Pick<FlightState, "claimAllies">): readonly ConversationLine[] {
  const pip = claimAllies?.allies.some(({ id }) => id === "pip");
  return CLAIM_ALLY_COPY.arrival.filter((line) => pip || !("withPip" in line));
}
