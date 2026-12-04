import { type Background, isAboard } from "../../data/storybook.ts";
import type { GalaxyNumber } from "../../data/types.ts";
import type { FlightState, GameState } from "../../model/index.ts";

type LaunchHistory = Pick<GameState, "selectedGalaxy"> & {
  readonly flight: Pick<FlightState, "galaxy"> | null;
};

/** The current galaxy: the flight's, else the selected one (the last played). */
export function lastPlayedGalaxy(state: LaunchHistory): GalaxyNumber {
  return state.flight?.galaxy ?? state.selectedGalaxy;
}

/**
 * The galaxy whose live field an aboard page shows behind the title ship (art/aboard.md): every
 * aboard page, the holodisk moment and the jump home included; null for any other page.
 */
export function aboardGalaxy(
  state: LaunchHistory,
  page: { readonly background: Background } | null | undefined,
): GalaxyNumber | null {
  return page && isAboard(page.background) ? lastPlayedGalaxy(state) : null;
}

/**
 * A storybook page covers the game area: every page does except an aboard page, which shows the
 * galaxy's field through its transparent canvas. The scene neither draws nor renders under a
 * cover.
 */
export function storyCoversScene(
  state: LaunchHistory,
  page: { readonly background: Background } | null | undefined,
): boolean {
  return page !== null && page !== undefined && aboardGalaxy(state, page) === null;
}
