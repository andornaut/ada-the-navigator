import { CARTWHEEL_CLAIM, CLAIM_ALLY_COPY } from "../../../data/capitalBosses.ts";
import type { ConversationLine } from "../../../data/conversations.ts";
import { bossFights } from "../../bossPursuit.ts";
import { capitalBossActor, type CartwheelClaimProgress } from "../../capitalBossEncounter.ts";
import { ageDepartures, departAllies, rotatePhantomAllies } from "../../phantom/allies/index.ts";
import type { PhantomAllySpec } from "../../phantomAllyRoster.ts";
import type { FlightState } from "../../types.ts";

/**
 * Brings the allies in while Captain Claim's carrier fights Ada, and sends them out when it gives
 * up or, once it is destroyed, when the farewell has ended (gameplay/ships.md "Cartwheel allies").
 * Allies still jumping out, a visiting one included, finish before they come.
 */
export function stepClaimAllies(
  {
    claim,
    farewellOver,
    roster,
  }: {
    readonly claim: CartwheelClaimProgress | undefined;
    readonly farewellOver: () => boolean;
    readonly roster: () => readonly PhantomAllySpec[];
  },
  dt: number,
  flight: FlightState,
): void {
  const wing = flight.claimAllies;
  if (wing) {
    ageDepartures(dt, wing);
  }
  const carrier =
    claim?.phase === "active" ? capitalBossActor(flight, CARTWHEEL_CLAIM.id) : undefined;
  if (carrier?.enemy && bossFights(carrier)) {
    if (!wing?.allies.length && !wing?.departures?.length && !flight.allyVisit) {
      flight.claimAllies = { allies: rotatePhantomAllies(roster(), 0, flight) };
    }
    return;
  }
  if (wing?.allies.length && (claim?.phase !== "resolved" || farewellOver())) {
    departAllies(wing);
  }
  if (wing && !wing.allies.length && !wing.departures?.length) {
    delete flight.claimAllies;
  }
}

/** The allies' lines at `moment`, without Pip's and the answer to Pip when Pip is not there. */
export function claimAllyLines(
  moment: keyof typeof CLAIM_ALLY_COPY,
  { claimAllies }: Pick<FlightState, "claimAllies">,
): readonly ConversationLine[] {
  const pip = claimAllies?.allies.some(({ id }) => id === "pip");
  return CLAIM_ALLY_COPY[moment].filter((line) => pip || !("withPip" in line));
}
