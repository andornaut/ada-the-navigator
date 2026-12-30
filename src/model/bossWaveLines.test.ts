import { describe, expect, it } from "vitest";

import { BOSS_ESCORTS } from "../data/bossEscorts.ts";
import {
  ANDROMEDA_REDACT,
  CARTWHEEL_CLAIM,
  NEEDLE_CADENCE,
  SUNFLOWER_CAPITAL_BOSS,
  WHIRLPOOL_CAPITAL_BOSS,
} from "../data/capitalBosses.ts";
import { CONTENT } from "../data/content.ts";
import { SPEAKERS } from "../data/conversations.ts";
import { GALAXY_NUMBERS } from "../data/galaxies.ts";
import { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP } from "../data/phantom.ts";
import type { GalaxyNumber } from "../data/types.ts";
import { SAVE_RESTORE } from "../saving/index.ts";
import { asLaterFlight } from "../testing/arrivalGrace.ts";
import { relaunch, supportEntropy } from "../testing/launch.ts";
import { gameplayDoc, markdownSection } from "../testing/markdownTable.ts";
import { enemyEquipmentDefinition } from "./enemyEquipment.ts";
import { spawnChapterEnemy } from "./flight/index.ts";
import { GameModel } from "./game/gameModel.ts";
import { worldRecordObjectRemoval } from "./geography.ts";
import type { SpaceObject } from "./types.ts";
import { flightWorldContext } from "./world/index.ts";

// What a boss says as it launches a wave (gameplay/ships.md "Boss escorts").

const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
const STEP = 0.01;

const BOSSES: readonly {
  galaxy: GalaxyNumber;
  id: string;
  /** The heading in gameplay/player-copy.md that holds the line. */
  section: string;
}[] = [
  { galaxy: 1, id: SUNFLOWER_CAPITAL_BOSS.id, section: "## Captain Tally and Hammer" },
  {
    galaxy: 3,
    id: WHIRLPOOL_CAPITAL_BOSS.id,
    section: "### Captain Sounder and Manta Dreadnought",
  },
  { galaxy: 4, id: NEEDLE_CADENCE.id, section: "### Captain Cadence and Crossbow" },
  { galaxy: 5, id: ANDROMEDA_REDACT.id, section: "### Captain Redact and Broad Wing" },
  { galaxy: 2, id: CARTWHEEL_CLAIM.id, section: "### Captain Claim and Outrigger Carrier" },
  { galaxy: 6, id: PHANTOM_FLAGSHIP, section: "## Chapter six: the garden party" },
];
const WAVES = BOSSES.flatMap((boss) =>
  BOSS_ESCORTS.get(boss.id)!.waves.map((_, index) => ({ ...boss, wave: index + 1 })),
);

const lineOf = (id: string) => BOSS_ESCORTS.get(id)!.waveLine;
const bossOf = (model: GameModel, id: string) =>
  model.state.flight!.objects.find((object) => object.id === id)!;

/** Ada alone with a boss that fights her on screen, all its earlier waves gone. */
function fight(galaxy: GalaxyNumber, id: string, released = 0): GameModel {
  const model = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE);
  const { state } = model;
  state.unlocked = [...GALAXY_NUMBERS];
  state.prologueSeen = true;
  for (const number of GALAXY_NUMBERS.filter((number) => number < galaxy)) {
    state.progress[number].holodisk = true;
  }
  model.startGalaxy(galaxy);
  const flight = state.flight!;
  asLaterFlight(flight);
  Object.assign(state.progress[galaxy], { introduced: true, opened: true });
  state.dialogue = null;
  const site = { x: flight.player.x + 200, y: flight.player.y };
  if (galaxy === 6) {
    state.progress[6].phantom = {
      broken: [...PHANTOM_DESTINATIONS],
      flagshipKnown: true,
      freed: [...PHANTOM_DESTINATIONS],
    };
    Object.assign(flight.phantom!, {
      blockades: {},
      enemyIds: [id],
      phase: "flagship",
      wave: 3,
      waypoint: site,
    });
    delete flight.phantom!.pendingEncounter;
  }
  for (const object of flight.objects.filter(({ kind }) => kind === "enemy" || kind === "rock")) {
    worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, object, flight);
  }
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy" && kind !== "rock");
  spawnChapterEnemy(CONTENT, "capital", id, site, flight, { home: site });
  bossOf(model, id).enemy!.wavesReleased = released;
  return model;
}

