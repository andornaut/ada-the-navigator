import type { GameModel } from "../model/game/index.ts";
import type { Music } from "../platform/music.ts";

/** Music follows the place on show, Ada's danger and what covers her flight. */
export function observeMusic(
  scene: {
    readonly controls: { navigationCovered(): boolean };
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
    boss: model.inDanger && model.bossHud() !== null,
    covered:
      flying &&
      (scene.settingsOpen ||
        Boolean(dialogue) ||
        Boolean(docked) ||
        model.screen === "story" ||
        model.galaxyMapShownInFlight ||
        scene.controls.navigationCovered()),
    danger: model.inDanger,
    hidden,
    place: flying
      ? flight.galaxy === 1
        ? "sunflower"
        : undefined
      : model.screen === "start"
        ? "startup"
        : undefined,
  });
}
