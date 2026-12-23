import { GALAXY_ID } from "../data/galaxies.ts";
import type { GameModel } from "../model/game/index.ts";
import type { Music } from "../platform/index.ts";

/** Music follows the place on show, Ada's danger and what covers her flight. */
export function observeMusic(
  scene: {
    readonly feedbackSound: { readonly music: Pick<Music, "update"> };
    readonly model: GameModel;
    readonly settingsOpen: boolean;
  },
  hidden: boolean,
): void {
  const { model } = scene;
  const { dialogue, docked, flight, mode } = model.state;
  const flying = mode === "space" && flight !== null;
  scene.feedbackSound.music.update({
    boss: model.bossFight,
    // settingsOpen holds for every card that pauses play and for both maps in flight, and story
    // pages over flight hold a dialogue.
    covered: flying && (scene.settingsOpen || Boolean(dialogue) || Boolean(docked)),
    danger: model.inDanger,
    flight,
    hidden,
    // Away from Start and flight, Ada is on Earth: its story, her room and boarding.
    place: flying ? GALAXY_ID[flight.galaxy] : model.screen === "start" ? "startup" : "earth",
  });
}