const setHull = (boss: SpaceObject, hp: number) => {
  boss.hp = boss.enemy!.hp = hp;
};

/** Lowers the boss's hull to where wave `wave` is due and steps once. */
function launch(model: GameModel, id: string, wave: number): void {
  const flight = model.state.flight!;
  const boss = bossOf(model, id);
  boss.enemy!.engaged = true;
  const full = enemyEquipmentDefinition(flight.galaxy, boss.enemy!).hp;
  setHull(boss, full * (BOSS_ESCORTS.get(id)!.waves[wave - 1]!.hull - 0.02));
  model.step(STEP, idle);
  expect(bossOf(model, id).enemy!.wavesReleased).toBe(wave);
}

/** Every line that shows in the next steps, each dismissed as it shows. */
function hearAll(model: GameModel, steps = 12): string[] {
  const heard: string[] = [];
  for (let beat = 0; beat < steps; beat++) {
    const text = model.conversation?.text;
    if (text) {
      heard.push(text);
      model.dismissConversation();
    }
    model.step(STEP, idle);
  }
  return heard;
}

describe("a boss's wave line", () => {
  it.each(WAVES)("of $id shows as wave $wave launches", ({ galaxy, id, wave }) => {
    const model = fight(galaxy, id, wave - 1);
    launch(model, id, wave);
    expect(model.conversation).toMatchObject(lineOf(id));
    expect(model.state.dialogue).toBeNull();
    expect(model.screen).toBe("space");
  });

  it.each(BOSSES.filter(({ id }) => BOSS_ESCORTS.get(id)!.waves.length > 1))(
    "of $id is spoken again for each later wave in one place",
    ({ galaxy, id }) => {
      const model = fight(galaxy, id);
      const flight = model.state.flight!;
      for (const [index] of BOSS_ESCORTS.get(id)!.waves.entries()) {
        launch(model, id, index + 1);
        expect(hearAll(model).filter((text) => text === lineOf(id).text)).toHaveLength(1);
        flight.objects = flight.objects.filter(({ enemy }) => enemy?.escortOf !== id);
      }
    },
  );

  it.each(BOSSES)("of $id closes when the boss is beaten", ({ galaxy, id }) => {
    const model = fight(galaxy, id);
    launch(model, id, 1);
    expect(model.conversation).toMatchObject(lineOf(id));
    Object.assign(bossOf(model, id).enemy!, { disabled: true });
    expect(model.conversation?.text).not.toBe(lineOf(id).text);
    expect(hearAll(model)).not.toContain(lineOf(id).text);
    const destroyed = fight(galaxy, id);
    launch(destroyed, id, 1);
    setHull(bossOf(destroyed, id), 0);
    expect(destroyed.conversation?.text).not.toBe(lineOf(id).text);
    expect(hearAll(destroyed)).not.toContain(lineOf(id).text);
  });

  it("does not play again after Save and Continue", () => {
    const model = fight(6, PHANTOM_FLAGSHIP);
    launch(model, PHANTOM_FLAGSHIP, 1);
    const continued = relaunch(CONTENT, model.save());
    expect(bossOf(continued, PHANTOM_FLAGSHIP).enemy!.wavesReleased).toBe(1);
    expect(hearAll(continued)).not.toContain(lineOf(PHANTOM_FLAGSHIP).text);
  });

  it("goes before a story line that shows, which then resumes", () => {
    const { id } = NEEDLE_CADENCE;
    const model = fight(4, id);
    const story = "The practice rings are just ahead.";
    model.state.flight!.needle!.chatter.push({ speaker: "astra", text: story });
    for (let beat = 0; beat < 12 && model.conversation?.text !== story; beat++) {
      model.dismissConversation();
      model.step(STEP, idle);
    }
    expect(model.conversation?.text).toBe(story);
    launch(model, id, 1);
    expect(model.conversation).toMatchObject(lineOf(id));
    model.dismissConversation();
    model.step(STEP, idle);
    expect(model.conversation?.text).toBe(story);
  });

  it("is Gameplay's, for every boss that launches waves", () => {
    const copy = gameplayDoc("player-copy.md");
    for (const { id, section } of BOSSES) {
      const { speaker, text } = lineOf(id);
      const name = speaker === "archie" ? "Admiral Archie" : SPEAKERS[speaker].name;
      const said = markdownSection(copy, section).replace(/\n {2}/gu, " ");
      expect(said).toContain(`\n- Wave launch, ${name}: "${text}"\n`);
    }
  });
});
