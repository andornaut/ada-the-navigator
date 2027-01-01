import assert from "node:assert/strict";

import { rgb } from "@andornaut/art-kit/build/colour";
import { decodePng } from "@andornaut/art-kit/build/png";
import {
  DIVIDER_CLEARANCE,
  dividerBandSize,
} from "@andornaut/game-kit/runtime/ui/controlPresentation";
import {
  BUILD_POINTER_URL,
  buildManifestUrl,
} from "@andornaut/game-kit/runtime/web/pwa/buildContract";

import { CHEAT_COPY } from "../src/data/cheatCopy.ts";
import { CARD_CONTENT, FRAME_LINE, SPACING } from "../src/data/layout.ts";
import { UNLISTED_COLOURS } from "../src/data/uiColours.ts";
import { CHARTING_RADIUS } from "../src/data/world.ts";
import { toScreen } from "../src/lib/vector.ts";
import { asLaterFlight } from "../src/testing/arrivalGrace.ts";
import { BASE_VIEW, NOTCH, NOTCH_VIEW } from "../src/testing/deviceViews.ts";
import { dialogueChoiceWidth, STATION_FOOTER, storyPanelLayout } from "../src/ui/layout/index.ts";
import { MAP_COLORS } from "../src/ui/map/layout/index.ts";
import {
  assertStationConfirmOnTop,
  pauseClock,
  save,
  toWorld,
  waitForWarpEnd,
} from "./browser-support.mjs";
import { checkFocusOrder, columnGroups } from "./focus-order.ts";

// The visible-art batch review sets for tools/browser-captures.mjs: canonical saves of each view
// the batch redraws (the fleet, stations, pickups, landmarks, Needle, craft and whales,
// backdrops, Ada's ship and its fixes, weapons, effects, controls and edge markers), held still
// on a paused page clock.
// Each set stays within the run's 120 second limit; name the sets in separate runs.

const [
  { GameModel },
  { CONTENT },
  { ECONOMY },
  { supportEntropy },
  { onFixedLayouts },
  { SAVE_RESTORE, restoreSave },
  { enemyActorDefinition },
  { createEnemy, enemyEffects },
  { retaliatorVariant },
  {
    activateRequiredRolePlan,
    activateRequiredRoute,
    ensureDestination,
    ensureStation,
    explorationWreckId,
    populateFlight,
    shipSpeedFraction,
    sitePlatformId,
    spawnChapterEnemy,
    stepFlight,
    syncFlightRegion,
    useEncounterRandom,
  },
  { flightStationContext, stationsNear, worldStationById, worldStationsNear },
  { settlementsNear },
  { landmarkLabel, landmarkSites },
  { guideBeaconSlots },
  { needleCourses, needleGateOrientation },
  { ensureNeedleDebris },
  { phantomAllyRoster, rotatePhantomAllies },
  { SHIP_REACH },
  { currentsNear, pointOnCurrent },
  { JOB_POOL },
  { PROJECT_RELAYS, PROJECTS, galaxyProjects },
  { GALAXY_ID, ROUTE_POSITION },
  { ASTEROID_ART, readAsteroidCatalog },
  { ORE_FIELD_ROLE, oreFieldInCell, oreFieldOfRock, worldOreFieldsNear },
  { backdropFixture },
  { uiIconUrl },
  { flightEncounterSeed, flightWorldContext, periodicWorldGrid, worldCellAt, worldCellKey },
  { GAME_AREA },
  { PHANTOM_DESTINATIONS, PHANTOM_FLAGSHIP },
  { completeCartwheelHubIntroductionFixture, visitCartwheelHubFixture },
  { worldNearestSettlerStation },
  { jumpStepAt, readQuantumJump },
  { default: quantumJumpData },
  { hit },
  { worldRecordObjectRemoval },
  { ROUTE_OPPORTUNITY_SECONDS },
  { UI_FONT_FACE },
  { PLATFORM_SIGNATURE },
  { exploreAround },
  { STATION_KEEPER_COPY },
  { stationStock },
  { REFUSAL_LINES },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/data/economy.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/testing/fixedLayouts.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/data/enemyActorDefinition.ts", import.meta.url)),
  import(new URL("../src/model/ai/index.ts", import.meta.url)),
  import(new URL("../src/data/enemyIdentity.ts", import.meta.url)),
  import(new URL("../src/model/flight/index.ts", import.meta.url)),
  import(new URL("../src/model/stations/index.ts", import.meta.url)),
  import(new URL("../src/model/stations/index.ts", import.meta.url)),
  import(new URL("../src/model/landmarks.ts", import.meta.url)),
  import(new URL("../src/model/andromeda/guideBeacons/index.ts", import.meta.url)),
  import(new URL("../src/model/needle/index.ts", import.meta.url)),
  import(new URL("../src/model/needle/contact/index.ts", import.meta.url)),
  import(new URL("../src/model/phantom/allies/index.ts", import.meta.url)),
  import(new URL("../src/model/shipBody.ts", import.meta.url)),
  import(new URL("../src/model/currents.ts", import.meta.url)),
  import(new URL("../src/data/jobs.ts", import.meta.url)),
  import(new URL("../src/data/projects.ts", import.meta.url)),
  import(new URL("../src/data/galaxies.ts", import.meta.url)),
  import(new URL("../src/data/asteroidCatalog.ts", import.meta.url)),
  import(new URL("../src/model/oreFields.ts", import.meta.url)),
  import("./browser-support.mjs"),
  import(new URL("../src/data/uiIconUrl.ts", import.meta.url)),
  import(new URL("../src/model/world/index.ts", import.meta.url)),
  import(new URL("../src/model/edgeMarkers.ts", import.meta.url)),
  import(new URL("../src/data/phantom.ts", import.meta.url)),
  import(new URL("../src/testing/cartwheel.fixture.ts", import.meta.url)),
  import(new URL("../src/model/andromeda/places/index.ts", import.meta.url)),
  import(new URL("../src/art/quantumJump.ts", import.meta.url)),
  import(new URL("../public/art/quantum-jump.json", import.meta.url), { with: { type: "json" } }),
  import(new URL("../src/model/flight/hitResolution.ts", import.meta.url)),
  import(new URL("../src/model/geography.ts", import.meta.url)),
  import(new URL("../src/model/explorationPacing.ts", import.meta.url)),
  import(new URL("../src/data/layout.ts", import.meta.url)),
  import(new URL("../src/data/enemySignatures.ts", import.meta.url)),
  import(new URL("../src/testing/explored.ts", import.meta.url)),
  import(new URL("../src/data/stationCopy.ts", import.meta.url)),
  import(new URL("../src/model/shop.ts", import.meta.url)),
  import(new URL("../src/data/refusalLines.ts", import.meta.url)),
]);

const { BUTTON_GAP } = await import(new URL("../src/ui/layout/core/tokens.ts", import.meta.url));

const { COLOURS } = await import(new URL("../src/data/uiColours.ts", import.meta.url));
const { ANDROMEDA_REDACT, CARTWHEEL_CLAIM, CLAIM_ALLY_COPY } = await import(
  new URL("../src/data/capitalBosses.ts", import.meta.url)
);
const { ALLY_VISIT_COPY, PROJECT_FRIENDS } = await import(
  new URL("../src/data/projectAllies.ts", import.meta.url)
);
const { TASK_COLORS } = await import(new URL("../src/data/taskCategories.ts", import.meta.url));
const { CARTWHEEL_STORY_SHIPS } = await import(
  new URL("../src/data/storyShips.ts", import.meta.url)
);
const { SIMULATION_STEP_SECONDS } = await import(
  new URL("../src/data/simulation.ts", import.meta.url)
);
const { readRequiredPlan } = await import(
  new URL("../src/model/requiredEncounterPlans.ts", import.meta.url)
);
const { hostileStationSites } = await import(
  new URL("../src/model/hostileStations/index.ts", import.meta.url)
);
const { materializeHostileStationRegion } = await import(
  new URL("../src/model/hostileStations/materialization/index.ts", import.meta.url)
);

const { FINAL_UPGRADE_LEVEL } = await import(
  new URL("../src/data/upgradeLevels.ts", import.meta.url)
);
const { recordFlownPath } = await import(new URL("../src/model/explored.ts", import.meta.url));
const { shipTuning } = await import(new URL("../src/model/upgrades.ts", import.meta.url));

const { ANDROMEDA_LOST_SHIPS } = await import(new URL("../src/data/andromeda.ts", import.meta.url));
const { glimLane, laneLamps, nextLamp } = await import(
  new URL("../src/model/andromeda/index.ts", import.meta.url)
);
const {
  besideElderLoom,
  bobbinOf,
  calmStep,
  finishNeedleChapter,
  leadReed,
  leadToTalk,
  talkToReed,
  waitFor,
} = await import(new URL("../src/testing/reedStory.fixture.ts", import.meta.url));
const { besideFriendCraft, friendStoryOver, towToGrowers } = await import(
  new URL("../src/testing/friendStories.fixture.ts", import.meta.url)
);
const { acceptAdmiralsBall, besideBall, besideDollops, phantomAfterChapter, takeBall } =
  await import(new URL("../src/testing/phantomFriendStory.fixture.ts", import.meta.url));
const { besideEchoStone, calfReachesStone, stepCalfStory } = await import(
  new URL("../src/testing/calfStory.fixture.ts", import.meta.url)
);
const {
  besideLostShip,
  besideNextLamp,
  besidePlace,
  letterDue,
  letterTaken,
  lightGlimLane,
  searching,
} = await import(new URL("../src/testing/andromedaStory.fixture.ts", import.meta.url));

const ALL = [1, 2, 3, 4, 5, 6];
/** A selected ring's teal band and the ink inside it: the Map chip's. */

/**
 * Each galaxy's nearest landmark of each of its own two kinds (ada-0480), by its permanent id, so a
 * capture of an earlier revision shows the same place as its former kind.
 */
const GALAXY_KIND_SITES = [
  [1, "seedCloud", "landmark:1:30"],
  [1, "sunstone", "landmark:1:31"],
  [2, "spentMine", "landmark:2:12"],
  [2, "geode", "landmark:2:65"],
  [3, "iceComet", "landmark:3:77"],
  [3, "eddy", "landmark:3:75"],
  [4, "oldGate", "landmark:4:67"],
  [4, "crystalWeb", "landmark:4:50"],
  [5, "starNursery", "landmark:5:42"],
  [5, "rogueMoon", "landmark:5:68"],
  [6, "ghostLight", "landmark:6:30"],
  [6, "echoShell", "landmark:6:78"],
];
const scope = "Canonical visible-art batch fixture for before/after review";

/**
 * The crystal-rocks field around Ada at screen offsets: each entry's size, crystals flag (absent is
 * plain) and slot, which turns its shape over the galaxies so every variant shows in one of them.
 * A plain rock shares its slot with the crystal rock beside it, so the two compare.
 */
const CRYSTAL_FIELD = [
  { screen: { x: -300, y: -120 }, size: "small", slot: 0 },
  { screen: { x: -180, y: -100 }, size: "medium", slot: 0 },
  { crystals: "small", screen: { x: -40, y: -110 }, size: "medium", slot: 0 },
  { crystals: "small", screen: { x: 100, y: -100 }, size: "medium", slot: 1 },
  { screen: { x: 260, y: -90 }, size: "large", slot: 0 },
  { crystals: "small", screen: { x: -230, y: 110 }, size: "large", slot: 0 },
  { screen: { x: -60, y: 140 }, size: "small", slot: 1 },
  { crystals: "small", screen: { x: 180, y: 150 }, size: "huge", slot: 0 },
];

/** Runs `step` for each item in turn, one renderer at a time. */
/** A view's name in capture files: its CSS size, or the notched phone's name with its insets. */
const sizeName = (insets, viewport) =>
  insets ? NOTCH_VIEW.name : `${viewport.width}x${viewport.height}`;
// The notched phone's viewport with its insets, as the capture sets' views give it.
const NOTCH_INSET_VIEW = { insets: true, viewport: NOTCH_VIEW.viewport };

const inTurn = (items, step) =>
  items.reduce((previous, item) => previous.then(() => step(item)), Promise.resolve());

/**
 * In the page: focuses each shown, enabled button under `scope` in turn, after a key press so
 * focus is keyboard focus, and compares its computed paint (the button, its descendants and
 * their ::before and ::after) unfocused and focused (art/controls.md "Focus ring"). Focus must add
 * a ring, an outline or a box shadow (the Kit's on its ::after, inset inside a clipping scroller),
 * and must change no other paint: no fill and no label colour. Paint counts only what draws: a
 * pseudo-element without generated content draws nothing, its colour only with text, a border
 * colour only on a drawn border without a border image, and a transparent fill none (the Kit's
 * forced-colors ring recolours its own ::after through forced-color-adjust without drawing it).
 */
function focusAudit({ scope }) {
  const PAINT = [
    "background-image",
    "border-image-source",
    "filter",
    "text-decoration-line",
    "mask-image",
    "-webkit-mask-image",
  ];
  const transparent = (colour) => /^rgba\(.*,\s*0\)$/u.test(colour) || colour === "transparent";
  const border = (style, side) =>
    parseFloat(style.getPropertyValue(`border-${side}-width`)) > 0 &&
    style.getPropertyValue(`border-${side}-style`) !== "none" &&
    style.borderImageSource === "none"
      ? style.getPropertyValue(`border-${side}-color`)
      : "";
  // The paint a node or pseudo-element draws.
  const drawn = (style, pseudo) => {
    if (pseudo !== null && (style.content === "none" || style.content === "normal")) {
      return "";
    }
    const text = pseudo === null || !/^(?:""|'')$/u.test(style.content);
    return [
      text ? style.color : "",
      transparent(style.backgroundColor) ? "" : style.backgroundColor,
      border(style, "top"),
      border(style, "bottom"),
      style.backgroundImage === "none" ? "" : `background-position ${style.backgroundPosition}`,
      ...PAINT.map((name) => {
        const value = style.getPropertyValue(name);
        return value === "none" ? "" : `${name} ${value}`;
      }),
    ]
      .filter(Boolean)
      .join("|");
  };
  const layers = (value) => (value === "none" ? [] : value.split(/,(?![^(]*\))/u));
  // The ring geometry: the outline's width and offset, and each shadow without its colour.
  const ring = (style) =>
    [
      style.outlineStyle === "none" ? "" : `outline ${style.outlineWidth} ${style.outlineOffset}`,
      ...layers(style.boxShadow)
        .map((layer) => layer.replace(/(?:rgba?|color)\([^)]*\)/gu, "").trim())
        // A layer with no offset, blur or spread draws nothing.
        .filter((layer) => /[1-9]/u.test(layer)),
    ]
      .filter(Boolean)
      .join(";");
  const paint = (button) =>
    [button, ...button.querySelectorAll("*")].flatMap((node) =>
      [null, "::before", "::after"].map((pseudo) => {
        const style = getComputedStyle(node, pseudo);
        return { paint: drawn(style, pseudo), ring: ring(style) };
      }),
    );
  const shown = (button) =>
    !button.disabled &&
    !button.closest("[inert],[hidden]") &&
    button.getClientRects().length > 0 &&
    button.checkVisibility({ visibilityProperty: true });
  const buttons = [...document.querySelectorAll(`:is(${scope}) button`)].filter((button) =>
    shown(button),
  );
  const checked = [];
  const problems = [];
  // A button that a focus trap or a hidden layer keeps from keyboard focus is not checked.
  const skipped = [];
  for (const button of buttons) {
    const name =
      button.dataset.action ?? button.getAttribute("aria-label") ?? button.className ?? "button";
    document.activeElement?.blur?.();
    const before = paint(button);
    button.focus({ preventScroll: true });
    if (document.activeElement !== button || !button.matches(":focus-visible")) {
      skipped.push(name);
      continue;
    }
    checked.push(name);
    const after = paint(button);
    button.blur();
    const rings = after
      .map((part, index) => [before[index]?.ring ?? "", part.ring])
      .filter(([rest, focused]) => focused !== "" && focused !== rest);
    if (rings.length === 0) {
      problems.push({ name, problem: "no focus ring" });
    }
    const repainted = after
      .map((part, index) => ({ ...part, before: before[index]?.paint }))
      .filter((part) => part.paint !== part.before);
    if (repainted.length > 0) {
      problems.push({ name, problem: "focus changes paint", repainted });
    }
  }
  return { checked, problems, skipped };
}

/**
 * The destination `id` in the model's flight, placed as Ada's arrival places it: a required
 * site reserved in a role plan moves into the flight with its guards.
 */
function located(model, id) {
  const flight = model.state.flight;
  const place = ensureDestination(CONTENT, id, flight);
  activateRequiredRolePlan(CONTENT, model.state.progress[flight.galaxy], flight, id);
  return place;
}
/** A flight in `galaxy` with its opening played, no dialogue and no shots, held at rest. */
function flightModel(galaxy, { entropy = supportEntropy, unlocked = ALL } = {}) {
  const model = onFixedLayouts(new GameModel(CONTENT, entropy, SAVE_RESTORE));
  model.state.unlocked = unlocked;
  // The highest shield outlasts every capture's hits on Ada.
  model.state.economy.levels.shield = 3;
  model.startGalaxy(galaxy);
  asLaterFlight(model.state.flight);
  const flight = model.state.flight;
  assert.ok(flight, `The fixture requires galaxy ${galaxy}'s flight`);
  model.state.progress[galaxy].introduced = true;
  model.state.dialogue = null;
  flight.shots = [];
  flight.mines = [];
  flight.velocity = { x: 0, y: 0 };
  return model;
}
const withoutEnemies = (flight) => {
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
};
/** The world point at a screen offset from Ada. */
function at(flight, screen) {
  const offset = toWorld(screen);
  return { x: flight.player.x + offset.x, y: flight.player.y + offset.y };
}
/** Moves Ada so `point` draws at the screen offset `screen` from her. */
function beside(flight, point, screen) {
  const offset = toWorld(screen);
  flight.player = { x: point.x - offset.x, y: point.y - offset.y };
}
/** Funds and reveals `ids` of the galaxy's community projects, as a finished project stands. */
function fund(model, galaxy, ids) {
  const progress = model.state.progress[galaxy];
  progress.donated = { ...progress.donated };
  for (const id of ids) {
    const project = PROJECTS[galaxy].find((entry) => entry.id === id);
    assert.ok(project, `Galaxy ${galaxy} has project ${id}`);
    progress.donated[id] = project.cost;
  }
  progress.revealed = [...new Set([...(progress.revealed ?? []), ...ids])];
}
/**
 * An enemy held at a screen offset from Ada, holding its fire unless its hardpoints are listed;
 * `destroyed` destroys its weapons (destroyWeapons) and the canonical save checks they stay so.
 */
function addEnemy(
  model,
  { archetype, destroyed = false, fire = [], id, platformWeapon, screen, setup, weaponLevel = 1 },
) {
  const flight = model.state.flight;
  const galaxy = flight.galaxy;
  const actorId = id ?? `browser-art:${archetype}:${screen.x}:${screen.y}`;
  const definition = enemyActorDefinition(
    galaxy,
    archetype,
    actorId,
    weaponLevel,
    undefined,
    platformWeapon,
  );
  const position = at(flight, screen);
  const enemy = createEnemy(
    definition,
    {
      archetype,
      id: actorId,
      packId: null,
      phase: 0,
      ...(platformWeapon === undefined ? {} : { platformWeapon }),
      weaponLevel,
    },
    position,
  );
  enemy.engaged = true;
  enemy.primaryCooldown = 999;
  for (const part of enemy.hardpoints) {
    part.cooldown = fire.includes(part.id) ? 0.6 : 999;
  }
  setup?.(enemy);
  if (destroyed) {
    destroyWeapons(enemy);
    destroyedIn.set(model, [...(destroyedIn.get(model) ?? []), actorId]);
  }
  flight.objects.push({
    ...position,
    enemy,
    hp: enemy.hp,
    id: enemy.id,
    kind: "enemy",
    persistent: false,
    radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
  });
  return enemy;
}
/**
 * Phantom's battle at its last phase, every settlement freed, with the flagship at its waypoint at
 * a screen offset from Ada, holding its fire.
 */
function phantomFlagship(model, screen) {
  const flight = model.state.flight;
  const waypoint = at(flight, screen);
  model.state.progress[6].phantom = {
    broken: [...PHANTOM_DESTINATIONS],
    flagshipKnown: true,
    freed: [...PHANTOM_DESTINATIONS],
  };
  Object.assign(flight.phantom, {
    blockades: {},
    enemyIds: [PHANTOM_FLAGSHIP],
    phase: "flagship",
    wave: 3,
    waypoint,
  });
  delete flight.phantom.pendingEncounter;
  const flagship = spawnChapterEnemy(CONTENT, "capital", PHANTOM_FLAGSHIP, waypoint, flight, {
    home: waypoint,
  });
  assert.ok(flagship?.enemy, "Phantom's flagship spawns at its waypoint");
  flagship.enemy.primaryCooldown = 999;
  for (const part of flagship.enemy.hardpoints) {
    part.cooldown = 999;
  }
  return flagship.enemy;
}
const UNARMED_PARTS = ["command", "engine", "engine-left", "engine-right"];
/**
 * Destroys every weapon part and salvages the hull. Enemy AI takes a heavy's disabled effect from
 * `salvaged` (enemyEffects), so the stored `disabled` flag alone leaves it fighting once it steps.
 */
export const destroyWeapons = (enemy) => {
  for (const part of enemy.hardpoints) {
    if (!UNARMED_PARTS.includes(part.id)) {
      part.hp = 0;
    }
  }
  enemy.disabled = true;
  enemy.engaged = false;
  enemy.salvaged = true;
};
/** The enemy ids each fixture model destroyed the weapons of. */
const destroyedIn = new WeakMap();
/** Asserts each of `ids` in the restored save reports its weapons destroyed, as the AI reads it. */
export function assertWeaponsDestroyed(serialized, ids) {
  const { flight } = restoreSave(serialized);
  for (const id of ids) {
    const enemy = flight.objects.find((object) => object.id === id)?.enemy;
    assert.ok(enemy, `${id} is in the restored fixture`);
    const definition = enemyActorDefinition(
      flight.galaxy,
      enemy.archetype,
      enemy.id,
      enemy.weaponLevel,
      enemy.hullProfile,
      enemy.platformWeapon,
    );
    assert.ok(
      enemyEffects(definition, enemy).disabled &&
        enemy.hardpoints.every((part) => UNARMED_PARTS.includes(part.id) || part.hp === 0),
      `${id} reports its weapons destroyed after load`,
    );
  }
}

/**
 * Builds the visible-art batch sets over the runner's fixture helpers: `ctx` supplies
 * openFixture, openHome, frames, shot, closeUp, pageShot, release, awaitGalaxyArt, fixtureFile
 * and page.
 */
export function batchCaptures(ctx) {
  /**
   * Ada's engine requesting her current velocity, so a still frame draws the jets of a ship under
   * power (rules.md "Flight and combat").
   */
  function underPower(flight) {
    const speed = Math.hypot(flight.velocity.x, flight.velocity.y);
    const scale = shipSpeedFraction(CONTENT, flight) / speed;
    flight.thrust = { x: flight.velocity.x * scale + 0, y: flight.velocity.y * scale + 0 };
  }
  /** The model's canonical save, checked by restore and kept as fixture evidence. */
  function canonical(model, name) {
    const serialized = model.save();
    assert.deepEqual(restoreSave(serialized), model.state, `Canonical restore accepts ${name}`);
    assertWeaponsDestroyed(serialized, destroyedIn.get(model) ?? []);
    ctx.fixtureFile(name, scope, serialized);
    return serialized;
  }
  /** Lets lazily loaded art (whales, paints, allies) arrive on a running clock, then pauses. */
  async function settle(ms = 1500) {
    const page = ctx.page();
    await page.clock.resume();
    await page.waitForTimeout(ms);
    await pauseClock(page);
    await page.clock.runFor(100);
  }
  /** Opens a fixture and waits for its galaxy's art. */
  async function open(serialized, options) {
    await ctx.openFixture(serialized, options);
    await ctx.awaitGalaxyArt();
  }
  async function still(name, model, options) {
    await open(canonical(model, name), options);
    await ctx.frames(name);
  }

  // The boss move warnings (art/heavies.md "Boss move warnings"): the flagship's engine flare into
  // its charge and Broad Wing's dark flight from its warning to its return, on a running clock.
  function bossMoves(reducedMotion) {
    const name = reducedMotion ? "boss-moves-reduced" : "boss-moves";
    return async () => {
      const charge = flightModel(6);
      charge.state.flight.objects = [];
      const flagship = phantomFlagship(charge, { x: 200, y: -60 });
      const warning = { draws: 2, left: 1, phase: "warn", spent: 0 };
      Object.assign(flagship, {
        engaged: true,
        move: { ...warning, kind: "charge" },
        wavesReleased: 1,
      });
      await open(canonical(charge, `${name}-charge`), { reducedMotion });
      await ctx.release();
      await ctx.frames(`${name}-charge`, { every: 200, shots: 8 });

      const dark = flightModel(5);
      const { flight } = dark.state;
      flight.objects = [];
      const place = at(flight, { x: 200, y: -60 });
      Object.assign(dark.state.progress[5], {
        holodisk: true,
        questComplete: true,
        redact: { phase: "active", relay: at(flight, { x: 200, y: -900 }), site: place },
        stage: 6,
      });
      const boss = spawnChapterEnemy(CONTENT, "capital", ANDROMEDA_REDACT.id, place, flight, {
        home: place,
      });
      assert.ok(boss?.enemy, "Broad Wing spawns");
      for (const part of boss.enemy.hardpoints) {
        part.cooldown = 999;
      }
      Object.assign(boss.enemy, {
        engaged: true,
        move: { ...warning, kind: "goDark", run: 1.8, side: 1 },
        primaryCooldown: 999,
        wavesReleased: 9,
      });
      await open(canonical(dark, `${name}-dark`), { reducedMotion });
      await ctx.release();
      await ctx.frames(`${name}-dark`, { every: 200, shots: 26 });
    };
  }

  // The enemy fleet: each galaxy's frigate and capital intact, then each with every weapon
  // destroyed, salvaged.
  async function fleet() {
    await inTurn(ALL, async (galaxy) => {
      const model = flightModel(galaxy);
      model.state.flight.objects = [];
      addEnemy(model, { archetype: "frigate", screen: { x: -170, y: -20 } });
      addEnemy(model, { archetype: "capital", screen: { x: 150, y: -40 } });
      addEnemy(model, { archetype: "frigate", destroyed: true, screen: { x: -160, y: 130 } });
      addEnemy(model, { archetype: "capital", destroyed: true, screen: { x: 160, y: 140 } });
      await still(`fleet-heavies-${GALAXY_ID[galaxy]}`, model);
    });
  }
  // The weapon tops each tier mounts: Phantom's frigate and capital at weapon levels 2 and 3.
  async function fleetTops() {
    await inTurn([1, 2, 3], async (weaponLevel) => {
      const model = flightModel(6);
      model.state.flight.objects = [];
      addEnemy(model, { archetype: "frigate", screen: { x: -170, y: -20 }, weaponLevel });
      addEnemy(model, { archetype: "capital", screen: { x: 150, y: -40 }, weaponLevel });
      await still(`fleet-tops-phantom-level-${weaponLevel}`, model);
    });
  }
  // The retaliators (each hull the tree rolls), fighters, interceptors and swarm craft of each
  // galaxy, held still.
  function retaliatorIds() {
    const ids = [];
    const seen = new Set();
    for (let n = 0; n < 400 && ids.length < 3; n++) {
      const id = `browser-art:retaliator:${n}`;
      const variant = String(retaliatorVariant({ archetype: "retaliator", id }));
      if (!seen.has(variant)) {
        seen.add(variant);
        ids.push(id);
      }
    }
    for (let n = 400; ids.length < 3; n++) {
      ids.push(`browser-art:retaliator:${n}`);
    }
    return ids;
  }
  async function fleetCraft() {
    const ids = retaliatorIds();
    await inTurn(ALL, async (galaxy) => {
      const model = flightModel(galaxy);
      model.state.flight.objects = [];
      ids.forEach((id, index) =>
        addEnemy(model, { archetype: "retaliator", id, screen: { x: -220 + 220 * index, y: -95 } }),
      );
      addEnemy(model, { archetype: "fighter", screen: { x: -150, y: 80 } });
      addEnemy(model, { archetype: "interceptor", screen: { x: 30, y: 95 } });
      addEnemy(model, { archetype: "swarm", screen: { x: 170, y: 80 } });
      await still(`fleet-craft-${GALAXY_ID[galaxy]}`, model);
    });
  }
  // Hostile stations and the Claim platform: the Claim station and platform in Cartwheel, intact
  // and with their weapons destroyed, the garnet station in Andromeda and the coral station and
  // the platform in Phantom.
  async function hostile() {
    const cases = [
      ["cartwheel", 2, true, false],
      ["cartwheel-destroyed", 2, true, true],
      ["andromeda", 5, false, false],
      ["phantom", 6, true, false],
    ];
    await inTurn(cases, async ([name, galaxy, platform, destroyed]) => {
      const model = flightModel(galaxy);
      model.state.flight.objects = [];
      addEnemy(model, { archetype: "hostileStation", destroyed, screen: { x: -150, y: -20 } });
      if (platform) {
        addEnemy(model, { archetype: "platform", destroyed, screen: { x: 200, y: 40 } });
      }
      await still(`hostile-${name}`, model);
    });
  }

  /** A flight beside the galaxy's nearest seeded station, its art drawn at screen (-120, -20). */
  function stationModel(galaxy, projects = []) {
    const model = flightModel(galaxy);
    const flight = model.state.flight;
    const origin = { x: 0, y: 0 };
    const [site] = stationsNear(ECONOMY, galaxy, 40000, origin).sort(
      (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    );
    assert.ok(site, `Galaxy ${galaxy} has a seeded station`);
    const station = ensureStation(CONTENT, site.id, flight);
    beside(flight, station, { x: -120, y: -20 });
    fund(model, galaxy, projects);
    withoutEnemies(flight);
    return model;
  }
  /** A flight beside the destination `id`, its art drawn at `screen`. */
  function destinationModel(galaxy, id, { projects = [], screen = { x: -110, y: -20 } } = {}) {
    const model = flightModel(galaxy);
    const flight = model.state.flight;
    fund(model, galaxy, projects);
    const place = located(model, id);
    beside(flight, place, screen);
    withoutEnemies(flight);
    return model;
  }
  /** Cartwheel's hub with its story resolved, Ada below it, with the projects funded. */
  function hubModel(projects) {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.unlocked = [1, 2];
    Object.assign(model.state.progress[2], {
      introduced: true,
      questComplete: true,
      resolved: true,
      stage: 5,
    });
    model.startGalaxy(2);
    model.state.dialogue = null;
    Object.assign(model.state.progress[2], { known: ["hub"], stations: ["hub"] });
    fund(model, 2, projects);
    const flight = model.state.flight;
    delete flight.storyScene;
    withoutEnemies(flight);
    flight.shots = [];
    const hub = ensureDestination(CONTENT, "hub", flight);
    beside(flight, hub, { x: -150, y: -10 });
    flight.velocity = { x: 0, y: 0 };
    return model;
  }
  // Sunflower's station and outposts (the growers' leaf hull, its greenhouse ring, the workshop
  // crane and the salvage beacons) and Cartwheel's hub worn, worn with its docking bay and
  // repaired with it.
  async function stationsSunflowerCartwheel() {
    await still("stations-sunflower-station", stationModel(1));
    await still("stations-sunflower-growers", destinationModel(1, "growers"));
    await still(
      "stations-sunflower-growers-greenhouse",
      destinationModel(1, "growers", { projects: ["greenhouseRing"] }),
    );
    await still(
      "stations-sunflower-workshop-crane",
      destinationModel(1, "workshop", { projects: ["workshopCrane"] }),
    );
    await still(
      "stations-sunflower-salvagers-beacons",
      destinationModel(1, "salvagers", { projects: ["salvageBeacons"] }),
    );
    await still("stations-cartwheel-hub-worn", hubModel([]));
    await still("stations-cartwheel-hub-worn-bay", hubModel(["dockingBay"]));
    await still("stations-cartwheel-hub-repaired-bay", hubModel(["dockingBay", "hubRepairs"]));
  }
  // Whirlpool's and Needle's stations, the Needle station as the Loom hall, and Needle's Elder
  // Loom.
  async function stationsWhirlpoolNeedle() {
    await still("stations-whirlpool-station", stationModel(3));
    await still("stations-needle-station", stationModel(4));
    await still("stations-needle-loom-hall", stationModel(4, ["loomHall"]));
    await still("stations-needle-elder-loom", destinationModel(4, "elderLoom"));
  }
  // The station Jobs pane on a full board (gameplay/quests.md "Job board"), docked at Cartwheel's
  // hub beside its two unfunded projects: a job held from another Cartwheel station, the hub's
  // mining contract, a posted lead and three offers, of which the pane shows the first four rows.
  // At 720x360 and at the default 1280x720, each asserting that no row is clipped.
  async function jobsBoard() {
    const model = hubModel([]);
    const issuer = stationsNear(ECONOMY, 2, 40000, { x: 0, y: 0 }).find(({ id }) => {
      model.state.docked = id;
      return id !== "hub" && model.stationServices !== null;
    });
    assert.ok(issuer, "Cartwheel's flight places a seeded station");
    const [taken] = model.jobBoard();
    assert.equal(model.acceptJob(taken.id), "accepted", "Ada takes a job from another station");
    model.state.docked = "hub";
    model.jobBoard();
    const hub = ensureDestination(CONTENT, "hub", model.state.flight);
    const spot = { x: Math.round(hub.x + 3000), y: Math.round(hub.y) };
    model.state.jobs.boards[2].hub.push({
      id: `lead:poi:2:${spot.x},${spot.y}:0`,
      item: JOB_POOL[2].craft[0],
      reward: 105,
      rewardIsFinal: true,
      station: "hub",
      target: { id: "", ...spot },
      type: "rescue",
    });
    const board = model.jobBoard().map(({ id, kind, state }) => `${kind}:${state}:${id}`);
    assert.deepEqual(
      board.map((row) => row.split(":").slice(0, 2).join(":")),
      ["job:held", "activity:busy", "job:busy", "job:busy", "job:busy", "job:busy"],
      `The hub's board holds the held job, the activity, the lead and three offers: ${board}`,
    );
    const shown = board.slice(0, 4).map((row) => row.split(":").slice(2).join(":"));
    const fixture = canonical(model, "jobs-board");
    const views = [
      { height: 360, width: 720 },
      { height: 720, width: 1280 },
    ];
    await inTurn(views, async (viewport) => {
      await ctx.openFixture(fixture, { live: true, viewport });
      await ctx.awaitGalaxyArt();
      const page = ctx.page();
      await page.clock.resume();
      await page.locator('[data-action="open-jobs"]').click();
      const list = page.locator(".ada-job-list");
      await list.waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      const rows = await list.evaluate((node) =>
        [...node.querySelectorAll(".ada-job-row")].map((row) => {
          const box = row.getBoundingClientRect();
          const outside = (clip) =>
            box.top < clip.top - 0.5 ||
            box.bottom > clip.bottom + 0.5 ||
            box.left < clip.left - 0.5 ||
            box.right > clip.right + 0.5;
          let clipped = outside({ bottom: innerHeight, left: 0, right: innerWidth, top: 0 });
          for (let parent = row.parentElement; parent && !clipped; parent = parent.parentElement) {
            const style = getComputedStyle(parent);
            if (style.overflowX !== "visible" || style.overflowY !== "visible") {
              clipped = outside(parent.getBoundingClientRect());
            }
          }
          return { clipped, id: row.dataset.job };
        }),
      );
      const size = `${viewport.width}x${viewport.height}`;
      assert.deepEqual(
        rows.map(({ id }) => id),
        shown,
        `The Jobs pane shows the board's first four rows at ${size}`,
      );
      assert.deepEqual(
        rows.filter(({ clipped }) => clipped).map(({ id }) => id),
        [],
        `No Jobs row is clipped at ${size}`,
      );
      await ctx.pageShot(`jobs-board-${size}.png`);
    });
  }
  // Andromeda's station, a hamlet and a lamphouse settlement and the dark beacon, and Phantom's
  // station and settlements cracked and mended.
  async function stationsAndromedaPhantom() {
    await still("stations-andromeda-station", stationModel(5));
    const model = flightModel(5);
    const flight = model.state.flight;
    const sites = settlementsNear({}, ECONOMY, 20000, flight.player);
    await inTurn([0, 1], async (parity) => {
      const site = sites.find((entry) => {
        const [cx, cy] = entry.id.slice("settlement:".length).split(",").map(Number);
        return Math.abs(cx + cy) % 2 === parity;
      });
      assert.ok(site, `Andromeda has a settlement of variant ${parity}`);
      const settled = flightModel(5);
      const settledFlight = settled.state.flight;
      const place = ensureDestination(CONTENT, site.id, settledFlight);
      place.role = "settlement";
      beside(settledFlight, place, { x: -110, y: -20 });
      withoutEnemies(settledFlight);
      await still(`stations-andromeda-settlement-${parity ? "lamphouse" : "hamlet"}`, settled);
    });
    await still("stations-andromeda-dark-beacon", destinationModel(5, "darkBeacon"));
    await still("stations-phantom-station", stationModel(6));
    await inTurn([false, true], async (mended) => {
      const phantom = flightModel(6);
      phantom.state.progress[6].questComplete = mended;
      phantom.state.seenConversations.push("warning:rogueDrones");
      const phantomFlight = phantom.state.flight;
      const homes = ensureDestination(CONTENT, "phantomSettlement1", phantomFlight);
      beside(phantomFlight, homes, { x: -110, y: -20 });
      withoutEnemies(phantomFlight);
      await still(`stations-phantom-homes-${mended ? "mended" : "cracked"}`, phantom);
    });
  }

  // Pickups: Stardust of one and five, ore of one and five, the ammo pack, the upgrade chevron
  // and a discovery cache lit and hidden, across the climb and glint loops; then Needle's black
  // holodisk with its waypoint beacon.
  async function pickups() {
    const model = flightModel(1);
    const flight = model.state.flight;
    flight.objects = [];
    const pickup = (id, screen, fields) =>
      flight.objects.push({ hp: 1, id, kind: "pickup", ...at(flight, screen), ...fields });
    pickup("stardust:browser-1", { x: -220, y: -70 }, { amount: 1, radius: 10, role: "stardust" });
    pickup("stardust:browser-5", { x: -140, y: -70 }, { amount: 5, radius: 12, role: "stardust" });
    pickup("piece:browser-1", { x: -60, y: -70 }, { amount: 1, radius: 7, role: "cargo" });
    pickup("piece:browser-5", { x: 20, y: -70 }, { amount: 5, radius: 7, role: "cargo" });
    pickup(
      "drop:browser-ammo",
      { x: 100, y: -70 },
      { ammoPack: true, radius: CONTENT.tuning.flight.pickupRadius, role: "drop" },
    );
    pickup(
      "drop:browser-upgrade",
      { x: 180, y: -70 },
      { radius: CONTENT.tuning.flight.pickupRadius, role: "drop", upgrade: true },
    );
    pickup("browser-cache:lit", { x: -120, y: 70 }, { amount: 5, radius: 10, role: "discovery" });
    pickup("browser-cache:hidden", { x: 300, y: 10 }, { amount: 5, radius: 10, role: "discovery" });
    await open(canonical(model, "pickups"));
    // The climb loops every 1140 ms: twelve frames 95 ms apart sample it evenly.
    await ctx.frames("pickups", { every: 95, shots: 12 });
    const disk = flightModel(4);
    const diskFlight = disk.state.flight;
    const holodisk = ensureDestination(CONTENT, "holodisk", diskFlight);
    beside(diskFlight, holodisk, { x: -90, y: -30 });
    withoutEnemies(diskFlight);
    await open(canonical(disk, "pickups-holodisk"));
    await ctx.frames("pickups-holodisk", { every: 150, shots: 6 });
  }

  // Resources (art/stardust.md): Stardust and ore of one and five in flight on
  // Phantom's dark field and Sunflower's light field, one Stardust inside Ada's tractor radius
  // with its pull streak, each with the HUD status pill; then the Ship card, the station's
  // welcome balances, Shop price pills, buy confirm, Jobs pane hints and Trade, and the
  // Quests detail of Cartwheel's ore objective, each drawing the Stardust or ore icons.
  async function resources() {
    await inTurn(
      [
        [6, "dark"],
        [1, "light"],
      ],
      async ([galaxy, field]) => {
        const model = flightModel(galaxy);
        const flight = model.state.flight;
        flight.objects = [];
        flight.cargo = 12;
        model.state.economy.stardust = 345;
        const pickup = (id, screen, fields) =>
          flight.objects.push({ hp: 1, id, kind: "pickup", ...at(flight, screen), ...fields });
        pickup(
          "stardust:browser-1",
          { x: -180, y: -60 },
          { amount: 1, radius: 10, role: "stardust" },
        );
        pickup(
          "stardust:browser-5",
          { x: -100, y: -60 },
          { amount: 5, radius: 12, role: "stardust" },
        );
        pickup("piece:browser-1", { x: 100, y: -60 }, { amount: 1, radius: 7, role: "cargo" });
        pickup("piece:browser-5", { x: 180, y: -60 }, { amount: 5, radius: 7, role: "cargo" });
        // About 52 world px from Ada, inside the base 60 tractor radius: the pull streak trails it.
        pickup(
          "stardust:browser-pulled",
          { x: 70, y: 10 },
          { amount: 1, radius: 10, role: "stardust" },
        );
        await open(canonical(model, `resources-flight-${field}`));
        await ctx.frames(`resources-flight-${field}`, { every: 160, shots: 4 });
        await ctx.pageShot(`resources-flight-${field}-page.png`);
      },
    );
    // The Ship card's Stardust and ore rows.
    const ship = flightModel(1);
    ship.state.flight.objects = [];
    ship.state.flight.cargo = 12;
    ship.state.economy.stardust = 345;
    await open(canonical(ship, "resources-ship"), { live: true });
    const shipPage = ctx.page();
    await shipPage.clock.resume();
    await shipPage.locator('[data-ui-navigation="pause"]').click();
    await shipPage.locator('[data-action="pause-ship"]').click();
    await shipPage.locator('[data-dialog="ship"]').waitFor({ state: "visible" });
    await shipPage.waitForTimeout(300);
    await ctx.pageShot("resources-ship-card.png");
    // Docked at Sunflower's nearest station: welcome balances, Shop, a buy confirm, Jobs and
    // Trade.
    const docked = stationModel(1);
    docked.state.economy.stardust = 345;
    const nearest = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
      (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    )[0];
    docked.state.docked = nearest.id;
    docked.state.flight.cargo = 12;
    await open(canonical(docked, "resources-station"), { live: true });
    const station = ctx.page();
    await station.clock.resume();
    const view = async (action, file) => {
      await station.locator(`[data-action="${action}"]`).click();
      await station.waitForTimeout(300);
      await ctx.pageShot(file);
    };
    // A restored docked save can open without the station menu; the page is then kept as is.
    const menu = await station
      .locator('[data-action="open-shop"]')
      .waitFor({ state: "visible", timeout: 5000 })
      .then(
        () => true,
        () => false,
      );
    await ctx.pageShot("resources-station-welcome.png");
    if (menu) {
      await view("open-shop", "resources-station-shop.png");
      await station.locator(".ada-shop-row:has(.ada-price)").first().click();
      await station.waitForTimeout(300);
      await ctx.pageShot("resources-station-confirm.png");
      await view("confirm-cancel-x", "resources-station-shop-again.png");
      await view("shop-back", "resources-station-welcome-again.png");
      await view("open-jobs", "resources-station-jobs.png");
      await view("jobs-back", "resources-station-welcome-after-jobs.png");
      await view("open-exchange", "resources-station-exchange.png");
    }
    // Cartwheel's story at its first mining milestone: the Quests detail's ore objectives.
    const quest = flightModel(2);
    Object.assign(quest.state.progress[2], { deposited: 3, stage: 1 });
    quest.state.flight.cargo = 4;
    withoutEnemies(quest.state.flight);
    await open(canonical(quest, "resources-quest"), { live: true });
    const questPage = ctx.page();
    await questPage.clock.resume();
    await questPage.locator('[data-ui-navigation="pause"]').click();
    await questPage.locator('[data-action="pause-quests"]').click();
    const quests = questPage.locator(".ada-quests-screen");
    await quests.waitFor({ state: "visible" });
    await questPage.waitForTimeout(300);
    await ctx.pageShot("resources-quests-list.png");
    await quests.locator(".ada-quest-list .ada-button").first().click();
    await questPage.waitForTimeout(300);
    await ctx.pageShot("resources-quests-detail.png");
  }

  // Beacons and landmarks: the survey beacon, wreck and nebula landmarks, Andromeda's guide
  // beacons, Needle's channel lamps and practice berth, Whirlpool's current buoys, nursery beacon
  // and quiet crossing.
  async function landmarks() {
    await inTurn(["beacon", "wreck", "nebula"], async (kind) => {
      const galaxy = [1, 2, 3, 4, 5].find((g) => landmarkSites({}, g).some((s) => s.kind === kind));
      assert.ok(galaxy, `Some galaxy has a ${kind} landmark`);
      const site = landmarkSites({}, galaxy).find((entry) => entry.kind === kind);
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      beside(flight, site, { x: -110, y: -20 });
      withoutEnemies(flight);
      await still(`landmarks-${kind}`, model);
    });
    const guide = flightModel(5);
    const guideFlight = guide.state.flight;
    const distance = ({ point }) =>
      Math.hypot(point.x - guideFlight.player.x, point.y - guideFlight.player.y);
    const [slot] = guideBeaconSlots(guideFlight.player, 20000).sort(
      (a, b) => distance(a) - distance(b),
    );
    assert.ok(slot, "Andromeda has a guide beacon near Ada");
    beside(guideFlight, slot.point, { x: -110, y: -20 });
    withoutEnemies(guideFlight);
    await still("landmarks-andromeda-guide-beacon", guide);
    await still(
      "landmarks-needle-lamps-berth",
      destinationModel(4, "needlePractice", {
        projects: ["channelLights", "practiceBerth"],
        screen: { x: 0, y: 0 },
      }),
    );
    await still(
      "landmarks-whirlpool-buoys-nursery",
      destinationModel(3, "family", {
        projects: ["currentBuoys", "nurseryBeacon", "quietCrossing"],
        screen: { x: -60, y: -40 },
      }),
    );
  }

  // Needle's ring gates with Ada passing through practice gate 0 (the steep axis) and the Eye's
  // gate 4 (the shallow axis), and the band over the Eye's ordered debris at its midpoint.
  async function needle() {
    const cases = [
      ["practice", 0],
      ["eye", 4],
    ];
    await inTurn(cases, async ([course, index]) => {
      const model = flightModel(4);
      const flight = model.state.flight;
      const gate = needleCourses(flight)[course].gates[index];
      flight.player = {
        x: gate.point.x - gate.tangent.x * 12,
        y: gate.point.y - gate.tangent.y * 12,
      };
      flight.facing = { ...gate.tangent };
      flight.velocity = { x: gate.tangent.x * 60, y: gate.tangent.y * 60 };
      underPower(flight);
      ensureNeedleDebris(CONTENT, flight);
      withoutEnemies(flight);
      await still(`needle-gate-${course}-${index}`, model);
    });
    const model = flightModel(4);
    const flight = model.state.flight;
    const { path } = needleCourses(flight).eye;
    flight.player = { ...path[Math.floor(path.length / 2)] };
    ensureNeedleDebris(CONTENT, flight);
    withoutEnemies(flight);
    await still("needle-eye-band", model);
  }

  // Ada mid-gate in two of Needle's ring gates at different axes: the authored gate frames the
  // renderer chooses by each gate's projected direction (gameAxis), the two furthest apart in
  // frame order. Each at 2 device px per CSS px, with a close-up.
  async function ringGateAxes() {
    // The practice and Eye courses, which a fresh flight draws.
    const courses = needleCourses(flightModel(4).state.flight);
    const gates = ["practice", "eye"].flatMap((course) =>
      courses[course].gates.map((gate, index) => ({
        axis: needleGateOrientation(gate),
        course,
        index,
      })),
    );
    const axes = gates.map(({ axis }) => axis);
    const picks = [Math.min(...axes), Math.max(...axes)].map((axis) =>
      gates.find((gate) => gate.axis === axis),
    );
    assert.notEqual(picks[0].axis, picks[1].axis, "Needle's gates show two axes");
    await inTurn(picks, async ({ axis, course, index }) => {
      const model = flightModel(4);
      const flight = model.state.flight;
      const gate = needleCourses(flight)[course].gates[index];
      flight.player = { ...gate.point };
      flight.facing = { ...gate.tangent };
      flight.velocity = { x: gate.tangent.x * 60, y: gate.tangent.y * 60 };
      underPower(flight);
      ensureNeedleDebris(CONTENT, flight);
      withoutEnemies(flight);
      const name = `ring-gate-axes-${axis}-${course}-${index}`;
      await open(canonical(model, name), { deviceScaleFactor: 2 });
      await ctx.frames(name);
      await ctx.closeUp(`art-${name}-close.png`, { side: 360 });
    });
  }

  // The next ring's speed sign in each band, with Ada short of the practice course's first ring.
  async function ringSpeedSigns() {
    await inTurn(Object.entries({ green: 40, red: 150, yellow: 105 }), async ([band, speed]) => {
      const model = flightModel(4);
      const { flight } = model.state;
      // The course is the current one, so its next ring shows its speed.
      model.state.progress[4].known = ["elderLoom", "needlePractice"];
      model.state.progress[4].needle = {
        approach: "independent",
        briefed: true,
        bobbinLit: 0,
        braidLit: 0,
        eyeLit: 0,
        met: true,
        practiceLit: 0,
        practiceThanked: false,
      };
      const [gate] = needleCourses(flight).practice.gates;
      flight.player = {
        x: gate.point.x - gate.tangent.x * 90,
        y: gate.point.y - gate.tangent.y * 90,
      };
      flight.facing = { ...gate.tangent };
      flight.velocity = { x: gate.tangent.x * speed, y: gate.tangent.y * speed };
      underPower(flight);
      ensureNeedleDebris(CONTENT, flight);
      withoutEnemies(flight);
      await still(`ring-speed-signs-${band}`, model);
    });
  }

  // Friendly craft and whales: Whirlpool's Marlo and the whale family, Cartwheel's blocking
  // pilot, and Phantom's allies in three turns of eight, each with Marlo.
  async function craft() {
    await inTurn(["whale", "family"], async (id) => {
      const model = destinationModel(3, id, { screen: { x: -40, y: -40 } });
      await open(canonical(model, `craft-whirlpool-${id}`));
      await settle();
      await ctx.frames(`craft-whirlpool-${id}`, { every: 250, shots: 3 });
    });
    const story = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    story.state.unlocked = [1, 2];
    story.startGalaxy(2);
    story.state.progress[2].introduced = true;
    story.state.dialogue = null;
    const storyFlight = story.state.flight;
    storyFlight.shots = [];
    storyFlight.velocity = { x: 0, y: 0 };
    const hub = located(story, "hub");
    withoutEnemies(storyFlight);
    beside(storyFlight, hub, { x: -150, y: -10 });
    await still("craft-cartwheel-hub-moored", story);
    const specs = [1, 2, 3, 4, 5].map((galaxy) => ({
      activityCompleted: true,
      galaxy,
      projects: (PROJECTS[galaxy] ?? []).map(({ ally, id }) => ({ ally, project: id })),
    }));
    const roster = phantomAllyRoster(specs, SHIP_REACH);
    await inTurn([0, 1, 2], async (turn) => {
      const model = flightModel(6);
      const flight = model.state.flight;
      withoutEnemies(flight);
      assert.ok(flight.phantom, "Phantom's flight carries its chapter state");
      const allies = rotatePhantomAllies(roster, turn, flight).map((ally) => ({
        ...ally,
        jumpAge: 1,
        velocity: { x: 0, y: -20 },
      }));
      flight.phantom.allies = allies;
      await open(canonical(model, `craft-phantom-allies-${turn + 1}`));
      await settle();
      await ctx.frames(`craft-phantom-allies-${turn + 1}`);
    });
  }

  // Each galaxy's backdrop with its motif field and decorations, no play objects.
  async function backdrops() {
    const manifest = await ctx.served("/art/manifest.json");
    const { debris } = await ctx.served(manifest.backdropLayers);
    const rockArt = readAsteroidCatalog(await ctx.served("/art/asteroids.json"));
    assert.ok(rockArt, "Art's asteroid catalog must read as version 1");
    await inTurn(ALL, async (galaxy) => {
      const serialized = backdropFixture(rockArt, debris, galaxy);
      const name = `backdrops-${GALAXY_ID[galaxy]}`;
      ctx.fixtureFile(name, scope, serialized);
      await open(serialized);
      await ctx.frames(name);
    });
  }

  /**
   * Opens a galaxy-one flight, with Whirlpool unlocked, as the fixture `name` and goes to the
   * galaxy map's Galaxies view on the running page clock.
   */
  async function galaxyMap(name, options) {
    const model = flightModel(1, { unlocked: [1, 3] });
    // The Paused card offers Map once the prologue and the opening are seen.
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    model.state.progress[3].opened = true;
    model.state.flight.objects = [];
    await ctx.openFixture(canonical(model, name), { ...options, live: true });
    const page = ctx.page();
    await page.clock.resume();
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-map"]').click();
    await page.locator('[data-dialog="map"] [data-action="map-galaxies"]').click();
    await page.locator('[data-dialog="galaxies"]').waitFor();
    await page.waitForTimeout(800);
    return page;
  }

  async function galaxyWarp(withLandmarks = false) {
    const viewport = { width: 720, height: 360 };
    const model = flightModel(1, {
      ...(withLandmarks ? { entropy: () => 3101655913 } : {}),
      unlocked: [1, 3],
    });
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    model.state.progress[3].opened = true;
    const flight = model.state.flight;
    const landmarks = withLandmarks
      ? [
          { screen: { x: -105, y: 43 }, sprite: "asteroid-l2" },
          { screen: { x: 132, y: -52 }, sprite: "asteroid-l1" },
          { screen: { x: 230, y: 86 }, sprite: "asteroid-s1" },
        ].map(({ screen, sprite }, index) => {
          const art = ASTEROID_ART.asteroids.find((entry) => entry.id === sprite);
          assert.ok(art, `The warp landmark needs ${sprite}`);
          return { art, id: `browser-warp:rock:${index}`, screen };
        })
      : [];
    flight.objects = landmarks.map(({ art, id, screen }) => ({
      asteroid: art.id,
      hp: 99,
      id,
      kind: "rock",
      radius: art.footprintRadius,
      ...at(flight, screen),
    }));
    const prefix = withLandmarks ? "ada-0603" : "ada-0602";
    await open(canonical(model, `${prefix}-galaxy-warp`), {
      deviceScaleFactor: withLandmarks ? 2 : 1,
      live: true,
      viewport,
    });
    const page = ctx.page();
    const warp = page.locator("canvas.ada-jump");
    const route = page.locator('[data-dialog="galaxies"]');
    await page.clock.resume();
    await waitForWarpEnd(page);
    if (withLandmarks) {
      await ctx.pageShot(`${prefix}-flight-source.png`);
    }
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-map"]').click();
    await page.locator('[data-dialog="map"] [data-action="map-galaxies"]').click();
    assert.ok(await route.isVisible(), "Galaxies opens immediately from the local map");
    assert.equal(await warp.count(), 0, "Opening Galaxies does not start a warp");
    await selectWhirlpool(page);
    await pauseClock(page);
    const chartShip = await route.locator(".ada-route-ship").boundingBox();
    assert.ok(chartShip, "The selected chart ship has a visible anchor");
    if (withLandmarks) {
      const nodes = await route
        .locator(".ada-route-marker:not([data-earth])")
        .evaluateAll((markers) => markers.map((marker) => marker.dataset.position));
      assert.deepEqual(nodes, ["1", "2", "3", "4", "5", "6"]);
      await ctx.pageShot(`${prefix}-map-source.png`);
    }

    await route.locator('[data-action="galaxy-jump"]').click();
    assert.equal(await warp.count(), 1, "Jump to Whirlpool starts its warp");
    const coverMs = 833;
    await page.clock.runFor(160);
    await ctx.pageShot(`${prefix}-map-to-flight-ignition.png`);
    // The local flashes use concentric gradients; the tunnel's fallback gradient does not.
    // Start tracing after ignition, which also uses a concentric gradient.
    await page.clock.runFor(320);
    await warp.evaluate((canvas) => {
      const context = canvas.getContext("2d");
      const native = context.createRadialGradient;
      canvas.captureWarpFlashes = [];
      context.createRadialGradient = function (x, y, r0, x1, y1, radius) {
        if (r0 === 0 && x === x1 && y === y1 && radius > 0) {
          canvas.captureWarpFlashes.push({ at: performance.now(), radius, x, y });
        }
        return native.call(this, x, y, r0, x1, y1, radius);
      };
    });
    await page.clock.runFor(coverMs - 480 + 16);
    await ctx.pageShot(`${prefix}-map-to-flight-covered.png`);

    const flashes = new Map();
    async function sampleFlashes(elapsed) {
      assert.ok(elapsed < 6500, "The warp completes within the capture budget");
      await page.clock.runFor(16);
      const frame = await page.evaluate(() => {
        const canvas = document.querySelector("canvas.ada-jump");
        if (!canvas) {
          return null;
        }
        const samples = canvas.captureWarpFlashes.splice(0);
        const context = canvas.getContext("2d");
        const opaque =
          samples.length > 0 &&
          [
            [2, 2],
            [canvas.width - 3, 2],
            [2, canvas.height - 3],
            [canvas.width - 3, canvas.height - 3],
          ].every(([x, y]) => context.getImageData(x, y, 1, 1).data[3] === 255);
        return { opaque, samples };
      });
      if (!frame) {
        return;
      }
      const improved = new Set();
      for (const sample of frame.samples) {
        const key = `${sample.x},${sample.y}`;
        let flash = flashes.get(key);
        if (!flash) {
          flash = { samples: [] };
          flashes.set(key, flash);
        }
        flash.samples.push(sample.radius);
        if (!flash.peak || sample.radius > flash.peak.radius) {
          flash.peak = { ...sample, opaque: frame.opaque };
          flash.peakIndex = flash.samples.length - 1;
          improved.add(flash);
        }
      }
      if (improved.size > 0) {
        const image = await page.screenshot();
        for (const flash of improved) {
          flash.image = image;
        }
      }
      await sampleFlashes(elapsed + 16);
    }
    await sampleFlashes(0);

    const ordered = [...flashes.values()].sort((a, b) => a.peak.at - b.peak.at);
    assert.equal(ordered.length, 2, "The renderer presents exactly two local flashes");
    const names = ["source-flash", "destination-flash"];
    await inTurn([...ordered.entries()], async ([index, flash]) => {
      const { image, peak, peakIndex, samples } = flash;
      const rise = samples.slice(0, peakIndex + 1);
      const fall = samples.slice(peakIndex);
      assert.ok(
        rise[0] < peak.radius &&
          fall.at(-1) < peak.radius &&
          rise.every((radius, index) => index === 0 || radius >= rise[index - 1]) &&
          fall.every((radius, index) => index === 0 || radius <= fall[index - 1]),
        "Each anchor has one flash that grows and contracts around its measured peak",
      );
      assert.equal(peak.opaque, true, "Both flash peaks stay under opaque cover");
      await ctx.pageShot(`${prefix}-map-to-flight-${names[index]}.png`, undefined, image);
    });
    const peaks = ordered.map(({ peak }) => peak);
    const [source, destination] = peaks;
    assert.ok(
      Math.hypot(source.x - destination.x, source.y - destination.y) > 1,
      "The departure and destination flashes have distinct anchors",
    );
    assert.ok(destination.at > source.at, "The chart flashes before the flight");
    assert.equal(await route.isVisible(), false, "The covered switch leaves Galaxies");
    await page.clock.resume();
    await waitForWarpEnd(page);
    await page.locator("#game-canvas > canvas").waitFor({ state: "visible" });
    await ctx.pageShot(`${prefix}-map-to-flight-arrived.png`);
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-dialog="pause"]').waitFor({ state: "visible" });
    if (withLandmarks) {
      save("ada-0603-source-observations.json", {
        chartShip,
        landmarks: landmarks.map(({ art, id, screen }) => ({ id, screen, sprite: art.id })),
        peaks,
      });
    }
  }
  // The local map's bound at 720x360 in Sunflower and Phantom, with every landmark charted:
  // fully zoomed out, then dragged hard toward each of the square's four tips and four seams,
  // where panning stops.
  const MAP_BOUND_DRAGS = {
    down: { x: 0, y: -200 },
    "down-left": { x: 400, y: -200 },
    "down-right": { x: -400, y: -200 },
    left: { x: 600, y: 0 },
    right: { x: -600, y: 0 },
    up: { x: 0, y: 200 },
    "up-left": { x: 400, y: 200 },
    "up-right": { x: -400, y: 200 },
  };
  async function mapBounds() {
    await inTurn([1, 6], async (galaxy) => {
      const model = flightModel(galaxy);
      model.state.prologueSeen = true;
      model.state.progress[galaxy].opened = true;
      model.state.progress[galaxy].charted = landmarkSites({}, galaxy).map(({ id }) => id);
      model.state.flight.objects = [];
      const name = `map-bounds-${GALAXY_ID[galaxy]}`;
      await ctx.openFixture(canonical(model, name), {
        live: true,
        viewport: { height: 360, width: 720 },
      });
      const page = ctx.page();
      await page.clock.resume();
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await page.locator('[data-dialog="map"]').waitFor();
      await page.waitForTimeout(400);
      // The view's centre, clear of the header, tools, footer and panel.
      const centre = { x: 360, y: 180 };
      const eight = [0, 1, 2, 3, 4, 5, 6, 7];
      await page.mouse.move(centre.x, centre.y);
      await inTurn(eight, async () => {
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(60);
      });
      await page.waitForTimeout(200);
      await ctx.pageShot(`${name}-zoomed-out.png`);
      await inTurn(Object.entries(MAP_BOUND_DRAGS), async ([edge, drag]) => {
        // Eight drags cross the square's projected extent at minScale: the view stops at its edge.
        await inTurn(eight, async () => {
          await page.mouse.move(centre.x - drag.x / 2, centre.y - drag.y / 2);
          await page.mouse.down();
          await page.mouse.move(centre.x + drag.x / 2, centre.y + drag.y / 2, { steps: 4 });
          await page.mouse.up();
        });
        await page.waitForTimeout(200);
        await ctx.pageShot(`${name}-${edge}.png`);
      });
    });
  }

  /**
   * Focuses `selector` from the keyboard, so it matches :focus-visible: the focus moves on and
   * back, inside the open card's focus loop.
   */
  async function keyboardFocus(page, selector) {
    await page.locator(selector).focus();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await page.locator(`${selector}:focus-visible`).waitFor();
    await page.waitForTimeout(150);
  }
  /**
   * The focus cue on `selector` (art/controls.md "Focus ring"): the Kit ring on the button's or
   * its face's ::after, and no outline or shadow of Ada's own on the button.
   */
  async function kitRingFocus(page, selector) {
    const cue = await page.locator(selector).evaluate((button) => {
      const style = getComputedStyle(button);
      const host = button.querySelector(":scope > .ui-button-face") ?? button;
      const ring = getComputedStyle(host, "::after");
      return {
        boxShadow: style.boxShadow,
        outlineStyle: style.outlineStyle,
        ring: ring.boxShadow !== "none" || ring.outlineStyle !== "none",
      };
    });
    assert.equal(cue.outlineStyle, "none", `${selector} draws no outline of its own`);
    assert.equal(cue.boxShadow, "none", `${selector} draws no shadow of its own`);
    assert.ok(cue.ring, `${selector} draws the Kit focus ring`);
  }
  // Card focus and the galaxy destination action: Resume focused on the Paused card and Back on
  // Settings, the galaxy map's destination action with a short and a long galaxy name (Needle,
  // Andromeda), each sized to its label, then the station's Talk choice and its purchase
  // confirmation's Cancel and Buy focused.
  async function focusAndGalaxyAction() {
    // Every galaxy unlocked; the Paused card offers Map once the prologue and the opening are seen.
    const model = flightModel(1);
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    model.state.flight.objects = [];
    await ctx.openFixture(canonical(model, "focus-and-galaxy-action"), { live: true });
    const page = ctx.page();
    await page.clock.resume();
    await page.locator('[data-ui-navigation="pause"]').click();
    const resume = '[data-action="pause-resume"]';
    await keyboardFocus(page, resume);
    await kitRingFocus(page, resume);
    await ctx.pageShot("focus-and-galaxy-action-pause.png");
    await page.locator('[data-action="pause-settings"]').click();
    const back = '[data-action="settings-close"]';
    await keyboardFocus(page, back);
    await kitRingFocus(page, back);
    await ctx.pageShot("focus-and-galaxy-action-settings.png");
    await page.locator(back).click();
    await page.locator('[data-action="pause-map"]').click();
    await page.locator('[data-dialog="map"] [data-action="map-galaxies"]').click();
    const dialog = '[data-dialog="galaxies"]';
    await page.locator(dialog).waitFor();
    const jump = `${dialog} [data-action="galaxy-jump"]`;
    const widths = [];
    await inTurn(["Needle", "Andromeda"], async (name) => {
      await page.locator(`${dialog} .ada-route-marker[aria-label$=", ${name}"]`).click();
      await page.locator(jump, { hasText: name }).waitFor();
      await page.waitForTimeout(400);
      await ctx.pageShot(`focus-and-galaxy-action-${name.toLowerCase()}.png`);
      widths.push(
        await page.evaluate(
          ({ panel, selector }) => ({
            button: document.querySelector(selector).getBoundingClientRect().width,
            label: document.querySelector(`${selector} .ui-control-label`).getBoundingClientRect()
              .width,
            panel: document.querySelector(panel).getBoundingClientRect().width,
          }),
          { panel: `${dialog} .ada-route-panel`, selector: jump },
        ),
      );
    });
    const [short, long] = widths;
    assert.ok(long.label > short.label, "Andromeda's label is longer than Needle's");
    assert.ok(
      Math.abs(long.button - short.button - (long.label - short.label)) < 1,
      `The destination action grows with its label: ${JSON.stringify(widths)}`,
    );
    for (const width of widths) {
      assert.ok(width.button > width.label && width.button <= width.panel, JSON.stringify(width));
    }
    // Docked at Cartwheel's hub with its introduction due in Talk, as
    // src/model/cartwheelHubLifecycle.test.ts reaches it: a focused Talk choice, then a focused
    // Cancel and Buy in a purchase confirmation.
    const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    hub.state.progress[2].opened = true;
    hub.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, hub);
    hub.state.economy.stardust = 2000;
    hub.state.flight.dangerFor = 0;
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
    assert.ok(hub.stationTalk?.panel, "The hub's introduction waits in Talk");
    await ctx.openFixture(canonical(hub, "focus-and-galaxy-action-station"), { live: true });
    const station = ctx.page();
    await station.clock.resume();
    await station.locator('[data-station] [data-action="open-talk"]').click();
    const choice = "[data-station] .ada-story-button:not([hidden])";
    await station.locator(choice).first().waitFor({ state: "visible" });
    await station
      .locator(choice)
      .first()
      .evaluate((button) => {
        button.dataset.captureFocus = "";
      });
    const talk = "[data-station] [data-capture-focus]";
    await keyboardFocus(station, talk);
    await kitRingFocus(station, talk);
    await ctx.pageShot("focus-and-galaxy-action-station-talk.png");
    await station.locator('[data-station] [data-action="open-shop"]').click();
    await station.locator(".ada-shop-row:has(.ada-price):not(:disabled)").first().click();
    await station.locator('[data-station-confirm] [data-action="confirm-buy"]').waitFor();
    await inTurn(["confirm-cancel", "confirm-buy"], async (action) => {
      const button = `[data-station-confirm] [data-action="${action}"]`;
      await keyboardFocus(station, button);
      await kitRingFocus(station, button);
      await ctx.pageShot(`focus-and-galaxy-action-station-${action}.png`);
    });
  }

  // The UI policy views (art/controls.md "Buttons" and "Disabled states"): each surface at
  // 1280x720 and 720x360, in normal and forced colors.
  const UI_POLICY_VIEWS = [
    { colours: "none", name: "1280x720", viewport: { height: 720, width: 1280 } },
    { colours: "active", name: "1280x720-forced", viewport: { height: 720, width: 1280 } },
    { colours: "none", name: "720x360", viewport: { height: 360, width: 720 } },
    { colours: "active", name: "720x360-forced", viewport: { height: 360, width: 720 } },
  ];
  /** Runs `step` in each UI policy view on the open page, then returns to normal colours. */
  async function inPolicyViews(page, step) {
    await inTurn(UI_POLICY_VIEWS, async (view) => {
      await page.setViewportSize(view.viewport);
      await page.emulateMedia({ forcedColors: view.colours });
      await page.waitForTimeout(150);
      await step(view);
    });
    await page.emulateMedia({ forcedColors: "none" });
  }
  /**
   * Audits every shown button on the page's current surface (focusAudit) and records each
   * problem against `surface` and the view; at least one button must be checked.
   */
  async function auditFocus(page, problems, surface, view) {
    await page.keyboard.press("Shift");
    const audit = await page.evaluate(focusAudit, { scope: ".ada-controls,.ada-start" });
    assert.ok(
      audit.checked.length > 0,
      `${surface} (${view.name}) has keyboard-focused buttons; skipped ${audit.skipped.join(", ")}`,
    );
    problems.push(...audit.problems.map((problem) => ({ surface, view: view.name, ...problem })));
  }
  /**
   * Sets the native disabled state on each `selector` match for a still frame of its look, on a
   * paused clock so no render restores it, and saves the page as `file`.
   */
  async function disabledShot(page, selector, file) {
    const set = (on) =>
      page.evaluate(
        ({ disabled, target }) => {
          for (const button of document.querySelectorAll(target)) {
            button.disabled = disabled;
          }
        },
        { disabled: on, target: selector },
      );
    await pauseClock(page);
    await set(true);
    await ctx.pageShot(file);
    await set(false);
    await page.clock.resume();
  }
  /** Waits for `selector` on `page`; if it never shows, saves the page as `file` first. */
  async function shown(page, selector, file) {
    try {
      await page.locator(selector).first().waitFor({ state: "visible" });
    } catch (error) {
      await ctx.pageShot(file);
      throw error;
    }
  }
  /** The UI policy audit's problems must be none once every view is taken. */
  function noPolicyProblems(problems) {
    assert.deepEqual(problems, [], `UI policy problems: ${JSON.stringify(problems, null, 1)}`);
  }

  // UI policy on the start screen, the Menu and Settings cards and a storybook page, in each
  // view: every button's focus cue (no ring, a visible change), Settings' Back focused, the Menu
  // disc and the close X disabled (forced, for their look), and a storybook page's copy focused,
  // the one ring (a reading region), with its choice column at its share of the panel's inner
  // width on the notched phone.
  async function uiPolicy() {
    const problems = [];
    const page = await ctx.openHome(canonical(flightModel(1), "ui-policy-home"));
    await page.locator('[data-ui-navigation="menu"]').waitFor({ state: "visible" });
    await inPolicyViews(page, async (view) => {
      await auditFocus(page, problems, "start", view);
      await disabledShot(
        page,
        '[data-ui-navigation="menu"]',
        `ui-policy-start-menu-disabled-${view.name}.png`,
      );
    });
    await page.locator('[data-ui-navigation="menu"]').click();
    await page
      .locator('[data-dialog="pause"][data-navigation="menu"]')
      .waitFor({ state: "visible" });
    await inPolicyViews(page, (view) => auditFocus(page, problems, "menu", view));
    await page
      .locator('[data-dialog="pause"][data-navigation="menu"] [data-action="pause-settings"]')
      .click();
    const close = '[data-action="close-settings"]';
    await page.locator(close).waitFor();
    const back = '[data-action="settings-close"]';
    await inPolicyViews(page, async (view) => {
      await auditFocus(page, problems, "settings", view);
      await keyboardFocus(page, back);
      await ctx.pageShot(`ui-policy-settings-back-focus-${view.name}.png`);
      await disabledShot(page, close, `ui-policy-settings-close-disabled-${view.name}.png`);
    });
    // A first launch: Start opens the opening's storybook pages in Grandma's garden, laid out
    // at each view's size from the start (a story run keeps its first placement).
    const panel = ".ada-story-panel:not(.ada-dialogue-panel):not([hidden])";
    const copy = `${panel} .ada-story-copy`;
    await inTurn(UI_POLICY_VIEWS, async (policy) => {
      // The small views take the notched phone instead, whose safe-area insets narrow the panel
      // most (art/layout.md "Storybook page").
      const notch = policy.viewport.width === 720;
      const view = notch
        ? {
            ...policy,
            name: policy.name.replace("720x360", NOTCH_VIEW.name),
            viewport: NOTCH_VIEW.viewport,
          }
        : policy;
      const story = await ctx.openHome(null, { viewport: view.viewport });
      await story.emulateMedia({ forcedColors: view.colours });
      await shown(story, '[data-action="start"]', `ui-policy-story-home-${view.name}.png`);
      if (notch) {
        await pauseClock(story);
        await ctx.phoneInsets();
        await story.clock.resume();
      }
      await story.locator('[data-action="start"]').click();
      await story.locator(`${panel} [data-action="story-next"]`).waitFor();
      await story.waitForTimeout(1500);
      await auditFocus(story, problems, "storybook", view);
      // The copy is a Kit scroller: in the Tab order only while it scrolls (data-ui-scrolls),
      // when a key's focus shows the Kit scroller ring as a solid outline inside its edge.
      const scrolls = await story
        .locator(copy)
        .evaluate((node) => ({ marked: node.hasAttribute("data-ui-scrolls"), tab: node.tabIndex }));
      if (scrolls.marked) {
        await keyboardFocus(story, copy);
        const outline = await story
          .locator(copy)
          .evaluate((node) => getComputedStyle(node).outlineStyle);
        assert.equal(
          outline,
          "solid",
          `The scrolling story copy shows the Kit ring (${view.name})`,
        );
      } else {
        assert.ok(scrolls.tab < 0, `A story copy that fits takes no Tab stop (${view.name})`);
      }
      // On the notched phone the insets narrow the panel's columns' room (storyPanelLayout), at s
      // CSS px each; the dialogue panel lays its columns out in whole units, so the room is within
      // one unit of it. The choice column, the panel grid's second track, is never wider than the
      // text column, its first.
      if (notch) {
        const { room, tracks } = await story
          .locator(`${panel} .ui-dialogue-panel`)
          .evaluate((node) => ({
            room: node.getBoundingClientRect().width,
            tracks: getComputedStyle(node).gridTemplateColumns.split(" ").map(parseFloat),
          }));
        const expected = storyPanelLayout(NOTCH.insets, NOTCH.view).columns.width * NOTCH.s;
        assert.ok(
          Math.abs(room - expected) < NOTCH.s + 1,
          `The ${view.name} columns' room is ${expected} CSS px wide: ${room}`,
        );
        assert.ok(
          (tracks[1] ?? 0) <= tracks[0] + 1,
          `The ${view.name} choice column is no wider than the text: ${tracks.join(" ")}`,
        );
      }
      await ctx.pageShot(`ui-policy-story-copy-focus-${view.name}.png`);
    });
    noPolicyProblems(problems);
  }

  // UI policy in flight and docked, in each view: every button's focus cue on the HUD, the
  // Paused card, the Ship card, the map and each station page; the weapon discs (the selected
  // and an idle one) and the pause disc disabled (forced, for their look); the Ship card's empty
  // Carrying and Towing rows (disabled); and Cartwheel's hub shop, Jobs and Projects, with the
  // docking bay funded and every price unaffordable.
  async function uiPolicyFlight() {
    const problems = [];
    const model = flightModel(1);
    const flight = model.state.flight;
    flight.objects = [];
    flight.ownedWeapons = [...new Set([...flight.ownedWeapons, "scattershot"])];
    flight.ammo.scattershot = Math.max(flight.ammo.scattershot, 20);
    const serialized = canonical(model, "ui-policy-flight");
    // The save's start screen, kept if it never offers Continue.
    const home = await ctx.openHome(serialized);
    await shown(
      home,
      '.ada-start > .ui-layout-row > [data-action="continue"]',
      "ui-policy-flight-home.png",
    );
    await ctx.openFixture(serialized, { live: true });
    const page = ctx.page();
    await page.locator(".ada-weapon-group > .ada-weapon").first().waitFor({ state: "visible" });
    await inPolicyViews(page, async (view) => {
      await auditFocus(page, problems, "hud", view);
      await disabledShot(
        page,
        '.ada-weapon-group > .ada-weapon,[data-ui-navigation="pause"]',
        `ui-policy-hud-disabled-${view.name}.png`,
      );
    });
    await page.clock.resume();
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-resume"]').waitFor({ state: "visible" });
    await inPolicyViews(page, (view) => auditFocus(page, problems, "paused", view));
    await page.locator('[data-action="pause-ship"]').click();
    await page.locator('[data-action="close-ship"]').waitFor({ state: "visible" });
    assert.equal(
      await page.locator(".ada-ship-row:disabled").count(),
      2,
      "The empty Carrying and Towing rows are disabled",
    );
    await inPolicyViews(page, async (view) => {
      await auditFocus(page, problems, "ship", view);
      await ctx.pageShot(`ui-policy-ship-disabled-rows-${view.name}.png`);
    });
    await page.locator('[data-action="close-ship"]').click();
    await page.locator('[data-action="pause-map"]').click();
    await page.locator('[data-action="map-close"]').waitFor({ state: "visible" });
    await inPolicyViews(page, async (view) => {
      await auditFocus(page, problems, "map", view);
      await disabledShot(
        page,
        ".ada-map-frame .ada-map-card > .ada-close",
        `ui-policy-map-close-disabled-${view.name}.png`,
      );
    });
    // Docked at Cartwheel's hub as focus-and-galaxy-action docks there, with its docking bay
    // funded and no Stardust.
    const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    hub.state.progress[2].opened = true;
    hub.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, hub);
    hub.state.flight.dangerFor = 0;
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
    fund(hub, 2, ["dockingBay"]);
    hub.state.economy.stardust = 0;
    await ctx.openFixture(canonical(hub, "ui-policy-station"), { live: true });
    const station = ctx.page();
    await station.clock.resume();
    await station.locator("[data-station]").waitFor({ state: "visible" });
    await inTurn(
      ["open-shop", "open-jobs", "open-projects", "open-exchange"],
      async (pageAction) => {
        const tab = station.locator(`[data-station] [data-action="${pageAction}"] >> visible=true`);
        if ((await tab.count()) === 0 || !(await tab.isEnabled())) {
          return;
        }
        await tab.click();
        await station.waitForTimeout(300);
        const surface = `station-${pageAction.slice("open-".length)}`;
        await inPolicyViews(station, async (view) => {
          await auditFocus(station, problems, surface, view);
          if (pageAction === "open-shop" && view.colours === "active") {
            // Every line of a locked pack takes GrayText, as a probe resolves it here.
            const colours = await station.evaluate(() => {
              const probe = document.body.appendChild(document.createElement("span"));
              probe.style.color = "GrayText";
              const grey = getComputedStyle(probe).color;
              probe.remove();
              const lines = [
                ...document.querySelectorAll(
                  ".ada-shop-row[data-requires-weapon]:not(:focus-visible) :is(.ada-shop-name,.ada-shop-level)",
                ),
              ].map((node) => getComputedStyle(node).color);
              return { grey, lines };
            });
            assert.ok(colours.lines.length > 0, "The hub's shop shows locked packs");
            assert.deepEqual(
              [...new Set(colours.lines)],
              [colours.grey],
              `Locked packs are GrayText in forced colors (${view.name})`,
            );
          }
          await ctx.pageShot(`ui-policy-${surface}-${view.name}.png`);
        });
      },
    );
    noPolicyProblems(problems);
  }

  // The focus ring sets (gc-0062, art/controls.md "Focus ring"): each control keyboard-focused
  // on the notched phone with its insets and at 720x360, in normal and forced colours, the page
  // and a crop around the control. Taken before and after a change to the ring for review.
  const FOCUS_RING_VIEWS = [
    { insets: true, name: NOTCH_VIEW.name, viewport: NOTCH_VIEW.viewport },
    { insets: false, name: "720x360", viewport: { height: 360, width: 720 } },
  ];
  const FOCUS_RING_COLOURS = ["none", "active"];
  /** Gives `selector`'s first shown match keyboard focus: a key press, then a focus move. */
  async function ringFocus(page, selector) {
    const control = page.locator(`${selector} >> visible=true`).first();
    await page.keyboard.press("Shift");
    await control.focus();
    assert.ok(
      await control.evaluate(
        (node) => node === document.activeElement && node.matches(":focus-visible"),
      ),
      `${selector} takes keyboard focus`,
    );
    await page.waitForTimeout(150);
    return control;
  }
  /**
   * In the page: the focused control's Kit ring (its host's ::after) as its edge box, depth, inner
   * and outer boxes, whether it is inset, each text line's box and its glyphs' ink box (canvas
   * text metrics from the line's baseline), the lines whose ink the ring band covers and the
   * box its clipping ancestors leave, in CSS px.
   */
  function ringGeometry(control) {
    const box = (r) => ({ bottom: r.bottom, left: r.left, right: r.right, top: r.top });
    const grow = (r, by) => ({
      bottom: r.bottom + by,
      left: r.left - by,
      right: r.right + by,
      top: r.top - by,
    });
    const meets = (a, b) =>
      a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    // Within a hundredth of a px, the rounding of scaled lengths.
    const inside = (a, b) =>
      a.left >= b.left - 0.01 &&
      a.right <= b.right + 0.01 &&
      a.top >= b.top - 0.01 &&
      a.bottom <= b.bottom + 0.01;
    const host =
      control.querySelector(":scope > .ui-button-face:not(.ui-hud-disc-face)") ?? control;
    const block = getComputedStyle(host).position === "static" ? control : host;
    const ring = getComputedStyle(host, "::after");
    const at = block.getBoundingClientRect();
    const edge = {
      bottom: at.bottom - parseFloat(ring.bottom),
      left: at.left + parseFloat(ring.left),
      right: at.right - parseFloat(ring.right),
      top: at.top + parseFloat(ring.top),
    };
    const shadows = ring.boxShadow === "none" ? [] : ring.boxShadow.split(/,(?![^(]*\))/u);
    const inset = shadows.some((layer) => layer.includes("inset"));
    const spreads = shadows.map((layer) =>
      parseFloat(layer.match(/(-?[\d.]+)px(?=\s*(?:inset)?\s*$)/u)?.[1] ?? 0),
    );
    const depth =
      ring.outlineStyle === "none" ? Math.max(0, ...spreads) : parseFloat(ring.outlineWidth);
    const outlineInset = ring.outlineStyle !== "none" && parseFloat(ring.outlineOffset) < 0;
    const inner = inset || outlineInset ? grow(edge, -depth) : edge;
    const outer = inset || outlineInset ? edge : grow(edge, depth);
    const lines = [];
    const measure = document.createElement("canvas").getContext("2d");
    const walker = document.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || !node.parentElement.checkVisibility()) {
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(node);
      const style = getComputedStyle(node.parentElement);
      measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const text = node.textContent.trim();
      const metrics = measure.measureText(text);
      const rects = [...range.getClientRects()];
      for (const rect of rects) {
        const baseline = rect.top + metrics.fontBoundingBoxAscent;
        // One line measures its glyphs' side bearings; a wrapped line keeps its advance box.
        const start =
          rect.left +
          measure.measureText(node.textContent.slice(0, node.textContent.indexOf(text))).width;
        const sides =
          rects.length === 1
            ? {
                left: start - metrics.actualBoundingBoxLeft,
                right: start + metrics.actualBoundingBoxRight,
              }
            : { left: rect.left, right: rect.right };
        lines.push({
          ink: {
            bottom: baseline + metrics.actualBoundingBoxDescent,
            ...sides,
            top: baseline - metrics.actualBoundingBoxAscent,
          },
          text,
          ...box(rect),
        });
      }
    }
    const covered = lines.filter(({ ink }) => meets(ink, outer) && !inside(ink, inner));
    // Every clipping ancestor's padding box, intersected.
    let clip = null;
    for (let node = control.parentElement; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.overflowX !== "visible" || style.overflowY !== "visible") {
        const r = node.getBoundingClientRect();
        const own = {
          bottom: r.top + node.clientTop + node.clientHeight,
          left: r.left + node.clientLeft,
          right: r.left + node.clientLeft + node.clientWidth,
          top: r.top + node.clientTop,
        };
        clip =
          clip === null
            ? own
            : {
                bottom: Math.min(clip.bottom, own.bottom),
                left: Math.max(clip.left, own.left),
                right: Math.min(clip.right, own.right),
                top: Math.max(clip.top, own.top),
              };
      }
    }
    return {
      clip,
      clipped: clip !== null && !inside(outer, clip),
      control: box(control.getBoundingClientRect()),
      covered,
      depth,
      inner,
      inset: inset || outlineInset,
      lines,
      outer,
    };
  }
  /**
   * Saves `selector` keyboard-focused in each colour mode as `<set>-<view>[-forced]-<name>`: the
   * page, a crop 16 px around the control and the ring's geometry (ringGeometry). The ring band
   * must leave every text line's ink clear.
   */
  async function ringShots(page, set, view, name, selector) {
    await inTurn(FOCUS_RING_COLOURS, async (colours) => {
      await page.emulateMedia({ forcedColors: colours });
      const control = await ringFocus(page, selector);
      const box = await control.boundingBox();
      const pad = 16;
      const file = `${set}-${view.name}${colours === "active" ? "-forced" : ""}-${name}`;
      const geometry = await control.evaluate(ringGeometry);
      save(`${file}.json`, geometry);
      assert.deepEqual(geometry.covered, [], `${file}: the focus ring leaves every label clear`);
      await ctx.pageShot(`${file}.png`);
      await ctx.pageShot(`${file}-crop.png`, {
        height: box.height + 2 * pad,
        width: box.width + 2 * pad,
        x: Math.max(0, box.x - pad),
        y: Math.max(0, box.y - pad),
      });
      await control.evaluate((node) => node.blur());
    });
    await page.emulateMedia({ forcedColors: "none" });
  }
  /** Applies the notched phone's insets where `view` has them, on a paused clock. */
  async function ringView(page, view) {
    if (view.insets) {
      await pauseClock(page);
      await ctx.phoneInsets();
      await page.clock.resume();
    }
    await page.waitForTimeout(300);
  }
  // The start screen's Menu disc, the Menu card's Settings entry (a sprite text button), and on
  // Settings a switch row, Back and the close X.
  async function focusRingHome() {
    const set = "focus-ring-home";
    const serialized = canonical(flightModel(1), set);
    await inTurn(FOCUS_RING_VIEWS, async (view) => {
      const page = await ctx.openHome(serialized, { viewport: view.viewport });
      const menu = '[data-ui-navigation="menu"]';
      await page.locator(menu).waitFor({ state: "visible" });
      await ringView(page, view);
      await ringShots(page, set, view, "menu-disc", menu);
      await page.locator(menu).click();
      const entry = '[data-dialog="pause"][data-navigation="menu"] [data-action="pause-settings"]';
      await page.locator(entry).waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await ringShots(page, set, view, "menu-settings", entry);
      await page.locator(entry).click();
      const settings = '[data-dialog="settings"]';
      await page.locator(`${settings} [data-action="close-settings"]`).waitFor();
      await page.waitForTimeout(400);
      const switches = await page
        .locator(`${settings} .ada-row[role=switch][data-setting]`)
        .evaluateAll((rows) => rows.map((row) => row.dataset.setting));
      assert.ok(switches.length > 0, "Settings shows its switch rows");
      // The rows and the card body fit their room: neither scrolls.
      const fit = await page.locator(`${settings} .ada-settings-rows`).evaluate((rows) => {
        const size = (node) => ({
          clientHeight: node.clientHeight,
          clientWidth: node.clientWidth,
          scrollHeight: node.scrollHeight,
          scrollWidth: node.scrollWidth,
        });
        return { body: size(rows.closest(".ui-modal-body")), rows: size(rows) };
      });
      save(`${set}-${view.name}-settings-fit.json`, fit);
      await inTurn(switches, (setting) =>
        ringShots(
          page,
          set,
          view,
          `settings-row-${setting}`,
          `${settings} .ada-row[role=switch][data-setting="${setting}"]`,
        ),
      );
      await ringShots(
        page,
        set,
        view,
        "settings-back",
        `${settings} [data-action="settings-close"]`,
      );
      await ringShots(
        page,
        set,
        view,
        "settings-close",
        `${settings} [data-action="close-settings"]`,
      );
    });
  }
  // In flight: the Pause disc and a weapon disc, the Paused card's Resume, and the Local Map's
  // close X.
  async function focusRingFlight() {
    const set = "focus-ring-flight";
    const model = flightModel(1);
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    model.state.flight.objects = [];
    const serialized = canonical(model, set);
    await inTurn(FOCUS_RING_VIEWS, async (view) => {
      await ctx.openFixture(serialized, { live: true, viewport: view.viewport });
      const page = ctx.page();
      await page.clock.resume();
      await ringView(page, view);
      const pause = '[data-ui-navigation="pause"]';
      await page.locator(pause).waitFor({ state: "visible" });
      await ringShots(page, set, view, "pause-disc", pause);
      await ringShots(page, set, view, "weapon-disc", ".ada-weapon-group > .ada-weapon");
      await page.locator(pause).click();
      const resume = '[data-action="pause-resume"]';
      await page.locator(resume).waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await ringShots(page, set, view, "paused-resume", resume);
      await page.locator('[data-action="pause-map"]').click();
      const close = ".ada-map-frame .ada-map-card > .ada-close";
      await page.locator(close).waitFor({ state: "visible" });
      await page.waitForTimeout(400);
      await ringShots(page, set, view, "map-close", close);
    });
  }
  // Docked at Cartwheel's hub: the footer's Shop page button, then on the Shop a stock row.
  async function focusRingStation() {
    const set = "focus-ring-station";
    const serialized = canonical(shopStockHub(1000), set);
    await inTurn(FOCUS_RING_VIEWS, async (view) => {
      await ctx.openFixture(serialized, { live: true, viewport: view.viewport });
      const page = ctx.page();
      await page.clock.resume();
      await ringView(page, view);
      const shop = '[data-station] [data-action="open-shop"]';
      await page.locator(`${shop} >> visible=true`).waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      await ringShots(page, set, view, "footer-shop", shop);
      await openStockedShop(page, `${set}-${view.name}`);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      // The first row of each stock pane.
      const panes = await page
        .locator("[data-shop-stock] .ada-stock-rows")
        .evaluateAll((lists) => lists.length);
      assert.ok(panes > 0, "The Shop shows its stock panes");
      await inTurn(
        Array.from({ length: panes }, (_, pane) => pane + 1),
        (pane) =>
          ringShots(
            page,
            set,
            view,
            `shop-row-${pane}`,
            `[data-shop-stock] section:nth-of-type(${pane}) .ada-stock-rows > .ada-shop-row`,
          ),
      );
    });
  }

  // The cross-game policy views (ada-0659): the notched phone with its insets at its device pixel
  // ratio, and 720x360.
  const POLICY_VIEWS = [
    {
      deviceScaleFactor: NOTCH_VIEW.devicePixelRatio,
      insets: true,
      name: NOTCH_VIEW.name,
      viewport: NOTCH_VIEW.viewport,
    },
    { deviceScaleFactor: 1, insets: false, name: "720x360", viewport: { height: 360, width: 720 } },
  ];
  /** Opens `view` on the open page, with the notched phone's insets where the view has them. */
  async function policyView(page, view) {
    await page.setViewportSize(view.viewport);
    await page.waitForTimeout(300);
    if (view.insets) {
      await pauseClock(page);
      await ctx.phoneInsets();
      await page.clock.resume();
    }
  }

  // The Local Map and Galaxies shells (gk-0124) in each policy view: the map idle, panned, with a
  // place selected and with the close X focused from the keyboard, then Galaxies with Whirlpool
  // selected and with its close X focused. The map's close X then takes four pointer gestures,
  // recorded in gk0124-shells-<view>.json: a press moved within the drag threshold, a press
  // dragged off and back, a pan from the field below it released over it, then a tap after that
  // pan.
  async function shells() {
    const model = flightModel(1);
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    model.state.flight.objects = [];
    const serialized = canonical(model, "gk0124-shells");
    await inTurn(POLICY_VIEWS, async (view) => {
      await ctx.openFixture(serialized, { live: true, viewport: view.viewport });
      const page = ctx.page();
      await page.clock.resume();
      await page.locator('[data-ui-navigation="pause"]').waitFor({ state: "visible" });
      await policyView(page, view);
      const map = page.locator('[data-dialog="map"]');
      const closeX = '[data-action="map-close-x"]';
      const openMap = async () => {
        if (!(await map.isVisible())) {
          if (!(await page.locator('[data-action="pause-map"]').isVisible())) {
            await page.locator('[data-ui-navigation="pause"]').click();
          }
          await page.locator('[data-action="pause-map"]').click();
        }
        await page.locator('[data-action="map-close"]').waitFor({ state: "visible" });
        await page.waitForTimeout(400);
      };
      const shot = async (name) => {
        await page.waitForTimeout(300);
        await ctx.pageShot(`gk0124-shells-${name}-${view.name}.png`);
      };
      await page.locator('[data-ui-navigation="pause"]').click();
      await openMap();
      await shot("map");
      const card = await map.boundingBox();
      const unit = await page.evaluate(() =>
        Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")),
      );
      const drag = async (from, to, steps = 8) => {
        await page.mouse.move(from.x, from.y);
        await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps });
      };
      const centre = { x: card.x + card.width / 2, y: card.y + card.height / 2 };
      await drag(centre, { x: centre.x - 90 * unit, y: centre.y - 40 * unit });
      await page.mouse.up();
      await shot("map-panned");
      // The field resolves presses on its chips, which take no pointer events themselves.
      const first = map.locator(".ada-map-places button.ada-map-place:visible").first();
      const chips = await first.count();
      const chip =
        chips > 0
          ? map.locator(
              `.ada-map-places button.ada-map-place[data-place="${await first.getAttribute("data-place")}"]`,
            )
          : first;
      if (chips > 0) {
        const box = await chip.boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await shot("map-selected");
      }
      await page.locator('[data-action="map-close"]').focus();
      await page.keyboard.press("Tab");
      await shot("map-close-focus");
      const xCentre = async () => {
        const box = await page.locator(closeX).boundingBox();
        return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      };
      const gestures = {};
      // Within the drag threshold (8 logical px): the press still activates.
      let at = await xCentre();
      await drag(at, { x: at.x - 4 * unit, y: at.y + 3 * unit }, 4);
      await page.mouse.up();
      await page.waitForTimeout(300);
      gestures.withinSlop = { mapOpenAfter: await map.isVisible() };
      await openMap();
      // Dragged 40 logical px off the X and back: past the threshold, so it cancels.
      at = await xCentre();
      await drag(at, { x: at.x - 40 * unit, y: at.y + 30 * unit });
      await page.mouse.move(at.x, at.y, { steps: 8 });
      await page.mouse.up();
      await page.waitForTimeout(300);
      gestures.offAndBack = { mapOpenAfter: await map.isVisible() };
      await openMap();
      // A pan from the field 40 logical px below the X, released over the X.
      at = await xCentre();
      const before = chips > 0 ? await chip.boundingBox() : null;
      await drag({ x: at.x, y: at.y + 40 * unit }, at);
      await page.mouse.up();
      await page.waitForTimeout(300);
      const after = chips > 0 && (await map.isVisible()) ? await chip.boundingBox() : null;
      gestures.panReleasedOnX = {
        mapOpenAfter: await map.isVisible(),
        panned: before && after ? { dx: after.x - before.x, dy: after.y - before.y } : null,
      };
      await shot("map-pan-onto-x");
      // A tap on the X straight after that pan.
      await openMap();
      at = await xCentre();
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(300);
      gestures.tapAfterPan = { mapOpenAfter: await map.isVisible() };
      save(`gk0124-shells-${view.name}.json`, { gestures, unit });
      await openMap();
      await page.locator('[data-dialog="map"] [data-action="map-galaxies"]').click();
      const jump = '[data-dialog="galaxies"] [data-action="galaxy-jump"]';
      await page.locator(jump).waitFor({ state: "visible" });
      await page.waitForTimeout(400);
      await selectWhirlpool(page);
      await shot("galaxies-selected");
      await page.locator(jump).focus();
      await page.keyboard.press("Tab");
      await shot("galaxies-close-focus");
    });
  }

  /** Moves the open Galaxies view's selection from galaxy one to Whirlpool. */
  async function selectWhirlpool(page) {
    await page.locator('[data-action="galaxy-jump"]').focus();
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(400);
  }

  // Ada's ship fixes at 2 device px per CSS px: the start screen and the warp's settle poses,
  // then, in one set per plume size, her plumes at headings 0, 16, 32 and 48 under way forward
  // and in reverse. Each view adds a close-up of her canopy, tail and plume roots.
  const FIX_SCALE = { deviceScaleFactor: 2 };
  const FIX_HEADINGS = [0, 16, 32, 48];
  // Plume sizes as fractions of her top speed.
  const PLUME_SIZES = { l: 1, m: 0.6, s: 0.25 };
  /**
   * A flight in `galaxy` with nothing in view, Ada facing `heading` of 64, moving at `fraction`
   * of her top speed along it, or against it in `reverse`, with her engine requesting that speed.
   */
  function underWay(galaxy, fraction, reverse, heading) {
    const model = flightModel(galaxy);
    const flight = model.state.flight;
    flight.objects = [];
    const angle = (heading * 2 * Math.PI) / 64;
    // Adding zero maps -0 to 0, so the save restores unchanged.
    flight.facing = { x: Math.cos(angle) + 0, y: Math.sin(angle) + 0 };
    const unit = { levels: flight.levels, velocity: { x: 1, y: 0 } };
    const speed = ((reverse ? -1 : 1) * fraction) / shipSpeedFraction(CONTENT, unit);
    flight.velocity = { x: speed * flight.facing.x + 0, y: speed * flight.facing.y + 0 };
    underPower(flight);
    return model;
  }
  async function shipFixes() {
    const title = canonical(painted(flightModel(1), "classic"), "ship-fixes-title");
    const home = await ctx.openHome(title, FIX_SCALE);
    await home.locator(".ada-start > .ui-layout-row > button").first().waitFor();
    await home.waitForFunction(() => document.querySelector(".ada-start-ship")?.complete);
    await home.waitForTimeout(500);
    await ctx.pageShot("ship-fixes-title.png");
    await ctx.closeUp("ship-fixes-title-close.png", { selector: ".ada-start-ship" });
    const page = await galaxyMap("ship-fixes-jump", FIX_SCALE);
    await selectWhirlpool(page);
    await pauseClock(page);
    await page.locator('[data-action="galaxy-jump"]').click();
    // settle-24, settle-16 and settle-10 each hold 50 ms from 600 ms of the jump; one shot apiece
    // at its midpoint.
    await page.clock.runFor(625);
    await inTurn([24, 16, 10], async (pose) => {
      await ctx.pageShot(`ship-fixes-settle-${pose}.png`);
      await ctx.closeUp(`ship-fixes-settle-${pose}-close.png`, { side: 320 });
      await page.clock.runFor(50);
    });
  }
  const plumeSet = (size) => () =>
    inTurn(
      FIX_HEADINGS.flatMap((heading) => [false, true].map((reverse) => [reverse, heading])),
      async ([reverse, heading]) => {
        const name = `ship-fixes-${reverse ? "retro" : "forward"}-${size}-${heading}`;
        await open(canonical(underWay(1, PLUME_SIZES[size], reverse, heading), name), FIX_SCALE);
        await ctx.frames(name);
        await ctx.closeUp(`art-${name}-close.png`, { side: 160 });
      },
    );

  // Ada's one keyline round hull and plumes at 2 device px per CSS px: under way forward at 0.6
  // of her top speed at headings 0, 16, 32 and 48 of 64 in Sunflower's light field and Phantom's
  // dark one, then the 280 px start screen ship, the Galaxy Map ship and the warp's settle-24
  // pose. Each view adds a close-up of her hull and plumes.
  async function shipKeyline() {
    await inTurn(
      [1, 6].flatMap((galaxy) => FIX_HEADINGS.map((heading) => [galaxy, heading])),
      async ([galaxy, heading]) => {
        const name = `ship-keyline-${GALAXY_ID[galaxy]}-${heading}`;
        await open(canonical(underWay(galaxy, PLUME_SIZES.m, false, heading), name), FIX_SCALE);
        await ctx.frames(name);
        await ctx.closeUp(`art-${name}-close.png`, { side: 160 });
      },
    );
    const title = canonical(painted(flightModel(1), "classic"), "ship-keyline-title");
    const home = await ctx.openHome(title, FIX_SCALE);
    await home.locator(".ada-start > .ui-layout-row > button").first().waitFor();
    await home.waitForFunction(() => document.querySelector(".ada-start-ship")?.complete);
    await home.waitForTimeout(500);
    await ctx.pageShot("ship-keyline-title.png");
    await ctx.closeUp("ship-keyline-title-close.png", { selector: ".ada-start-ship" });
    const page = await galaxyMap("ship-keyline-jump", FIX_SCALE);
    await ctx.pageShot("ship-keyline-map.png");
    await ctx.closeUp("ship-keyline-map-close.png", { selector: ".ada-route-ship", side: 160 });
    await selectWhirlpool(page);
    await pauseClock(page);
    await page.locator('[data-action="galaxy-jump"]').click();
    // settle-24 holds 50 ms from 600 ms of the jump; one shot at its midpoint.
    await page.clock.runFor(625);
    await ctx.pageShot("ship-keyline-settle-24.png");
    await ctx.closeUp("ship-keyline-settle-24-close.png", { side: 320 });
  }

  // Ada's hull shape at 2 device px per CSS px: flight under way at 0.6 of her top speed at
  // headings 0, 16, 32 and 48 of 64, the start screen, then aboard: the holodisk moment's first
  // page, where Art's holodisk frames play over the title ship, and its next page, which draws
  // the title ship alone over the zoomed-out field. Each ship view adds a close-up of her canopy
  // and tail. Flight and the start screen come first, so an aboard failure leaves their frames.
  async function shipShape() {
    await inTurn(FIX_HEADINGS, async (heading) => {
      const name = `ship-shape-${heading}`;
      await open(canonical(underWay(1, PLUME_SIZES.m, false, heading), name), FIX_SCALE);
      await ctx.frames(name);
      await ctx.closeUp(`art-${name}-close.png`, { side: 160 });
    });
    const title = canonical(painted(flightModel(1), "classic"), "ship-shape-title");
    const home = await ctx.openHome(title, FIX_SCALE);
    await home.locator(".ada-start > .ui-layout-row > button").first().waitFor();
    await home.waitForFunction(() => document.querySelector(".ada-start-ship")?.complete);
    await home.waitForTimeout(500);
    await ctx.pageShot("ship-shape-title.png");
    await ctx.closeUp("ship-shape-title-close.png", { selector: ".ada-start-ship" });
    // A saved holodisk moment shows again from its first page on Continue. That page plays Art's
    // holodisk frames over the title ship; the pages after it draw the ship alone.
    const aboard = flightModel(1);
    aboard.state.progress[1].holodisk = true;
    aboard.state.dialogue = { choices: [], context: "holodiskMoment", text: "", title: "" };
    const page = await ctx.openHome(canonical(aboard, "ship-shape-aboard"), FIX_SCALE);
    await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    const next =
      '.ada-story-panel:not(.ada-dialogue-panel):not([hidden]) [data-action="story-next"]';
    await page.locator(next).waitFor();
    assert.equal(
      await page.locator(".ada-story-background").getAttribute("data-background"),
      "aboard",
      "The holodisk moment shows aboard",
    );
    await page.waitForTimeout(1500);
    await ctx.pageShot("ship-shape-holodisk.png");
    await page.locator(next).click();
    const ship = ".ada-story-ship:not([hidden]) .ada-start-ship";
    await page.locator(ship).waitFor();
    await page.waitForFunction((selector) => document.querySelector(selector)?.complete, ship);
    await page.waitForTimeout(1500);
    await ctx.pageShot("ship-shape-aboard.png");
    await ctx.closeUp("ship-shape-aboard-close.png", { selector: ship });
  }

  /** A save with Ada's ship in the paint scheme `paint`. */
  function painted(model, paint) {
    model.state.economy.paints = [...new Set(["classic", paint])];
    model.state.economy.paint = paint;
    return model;
  }
  // Ada's ship: the start screen in two schemes, in flight under way with her plumes in three
  // schemes and two engine levels, the galaxy map and the quantum jump.
  async function ship() {
    await inTurn(["classic", "iris"], async (paint) => {
      const model = painted(flightModel(1), paint);
      const serialized = canonical(model, `ship-title-${paint}`);
      const page = await ctx.openHome(serialized);
      await page.locator(".ada-start > .ui-layout-row > button").first().waitFor();
      await page.waitForFunction(() => document.querySelector(".ada-start-ship")?.complete);
      await page.waitForTimeout(500);
      await ctx.pageShot(`ship-title-${paint}.png`);
    });
    const cases = [
      ["classic", 1],
      ["classic", 3],
      ["iris", 3],
      ["amber", 3],
    ];
    await inTurn(cases, async ([paint, engine]) => {
      const model = painted(flightModel(1), paint);
      const flight = model.state.flight;
      flight.objects = [];
      flight.facing = { x: 1, y: 0 };
      flight.velocity = { x: 250, y: 0 };
      flight.levels.engine = engine;
      model.state.economy.levels.engine = engine;
      await open(canonical(model, `ship-flight-${paint}-engine-${engine}`));
      await settle();
      // Thrust held for 400 ms of clock time draws her plumes at full burn.
      const page = ctx.page();
      await ctx.release();
      await page.keyboard.down("KeyW");
      await page.clock.runFor(400);
      await ctx.frames(`ship-flight-${paint}-engine-${engine}`, { every: 120, shots: 2 });
      await page.keyboard.up("KeyW");
    });
    // The galaxy map from flight, and the quantum jump to Whirlpool from it.
    const page = await galaxyMap("ship-map");
    await ctx.pageShot("ship-map.png");
    await selectWhirlpool(page);
    await ctx.pageShot("ship-map-whirlpool.png");
    await pauseClock(page);
    await page.locator('[data-action="galaxy-jump"]').click();
    // The plume poses run from 300 to 750 ms of the 1000 ms jump.
    await page.clock.runFor(300);
    await inTurn([0, 1, 2, 3], async (step) => {
      await ctx.pageShot(`ship-jump-${step + 1}.png`);
      await page.clock.runFor(150);
    });
  }

  /** A flight in `galaxy` with nothing in view and `weapon` equipped, Ada facing `facing`. */
  function equipped(facing, level, weapon, galaxy = 1) {
    const model = flightModel(galaxy);
    const flight = model.state.flight;
    flight.objects = [];
    const length = Math.hypot(facing.x, facing.y);
    flight.facing = { x: facing.x / length, y: facing.y / length };
    // The laser is always aboard and needs no ammo.
    if (weapon !== "laser") {
      flight.ownedWeapons = [...new Set([...flight.ownedWeapons, weapon])];
      flight.ammo[weapon] = Math.max(flight.ammo[weapon], 20);
    }
    flight.weapon = weapon;
    flight.levels.weapons = { ...flight.levels.weapons, [weapon]: level };
    flight.fireCooldown = 0;
    return model;
  }
  /** A flight with `weapon` equipped and a retaliator held to Ada's screen right. */
  function armed(weapon, level = 1, galaxy = 1) {
    const model = equipped(toWorld({ x: 1, y: 0 }), level, weapon, galaxy);
    addEnemy(model, {
      archetype: "retaliator",
      id: "browser-art:target",
      screen: { x: 190, y: 0 },
    });
    return model;
  }
  /** Fires once. The flight takes no trigger until it has run a frame after its release. */
  async function tapFire(page) {
    await page.clock.runFor(40);
    await page.keyboard.down("Space");
    await page.clock.runFor(40);
    await page.keyboard.up("Space");
  }
  // Where Ada's shots leave her hull: each weapon fired into open space at eight of the 64
  // headings, her idle hull first, then each of the first four frames after the trigger.
  const NOSE_HEADINGS = [0, 8, 16, 24, 32, 40, 48, 56];
  const noseSet = (weapon, level) => () =>
    inTurn(NOSE_HEADINGS, async (heading) => {
      const angle = (heading * 2 * Math.PI) / 64;
      const model = equipped({ x: Math.cos(angle), y: Math.sin(angle) }, level, weapon);
      const name = `nose-${weapon}-${heading}`;
      await open(canonical(model, name));
      const page = ctx.page();
      await ctx.frames(`${name}-idle`);
      await ctx.release();
      await page.clock.runFor(40);
      await page.keyboard.down("Space");
      await ctx.frames(name, { after: 17, every: 17, shots: 4 });
      await page.keyboard.up("Space");
    });
  // Ada's weapons in their flat look, each fired once at a held retaliator, with the missiles'
  // frames and blasts.
  async function weapons() {
    const cases = [
      ["laser", 1],
      ["scattershot", 1],
      ["multiLaser", 3],
      ["rapidMissile", 1],
      ["heavyMissile", 1],
      ["heavyMissile", 4],
      ["phaser", 1],
    ];
    await inTurn(cases, async ([weapon, level]) => {
      const name = `weapons-${weapon}-${level}`;
      await open(canonical(armed(weapon, level), name));
      const page = ctx.page();
      await ctx.release();
      await tapFire(page);
      await ctx.frames(name, { after: 40, every: 110, shots: 8 });
    });
  }

  // Mines beside their ship on Cartwheel and Phantom, through a pulse.
  async function mines() {
    await inTurn([2, 6], async (galaxy) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      flight.objects = [];
      const owner = addEnemy(model, { archetype: "capital", screen: { x: 160, y: -60 } });
      [-150, -60, 30].forEach((x, index) =>
        flight.mines.push({
          age: 1 + index * 0.4,
          damage: 1,
          id: `browser-art:mine:${index}`,
          ownerId: owner.id,
          ...at(flight, { x, y: 90 }),
        }),
      );
      const name = `mines-${GALAXY_ID[galaxy]}`;
      await open(canonical(model, name));
      await ctx.release();
      await ctx.frames(name, { every: 120, shots: 8 });
    });
  }

  /**
   * A flight in `galaxy` with traveling shots placed at screen offsets from Ada and held still:
   * the enemy's bolts, pellets (one past its fade point), Multi-Laser volleys near and far from
   * their nose and missiles along the top, and Ada's along the bottom.
   */
  function placedShots(galaxy) {
    const model = flightModel(galaxy);
    const flight = model.state.flight;
    flight.objects = [];
    const along = (screen) => {
      const world = toWorld(screen);
      const length = Math.hypot(world.x, world.y);
      return { x: (world.x / length) * 500, y: (world.y / length) * 500 };
    };
    const shots = (enemy, row) => {
      const base = (id, screen, direction, fields) => ({
        damage: 1,
        enemy,
        hitIds: [],
        id: `browser-art:shot:${enemy ? "enemy" : "ada"}:${id}`,
        life: 5,
        piercing: false,
        velocity: along(direction),
        ...at(flight, { x: screen.x, y: row + screen.y }),
        ...fields,
      });
      const fan = (id, nose, radius, spread) => {
        const origin = at(flight, { x: nose.x, y: row + nose.y });
        return [-1, 0, 1].map((index) => {
          const direction = { x: Math.cos(index * spread), y: Math.sin(index * spread) };
          return base(
            `${id}-${index}`,
            { x: nose.x + radius * direction.x, y: nose.y + radius * direction.y },
            direction,
            { fan: { count: 3, origin }, projectile: "bolt" },
          );
        });
      };
      return [
        base("bolt", { x: -300, y: -30 }, { x: 1, y: 0 }, { projectile: "bolt" }),
        base("bolt-turned", { x: -240, y: 20 }, { x: 1, y: 0.5 }, { projectile: "bolt" }),
        base("pellet", { x: -180, y: -30 }, { x: 1, y: 0 }, { projectile: "dot" }),
        base(
          "pellet-fading",
          { x: -150, y: 20 },
          { x: 1, y: 0 },
          {
            fade: { fadeStartFraction: 0.65, initialLife: 1, projectedRange: 100 },
            life: 0.2,
            projectile: "dot",
          },
        ),
        ...fan("fan-near", { x: -110, y: 0 }, 30, 0.07),
        ...fan("fan-far", { x: 10, y: 0 }, 90, 0.12),
        base("rapid", { x: 200, y: -30 }, { x: 1, y: 0 }, { blast: 30, projectile: "missile" }),
        base("heavy", { x: 270, y: 25 }, { x: 1, y: -0.5 }, { blast: 75, projectile: "missile" }),
      ];
    };
    flight.shots = [...shots(true, -140), ...shots(false, 130)];
    return model;
  }
  // The weapons' flat look switch: the enemy shots and Ada's bolts, pellets and fan held still
  // on a light field (Sunflower) and on Phantom, then Ada's Phaser fired on each at full and
  // reduced motion.
  async function weaponsFlat() {
    await inTurn([1, 6], async (galaxy) => {
      await still(`weapons-flat-shots-${GALAXY_ID[galaxy]}`, placedShots(galaxy));
    });
    const cases = [1, 6].flatMap((galaxy) => [
      [galaxy, false],
      [galaxy, true],
    ]);
    await inTurn(cases, async ([galaxy, reducedMotion]) => {
      const name = `weapons-flat-phaser-${GALAXY_ID[galaxy]}${reducedMotion ? "-reduced" : ""}`;
      await open(canonical(armed("phaser", 1, galaxy), name), { reducedMotion });
      const page = ctx.page();
      await ctx.release();
      await tapFire(page);
      await ctx.frames(name, { after: 20, every: 50, shots: 3 });
    });
  }

  // Ada's narrowed Phaser and the selected weapon ring: the Phaser fired into open space
  // toward screen right and up-left in Sunflower at the weapons sets' scale, each with a close-up
  // of its root; then the weapon HUD with every weapon owned (Laser level 1, Multi-Laser 2, the
  // rest 3) and each equipped in turn, at 1280x720 at 2 device px per CSS px, on a light field
  // (Sunflower) and a dark one (Phantom), in normal and forced colours; then the automatic
  // fallback to Laser after the Phaser's last round. `phaser-ring-720` takes the same weapon HUD
  // views at 720x360, so each set stays within the run's limit.
  const PHASER_RING_HEADINGS = { right: { x: 1, y: 0 }, "up-left": { x: -1, y: -1 } };
  const PHASER_RING_LEVELS = {
    heavyMissile: 3,
    laser: 1,
    multiLaser: 2,
    phaser: 3,
    rapidMissile: 3,
    scattershot: 3,
  };
  /** A flight in `galaxy` with nothing in view, every weapon owned and `weapon` equipped. */
  function fullRack(galaxy, weapon, ammo = 20) {
    const model = equipped(toWorld({ x: 1, y: 0 }), 1, weapon, galaxy);
    const flight = model.state.flight;
    const upgrades = Object.keys(PHASER_RING_LEVELS).filter((id) => id !== "laser");
    flight.ownedWeapons = upgrades;
    for (const id of upgrades) {
      flight.ammo[id] = id === weapon ? ammo : 20;
    }
    flight.levels.weapons = { ...flight.levels.weapons, ...PHASER_RING_LEVELS };
    return model;
  }
  /** Saves the weapon selector with its rings, pips and count pills, normal then forced colours. */
  async function weaponHud(name) {
    const page = ctx.page();
    const box = await page.locator(".ada-weapon-selector").boundingBox();
    assert.ok(box, "The weapon selector is laid out");
    const view = page.viewportSize();
    const pad = box.height / 2;
    const x = Math.max(0, box.x - pad);
    const y = Math.max(0, box.y - pad);
    const clip = {
      height: Math.min(view.height, box.y + box.height + pad) - y,
      width: Math.min(view.width, box.x + box.width + pad) - x,
      x,
      y,
    };
    await ctx.pageShot(`${name}.png`, clip);
    await page.emulateMedia({ forcedColors: "active" });
    await ctx.pageShot(`${name}-forced.png`, clip);
    await page.emulateMedia({ forcedColors: "none" });
  }
  const weaponButton = (page, weapon) =>
    page.locator(`.ada-weapon-group > button.ada-weapon[data-weapon="${weapon}"]`);
  /** The weapon HUD with each weapon equipped in turn at `viewport`, in Sunflower and Phantom. */
  async function phaserRingHud(viewport) {
    await inTurn([1, 6], async (galaxy) => {
      const name = `phaser-ring-hud-${viewport.width}x${viewport.height}-${GALAXY_ID[galaxy]}`;
      await open(canonical(fullRack(galaxy, "laser"), name), { deviceScaleFactor: 2, viewport });
      const page = ctx.page();
      await ctx.release();
      const weapons = await page
        .locator(".ada-weapon-group > button.ada-weapon")
        .evaluateAll((buttons) => buttons.map((button) => button.dataset.weapon));
      assert.equal(weapons.length, 6, "The HUD shows every owned weapon");
      // Each switch waits out the 1 s wait between switches.
      await inTurn(weapons, async (weapon) => {
        const button = weaponButton(page, weapon);
        if ((await button.getAttribute("data-state")) !== "selected") {
          const target = await button.boundingBox();
          await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2);
          await page.clock.runFor(1100);
        }
        assert.equal(await button.getAttribute("data-state"), "selected", `${weapon} is equipped`);
        await weaponHud(`${name}-${weapon}`);
      });
    });
  }
  async function phaserRing() {
    await inTurn(Object.entries(PHASER_RING_HEADINGS), async ([label, screen]) => {
      const name = `phaser-ring-phaser-${label}`;
      await open(canonical(equipped(toWorld(screen), 1, "phaser"), name));
      const page = ctx.page();
      await ctx.release();
      await tapFire(page);
      // 50 ms in, the beam is at full width (w 1 from 20 to 70 ms).
      await ctx.frames(name, { after: 30 });
      const length = Math.hypot(screen.x, screen.y);
      await ctx.closeUp(`art-${name}-root.png`, {
        screen: { x: (60 * screen.x) / length, y: (60 * screen.y) / length },
        side: 200,
      });
    });
    await phaserRingHud({ height: 720, width: 1280 });
    const name = "phaser-ring-hud-fallback";
    await open(canonical(fullRack(1, "phaser", 1), name), { deviceScaleFactor: 2 });
    const page = ctx.page();
    await ctx.release();
    await weaponHud(`${name}-last-round`);
    await tapFire(page);
    await page.clock.runFor(300);
    const laser = weaponButton(page, "laser");
    assert.equal(
      await laser.getAttribute("data-state"),
      "selected",
      "Laser follows the last round",
    );
    await weaponHud(`${name}-laser`);
  }

  // The selected weapon disc's cream face (art/controls.md "Top-right HUD icon buttons"): the
  // weapon HUD with Rapid Missile selected, then with it focused, Multi-Laser focused, Rapid
  // Missile pressed and every disc disabled, on Sunflower and Phantom at 2 device px per CSS px,
  // each in normal and forced colours. `weapon-selected` takes 1280x720, `weapon-selected-720`
  // 720x360, so each set stays within the run's limit.
  /** The flight HUD with every upgrade at the last level: the longest Shield bar and the star. */
  async function finalLevelHud() {
    const views = [{ insets: false, viewport: { height: 360, width: 720 } }, NOTCH_INSET_VIEW];
    await inTurn(views, async ({ insets, viewport }) => {
      const name = `final-level-hud-${sizeName(insets, viewport)}`;
      const model = fullRack(6, "multiLaser");
      const { economy, flight } = model.state;
      for (const levels of [economy.levels, flight.levels]) {
        for (const track of ["engine", "radar", "shield", "tractor"]) {
          levels[track] = FINAL_UPGRADE_LEVEL;
        }
        levels.weapons = Object.fromEntries(
          Object.keys(levels.weapons).map((weapon) => [weapon, FINAL_UPGRADE_LEVEL]),
        );
      }
      flight.shield = shipTuning(ECONOMY, CONTENT, flight.levels).shieldMax;
      await open(canonical(model, name), { deviceScaleFactor: 2, viewport });
      if (insets) {
        await ctx.phoneInsets();
      }
      await ctx.release();
      const pill = await ctx.page().locator(".ada-controls button.ada-shield").boundingBox();
      assert.ok(pill, "The Shield pill is laid out");
      await ctx.pageShot(`${name}.png`);
      ctx.fixtureFile(`${name}-pill`, "The Shield pill's box in CSS px", JSON.stringify(pill));
      const page = ctx.page();
      await page.clock.resume();
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-ship"]').click();
      await page.locator('[data-dialog="ship"]').waitFor({ state: "visible" });
      await ctx.pageShot(`${name}-ship.png`);
      await page.emulateMedia({ forcedColors: "active" });
      await page.waitForTimeout(200);
      await ctx.pageShot(`${name}-ship-forced.png`);
      await page.emulateMedia({ forcedColors: "none" });
    });
  }

  async function weaponSelected(viewport) {
    await inTurn([1, 6], async (galaxy) => {
      const name = `weapon-selected-${viewport.width}x${viewport.height}-${GALAXY_ID[galaxy]}`;
      await open(canonical(fullRack(galaxy, "rapidMissile"), name), {
        deviceScaleFactor: 2,
        viewport,
      });
      const page = ctx.page();
      await ctx.release();
      const selected = weaponButton(page, "rapidMissile");
      const isSelected = async () => (await selected.getAttribute("data-state")) === "selected";
      assert.ok(await isSelected(), "Rapid Missile is equipped");
      await weaponHud(`${name}-selected`);
      // Keyboard focus, as the focus audit takes it: a key press, then focus.
      await inTurn(
        [
          ["selected-focused", "rapidMissile"],
          ["idle-focused", "multiLaser"],
        ],
        async ([state, weapon]) => {
          await page.keyboard.press("Shift");
          await weaponButton(page, weapon).focus();
          await page
            .locator(`.ada-weapon-group > button.ada-weapon[data-weapon="${weapon}"]:focus-visible`)
            .waitFor();
          const faded = await weaponButton(page, weapon).evaluate((button) =>
            [...button.querySelectorAll(':scope > [aria-hidden="true"]')]
              .filter((part) => getComputedStyle(part).opacity !== "1")
              .map((part) => part.className),
          );
          assert.deepEqual(faded, [], `Focused ${weapon} keeps its disc, pips and count opaque`);
          await weaponHud(`${name}-${state}`);
        },
      );
      await page.evaluate(() => document.activeElement?.blur?.());
      // A press held on the paused clock, short of the hold that opens Weapon Details.
      const target = await selected.boundingBox();
      await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
      await page.mouse.down();
      assert.ok(
        await selected.evaluate((button) => button.matches(":active,[data-weapon-pressed]")),
        "The selected disc shows its press",
      );
      await weaponHud(`${name}-selected-pressed`);
      await page.mouse.up();
      // Every disc disabled, as the controls are off, on the paused clock so no render restores it.
      const disable = (on) =>
        page.evaluate((disabled) => {
          for (const button of document.querySelectorAll(".ada-weapon-group > .ada-weapon")) {
            button.disabled = disabled;
          }
        }, on);
      await disable(true);
      await weaponHud(`${name}-disabled`);
      await disable(false);
      assert.ok(await isSelected(), "Rapid Missile stays equipped");
    });
  }

  // The enemy Rapid and Heavy Missiles' frames over their coral flames, each at two headings,
  // held still on a light field (Sunflower) and on Phantom, with a close-up of each missile.
  const ENEMY_MISSILES = [
    { blast: 30, direction: { x: 1, y: 0 }, id: "rapid-east", screen: { x: -120, y: -60 } },
    { blast: 30, direction: { x: -1, y: 1 }, id: "rapid-southwest", screen: { x: 120, y: -60 } },
    { blast: 75, direction: { x: 1, y: 0 }, id: "heavy-east", screen: { x: -120, y: 80 } },
    { blast: 75, direction: { x: -1, y: 1 }, id: "heavy-southwest", screen: { x: 120, y: 80 } },
  ];
  async function enemyMissiles() {
    await inTurn([1, 6], async (galaxy) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      flight.objects = [];
      flight.shots = ENEMY_MISSILES.map(({ blast, direction, id, screen }) => {
        const world = toWorld(direction);
        const length = Math.hypot(world.x, world.y);
        return {
          blast,
          damage: 1,
          enemy: true,
          hitIds: [],
          id: `browser-art:enemy-missile:${id}`,
          life: 5,
          piercing: false,
          projectile: "missile",
          velocity: { x: (world.x / length) * 400, y: (world.y / length) * 400 },
          ...at(flight, screen),
        };
      });
      const name = `enemy-missiles-${GALAXY_ID[galaxy]}`;
      await still(name, model);
      await inTurn(ENEMY_MISSILES, ({ id, screen }) =>
        ctx.closeUp(`art-${name}-${id}-close.png`, { screen, side: 160 }),
      );
    });
  }

  /** A held job in galaxy 2, taken at the hub. */
  function job(model, fields) {
    model.state.tasks[2] = {
      id: `job:browser-${fields.type}`,
      kind: "job",
      reward: 20,
      rewardIsFinal: true,
      station: "hub",
      ...fields,
    };
  }
  // Effects: the destruction shards of each small craft at three ages, Whirlpool's current
  // darts, the tow line to a stranded craft and the lost item glint's ping.
  async function effects() {
    const model = flightModel(1);
    const flight = model.state.flight;
    flight.objects = [];
    const kinds = ["swarm", "fighter", "interceptor", "retaliator"];
    kinds.forEach((archetype, row) =>
      [0.05, 0.15, 0.3].forEach((age, column) => {
        const id = `browser-art:${archetype}:${column}`;
        flight.objects.push({
          hp: 1,
          id: `wreck:${id}`,
          kind: "wreck",
          radius: CONTENT.tuning.flight.shipRadius,
          wreck: { age, archetype, facing: { x: 1, y: 0 } },
          ...at(flight, { x: -200 + 200 * column, y: -120 + 80 * row }),
        });
      }),
    );
    await still("effects-shards", model);
    const river = flightModel(3);
    const riverFlight = river.state.flight;
    const [current] = currentsNear(3, 20000, riverFlight.player);
    assert.ok(current, "Whirlpool has a current near Ada");
    riverFlight.player = { ...pointOnCurrent(current, current.length / 2).point };
    withoutEnemies(riverFlight);
    await open(canonical(river, "effects-current"));
    await ctx.release();
    await ctx.frames("effects-current", { after: 200, every: 300, shots: 3 });
    const tow = flightModel(2);
    const towFlight = tow.state.flight;
    withoutEnemies(towFlight);
    towFlight.facing = { x: 1, y: 0 };
    towFlight.tow = { x: towFlight.player.x - 80, y: towFlight.player.y };
    job(tow, {
      item: JOB_POOL[2].craft[0],
      target: { id: "", ...at(towFlight, { x: 200, y: 0 }) },
      type: "rescue",
    });
    await still("effects-tow", tow);
    const search = flightModel(2);
    const searchFlight = search.state.flight;
    withoutEnemies(searchFlight);
    job(search, {
      item: JOB_POOL[2].lost[0],
      spot: at(searchFlight, { x: 0, y: -80 }),
      target: { id: "", ...at(searchFlight, { x: 0, y: -40 }) },
      type: "search",
    });
    await open(canonical(search, "effects-ping"));
    await ctx.frames("effects-ping", { every: 300, shots: 4 });
  }

  // Controls: the settings card with its close and switches, the pressed close, the disabled
  // close and the disabled switches; then the paint notice's ship swatch.
  async function controls() {
    const serialized = canonical(flightModel(1), "controls-settings");
    const page = await ctx.openHome(serialized);
    await page.locator('[data-ui-navigation="menu"]').click();
    await page
      .locator('[data-dialog="pause"][data-navigation="menu"] [data-action="pause-settings"]')
      .click();
    const close = page.locator('[data-action="close-settings"]');
    await close.waitFor();
    await page.waitForTimeout(300);
    await ctx.pageShot("controls-settings.png");
    const box = await close.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(100);
    await ctx.pageShot("controls-settings-close-pressed.png");
    await page.mouse.move(0, 0);
    await page.mouse.up();
    await page.evaluate(() => {
      document.querySelector('[data-action="close-settings"]')?.setAttribute("disabled", "");
      for (const row of document.querySelectorAll(".ada-row[role=switch][data-setting]")) {
        row.setAttribute("aria-disabled", "true");
      }
    });
    await page.waitForTimeout(100);
    await ctx.pageShot("controls-settings-disabled.png");
    // The paint notice: every scheme but Amber owned and every level held, so unlocking all
    // equipment notices Amber alone.
    const model = flightModel(1);
    model.state.flight.objects = [];
    model.state.economy.paints = ["classic", "cobalt", "seafoam", "graphite", "iris"];
    for (const name of ["shield", "engine", "tractor", "radar"]) {
      model.state.economy.levels[name] = 3;
      model.state.flight.levels[name] = 3;
    }
    await ctx.openFixture(canonical(model, "controls-paint-notice"), { live: true });
    const flightPage = ctx.page();
    await flightPage.clock.resume();
    await flightPage.locator('[data-ui-navigation="pause"]').click();
    await flightPage.locator('[data-action="pause-cheats"]').click();
    await flightPage.locator('[data-cheat="unlockAllEquipment"]').click();
    await flightPage.locator('[data-action="dismiss-cheats"]').click();
    await flightPage.locator('[data-action="pause-resume"]').click();
    // The notice fades in over 180 ms; its swatch shows once the ship's materials load.
    await flightPage.locator(".ada-item-notice").first().waitFor({ state: "visible" });
    await flightPage.waitForTimeout(500);
    await ctx.pageShot("controls-paint-notice.png");
    // The use-refusal views (art/controls.md "Use disc", Refused): Ada in danger beside the
    // station, where a tap on Dock plays the Use disc's refusal cue and Astra answers in the
    // conversation slot at once. On the held clock the cue is taken 40 ms in, inside its first
    // tinted beat (0 to 80 ms), and 400 ms in, after it ends; each frame must show her line.
    const refusedLine = (text) => REFUSAL_LINES.danger.includes(text);
    async function refuseDock(page) {
      const use = page.locator(".ada-use");
      await use.waitFor({ state: "visible" });
      const useBox = await use.boundingBox();
      assert.ok(useBox, "The Use disc has a frame");
      const notice = page.locator("#game-status");
      assert.equal(await notice.textContent(), "", "No notice shows before the tap");
      await page.touchscreen.tap(useBox.x + useBox.width / 2, useBox.y + useBox.height / 2);
      // The frame that refuses the tap starts the cue and writes Astra's line, so the cue's time
      // counts from the first frame showing it.
      async function refused(frames) {
        assert.ok(frames < 10, "Dock refuses within 10 frames of the tap");
        await page.clock.runFor(16);
        if (!refusedLine(await notice.textContent())) {
          await refused(frames + 1);
        }
      }
      await refused(0);
    }
    async function refusalShot(page, file) {
      const spoken = page.locator(".ada-conversation-line");
      assert.ok(refusedLine(await spoken.textContent()), `${file} shows Astra's refusal`);
      assert.ok(await spoken.isVisible(), `${file} shows Astra's refusal in the slot`);
      await ctx.pageShot(file);
    }
    // An enemy bolt held still in the battle square puts Ada in danger with no enemy pressing her.
    const refusal = stationModel(1);
    const refusalFlight = refusal.state.flight;
    refusalFlight.shots = [
      {
        damage: 1,
        enemy: true,
        hitIds: [],
        id: "browser-art:shot:enemy:danger",
        life: 60,
        piercing: false,
        projectile: "bolt",
        velocity: { x: 0, y: 0 },
        ...at(refusalFlight, { x: 200, y: 20 }),
      },
    ];
    refusalFlight.dangerFor = 1;
    await ctx.openFixture(canonical(refusal, "controls-use-refusal"), { live: true });
    const refusalPage = ctx.page();
    await refuseDock(refusalPage);
    await refusalPage.clock.runFor(40);
    await refusalShot(refusalPage, "controls-use-refusal.png");
    await refusalPage.clock.runFor(360);
    await refusalShot(refusalPage, "controls-use-refusal-notice.png");
    // Drones near: an engaged fighter presses Ada, so the drone warning shows first. The refusal
    // takes the slot over it at once, and once the notice is tapped away the warning returns
    // with its own remaining time.
    // The fighter starts above and right of the Use disc, clear of it and the slot.
    const drones = stationModel(1);
    addEnemy(drones, { archetype: "fighter", screen: { x: 240, y: -60 } });
    drones.state.flight.dangerFor = 1;
    await ctx.openFixture(canonical(drones, "controls-use-refusal-drones"), { live: true });
    const dronesPage = ctx.page();
    const slot = dronesPage.locator("#app");
    const line = dronesPage.locator(".ada-conversation-line");
    async function occupied(occupant, frames = 0) {
      assert.ok(frames < 300, `The conversation slot shows a ${occupant} within 300 frames`);
      if ((await slot.getAttribute("data-box")) !== occupant) {
        await dronesPage.clock.runFor(16);
        await occupied(occupant, frames + 1);
      }
    }
    await occupied("line");
    const warning = await line.textContent();
    assert.ok(warning, "The drone warning shows a line");
    await refuseDock(dronesPage);
    await dronesPage.clock.runFor(16);
    assert.equal(await slot.getAttribute("data-box"), "line", "The refusal takes the slot");
    assert.ok(
      refusedLine(await line.textContent()),
      "Astra's refusal shows over the drone warning",
    );
    await dronesPage.clock.runFor(40);
    await refusalShot(dronesPage, "controls-use-refusal-drones.png");
    const noticeBox = await dronesPage.locator(".ada-conversation").boundingBox();
    assert.ok(noticeBox, "Astra's refusal has a frame");
    await dronesPage.touchscreen.tap(
      noticeBox.x + noticeBox.width / 2,
      noticeBox.y + noticeBox.height / 2,
    );
    await occupied("line");
    assert.equal(await line.textContent(), warning, "The drone warning returns where it was");
    assert.ok(await line.isVisible(), "The drone warning shows again");
    // The box's entrance settles before the frame is taken.
    await dronesPage.clock.runFor(400);
    assert.equal(await slot.getAttribute("data-box"), "line", "The drone warning still shows");
    await ctx.pageShot("controls-use-refusal-drones-resumed.png");
  }

  // Art's retuned project placements: the salvage beacons on the salvagers' yard, Whirlpool's
  // nursery beacon by the whale family and Andromeda's spare beacon beside the relit dark
  // beacon, each whole and in a close-up at 2 device px per CSS px, after the reveal.
  async function placements() {
    const spare = () => {
      const model = destinationModel(5, "darkBeacon", {
        projects: ["spareBeacon"],
        screen: { x: -90, y: -30 },
      });
      Object.assign(model.state.progress[5], { holodisk: true, questComplete: true });
      return model;
    };
    const cases = [
      [
        "salvagers",
        () => destinationModel(1, "salvagers", { projects: ["salvageBeacons"] }),
        { x: -110, y: -20 },
      ],
      [
        "nursery",
        () =>
          destinationModel(3, "family", {
            projects: ["nurseryBeacon"],
            screen: { x: -60, y: -40 },
          }),
        { x: -60, y: -40 },
      ],
      ["spare", spare, { x: -90, y: -30 }],
    ];
    await inTurn(cases, async ([name, model, screen]) => {
      const file = `placements-${name}`;
      await open(canonical(model(), file), { deviceScaleFactor: 2 });
      // The reveal fades a change in over 600 ms.
      await ctx.frames(file, { after: 700 });
      await ctx.closeUp(`art-${file}-close.png`, { screen, side: 420 });
    });
  }

  // Enemy facing in Sunflower, each case released from its saved start and stepped five frames
  // 200 ms of clock time apart: a fighter crossing close past Ada with its nose on her, a
  // fighter pulling out of a finished burst, a fighter strafing in its band, a frigate moving
  // away from Ada, its hull turning to its heading while its turrets fire astern, and a
  // retaliator holding its preferred range with its nose on Ada while its launcher fires.
  async function enemyFacing() {
    const unit = (vector) => {
      const size = Math.hypot(vector.x, vector.y);
      return { x: vector.x / size, y: vector.y / size };
    };
    const toAda = (flight, enemy) =>
      unit({ x: flight.player.x - enemy.position.x, y: flight.player.y - enemy.position.y });
    const cases = [
      [
        "pass",
        { x: -60, y: 30 },
        "fighter",
        (flight, enemy) => {
          const bearing = toAda(flight, enemy);
          const across = { x: -bearing.y, y: bearing.x };
          enemy.facing = across;
          enemy.heading = across;
          enemy.velocity = { x: across.x * 160, y: across.y * 160 };
          enemy.primaryCooldown = 0;
        },
      ],
      [
        "retreat",
        { x: 160, y: -40 },
        "fighter",
        (flight, enemy) => {
          enemy.facing = toAda(flight, enemy);
          enemy.primaryCooldown = 0;
          enemy.tactic.volleys = 3;
        },
      ],
      [
        "strafe",
        { x: 280, y: 40 },
        "fighter",
        (flight, enemy) => {
          enemy.facing = toAda(flight, enemy);
          enemy.primaryCooldown = 0.3;
        },
      ],
      [
        "frigate",
        { x: -170, y: -20 },
        "frigate",
        (flight, enemy) => {
          const bearing = toAda(flight, enemy);
          enemy.facing = bearing;
          enemy.heading = { x: -bearing.x, y: -bearing.y };
          enemy.velocity = { x: -bearing.x * 100, y: -bearing.y * 100 };
          enemy.firePhasesInitialized = true;
          for (const part of enemy.hardpoints) {
            part.cooldown = 0.2;
          }
        },
      ],
      [
        "retaliator",
        { x: -260, y: -60 },
        "retaliator",
        (flight, enemy) => {
          enemy.facing = toAda(flight, enemy);
          enemy.primaryCooldown = 0;
        },
      ],
    ];
    await inTurn(cases, async ([name, screen, archetype, setup]) => {
      const model = flightModel(1);
      const flight = model.state.flight;
      flight.objects = [];
      addEnemy(model, { archetype, screen, setup: (enemy) => setup(flight, enemy) });
      const fixture = `enemy-facing-${name}`;
      await open(canonical(model, fixture));
      await ctx.release();
      await ctx.frames(fixture, { every: 200, shots: 5 });
    });
  }

  // Every ship keeps moving in Sunflower, each case released from its saved start and stepped
  // six frames 300 ms of clock time apart: an idle pack of three retaliators sharing one home,
  // which patrol apart, a fighter returning to its home, which loops on past it, and a Mining
  // Freighter tracing the edge of a large rock.
  async function keepMoving() {
    const rockArt = readAsteroidCatalog(await ctx.served("/art/asteroids.json"));
    assert.ok(rockArt, "Art's asteroid catalog must read as version 1");
    const idle = (enemy) => {
      enemy.engaged = false;
    };
    let minerIndex = 0;
    while (
      retaliatorVariant({ archetype: "retaliator", id: `browser-art:miner:${minerIndex}` }) !==
      "retaliatorMiningFreighter"
    ) {
      minerIndex++;
    }
    const cases = [
      [
        "idle-pack",
        (model) => {
          const home = at(model.state.flight, { x: -60, y: 0 });
          const screens = [
            { x: -90, y: -30 },
            { x: -40, y: 0 },
            { x: -90, y: 30 },
          ];
          // A saved pack member needs its pack's size on the combat record.
          const { combat } = model.state.flight;
          combat.initialPackSizes = { ...combat.initialPackSizes, "browser-art:pack": 3 };
          for (const [index, screen] of screens.entries()) {
            addEnemy(model, {
              archetype: "retaliator",
              id: `browser-art:pack:${index}`,
              screen,
              setup: (enemy) => {
                idle(enemy);
                enemy.home = { ...home };
                enemy.packId = "browser-art:pack";
              },
            });
          }
        },
      ],
      [
        "returning",
        (model) => {
          addEnemy(model, {
            archetype: "fighter",
            screen: { x: 140, y: -40 },
            setup: (enemy) => {
              idle(enemy);
              enemy.returning = true;
            },
          });
        },
      ],
      [
        "miner",
        (model) => {
          const flight = model.state.flight;
          const art = rockArt.asteroids.find((entry) => entry.size === "large");
          const rock = at(flight, { x: 60, y: -40 });
          flight.objects.push({
            asteroid: art.id,
            hp: 99,
            id: "browser-art:rock",
            kind: "rock",
            radius: art.footprintRadius,
            x: rock.x,
            y: rock.y,
          });
          addEnemy(model, {
            archetype: "retaliator",
            id: `browser-art:miner:${minerIndex}`,
            screen: { x: -160, y: -40 },
            setup: idle,
          });
        },
      ],
    ];
    await inTurn(cases, async ([name, setup]) => {
      const model = flightModel(1);
      model.state.flight.objects = [];
      setup(model);
      const fixture = `keep-moving-${name}`;
      await open(canonical(model, fixture));
      await ctx.release();
      await ctx.frames(fixture, { every: 300, shots: 6 });
    });
  }

  // Two packs of three fighters in Sunflower at a phone's 844x390 view, 2 device px per CSS px:
  // on the left a pack under a plain id, on the right one under a rolled ambient pack's id
  // (pack:<cell>#<roll>, placeAmbientGroup). Each hull draws with its jets.
  async function enemyRenderScale() {
    const model = flightModel(1);
    model.state.flight.objects = [];
    const packs = [
      ["browser-art:plain", -170],
      ["pack:3,4#17", 130],
    ];
    const { combat } = model.state.flight;
    for (const [pack, x] of packs) {
      combat.initialPackSizes = { ...combat.initialPackSizes, [pack]: 3 };
      for (const [index, y] of [-40, 0, 40].entries()) {
        addEnemy(model, {
          archetype: "fighter",
          id: `${pack}:${index}`,
          screen: { x: x + (index === 1 ? 40 : 0), y },
          setup: (enemy) => {
            enemy.packId = pack;
          },
        });
      }
    }
    await still("enemy-render-scale-fighters", model, {
      deviceScaleFactor: 2,
      viewport: { height: 390, width: 844 },
    });
  }

  // Six rolled ambient packs of three fighters in view at the same phone view, and the wall time
  // the page takes to run 60 frames of its clock, five times after a warm-up: the frame cost of
  // drawing eighteen pack ships. The figures go in a fixture file for a before and after.
  async function enemyRenderCost() {
    const model = flightModel(1);
    model.state.flight.objects = [];
    const { combat } = model.state.flight;
    const centres = [
      { x: -260, y: -90 },
      { x: -60, y: -110 },
      { x: 160, y: -90 },
      { x: -260, y: 80 },
      { x: -40, y: 100 },
      { x: 180, y: 80 },
    ];
    for (const [roll, centre] of centres.entries()) {
      const pack = `pack:${roll},9#${roll}`;
      combat.initialPackSizes = { ...combat.initialPackSizes, [pack]: 3 };
      for (const [index, offset] of [-30, 0, 30].entries()) {
        addEnemy(model, {
          archetype: "fighter",
          id: `${pack}:${index}`,
          screen: { x: centre.x + offset, y: centre.y + (index === 1 ? 20 : 0) },
          setup: (enemy) => {
            enemy.packId = pack;
          },
        });
      }
    }
    await still("enemy-render-cost", model, {
      deviceScaleFactor: 2,
      viewport: { height: 390, width: 844 },
    });
    const page = ctx.page();
    await page.clock.runFor(500);
    const rounds = [];
    await inTurn([1, 2, 3, 4, 5], async () => {
      const start = performance.now();
      await page.clock.runFor(1000);
      rounds.push(Math.round(performance.now() - start));
    });
    const sorted = [...rounds].sort((a, b) => a - b);
    ctx.fixtureFile(
      "enemy-render-cost",
      "Wall ms to run 60 clock frames with eighteen rolled pack fighters in view",
      JSON.stringify({ median: sorted[2], rounds, ships: 18 }),
    );
  }

  // An engaged swarm craft at a rock's shadow edge in Sunflower (gameplay/ships.md "Keep moving"):
  // it starts hidden behind a large rock in a roomy field, clears its line of fire, keeps its nose
  // on Ada through a brief loss of sight and fires, released from its saved start and stepped
  // fifteen frames 300 ms of clock time apart.
  async function shipMotion() {
    const rockArt = readAsteroidCatalog(await ctx.served("/art/asteroids.json"));
    assert.ok(rockArt, "Art's asteroid catalog must read as version 1");
    const model = flightModel(1);
    const flight = model.state.flight;
    flight.objects = [];
    const rocks = [
      { id: "asteroid-l1", screen: { x: -163, y: -44 } },
      { id: "asteroid-h1", screen: { x: 300, y: 100 } },
      { id: "asteroid-l2", screen: { x: 200, y: -160 } },
      { id: "asteroid-l3", screen: { x: -110, y: 175 } },
    ];
    for (const [index, { id, screen }] of rocks.entries()) {
      const art = rockArt.asteroids.find((entry) => entry.id === id);
      assert.ok(art, `Art's asteroid catalog has ${id}`);
      const point = at(flight, screen);
      flight.objects.push({
        asteroid: art.id,
        hp: 99,
        id: `browser-art:ship-motion:rock:${index}`,
        kind: "rock",
        radius: art.footprintRadius,
        x: point.x,
        y: point.y,
      });
    }
    addEnemy(model, {
      archetype: "swarm",
      id: "browser-art:ship-motion:swarm",
      screen: { x: -324, y: -87 },
      setup: (enemy) => {
        const toAda = {
          x: flight.player.x - enemy.position.x,
          y: flight.player.y - enemy.position.y,
        };
        const size = Math.hypot(toAda.x, toAda.y);
        enemy.facing = { x: toAda.x / size, y: toAda.y / size };
        enemy.lastSeen = { ...flight.player };
        enemy.phase = 3.178;
        enemy.primaryCooldown = 0;
      },
    });
    await open(canonical(model, "ship-motion"));
    await ctx.release();
    await ctx.frames("ship-motion", { every: 300, shots: 15 });
  }

  // The hostile stations' pod and dome tops in each family and the Claim platform's gun tops,
  // aimed at Ada, at 2 device px per CSS px: the Claim station and platform in Cartwheel, the
  // garnet station in Andromeda and the coral station in Phantom, each still, in a close-up, and
  // with a pod and the dome, or both armed guns, firing.
  async function hostileTops() {
    const station = ["hostileStation", ["weapon-0", "weapon-5"]];
    const cases = [
      ["claim", 2, ...station],
      ["claim-platform", 2, "platform", ["port", "starboard"]],
      ["garnet", 5, ...station],
      ["coral", 6, ...station],
    ];
    const screen = { x: -150, y: -20 };
    await inTurn(cases, async ([family, galaxy, archetype, fire]) => {
      const model = flightModel(galaxy);
      model.state.flight.objects = [];
      addEnemy(model, { archetype, fire, screen });
      const name = `hostile-tops-${family}`;
      await open(canonical(model, name), { deviceScaleFactor: 2 });
      await ctx.frames(name);
      await ctx.closeUp(`art-${name}-close.png`, { screen, side: 360 });
      await ctx.release();
      await ctx.page().clock.runFor(700);
      await ctx.closeUp(`art-${name}-firing-close.png`, { screen, side: 360 });
    });
  }

  // Edge markers (art/space-palette.md "Edge markers"), each target past a different edge or
  // corner of the game area: an identified fighter, frigate, route-guarding frigate and hostile
  // station, and a sensed fighter drawn as the unidentified `?`, on Cartwheel's light field and
  // Phantom's dark field, outlined in ink on the light field and in white on the dark one
  // (art/galaxies.md "Dark fields"). On Phantom the battle's flagship is the story's
  // target, the one enemy a task targets. Then Phantom's field with the ink edge on every
  // foreground kind at once: Ada, a fighter and a frigate, a plain and a crystal rock, Stardust,
  // ore, the ammo pack, the upgrade and a lit discovery cache in view, and the edge markers of an
  // identified fighter, frigate and hostile station and a sensed contact.
  // The palette review (art/ui-theme.md "Meaning colours") in one view: a refused Shop buy
  // confirm with its no-entry reason; a flight with the shield low and the Multi-Laser and
  // Scattershot at level 2; Phantom's dark field with white-outlined threat marks (an identified
  // fighter, frigate and hostile station past the edges, and an engaged frigate's ringed hull bar
  // in view); and Needle's next ring gate at a go, caution and too-fast speed.
  async function palette({ insets, viewport }) {
    const view = sizeName(insets, viewport);
    const opened = async (serialized, options) => {
      await open(serialized, { ...options, viewport });
      if (insets) {
        await ctx.phoneInsets();
      }
      return ctx.page();
    };
    // Docked at Sunflower's nearest station with no Stardust: a Shop row's confirm gives its reason.
    const docked = stationModel(1);
    docked.state.economy.stardust = 0;
    const [nearest] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
      (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    );
    docked.state.docked = nearest.id;
    const station = await opened(canonical(docked, `palette-${view}-station`), { live: true });
    await station.clock.resume();
    await station.locator('[data-station] [data-action="open-shop"] >> visible=true').click();
    await station.locator(".ada-shop-row:has(.ada-price) >> visible=true").first().click();
    const reason = station.locator("[data-station-confirm] .ada-confirm-reason >> visible=true");
    await reason.waitFor();
    await station.mouse.move(0, 0);
    await station.waitForTimeout(300);
    await ctx.pageShot(`palette-${view}-confirm-refused.png`);
    // The shield low, with level 2 pips on two weapons.
    const hud = flightModel(1);
    const flight = hud.state.flight;
    withoutEnemies(flight);
    flight.objects = [];
    flight.ownedWeapons = [...new Set([...flight.ownedWeapons, "multiLaser", "scattershot"])];
    flight.ammo.multiLaser = 20;
    flight.ammo.scattershot = 20;
    flight.levels.weapons = { ...flight.levels.weapons, multiLaser: 2, scattershot: 2 };
    flight.shield = 1;
    await opened(canonical(hud, `palette-${view}-hud`));
    await ctx.pageShot(`palette-${view}-shield-low-tier-2.png`);
    // Phantom's threat marks on its dark field.
    const phantom = flightModel(6);
    const field = phantom.state.flight;
    withoutEnemies(field);
    addEnemy(phantom, {
      archetype: "frigate",
      id: "browser-palette:hull",
      screen: { x: 160, y: -40 },
    });
    const known = [
      addEnemy(phantom, {
        archetype: "fighter",
        id: "browser-palette:enemy",
        screen: { x: 560, y: 0 },
      }),
      addEnemy(phantom, {
        archetype: "frigate",
        id: "browser-palette:heavy",
        screen: { x: 520, y: -300 },
      }),
      addEnemy(phantom, {
        archetype: "hostileStation",
        id: "browser-palette:station",
        screen: { x: -640, y: 0 },
      }),
    ];
    field.markerActors = {
      encounterSeed: flightEncounterSeed(field),
      knowledge: Object.fromEntries(known.map(({ id }) => [id, "identified"])),
    };
    await opened(canonical(phantom, `palette-${view}-phantom`));
    await ctx.pageShot(`palette-${view}-phantom-threat.png`);
    // Needle's next gate in each speed band (art/needle.md "Ring gates").
    await inTurn(
      [
        ["go", 0.3],
        ["caution", 0.6],
        ["too-fast", 0.9],
      ],
      async ([band, fraction]) => {
        const model = flightModel(4);
        const course = model.state.flight;
        const gate = needleCourses(course).practice.gates[0];
        const speed = fraction * shipTuning(ECONOMY, CONTENT, course.levels).physics.maxSpeed;
        course.player = {
          x: gate.point.x - gate.tangent.x * 12,
          y: gate.point.y - gate.tangent.y * 12,
        };
        course.facing = { ...gate.tangent };
        course.velocity = { x: gate.tangent.x * speed, y: gate.tangent.y * speed };
        underPower(course);
        withoutEnemies(course);
        await opened(canonical(model, `palette-${view}-needle-${band}`));
        await ctx.pageShot(`palette-${view}-needle-${band}.png`);
      },
    );
  }

  async function markers() {
    await inTurn(
      [
        [6, "dark"],
        [2, "light"],
      ],
      async ([galaxy, field]) => {
        const model = flightModel(galaxy);
        const flight = model.state.flight;
        withoutEnemies(flight);
        const enemy = addEnemy(model, {
          archetype: "fighter",
          id: "browser-art:marker-enemy",
          screen: { x: 560, y: 0 },
        });
        const station = addEnemy(model, {
          archetype: "hostileStation",
          id: "browser-art:marker-station",
          screen: { x: -640, y: 0 },
        });
        const contact = addEnemy(model, {
          archetype: "fighter",
          id: "browser-art:marker-contact",
          screen: { x: 0, y: 330 },
        });
        const heavy = addEnemy(model, {
          archetype: "frigate",
          id: "browser-art:marker-heavy",
          screen: { x: 520, y: -300 },
        });
        // A heavy still blocking a route to one of the galaxy's destinations is its guard.
        const guardPoint = at(flight, { x: -520, y: 300 });
        const guard = spawnChapterEnemy(
          CONTENT,
          "frigate",
          "browser-art:marker-guard",
          guardPoint,
          flight,
          { home: guardPoint, routeId: galaxy === 6 ? PHANTOM_DESTINATIONS[0] : "hub" },
        );
        assert.ok(guard?.enemy, "The route guard spawns");
        guard.enemy.engaged = true;
        guard.enemy.primaryCooldown = 999;
        for (const part of guard.enemy.hardpoints) {
          part.cooldown = 999;
        }
        flight.markerActors = {
          encounterSeed: flightEncounterSeed(flight),
          knowledge: {
            [contact.id]: "sensed",
            [enemy.id]: "identified",
            [guard.id]: "identified",
            [heavy.id]: "identified",
            [station.id]: "identified",
          },
        };
        const expected = {
          // The radar marks an enemy Ada has only sensed as the enemy it is.
          [contact.id]: { identified: true, symbol: "enemy", taskCategory: "generic" },
          [enemy.id]: { identified: true, symbol: "enemy", taskCategory: "generic" },
          [guard.id]: { identified: true, symbol: "guard", taskCategory: "generic" },
          [heavy.id]: { identified: true, symbol: "heavy", taskCategory: "generic" },
          [station.id]: { identified: true, symbol: "hostileStation", taskCategory: "generic" },
        };
        if (galaxy === 6) {
          phantomFlagship(model, { x: 0, y: -340 });
          flight.markerActors.knowledge[PHANTOM_FLAGSHIP] = "identified";
          expected[PHANTOM_FLAGSHIP] = {
            identified: true,
            symbol: "storyBoss",
            taskCategory: "story",
          };
        }
        const shown = Object.fromEntries(
          model
            .targetMarkers(GAME_AREA)
            .filter(({ id }) => Object.hasOwn(expected, id))
            .map(({ id, identified, symbol, taskCategory }) => [
              id,
              identified ? { identified, symbol, taskCategory } : { identified, taskCategory },
            ]),
        );
        assert.deepEqual(shown, expected, `The ${field} field shows each edge marker`);
        await open(canonical(model, `markers-${field}`));
        await ctx.pageShot(`markers-${field}.png`);
      },
    );
    const model = flightModel(6);
    const flight = model.state.flight;
    flight.objects = [];
    const shape = (size) => ASTEROID_ART.asteroids.find((rock) => rock.size === size).id;
    const rock = (id, size, screen, crystals) => {
      const asteroid = shape(size);
      flight.objects.push({
        asteroid,
        hp: 99,
        id,
        kind: "rock",
        radius: ASTEROID_ART.asteroids.find((entry) => entry.id === asteroid).footprintRadius,
        ...(crystals ? { crystals } : {}),
        ...at(flight, screen),
      });
    };
    rock("browser-phantom:rock", "medium", { x: -280, y: -100 });
    rock("browser-phantom:crystal", "large", { x: 270, y: -90 }, "small");
    const pickup = (id, screen, fields) =>
      flight.objects.push({ hp: 1, id, kind: "pickup", ...at(flight, screen), ...fields });
    const pickupRadius = CONTENT.tuning.flight.pickupRadius;
    pickup("stardust:browser-1", { x: -250, y: 120 }, { amount: 1, radius: 10, role: "stardust" });
    pickup("stardust:browser-5", { x: -170, y: 120 }, { amount: 5, radius: 12, role: "stardust" });
    pickup("piece:browser-5", { x: -90, y: 120 }, { amount: 5, radius: 7, role: "cargo" });
    pickup(
      "drop:browser-ammo",
      { x: 90, y: 120 },
      { ammoPack: true, radius: pickupRadius, role: "drop" },
    );
    pickup(
      "drop:browser-upgrade",
      { x: 170, y: 120 },
      { radius: pickupRadius, role: "drop", upgrade: true },
    );
    pickup("browser-cache:lit", { x: 250, y: 120 }, { amount: 5, radius: 10, role: "discovery" });
    addEnemy(model, {
      archetype: "fighter",
      id: "browser-phantom:fighter",
      screen: { x: -130, y: -60 },
    });
    addEnemy(model, {
      archetype: "frigate",
      id: "browser-phantom:frigate",
      screen: { x: 130, y: -50 },
    });
    const enemy = addEnemy(model, {
      archetype: "fighter",
      id: "browser-art:marker-enemy",
      screen: { x: 560, y: 0 },
    });
    const station = addEnemy(model, {
      archetype: "hostileStation",
      id: "browser-art:marker-station",
      screen: { x: -640, y: 0 },
    });
    const contact = addEnemy(model, {
      archetype: "fighter",
      id: "browser-art:marker-contact",
      screen: { x: 0, y: 330 },
    });
    const heavy = addEnemy(model, {
      archetype: "frigate",
      id: "browser-art:marker-heavy",
      screen: { x: 520, y: -300 },
    });
    flight.markerActors = {
      encounterSeed: flightEncounterSeed(flight),
      knowledge: {
        [contact.id]: "sensed",
        [enemy.id]: "identified",
        [heavy.id]: "identified",
        [station.id]: "identified",
      },
    };
    const expected = {
      [contact.id]: { identified: true, symbol: "enemy" },
      [enemy.id]: { identified: true, symbol: "enemy" },
      [heavy.id]: { identified: true, symbol: "heavy" },
      [station.id]: { identified: true, symbol: "hostileStation" },
    };
    const shown = Object.fromEntries(
      model
        .targetMarkers(GAME_AREA)
        .filter(({ id }) => Object.hasOwn(expected, id))
        .map(({ id, identified, symbol }) => [
          id,
          identified ? { identified, symbol } : { identified },
        ]),
    );
    assert.deepEqual(shown, expected, "Phantom's field shows each edge marker");
    await open(canonical(model, "markers-phantom-field"));
    await ctx.pageShot("markers-phantom-field.png");
  }

  // Enemy weapons by galaxy pair (gameplay/ships.md "Enemy weapons"): each changed ship firing
  // every mount at its galaxy's level, nose on to Ada, then the heavies' hull bars on a light and
  // a dark field and a busy Phantom battle. Each case is released from its saved start and taken
  // 450 ms of clock time in, whole and in a close-up of its ship.
  const pairLevel = (galaxy) => Math.ceil(ROUTE_POSITION[galaxy] / 2);
  const variants = PLATFORM_SIGNATURE.variants ?? [];
  const platform = (weapon) => ({
    archetype: "platform",
    ...(variants.includes(weapon) ? { platformWeapon: weapon } : {}),
  });
  const ENEMY_WEAPON_CASES = {
    "enemy-weapons": [
      ["retaliator", 2, [{ archetype: "retaliator", screen: { x: -200, y: -20 } }]],
      ["frigate", 6, [{ archetype: "frigate", screen: { x: -190, y: -30 } }]],
      ["capital", 6, [{ archetype: "capital", screen: { x: -200, y: -30 } }]],
      ["flagship", 6, "flagship"],
      ["platform-multi-laser", 6, [{ ...platform("multiLaser"), screen: { x: -170, y: -20 } }]],
      ["platform-rapid-missile", 6, [{ ...platform("rapidMissile"), screen: { x: -170, y: -20 } }]],
      ["station-andromeda", 5, [{ archetype: "hostileStation", screen: { x: -150, y: -20 } }]],
    ],
    "enemy-hull-bars": [
      ...[
        ["sunflower", 1],
        ["phantom", 6],
      ].flatMap(([field, galaxy]) => [
        [
          `hull-bar-${field}`,
          galaxy,
          [
            { archetype: "frigate", hold: true, screen: { x: -200, y: -40 } },
            { archetype: "capital", hold: true, screen: { x: 190, y: -30 } },
          ],
        ],
        // Two more headings each, so the gap holds as the drawn top changes.
        [
          `hull-bar-${field}-turned`,
          galaxy,
          [
            {
              archetype: "frigate",
              facing: { x: 0, y: 1 },
              hold: true,
              screen: { x: -200, y: -40 },
            },
            {
              archetype: "capital",
              facing: { x: -Math.SQRT1_2, y: -Math.SQRT1_2 },
              hold: true,
              screen: { x: 190, y: -30 },
            },
          ],
        ],
      ]),
    ],
    "enemy-weapons-battle": [
      // On its attack approach inside engagement range, closing nose on at top speed.
      [
        "interceptor",
        6,
        [{ archetype: "interceptor", closing: true, screen: { x: -290, y: -100 } }],
      ],
      [
        "battle",
        6,
        [
          { archetype: "frigate", screen: { x: -230, y: -90 } },
          { archetype: "capital", screen: { x: 220, y: -70 } },
          { ...platform("rapidMissile"), screen: { x: 40, y: 140 } },
          { archetype: "retaliator", screen: { x: -150, y: 110 } },
          { archetype: "fighter", screen: { x: 120, y: 60 } },
          { archetype: "fighter", screen: { x: -80, y: -130 } },
          { archetype: "swarm", screen: { x: 260, y: 120 } },
          { archetype: "swarm", screen: { x: -280, y: 60 } },
          { archetype: "interceptor", screen: { x: 60, y: -150 } },
        ],
      ],
    ],
  };
  /**
   * Points `enemy` at Ada and sets every clock it carries to fire within the first frames; a
   * `closing` ship also flies at her at its top speed.
   */
  function firing(flight, enemy, closing) {
    const size = Math.hypot(flight.player.x - enemy.position.x, flight.player.y - enemy.position.y);
    const nose = {
      x: (flight.player.x - enemy.position.x) / size,
      y: (flight.player.y - enemy.position.y) / size,
    };
    enemy.engaged = true;
    enemy.aim = nose;
    enemy.facing = nose;
    enemy.heading = nose;
    enemy.firePhasesInitialized = true;
    enemy.primaryCooldown = 0.05;
    const definition = enemyActorDefinition(
      flight.galaxy,
      enemy.archetype,
      enemy.id,
      enemy.weaponLevel,
      undefined,
      enemy.platformWeapon,
    );
    if (definition.secondFire) {
      enemy.secondCooldown = 0.2;
    }
    if (closing) {
      enemy.velocity = {
        x: nose.x * definition.physics.maxSpeed,
        y: nose.y * definition.physics.maxSpeed,
      };
    }
    enemy.hardpoints.forEach((part, index) => {
      part.cooldown = 0.05 + 0.04 * index;
      part.aim = nose;
    });
  }
  /**
   * Each hull bar's gap in a canvas capture, in logical px: from the bar's ink bottom to the hull's
   * topmost visible pixel, the first row below the bar, across it and a bar's width either side,
   * where the capture differs from `field`, the same view without the heavies (art/heavies.md
   * "Hull bar"). A bar is the refusal-red fill inside its ink track, 64 logical px wide.
   */
  function hullBarGaps(image, field) {
    const fill = [228, 87, 78];
    const ink = [24, 20, 37];
    const [shot, bare] = [image, field].map(decodePng);
    const { height, width } = shot;
    const colourAt = ({ data }, x, y) => [
      ...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3),
    ];
    const near = (a, b, tolerance) =>
      Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) <= tolerance;
    const seen = new Set();
    const gaps = [];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (seen.has(y * width + x) || !near(colourAt(shot, x, y), fill, 12)) {
          continue;
        }
        // The fill's rows and columns, then its track around it.
        let right = x;
        while (right + 1 < width && near(colourAt(shot, right + 1, y), fill, 12)) {
          right += 1;
        }
        let bottom = y;
        while (bottom + 1 < height && near(colourAt(shot, x, bottom + 1), fill, 12)) {
          bottom += 1;
        }
        for (let row = y; row <= bottom; row++) {
          for (let column = x; column <= right; column++) {
            seen.add(row * width + column);
          }
        }
        let left = x;
        while (left > 0 && near(colourAt(shot, left - 1, y), ink, 12)) {
          left -= 1;
        }
        let end = right;
        while (end + 1 < width && near(colourAt(shot, end + 1, y), ink, 12)) {
          end += 1;
        }
        let base = bottom;
        while (base + 1 < height && near(colourAt(shot, x, base + 1), ink, 12)) {
          base += 1;
        }
        const scale = (end - left + 1) / 64;
        if (scale < 1 || bottom - y < 2) {
          continue;
        }
        let first = Infinity;
        const reach = Math.round(64 * scale);
        for (
          let column = Math.max(0, left - reach);
          column <= Math.min(width - 1, end + reach);
          column++
        ) {
          const rows = [];
          for (let row = base + 1; row < Math.min(height, base + 40 * scale); row++) {
            rows.push(row);
          }
          // Only a column a heavy crosses: a rock's light can shift slightly between loads.
          if (
            rows.every((row) => near(colourAt(shot, column, row), colourAt(bare, column, row), 96))
          ) {
            continue;
          }
          const top = rows.find(
            (row) => !near(colourAt(shot, column, row), colourAt(bare, column, row), 24),
          );
          first = Math.min(first, top);
        }
        gaps.push(Math.round(((first - base - 1) / scale) * 100) / 100);
      }
    }
    return gaps;
  }
  const enemyWeaponSet = (set) => async () => {
    await inTurn(ENEMY_WEAPON_CASES[set], async ([name, galaxy, ships]) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      withoutEnemies(flight);
      const weaponLevel = pairLevel(galaxy);
      const placed =
        ships === "flagship"
          ? [{ enemy: phantomFlagship(model, { x: -220, y: -30 }), screen: { x: -220, y: -30 } }]
          : ships.map(({ closing, facing, hold, screen, ...ship }, index) => ({
              enemy: addEnemy(model, {
                ...ship,
                id: `browser-art:enemy-weapons-${name}-${index}`,
                screen,
                setup: (enemy) => {
                  if (hold) {
                    // A hull bar shows the hull part spent.
                    enemy.hp = Math.round(enemy.hp * 0.6);
                  }
                  if (facing) {
                    enemy.facing = facing;
                    enemy.heading = facing;
                  }
                },
                weaponLevel,
              }),
              closing,
              hold,
              screen,
            }));
      for (const { closing, enemy, hold } of placed) {
        if (!hold) {
          firing(flight, enemy, closing);
        }
      }
      if (placed.some(({ hold }) => hold)) {
        // A rock a heavy brushes would draw differently in its bare field, so held heavies have
        // none within 600 world units.
        const near = flight.objects.filter(
          (object) =>
            (object.kind === "rock" || object.kind === "debris") &&
            placed.some(
              ({ enemy }) =>
                Math.hypot(object.x - enemy.position.x, object.y - enemy.position.y) < 600,
            ),
        );
        for (const rock of near) {
          worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, rock, flight);
        }
        flight.objects = flight.objects.filter((object) => !near.includes(object));
      }
      const fixture = `enemy-weapons-${name}`;
      await open(canonical(model, fixture));
      await ctx.release();
      if (placed.some(({ hold }) => hold)) {
        await ctx.page().clock.runFor(450);
        const image = await ctx.shot(`art-${fixture}.png`);
        // The same flight at the same clock without its heavies, so only their pixels differ.
        withoutEnemies(flight);
        await open(canonical(model, `${fixture}-field`));
        await ctx.release();
        await ctx.page().clock.runFor(450);
        const field = await ctx.shot(`art-${fixture}-field.png`);
        const gaps = hullBarGaps(image, field);
        assert.equal(gaps.length, placed.length, `${fixture} draws a hull bar over each heavy`);
        for (const gap of gaps) {
          assert.ok(
            Math.abs(gap - 3) <= 0.5,
            `${fixture}: a hull bar sits ${gap} logical px above its hull, not 3 (art/heavies.md)`,
          );
        }
      } else {
        await ctx.frames(fixture, { after: 450 });
      }
      if (placed.length === 1) {
        await ctx.closeUp(`art-${fixture}-close.png`, { screen: placed[0].screen, side: 480 });
      }
    });
  };

  // A busy Phantom battle (gameplay/ships.md "Behaviours"): fifteen engaged ships start around
  // Ada, most beyond the view, with no scenery within 900 world units and their fire held, and
  // close to their preferred ranges. Released from its saved start, four frames 1.5 s of clock
  // time apart show each mobile ship holding its range with its centre in the view, at 1280x720
  // and on the notched phone.
  async function enemyRanges() {
    const ships = [
      { archetype: "capital", screen: { x: 560, y: -60 } },
      { archetype: "frigate", screen: { x: -540, y: 120 } },
      { ...platform("rapidMissile"), screen: { x: 250, y: 120 } },
      { archetype: "fighter", screen: { x: 320, y: -190 } },
      { archetype: "fighter", screen: { x: -340, y: -180 } },
      { archetype: "fighter", screen: { x: 460, y: 160 } },
      { archetype: "fighter", screen: { x: -460, y: 40 } },
      { archetype: "swarm", screen: { x: 160, y: 240 } },
      { archetype: "swarm", screen: { x: -160, y: 240 } },
      { archetype: "swarm", screen: { x: 200, y: -240 } },
      { archetype: "swarm", screen: { x: -200, y: -240 } },
      { archetype: "interceptor", screen: { x: 640, y: 20 } },
      { archetype: "interceptor", screen: { x: -640, y: -60 } },
      { archetype: "retaliator", screen: { x: 40, y: 280 } },
      { archetype: "retaliator", screen: { x: -40, y: -290 } },
    ];
    const views = [{ insets: false, viewport: { height: 720, width: 1280 } }, NOTCH_INSET_VIEW];
    await inTurn(views, async ({ insets, viewport }) => {
      const model = flightModel(6);
      const flight = model.state.flight;
      withoutEnemies(flight);
      flight.objects = flight.objects.filter(
        (object) =>
          !(object.kind === "rock" || object.kind === "debris") ||
          Math.hypot(object.x - flight.player.x, object.y - flight.player.y) > 900,
      );
      for (const [index, { screen, ...ship }] of ships.entries()) {
        addEnemy(model, {
          ...ship,
          id: `browser-art:enemy-ranges-${index}`,
          screen,
          weaponLevel: pairLevel(6),
        });
      }
      const name = `enemy-ranges-${sizeName(insets, viewport)}`;
      await open(canonical(model, name), { viewport });
      if (insets) {
        await ctx.phoneInsets();
      }
      await ctx.release();
      await ctx.frames(name, { after: 1500, every: 1500, shots: 4 });
    });
  }

  // An ambient capital group (gameplay/ships.md "Ambient admission"): Needle's Manta dreadnought
  // and Phantom's Forked fortress, each in an ambient pack with three interceptor escorts and its
  // fire held, on the notched phone. Each is released from its saved start and stepped two
  // frames 1 s of clock time apart.
  async function ambientCapital() {
    const ships = [
      { archetype: "capital", screen: { x: 150, y: -20 } },
      { archetype: "interceptor", screen: { x: 30, y: -110 } },
      { archetype: "interceptor", screen: { x: 30, y: 80 } },
      { archetype: "interceptor", screen: { x: 280, y: -20 } },
    ];
    await inTurn([4, 6], async (galaxy) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      withoutEnemies(flight);
      flight.objects = flight.objects.filter(
        (object) =>
          !(object.kind === "rock" || object.kind === "debris") ||
          Math.hypot(object.x - flight.player.x, object.y - flight.player.y) > 900,
      );
      // An ambient pack's ids, so the capital flies the ambient hull.
      for (const [index, { screen, ...ship }] of ships.entries()) {
        addEnemy(model, {
          ...ship,
          id: index ? `pack:0,0#1:escorts:${index - 1}` : "pack:0,0#1:0",
          screen,
          weaponLevel: pairLevel(galaxy),
        });
      }
      const name = `ambient-capital-${GALAXY_ID[galaxy]}-${NOTCH_VIEW.name}`;
      await open(canonical(model, name), { viewport: NOTCH_VIEW.viewport });
      await ctx.phoneInsets();
      await ctx.release();
      await ctx.frames(name, { after: 1000, every: 1000, shots: 2 });
    });
  }

  // Escort counts (gameplay/ships.md "Escort counts"): Sunflower's growers guard frigate with
  // its support fighters, Andromeda's nearest hostile station with its swarm defenders and a
  // Phantom wreck's platform with its swarm drones, each placed by the game's own formation code,
  // at 720x360 and on the notched phone. `escort-formations.json` keeps each capture's escort count.
  async function escortFormations() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    // Guard support names its leader in `escortOf`; station defenders and platform drones carry
    // their body's id as a prefix.
    const member = (leaderId, { enemy, id }) =>
      enemy?.escortOf === leaderId || (id !== leaderId && id.startsWith(`${leaderId}:`));
    /** Keeps only the enemies of `leaderId`'s formation and `keep`, holding their fire. */
    const formationOnly = (flight, leaderId, keep = []) => {
      flight.objects = flight.objects.filter(
        (object) =>
          object.kind !== "enemy" ||
          object.id === leaderId ||
          member(leaderId, object) ||
          keep.includes(object.id),
      );
      for (const { enemy } of flight.objects) {
        if (enemy) {
          enemy.primaryCooldown = 999;
          for (const part of enemy.hardpoints) {
            part.cooldown = 999;
          }
        }
      }
      return flight.objects.filter((object) => member(leaderId, object)).length;
    };
    const guard = () => {
      const model = flightModel(1);
      const flight = model.state.flight;
      const pending = readRequiredPlan(flight, "growers");
      assert.ok(pending, "Sunflower's growers guard is planned");
      beside(flight, pending.leader, { x: 110, y: 10 });
      flight.freshDistance = CONTENT.tuning.introFreshDistance;
      model.step(SIMULATION_STEP_SECONDS, idle);
      flight.velocity = { x: 0, y: 0 };
      const leader = flight.objects.find(({ id }) => id === pending.leader.id);
      assert.ok(leader, "The growers guard activates beside Ada");
      return { escorts: formationOnly(flight, leader.id), leader: leader.id, model };
    };
    const station = () => {
      const model = flightModel(5);
      const flight = model.state.flight;
      withoutEnemies(flight);
      const span = 200000;
      const [site] = hostileStationSites(
        { ...flightWorldContext(flight), galaxy: 5, geographySeed: flight.seed },
        { height: span, width: span, x: flight.player.x - span / 2, y: flight.player.y - span / 2 },
      )
        .slice()
        .sort(
          (a, b) =>
            Math.hypot(a.x - flight.player.x, a.y - flight.player.y) -
            Math.hypot(b.x - flight.player.x, b.y - flight.player.y),
        );
      assert.ok(site, "Andromeda has a hostile station site");
      // Far enough that Ada clears the formation, which refuses to place over her.
      beside(flight, site, { x: 200, y: 0 });
      materializeHostileStationRegion(CONTENT, model.state.progress[5], flight, {
        height: 2,
        width: 2,
        x: site.x - 1,
        y: site.y - 1,
      });
      assert.ok(
        flight.objects.some(({ id }) => id === site.id),
        "The hostile station materializes",
      );
      // Closer once placed, so every defender of the ring draws in the 720x360 frame.
      beside(flight, site, { x: 100, y: 0 });
      return { escorts: formationOnly(flight, site.id), leader: site.id, model };
    };
    const platform = () => {
      const model = flightModel(6);
      const flight = model.state.flight;
      withoutEnemies(flight);
      const siteId = "poi:escort-formations";
      const wreckId = explorationWreckId(siteId);
      // A draw under the platform chance places the platform on the wreck's first load.
      useEncounterRandom(flight, () => 0.1);
      const point = at(flight, { x: 40, y: 0 });
      const definition = enemyActorDefinition(6, "frigate", wreckId, 1);
      const enemy = createEnemy(
        definition,
        { archetype: "frigate", id: wreckId, packId: null, phase: 0, weaponLevel: 1 },
        point,
      );
      enemy.disabled = true;
      flight.objects.push({
        ...point,
        enemy,
        hp: definition.hp,
        id: wreckId,
        kind: "enemy",
        radius: CONTENT.tuning.flight.shipRadius * definition.sizeRatio,
      });
      stepFlight(CONTENT, 0.001, idle, flight);
      const platformId = sitePlatformId(siteId);
      const body = flight.objects.find(({ id }) => id === platformId);
      assert.ok(body, "The wreck's platform loads with it");
      // The platform and its drones draw beside Ada, the wreck behind her.
      beside(flight, body, { x: 100, y: 0 });
      // The wreck stays beside its platform.
      return { escorts: formationOnly(flight, platformId, [wreckId]), leader: platformId, model };
    };
    const counts = {};
    const cases = [
      ["sunflower-guard", guard],
      ["andromeda-station", station],
      ["phantom-platform", platform],
    ];
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    await inTurn(
      cases.flatMap((entry) => views.map((view) => [entry, view])),
      async ([[name, build], { insets, viewport }]) => {
        const { escorts, leader, model } = build();
        const file = `escort-formations-${name}-${sizeName(insets, viewport)}`;
        counts[file] = { escorts, leader };
        await open(canonical(model, file), { viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        await ctx.frames(file);
      },
    );
    save("escort-formations.json", counts);
  }

  // Fixed front Lasers (gameplay/ships.md "Difficulty"): Sunflower's frigate and capital and
  // Phantom's flagship cruising nose on to Ada at two headings with only their front Lasers
  // armed, then each with its first port destroyed. Each case is released from its saved start
  // and stepped four frames 150 ms of clock time apart.
  async function heavyFrontLasers() {
    const ships = [
      ["frigate", 1, "frigate"],
      ["capital", 1, "capital"],
      ["flagship", 6, "capital"],
    ];
    const headings = [
      ["west", { x: -260, y: 0 }],
      // Inside the 640 by 320 view, so the whole hull shows nose on to Ada.
      ["north-east", { x: 150, y: -90 }],
    ];
    const cases = [
      ...ships.flatMap((ship) => headings.map((heading) => [ship, heading, false])),
      ...ships.map((ship) => [ship, headings[0], true]),
    ];
    await inTurn(cases, async ([[name, galaxy, archetype], [side, screen], destroyed]) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      withoutEnemies(flight);
      const enemy =
        name === "flagship"
          ? phantomFlagship(model, screen)
          : addEnemy(model, { archetype, id: `browser-art:front-lasers-${name}`, screen });
      const size = Math.hypot(
        flight.player.x - enemy.position.x,
        flight.player.y - enemy.position.y,
      );
      const nose = {
        x: (flight.player.x - enemy.position.x) / size,
        y: (flight.player.y - enemy.position.y) / size,
      };
      enemy.engaged = true;
      enemy.facing = nose;
      enemy.heading = nose;
      enemy.velocity = { x: nose.x * 20, y: nose.y * 20 };
      enemy.firePhasesInitialized = true;
      const ports = enemy.hardpoints.filter(({ id }) => id.startsWith("prow"));
      assert.equal(ports.length, 1, `The ${name} carries a front gun`);
      for (const part of ports) {
        part.cooldown = 0.2;
      }
      if (destroyed) {
        ports[0].hp = 0;
      }
      const fixture = `heavy-front-lasers-${name}-${destroyed ? "destroyed" : side}`;
      await open(canonical(model, fixture));
      await ctx.release();
      await ctx.frames(fixture, { every: 150, shots: 4 });
    });
  }

  // The polish set's disabled frames (art/controls.md "Disabled states"), each beside its enabled
  // view: the Menu disc on the start screen, the Settings close X, the Pause disc in flight and the
  // Ship card's empty Carrying and Towing rows under its enabled Stardust, ore and holodisk rows;
  // then the warp iris's accepted rim (art/quantum-jump.md "Rendering") at each iris step.
  async function polish0388() {
    const disable = (page, selector, disabled) =>
      page.evaluate(
        ({ on, query }) => document.querySelector(query)?.toggleAttribute("disabled", on),
        { on: disabled, query: selector },
      );
    const shotBoth = async (page, selector, name) => {
      await ctx.pageShot(`ada-0388-polish-${name}.png`);
      await disable(page, selector, true);
      await page.waitForTimeout(100);
      await ctx.pageShot(`ada-0388-polish-${name}-disabled.png`);
      await disable(page, selector, false);
    };
    const home = await ctx.openHome(canonical(flightModel(1), "ada-0388-polish-home"));
    await home.locator('[data-ui-navigation="menu"]').waitFor();
    await home.waitForTimeout(300);
    await shotBoth(home, '[data-ui-navigation="menu"]', "menu");
    await home.locator('[data-ui-navigation="menu"]').click();
    await home
      .locator('[data-dialog="pause"][data-navigation="menu"] [data-action="pause-settings"]')
      .click();
    await home.locator('[data-action="close-settings"]').waitFor();
    await home.waitForTimeout(300);
    await shotBoth(home, '[data-action="close-settings"]', "close");
    const model = flightModel(1);
    model.state.flight.objects = [];
    model.state.flight.cargo = 12;
    model.state.economy.stardust = 345;
    await open(canonical(model, "ada-0388-polish-ship"), { live: true });
    const page = ctx.page();
    await page.clock.resume();
    const pause = page.locator('[data-ui-navigation="pause"]');
    await pause.waitFor({ state: "visible" });
    await page.waitForTimeout(300);
    await shotBoth(page, '[data-ui-navigation="pause"]', "pause");
    await pause.click();
    await page.locator('[data-action="pause-ship"]').click();
    await page.locator('[data-dialog="ship"]').waitFor({ state: "visible" });
    await page.waitForTimeout(300);
    await ctx.pageShot("ada-0388-polish-ship.png");
    // The warp iris's rim and ink ring: the quantum jump to Whirlpool at the midpoint of each
    // step that opens the iris over the tunnel.
    const jump = readQuantumJump(quantumJumpData);
    const spans = new Map();
    for (let ms = 0; ms < jump.durationMs; ms += 5) {
      const { step } = jumpStepAt(jump, ms);
      if (step.iris && step.tunnel) {
        spans.set(step, { from: spans.get(step)?.from ?? ms, to: ms });
      }
    }
    const moments = [...spans.values()].map(({ from, to }) => Math.round((from + to) / 10) * 5);
    assert.ok(moments.length > 0, "The quantum jump opens an iris");
    const map = await galaxyMap("ada-0388-polish-iris");
    await selectWhirlpool(map);
    await pauseClock(map);
    await map.locator('[data-action="galaxy-jump"]').click();
    // Each moment with the clock time since the one before it.
    const advances = moments.map((ms, index) => [ms, ms - (moments[index - 1] ?? 0)]);
    await inTurn(advances, async ([ms, advance]) => {
      await map.clock.runFor(advance);
      await ctx.pageShot(`ada-0388-polish-iris-${ms}.png`);
    });
  }

  // The holodisk item icons as served: icon-holodisk-24 and the 16 and 20 px vectors at their
  // own size and at 8 times, nearest-neighbour, on the item notice's ink chip and on cream.
  async function holodiskIcon() {
    const page = await ctx.openHome(null);
    const icons = [
      ["icon-holodisk-24", "/art/ui/sprites/icon-holodisk-24.png", 24],
      ["icon-holodisk-20", uiIconUrl("icon-holodisk-20"), 20],
      ["icon-holodisk", uiIconUrl("icon-holodisk"), 16],
    ];
    const cell = ([key, src, size], ground) =>
      `<figure style="margin:0;padding:16px;background:${ground};display:grid;gap:12px;` +
      `justify-items:center"><img src="${src}" width="${size}" height="${size}" alt="">` +
      `<img src="${src}" width="${size * 8}" height="${size * 8}" alt="" ` +
      `style="image-rendering:pixelated"><figcaption style="font:12px monospace;color:#888">` +
      `${key}</figcaption></figure>`;
    const cells = ["#181425", "#f2edd5"].flatMap((ground) =>
      icons.map((icon) => cell(icon, ground)),
    );
    const body = "margin:0;padding:16px;background:#7a7a7a;display:flex;flex-wrap:wrap;gap:16px";
    // The empty icon link keeps the browser from asking for a /favicon.ico the build lacks.
    await page.setContent(
      `<head><link rel="icon" href="data:,"></head><body style="${body}">${cells.join("")}</body>`,
    );
    await page.waitForFunction(() =>
      [...document.images].every((image) => image.complete && image.naturalWidth > 0),
    );
    await ctx.pageShot("holodisk-icon.png");
  }

  // Crystal rocks (art/asteroids.md "Crystal rocks") at game scale, held still: in each galaxy
  // outside Cartwheel a field of plain rocks beside small-crystal variants of the same shapes,
  // every variant shown in one of the galaxies, then Cartwheel's first clear ore field, each of
  // its rocks full of crystals.
  async function crystalRocks() {
    const { selection } = ASTEROID_ART.crystals;
    const shape = (size, index) => {
      const ids = ASTEROID_ART.asteroids.filter((rock) => rock.size === size).map(({ id }) => id);
      return ids[index % ids.length];
    };
    const rock = (fields) => ({
      hp: 99,
      kind: "rock",
      radius: ASTEROID_ART.asteroids.find(({ id }) => id === fields.asteroid).footprintRadius,
      ...fields,
    });
    const ordinary = ALL.filter((galaxy) => !selection.ordinary.except.includes(GALAXY_ID[galaxy]));
    await inTurn(ordinary, async (galaxy) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      const turn = ordinary.indexOf(galaxy);
      flight.objects = CRYSTAL_FIELD.map(({ crystals, screen, size, slot }, index) =>
        rock({
          asteroid: shape(size, turn * 2 + slot),
          ...(crystals ? { crystals } : {}),
          id: `browser-crystal:${index}`,
          ...at(flight, screen),
        }),
      );
      await still(`crystal-rocks-${GALAXY_ID[galaxy]}`, model);
    });
    const model = flightModel(2);
    const flight = model.state.flight;
    let field = null;
    for (let x = 1; !field; x++) {
      field = oreFieldInCell(2, { x, y: 0 });
    }
    beside(flight, field, { x: 0, y: -20 });
    flight.objects = field.rocks.map(({ asteroid, spinStart, x, y }, index) =>
      rock({
        asteroid,
        crystals: selection.oreField,
        id: `${field.id}:${index}`,
        role: ORE_FIELD_ROLE,
        spinStart,
        x,
        y,
      }),
    );
    await still("crystal-rocks-cartwheel-ore-field", model);
  }

  // The shared sensing range in a fresh game: Sunflower flown east for 60 seconds of ordinary
  // flight, Ada protected and the scene's identifications applied, then the flight view and the
  // Local Map on the notched phone and at 1280x720, the map also at its largest and
  // smallest scale for the reveal's fog feather on a light field.
  async function senseRange() {
    const { protectAda } = await import(new URL("../src/testing/arrivalGrace.ts", import.meta.url));
    const { gameAreaPoint, inGameArea } = await import(
      new URL("../src/model/edgeMarkers.ts", import.meta.url)
    );
    const { worldPoint } = await import(new URL("../src/model/world/index.ts", import.meta.url));
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.prologueSeen = true;
    model.startGalaxy(1);
    model.state.dialogue = null;
    const flight = model.state.flight;
    protectAda(flight);
    const world = flightWorldContext(flight);
    const inView = (point) =>
      inGameArea(gameAreaPoint(flight.player, worldPoint(world, flight.player, point)));
    for (let frame = 0; frame < 60 * 60; frame++) {
      model.state.dialogue = null;
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 1, y: 0.3 }, use: false });
      for (const marker of model.targetMarkers(GAME_AREA)) {
        model.flightMarkerShown(marker);
      }
      // The scene acknowledges the drawn destinations, stations and enemies.
      for (const object of flight.objects) {
        if (
          object.hp > 0 &&
          inView(object) &&
          ["destination", "enemy", "station"].includes(object.kind)
        ) {
          model.markerTargetDisplayed(object.id);
        }
      }
      for (const site of model.scannableSites(flight)) {
        if (inView(site) && site.opportunity?.kind !== "salvage") {
          model.markerTargetDisplayed(site.id);
        }
      }
    }
    model.state.dialogue = null;
    const serialized = canonical(model, "sense-range");
    const views = [
      [NOTCH_VIEW.name, NOTCH_VIEW.viewport, true],
      ["1280x720", { height: 720, width: 1280 }, false],
    ];
    await inTurn(views, async ([name, viewport, insets]) => {
      await open(serialized, { viewport });
      if (insets) {
        await ctx.phoneInsets();
      }
      await ctx.pageShot(`sense-range-flight-${name}.png`);
      const page = ctx.page();
      // A held flight reports the page hidden, which shows the Menu disc in Pause's place
      // (src/ui/navigationEntry.ts); released, the flight is pausable again.
      await ctx.release();
      await page.clock.resume();
      const pause = page.locator('[data-ui-navigation="pause"]');
      await pause.waitFor({ state: "visible" });
      await pause.click();
      await page.locator('[data-dialog="pause"]').waitFor({ state: "visible" });
      await page.locator('[data-action="pause-map"]').click();
      await page.locator('[data-dialog="map"]').waitFor({ state: "visible" });
      await page.waitForTimeout(400);
      await ctx.pageShot(`sense-range-map-${name}.png`);
      // Each zoom tool pressed until it stops, at most twelve times.
      const zoomed = async (tool, presses) => {
        const button = page.locator(`.ada-map-tool[data-tool="${tool}"]`);
        const stopped = await button.evaluate(
          (node) => node.disabled || node.getAttribute("aria-disabled") === "true",
        );
        if (presses === 0 || stopped) {
          return;
        }
        await button.click();
        await page.waitForTimeout(150);
        await zoomed(tool, presses - 1);
      };
      await zoomed("zoomIn", 12);
      await page.waitForTimeout(250);
      await ctx.pageShot(`sense-range-map-max-scale-${name}.png`);
      await zoomed("zoomOut", 12);
      await page.waitForTimeout(250);
      await ctx.pageShot(`sense-range-map-min-scale-${name}.png`);
    });
  }

  // Talk range at Sunflower's nearest station, where Use offers Dock and the placeholder station
  // draws its approach ring: Ada to its left 150 world units from its centre, inside Talk range
  // with the Use disc showing, then 170, outside it. Each is the whole page, Use disc included.
  async function approachRing() {
    const left = toWorld({ x: -1, y: 0 });
    const unit = Math.hypot(left.x, left.y);
    await inTurn([150, 170], async (distance) => {
      const model = flightModel(1);
      const flight = model.state.flight;
      const [site] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
        (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
      );
      assert.ok(site, "Sunflower has a seeded station");
      const station = ensureStation(CONTENT, site.id, flight);
      withoutEnemies(flight);
      flight.player = {
        x: station.x + (left.x / unit) * distance,
        y: station.y + (left.y / unit) * distance,
      };
      const name = `approach-ring-${distance}`;
      await ctx.openFixture(canonical(model, name), { live: true });
      await ctx.awaitGalaxyArt();
      const page = ctx.page();
      if (distance <= CONTENT.tuning.talkRange) {
        await page.clock.resume();
        await page.locator(".ada-use").waitFor({ state: "visible" });
        await page.waitForTimeout(400);
        await pauseClock(page);
      }
      await ctx.pageShot(`${name}.png`);
    });
  }

  // The Use disc on the phone layout with its insets (ada-0471): Ada in open space after closing
  // the growers' optional question at the growers, where Use offers nothing, then Ada 150 world
  // units from Sunflower's nearest station, inside Talk range, where Use offers Dock.
  async function useProximity() {
    const far = flightModel(1);
    const flight = far.state.flight;
    Object.assign(far.state.progress[1], {
      holodisk: true,
      known: ["growers"],
      questComplete: true,
      resolved: true,
      stage: 4,
    });
    withoutEnemies(flight);
    const growers = ensureDestination(CONTENT, "growers", flight);
    flight.player = { x: growers.x, y: growers.y };
    far.state.progress[1].stations = [
      worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, growers).find(
        (site) => Math.hypot(site.x - growers.x, site.y - growers.y) >= 3000,
      ).id,
    ];
    const encounter = activateRequiredRoute(CONTENT, "growers", flight);
    if (encounter.status === "created" || encounter.status === "existing") {
      const guard = encounter.guard;
      hit(CONTENT, guard.hp, null, guard, flight, []);
      worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, guard, flight);
      flight.objects = flight.objects.filter((object) => object !== guard);
    }
    far.interact();
    assert.ok(far.state.dialogue, "Use at the growers opens their question");
    far.closeInteraction();
    flight.player = { x: growers.x + 6000, y: growers.y - 4000 };
    withoutEnemies(flight);

    const near = flightModel(1);
    const [site] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
      (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    );
    const station = ensureStation(CONTENT, site.id, near.state.flight);
    withoutEnemies(near.state.flight);
    near.state.flight.player = { x: station.x - 150, y: station.y };

    await inTurn(
      [
        ["use-proximity-far", far],
        ["use-proximity-near", near],
      ],
      async ([name, model]) => {
        await ctx.openFixture(canonical(model, name), {
          live: true,
          viewport: NOTCH_VIEW.viewport,
        });
        await ctx.awaitGalaxyArt();
        await ctx.phoneInsets();
        const page = ctx.page();
        // A card Continue reopened is closed again, as Ada closed it.
        const close = page.locator('[data-dialog="conversation"] .ada-close');
        if (await close.isVisible()) {
          await close.click();
        }
        await page.clock.resume();
        await page.waitForTimeout(400);
        await pauseClock(page);
        await ctx.pageShot(`${name}-${NOTCH_VIEW.name}.png`);
      },
    );
  }

  // Sunflower's third objective at 800x360 on a touch device (ada-0474): the map with the food
  // aboard, Use and its Continue at the workshop, which hand over the tool kit, the map with the
  // salvagers' yard revealed as the objective and selected without a Travel action, and the
  // flight with the yard's tracked edge marker.
  /** A first Sunflower flight and a way to reach each outpost's Talk range, its guard defeated. */
  function sunflowerOutposts() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.state.economy.levels.shield = 3;
    model.state.economy.stardust = 200;
    model.startGalaxy(1);
    model.state.dialogue = null;
    const flight = model.state.flight;
    flight.freshDistance = CONTENT.tuning.introFreshDistance;
    model.step(1 / 60, idle);
    const reach = (id) => {
      const place = ensureDestination(CONTENT, id, flight);
      flight.player = { x: place.x, y: place.y + 120 };
      flight.velocity = { x: 0, y: 0 };
      model.step(1 / 60, idle);
      const encounter = activateRequiredRoute(CONTENT, id, flight);
      if (encounter.status === "created" || encounter.status === "existing") {
        const guard = encounter.guard;
        hit(CONTENT, guard.hp, null, guard, flight, []);
        worldRecordObjectRemoval(flightWorldContext(flight), CONTENT, guard, flight);
        flight.objects = flight.objects.filter((object) => object !== guard);
      }
      model.step(1 / 60, idle);
      assert.ok(model.state.progress[1].known.includes(id), `Ada discovers the ${id}`);
    };
    return { flight, model, reach };
  }

  async function salvagersYard() {
    const { flight, model, reach } = sunflowerOutposts();
    reach("growers");
    model.interact();
    model.choose("continue");
    assert.equal(model.state.progress[1].questItem, "food", "The growers hand over the food");
    reach("workshop");
    withoutEnemies(flight);
    flight.shots = [];
    model.state.dialogue = null;
    assert.deepEqual(model.useTarget, { action: "deliver", id: "workshop" });
    const serialized = canonical(model, "salvagers-yard");

    await ctx.openFixture(serialized, { live: true, viewport: { height: 360, width: 800 } });
    await ctx.awaitGalaxyArt();
    const page = ctx.page();
    await page.clock.resume();
    const map = page.locator('[data-dialog="map"]');
    const yardChip = map.locator('button[data-place="salvagers"]');
    const openMap = async () => {
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await map.waitFor({ state: "visible" });
      await page.waitForTimeout(300);
    };
    const closeMap = async () => {
      await page.locator('[data-action="map-close"]').click();
      await page.locator('[data-action="pause-resume"]').click();
      await page.waitForTimeout(300);
    };
    // The flight's touch layer and the map take presses where they land, as a finger's tap.
    const tap = async (locator) => {
      const box = await locator.boundingBox();
      assert.ok(box, "The tapped control is laid out");
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    await openMap();
    assert.equal(await yardChip.count(), 0, "The yard stays off the map while the food is aboard");
    await ctx.pageShot("salvagers-yard-1-map-food.png");
    await closeMap();
    await tap(page.locator(".ada-use"));
    const card = page.locator('[data-dialog="conversation"]');
    await card.waitFor({ state: "visible" });
    await expectDialogueBadgeIcon(card.locator(".ada-story-tab:visible"), "map-destination");
    await ctx.pageShot("salvagers-yard-2-workshop.png");
    // Each page's primary button reads on: Next through the lines, the topic page's exit to the
    // repair, then Done back to the topic list, which has none and closes with X.
    const advance = card.locator('button[data-ui-button-role="primary"]:visible');
    const readCard = async (pages) => {
      if (!(await card.isVisible())) {
        return;
      }
      assert.ok(pages > 0, "The workshop's card closes within twelve pages");
      if ((await advance.count()) === 0) {
        await card.locator('[data-action="conversation-close"]').click();
        return;
      }
      await advance.first().click();
      await page.waitForTimeout(250);
      await readCard(pages - 1);
    };
    await readCard(12);
    await openMap();
    await yardChip.waitFor({ state: "visible" });
    assert.equal(await yardChip.getAttribute("data-symbol"), "salvagers");
    await ctx.pageShot("salvagers-yard-3-map-tool-kit.png");
    await tap(yardChip);
    await map.locator('button[data-place="salvagers"][aria-pressed="true"]').waitFor();
    assert.equal(
      await map.locator('[data-action="map-travel"]').isVisible(),
      false,
      "The yard retains its objective information without offering station travel",
    );
    const stopOnMap = map.getByRole("button", { exact: true, name: "Untrack" });
    await stopOnMap.waitFor();
    const questOnMap = map.locator('[data-action="map-quest"]');
    const buttonColors = (locator) =>
      locator.evaluate((element) => {
        const face = element.querySelector(".ui-button-face");
        const { backgroundColor, backgroundImage } = getComputedStyle(element);
        return {
          backgroundColor,
          backgroundImage,
          color: getComputedStyle(face ?? element).color,
        };
      });
    const idleColors = await buttonColors(stopOnMap);
    assert.deepEqual(idleColors, await buttonColors(questOnMap));
    await ctx.pageShot("salvagers-yard-4-map-yard-selected.png");
    const trackingButton = await stopOnMap.elementHandle();
    assert.ok(trackingButton);
    await tap(stopOnMap);
    const trackOnMap = map.getByRole("button", { exact: true, name: "Track" });
    await trackOnMap.waitFor();
    assert.equal(
      await trackOnMap.evaluate((current, original) => current === original, trackingButton),
      true,
      "The same tracking action receives and suppresses the compatibility click",
    );
    assert.equal(await yardChip.getAttribute("aria-pressed"), "true");
    await trackOnMap.press("Enter");
    await stopOnMap.waitFor();
    await trackingButton.dispose();
    const focused = await buttonColors(stopOnMap);
    assert.equal(await stopOnMap.evaluate((button) => button.matches(":focus-visible")), true);
    assert.equal(focused.color, idleColors.color, "Keyboard focus keeps the shared dark label");
    assert.notEqual(
      focused.backgroundImage,
      idleColors.backgroundImage,
      "The face still indicates focus",
    );
    await questOnMap.focus();
    assert.deepEqual(focused, await buttonColors(questOnMap));
    await closeMap();
    await page.waitForTimeout(500);
    await ctx.pageShot("salvagers-yard-5-marker.png");
    // Compare actual hit targets. A transparent full-screen HUD wrapper is not an overlap.
    const stacking = await page.evaluate(() => {
      const label = document.querySelector(".ada-penny-tracked");
      if (!label) {
        return null;
      }
      const box = label.getBoundingClientRect();
      const controls = document.querySelectorAll(
        ".ada-controls button, .ada-controls [role=button]",
      );
      for (const hud of controls) {
        const other = hud.getBoundingClientRect();
        const left = Math.max(box.left, other.left);
        const right = Math.min(box.right, other.right);
        const top = Math.max(box.top, other.top);
        const bottom = Math.min(box.bottom, other.bottom);
        if (left >= right || top >= bottom) {
          continue;
        }
        const hits = document.elementsFromPoint((left + right) / 2, (top + bottom) / 2);
        const badge = hits.findIndex((element) => label.contains(element));
        const control = hits.findIndex((element) => hud.contains(element));
        if (badge >= 0 && control >= 0 && badge < control) {
          return { overlap: true, underHud: false };
        }
      }
      return { overlap: false };
    });
    assert.ok(
      stacking === null || !stacking.overlap || stacking.underHud,
      `The tracked label draws under the HUD: ${JSON.stringify(stacking)}`,
    );
  }

  async function expectDialogueBadgeIcon(badge, key) {
    const expected = uiIconUrl(key);
    const icon = await badge.evaluate((element) => {
      const style = getComputedStyle(element, "::before");
      return { image: style.maskImage, width: parseFloat(style.width) };
    });
    assert.ok(icon.image.includes(expected), `The speaker badge shows ${expected}`);
    assert.ok(icon.width > 0, "The icon is visible beside the speaker's name");
  }

  async function jobCompletionDialogue() {
    const model = flightModel(1);
    const { flight, progress } = model.state;
    const [issuer] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40000,
      flight.player,
    );
    assert.ok(issuer, "A station issues the survey");
    ensureStation(CONTENT, issuer.id, flight);
    model.state.docked = issuer.id;
    const survey = model.jobBoard().find(({ type }) => type === "survey");
    assert.ok(survey, "The station posts a survey");
    assert.equal(model.acceptJob(survey.id), "accepted");
    const target = model.state.tasks[1].target;
    model.undock();
    progress[1].stage = 1;
    beside(flight, target, { x: 72, y: 0 });
    withoutEnemies(flight);
    flight.dangerFor = 0;
    await open(canonical(model, "job-completion-dialogue"), {
      live: true,
      viewport: { height: 360, width: 800 },
    });
    const page = ctx.page();
    await page.locator('.ada-use[data-use="scan"]').waitFor();
    // Use is routed through the gameplay input surface rather than a direct DOM face click.
    await page.keyboard.down("e");
    await page.clock.runFor(70);
    await page.keyboard.up("e");
    const receipt = page.locator(".ada-conversation:visible").filter({ hasText: "Scan complete:" });
    const completion = page.locator('.ada-conversation[data-quest="job"]:visible').filter({
      hasText: /^Job complete:/u,
    });
    await receipt.or(completion).waitFor();
    if (await receipt.isVisible()) {
      await expectDialogueBadgeIcon(receipt.locator(".ada-conversation-name"), "map-destination");
      await receipt.click();
    }
    await completion.waitFor();
    await expectDialogueBadgeIcon(completion.locator(".ada-conversation-name"), "map-job");
    await completion.locator(".ada-conversation-portrait").waitFor();
    await page.waitForFunction(() => {
      const portrait = document.querySelector(
        '.ada-conversation[data-quest="job"] .ada-conversation-portrait',
      );
      return portrait && getComputedStyle(portrait).backgroundImage.startsWith("url(");
    });
    assert.equal(
      await completion.evaluate((box) => getComputedStyle(box).outlineColor),
      "rgb(254, 174, 52)",
    );
    await ctx.pageShot("job-completion-dialogue.png");
    await completion.click();
    await completion.waitFor({ state: "hidden" });
  }

  // The deliveries that complete a quest and hand over its holodisk in the same conversation,
  // Sunflower's spare parts at the workshop and Andromeda's beacon parts at the dark beacon, on
  // the notched phone and at 720x360: each conversation's opening page, the named action at its
  // outcome on the story face (normal, focused and pressed), and the handover that action
  // continues into.
  async function questHandover() {
    const sunflower = () => {
      const { flight, model, reach } = sunflowerOutposts();
      Object.assign(model.state.progress[1], {
        captainReleased: true,
        introduced: true,
        known: ["growers", "workshop", "salvagers"],
        questItem: "parts",
        stage: 3,
      });
      reach("workshop");
      withoutEnemies(flight);
      flight.shots = [];
      model.state.dialogue = null;
      assert.deepEqual(model.useTarget, { action: "deliver", id: "workshop" });
      model.interact();
      assert.equal(model.state.dialogue?.context, "deliveryComplete");
      return model;
    };
    const andromeda = () => {
      const model = destinationModel(5, "darkBeacon", { screen: { x: -90, y: -30 } });
      Object.assign(model.state.progress[5], {
        introduced: true,
        questItem: "beaconParts",
        stage: 5,
      });
      // One step admits the beacon's Fix offer for the new stage.
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
      assert.deepEqual(model.useTarget, { action: "deliver", id: "darkBeacon" });
      model.interact();
      assert.equal(model.state.dialogue?.context, "andromeda:repaired");
      return model;
    };
    const chapters = [
      ["sunflower", sunflower, "Is there anything else?"],
      ["andromeda", andromeda, "Pip, what are you holding?"],
    ];
    await inTurn(ART_POLICY_VIEWS, async ({ insets, viewport }) => {
      await inTurn(chapters, async ([chapter, build, action]) => {
        const name = `quest-handover-${chapter}-${sizeName(insets, viewport)}`;
        const model = build();
        assert.equal(model.state.progress[model.state.flight.galaxy].holodisk, true);
        await open(canonical(model, name), { live: true, viewport });
        const page = ctx.page();
        if (insets) {
          await ctx.phoneInsets();
        }
        await page.clock.resume();
        const card = page.locator('[data-dialog="conversation"]');
        await card.waitFor({ state: "visible" });
        const settle = async () => {
          await page.mouse.move(0, 0);
          await page.waitForTimeout(400);
        };
        await settle();
        await ctx.pageShot(`${name}-1-opening.png`);
        // Each page's primary button reads on to the outcome, where the named action shows.
        const named = card.locator("button:visible", { hasText: action });
        const primary = card.locator('button[data-ui-button-role="primary"]:visible');
        const readOn = async (pages) => {
          if ((await named.count()) > 0) {
            return;
          }
          assert.ok(pages > 0, `${chapter}'s named action shows within twelve pages`);
          await primary.first().click();
          await page.waitForTimeout(250);
          await readOn(pages - 1);
        };
        await readOn(12);
        await settle();
        assert.equal(await named.evaluate((button) => button.matches(".ada-story-route")), true);
        await ctx.pageShot(`${name}-2-action.png`);
        // A key press first, so the focus is keyboard focus and draws the ring.
        await page.keyboard.press("Shift");
        await named.focus();
        assert.equal(await named.evaluate((button) => button.matches(":focus-visible")), true);
        await page.waitForTimeout(150);
        await ctx.pageShot(`${name}-2-action-focused.png`);
        await named.blur();
        // Held down for the pressed face, then released on the action, which activates it.
        const box = await named.boundingBox();
        assert.ok(box, `${chapter}'s named action has a box`);
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        await page.mouse.down();
        await page.waitForTimeout(100);
        await ctx.pageShot(`${name}-2-action-pressed.png`);
        await page.mouse.up();
        await card.locator("button:visible", { hasText: action }).waitFor({ state: "detached" });
        await settle();
        await ctx.pageShot(`${name}-3-handover.png`);
      });
    });
  }

  async function rescueDelivery() {
    const model = flightModel(1, { unlocked: [1] });
    const { flight, progress } = model.state;
    const [site] = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      1,
      40000,
      flight.player,
    );
    assert.ok(site, "Sunflower has a known station for the rescue");
    const station = ensureStation(CONTENT, site.id, flight);
    assert.ok(station, "Materialize the receiving station");
    withoutEnemies(flight);
    flight.dangerFor = 0;
    progress[1].stations = [site.id];
    flight.player = { x: station.x + 80, y: station.y };
    const craft = { x: station.x + 235, y: station.y };
    flight.tow = craft;
    model.state.tasks[1] = {
      id: "job:capture-seed-pod",
      item: "a seed pod",
      kind: "job",
      reward: 25,
      rewardIsFinal: true,
      station: site.id,
      target: { ...craft, id: "" },
      type: "rescue",
    };
    assert.deepEqual(model.useTarget, { action: "deliver", id: site.id });
    const expected = new GameModel(CONTENT, supportEntropy, SAVE_RESTORE, model.save());
    expected.continueGame();
    expected.interact();
    const [handoff] = expected.drainRescueHandoffs();
    assert.ok(handoff, "The captured fixture awards its model-authoritative handoff");
    const serialized = canonical(model, "rescue-delivery");
    await inTurn(
      [
        { reducedMotion: false, name: "touch" },
        { reducedMotion: true, name: "keyboard-reduced" },
      ],
      async ({ name, reducedMotion }) => {
        await open(serialized, {
          live: true,
          reducedMotion,
          viewport: NOTCH_VIEW.viewport,
        });
        const page = ctx.page();
        await ctx.phoneInsets();
        await page.clock.runFor(100);
        const button = page.locator('.ada-use[data-use="deliver"]');
        await button.waitFor({ state: "visible" });
        assert.equal(await button.getAttribute("aria-label"), "Deliver");
        await ctx.pageShot(`rescue-delivery-${name}-ready.png`);
        if (reducedMotion) {
          await page.keyboard.down("e");
          await page.clock.runFor(32);
          await page.keyboard.up("e");
        } else {
          const box = await button.boundingBox();
          assert.ok(box, "Use has a touch target");
          await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
        }
        await page.clock.runFor(92);
        const receipt = page.locator('.ada-conversation[data-quest="job"]:visible');
        assert.equal(await receipt.count(), 0, "The receipt waits for the craft effect");
        await ctx.pageShot(`rescue-delivery-${name}-effect.png`);
        await page.clock.runFor(950);
        await receipt.waitFor({ state: "visible" });
        assert.equal(
          await receipt.locator(".ada-conversation-line").textContent(),
          "You brought the seed pod back! We can get planting.",
        );
        assert.equal(
          await receipt.locator(".ada-conversation-name").textContent(),
          handoff.contact.name,
        );
        assert.equal(
          await receipt.locator(".ada-conversation-reward").textContent(),
          `+${handoff.reward.amount} Stardust`,
        );
        assert.equal(await receipt.locator(".ada-conversation-quest-icon").count(), 1);
        assert.equal(
          await receipt.evaluate((box) => getComputedStyle(box).outlineColor),
          "rgb(254, 174, 52)",
        );
        await page.locator('.ada-use[data-use="dock"]').waitFor({ state: "visible" });
        await ctx.pageShot(`rescue-delivery-${name}-receipt.png`);
      },
    );
  }

  // A story page with its choices, Sunflower's home resolution, resized while it shows on a paused
  // clock, so no frame draws between the resize and the shot: opened at 1280x720 and resized to
  // 720x360, then the reverse, each after a fresh open at the size it reaches. The resized text
  // column must match the fresh one's width.
  const STORY_VIEWS = [
    { height: 720, width: 1280 },
    { height: 360, width: 720 },
  ];
  const viewName = ({ height, width }) => `${width}x${height}`;
  function storyResizeModel() {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    model.startGalaxy(1);
    Object.assign(model.state.progress[1], {
      discoveries: 3,
      holodisk: true,
      introduced: true,
      known: ["growers", "workshop", "salvagers"],
      opened: true,
      questComplete: true,
      questItem: null,
      resolved: false,
      stage: 4,
    });
    model.returnHome();
    assert.equal(model.storyView?.page.id, "resolution", "The fixture opens on the resolution");
    return model;
  }
  async function storyResize() {
    // The save holds the showing story as its pending story, which the live state keeps apart.
    const serialized = storyResizeModel().save();
    assert.equal(restoreSave(serialized).pendingStory?.cursor.current.page, "resolution");
    ctx.fixtureFile("story-resize", scope, serialized);
    const copy = ".ada-story:not([hidden]) .ada-story-panel:not([hidden]) .ada-story-copy";
    const openStory = async (viewport) => {
      const page = await ctx.openHome(serialized, { viewport });
      await page.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      await page.locator('[data-action="story-choice"]').first().waitFor();
      await page.waitForTimeout(500);
      await pauseClock(page);
      return page;
    };
    const copyWidth = (page) =>
      page.locator(copy).evaluate((node) => node.getBoundingClientRect().width);
    await inTurn(
      STORY_VIEWS.map((from, index) => [from, STORY_VIEWS[1 - index]]),
      async ([from, to]) => {
        const fresh = await openStory(to);
        const expected = await copyWidth(fresh);
        await ctx.pageShot(`story-resize-fresh-${viewName(to)}.png`);
        const page = await openStory(from);
        await page.setViewportSize(to);
        await page.waitForTimeout(250);
        await ctx.pageShot(`story-resize-${viewName(from)}-to-${viewName(to)}.png`);
        const width = await copyWidth(page);
        assert.ok(expected > 0, `A fresh story page at ${viewName(to)} has a text column`);
        assert.ok(
          Math.abs(width - expected) <= 1,
          `The text column resized to ${viewName(to)} is ${width} px wide, fresh ${expected} px`,
        );
      },
    );
  }

  // Asteroid density at game scale: the rocks the flight generates around one open point in each
  // galaxy, away from the launch, in route order, held still with the encounters removed.
  async function asteroidDensity() {
    const point = { x: 6000, y: 3500 };
    const views = [...ALL]
      .sort((a, b) => ROUTE_POSITION[a] - ROUTE_POSITION[b])
      .map((galaxy) => ({ galaxy, position: ROUTE_POSITION[galaxy] }));
    await inTurn(views, async ({ galaxy, position }) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      flight.player = { ...point };
      populateFlight(CONTENT, model.state.progress[galaxy], flight);
      withoutEnemies(flight);
      await still(`asteroid-density-${position}-${GALAXY_ID[galaxy]}`, model);
    });
  }

  // Each galaxy's open field at the asteroid-density point, then a close-up with the largest
  // clump generated there drawn just above Ada, where no rock overlaps her. `points` fixes the close-up points instead,
  // so another revision can be captured at the same places.
  async function asteroidClumps(points = {}) {
    const point = { x: 6000, y: 3500 };
    const views = [...ALL]
      .sort((a, b) => ROUTE_POSITION[a] - ROUTE_POSITION[b])
      .map((galaxy) => ({ galaxy, position: ROUTE_POSITION[galaxy] }));
    await inTurn(views, async ({ galaxy, position }) => {
      const name = `asteroid-clumps-${position}-${GALAXY_ID[galaxy]}`;
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      flight.player = { ...point };
      populateFlight(CONTENT, model.state.progress[galaxy], flight);
      withoutEnemies(flight);
      await still(`${name}-open`, model);
      let centre = points[galaxy];
      if (!centre) {
        const clumps = new Map();
        for (const rock of flight.objects) {
          const [kind, chunk] = rock.id.split(":");
          if (rock.kind === "rock" && kind === "rock-clump") {
            clumps.set(chunk, [...(clumps.get(chunk) ?? []), rock]);
          }
        }
        const largest = [...clumps.values()].sort((a, b) => b.length - a.length)[0];
        assert.ok(largest, `Galaxy ${galaxy} generates a clump near the open point`);
        centre = {
          x: largest.reduce((sum, rock) => sum + rock.x, 0) / largest.length,
          y: largest.reduce((sum, rock) => sum + rock.y, 0) / largest.length,
        };
      }
      // Ada sits below the clump, at the nearest spot where no rock overlaps her.
      const room = CONTENT.tuning.flight.shipRadius + 20;
      const spot = [120, 160, 200, 240, 280, 320]
        .flatMap((distance) =>
          [0, 0.4, -0.4, 0.8, -0.8].map((turn) => ({
            x: distance * Math.sin(turn),
            y: -distance * Math.cos(turn),
          })),
        )
        .find((screen) => {
          const offset = toWorld(screen);
          const at = { x: centre.x - offset.x, y: centre.y - offset.y };
          return flight.objects.every(
            (object) =>
              (object.kind !== "rock" && object.kind !== "debris") ||
              Math.hypot(object.x - at.x, object.y - at.y) >= object.radius + room,
          );
        });
      assert.ok(spot, `Galaxy ${galaxy} leaves room for Ada below its largest clump`);
      beside(flight, centre, spot);
      await still(`${name}-close`, model);
    });
  }

  // The wide 1280x720 view and the 720x360 play view.
  const FOOTER_VIEWPORTS = [
    { height: 720, width: 1280 },
    { height: 360, width: 720 },
  ];
  // A canonical Sunflower save at viewport: the start screen, or with flight the running flight.
  async function openView(shot, viewport, flight, model = flightModel(1)) {
    const serialized = canonical(model, shot);
    if (!flight) {
      return ctx.openHome(serialized, { viewport });
    }
    await ctx.openFixture(serialized, { live: true, viewport });
    const page = ctx.page();
    await page.clock.resume();
    return page;
  }
  const openFromMenu = (entry) => async (page) => {
    await page.locator('[data-ui-navigation="menu"]').click();
    await page
      .locator(`[data-dialog="pause"][data-navigation="menu"] [data-action="${entry}"]`)
      .click();
  };
  // Two delivery jobs from Sunflower's nearest station beside the story quest.
  function questJobs(slots) {
    const model = flightModel(1);
    const [issuer, target] = worldStationsNear(
      flightStationContext(model.state.flight),
      ECONOMY,
      1,
      40000,
      { x: 0, y: 0 },
    ).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    model.state.progress[1].stations = [issuer.id];
    model.state.tasks = Object.fromEntries(
      slots.map((slot) => [
        slot,
        {
          id: `job:capture-${slot}`,
          item: "a crate of seedling trays",
          kind: "job",
          reward: 20,
          rewardIsFinal: true,
          station: issuer.id,
          target: { id: target.id, x: target.x, y: target.y },
          type: "delivery",
        },
      ]),
    );
    return model;
  }
  const twoJobs = () => questJobs([1, 2]);
  const pagedQuests = () => questJobs([1, 2, 3, 4]);
  // Docked at Sunflower's nearest station holding one of its delivery jobs: Drop asks first.
  function dropJob() {
    const model = stationModel(1);
    const [station, target] = worldStationsNear(
      flightStationContext(model.state.flight),
      ECONOMY,
      1,
      40000,
      { x: 0, y: 0 },
    ).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    model.state.docked = station.id;
    model.state.progress[1].stations = [station.id];
    model.state.tasks = {
      1: {
        id: "job:capture-drop",
        item: "a crate of seedling trays",
        kind: "job",
        reward: 20,
        rewardIsFinal: true,
        station: station.id,
        target: { id: target.id, x: target.x, y: target.y },
        type: "delivery",
      },
    };
    return model;
  }
  async function openDrop(page) {
    await page.locator('[data-action="open-jobs"]').click();
    await page.locator('[data-job*="capture-drop"]').click();
  }
  // A job's detail from the Quests list: Track and Back.
  async function openQuestDetail(page) {
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-quests"]').click();
    await page.locator('[data-quest-id]:not([data-quest-id^="story"])').first().click();
  }
  // Ada-0390 Achievements at 1280x720, 720x360 and on the notched phone: the card with its rows
  // fitted to the body the Kit card leaves, and the figures behind them in logical px: the
  // content rect after the Kit's inward rounding, the card, the body and the rows.
  async function achievementsInsets() {
    await inTurn(
      [
        // Three full rows fit once the summary shares the footer.
        { insets: false, rows: "3", viewport: { height: 720, width: 1280 } },
        { insets: false, rows: "3", viewport: { height: 360, width: 720 } },
        { ...NOTCH_INSET_VIEW, rows: "3" },
      ],
      async ({ insets, rows, viewport }) => {
        const shot = `ada-0390-achievements-insets-${sizeName(insets, viewport)}`;
        const page = await openView(shot, viewport, false);
        if (insets) {
          await pauseClock(page);
          await ctx.phoneInsets();
          await page.clock.resume();
        }
        await openFromMenu("pause-achievements")(page);
        const card = page.locator('[data-dialog="achievements"]');
        await card.waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}.png`);
        const figures = await card.evaluate((node) => {
          const modal = node.closest(".ada-modal");
          const unit = parseFloat(getComputedStyle(modal).getPropertyValue("--ada-unit")) || 1;
          const style = getComputedStyle(modal);
          const px = (value) => parseFloat(value) || 0;
          const top = Math.ceil(px(style.paddingTop) / unit);
          const bottom = Math.floor((modal.clientHeight - px(style.paddingBottom)) / unit);
          const left = Math.ceil(px(style.paddingLeft) / unit);
          const right = Math.floor((modal.clientWidth - px(style.paddingRight)) / unit);
          const box = (element) => {
            const rect = element.getBoundingClientRect();
            const origin = modal.getBoundingClientRect();
            return {
              height: rect.height / unit,
              width: rect.width / unit,
              x: (rect.x - origin.x) / unit,
              y: (rect.y - origin.y) / unit,
            };
          };
          const body = node.querySelector(".ui-modal-body");
          const rows = getComputedStyle(
            node.querySelector(".ada-achievement-list") ?? node,
          ).getPropertyValue("--ada-achievement-rows");
          return {
            clientHeight: modal.clientHeight,
            padding: [style.paddingTop, style.paddingBottom],
            available: {
              height: (modal.clientHeight - px(style.paddingTop) - px(style.paddingBottom)) / unit,
              width: (modal.clientWidth - px(style.paddingLeft) - px(style.paddingRight)) / unit,
            },
            body: box(body),
            bodyScrolls: body.scrollHeight > body.clientHeight,
            card: box(node),
            content: { height: bottom - top, width: right - left, x: left, y: top },
            rows: rows.trim(),
            unit,
          };
        });
        ctx.fixtureFile(
          shot,
          "Achievements Kit card figures in logical px",
          JSON.stringify(figures),
        );
        assert.equal(
          figures.bodyScrolls,
          false,
          `${shot}: the list fits: ${JSON.stringify(figures)}`,
        );
        assert.equal(figures.rows, rows, `${shot}: the rows: ${JSON.stringify(figures)}`);
      },
    );
  }
  // Screen action rows on the notched phone, idle and with keyboard focus on a button. Each step
  // saves every shown action row's buttons in focus order, with their faces in logical px from
  // the view's corner.
  const SCREEN_VIEWS = [NOTCH_INSET_VIEW];
  const SCREEN_ROWS = [
    ".ada-dialogue-controls",
    ".ada-map-navigation",
    ".ada-map-place-actions",
    ".ada-route-flight-actions",
    ".ada-story-controls",
    // The Cheats card's body content: its two columns.
    ".ada-cheats-card > .ui-modal-body > .ui-modal-content > *",
  ];
  function screenRows(page, rows = SCREEN_ROWS) {
    return page.evaluate((selectors) => {
      const app = document.querySelector("#app");
      const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
      const shown = (node) => !node.closest("[hidden]") && node.getClientRects().length > 0;
      return Object.fromEntries(
        selectors.flatMap((selector) => {
          const row = [...document.querySelectorAll(selector)].find(shown);
          if (!row) {
            return [];
          }
          const buttons = [...row.querySelectorAll("button")].filter(shown).map((button) => {
            const rect = button.getBoundingClientRect();
            return {
              action: button.dataset.action ?? button.textContent.trim(),
              height: rect.height / unit,
              left: rect.left / unit,
              top: rect.top / unit,
              width: rect.width / unit,
            };
          });
          return [[selector, buttons]];
        }),
      );
    }, rows);
  }
  async function screenViews(set, steps, views = SCREEN_VIEWS, rows = SCREEN_ROWS) {
    const figures = {};
    await inTurn(views, async ({ insets, viewport }) => {
      const size = sizeName(insets, viewport);
      const { home = false, model, steps: list } = steps();
      // A first launch opens on the start screen, with no save.
      const page = home
        ? await ctx.openHome(null, { viewport })
        : await openView(`${set}-${size}`, viewport, true, model);
      if (home) {
        await page.locator('[data-action="start"]').waitFor();
      }
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      await inTurn(list, async ({ focus, name, open, press }) => {
        await open(page);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(400);
        const shot = `${set}-${name}-${size}`;
        await ctx.pageShot(`${shot}.png`);
        figures[shot] = await screenRows(page, rows);
        if (focus) {
          await page.keyboard.press("Shift");
          await page.locator(`${focus} >> visible=true`).first().focus();
          await page.waitForTimeout(200);
          await ctx.pageShot(`${shot}-focus.png`);
          await page.mouse.move(0, 0);
        }
        if (press) {
          const box = await page.locator(`${press} >> visible=true`).first().boundingBox();
          assert.ok(box, `${shot} shows its pressed action`);
          await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
          await page.mouse.down();
          await page.waitForTimeout(120);
          await ctx.pageShot(`${shot}-pressed.png`, undefined, await page.screenshot());
          // Leaving before the release cancels the activation.
          await page.mouse.move(0, 0);
          await page.mouse.up();
          await page.waitForTimeout(150);
        }
      });
    });
    ctx.fixtureFile(
      set,
      "Shown action rows' buttons in focus order, in logical px from the view's corner",
      JSON.stringify(figures),
    );
  }
  // Docked at Cartwheel's hub with its introduction due in Talk: the welcome's greeting with its
  // lone Next, then Talk's first page and the page after it, Previous and Next.
  const stationSteps = () => {
    const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    hub.state.progress[2].opened = true;
    hub.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, hub);
    hub.state.economy.stardust = 2000;
    hub.state.flight.dangerFor = 0;
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
    const next = '[data-station] .ada-dialogue-panel button[data-ui-button-role="primary"]';
    return {
      model: hub,
      steps: [
        {
          focus: next,
          name: "welcome",
          open: (page) =>
            page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor(),
        },
        {
          focus: next,
          name: "talk",
          open: (page) =>
            page.locator('[data-station] [data-action="open-talk"] >> visible=true').click(),
        },
        {
          focus:
            '[data-station] .ada-dialogue-controls button:not([data-ui-button-role="primary"])',
          name: "talk-second",
          open: (page) => page.locator(`${next} >> visible=true`).first().click(),
        },
      ],
    };
  };
  // Station Talk's columns and rows (art/layout.md "Talk content", "Talk columns" and "Talk
  // rows"): Cartwheel hub's introduction and docking approach and Wick's arrival and owning-up
  // exchanges at an Andromeda settlers' station, each docked with the exchange due, at 720x360
  // (station-talk-720x360) or on the notched phone (station-talk-874x402-notch). Each exchange is
  // taken on its first line, which offers its topic list, on that list again after its first
  // topic's answer, and on the finished list with its next step. station-talk-<view>.json records, per shot in
  // logical px, the panel's computed fill and outline, its edges and its
  // speaker tab's, portrait's and words' from the body's content box, every choice and paging face,
  // each choice label's line count, the choice column and its widest face, and every box in the
  // page that scrolls. The set fails if the panel draws a fill or outline or leaves the body's
  // content box, a choice wraps, the choice column is not its widest face or the paging row,
  // whichever is wider, rounded up to a whole unit and capped at half the columns' room past the
  // column gap (dialogueChoiceWidth), the paging faces sit other than 2 x
  // SPACING.gap below the last choice face and inside the column, a page offers more than two
  // choices beside Previous or Next or three without, or anything in the page scrolls.
  const STATION_TALK_VIEWS = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
  /** Galaxy 5 docked at its settlers' station nearest Ada with Wick's `topic` exchange due. */
  function andromedaTalkModel(topic) {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(model.state, { prologueSeen: true, started: true, unlocked: ALL });
    for (const progress of Object.values(model.state.progress)) {
      progress.opened = true;
    }
    model.startGalaxy(5);
    model.state.dialogue = null;
    const flight = model.state.flight;
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const visit = (id) => {
      const target = flight.objects.find((object) => object.id === id) ?? flight.world.notables[id];
      assert.ok(target, `Andromeda has ${id}`);
      flight.player = { x: target.x, y: target.y };
      flight.velocity = { x: 0, y: 0 };
      model.step(0.001, idle);
    };
    const station = worldNearestSettlerStation(
      flightStationContext(flight),
      ECONOMY,
      flight.player,
    );
    ensureStation(CONTENT, station.id, flight);
    visit(station.id);
    model.interact();
    if (topic === "ownsUp") {
      const arrival = model.stationTalk?.panel;
      assert.equal(arrival?.context, "andromeda:arrival", "Wick's arrival is due first");
      model.chooseStationTalk(arrival, "continue");
      model.undock();
      visit("pip");
      model.interact();
      assert.equal(model.state.dialogue?.context, "andromeda:confession", "Pip confesses");
      model.choose("continue");
      visit(model.state.progress[5].andromeda.station);
      model.interact();
    }
    assert.equal(model.stationTalk?.panel?.context, `andromeda:${topic}`, `${topic} is due`);
    return model;
  }
  /** Cartwheel's hub, its introduction heard, docked with the docking scene's approach due. */
  function approachTalkModel() {
    const { model } = stationSteps();
    const intro = model.stationTalk?.panel;
    assert.equal(intro?.context, "hub", "The hub introduction is due first");
    model.chooseStationTalk(intro, "continue");
    model.undock();
    const flight = model.state.flight;
    flight.storyScene = { at: flight.time, id: "docking", lineDue: true };
    flight.time += CARTWHEEL_STORY_SHIPS.scenes.docking.duration;
    flight.dangerFor = 0;
    model.step(0.001, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(model.state.docked, "hub", "Ada docks at the hub for the docking scene");
    assert.equal(model.stationTalk?.panel?.context, "approach", "The approach exchange is due");
    return model;
  }
  const STATION_TALK_EXCHANGES = [
    { model: () => stationSteps().model, name: "hub" },
    { model: approachTalkModel, name: "approach" },
    { model: () => andromedaTalkModel("arrival"), name: "arrival" },
    { model: () => andromedaTalkModel("ownsUp"), name: "ownsUp" },
  ];
  async function stationTalk({ insets, viewport }) {
    const figures = {};
    const size = sizeName(insets, viewport);
    await inTurn(STATION_TALK_EXCHANGES, async ({ model, name }) => {
      const exchange = `station-talk-${name}-${size}`;
      const page = await openView(exchange, viewport, true, model());
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      await page.locator('[data-station] [data-action="open-talk"] >> visible=true').click();
      const panel = page.locator("[data-station] .ada-station-talk >> visible=true");
      const card = page.locator("[data-station] .ada-station-page >> visible=true");
      const next = panel.locator('[data-dialogue-edge="end"] button >> visible=true');
      // Next through the answer until its topic list returns in its place.
      const readAnswer = async (left) => {
        if ((await next.count()) === 0) {
          return;
        }
        assert.ok(left > 0, `${name}'s first topic returns to its list within six pages`);
        await next.click();
        await page.waitForTimeout(150);
        await readAnswer(left - 1);
      };
      const readStory = async (left) => {
        if ((await panel.locator(".ada-leave >> visible=true").count()) > 0) {
          return;
        }
        assert.ok(left > 0, `${name}'s story option returns to its list within eight pages`);
        const onward = (await next.count()) > 0 ? next : panel.locator(".ada-story-route").first();
        await onward.click();
        await page.waitForTimeout(150);
        await readStory(left - 1);
      };
      await inTurn(["topics", "return", "done"], async (step) => {
        if (step === "topics") {
          assert.equal(await next.count(), 0, `${name}'s first line offers its topics, not Next`);
        } else if (step === "return") {
          await panel.locator(".ui-dialogue-choice-stack button >> visible=true").first().click();
          await readAnswer(6);
        } else {
          // Through the story option to its end, where the list shows the next step.
          await panel.locator(".ada-story-route >> visible=true").first().click();
          await readStory(8);
        }
        assert.equal(
          await panel.locator('[data-dialogue-edge="start"] button >> visible=true').count(),
          0,
          `${name}'s ${step} topic list shows no Previous`,
        );
        await page.mouse.move(0, 0);
        await page.waitForTimeout(400);
        const shot = `${exchange}-${step}`;
        await ctx.pageShot(`${shot}.png`);
        figures[shot] = {
          ...(await stationTalkGeometry(panel)),
          image: `${shot}.png`,
          scrolls: await overflowing(card),
        };
      });
    });
    save(`station-talk-${size}.json`, figures);
    for (const [shot, view] of Object.entries(figures)) {
      const detail = `${shot}: ${JSON.stringify(view)}`;
      assert.ok(view.fill === "rgba(0, 0, 0, 0)", `Talk draws no task fill: ${detail}`);
      assert.ok(view.outline === "none" || view.outline === "0px", `No task outline: ${detail}`);
      for (const [edge, offset] of Object.entries(view.panelFromContent)) {
        assert.ok(Math.abs(offset) <= 0.5, `The panel's ${edge} edge is the body's: ${detail}`);
      }
      assert.deepEqual(view.scrolls, [], `Nothing in the Talk page scrolls: ${detail}`);
      const paged = view.paging.length > 0;
      assert.ok(view.choices.length <= (paged ? 2 : 3), `Talk rows: ${detail}`);
      for (const choice of view.choices) {
        assert.equal(choice.lines, 1, `A choice keeps one line: ${detail}`);
      }
      if (view.choices.length) {
        const pagingWidth = view.paging.length
          ? view.paging.reduce((sum, face) => sum + face.width, 0) + 16 * (view.paging.length - 1)
          : 0;
        const expected = dialogueChoiceWidth(
          Math.floor(view.room + 1e-3),
          Math.ceil(Math.max(view.widestChoice, pagingWidth) - 1e-3),
        );
        assert.ok(
          Math.abs(view.column.width - expected) <= 0.5,
          `The choice column is its widest action in whole units, within its cap: ${detail}`,
        );
        const last = view.choices.at(-1);
        for (const face of view.paging) {
          assert.ok(
            Math.abs(face.top - last.bottom - 2 * SPACING.gap) <= 0.5,
            `Paging sits SPACING.gap below the choices' padding: ${detail}`,
          );
          assert.ok(
            face.left >= view.column.left - 0.5 && face.right <= view.column.right + 0.5,
            `Paging sits in the choice column: ${detail}`,
          );
        }
      }
    }
  }
  /** Station Talk's panel, faces and columns in logical px from the view's corner. */
  function stationTalkGeometry(panel) {
    return panel.evaluate((node) => {
      const app = document.querySelector("#app");
      const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
      const shown = (element) =>
        !element.closest("[hidden]") && element.getClientRects().length > 0;
      const box = (element) => {
        const { bottom, height, left, right, top, width } = element.getBoundingClientRect();
        return {
          bottom: bottom / unit,
          height: height / unit,
          left: left / unit,
          right: right / unit,
          top: top / unit,
          width: width / unit,
        };
      };
      const contentElement = node.closest(".ui-modal-content");
      const contentStyle = getComputedStyle(contentElement);
      const outer = box(contentElement);
      const content = {
        bottom: outer.bottom - parseFloat(contentStyle.paddingBottom) / unit,
        left: outer.left + parseFloat(contentStyle.paddingLeft) / unit,
        right: outer.right - parseFloat(contentStyle.paddingRight) / unit,
        top: outer.top + parseFloat(contentStyle.paddingTop) / unit,
      };
      const fromContent = (element) => {
        if (!element || !shown(element)) {
          return null;
        }
        const rect = box(element);
        return {
          bottom: content.bottom - rect.bottom,
          left: rect.left - content.left,
          right: content.right - rect.right,
          top: rect.top - content.top,
        };
      };
      // A label's lines: its text's distinct line boxes.
      const lines = (element) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        return new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size;
      };
      const column = node.querySelector(".ada-story-choices");
      const choices = shown(column)
        ? [...column.querySelectorAll(".ui-dialogue-choice-stack .ada-footer-face")]
            .filter(shown)
            .map((face) => ({
              ...box(face),
              label: face.textContent.trim(),
              lines: lines(face.querySelector(".ui-control-label") ?? face),
            }))
        : [];
      const paging = [...node.querySelectorAll(".ada-dialogue-controls .ada-footer-face")]
        .filter(shown)
        .map((face) => ({ ...box(face), label: face.textContent.trim() }));
      const style = getComputedStyle(node);
      return {
        choices,
        column: shown(column) ? box(column) : null,
        fill: style.backgroundColor,
        outline: style.outlineStyle === "none" ? "none" : style.outlineWidth,
        paging,
        panelFromContent: fromContent(node),
        portraitFromContent: fromContent(node.querySelector(".ada-story-frame")),
        room: box(node.querySelector(".ui-dialogue-panel")).width,
        tabFromContent: fromContent(node.querySelector(".ada-story-tab")),
        title: node.closest(".ada-station-page")?.querySelector("h2")?.textContent.trim() ?? null,
        unit,
        widestChoice: Math.max(0, ...choices.map(({ width }) => width)),
        wordsFromContent: fromContent(node.querySelector(".ada-story-paragraph")),
      };
    });
  }
  // A first launch's storybook: the first page's lone Next, the next page's Previous and Next,
  // the opening's choice page with its lone Previous, then in the prologue the first named
  // action, the boarding questions' topic list with its named exit, and the closing named action.
  const storySteps = () => {
    const panel =
      ".ada-story:not([hidden]) .ada-story-panel:not(.ada-dialogue-panel):not([hidden])";
    const next = `${panel} [data-action="story-next"]`;
    const previous = `${panel} [data-action="story-previous"]`;
    const choice = `${panel} [data-action="story-choice"]`;
    // Waits for the shown page and returns its way on: its primary, or on a choice page, which
    // has none, its first choice. A topic list shows both and goes on by its primary.
    const onward = async (page) => {
      await page.locator(`${next}, ${choice} >> visible=true`).first().waitFor();
      const primary = page.locator(`${next} >> visible=true`);
      return (await primary.count()) > 0
        ? primary
        : page.locator(`${choice} >> visible=true`).first();
    };
    // Pages on until `reached` holds for the shown page, waiting out each transition, which
    // hides the panel while it plays. Galaxy one's opening offers its choices before Grandma's
    // farewell and the prologue.
    const advance = (reached) => {
      const step = async (page, left) => {
        await onward(page);
        await page.waitForTimeout(200);
        if (await reached(page)) {
          return;
        }
        assert.ok(left > 0, "The first launch reaches the captured page within 40 pages");
        await (await onward(page)).click();
        await step(page, left - 1);
      };
      return (page) => step(page, 40);
    };
    const named = (label) =>
      advance(async (page) => (await page.locator(next).textContent())?.trim() === label);
    return {
      home: true,
      steps: [
        {
          focus: next,
          name: "first",
          open: async (page) => {
            await page.locator('[data-action="start"]').click();
            await page.locator(`${next} >> visible=true`).waitFor();
            await waitForWarpEnd(page);
          },
        },
        {
          focus: previous,
          name: "second",
          open: async (page) => {
            await page.locator(`${next} >> visible=true`).click();
            await page.locator(`${previous} >> visible=true`).waitFor();
          },
        },
        {
          focus: previous,
          name: "choices",
          open: advance(
            async (page) => (await page.locator(`${choice} >> visible=true`).count()) > 0,
          ),
        },
        { focus: previous, name: "named-glow", open: named("Pick up the rock.") },
        {
          focus: next,
          name: "topic",
          open: advance(
            async (page) => (await page.locator(`${panel}[data-topic-page]`).count()) > 0,
          ),
        },
        { focus: next, name: "named-holodisk", open: named("Let's find your holodisk.") },
      ],
    };
  };
  // The Art policy views (ada-0659): the notched phone and 720x360.
  const ART_POLICY_VIEWS = [
    NOTCH_INSET_VIEW,
    { insets: false, viewport: { height: 360, width: 720 } },
  ];
  const ART_POLICY_ROWS = [...SCREEN_ROWS, ".ada-story-choices"];
  // A pressed story action: the first page's Next and the opening's first choice, held down on
  // the notched phone.
  const storyPress = () => {
    const story = storySteps();
    const panel =
      ".ada-story:not([hidden]) .ada-story-panel:not(.ada-dialogue-panel):not([hidden])";
    const presses = {
      choices: `${panel} [data-action="story-choice"]`,
      first: `${panel} [data-action="story-next"]`,
    };
    return {
      ...story,
      steps: story.steps
        .filter(({ name }) => name in presses)
        .map((step) => ({ ...step, focus: undefined, press: presses[step.name] })),
    };
  };
  const artPolicyStoryPress = () =>
    screenViews("ada-0659-story-press", storyPress, ART_POLICY_VIEWS.slice(0, 1), ART_POLICY_ROWS);
  // Clover's first greeting at Sunflower's growers in the Interaction card, on the notched phone
  // and at 720x360 (`growers-greeting-<view>.png`), then its topic list again after the first
  // topic's answer (`growers-greeting-<view>-return.png`) and after the story option, with the next step
  // (`growers-greeting-<view>-done.png`). The greeting's page offers the topic
  // list and its named exit in place of Next; the set fails if either list shows Next or Previous.
  async function growersGreeting() {
    await inTurn(ART_POLICY_VIEWS, async ({ insets, viewport }) => {
      const { model, reach } = sunflowerOutposts();
      reach("growers");
      model.interact();
      assert.equal(model.state.dialogue?.context, "grower", "Use at the growers opens Clover");
      const shot = `growers-greeting-${sizeName(insets, viewport)}`;
      await open(canonical(model, shot), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      const card = page.locator('[data-dialog="conversation"]');
      await card.waitFor({ state: "visible" });
      await page.locator('[data-dialog="conversation"][data-topic-page]').waitFor();
      assert.match(
        await card.locator(".ada-story-paragraph").first().textContent(),
        /^Oh, a visitor! Welcome! We grow food here/u,
        "The card opens on Clover's greeting",
      );
      const next = card.getByRole("button", { exact: true, name: CONTENT.labels.next });
      const previous = card.getByRole("button", { exact: true, name: CONTENT.labels.previous });
      const topicList = async (where) => {
        assert.equal(await next.count(), 0, `The ${where} offers its topics in place of Next`);
        assert.equal(await previous.count(), 0, `The ${where} shows no Previous`);
      };
      await topicList("greeting");
      await page.mouse.move(0, 0);
      await page.waitForTimeout(500);
      await ctx.pageShot(`${shot}.png`);
      await card.locator(".ada-story-choices button >> visible=true").first().click();
      const forward = card.getByRole("button", { name: /^(?:Next|Done)$/u });
      // Forward through the thread until its topic list returns in its place.
      const readAnswer = async (left) => {
        if ((await card.getAttribute("data-topic-page")) !== null) {
          return;
        }
        assert.ok(left > 0, "The first topic returns to its list within six pages");
        await forward.click();
        await page.waitForTimeout(150);
        await readAnswer(left - 1);
      };
      await readAnswer(6);
      await topicList("returned list");
      await page.mouse.move(0, 0);
      await page.waitForTimeout(500);
      await ctx.pageShot(`${shot}-return.png`);
      await card.locator(".ada-story-route >> visible=true").click();
      await readAnswer(6);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(500);
      await ctx.pageShot(`${shot}-done.png`);
      await card.locator(".ada-leave >> visible=true").click();
      await card.waitFor({ state: "hidden" });
    });
  }
  // A held supply run's Talk at Sunflower's workshop: Rivet's objective with Drop and Keep
  // activity, on the notched phone and at 720x360 (`activity-keep-<view>.png`).
  async function activityKeep() {
    // One held run, serialized for each view.
    const { model } = supplyModel({ x: -40, y: -10 }, "workshop");
    model.interact();
    model.choose("take");
    model.state.dialogue = null;
    model.interact();
    assert.equal(
      model.state.dialogue?.context,
      "activityActive:workshop",
      "Talk at the workshop shows the held supply run",
    );
    await inTurn(ART_POLICY_VIEWS, async ({ insets, viewport }) => {
      const shot = `activity-keep-${sizeName(insets, viewport)}`;
      await open(canonical(model, shot), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      const card = page.locator('[data-dialog="conversation"]');
      await card.waitFor({ state: "visible" });
      await card.getByRole("button", { exact: true, name: CONTENT.labels.activityKeep }).waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(500);
      await ctx.pageShot(`${shot}.png`);
    });
  }

  // Ada-0390 Station header: docked at Cartwheel's hub with six-digit Stardust and four-digit
  // ore in the hold, wider balances than play reaches without cheats, at 1280x720, 720x360 and on
  // the notched phone. Each welcome card's header holds the balances in its start slot and the
  // title centred clear of them. The set saves the figures in logical px and fails if the title
  // breaks inside a word or meets the balances.
  async function stationHeader() {
    await inTurn(
      [
        { insets: false, viewport: { height: 720, width: 1280 } },
        { insets: false, viewport: { height: 360, width: 720 } },
        NOTCH_INSET_VIEW,
      ],
      async ({ insets, viewport }) => {
        const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
        Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
        hub.state.progress[2].opened = true;
        hub.startGalaxy(2);
        visitCartwheelHubFixture(CONTENT, hub);
        hub.state.economy.stardust = 999999;
        hub.state.flight.cargo = 9999;
        hub.state.flight.dangerFor = 0;
        hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
        assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
        const shot = `ada-0390-station-header-${sizeName(insets, viewport)}`;
        const page = await openView(shot, viewport, true, hub);
        if (insets) {
          await pauseClock(page);
          await ctx.phoneInsets();
          await page.clock.resume();
        }
        const card = page.locator('[data-dialog="station"]');
        await card.waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}.png`);
        const figures = await card.evaluate((node) => {
          const unit =
            parseFloat(getComputedStyle(node).getPropertyValue("--ada-unit")) ||
            parseFloat(
              getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
            ) ||
            1;
          const box = (element) => {
            const rect = element.getBoundingClientRect();
            const origin = node.getBoundingClientRect();
            return {
              height: rect.height / unit,
              width: rect.width / unit,
              x: (rect.x - origin.x) / unit,
              y: (rect.y - origin.y) / unit,
            };
          };
          const title = node.querySelector(".ui-modal-title");
          const start = node.querySelector(".ui-modal-start");
          // Each line's text, read from the characters' boxes: a line that ends between two
          // letters breaks inside a word.
          const text = title.firstChild;
          const range = document.createRange();
          const lines = [];
          let top = null;
          for (let index = 0; index < text.length; index += 1) {
            range.setStart(text, index);
            range.setEnd(text, index + 1);
            const rect = range.getBoundingClientRect();
            if (rect.width === 0) {
              continue;
            }
            if (top === null || rect.top > top + 1) {
              lines.push({ end: index, start: index });
              top = rect.top;
            }
            lines.at(-1).end = index + 1;
          }
          const words = text.data;
          const midWord = lines
            .slice(1)
            .some(({ start: at }) => /\S/u.test(words[at - 1] ?? " ") && /\S/u.test(words[at]));
          return {
            balances: node.querySelector(".ada-station-balances").textContent,
            card: box(node),
            lines: lines.map(({ end, start: at }) => words.slice(at, end).trim()),
            fullTitle: words,
            lineHeight: parseFloat(getComputedStyle(title).lineHeight) / unit,
            overflow: title.dataset.titleOverflow,
            midWord,
            start: box(start),
            title: box(title),
            unit,
          };
        });
        ctx.fixtureFile(shot, "Station header figures in logical px", JSON.stringify(figures));
        const detail = `${shot}: ${JSON.stringify(figures)}`;
        assert.equal(figures.overflow, undefined, `Unfit Station title: ${detail}`);
        assert.ok(figures.title.height <= 2 * figures.lineHeight + 0.5, detail);
        assert.equal(
          await page.getByRole("dialog", { exact: true, name: figures.fullTitle }).count(),
          1,
          `Full Station dialog name: ${detail}`,
        );
        assert.equal(figures.midWord, false, `The title breaks only between words: ${detail}`);
        assert.ok(
          figures.start.x + figures.start.width <= figures.title.x,
          `The title starts clear of the balances: ${detail}`,
        );
        assert.ok(
          Math.abs(figures.title.x + figures.title.width / 2 - figures.card.width / 2) <= 0.5,
          `The title is centred on the card: ${detail}`,
        );
      },
    );
  }

  /**
   * The drawn gaps around a shown Kit card's footer buttons, in logical px, read from the
   * screenshot's device pixels at the page's ratio. A column between the first two buttons, or
   * beside a sole button, gives the card face's colour, the first drawn row above the footer (a
   * separator, or the body's content) and the card frame's first row below it. Down each button's
   * centre column, `above` counts the face rows from that drawn row to the button's top and
   * `below` from the button's bottom to the frame.
   */
  async function footerGaps(page, card) {
    const boxes = await card.evaluate((node) => {
      const shown = (element) =>
        element.getClientRects().length > 0 && !element.closest("[hidden]");
      const rect = (element) => {
        const { bottom, left, right, top } = element.getBoundingClientRect();
        return { bottom, left, right, top };
      };
      const app = document.querySelector("#app");
      const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
      const buttons = [...node.querySelectorAll(".ui-modal-footer button")].filter(shown);
      return {
        buttons: buttons.map((button) => ({
          action: button.dataset.action,
          current: button.getAttribute("aria-current") === "page",
          ...rect(button),
        })),
        card: rect(node),
        footer: rect(node.querySelector(".ui-modal-footer")),
        unit,
      };
    });
    assert.ok(boxes.buttons.length > 0, "The footer shows a button");
    const top = Math.floor(boxes.footer.top - 40 * boxes.unit);
    const clip = {
      height: Math.ceil(boxes.card.bottom + 2) - top,
      width: Math.ceil(boxes.card.right) - Math.floor(boxes.card.left),
      x: Math.floor(boxes.card.left),
      y: top,
    };
    const { data, height, width } = decodePng(await page.screenshot({ clip }));
    // Device px per CSS px: rows and columns below are device px of the crop.
    const scale = width / clip.width;
    const at = (x, y) => data.slice((y * width + x) * 4, (y * width + x) * 4 + 3);
    const differs = (a, b) =>
      Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 24;
    const [first, second] = boxes.buttons;
    const middle = Math.round(((first.top + first.bottom) / 2 - clip.y) * scale);
    const reference = Math.round(
      ((second === undefined ? first.left - 6 * boxes.unit : (first.right + second.left) / 2) -
        clip.x) *
        scale,
    );
    const face = at(reference, middle);
    let drawn = middle;
    while (drawn > 0 && !differs(at(reference, drawn), face)) {
      drawn -= 1;
    }
    let edge = middle;
    while (edge < height - 1 && !differs(at(reference, edge), face)) {
      edge += 1;
    }
    // The current page's button has the card's own face, so its edges cannot be read.
    const readable = boxes.buttons.filter(({ current }) => !current);
    const rows = readable.map((button) => {
      const x = Math.round(((button.left + button.right) / 2 - clip.x) * scale);
      let buttonTop = drawn + 1;
      while (buttonTop < edge && !differs(at(x, buttonTop), face)) {
        buttonTop += 1;
      }
      let buttonBottom = edge - 1;
      while (buttonBottom > buttonTop && !differs(at(x, buttonBottom), face)) {
        buttonBottom -= 1;
      }
      return {
        above: buttonTop - drawn - 1,
        action: button.action,
        below: edge - buttonBottom - 1,
      };
    });
    const logical = (value) => Math.round((value / (boxes.unit * scale)) * 100) / 100;
    return {
      buttons: rows.map(({ above, action, below }) => ({
        above: logical(above),
        action,
        below: logical(below),
      })),
      unit: boxes.unit,
    };
  }

  // The Shop's Gear rows, each with whether it shows whole inside every box that clips it.
  const gearRows = (page) =>
    page.evaluate(() => {
      const section = document.querySelector('[data-shop-stock] [data-stock-group="gear"]');
      return [...section.querySelectorAll(".ada-shop-row")].map((row) => {
        const { bottom, top } = row.getBoundingClientRect();
        let clipBottom = Infinity;
        let clipTop = -Infinity;
        for (let node = row.parentElement; node; node = node.parentElement) {
          if (getComputedStyle(node).overflowY !== "visible") {
            const box = node.getBoundingClientRect();
            clipBottom = Math.min(clipBottom, box.top + node.clientTop + node.clientHeight);
            clipTop = Math.max(clipTop, box.top + node.clientTop);
          }
        }
        return {
          bottom,
          clipBottom,
          clipTop,
          item: row.dataset.item,
          top,
          visible: top >= clipTop - 0.5 && bottom <= clipBottom + 0.5,
        };
      });
    });

  // The boxes in a card's body, the body included, that scroll: their content outgrows them.
  const overflowing = (card) =>
    card.evaluate((node) =>
      [node.querySelector(".ui-modal-body"), ...node.querySelectorAll(".ui-modal-body *")]
        .filter(
          (box) =>
            /auto|scroll/u.test(getComputedStyle(box).overflowY) &&
            box.scrollHeight > box.clientHeight + 1,
        )
        .map((box) => `${box.className}: ${box.scrollHeight} in ${box.clientHeight}`),
    );

  // Station footer gaps: docked at Cartwheel's hub with the shop-rows stock, at 1280x720 and on
  // the notched phone. Each Station page (the welcome, Talk, Jobs,
  // Trade and Shop) is taken and its drawn gaps above and below each footer button are read
  // (footerGaps), with every box in its body that scrolls. The Ship card, a footer card without
  // a separator, is read the same way for comparison. The set saves the figures, then fails if a
  // Station page misses its separator or frame clearance, anything in its body scrolls, or the
  // Gear pane does not show its four rows whole.
  async function stationFooterGap() {
    const figures = {};
    await inTurn(
      [{ insets: false, viewport: { height: 720, width: 1280 } }, NOTCH_INSET_VIEW],
      async ({ insets, viewport }) => {
        const size = sizeName(insets, viewport);
        const shot = `station-footer-gap-${size}`;
        const page = await openView(shot, viewport, true, shopStockHub(2000));
        if (insets) {
          await pauseClock(page);
          await ctx.phoneInsets();
          await page.clock.resume();
        }
        const card = page.locator("[data-station] .ada-station-page >> visible=true");
        await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
        const pages = {};
        const measure = async (name) => {
          await page.mouse.move(0, 0);
          await page.waitForTimeout(300);
          await ctx.pageShot(`${shot}-${name}.png`);
          pages[name] = { ...(await footerGaps(page, card)), overflow: await overflowing(card) };
        };
        await measure("welcome");
        await inTurn(
          [
            ["talk", "open-talk"],
            ["jobs", "open-jobs"],
            ["exchange", "open-exchange"],
          ],
          async ([name, action]) => {
            await page.locator(`[data-station] [data-action="${action}"] >> visible=true`).click();
            await measure(name);
          },
        );
        await openStockedShop(page, shot);
        await measure("shop");
        const gear = await gearRows(page);
        await page.locator('[data-station] [data-action="undock"] >> visible=true').click();
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-ship"]').click();
        const ship = page.locator('[data-dialog="ship"]');
        await ship.waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}-ship.png`);
        const shipGaps = await footerGaps(page, ship);
        figures[size] = { gear, pages, ship: shipGaps };
      },
    );
    ctx.fixtureFile(
      "station-footer-gap",
      "Drawn Station footer gaps in logical px, scrolling body boxes and the Gear rows",
      JSON.stringify(figures),
    );
    const detail = JSON.stringify(figures);
    for (const [size, { gear, pages }] of Object.entries(figures)) {
      for (const [name, { buttons, overflow }] of Object.entries(pages)) {
        for (const { above, action, below } of buttons) {
          assert.ok(
            Math.abs(above - DIVIDER_CLEARANCE) <= 1 &&
              Math.abs(below - (STATION_FOOTER.bottom - CARD_CONTENT.frameBorder)) <= 1,
            `${size} ${name} ${action}: ${above} above and ${below} below: ${detail}`,
          );
        }
        assert.deepEqual(overflow, [], `${size} ${name}: nothing in the body scrolls`);
      }
      assert.equal(gear.length, 4, `${size}: the Gear pane holds four rows`);
      assert.deepEqual(
        gear.filter(({ visible }) => !visible).map(({ item }) => item),
        [],
        `${size}: every Gear row shows whole: ${detail}`,
      );
    }
  }

  // Station pages (art/layout.md "Station pages", "Job board row"): Cartwheel's hub with its
  // introduction due in Talk, before and after its galaxy's projects unlock, at `view`. Each
  // page the footer offers is taken, and its card, footer faces, body and board rows are saved
  // in logical px with every box that scrolls and every text line cut short. The set reports; it
  // does not compare the figures with Art's tables.
  async function stationPages(view) {
    const figures = {};
    const measure = (card) =>
      card.evaluate((node) => {
        const unit =
          parseFloat(
            getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
          ) || 1;
        const logical = (value) => Math.round((value / unit) * 100) / 100;
        const rect = (element) => {
          const box = element.getBoundingClientRect();
          return {
            height: logical(box.height),
            width: logical(box.width),
            x: logical(box.left),
            y: logical(box.top),
          };
        };
        const footer = node.querySelector(":scope > .ui-modal-footer");
        const faces = [...footer.querySelectorAll("button[data-action]")]
          .filter((button) => button.getClientRects().length > 0)
          .map((button) => ({ action: button.dataset.action, ...rect(button) }));
        const gaps = faces.slice(1).map((face, index) => {
          const previous = faces[index];
          return Math.round((face.x - previous.x - previous.width) * 100) / 100;
        });
        const sections = [...node.querySelectorAll(".ui-modal-content section")].filter(
          (section) => section.querySelector(".ada-shop-row") && section.getClientRects().length,
        );
        return {
          body: rect(node.querySelector(":scope > .ui-modal-body")),
          card: rect(node),
          footer: {
            ...rect(footer),
            faces,
            facesWidth: Math.round(faces.reduce((sum, face) => sum + face.width, 0) * 100) / 100,
            gaps,
          },
          panes: sections.map((section) => {
            const heading = section.querySelector("h3");
            const rows = [...section.querySelectorAll(".ada-shop-row")];
            const boxes = rows.map((row) => row.getBoundingClientRect());
            const headingBox = heading?.getBoundingClientRect();
            return {
              box: rect(section),
              cut: [...section.querySelectorAll(".ada-shop-name > span")]
                .filter((text) => text.scrollWidth > text.clientWidth + 1)
                .map((text) => text.textContent),
              heading: heading && {
                gap: logical(boxes[0] ? boxes[0].top - headingBox.bottom : 0),
                height: logical(headingBox.height),
                text: heading.textContent,
              },
              rowGaps: boxes.slice(1).map((box, index) => logical(box.top - boxes[index].bottom)),
              rowHeights: boxes.map((box) => logical(box.height)),
              text: [...section.querySelectorAll(".ada-shop-name")].map((name) =>
                logical(name.getBoundingClientRect().width),
              ),
            };
          }),
          scrolls: [
            node.querySelector(".ui-modal-body"),
            ...node.querySelectorAll(".ui-modal-body *"),
          ]
            .filter(
              (box) =>
                /auto|scroll/u.test(getComputedStyle(box).overflowY) &&
                box.scrollHeight > box.clientHeight + 1,
            )
            .map((box) => `${box.className}: ${box.scrollHeight} in ${box.clientHeight}`),
          title: node.querySelector(".ui-modal-title")?.textContent ?? "",
        };
      });
    await inTurn(["locked", "projects"], async (state) => {
      const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
      hub.state.progress[2].opened = true;
      hub.startGalaxy(2);
      visitCartwheelHubFixture(CONTENT, hub);
      hub.state.economy.stardust = 2000;
      hub.state.flight.dangerFor = 0;
      hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
      assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
      if (state === "projects") {
        Object.assign(hub.state.progress[hub.state.flight.galaxy], {
          holodisk: true,
          questComplete: true,
          resolved: true,
        });
      }
      const shot = `ada-0642-station-pages-${view.name}-${state}`;
      const page = await openView(shot, view.viewport, true, hub);
      if (view.insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      const card = page.locator("[data-station] .ada-station-page >> visible=true");
      await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
      const actions = await page
        .locator("[data-station] .ada-station-footer [data-action] >> visible=true")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.action));
      const pages = {};
      const take = async (name) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}-${name}.png`);
        pages[name] = await measure(card);
      };
      await take("welcome");
      await inTurn(
        actions.filter((action) => action.startsWith("open-")),
        async (action) => {
          await page.locator(`[data-station] [data-action="${action}"] >> visible=true`).click();
          await take(action.slice("open-".length));
        },
      );
      figures[state] = { actions, pages };
    });
    ctx.fixtureFile(
      `ada-0642-station-pages-${view.name}`,
      "Station pages' card, footer faces, body and board rows in logical px",
      JSON.stringify(figures),
    );
  }
  // The two layout verification views: the base view, and the notched phone with its insets.
  const STATION_PAGE_VIEWS = [
    { ...BASE_VIEW, insets: false },
    { ...NOTCH_VIEW, insets: true },
  ];

  // Two-action footers (art/layout.md "Modals" footer rule): exactly two visible actions without
  // a pager centre together as one pair, the secondary left and the primary right, BUTTON_GAP
  // apart. The Station pages keep their services at the left edge and Undock at the right. Each
  // footer at 1280x720 and on the notched phone, in normal and forced colours.
  const PAIR_VIEWS = [{ insets: false, viewport: { height: 720, width: 1280 } }, NOTCH_INSET_VIEW];
  /**
   * The shown footer holding the `primary` action: its shown faces in order, each in logical px
   * from the card's left and right edges, and the footer slot's own insets where it has one.
   */
  function footerFaces(page, primary) {
    return page.locator(`[data-action="${primary}"] >> visible=true`).evaluate((button) => {
      const app = document.querySelector("#app");
      const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
      const shown = (element) =>
        element.getClientRects().length > 0 && !element.closest("[hidden]");
      // A Kit card, or the Station confirmation, which carries its dialog name on the card.
      const card = button.closest(".ui-modal-card") ?? button.closest("[data-dialog]");
      const group = button.closest(".ui-action-group");
      const origin = card.getBoundingClientRect();
      const insets = (element) => {
        const rect = element.getBoundingClientRect();
        return {
          left: (rect.left - origin.left) / unit,
          right: (origin.right - rect.right) / unit,
          width: rect.width / unit,
        };
      };
      const slot = group.closest(".ui-modal-footer");
      const middle = [...group.children].find(
        (child) => child.classList.contains("ui-action-middle") && shown(child),
      );
      return {
        card: card.dataset.dialog ?? card.closest("[data-dialog]")?.dataset.dialog,
        ...(middle ? { middle: insets(middle) } : {}),
        faces: [...group.children]
          .filter((face) => face.classList.contains("ui-action") && shown(face))
          .map((face) => ({
            action: face.querySelector("button")?.dataset.action,
            primary: face.contains(button),
            ...insets(face),
          })),
        ...(slot ? { slot: insets(slot) } : {}),
        unit,
      };
    });
  }
  async function pairFooter(
    figures,
    name,
    { counted = false, edges = false, flight = false, model, open, paging, primary },
  ) {
    await inTurn(PAIR_VIEWS, async ({ insets, viewport }) => {
      const shot = `${name}-${sizeName(insets, viewport)}`;
      const page = await openView(shot, viewport, flight, model?.());
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      await open(page);
      await page.locator(`[data-action="${primary}"] >> visible=true`).waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      await ctx.pageShot(`${shot}.png`);
      figures[shot] = {
        counted,
        edges,
        ...(await footerFaces(page, primary)),
        ...(paging ? { paging: await pagingFaces(page, paging) } : {}),
      };
      await page.emulateMedia({ forcedColors: "active" });
      await page.waitForTimeout(150);
      await ctx.pageShot(`${shot}-forced.png`);
      await page.emulateMedia({ forcedColors: "none" });
    });
  }
  /** Saves the figures and fails unless each pair is centred, or each edges footer pinned. */
  function assertPairs(set, figures) {
    ctx.fixtureFile(
      set,
      "Footer faces in logical px from the card's edges",
      JSON.stringify(figures),
    );
    const detail = JSON.stringify(figures);
    for (const [shot, { counted, edges, faces, middle, slot, unit }] of Object.entries(figures)) {
      // The Kit's odd unit goes right of a centred pair, and each drawn edge snaps to a device
      // pixel, 1 / unit logical px.
      const slack = 1 + 1 / unit;
      if (counted) {
        // A counted pager centres on the full row; the primary keeps the right edge and any
        // other action the left.
        assert.ok(middle, `${shot}: the pager shows: ${detail}`);
        assert.ok(
          Math.abs(middle.left - middle.right) <= slack,
          `${shot}: ${middle.left} left and ${middle.right} right of the pager: ${detail}`,
        );
        for (const face of faces) {
          assert.ok(
            face.primary
              ? Math.abs(face.right - slot.right) <= slack
              : face.left >= slot.left - slack && face.left < middle.left,
            `${shot}: ${face.action} keeps its edge: ${detail}`,
          );
        }
        continue;
      }
      const last = faces.at(-1);
      assert.ok(last?.primary, `${shot}: the primary is rightmost: ${detail}`);
      if (edges) {
        assert.ok(faces.length >= 2, `${shot}: the footer shows its services: ${detail}`);
        assert.ok(
          Math.abs(faces[0].left - slot.left) <= slack &&
            Math.abs(last.right - slot.right) <= slack,
          `${shot}: the footer keeps its edges: ${detail}`,
        );
        continue;
      }
      assert.equal(faces.length, 2, `${shot}: two actions: ${detail}`);
      const [secondary, primary] = faces;
      const gap = primary.left - (secondary.left + secondary.width);
      assert.ok(
        Math.abs(gap - BUTTON_GAP) <= 1 / unit,
        `${shot}: ${gap} between the pair: ${detail}`,
      );
      assert.ok(
        Math.abs(secondary.left - primary.right) <= slack,
        `${shot}: ${secondary.left} left and ${primary.right} right of the pair: ${detail}`,
      );
    }
  }
  async function twoButtonCentre() {
    const figures = {};
    // The start screen of a saved game: Restart asks first, as do Reset this
    // galaxy and Exit on the same layout-tree card.
    await pairFooter(figures, "two-button-centre-restart", {
      open: (page) => page.locator('.ada-start [data-action="restart"]').click(),
      primary: "restart-confirm",
    });
    await pairFooter(figures, "two-button-centre-drop", {
      flight: true,
      model: dropJob,
      open: openDrop,
      primary: "drop-confirm",
    });
    await pairFooter(figures, "two-button-centre-quest", {
      flight: true,
      model: twoJobs,
      open: openQuestDetail,
      primary: "quest-back",
    });
    assertPairs("two-button-centre", figures);
  }
  // Docked at Cartwheel's hub: the welcome's services and Undock at the edges, on the keeper's
  // topic list and on the first topic's answer, then the Shop's purchase confirmation, Cancel and
  // Buy on Ada's action footer.
  async function twoButtonCentreStation() {
    const figures = {};
    await pairFooter(figures, "two-button-centre-station-welcome", {
      edges: true,
      flight: true,
      model: () => shopStockHub(2000),
      open: async () => {},
      primary: "undock",
    });
    // The answer pages with Previous and Next, each at its row's edge.
    await pairFooter(figures, "two-button-centre-station-topic", {
      edges: true,
      flight: true,
      model: () => shopStockHub(2000),
      open: async (page) => {
        await page
          .locator("[data-station] .ada-story-choices button >> visible=true")
          .first()
          .click();
        await page.locator("[data-station] .ada-dialogue-controls >> visible=true").waitFor();
      },
      paging: "[data-station] .ada-dialogue-controls",
      primary: "undock",
    });
    await pairFooter(figures, "two-button-centre-station-confirm", {
      flight: true,
      model: () => shopStockHub(2000),
      open: async (page) => {
        await openStockedShop(page, "two-button-centre-station-confirm");
        await page
          .locator(".ada-shop-row:has(.ada-price):not(:disabled) >> visible=true")
          .first()
          .click();
      },
      primary: "confirm-buy",
    });
    assertPairs("two-button-centre-station", figures);
    assertPaging(figures);
  }
  /**
   * The shown paging row matching `selector`: whether it holds plain paging (a storybook row's
   * linear pages, or any dialogue row), and each shown button in logical px from the row's left
   * and right edges.
   */
  function pagingFaces(page, selector) {
    return page.locator(`${selector} >> visible=true`).evaluate((row) => {
      const app = document.querySelector("#app");
      const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
      const origin = row.getBoundingClientRect();
      return {
        // A dialogue row is an action footer, each button on its own face.
        buttons: [...row.querySelectorAll(":scope > button, :scope > * > button")]
          .filter((button) => button.getClientRects().length > 0 && !button.hidden)
          .map((button) => {
            const rect = button.getBoundingClientRect();
            return {
              action: button.dataset.action,
              left: (rect.left - origin.left) / unit,
              next: button.getAttribute("data-ui-button-role") === "primary",
              right: (origin.right - rect.right) / unit,
            };
          }),
        linear:
          row.classList.contains("ada-dialogue-controls") ||
          row.classList.contains("ada-story-linear"),
        unit,
      };
    });
  }
  /**
   * Fails unless each paging row keeps Previous at its left edge and Next at its right, whether
   * one or both show (art/layout.md "Modals" footer rule). A storybook page's named action is not
   * a paging button, so only its Previous is held to the edge.
   */
  function assertPaging(figures) {
    const detail = JSON.stringify(figures);
    for (const [shot, { paging }] of Object.entries(figures)) {
      if (paging === undefined) {
        continue;
      }
      const { buttons, linear, unit } = paging;
      assert.ok(buttons.length > 0, `${shot}: the paging row shows a button: ${detail}`);
      for (const { left, next, right } of buttons) {
        if (!next) {
          assert.ok(left <= 1 / unit, `${shot}: Previous keeps the left edge: ${detail}`);
        } else if (linear) {
          assert.ok(right <= 1 / unit, `${shot}: Next keeps the right edge: ${detail}`);
        }
      }
    }
  }
  // A first launch's storybook: the opening's first page offers a lone Next, and the page after
  // it Previous and Next, at 1280x720 and on the notched phone, in normal and forced colours.
  async function twoButtonCentrePaging() {
    const figures = {};
    const panel = ".ada-story-panel:not(.ada-dialogue-panel):not([hidden])";
    await inTurn(PAIR_VIEWS, async ({ insets, viewport }) => {
      const size = sizeName(insets, viewport);
      const page = await ctx.openHome(null, { viewport });
      await page.locator('[data-action="start"]').waitFor();
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      await page.locator('[data-action="start"]').click();
      const next = page.locator(`${panel} [data-action="story-next"]`);
      await inTurn(["first", "second"], async (step) => {
        if (step === "first") {
          await next.waitFor();
        } else {
          await next.click();
          await page.locator(`${panel} [data-action="story-previous"]`).waitFor();
        }
        await page.mouse.move(0, 0);
        await page.waitForTimeout(1500);
        const shot = `two-button-centre-paging-story-${step}-${size}`;
        await ctx.pageShot(`${shot}.png`);
        figures[shot] = { paging: await pagingFaces(page, `${panel} .ada-story-controls`) };
        await page.emulateMedia({ forcedColors: "active" });
        await page.waitForTimeout(150);
        await ctx.pageShot(`${shot}-forced.png`);
        await page.emulateMedia({ forcedColors: "none" });
      });
    });
    ctx.fixtureFile(
      "two-button-centre-paging",
      "Paging buttons in logical px from their row's edges",
      JSON.stringify(figures),
    );
    // The counted pagers: Previous, the count and Next centred on the full footer, the primary
    // Close at its right edge.
    const pagers = {};
    await pairFooter(pagers, "two-button-centre-pager-achievements", {
      counted: true,
      open: openFromMenu("pause-achievements"),
      primary: "achievements-close-footer",
    });
    await pairFooter(pagers, "two-button-centre-pager-quests", {
      counted: true,
      flight: true,
      model: pagedQuests,
      open: async (page) => {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        await page.locator('[data-action="quest-next"]').waitFor();
      },
      primary: "quest-close",
    });
    assertPaging(figures);
    assertPairs("two-button-centre-pagers", pagers);
  }

  // The welcome and Talk at each galaxy's nearest seeded station and Cartwheel's hub, whose
  // titles run to two lines, at `viewport`, with the notched phone's insets when `insets`. Each
  // page is taken and read for anything in its body that scrolls; the set saves the figures and
  // fails if anything does. `station-welcome-fit` takes the notched phone,
  // `station-welcome-fit-1280` 1280x720, so each set stays within the run's limit.
  async function stationWelcomeFit(viewport, insets) {
    const size = sizeName(insets, viewport);
    const figures = {};
    // Docked at the galaxy's nearest seeded station that its flight places.
    const docked = (galaxy) => {
      const model = flightModel(galaxy);
      const { flight } = model.state;
      const station = stationsNear(ECONOMY, galaxy, 40000, { x: 0, y: 0 })
        .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
        .map(({ id }) => ensureStation(CONTENT, id, flight))
        .find(Boolean);
      assert.ok(station, `Galaxy ${galaxy} places a seeded station`);
      beside(flight, station, { x: -120, y: -20 });
      withoutEnemies(flight);
      flight.dangerFor = 0;
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
      assert.ok(model.state.docked, `Ada docks at galaxy ${galaxy}'s nearest station`);
      return model;
    };
    const hub = () => {
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
      model.state.progress[2].opened = true;
      model.startGalaxy(2);
      visitCartwheelHubFixture(CONTENT, model);
      model.state.flight.dangerFor = 0;
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
      assert.equal(model.state.docked, "hub", "The fixture docks at the hub");
      return model;
    };
    const stations = [
      ...[1, 2, 3, 4, 5, 6].map((galaxy) => [GALAXY_ID[galaxy], () => docked(galaxy)]),
      ["cartwheel-hub", hub],
    ];
    await inTurn(stations, async ([name, model]) => {
      const shot = `station-welcome-fit-${size}-${name}`;
      const page = await openView(shot, viewport, true, model());
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      const card = page.locator("[data-station] .ada-station-page >> visible=true");
      await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
      const read = async (view) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}-${view}.png`);
        return {
          overflow: await overflowing(card),
          title: await card.locator(".ui-modal-title").textContent(),
        };
      };
      figures[name] = { welcome: await read("welcome") };
      await page.locator('[data-station] [data-action="open-talk"] >> visible=true').click();
      figures[name].talk = await read("talk");
    });
    ctx.fixtureFile(
      `station-welcome-fit-${size}`,
      "Each station's title and the boxes that scroll in its welcome and Talk bodies",
      JSON.stringify(figures),
    );
    for (const [name, pages] of Object.entries(figures)) {
      for (const [view, { overflow }] of Object.entries(pages)) {
        assert.deepEqual(overflow, [], `${size} ${name} ${view}: nothing in the body scrolls`);
      }
    }
  }

  // Ada-0494 projects introduction at 720x360: Sunflower's nearest station docked by Use before
  // its projects unlock, where the footer has Jobs and no Projects tab, and on the first docking
  // after, where it adds the Projects tab and the keeper adds the projects line; then each line of
  // Astra's relayed message on the first flight after they unlock. Each docking saves its welcome
  // and its Jobs page, and the Projects page once shown. The set fails if a tab, a page title, the
  // keeper line or a relayed line differs from gameplay/economy.md "Donations" and
  // gameplay/player-copy.md "Projects introduction".
  async function projectsIntro() {
    const viewport = { height: 360, width: 720 };
    const heard = (model) => {
      const lessons = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];
      model.state.seenConversations.push(...lessons, "arrival:1");
      return model;
    };
    const unlock = (model) => {
      Object.assign(model.state.progress[1], {
        holodisk: true,
        questComplete: true,
        resolved: true,
      });
      return model;
    };
    const card = (page) => page.locator("[data-station] .ada-station-page >> visible=true");
    await inTurn(
      [
        ["locked", false],
        ["unlocked", true],
      ],
      async ([state, unlocked]) => {
        const model = heard(stationModel(1));
        if (unlocked) {
          unlock(model);
        }
        const shot = `ada-0494-projects-intro-${state}`;
        const page = await openView(shot, viewport, true, model);
        await page.keyboard.press("KeyE");
        await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}-welcome.png`);
        const welcome = await card(page).innerText();
        assert.equal(
          welcome.includes(STATION_KEEPER_COPY.projects),
          unlocked,
          `${state}: the keeper's projects line: ${welcome}`,
        );
        const tab = (action) =>
          page.locator(`[data-station] [data-action="${action}"] >> visible=true`);
        assert.equal(
          await tab("open-projects").count(),
          unlocked ? 1 : 0,
          `${state}: the footer shows the Projects tab only once projects unlock`,
        );
        const pages = [
          ["jobs", CONTENT.labels.jobs, CONTENT.labels.jobs],
          ...(unlocked
            ? [["projects", CONTENT.labels.projects, CONTENT.labels.communityProjects]]
            : []),
        ];
        await inTurn(pages, async ([name, label, heading]) => {
          const button = tab(`open-${name}`);
          assert.equal(
            (await button.innerText()).trim(),
            label,
            `${state}: the tab reads ${label}`,
          );
          await button.click();
          await page.waitForTimeout(300);
          await ctx.pageShot(`${shot}-${name}.png`);
          const title = (await card(page).locator(".ui-modal-title").innerText()).trim();
          assert.equal(title, heading, `${state}: the ${name} page title reads ${heading}`);
        });
      },
    );
    const model = heard(unlock(flightModel(1)));
    withoutEnemies(model.state.flight);
    const shot = "ada-0494-projects-intro-relay";
    const page = await openView(shot, viewport, true, model);
    const lines = PROJECT_RELAYS.find(({ id }) => id === "projects:relay:1").lines.map(
      ({ text }) => text,
    );
    await inTurn([...lines.entries()], async ([index, text]) => {
      const line = page
        .locator('.ada-conversation[data-quest="project"]:not([hidden])')
        .filter({ hasText: text });
      await line.waitFor({ state: "visible", timeout: 60_000 });
      await expectDialogueBadgeIcon(line.locator(".ada-conversation-name"), "map-workshop");
      await ctx.pageShot(`${shot}-${index + 1}.png`);
    });
  }

  // The Large Station pages' inner width at each ada-0493 capture view: the card, min(688, content
  // width), less the 16 content inset at each side (art/layout.md "Modals"): 688 - 32, or on the
  // notched phone its 671 content rect less 32.
  const SHOP_PANE_INNER = {
    "1280x720": 656,
    "1920x1080": 656,
    "720x360": 656,
    [NOTCH_VIEW.name]: 639,
  };
  // Ada-0493 station shops: Sunflower's four nearest seeded stations and Cartwheel's hub, each
  // docked for its first welcome at `viewport`, with the notched phone's insets when `insets`:
  // the welcome, the Shop and Jobs where the footer offers them. The set saves, in logical px,
  // each station's footer actions and each pane page's inner width and panes (box, content width,
  // rows and cut names), with every box that scrolls (art/layout.md "Shop panes"). It fails if a
  // station lacks Shop or Jobs, a pane page scrolls, a row overlaps the footer separator or a
  // pane leaves the pane rule.
  async function stationShops(name, viewport, insets) {
    const figures = {};
    const dockAt = (galaxy, station, model) => {
      beside(model.state.flight, station, { x: -120, y: -20 });
      withoutEnemies(model.state.flight);
      model.state.flight.dangerFor = 0;
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
      assert.equal(model.state.docked, station.id, `Ada docks at galaxy ${galaxy}'s ${station.id}`);
      return model;
    };
    const ordinary = (rank) => () => {
      const model = flightModel(1);
      const station = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 })
        .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
        .map(({ id }) => ensureStation(CONTENT, id, model.state.flight))
        .filter(Boolean)[rank];
      assert.ok(station, `Sunflower places a station of rank ${rank}`);
      return dockAt(1, station, model);
    };
    const hub = () => {
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      Object.assign(model.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
      model.state.progress[2].opened = true;
      model.startGalaxy(2);
      visitCartwheelHubFixture(CONTENT, model);
      model.state.flight.dangerFor = 0;
      model.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
      assert.equal(model.state.docked, "hub", "The fixture docks at the hub");
      return model;
    };
    const stations = [
      ...[0, 1, 2, 3].map((rank) => [`sunflower-${rank}`, ordinary(rank)]),
      ["cartwheel-hub", hub],
    ];
    // The visible page's panes in logical px, relative to the panes' inner box.
    const panes = (card) =>
      card.evaluate((node) => {
        const unit =
          parseFloat(
            getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
          ) || 1;
        const grid = node.querySelector(":is(.ada-station-panes,.ada-station-board)");
        if (!grid) {
          return null;
        }
        const box = grid.getBoundingClientRect();
        const logical = (value) => Math.round((value / unit) * 100) / 100;
        // The footer separator's top edge, and the lowest row's bottom edge above it.
        const footer = node.querySelector(":scope > .ui-modal-footer");
        const separator =
          footer.getBoundingClientRect().top + parseFloat(getComputedStyle(footer, "::before").top);
        const lowest = Math.max(
          ...[...grid.querySelectorAll(".ada-shop-row")].map(
            (row) => row.getBoundingClientRect().bottom,
          ),
        );
        return {
          body: logical(
            node.querySelector(":scope > .ui-modal-body").getBoundingClientRect().height,
          ),
          clearance: logical(separator - lowest),
          inner: logical(box.width),
          panes: [...grid.children]
            .filter((section) => !section.hidden)
            .map((section) => {
              const rect = section.getBoundingClientRect();
              const style = getComputedStyle(section);
              const edges =
                parseFloat(style.borderLeftWidth) +
                parseFloat(style.paddingLeft) +
                parseFloat(style.paddingRight) +
                parseFloat(style.borderRightWidth);
              return {
                content: logical(rect.width - edges),
                cut: [...section.querySelectorAll(".ada-shop-name > span")]
                  .filter((text) => text.scrollWidth > text.clientWidth + 1)
                  .map((text) => text.textContent),
                divider: logical(parseFloat(style.borderLeftWidth)),
                group: section.dataset.stockGroup ?? null,
                left: logical(rect.left - box.left),
                rows: section.querySelectorAll(".ada-shop-row").length,
                width: logical(rect.width),
              };
            }),
        };
      });
    await inTurn(stations, async ([station, make]) => {
      const shot = `ada-0493-station-shops-${name}-${station}`;
      const page = await openView(shot, viewport, true, make());
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      const card = page.locator("[data-station] .ada-station-page >> visible=true");
      await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
      const take = async (view) => {
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}-${view}.png`);
        return { overflow: await overflowing(card), panes: await panes(card) };
      };
      const actions = await page
        .locator("[data-station] .ada-station-footer [data-action] >> visible=true")
        .evaluateAll((nodes) => nodes.map((node) => node.dataset.action));
      const figure = { actions, welcome: await take("welcome") };
      if (actions.includes("open-shop")) {
        await page.locator('[data-station] [data-action="open-shop"] >> visible=true').click();
        figure.shop = await take("shop");
        await page.locator('[data-station] [data-action="shop-back"] >> visible=true').click();
      }
      if (actions.includes("open-jobs")) {
        await page.locator('[data-station] [data-action="open-jobs"] >> visible=true').click();
        figure.jobs = await take("jobs");
      }
      figures[station] = figure;
    });
    ctx.fixtureFile(
      `ada-0493-station-shops-${name}`,
      "Each station's footer actions and pane geometry in logical px, with boxes that scroll",
      JSON.stringify(figures),
    );
    // Every station offers its Shop and Jobs, and each pane page follows the pane rule.
    // Layout snaps to 1/64 CSS px and each figure is rounded to 0.01 logical px, so a sum of two
    // may read a few hundredths off.
    const near = (actual, expected, label) =>
      assert.ok(Math.abs(actual - expected) < 0.05, `${label}: ${actual} is not ${expected}`);
    for (const [station, { actions, ...pages }] of Object.entries(figures)) {
      assert.ok(actions.includes("open-shop"), `${name} ${station} offers the Shop`);
      assert.ok(actions.includes("open-jobs"), `${name} ${station} offers Jobs`);
      for (const view of ["shop", "jobs"]) {
        const label = `${name} ${station} ${view}`;
        const { overflow, panes } = pages[view];
        const { inner } = panes;
        const P = Math.floor((inner - dividerBandSize(FRAME_LINE)) / 2);
        if (SHOP_PANE_INNER[name] !== undefined) {
          near(inner, SHOP_PANE_INNER[name], `${label} inner width`);
        }
        assert.deepEqual(overflow, [], `${label}: nothing scrolls`);
        assert.ok(
          panes.clearance >= DIVIDER_CLEARANCE - 0.05,
          `${label}: the lowest row reaches the separator clearance`,
        );
        if (view === "shop") {
          // Gear on the left, Ammo on the right.
          const groups = panes.panes.map(({ group }) => group);
          assert.deepEqual(groups, ["gear", "ammo"], `${label} panes`);
        }
        if (panes.panes.length === 2) {
          const [left, right] = panes.panes;
          near(left.left, 0, `${label} left pane x`);
          near(left.width, P, `${label} left pane width`);
          near(right.left, P + DIVIDER_CLEARANCE, `${label} divider x`);
          near(right.left + right.width, inner, `${label} right pane edge`);
          // The 1 logical px divider is a border, which the browser draws in whole CSS px.
          assert.ok(right.divider > 0 && right.divider <= 1, `${label} divider width`);
          near(
            right.content + right.divider,
            inner - P - 2 * DIVIDER_CLEARANCE,
            `${label} right pane width`,
          );
        } else {
          assert.equal(panes.panes.length, 1, `${label} has one or two panes`);
          const [pane] = panes.panes;
          near(pane.left, 0, `${label} pane x`);
          near(pane.width, inner, `${label} pane width`);
          near(pane.divider, 0, `${label} has no divider`);
        }
      }
    }
    return figures;
  }

  // Where a lipped control's parts sit on its visible face, in logical px from its top, read from
  // the capture's device px. The face is the run of rows matching the control's
  // middle row, down a column 4 in from its left edge, between the top edge and the lip (the
  // whole control when flat). Each part is its laid-out box; `text` spans the first line's cap
  // top to the last line's baseline by the UI font's metrics (UI_FONT_FACE), and `ink` the rows
  // that draw the text.
  async function controlCentres(page, control, name) {
    const box = await control.boundingBox();
    assert.ok(box, `${name} is laid out`);
    const clip = {
      height: Math.ceil(box.height + 8),
      width: Math.ceil(box.width + 8),
      x: Math.max(0, Math.floor(box.x - 4)),
      y: Math.max(0, Math.floor(box.y - 4)),
    };
    const { data, height, width } = decodePng(await page.screenshot({ clip }));
    await ctx.pageShot(`${name}.png`, clip);
    // The control's laid-out parts in logical px from its top, and the boxes the pixels need.
    const geometry = await control.evaluate((node, metrics) => {
      const app = document.querySelector("#app");
      const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
      const rect = node.getBoundingClientRect();
      const logical = (y) => Math.round(((y - rect.top) / unit) * 100) / 100;
      const span = (box) => box && { bottom: logical(box.bottom), top: logical(box.top) };
      // Text ink from the content-area boxes of the label's or name's lines.
      const textNode =
        node.querySelector(".ada-shop-name, .ui-control-label, .ui-button-label") ?? node;
      const lines = [];
      for (
        const walker = document.createTreeWalker(textNode, NodeFilter.SHOW_TEXT);
        walker.nextNode();
      ) {
        if (
          walker.currentNode.data.trim() &&
          walker.currentNode.parentElement.getClientRects().length
        ) {
          const range = document.createRange();
          range.selectNodeContents(walker.currentNode);
          const size = parseFloat(getComputedStyle(walker.currentNode.parentElement).fontSize);
          for (const line of range.getClientRects()) {
            const baseline =
              line.top + (line.height * metrics.ascent) / (metrics.ascent + metrics.descent);
            lines.push({ baseline, capTop: baseline - metrics.capHeight * size });
          }
        }
      }
      lines.sort((a, b) => a.baseline - b.baseline);
      const textBox = textNode.getBoundingClientRect();
      const part = (selector) => span(node.querySelector(selector)?.getBoundingClientRect());
      return {
        check: part(".ada-owned"),
        ink: getComputedStyle(textNode).color.match(/\d+/gu).slice(0, 3).map(Number),
        name: part(".ada-shop-name"),
        pill: part(".ada-price"),
        rect: { bottom: rect.bottom, left: rect.left, top: rect.top },
        text: lines.length
          ? { bottom: logical(lines.at(-1).baseline), top: logical(lines[0].capTop) }
          : null,
        textBox: { left: textBox.left, right: textBox.right },
        unit,
        well: part(".ada-well"),
      };
    }, UI_FONT_FACE);
    const { ink, rect, textBox, unit } = geometry;
    const logical = (y) => Math.round(((y - rect.top) / unit) * 100) / 100;
    // The face: the rows matching the middle row's colour down the column.
    const scale = width / clip.width;
    const x = Math.round((rect.left + 4 * unit - clip.x) * scale);
    const colourAt = (y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];
    const middle = Math.round(((rect.top + rect.bottom) / 2 - clip.y) * scale);
    const face = colourAt(middle);
    const same = (y) =>
      colourAt(y).reduce((sum, value, index) => sum + Math.abs(value - face[index]), 0) < 30;
    let faceTop = middle;
    while (faceTop > 0 && same(faceTop - 1)) {
      faceTop -= 1;
    }
    let faceBottom = middle;
    while (faceBottom < height - 1 && same(faceBottom + 1)) {
      faceBottom += 1;
    }
    const device = (row) => clip.y + row / scale;
    // The drawn ink: the rows, across the text's box, holding a pixel nearer its colour than the
    // face's.
    const near = (pixel, colour) =>
      pixel.reduce((sum, value, index) => sum + Math.abs(value - colour[index]), 0);
    const left = Math.max(0, Math.round((textBox.left - clip.x) * scale));
    const right = Math.min(width, Math.round((textBox.right - clip.x) * scale));
    const inked = [];
    for (let y = faceTop; y <= faceBottom; y += 1) {
      for (let column = left; column < right; column += 1) {
        const pixel = [...data.slice((y * width + column) * 4, (y * width + column) * 4 + 3)];
        if (near(pixel, ink) < near(pixel, face)) {
          inked.push(y);
          break;
        }
      }
    }
    return {
      check: geometry.check,
      face: { bottom: logical(device(faceBottom + 1)), top: logical(device(faceTop)) },
      ink: inked.length
        ? { bottom: logical(device(inked.at(-1) + 1)), top: logical(device(inked[0])) }
        : null,
      name: geometry.name,
      pill: geometry.pill,
      text: geometry.text,
      well: geometry.well,
    };
  }

  async function assertBlockedStationAction(page, expectedReason) {
    const dialog = page.locator("[data-station-confirm]:visible");
    const button = dialog.locator('[data-action="confirm-buy"]');
    const reason = dialog.getByRole("status");
    assert.equal(await reason.textContent(), expectedReason);
    assert.equal(
      await reason.evaluate((line) => getComputedStyle(line).color),
      `rgb(${rgb(COLOURS.cream.slice(1)).join(", ")})`,
    );
    assert.equal(await button.getAttribute("aria-disabled"), "true");
    const facePaint = () =>
      button.evaluate((node) => {
        const style = getComputedStyle(node);
        return {
          background: style.backgroundColor,
          fill: style.backgroundImage,
          frame: style.borderImageSource,
          padding: style.padding,
        };
      });
    const idleFace = await facePaint();
    const disabledFace = rgb(COLOURS.disabledFace.slice(1));
    assert.equal(idleFace.background, `rgb(${disabledFace.join(", ")})`);
    const label = button.locator(".ui-control-label");
    const labelColour = () => label.evaluate((node) => getComputedStyle(node).color);
    const cssRgb = (hex) => `rgb(${rgb(hex.slice(1)).join(", ")})`;
    await page.keyboard.press("Tab");
    await button.focus();
    assert.equal(await button.evaluate((node) => node.matches(":focus-visible")), true);
    assert.equal(await labelColour(), cssRgb(COLOURS.disabledLabel));
    assert.deepEqual(await facePaint(), idleFace, "Keyboard focus keeps the disabled face");
    const bounds = await button.boundingBox();
    assert.ok(bounds);
    await pauseClock(page);
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    assert.equal(await button.evaluate((node) => node.matches(":active")), true);
    assert.deepEqual(
      await facePaint(),
      idleFace,
      "Pointer down keeps the disabled face and insets",
    );
    await page.mouse.up();
    assert.deepEqual(await facePaint(), idleFace, "The refusal flash keeps the disabled face");
    assert.notEqual(await button.getAttribute("data-ui-refusal-shake"), null);
    assert.equal(await labelColour(), cssRgb(COLOURS.refusalRed));
    await page.clock.runFor(400);
    await page.clock.resume();
    assert.equal(await labelColour(), cssRgb(COLOURS.disabledLabel));
    assert.ok(await dialog.isVisible(), "Pressing the unavailable action keeps details open");
    assert.equal(await dialog.getByRole("status").textContent(), expectedReason);
  }

  async function jobsActivePadding() {
    const padding = ({ face, text }) => {
      assert.ok(text, "Each Jobs row has rendered text");
      return { above: text.top - face.top, below: face.bottom - text.bottom };
    };
    await inTurn(FOOTER_VIEWPORTS, async (viewport) => {
      const name = `jobs-active-padding-${viewport.width}x${viewport.height}`;
      const page = await openView(name, viewport, true, dropJob());
      const jobs = page.locator('[data-station] [data-action="open-jobs"] >> visible=true');
      await jobs.click();
      await page.mouse.move(0, 0);
      const list = page.locator(".ada-job-list >> visible=true");
      const active = list.locator('.ada-job-row[data-state="inUse"]');
      const busy = list
        .locator('.ada-job-row[data-state="unaffordable"]')
        .filter({ has: page.locator(".ada-shop-level:not(.ada-job-detail)") })
        .first();
      await active.waitFor();
      await busy.waitFor();
      await ctx.pageShot(`${name}.png`);
      const activeRow = await controlCentres(page, active, `${name}-active`);
      const busyRow = await controlCentres(page, busy, `${name}-busy`);
      const actual = padding(activeRow);
      const expected = padding(busyRow);
      const style = await active.evaluate((row) => {
        const { backgroundClip, borderImageSource, outlineColor, outlineWidth } =
          getComputedStyle(row);
        return {
          backgroundClip,
          borderImage: borderImageSource !== "none",
          outlineColor,
          outlineWidth,
          pressed: row.matches(":active"),
        };
      });
      ctx.fixtureFile(
        name,
        "Rendered Jobs text clearance in logical pixels",
        JSON.stringify({
          active: actual,
          busy: expected,
          style,
        }),
      );
      const teal = rgb(TASK_COLORS.story.slice(1));
      assert.equal(style.outlineColor, `rgb(${teal.join(", ")})`);
      assert.ok(parseFloat(style.outlineWidth) > 0, "The active outline has visible width");
      for (const edge of ["above", "below"]) {
        assert.ok(
          Math.abs(actual[edge] - expected[edge]) < 1,
          `${name}: text clearance ${edge}, active ${actual[edge]}, busy ${expected[edge]}`,
        );
      }
      await busy.click();
      await assertBlockedStationAction(page, CONTENT.labels.jobBusy);
      await ctx.pageShot(`${name}-blocked.png`);
    });
  }

  // Shop row centring (art/layout.md "Shop item row"): Cartwheel's hub on the notched phone, at its
  // 3 device px per CSS px. Each control is cropped and read (controlCentres): the
  // Gear rows Owned, with a price, held pressed, with keyboard focus and, at 300
  // Stardust, unaffordable; an ammo row with its price; a job row; the footer's Talk and Undock,
  // Undock held pressed and disabled; the Paused card's Map and Resume; and, at 720x360, a story
  // page's compact Skip where it shows. The set
  // saves the figures, then fails if a part's centre sits more than 0.5 from its face's.
  async function shopRowCentring() {
    const viewport = { height: 360, width: 720 };
    const figures = {};
    const row = (page, item) =>
      page.locator(`[data-shop-stock] .ada-shop-row[data-item*='${item}'] >> visible=true`);
    const open = async (stardust) => {
      const name = `shop-row-centring-${stardust}`;
      await ctx.openFixture(canonical(shopStockHub(stardust), name), {
        deviceScaleFactor: 2,
        live: true,
        viewport: NOTCH_VIEW.viewport,
      });
      const page = ctx.page();
      await page.clock.resume();
      await pauseClock(page);
      await ctx.phoneInsets();
      await page.clock.resume();
      await page.locator('[data-station] [data-action="open-shop"] >> visible=true').waitFor();
      await openStockedShop(page, name);
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      return page;
    };
    const read = async (page, name, control) => {
      figures[name] = await controlCentres(page, control, `shop-row-centring-${name}`);
    };
    // A press held on the paused clock, so the action's hold never fires, then released away.
    const held = async (page, name, control) => {
      const box = await control.boundingBox();
      await pauseClock(page);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await read(page, name, control);
      await page.mouse.move(0, 0);
      await page.mouse.up();
      await page.clock.resume();
      await page.waitForTimeout(100);
      // A row's release still opens its Buy confirmation; Escape returns to the Shop.
      if (await page.locator("[data-station-confirm]:not([hidden])").isVisible()) {
        await page.keyboard.press("Escape");
        await page.waitForTimeout(300);
      }
    };
    // Each shown row's text lines that reach past their text column, or past the row's trailing
    // slot or inner edge, or overflow it without an ellipsis.
    const outside = {};
    const textOutside = (page) =>
      page.evaluate(() =>
        [...document.querySelectorAll(".ada-shop-row")]
          .filter((node) => node.getClientRects().length > 0)
          .flatMap((node) => {
            const name = node.querySelector(".ada-shop-name");
            if (!name) {
              return [];
            }
            const column = name.getBoundingClientRect();
            const slot = node.querySelector(".ada-shop-slot")?.getBoundingClientRect();
            const style = getComputedStyle(node);
            const inner =
              node.getBoundingClientRect().right -
              parseFloat(style.borderRightWidth) -
              parseFloat(style.paddingRight);
            const end = Math.min(column.right, slot && slot.width > 0 ? slot.left : inner);
            return [...name.children]
              .filter((line) => line.getClientRects().length > 0)
              .map((line) => {
                const box = line.getBoundingClientRect();
                const lineStyle = getComputedStyle(line);
                const clipped = line.scrollWidth > line.clientWidth + 1;
                return {
                  ellipsis:
                    lineStyle.textOverflow === "ellipsis" && lineStyle.overflowX === "hidden",
                  past: Math.round((box.right - end) * 100) / 100,
                  clipped,
                  text: line.textContent,
                };
              })
              .filter(({ clipped, ellipsis, past }) => past > 0.5 || (clipped && !ellipsis));
          }),
      );
    // The figures save even when a control fails to show, so a partial run still reports.
    try {
      const rich = await open(2000);
      await read(rich, "row-owned", row(rich, '"engine"'));
      await read(rich, "row-price", row(rich, '"shield"'));
      await read(rich, "row-ammo", row(rich, '"ammo","weapon":"multiLaser"'));
      await held(rich, "row-pressed", row(rich, '"shield"'));
      await rich.keyboard.press("Shift");
      await row(rich, '"shield"').focus();
      await rich.waitForTimeout(100);
      await read(rich, "row-focused", row(rich, '"shield"'));
      await rich.evaluate(() => document.activeElement?.blur?.());
      outside.shop = await textOutside(rich);
      const footer = (action) =>
        rich.locator(`[data-station] [data-action="${action}"] >> visible=true`);
      await read(rich, "footer-talk", footer("open-talk"));
      await read(rich, "footer-undock", footer("undock"));
      await held(rich, "footer-undock-pressed", footer("undock"));
      await footer("undock").evaluate((button) => {
        button.disabled = true;
      });
      await rich.waitForTimeout(100);
      await read(rich, "footer-undock-disabled", footer("undock"));
      await footer("undock").evaluate((button) => {
        button.disabled = false;
      });
      await footer("open-jobs").click();
      const job = rich.locator(".ada-job-list .ada-shop-row >> visible=true").first();
      await job.waitFor();
      await rich.mouse.move(0, 0);
      await rich.waitForTimeout(300);
      await read(rich, "row-job", job);
      outside.jobs = await textOutside(rich);
      // The Paused card's capped Map and Resume labels (pauseCard.ts) in flight.
      await footer("undock").click();
      await rich.locator('[data-ui-navigation="pause"]').click();
      await rich.locator('[data-dialog="pause"]').waitFor({ state: "visible" });
      await rich.mouse.move(0, 0);
      await rich.waitForTimeout(300);
      await read(rich, "pause-map", rich.locator('[data-action="pause-map"]'));
      await read(rich, "pause-resume", rich.locator('[data-action="pause-resume"]'));
      // A primary action outside the footer, disabled: Resume's flat face.
      const resume = rich.locator('[data-action="pause-resume"]');
      await resume.evaluate((button) => {
        button.disabled = true;
      });
      await rich.waitForTimeout(100);
      await read(rich, "pause-resume-disabled", resume);
      await resume.evaluate((button) => {
        button.disabled = false;
      });
      const poor = await open(300);
      await read(poor, "row-unaffordable", row(poor, '"shield"'));
      outside["shop-300"] = await textOutside(poor);
      // A story page's compact Skip, where the page shows it.
      const story = await ctx.openHome(storyResizeModel().save(), {
        deviceScaleFactor: 2,
        viewport,
      });
      await story.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      await story.locator('[data-action="story-choice"]').first().waitFor();
      await story.waitForTimeout(500);
      await pauseClock(story);
      // This page asks a choice, so it hides Skip; shown here, it is the 28 compact action.
      await story
        .locator(".ada-story-skip")
        .first()
        .evaluate((button) => {
          button.hidden = false;
        });
      await story.waitForTimeout(100);
      const skip = story.locator(".ada-story-skip >> visible=true");
      if (await skip.count()) {
        await read(story, "compact-skip", skip.first());
      }
    } finally {
      ctx.fixtureFile(
        "shop-row-centring-text-columns",
        "Row text lines past their text column or clipped without an ellipsis",
        JSON.stringify(outside),
      );
      ctx.fixtureFile(
        "shop-row-centring",
        "Each control's visible face and its parts' extents, in logical px from its top",
        JSON.stringify(figures),
      );
    }
    const centre = (extent) => (extent.top + extent.bottom) / 2;
    // Text centres from its first cap top to its last baseline (`text`); the drawn `ink` also
    // holds ascenders and descenders, and `name` the line boxes, so both are left to review.
    const offsets = Object.entries(figures).flatMap(([name, { face, ...parts }]) =>
      Object.entries(parts)
        .filter(([part, extent]) => extent && part !== "ink" && part !== "name")
        .map(([part, extent]) => [`${name} ${part}`, centre(extent) - centre(face)])
        .filter(([, offset]) => Math.abs(offset) > 0.5),
    );
    assert.deepEqual(offsets, [], `Every part centres on its face: ${JSON.stringify(figures)}`);
    assert.deepEqual(
      Object.values(outside).flat(),
      [],
      `Row text stays in its column: ${JSON.stringify(outside)}`,
    );
    assert.ok(figures["compact-skip"], "The compact Skip is read");
  }

  // Cartwheel's hub docked with the Shop stock of the shop-rows set: Gear holds a maxed
  // track, the Shield upgrade, an owned weapon's next level and Iris last; Ammo an owned weapon's pack, a full
  // pack and a pack that Requires its weapon.
  function shopStockHub(stardust) {
    const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    hub.state.progress[2].opened = true;
    hub.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, hub);
    const { economy, flight } = hub.state;
    flight.dangerFor = 0;
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
    flight.ownedWeapons = ["multiLaser", "rapidMissile"];
    flight.ammo = {
      ...flight.ammo,
      multiLaser: 500,
      phaser: 0,
      rapidMissile: ECONOMY.ammo.capacity,
    };
    flight.levels = { ...flight.levels, engine: 5, shield: 1 };
    Object.assign(economy, {
      ammo: { ...flight.ammo },
      levels: structuredClone(flight.levels),
      ownedWeapons: [...flight.ownedWeapons],
      paint: "cobalt",
      paints: ["classic", "cobalt"],
      stardust,
    });
    const slot = (item) => ({ item });
    hub.state.stationRestock = {
      flightSeconds: hub.state.stationRestock?.flightSeconds ?? 0,
      stations: {
        [JSON.stringify([2, "hub"])]: {
          "ammo:0": slot({ kind: "ammo", weapon: "multiLaser" }),
          "ammo:1": slot({ kind: "ammo", weapon: "rapidMissile" }),
          "ammo:2": slot({ kind: "ammo", weapon: "phaser" }),
          "gear:0": slot({ kind: "track", track: "engine" }),
          "gear:1": slot({ kind: "track", track: "shield" }),
          "gear:2": slot({ kind: "weaponUpgrade", weapon: "multiLaser" }),
          "gear:3": slot({ kind: "paint", scheme: "iris" }),
        },
      },
    };
    return hub;
  }

  // Opens the Shop on the docked page. The paint swatches come from the ship's material cache,
  // which fills after the scene loads; reopen the Shop until every swatch has its image.
  async function openStockedShop(page, shot) {
    const swatched = () =>
      page.evaluate(() => {
        const swatches = [...document.querySelectorAll("[data-shop-stock] .ada-glyph-swatch")];
        return (
          swatches.length > 0 &&
          swatches.every(
            (node) => node.getAttribute("src") || node.style.getPropertyValue("--icon"),
          )
        );
      });
    const openShop = async (attempts) => {
      await page.locator('[data-station] [data-action="open-shop"] >> visible=true').click();
      await page.locator("[data-shop-stock] .ada-shop-row >> visible=true").first().waitFor();
      await page.waitForTimeout(300);
      if (attempts > 1 && !(await swatched())) {
        await page.locator('[data-station] [data-action="open-talk"] >> visible=true').click();
        await page.waitForTimeout(500);
        await openShop(attempts - 1);
      }
    };
    await openShop(10);
    assert.ok(await swatched(), `Every paint swatch draws (${shot})`);
  }

  // Ada-0476 Shop rows: docked at Cartwheel's hub with its Gear slots holding a maxed track
  // (Owned), the Shield upgrade offer, a weapon upgrade and an unowned paint, and its Ammo slots
  // an owned weapon's pack, a pack at 9,999 and a pack that Requires its weapon. 300 Stardust
  // leaves the upgrade and the paint unaffordable; 2000 affords both. Each balance at 1280x720
  // and on the notched phone, in normal and forced colours. A pane that scrolls also shows its
  // end. The set saves each row's state and spoken label.
  async function assertShopPipColours(page, forced, scope = "[data-shop-stock]") {
    const colours = await page.locator(`${scope} .ada-shop-tier-pips > span`).evaluateAll(
      (pips, { disabledLabel, forced }) => {
        const probe = document.createElement("span");
        probe.style.forcedColorAdjust = "none";
        document.body.append(probe);
        const result = pips.map((pip) => {
          const unavailable = pip.closest('[data-state="unaffordable"]') !== null;
          const style = getComputedStyle(pip);
          probe.style.color = forced
            ? unavailable
              ? "GrayText"
              : "ButtonText"
            : unavailable
              ? disabledLabel
              : style.getPropertyValue("--ada-level-pip-fill");
          return { actual: style.backgroundColor, expected: getComputedStyle(probe).color };
        });
        probe.remove();
        return result;
      },
      { forced, disabledLabel: COLOURS.disabledLabel },
    );
    assert.ok(colours.length > 0);
    for (const { actual, expected } of colours) {
      assert.equal(actual, expected);
    }
  }

  // The marks a level shows above level 1: a pip per level, or the last level's one star.
  const levelMarks = (level) => (level === FINAL_UPGRADE_LEVEL ? 1 : level);

  async function shopRows() {
    const views = [{ insets: false, viewport: { height: 720, width: 1280 } }, NOTCH_INSET_VIEW];
    const balances = [
      ["low", 300],
      ["high", 2000],
    ];
    await inTurn(views, ({ insets, viewport }) =>
      inTurn(balances, async ([balance, stardust]) => {
        const hub = shopStockHub(stardust);
        const { economy, flight } = hub.state;
        const shieldLevel = balance === "low" ? 5 : 2;
        economy.levels.shield = shieldLevel - 1;
        flight.levels.shield = shieldLevel - 1;
        const shot = `shop-rows-${sizeName(insets, viewport)}-${balance}`;
        const page = await openView(shot, viewport, true, hub);
        if (insets) {
          await pauseClock(page);
          await ctx.phoneInsets();
          await page.clock.resume();
        }
        await page.locator('[data-station] [data-action="open-shop"] >> visible=true').waitFor();
        await openStockedShop(page, shot);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(300);
        const rows = await page.evaluate(() =>
          [...document.querySelectorAll("[data-shop-stock] .ada-shop-row")].map((row) => ({
            disabled: row.disabled,
            item: row.dataset.item,
            label: row.getAttribute("aria-label"),
            level: row.querySelector(".ada-shop-level")?.textContent,
            pips: row.querySelectorAll(".ada-shop-tier-pips > span").length,
            state: row.dataset.state,
          })),
        );
        const shield = rows.find((entry) => entry.item === '{"kind":"track","track":"shield"}');
        assert.ok(shield, `${shot}: Shield is in stock`);
        assert.equal(shield.level, `Level ${shieldLevel}`);
        assert.equal(shield.pips, levelMarks(shieldLevel));
        if (balance === "low") {
          assert.equal(shield.state, "unaffordable");
        }
        assert.ok(
          rows
            .filter((row) => ["ammo", "paint"].includes(JSON.parse(row.item).kind))
            .every((row) => row.pips === 0),
          `${shot}: ammo and paint have no upgrade pips`,
        );
        ctx.fixtureFile(`${shot}-rows`, "Shop row states and spoken labels", JSON.stringify(rows));
        // Scrolls every scrolling list in the Shop panes to its end (true) or start (false), and
        // reports whether any scrolls.
        const scrollPanes = (end) =>
          page.evaluate((toEnd) => {
            let scrolls = false;
            for (const node of document.querySelectorAll("[data-shop-stock] *")) {
              if (node.scrollHeight > node.clientHeight + 1) {
                const overflow = getComputedStyle(node).overflowY;
                if (overflow === "auto" || overflow === "scroll") {
                  scrolls = true;
                  node.scrollTop = toEnd ? node.scrollHeight : 0;
                }
              }
            }
            return scrolls;
          }, end);
        await inTurn(["none", "active"], async (colours) => {
          await page.emulateMedia({ forcedColors: colours });
          await page.waitForTimeout(200);
          await assertShopPipColours(page, colours === "active");
          const name = colours === "active" ? `${shot}-forced` : shot;
          await ctx.pageShot(`${name}.png`);
          if (await scrollPanes(true)) {
            await page.waitForTimeout(200);
            await ctx.pageShot(`${name}-end.png`);
            await scrollPanes(false);
          }
        });
        await page.emulateMedia({ forcedColors: "none" });
        await page.locator(`[data-shop-stock] [data-item='${shield.item}']`).click();
        const detail = "[data-station-confirm]:visible";
        await page.locator(detail).waitFor();
        await assertStationConfirmOnTop(page, `in ${shot}`);
        const header = page.locator(`${detail} .ada-detail-header`);
        const description = page.locator(`${detail} .ada-card-note:visible`);
        assert.equal(
          await description.first().evaluate((node) => getComputedStyle(node).textAlign),
          "center",
        );
        assert.equal(
          await header.locator(".ada-level-pips > span").count(),
          levelMarks(shieldLevel),
        );
        const disabled = balance === "low";
        const icon = header.locator(".ada-ship-icon");
        const iconPaint = await icon.evaluate((node) => getComputedStyle(node).maskImage);
        assert.ok(iconPaint.includes(uiIconUrl("icon-shop-shield")));
        // The detail's mark keeps its tier colour, unlike an unaffordable row's.
        const [markPaint, tierPaint] = await header
          .locator(".ada-level-pips > span")
          .first()
          .evaluate((node) => {
            const mark = getComputedStyle(node);
            const probe = document.createElement("span");
            probe.style.color = mark.getPropertyValue("--ada-level-pip-fill");
            document.body.append(probe);
            const tier = getComputedStyle(probe).color;
            probe.remove();
            return [mark.backgroundColor, tier];
          });
        assert.equal(markPaint, tierPaint);
        if (disabled) {
          await assertBlockedStationAction(page, CONTENT.labels.shopNotEnoughStardust);
          await ctx.pageShot(`${shot}-blocked.png`);
          await page.locator('[data-action="confirm-cancel-x"]:visible').click();
        } else {
          await page.locator('[data-action="confirm-cancel"]:visible').click();
        }
        await page.locator(detail).waitFor({ state: "hidden" });
        if (disabled) {
          const ammo = JSON.stringify({ kind: "ammo", weapon: "multiLaser" });
          await page.locator(`[data-shop-stock] [data-item='${ammo}']`).click();
          assert.equal(await header.textContent(), "Multi-Laser ammo");
          assert.equal(
            await page.locator(`${detail} .ada-detail-quantity:visible`).textContent(),
            "×90",
          );
          const titleLayout = await header.evaluate((node) => {
            const range = document.createRange();
            range.selectNodeContents(node.lastElementChild);
            const icon = node.firstElementChild.getBoundingClientRect();
            const text = range.getBoundingClientRect();
            return {
              gap: text.left - icon.right,
              lines: range.getClientRects().length,
              unit: parseFloat(getComputedStyle(node).getPropertyValue("--ada-unit")),
            };
          });
          assert.equal(titleLayout.lines, 1, "The title fits on one line");
          // Detail titles keep SPACING.markGap (6 logical px) between the leading glyph and the title text.
          assert.ok(
            Math.abs(titleLayout.gap - 6 * titleLayout.unit) < 0.5,
            `The ammo title gap is 6 logical px: ${JSON.stringify(titleLayout)}`,
          );
          await ctx.pageShot(`${shot}-ammo-detail.png`);
          await page.locator('[data-action="confirm-cancel"]:visible').click();
          await inTurn(
            [
              [{ kind: "track", track: "engine" }, CONTENT.labels.shopAlreadyOwned],
              [{ kind: "ammo", weapon: "rapidMissile" }, CONTENT.labels.shopAmmoFull],
            ],
            async ([item, reason]) => {
              await page.locator(`[data-shop-stock] [data-item='${JSON.stringify(item)}']`).click();
              await assertBlockedStationAction(page, reason);
              await page.locator('[data-action="confirm-cancel"]:visible').click();
            },
          );
        }
      }),
    );

    // A station that stocks both weapons whose tiers the set shows.
    const model = flightModel(2);
    const { economy, flight } = model.state;
    const station = worldStationsNear(
      flightStationContext(flight),
      ECONOMY,
      2,
      40000,
      flight.player,
    ).find((site) => {
      const { gear } = stationStock(ECONOMY, ROUTE_POSITION[2], site.id);
      return ["laser", "rapidMissile"].every((weapon) =>
        gear.some((item) => item.weapon === weapon),
      );
    });
    assert.ok(station, "Find a station stocking both upgrades");
    model.state.progress[2].stations = [station.id];
    const loaded = ensureStation(CONTENT, station.id, flight);
    assert.ok(loaded, "Materialize the discovered station");
    withoutEnemies(flight);
    flight.dangerFor = 0;
    flight.player = { x: loaded.x, y: loaded.y };
    economy.stardust = 0;
    economy.ownedWeapons = ["rapidMissile"];
    flight.ownedWeapons = ["rapidMissile"];
    economy.levels.weapons.rapidMissile = 2;
    flight.levels.weapons.rapidMissile = 2;
    model.state.docked = station.id;
    const page = await openView("shop-weapon-tiers", { height: 360, width: 720 }, true, model);
    await page.locator('[data-station] [data-action="open-shop"]:visible').click();
    await inTurn(
      [
        ["laser", 2, "Laser"],
        ["rapidMissile", 3, "Rapid Missile"],
      ],
      async ([weapon, tier, name]) => {
        const item = JSON.stringify({ kind: "weaponUpgrade", weapon });
        const row = page.locator(`[data-shop-stock] .ada-shop-row[data-item='${item}']`);
        await row.waitFor();
        assert.equal(await row.getAttribute("data-state"), "unaffordable");
        assert.equal(await row.locator(".ada-shop-name > span:first-child").textContent(), name);
        assert.equal(await row.locator(".ada-shop-level").textContent(), `Level ${tier}`);
        assert.equal(await row.locator(".ada-shop-tier-pips > span").count(), levelMarks(tier));
      },
    );
    await assertShopPipColours(page, false);
    await ctx.pageShot("shop-weapon-tiers.png");
  }

  // Sunflower's three known outposts on the local map (ada-0487) at 1280x720, after Ada flies
  // from the launch through each in step order: main's layout, which placed them 1200 apart
  // beside the launch for every seed, then the seeded layout that keeps them 6000 to 12000 apart.
  // Each map draws at its opening zoom and two steps out.
  async function storySpacingSunflower() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const former = {
      growers: { x: 0, y: -2381 },
      salvagers: { x: -1200, y: -2381 },
      workshop: { x: 1200, y: -2381 },
    };
    const layouts = [
      ["before", former],
      ["after", null],
    ];
    await inTurn(layouts, async ([level, sites]) => {
      const model = onFixedLayouts(new GameModel(CONTENT, () => 7, SAVE_RESTORE));
      model.state.unlocked = ALL;
      model.state.economy.levels.shield = 3;
      // Known outposts stand on the map wherever Ada has explored.
      const outposts = ["growers", "workshop", "salvagers"];
      model.state.progress[1].known = [...outposts];
      if (sites) {
        model.state.progress[1].requiredSites = structuredClone(sites);
      }
      model.startGalaxy(1);
      const flight = model.state.flight;
      assert.ok(flight, "The fixture requires Sunflower's flight");
      model.state.progress[1].introduced = true;
      const route = outposts.map((id) => ensureDestination(CONTENT, id, flight));
      let from = { ...flight.player };
      for (const [index, to] of route.entries()) {
        const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 400));
        for (let step = 1; step <= steps; step++) {
          flight.player = {
            x: from.x + ((to.x - from.x) * step) / steps,
            y: from.y + ((to.y - from.y) * step) / steps,
          };
          flight.velocity = { x: 0, y: 0 };
          model.state.dialogue = null;
          model.step(1 / 60, idle);
          withoutEnemies(flight);
          flight.shots = [];
        }
        // Ada sees each outpost on screen as she arrives, so each draws its own icon.
        model.state.dialogue = null;
        model.markerTargetDisplayed(outposts[index]);
        from = { ...to };
      }
      model.state.dialogue = null;
      const name = `story-spacing-sunflower-${level}`;
      await open(canonical(model, name), {
        live: true,
        viewport: { height: 720, width: 1280 },
      });
      const page = ctx.page();
      await page.clock.resume();
      await page.waitForTimeout(400);
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await page.locator('[data-dialog="map"]').waitFor();
      await page.waitForTimeout(400);
      await ctx.pageShot(`${name}-map.png`);
      await inTurn([1, 2], async (out) => {
        await page.locator('.ada-map-tool[data-tool="zoomOut"]').click();
        await page.waitForTimeout(400);
        await ctx.pageShot(`${name}-map-out-${out}.png`);
      });
    });
  }

  // The local map as Ada explores (ada-0477) at 800x360: at the start, along a route and after a
  // wide loop, each with the flight and its edge markers first. After the route, one place Ada has
  // seen draws its icon among the places only sensed.
  function mapExplored(galaxy) {
    return async () => {
      const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      withoutEnemies(flight);
      // Ada flies each leg in 400-unit steps, as the model records a flown path.
      const fly = (path) => {
        for (let leg = 1; leg < path.length; leg++) {
          const from = path[leg - 1];
          const to = path[leg];
          const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / 400));
          for (let step = 1; step <= steps; step++) {
            flight.player = {
              x: from.x + ((to.x - from.x) * step) / steps,
              y: from.y + ((to.y - from.y) * step) / steps,
            };
            flight.velocity = { x: 0, y: 0 };
            model.state.dialogue = null;
            model.step(1 / 60, idle);
            withoutEnemies(flight);
            flight.shots = [];
          }
        }
        model.state.dialogue = null;
      };
      const name = `map-explored-${GALAXY_ID[galaxy]}`;
      const shots = async (level) => {
        await open(canonical(model, `${name}-${level}`), {
          live: true,
          viewport: { height: 360, width: 800 },
        });
        const page = ctx.page();
        await page.clock.resume();
        await page.waitForTimeout(400);
        await ctx.pageShot(`${name}-${level}-flight.png`);
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-map"]').click();
        await page.locator('[data-dialog="map"]').waitFor();
        await page.waitForTimeout(400);
        await ctx.pageShot(`${name}-${level}-map.png`);
      };
      fly([flight.player, flight.player]);
      await shots("1-start");
      fly([{ ...flight.player }, { x: 9000, y: -3000 }, { x: 14000, y: 6000 }]);
      // One place Ada has seen on screen; the rest only sensed.
      const unknown = (model.map?.places ?? []).find((place) => place.identified === false);
      if (unknown) {
        model.markerTargetDisplayed(unknown.id);
      }
      await shots("2-route");
      const loop = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => ({
        x: 17000 * Math.cos((index * Math.PI) / 4),
        y: 17000 * Math.sin((index * Math.PI) / 4),
      }));
      fly([{ ...flight.player }, ...loop]);
      await shots("3-wide");
    };
  }

  /** Cartwheel's ore field nearest the start with its rocks loaded, and Ada `offset` from it. */
  function atOreField(offset) {
    const model = flightModel(2);
    const { flight } = model.state;
    const [field] = worldOreFieldsNear(flightWorldContext(flight), 2, 12000, flight.player);
    const grid = periodicWorldGrid(flightWorldContext(flight), CONTENT.tuning.chunkSize);
    flight.player = { x: field.x + offset.x, y: field.y + offset.y };
    flight.chunks.push(worldCellKey(grid, worldCellAt(grid, field)));
    flight.objects = field.rocks.map((rock, index) => ({
      ...rock,
      crystals: ASTEROID_ART.crystals.selection.oreField,
      hp: 5,
      id: `${field.id}:${index}`,
      kind: "rock",
      radius: ASTEROID_ART.asteroids.find(({ id }) => id === rock.asteroid)?.radius ?? 20,
      role: ORE_FIELD_ROLE,
    }));
    return { field, flight, model };
  }

  // An ore field tracked in view, then with every rock destroyed (gameplay/rules.md "Ore field
  // labels").
  async function oreFieldLabels() {
    const { field, flight, model } = atOreField({ x: -120, y: 120 });
    model.state.progress[2].markerKnowledge = { [field.id]: "identified" };
    flight.track = { id: field.id, kind: "point" };
    await still("ore-field-open", model);
    flight.objects = flight.objects.filter((object) => oreFieldOfRock(object) !== field.id);
    await still("ore-field-mined-out", model);
  }

  // Zone markers with nothing tracked (gameplay/quests.md "Zone markers"): an ore field with its
  // rocks and mined out, and a job's search area, each from inside it and from beyond the screen.
  // The mined-out field shows on the map too.
  async function zoneMarkers() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const offsets = { away: { x: -700, y: 120 }, inside: { x: -120, y: 120 } };
    const items = ["field", "mined-out", "search"].flatMap((zone) =>
      Object.entries(offsets).flatMap(([place, offset]) =>
        views.map((view) => ({ ...view, offset, place, zone })),
      ),
    );
    await inTurn(items, async ({ insets, offset, place, viewport, zone }) => {
      const { field, flight, model } = atOreField(offset);
      withoutEnemies(flight);
      delete flight.track;
      if (zone === "search") {
        const target = { id: "", x: field.x, y: field.y };
        const [issuer] = stationsNear(ECONOMY, 2, 40000, field);
        model.state.tasks[2] = {
          id: "lost-ring",
          item: "ring",
          kind: "job",
          reward: 50,
          rewardIsFinal: true,
          spot: { x: field.x + 300, y: field.y },
          station: issuer.id,
          target,
          type: "search",
        };
        flight.objects = [];
      } else {
        const progress = model.state.progress[2];
        progress.markerKnowledge = { [field.id]: "identified" };
        progress.explored = recordFlownPath(progress.explored, flight.player, field);
        if (zone === "mined-out") {
          flight.objects = [];
        }
      }
      const file = `zone-${zone}-${place}-${sizeName(insets, viewport)}`;
      await open(canonical(model, file), { viewport });
      if (insets) {
        await ctx.phoneInsets();
      }
      await ctx.pageShot(`${file}.png`);
      const label = {
        field: "Ore field",
        "mined-out": "Ore field (mined out)",
        search: "Find a lost ring",
      };
      const page = ctx.page();
      assert.equal(
        await page.locator(".ada-penny-tracked", { hasText: label[zone] }).count(),
        1,
        `${file} labels the zone`,
      );
      if (zone === "mined-out" && place === "inside") {
        await open(canonical(model, `${file}-map`), { live: true, viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        const shown = ctx.page();
        await shown.clock.resume();
        await shown.locator('[data-ui-navigation="pause"]').click();
        await shown.locator('[data-action="pause-map"]').click();
        const chip = shown.locator(`[data-dialog="map"] button[data-place="${field.id}"]`);
        await chip.waitFor();
        await chip.dispatchEvent("click");
        await shown.waitForTimeout(400);
        await ctx.pageShot(`${file}-map.png`);
      }
    });
  }

  // The dust and scenery rocks round an ore field (art/cartwheel-props.md "Ore dust", "Dressing
  // rocks"): the field with every rock and mined out, from its middle and its edge.
  async function oreFieldDust() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const middle = { x: -120, y: 120 };
    const edge = { x: 300, y: 300 };
    await inTurn(
      Object.entries({ edge, middle }).flatMap(([place, offset]) =>
        ["full", "mined-out"].flatMap((state) =>
          views.map((view) => ({ ...view, offset, place, state })),
        ),
      ),
      async ({ insets, offset, place, state, viewport }) => {
        const at = atOreField(offset);
        withoutEnemies(at.flight);
        if (state === "mined-out") {
          at.flight.objects = [];
        }
        const file = `ore-field-dust-${place}-${state}-${sizeName(insets, viewport)}`;
        await open(canonical(at.model, file), { viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        await ctx.frames(file);
      },
    );
  }

  // Andromeda's lamp lanes (gameplay/rules.md "Lamp lanes"): the first lamp dark beside its ship
  // with the Use callout over it, a lit lamp with Ada in its light, and the middle lamp with its
  // drones.
  async function lampLanes() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const lane = (lit) => {
      const model = searching();
      const [ship] = ANDROMEDA_LOST_SHIPS;
      besideLostShip(model, ship);
      model.interact();
      model.choose("continue");
      while (nextLamp(model.state.flight).index < lit) {
        besideNextLamp(model);
        model.interact();
      }
      return model;
    };
    const place = (model, lamp, offset) => {
      const { flight } = model.state;
      flight.player = { x: lamp.x + offset.x, y: lamp.y + offset.y };
      flight.velocity = { x: 0, y: 0 };
      syncFlightRegion(CONTENT, flight);
    };
    const scenes = {
      dark: () => {
        const model = lane(0);
        place(model, nextLamp(model.state.flight), { x: 90, y: 20 });
        withoutEnemies(model.state.flight);
        return model;
      },
      drones: () => {
        const { length } = laneLamps(lane(0).state.flight).filter(
          ({ ship }) => ship === ANDROMEDA_LOST_SHIPS[0],
        );
        const model = lane(Math.floor(length / 2));
        place(model, nextLamp(model.state.flight), { x: 130, y: 60 });
        return model;
      },
      lit: () => {
        const model = lane(1);
        const [lamp] = laneLamps(model.state.flight);
        place(model, lamp, { x: 120, y: 40 });
        withoutEnemies(model.state.flight);
        return model;
      },
    };
    await inTurn(
      Object.entries(scenes).flatMap(([name, scene]) =>
        views.map((view) => ({ ...view, name, scene })),
      ),
      async ({ insets, name, scene, viewport }) => {
        const file = `lamp-lanes-${name}-${sizeName(insets, viewport)}`;
        await open(canonical(scene(), file), { viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        await ctx.frames(file);
      },
    );
  }

  /** The open dialogs' bodies that scroll, by class. */
  const scrollingBodies = (page) =>
    page.evaluate(() =>
      [...document.querySelectorAll("dialog[open] *, [data-dialog] *")]
        .filter(
          (node) =>
            node.clientHeight > 0 &&
            ["auto", "scroll"].includes(getComputedStyle(node).overflowY) &&
            node.scrollHeight > node.clientHeight + 1,
        )
        .map(({ className }) => String(className)),
    );

  // Clover's sunflower (gameplay/quests.md "Friends' stories"): the offer's last page, its Quest
  // Details, the pod at rest and on the tow line, Deliver at the growers, the talk that takes the pod
  // and the giant sunflower beside the outpost. It fails on a Quest Details body that scrolls.
  async function friendSunflower() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const offered = () => {
      const { growers, model } = supplyModel({ x: -40, y: -10 });
      delete model.state.progress[1].friendStory;
      model.state.rivetGift = true;
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:1:offer", "Talk opens Clover's offer");
      return { growers, model };
    };
    const accepted = () => {
      const scene = offered();
      scene.model.converse("accept");
      scene.model.closeInteraction();
      return scene;
    };
    const found = () => {
      const scene = accepted();
      besideFriendCraft(scene.model);
      return scene;
    };
    const towed = () => {
      const scene = found();
      scene.model.interact();
      assert.ok(scene.model.state.flight.friend?.tow, "Use takes the pod on the tow line");
      return scene;
    };
    const arrived = () => {
      const scene = towed();
      towToGrowers(scene.model);
      return scene;
    };
    const talking = () => {
      const scene = arrived();
      scene.model.interact();
      assert.equal(
        scene.model.state.dialogue?.context,
        "friend:1:talk:0",
        "Deliver opens the talk",
      );
      return scene;
    };
    const finished = () => {
      const scene = talking();
      const { flight } = scene.model.state;
      scene.model.converse("continue");
      scene.model.closeInteraction();
      assert.equal(scene.model.state.progress[1].friendStory?.step, 1, "The talk ends the story");
      beside(flight, scene.growers, { x: 40, y: 10 });
      withoutEnemies(flight);
      return scene;
    };
    const scenes = { arrived, details: accepted, finished, found, offered, talking, towed };
    const items = Object.entries(scenes).flatMap(([name, scene]) =>
      views.map((view) => ({ ...view, name, scene })),
    );
    await inTurn(items, async ({ insets, name, scene, viewport }) => {
      const file = `friend-sunflower-${name}-${sizeName(insets, viewport)}`;
      await open(canonical(scene().model, file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      if (name === "details") {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        const quests = page.locator('[data-dialog="quests"]');
        await quests.waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await ctx.pageShot(`${file}-list.png`);
        await quests.locator('[data-quest-id="friend:1"]').click();
      }
      await page.waitForTimeout(600);
      await ctx.pageShot(`${file}.png`);
      if (name === "details") {
        assert.deepEqual(await scrollingBodies(page), [], `${file} fits its body`);
      }
    });
  }

  // A flight line's place tag: each friend's call, and Astra's lead to a place still unknown.
  async function takePlaceTags(names, timeout) {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const clearOf = (model) => {
      const { flight } = model.state;
      const { x, y } = flight.player;
      flight.player = { x: x + 900, y: y + 900 };
      withoutEnemies(flight);
      return model;
    };
    const scenes = {
      clover: () => {
        const { model } = supplyModel({ x: -40, y: -10 });
        delete model.state.progress[1].friendStory;
        model.state.rivetGift = true;
        return clearOf(model);
      },
      loom: () => {
        const model = flightModel(4);
        finishNeedleChapter(model);
        besideElderLoom(model);
        return clearOf(model);
      },
      mica: () => {
        const model = hubModel([]);
        Object.assign(model.state.progress[2], {
          captainReleased: true,
          holodisk: true,
          questComplete: true,
          resolved: true,
          stage: 5,
        });
        return clearOf(model);
      },
      pip: () => clearOf(letterDue()),
      unknown: () => {
        const model = flightModel(3);
        const { flight } = model.state;
        // Astra leads only to a story Ada has not begun, from beyond the charting circle (25,000).
        model.state.progress[3].introduced = false;
        flight.player = { x: 26_000, y: 0 };
        withoutEnemies(flight);
        return model;
      },
    };
    const items = names.flatMap((name) =>
      views.map((view) => ({ ...view, name, scene: scenes[name] })),
    );
    await inTurn(items, async ({ insets, name, scene, viewport }) => {
      const file = `place-tag-${name}-${sizeName(insets, viewport)}`;
      await open(canonical(scene(), file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      const tag = page.locator(".ada-conversation:not([hidden]) .ada-place-tag");
      await tag.waitFor({ state: "visible", timeout }).catch(() => undefined);
      await ctx.pageShot(`${file}.png`);
      assert.equal(await tag.count(), 1, `${file} shows the place's tag`);
    });
  }

  const placeTags = () => takePlaceTags(["clover", "loom", "mica", "pip"], 20_000);

  // Astra's lead waits for a quiet stretch of flight.
  const placeTagUnknown = () => takePlaceTags(["unknown"], 50_000);

  // Phantom's The Admiral's ball, as friendSunflower.
  async function friendPhantom() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const scenes = {
      details: acceptAdmiralsBall,
      offered: (model) => {
        besideDollops(model);
        model.interact();
        assert.equal(model.state.dialogue?.context, "friend:6:offer", "Talk opens Dollop's offer");
      },
      search: (model) => {
        acceptAdmiralsBall(model);
        besideBall(model);
      },
      aboard: (model) => {
        scenes.search(model);
        takeBall(model);
        assert.equal(model.state.progress[6].friendStory?.step, 1, "Ada has the ball");
      },
      talking: (model) => {
        scenes.aboard(model);
        besideDollops(model);
        model.interact();
        assert.equal(model.state.dialogue?.context, "friend:6:talk:1", "Talk opens Archie's talk");
      },
      finished: (model) => {
        scenes.talking(model);
        model.converse("continue");
        model.closeInteraction();
        assert.equal(model.state.progress[6].friendStory?.step, 2, "The talk ends the story");
      },
    };
    const items = Object.entries(scenes).flatMap(([name, arrange]) =>
      views.map((view) => ({ ...view, arrange, name })),
    );
    await inTurn(items, async ({ arrange, insets, name, viewport }) => {
      const file = `friend-phantom-${name}-${sizeName(insets, viewport)}`;
      const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
      phantomAfterChapter(model);
      model.state.seenConversations.push("warning:rogueDrones");
      arrange(model);
      await open(canonical(model, file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      if (name === "details") {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        const quests = page.locator('[data-dialog="quests"]');
        await quests.waitFor({ state: "visible" });
        await quests.locator('[data-quest-id="friend:6"]').click();
      }
      await page.waitForTimeout(600);
      await ctx.pageShot(`${file}.png`);
      if (name === "details") {
        assert.deepEqual(await scrollingBodies(page), [], `${file} fits its body`);
      }
    });
  }

  // The pilot in trouble (gameplay/quests.md "Friends' stories"): the offer in the hub's Talk tab, its
  // Quest Details, the ship among its drones with Mica beside Ada, the talk with the pilot, the ship
  // on the tow line, Deliver at the hub, its talk and the ship waiting behind the miner's. It fails on
  // a Quest Details body that scrolls.
  async function friendCartwheel() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const calm = (model, seconds) => {
      const { flight } = model.state;
      const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
      for (let time = 0; time < seconds; time += 0.05) {
        withoutEnemies(flight);
        flight.dangerFor = 0;
        model.step(0.05, idle);
      }
      withoutEnemies(flight);
      flight.dangerFor = 0;
    };
    const offered = () => {
      const model = hubModel([]);
      Object.assign(model.state.progress[2], {
        // The carrier was beaten in the chapter, so none comes to a scene without enemies.
        captainReleased: true,
        holodisk: true,
        questComplete: true,
        resolved: true,
        stage: 5,
      });
      delete model.state.progress[2].friendStory;
      model.state.docked = "hub";
      assert.equal(model.stationTalk?.panel?.context, "friend:2:offer", "Talk holds Mica's offer");
      return model;
    };
    const accepted = () => {
      const model = offered();
      model.chooseStationTalk(model.stationTalk.panel, "accept");
      model.undock();
      calm(model, 2);
      return model;
    };
    const guarded = () => {
      const model = accepted();
      beside(model.state.flight, model.state.progress[2].friendStory.place, { x: 120, y: 60 });
      // The calm flight there has cleared the drones, so they are placed again.
      delete model.state.flight.friend.pack;
      model.step(0.05, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
      return model;
    };
    const reached = () => {
      const model = accepted();
      besideFriendCraft(model);
      calm(model, 3);
      // Drifting debris can have pushed her off.
      besideFriendCraft(model);
      assert.equal(model.state.progress[2].friendStory.step, 1, "Ada has reached the pilot");
      return model;
    };
    const talking = () => {
      const model = reached();
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:2:talk:1", "Use opens the pilot's talk");
      return model;
    };
    const towed = () => {
      const model = talking();
      model.converse("continue");
      model.closeInteraction();
      model.interact();
      assert.ok(model.state.flight.friend?.tow, "Use takes the ship on the tow line");
      return model;
    };
    const arrived = () => {
      const model = towed();
      const { flight } = model.state;
      const hub = flight.objects.find(({ id }) => id === "hub");
      beside(flight, hub, { x: -60, y: 60 });
      flight.friend.tow = { x: flight.player.x - 60, y: flight.player.y + 20 };
      calm(model, 0.05);
      assert.equal(model.contextAction, "deliver", "The hub takes the ship");
      return model;
    };
    const delivering = () => {
      const model = arrived();
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:2:talk:2", "Deliver opens the talk");
      return model;
    };
    const finished = () => {
      const model = delivering();
      model.converse("continue");
      model.closeInteraction();
      assert.equal(model.state.progress[2].friendStory.step, 3, "The talk ends the story");
      calm(model, 15);
      return model;
    };
    const scenes = {
      arrived,
      delivering,
      details: accepted,
      finished,
      guarded,
      offered,
      reached,
      talking,
      towed,
    };
    const items = Object.entries(scenes).flatMap(([name, scene]) =>
      views.map((view) => ({ ...view, name, scene })),
    );
    await inTurn(items, async ({ insets, name, scene, viewport }) => {
      const file = `friend-cartwheel-${name}-${sizeName(insets, viewport)}`;
      await open(canonical(scene(), file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      if (name === "offered") {
        await page.locator('[data-station] [data-action="open-talk"] >> visible=true').click();
      }
      if (name === "details") {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        const quests = page.locator('[data-dialog="quests"]');
        await quests.waitFor({ state: "visible" });
        await quests.locator('[data-quest-id="friend:2"]').click();
      }
      await page.waitForTimeout(600);
      await ctx.pageShot(`${file}.png`);
      if (name === "details") {
        const scrolling = await page.evaluate(() =>
          [...document.querySelectorAll("dialog[open] *, [data-dialog] *")]
            .filter(
              (node) =>
                node.clientHeight > 0 &&
                ["auto", "scroll"].includes(getComputedStyle(node).overflowY) &&
                node.scrollHeight > node.clientHeight + 1,
            )
            .map(({ className }) => String(className)),
        );
        assert.deepEqual(scrolling, [], `${file} fits its body`);
      }
    });
  }

  // The calf's song (gameplay/quests.md "Friends' stories"): the offer, its Quest Details, the calf
  // following Ada, its arrival at the dark Echo Stone, the talk, the swim home, Marlo's call, the lit
  // stone and the smallest calf playing in front of the family. It fails on a Quest Details body that
  // scrolls.
  async function friendWhirlpool() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const progressOf = (model) => model.state.progress[3];
    const offered = () => {
      const model = flightModel(3);
      Object.assign(progressOf(model), {
        holodisk: true,
        questComplete: true,
        resolved: true,
        stage: 5,
      });
      // The chapter's own plan for the family ends with the flight it was made for.
      model.returnHome();
      model.startGalaxy(3);
      asLaterFlight(model.state.flight);
      model.state.dialogue = null;
      const family = located(model, "family");
      progressOf(model).known = [...new Set([...progressOf(model).known, "family"])];
      beside(model.state.flight, family, { x: -40, y: -40 });
      exploreAround(progressOf(model), [family, model.state.flight.player]);
      withoutEnemies(model.state.flight);
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:3:offer", "Talk opens Marlo's offer");
      return { family, model };
    };
    const accepted = () => {
      const scene = offered();
      scene.model.converse("accept");
      scene.model.closeInteraction();
      return scene;
    };
    const following = () => {
      const scene = accepted();
      const { flight } = scene.model.state;
      stepCalfStory(scene.model, flight.player);
      assert.ok(flight.friend?.follower?.following, "The calf follows Ada");
      const { player } = flight;
      for (let step = 1; step <= 60; step++) {
        stepCalfStory(scene.model, { x: player.x - 5 * step, y: player.y - 5 * step });
      }
      return scene;
    };
    const near = () => {
      const scene = accepted();
      besideEchoStone(scene.model, 260);
      return scene;
    };
    const arrived = () => {
      const scene = accepted();
      calfReachesStone(scene.model);
      assert.equal(progressOf(scene.model).friendStory.step, 1, "The calf reaches the stone");
      scene.model.state.dialogue = null;
      return scene;
    };
    const talking = () => {
      const scene = arrived();
      scene.model.interact();
      assert.equal(scene.model.state.dialogue?.context, "friend:3:talk:1", "Use opens the talk");
      return scene;
    };
    const leaving = () => {
      const scene = talking();
      const { flight } = scene.model.state;
      scene.model.converse("continue");
      scene.model.closeInteraction();
      for (let step = 0; step < 16; step++) {
        stepCalfStory(scene.model, flight.player);
      }
      assert.equal(progressOf(scene.model).friendStory.step, 2, "The calf swims home in view");
      return scene;
    };
    const calling = () => {
      const scene = leaving();
      const { flight } = scene.model.state;
      for (let step = 0; step < 600 && !scene.model.state.dialogue; step++) {
        stepCalfStory(scene.model, flight.player);
      }
      assert.equal(scene.model.state.dialogue?.context, "friend:3:call:3", "Marlo calls");
      return scene;
    };
    const lit = () => {
      const scene = calling();
      scene.model.converse("continue");
      scene.model.closeInteraction();
      assert.equal(progressOf(scene.model).friendStory.step, 4, "The call ends the story");
      return scene;
    };
    const playing = () => {
      const scene = lit();
      beside(scene.model.state.flight, scene.family, { x: -40, y: -70 });
      withoutEnemies(scene.model.state.flight);
      return scene;
    };
    const scenes = {
      arrived,
      calling,
      details: accepted,
      following,
      leaving,
      lit,
      near,
      offered,
      playing,
      talking,
    };
    const items = Object.entries(scenes).flatMap(([name, scene]) =>
      views.map((view) => ({ ...view, name, scene })),
    );
    await inTurn(items, async ({ insets, name, scene, viewport }) => {
      const file = `friend-whirlpool-${name}-${sizeName(insets, viewport)}`;
      await open(canonical(scene().model, file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      if (name === "details") {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        const quests = page.locator('[data-dialog="quests"]');
        await quests.waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await quests.locator('[data-quest-id="friend:3"]').click();
      }
      await page.waitForTimeout(600);
      await ctx.pageShot(`${file}.png`);
      if (name === "details") {
        const scrolling = await page.evaluate(() =>
          [...document.querySelectorAll("dialog[open] *, [data-dialog] *")]
            .filter(
              (node) =>
                node.clientHeight > 0 &&
                ["auto", "scroll"].includes(getComputedStyle(node).overflowY) &&
                node.scrollHeight > node.clientHeight + 1,
            )
            .map(({ className }) => String(className)),
        );
        assert.deepEqual(scrolling, [], `${file} fits its body`);
      }
    });
  }

  // The late letter (gameplay/quests.md "Friends' stories"): the offer, its Quest Details, the first
  // lamp, the drones at the middle one, the Last Lamp with Glim's ship, the talk, the ship on its way
  // and moored at the settlers' station. It fails on a Quest Details body that scrolls.
  async function friendAndromeda() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const story = (model) => model.state.progress[5].friendStory;
    const middle = ({ lamps }) => Math.floor(lamps.length / 2);
    const place = (model, at, offset) => {
      besidePlace(model, at);
      beside(model.state.flight, at, offset);
    };
    const offered = () => {
      const model = letterDue();
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:5:offer", "Talk opens Pip's offer");
      return model;
    };
    const drones = () => {
      const model = letterTaken();
      lightGlimLane(model, middle(glimLane(model.state.flight)));
      // A new flight finds the drones back at the middle lamp, which is still dark.
      model.returnHome();
      model.startGalaxy(5);
      model.state.dialogue = null;
      model.step(0.001, idle);
      const { flight } = model.state;
      const lane = glimLane(flight);
      beside(flight, lane.lamps[middle(lane)], { x: 130, y: 60 });
      syncFlightRegion(CONTENT, flight);
      assert.ok(flight.friend?.pack, "The drones wait at the middle lamp");
      return model;
    };
    const arrived = () => {
      const model = letterTaken();
      lightGlimLane(model);
      assert.equal(story(model).step, 1, "The last lamp ends the step");
      place(model, story(model).place, { x: 30, y: 70 });
      return model;
    };
    const talking = () => {
      const model = arrived();
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:5:talk:1", "Talk opens Glim's talk");
      return model;
    };
    const leaving = () => {
      const model = talking();
      model.converse("continue");
      model.closeInteraction();
      for (let step = 0; step < 24; step++) {
        model.step(0.05, idle);
      }
      withoutEnemies(model.state.flight);
      assert.equal(story(model).step, 2, "Glim's ship is on its way");
      return model;
    };
    const finished = (at) => {
      const model = letterTaken();
      const { progress } = model.state;
      const { flight } = model.state;
      progress[5].friendStory = { ...story(model), step: 4 };
      model.step(0.001, idle);
      if (at === "station") {
        const { station } = progress[5].andromeda;
        const site = worldStationById(flightStationContext(flight), ECONOMY, 5, station);
        place(model, site, { x: 150, y: 60 });
      } else {
        place(model, story(model).place, { x: 30, y: 70 });
      }
      return model;
    };
    const scenes = {
      arrived,
      details: letterTaken,
      drones,
      "finished-lamp": () => finished("lamp"),
      "finished-station": () => finished("station"),
      lamp: () => {
        const model = letterTaken();
        place(model, glimLane(model.state.flight).lamps[0], { x: 90, y: 20 });
        return model;
      },
      leaving,
      offered,
      talking,
    };
    const items = Object.entries(scenes).flatMap(([name, scene]) =>
      views.map((view) => ({ ...view, name, scene })),
    );
    await inTurn(items, async ({ insets, name, scene, viewport }) => {
      const file = `friend-andromeda-${name}-${sizeName(insets, viewport)}`;
      await open(canonical(scene(), file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      if (name === "details") {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        const quests = page.locator('[data-dialog="quests"]');
        await quests.waitFor({ state: "visible" });
        await quests.locator('[data-quest-id="friend:5"]').click();
      }
      await page.waitForTimeout(600);
      await ctx.pageShot(`${file}.png`);
      if (name === "details") {
        const scrolling = await page.evaluate(() =>
          [...document.querySelectorAll("dialog[open] *, [data-dialog] *")]
            .filter(
              (node) =>
                node.clientHeight > 0 &&
                ["auto", "scroll"].includes(getComputedStyle(node).overflowY) &&
                node.scrollHeight > node.clientHeight + 1,
            )
            .map(({ className }) => String(className)),
        );
        assert.deepEqual(scrolling, [], `${file} fits its body`);
      }
    });
  }

  // Reed's last ring (gameplay/quests.md "Friends' stories"): the offer, its Quest Details, Reed at
  // the green flag, behind Ada after the first ring, the talk, Reed at the last ring's rim, and the
  // Bobbin with its ribbons and Reed's glider. It fails on a Quest Details body that scrolls.
  async function friendNeedle() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const offered = () => {
      const model = flightModel(4);
      finishNeedleChapter(model);
      besideElderLoom(model);
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:4:offer", "Talk opens Reed's offer");
      return model;
    };
    const accepted = () => {
      const model = offered();
      model.converse("accept");
      model.closeInteraction();
      return model;
    };
    const flag = () => {
      const model = accepted();
      const { path } = bobbinOf(model);
      calmStep(model, { x: path[0].x - 90, y: path[0].y + 90 });
      return model;
    };
    const following = () => {
      const model = accepted();
      leadReed(model, () => model.state.flight.friend?.count === 1);
      return model;
    };
    const waiting = () => {
      const model = accepted();
      leadToTalk(model);
      assert.equal(model.state.progress[4].friendStory.step, 1, "Reed stops for the talk");
      return model;
    };
    const talking = () => {
      const model = waiting();
      model.interact();
      assert.equal(model.state.dialogue?.context, "friend:4:talk:1", "Talk opens with Reed");
      return model;
    };
    const bump = () => {
      const model = waiting();
      talkToReed(model);
      waitFor(model, () => model.state.flight.friend?.count === 1);
      return model;
    };
    const finished = () => {
      const model = bump();
      const { progress } = model.state;
      waitFor(model, () => progress[4].friendStory.step > 2);
      waitFor(model, () => model.state.dialogue !== null);
      model.converse("continue");
      assert.equal(progress[4].friendStory.step, 4, "The call ends the story");
      withoutEnemies(model.state.flight);
      return model;
    };
    const scenes = {
      bump,
      details: accepted,
      finished,
      flag,
      following,
      offered,
      talking,
      waiting,
    };
    const items = Object.entries(scenes).flatMap(([name, scene]) =>
      views.map((view) => ({ ...view, name, scene })),
    );
    await inTurn(items, async ({ insets, name, scene, viewport }) => {
      const file = `friend-needle-${name}-${sizeName(insets, viewport)}`;
      await open(canonical(scene(), file), { live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      if (name === "details") {
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-quests"]').click();
        const quests = page.locator('[data-dialog="quests"]');
        await quests.waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await quests.locator('[data-quest-id="friend:4"]').click();
      }
      await page.waitForTimeout(600);
      await ctx.pageShot(`${file}.png`);
      if (name === "finished" && insets) {
        // Reed is on the lap round the course, and flies back through its rings.
        await page.waitForTimeout(6000);
        await ctx.pageShot(`${file}-lap.png`);
      }
      if (name === "details") {
        const scrolling = await page.evaluate(() =>
          [...document.querySelectorAll("dialog[open] *, [data-dialog] *")]
            .filter(
              (node) =>
                node.clientHeight > 0 &&
                ["auto", "scroll"].includes(getComputedStyle(node).overflowY) &&
                node.scrollHeight > node.clientHeight + 1,
            )
            .map(({ className }) => String(className)),
        );
        assert.deepEqual(scrolling, [], `${file} fits its body`);
      }
    });
  }

  // Andromeda's nearest hostile station destroyed beside Ada (art/destruction.md "Profiles"): its
  // first bursts, its main burst, its sections apart and its Stardust after the release, at 720x360
  // and on the notched phone.
  async function stationDefeat() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const ages = { apart: 0.9, bursts: 0.2, main: 0.5, released: 1.3 };
    const defeated = (age) => {
      const model = flightModel(5);
      const { flight } = model.state;
      withoutEnemies(flight);
      const span = 200000;
      const away = ({ x, y }) => Math.hypot(x - flight.player.x, y - flight.player.y);
      const [site] = [
        ...hostileStationSites(
          { ...flightWorldContext(flight), galaxy: 5, geographySeed: flight.seed },
          {
            height: span,
            width: span,
            x: flight.player.x - span / 2,
            y: flight.player.y - span / 2,
          },
        ),
      ].sort((a, b) => away(a) - away(b));
      assert.ok(site, "Andromeda has a hostile station site");
      // Far enough that Ada clears the formation, which refuses to place over her.
      beside(flight, site, { x: 200, y: 0 });
      materializeHostileStationRegion(CONTENT, model.state.progress[5], flight, {
        height: 2,
        width: 2,
        x: site.x - 1,
        y: site.y - 1,
      });
      const station = flight.objects.find(({ id }) => id === site.id);
      assert.ok(station, "The hostile station materializes");
      hit(CONTENT, station.enemy.hp, null, station, flight, []);
      flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
      const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
      for (let step = 0; step < Math.round(age / 0.05); step++) {
        stepFlight(CONTENT, 0.05, idle, flight);
      }
      withoutEnemies(flight);
      assert.ok(
        flight.objects.some(({ kind }) => kind === "wreck"),
        "The destroyed station is a wreck",
      );
      return model;
    };
    await inTurn(
      Object.entries(ages).flatMap(([name, age]) => views.map((view) => ({ ...view, age, name }))),
      async ({ age, insets, name, viewport }) => {
        const file = `station-defeat-${name}-${sizeName(insets, viewport)}`;
        await open(canonical(defeated(age), file), { viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        await ctx.frames(file);
      },
    );
  }

  // The ring course clock (art/layout.md "HUD and overlays") in Needle at 720x360 and on the
  // notched phone, with every weapon and full resource counts: at zero before a first best time, and
  // mid-run with one. It fails if the clock touches another HUD part or leaves the top row.
  async function courseClock() {
    const views = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
    const runs = { first: { lit: 0 }, timed: { best: 987, lit: 2, seconds: 104.2 } };
    const build = ({ best, lit, seconds }) => {
      const model = flightModel(4);
      const { economy, flight, progress, tasks } = model.state;
      Object.assign(progress[4], { holodisk: true, questComplete: true, resolved: true });
      Object.assign(progress[4].needle, {
        approach: "independent",
        bobbinLit: 3,
        braidLit: 5,
        briefed: true,
        eyeLit: 6,
        met: true,
        practiceLit: 2,
        practiceThanked: true,
      });
      if (best !== undefined) {
        progress[4].courseBest = best;
      }
      tasks[4] = {
        cleanRun: true,
        id: "threadNeedle",
        kind: "activity",
        lit,
        place: "elderLoom",
        reward: 220,
        rewardIsFinal: true,
        ...(seconds === undefined ? {} : { seconds }),
      };
      economy.stardust = 44444;
      flight.cargo = 8888;
      flight.ownedWeapons = Object.keys(flight.ammo).filter((weapon) => weapon !== "laser");
      withoutEnemies(flight);
      const { gates } = needleCourses(flight).activity;
      const { point, tangent } = gates[lit];
      flight.player = { x: point.x - tangent.x * 90, y: point.y - tangent.y * 90 };
      syncFlightRegion(CONTENT, flight);
      withoutEnemies(flight);
      return model;
    };
    await inTurn(
      Object.entries(runs).flatMap(([name, run]) => views.map((view) => ({ ...view, name, run }))),
      async ({ insets, name, run, viewport }) => {
        const file = `course-clock-${name}-${sizeName(insets, viewport)}`;
        await open(canonical(build(run), file), { viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        await ctx.frames(file);
        const boxes = await ctx.page().evaluate(() => {
          const box = (node) => {
            const { bottom, left, right, top } = node.getBoundingClientRect();
            return { bottom, left, right, top };
          };
          const shown = [
            ...document.querySelectorAll(
              ".ada-status,.ada-pause,.ada-shield,.ada-weapon-selector button",
            ),
          ].filter((node) => node.offsetWidth > 0);
          return {
            clock: box(document.querySelector(".ada-course-clock")),
            others: shown.map(box),
          };
        });
        const { clock, others } = boxes;
        assert.ok(clock.right > clock.left, "The course clock shows");
        assert.ok(clock.bottom <= viewport.height * 0.15, "The course clock keeps to the top row");
        assert.ok(
          others.every(
            (other) =>
              other.right <= clock.left ||
              other.left >= clock.right ||
              other.bottom <= clock.top ||
              other.top >= clock.bottom,
          ),
          `The course clock clears the HUD: ${JSON.stringify(boxes)}`,
        );
      },
    );
  }

  // The charting line, with Ada crossing it in each galaxy.
  async function chartingLine() {
    await inTurn(ALL, async (galaxy) => {
      const model = flightModel(galaxy);
      const { flight } = model.state;
      flight.player = { x: CHARTING_RADIUS * Math.SQRT1_2, y: CHARTING_RADIUS * Math.SQRT1_2 };
      withoutEnemies(flight);
      await still(`charting-line-${galaxy}`, model);
    });
  }

  // Whirlpool's currents on the local map at 720x360, after a flight round the origin: the
  // farthest view shows none, the middle one lines and the closest one lines with chevrons.
  async function mapCurrents() {
    const model = flightModel(3);
    const progress = model.state.progress[3];
    model.state.prologueSeen = true;
    progress.opened = true;
    withoutEnemies(model.state.flight);
    const corners = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => ({
      x: 8000 * Math.cos((index * Math.PI) / 4),
      y: 8000 * Math.sin((index * Math.PI) / 4),
    }));
    for (let leg = 1; leg < corners.length; leg++) {
      progress.explored = recordFlownPath(progress.explored, corners[leg - 1], corners[leg]);
    }
    await ctx.openFixture(canonical(model, "map-currents"), {
      live: true,
      viewport: { height: 360, width: 720 },
    });
    const page = ctx.page();
    await page.clock.resume();
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-map"]').click();
    await page.locator('[data-dialog="map"]').waitFor();
    // Wheel deltas past the limit stop at it, so each view is reached from a zoom limit.
    const views = { farthest: [1000], middle: [1000, -200], closest: [-1000] };
    await inTurn(Object.entries(views), async ([view, deltas]) => {
      await page.mouse.move(360, 180);
      await inTurn(deltas, async (delta) => {
        await page.mouse.wheel(0, delta);
        await page.waitForTimeout(100);
      });
      await page.locator('.ada-map-tool[data-tool="recentre"]').click();
      await page.waitForTimeout(400);
      await ctx.pageShot(`map-currents-${view}.png`);
    });
  }

  // Points of interest at a mid exploration level (ada-0479, ada-0481, ada-0482): the wide loop
  // of map-explored, piloted through fresh chunks with the site counter held full and its pending
  // region alternating, so each step can search for an exploration site in either region. Then
  // the map at 800x360 and the counts of stations in the charting circle, mapped places by kind
  // and admitted sites by kind.
  function mapPoi(galaxy) {
    return async () => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      withoutEnemies(flight);
      const hold = { x: 0, y: 0 };
      const fly = (path) => {
        for (let leg = 1; leg < path.length; leg++) {
          const from = path[leg - 1];
          const to = path[leg];
          const length = Math.hypot(to.x - from.x, to.y - from.y);
          const steps = Math.max(1, Math.ceil(length / 400));
          const move = length ? { x: (to.x - from.x) / length, y: (to.y - from.y) / length } : hold;
          for (let step = 1; step <= steps; step++) {
            flight.player = {
              x: from.x + ((to.x - from.x) * step) / steps,
              y: from.y + ((to.y - from.y) * step) / steps,
            };
            flight.velocity = { x: 0, y: 0 };
            const grid = periodicWorldGrid(flightWorldContext(flight), CONTENT.tuning.chunkSize);
            flight.freshChunk = worldCellKey(grid, worldCellAt(grid, flight.player));
            const pacing = flight.exploration?.pacing;
            if (pacing) {
              const held = pacing.pending?.cell === "capture";
              const region = held
                ? pacing.pending.region === "near"
                  ? "far"
                  : "near"
                : (pacing.pending?.region ?? "near");
              flight.exploration.pacing = {
                ...pacing,
                freshSeconds: ROUTE_OPPORTUNITY_SECONDS,
                pending: { cell: "capture", region },
              };
            }
            model.state.dialogue = null;
            model.step(1 / 60, { aim: { x: 0, y: 0 }, move, throttle: 1, use: false });
            withoutEnemies(flight);
            flight.shots = [];
          }
        }
        flight.velocity = { x: 0, y: 0 };
        model.state.dialogue = null;
      };
      fly([{ ...flight.player }, { x: 9000, y: -3000 }, { x: 14000, y: 6000 }]);
      const loop = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((index) => ({
        x: 17000 * Math.cos((index * Math.PI) / 4),
        y: 17000 * Math.sin((index * Math.PI) / 4),
      }));
      fly([{ ...flight.player }, ...loop]);
      const name = `map-poi-${GALAXY_ID[galaxy]}`;
      const places = model.map?.places ?? [];
      const count = (entries, key) =>
        entries.reduce((totals, entry) => {
          totals[entry[key]] = (totals[entry[key]] ?? 0) + 1;
          return totals;
        }, {});
      const sites = Object.values(model.state.progress[galaxy].explorationSites ?? {}).map(
        (site) => ({ kind: typeof site === "boolean" ? "legacy" : site.kind }),
      );
      save(`${name}-counts.json`, {
        mapPlaces: count(places, "kind"),
        sites: { total: sites.length, ...count(sites, "kind") },
        stationsInChartingCircle: worldStationsNear(
          flightStationContext(flight),
          ECONOMY,
          galaxy,
          25000,
          { x: 0, y: 0 },
        ).length,
      });
      await open(canonical(model, name), { live: true, viewport: { height: 360, width: 800 } });
      const page = ctx.page();
      await page.clock.resume();
      await page.waitForTimeout(400);
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await page.locator('[data-dialog="map"]').waitFor();
      await page.waitForTimeout(400);
      await ctx.pageShot(`${name}-map.png`);
    };
  }

  // A station with a scan-posted job at 800x360, shown on the map and in flight.
  // Capture the same views in forced colours.
  async function mapLeads() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const model = flightModel(1);
    const flight = model.state.flight;
    withoutEnemies(flight);
    const [site] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
      (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    );
    assert.ok(site, "Sunflower has a seeded station");
    const station = ensureStation(CONTENT, site.id, flight);
    model.state.progress[1].stations.push(site.id);
    // The issuer off the view's left edge.
    beside(flight, station, { x: -560, y: 80 });
    model.step(1 / 60, idle);
    model.state.dialogue = null;
    withoutEnemies(flight);
    flight.shots = [];
    const spot = { x: Math.round(station.x + 3000), y: Math.round(station.y) };
    const boards = (model.state.jobs.boards[1] ??= {});
    boards[site.id] = [
      ...(boards[site.id] ?? []),
      {
        id: `lead:poi:1:${spot.x},${spot.y}:0`,
        item: JOB_POOL[1].craft[0],
        reward: 60,
        rewardIsFinal: true,
        station: site.id,
        target: { id: "", ...spot },
        type: "rescue",
      },
    ];
    await open(canonical(model, "map-leads"), {
      live: true,
      viewport: { height: 360, width: 800 },
    });
    const page = ctx.page();
    await page.clock.resume();
    const map = page.locator('[data-dialog="map"]');
    const tap = async (locator) => {
      const box = await locator.boundingBox();
      assert.ok(box, "The tapped control is laid out");
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    };
    const openMap = async () => {
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await map.waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    };
    await openMap();
    await ctx.pageShot("map-leads-1-map.png");
    const issuer = map.locator(`button[data-place="${site.id}"]`);
    if (await issuer.count()) {
      await tap(issuer);
      await page.waitForTimeout(300);
      await ctx.pageShot("map-leads-2-selected.png");
    }
    if (await map.isVisible()) {
      await page.locator('[data-action="map-close"]').click();
    }
    const resume = page.locator('[data-action="pause-resume"]');
    if (await resume.isVisible()) {
      await resume.click();
    }
    await page.waitForTimeout(600);
    await ctx.pageShot("map-leads-5-flight.png");
    await page.emulateMedia({ forcedColors: "active" });
    await page.waitForTimeout(300);
    await ctx.pageShot("map-leads-6-forced-flight.png");
    await openMap();
    await ctx.pageShot("map-leads-7-forced-map.png");
  }

  // The map follow-ups at 800x360: Phantom's flagship as the boss disc at the edge and the story
  // chip on the map, with the redrawn objective indicator. Andromeda's relay on the fog is a model test: its
  // resolved encounter has no short canonical fixture.
  async function mapFollowups() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const viewport = { height: 360, width: 800 };
    const openMap = async (page) => {
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await page.locator('[data-dialog="map"]').waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    };
    const shots = async (model, name) => {
      await open(canonical(model, name), { live: true, viewport });
      const page = ctx.page();
      await page.clock.resume();
      await page.waitForTimeout(400);
      await ctx.pageShot(`${name}-flight.png`);
      await openMap(page);
      await ctx.pageShot(`${name}-map.png`);
    };
    const phantom = flightModel(6);
    withoutEnemies(phantom.state.flight);
    phantom.step(1 / 60, idle);
    phantom.state.dialogue = null;
    phantomFlagship(phantom, { x: -620, y: -60 });
    await shots(phantom, "map-followups-flagship");
  }

  // Quest tracking (gameplay/quests.md "Tracked quest objective") at 800x360: Sunflower's story
  // step and a survey taken from the nearest jobs board, Ada between them. The flight, the Quests
  // list, the survey's and the story's Quest Details, a Track press where the build offers
  // one for the survey, then the list and the flight again.
  async function questTracking() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    const viewport = { height: 360, width: 800 };
    const model = flightModel(1);
    const { flight } = model.state;
    Object.assign(model.state.progress[1], { introduced: true, questItem: "food", stage: 1 });
    const issuer = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 })
      .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
      .find(({ id }) => {
        model.state.docked = id;
        return model.stationServices?.jobs;
      });
    assert.ok(issuer, "Sunflower has a seeded station with jobs");
    ensureStation(CONTENT, issuer.id, flight);
    const survey = model.jobBoard().find(({ type }) => type === "survey");
    assert.ok(survey, "The board offers a survey");
    assert.equal(model.acceptJob(survey.id), "accepted", "Ada takes the survey");
    model.undock();
    beside(flight, issuer, { x: -300, y: 120 });
    withoutEnemies(flight);
    flight.dangerFor = 0;
    model.step(1 / 60, idle);
    model.state.dialogue = null;
    withoutEnemies(flight);
    flight.shots = [];
    await open(canonical(model, "quest-tracking"), { live: true, viewport });
    const page = ctx.page();
    await page.clock.resume();
    await page.waitForTimeout(600);
    await ctx.pageShot("quest-tracking-1-flight.png");
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-quests"]').click();
    const quests = page.locator('[data-dialog="quests"]');
    await quests.waitFor({ state: "visible" });
    await page.waitForTimeout(300);
    await ctx.pageShot("quest-tracking-2-quests.png");
    await quests.locator('[data-quest-id^="job:1:"]').first().click();
    await page.waitForTimeout(300);
    await ctx.pageShot("quest-tracking-3-job.png");
    const track = page.getByRole("button", { exact: true, name: "Track" });
    if (await track.count()) {
      await track.first().click();
      await page.waitForTimeout(300);
    }
    await page.locator('[data-action="quest-back"]:visible').first().click();
    await page.waitForTimeout(300);
    await ctx.pageShot("quest-tracking-4-quests.png");
    await quests.locator('[data-quest-id^="story:1:"]').first().click();
    await page.waitForTimeout(300);
    await ctx.pageShot("quest-tracking-5-story.png");
    // Back out of Quests and the pause card to flight.
    const leave = async (turns) => {
      if (turns === 0 || !(await quests.isVisible())) {
        return;
      }
      await page
        .locator('[data-action="quest-back"]:visible, [data-action="quest-close"]:visible')
        .first()
        .click();
      await page.waitForTimeout(250);
      await leave(turns - 1);
    };
    await leave(3);
    const resume = page.locator('[data-action="pause-resume"]');
    if (await resume.isVisible()) {
      await resume.click();
    }
    await page.waitForTimeout(600);
    await ctx.pageShot("quest-tracking-6-flight.png");
  }

  async function questTrackingLabel() {
    const viewport = { height: 360, width: 800 };
    await inTurn(["edge", "world"], async (placement) => {
      const name = `quest-tracking-label-${placement}`;
      const model = flightModel(1);
      const { flight } = model.state;
      const [issuer] = stationsNear(ECONOMY, 1, 40000, flight.player);
      assert.ok(issuer, "A Sunflower station issues the tracked search");
      // The second target must be in the play area, away from the HUD and both sticks.
      const target = at(flight, placement === "edge" ? { x: 2400, y: 180 } : { x: 190, y: 30 });
      model.state.tasks[1] = {
        id: "capture-search",
        item: "a watering can",
        kind: "job",
        reward: 200,
        rewardIsFinal: true,
        spot: { x: target.x + 100, y: target.y + 100 },
        station: issuer.id,
        target: { ...target, id: "" },
        type: "search",
      };
      assert.equal(model.trackQuest("job:1:capture-search"), true);
      withoutEnemies(flight);
      flight.dangerFor = 0;
      await open(canonical(model, name), { live: true, viewport });
      const page = ctx.page();
      await page.clock.resume();
      const marker = page.locator('[data-target="job:capture-search:search"]');
      const label = marker.locator(".ada-penny-tracked");
      const quests = page.locator('[data-dialog="quests"]');
      const detail = quests.locator(".ada-quest-content");
      const stop = quests.getByRole("button", { exact: true, name: "Untrack" });
      const track = quests.getByRole("button", { exact: true, name: "Track" });
      const close = quests.locator('[data-action="quest-close"]:visible');

      await label.waitFor();
      assert.match(await label.textContent(), /Find a lost /u);
      await marker.click({ timeout: 5000 });
      await stop.waitFor();
      const fromChip = await detail.textContent();
      await close.click();
      await quests.waitFor({ state: "hidden" });
      const box = await label.boundingBox();
      assert.ok(box, "The Search area label is on screen");
      const hit = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      assert.equal(
        await page.evaluate(
          ({ x, y }) => Boolean(document.elementFromPoint(x, y)?.closest(".ada-penny-tracked")),
          hit,
        ),
        true,
        "The label centre receives the touch",
      );
      await page.touchscreen.tap(hit.x, hit.y);
      await stop.waitFor();
      assert.equal(await detail.textContent(), fromChip, "The chip and label open the same quest");
      await ctx.pageShot(`${name}-tracked.png`);
      const original = await stop.elementHandle();
      assert.ok(original, "The tracking toggle uses an attached native button");

      const tapTracking = async (from, to, offset) => {
        const bounds = await from.boundingBox();
        assert.ok(bounds);
        await page.touchscreen.tap(bounds.x + bounds.width * offset, bounds.y + bounds.height / 2);
        await to.waitFor();
        await page.waitForTimeout(60);
        assert.ok(await to.isVisible(), "A follow-up native click must not toggle back");
        assert.equal(await original.evaluate((node) => node.isConnected), true);
        assert.ok(await detail.isVisible(), "Tracking keeps the details open");
      };
      await tapTracking(stop, track, 0.5);
      await label.waitFor({ state: "hidden" });
      await ctx.pageShot(`${name}-stopped.png`);
      await tapTracking(track, stop, 0.08);
      await label.waitFor();
      await tapTracking(stop, track, 0.92);
      await label.waitFor({ state: "hidden" });
      await tapTracking(track, stop, 0.5);
      await tapTracking(stop, track, 0.5);
      await label.waitFor({ state: "hidden" });
      await page.waitForFunction(() => {
        const { flight } = JSON.parse(localStorage.getItem("ada-the-navigator.save") ?? "{}");
        return flight !== undefined && flight.track === undefined;
      });
      await close.click();
      await quests.waitFor({ state: "hidden" });
      assert.equal(await marker.count(), 0, "The stopped search marker stays gone in flight");
    });
  }

  // Chart sales (gameplay/quests.md "Chart sales") at 720x360, Ada beside Sunflower's nearest
  // station with two charted landmarks: "before" has both sold, as every chart was before chart
  // sales; "after" has both unsold. Each shows the Quests list, its chart row's details, the
  // Station welcome that Dock opens and the flight after Undock.
  async function chartSales() {
    const viewport = { height: 360, width: 720 };
    const fixture = (unsold) => {
      const model = flightModel(1);
      const { flight } = model.state;
      const [site] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
        (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
      );
      assert.ok(site, "Sunflower has a seeded station");
      const station = ensureStation(CONTENT, site.id, flight);
      model.state.progress[1].stations.push(site.id);
      const [first, second] = landmarkSites({}, 1);
      const charts = [first.id, second.id];
      model.state.progress[1].charted.push(...charts);
      if (unsold) {
        model.state.progress[1].unsoldCharts = [...charts];
      }
      beside(flight, station, { x: -120, y: -20 });
      withoutEnemies(flight);
      flight.dangerFor = 0;
      return canonical(model, `chart-sales-${unsold ? "after" : "before"}`);
    };
    await inTurn(["before", "after"], async (state) => {
      const shot = `chart-sales-${state}`;
      const serialized = fixture(state === "after");
      await open(serialized, { live: true, viewport });
      let page = ctx.page();
      await page.clock.resume();
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-quests"]').click();
      const quests = page.locator('[data-dialog="quests"]');
      await quests.waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await ctx.pageShot(`${shot}-1-quests.png`);
      const row = quests.locator('[data-quest-id="charts:1"]');
      assert.equal(await row.count(), state === "after" ? 1 : 0, `${state}: the chart row`);
      if (state === "after") {
        await row.click();
        await page.waitForTimeout(300);
        await ctx.pageShot(`${shot}-2-quest.png`);
      }
      // Dock from flight on a fresh load of the same fixture.
      await open(serialized, { live: true, viewport });
      page = ctx.page();
      await page.clock.resume();
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press("KeyE");
      const undock = page.locator('[data-station] [data-action="undock"] >> visible=true');
      await undock.waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      await ctx.pageShot(`${shot}-3-welcome.png`);
      await undock.click();
      await page.waitForTimeout(300);
      await ctx.pageShot(`${shot}-4-undocked.png`);
    });
  }

  // A station's target details card (art/layout.md "Target details") at 720x360 and on the
  // notched phone: Sunflower's nearest station 240 right and 60 up of Ada, outside docking range,
  // as a held delivery's tracked pickup (Quest, Untrack, Dock and Close) and as a tracked point
  // (Untrack, Dock and Close), and 600 right, off screen, as the same pickup with nothing tracked
  // (Quest, Track, Dock and Close). Saves target-card-<fixture>-<view>.png and target-card.json
  // with the card, the title, each footer face and the natural face width of each label Use, Quest,
  // Track and Close can show, in logical px, then fails on other footer labels, four faces off two
  // rows or three off one, a footer face other than one 48 high line, a label wider than a grid
  // column, a reachable set of three that would not fit one row (`widestThree`), a body that
  // scrolls, or a tracked badge that is missing when tracked, shown when untracked, other than
  // SPACING.markGap after the title text, or off centre with the title as one group.
  // `titleWraps` lists each station or landmark name that takes one title line alone and two with
  // the badge, which the card accepts. A one-row footer must centre as one group, BUTTON_GAP
  // apart with equal margins and Close last (`row`).
  async function targetCard() {
    const [
      { LANDMARK_SCAN_COPY },
      { TASK_GUIDANCE_COPY },
      { ANDROMEDA_CONVERSATIONS },
      {
        MINING_HUB_NAME,
        STATION_ALTERNATE_COLUMN_WORDS,
        STATION_EQUAL_INDEX_WORDS,
        STATION_NAME_WORDS,
      },
    ] = await Promise.all([
      import(new URL("../src/data/landmarkScanCopy.ts", import.meta.url)),
      import(new URL("../src/data/taskGuidance.ts", import.meta.url)),
      import(new URL("../src/data/andromeda.ts", import.meta.url)),
      import(new URL("../src/data/stationCopy.ts", import.meta.url)),
    ]);
    const { labels } = CONTENT;
    // Every generated station name (rules.md "Generic station labels") and landmark name.
    const placeNames = [
      ...new Set([
        MINING_HUB_NAME,
        ...STATION_EQUAL_INDEX_WORDS.map((word) => `${word} Station`),
        ...STATION_NAME_WORDS.flatMap((row, r) =>
          STATION_NAME_WORDS.flatMap((column, c) =>
            c === r ? [] : [`${c > r ? column : STATION_ALTERNATE_COLUMN_WORDS[c]} ${row} Station`],
          ),
        ),
        ...ALL.flatMap((galaxy) =>
          landmarkSites({}, galaxy).map((site) => landmarkLabel((key) => labels[key] ?? "", site)),
        ),
      ]),
    ].filter(Boolean);
    const offered = [
      "Quest",
      "Track",
      "Untrack",
      labels.close,
      ...["deliver", "deposit", "dock", "salvage", "talk", "tow", "use"].map((key) => labels[key]),
      LANDMARK_SCAN_COPY.action,
      TASK_GUIDANCE_COPY.repeat,
      ANDROMEDA_CONVERSATIONS.repaired.topicExit.label,
    ];
    const measures = [offered, placeNames];
    const fixture = (kind) => {
      const model = flightModel(1);
      const { flight } = model.state;
      const progress = model.state.progress[1];
      const [site, far] = worldStationsNear(flightStationContext(flight), ECONOMY, 1, 40000, {
        x: 0,
        y: 0,
      }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      assert.ok(site && far, "Sunflower has two seeded stations");
      const station = ensureStation(CONTENT, site.id, flight);
      ensureStation(CONTENT, far.id, flight);
      progress.stations.push(site.id, far.id);
      exploreAround(progress, [station, far]);
      withoutEnemies(flight);
      flight.dangerFor = 0;
      // An untracked target on screen has no marker, so the untracked pickup sits off screen.
      beside(flight, station, { x: kind === "four-track" ? 600 : 240, y: -60 });
      if (kind === "four" || kind === "four-track") {
        model.state.tasks[1] = {
          carrying: false,
          id: "target-card",
          item: "seeds",
          kind: "job",
          reward: 17,
          rewardIsFinal: true,
          station: site.id,
          target: { id: far.id, x: far.x, y: far.y },
          type: "delivery",
        };
        if (kind === "four") {
          assert.equal(model.trackQuest("job:1:target-card"), true);
        } else {
          delete flight.track;
        }
      } else {
        flight.track = { id: site.id, kind: "point" };
      }
      return { model, station: site.id };
    };
    const report = {};
    const problems = [];
    const expected = {
      four: ["Quest", "Untrack", labels.dock, labels.close],
      "four-track": ["Quest", "Track", labels.dock, labels.close],
      three: ["Untrack", labels.dock, labels.close],
    };
    await inTurn(Object.keys(expected), async (kind) => {
      await inTurn(
        [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW],
        async (view) => {
          const size = sizeName(view.insets, view.viewport);
          const name = `target-card-${kind}-${size}`;
          const { model, station } = fixture(kind);
          await open(canonical(model, name), { live: true, viewport: view.viewport });
          const page = ctx.page();
          if (view.insets) {
            await ctx.phoneInsets();
          }
          await page.clock.resume();
          const marker = page.locator(`.ada-penny-marker[data-target="${station}"]`);
          await marker.waitFor({ state: "visible" });
          await page.waitForTimeout(400);
          await marker.click();
          const card = page.locator('[data-dialog="resource"] >> visible=true').first();
          await card.waitFor({ state: "visible" });
          await page.waitForTimeout(400);
          await pauseClock(page);
          await ctx.pageShot(`${name}.png`);
          const measured = await card.evaluate((node, [texts, names]) => {
            const unit =
              Number(
                getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
              ) || 1;
            const round = (value) => Math.round(value * 100) / 100;
            const box = (element) => {
              const rect = element.getBoundingClientRect();
              return {
                height: round(rect.height / unit),
                width: round(rect.width / unit),
                x: round(rect.left / unit),
                y: round(rect.top / unit),
              };
            };
            // The footer's faces: the Kit footer group's shown children.
            const faces = [...node.querySelectorAll(".ada-action-footer > *")].filter(
              (face) => face.getClientRects().length > 0 && !face.closest("[hidden]"),
            );
            if (faces.length === 0) {
              throw new Error("The target card shows no footer faces");
            }
            // The label's lines: its text's line boxes, one top per line.
            const lines = (element) => {
              const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
              const tops = new Set();
              for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                const range = document.createRange();
                range.selectNodeContents(text);
                for (const rect of range.getClientRects()) {
                  tops.add(Math.round(rect.top));
                }
              }
              return tops.size;
            };
            // A face's width at its natural size, as the Kit measures it, with `text` as its
            // label: a copy of the first face, measured in the footer.
            const footer = faces[0].parentElement;
            const natural = (text) => {
              const copy = faces[0].cloneNode(true);
              const walker = document.createTreeWalker(
                copy.querySelector("button"),
                NodeFilter.SHOW_TEXT,
              );
              const label = walker.nextNode();
              label.nodeValue = text;
              for (let rest = walker.nextNode(); rest; rest = walker.nextNode()) {
                rest.nodeValue = "";
              }
              footer.setAttribute("data-ui-action-measuring", "");
              footer.append(copy);
              const width = copy.getBoundingClientRect().width / unit;
              copy.remove();
              footer.removeAttribute("data-ui-action-measuring");
              return round(width);
            };
            const scroll = node.querySelector(".ui-modal-body");
            // The title's text, its tracked badge and the card's inner centre.
            const heading = node.querySelector(".ada-detail-header");
            const range = document.createRange();
            range.selectNodeContents(heading);
            const textRects = [...range.getClientRects()].filter((rect) => rect.width > 0);
            const badge = heading.querySelector(".ada-tracked-badge");
            const lastLine = (() => {
              const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
              let last = null;
              for (let text = walker.nextNode(); text; text = walker.nextNode()) {
                if (text.nodeValue.trim()) {
                  last = text;
                }
              }
              const line = document.createRange();
              line.selectNodeContents(last);
              const rects = [...line.getClientRects()];
              return rects[rects.length - 1];
            })();
            const cardRect = node.getBoundingClientRect();
            // A copy of the tracked heading with each name, with and without its badge.
            const titleWraps = [];
            if (badge) {
              const copy = heading.cloneNode(true);
              copy.removeAttribute("id");
              copy.style.cssText = `position:absolute;visibility:hidden;width:${getComputedStyle(heading).width}`;
              heading.parentElement.append(copy);
              const label = copy.lastElementChild;
              const end = label.querySelector(".ada-tracked-title-end");
              const copyBadge = end.querySelector(".ada-tracked-badge");
              for (const name of names) {
                const words = name.match(/^(.*?)(\S+)$/u);
                label.firstChild.nodeValue = words[1];
                end.firstChild.nodeValue = words[2];
                const tracked = lines(copy);
                copyBadge.remove();
                const plain = lines(copy);
                end.append(copyBadge);
                if (tracked > plain) {
                  titleWraps.push(name);
                }
              }
              copy.remove();
            }
            const group = badge
              ? {
                  left: Math.min(...textRects.map((rect) => rect.left)),
                  right: badge.getBoundingClientRect().right,
                }
              : {
                  left: Math.min(...textRects.map((rect) => rect.left)),
                  right: Math.max(...textRects.map((rect) => rect.right)),
                };
            return {
              body: { client: scroll.clientHeight, scroll: scroll.scrollHeight },
              card: box(node),
              title: {
                badge: badge ? box(badge) : null,
                gap: badge
                  ? round((badge.getBoundingClientRect().left - lastLine.right) / unit)
                  : null,
                lines: lines(heading),
                offCentre: round(
                  ((group.left + group.right) / 2 - (cardRect.left + cardRect.right) / 2) / unit,
                ),
                text: heading.textContent,
              },
              titleWraps,
              faces: faces.map((face) => ({
                ...box(face),
                disabled: face.querySelector("button").disabled,
                label: face.querySelector("button").textContent.trim(),
                lines: lines(face.querySelector("button")),
              })),
              labels: Object.fromEntries(texts.map((text) => [text, natural(text)])),
            };
          }, measures);
          // Every reachable set of three (Close with two of Quest, Track or Untrack, and a Use
          // label) as one row of whole-px faces BUTTON_GAP apart, against the footer's width.
          const face = (label) => Math.ceil(measured.labels[label] - 0.01);
          const footerWidth = measured.card.width - 2 * CARD_CONTENT.padding;
          const uses = offered.filter(
            (label) => !["Quest", "Track", "Untrack", labels.close].includes(label),
          );
          const threes = [
            ...["Track", "Untrack"].map((track) => ["Quest", track]),
            ...uses.map((use) => ["Quest", use]),
            ...["Track", "Untrack"].flatMap((track) => uses.map((use) => [track, use])),
          ].map((pair) => {
            const set = [...pair, labels.close];
            return { labels: set, width: set.map(face).reduce((a, b) => a + b) + 2 * BUTTON_GAP };
          });
          const widestThree = threes.reduce((a, b) => (b.width > a.width ? b : a));
          measured.widestThree = { ...widestThree, footer: footerWidth };
          report[name] = measured;
          const shown = measured.faces.map(({ label }) => label);
          const rows = new Set(measured.faces.map(({ y }) => y)).size;
          // A one-row footer centres as one group (art/layout.md "Groups"): BUTTON_GAP between
          // faces and equal spare width each side, within the Kit's odd unit.
          const round2 = (value) => Math.round(value * 100) / 100;
          const row = [...measured.faces].sort((a, b) => a.x - b.x);
          const gaps = row
            .slice(1)
            .map((face, index) => round2(face.x - (row[index].x + row[index].width)));
          const margins = {
            left: round2(row[0].x - (measured.card.x + CARD_CONTENT.padding)),
            right: round2(
              measured.card.x +
                measured.card.width -
                CARD_CONTENT.padding -
                (row.at(-1).x + row.at(-1).width),
            ),
          };
          measured.row = { gaps, margins };
          problems.push(
            ...(rows !== 1 ||
            (gaps.every((gap) => Math.abs(gap - BUTTON_GAP) <= 0.5) &&
              Math.abs(margins.left - margins.right) <= 1.05 &&
              row.at(-1).label === labels.close)
              ? []
              : [
                  `${name}: the row is not centred as one group, Close last: ${JSON.stringify(measured.row)}`,
                ]),
            ...(JSON.stringify(shown) === JSON.stringify(expected[kind])
              ? []
              : [`${name}: the footer shows ${shown.join(", ")}`]),
            ...(rows === (shown.length === 4 ? 2 : 1)
              ? []
              : [`${name}: ${shown.length} faces take ${rows} rows`]),
            ...measured.faces
              .filter(({ height, lines }) => Math.abs(height - 48) > 0.05 || lines !== 1)
              .map(({ label }) => `${name}: ${label} is not one 48 high line`),
            ...(measured.body.scroll > measured.body.client + 1
              ? [`${name}: the body scrolls`]
              : []),
            ...(widestThree.width <= footerWidth
              ? []
              : [
                  `${name}: ${widestThree.labels.join(", ")} (${widestThree.width}) needs two rows`,
                ]),
            // Four faces fill the grid's columns: every label the card can show fits one.
            ...(shown.length === 4
              ? Object.entries(measured.labels)
                  .filter(([, width]) => width > measured.faces[0].width + 0.05)
                  .map(([label, width]) => `${name}: ${label} (${width}) is wider than a column`)
              : []),
            ...((measured.title.badge !== null) === shown.includes("Untrack")
              ? []
              : [`${name}: the tracked badge does not follow tracking`]),
            ...(measured.title.gap === null || Math.abs(measured.title.gap - SPACING.markGap) <= 0.5
              ? []
              : [`${name}: the badge is ${measured.title.gap} from the title`]),
            ...(Math.abs(measured.title.offCentre) <= 0.5
              ? []
              : [`${name}: the title is ${measured.title.offCentre} off centre`]),
          );
          save("target-card.json", { problems, report });
        },
      );
    });
    assert.deepEqual(problems, []);
  }

  // Chart sale tracking (gameplay/quests.md "Chart sales") on the notched phone:
  // Sunflower with two unsold charts and no station discovered. The chart row's Quest Details
  // stays open and updates through Track and Untrack. Back returns to the list, then the
  // flight and Local Map show the revealed station as the job-tinted objective.
  async function chartTrack() {
    const viewport = NOTCH_VIEW.viewport;
    const model = flightModel(1);
    const { flight } = model.state;
    const progress = model.state.progress[1];
    progress.stations = [];
    const [first, second] = landmarkSites({}, 1);
    progress.charted.push(first.id, second.id);
    progress.unsoldCharts = [first.id, second.id];
    withoutEnemies(flight);
    flight.dangerFor = 0;
    await open(canonical(model, "chart-track"), { live: true, viewport });
    await ctx.phoneInsets();
    const page = ctx.page();
    await page.clock.resume();
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-quests"]').click();
    const quests = page.locator('[data-dialog="quests"]');
    await quests.waitFor({ state: "visible" });
    await quests.locator('[data-quest-id="charts:1"]').click();
    const track = page.getByRole("button", { exact: true, name: "Track" });
    await track.waitFor();
    await page.waitForTimeout(300);
    await ctx.pageShot("chart-track-1-quest.png");
    const title = quests.locator(".ui-modal-title");
    const stop = page.getByRole("button", { exact: true, name: "Untrack" });
    await track.click();
    await stop.waitFor();
    assert.equal(await title.locator(".ada-tracked-badge").count(), 1);
    await ctx.pageShot("chart-track-1-tracked.png");
    await stop.click();
    await track.waitFor();
    assert.equal(await title.locator(".ada-tracked-badge").count(), 0);
    await track.press("Enter");
    await stop.waitFor();
    assert.equal(await stop.evaluate((button) => document.activeElement === button), true);
    await quests.locator('[data-action="quest-back"]:visible').click();
    await ctx.pageShot("chart-track-2-quests.png");
    // Back out of Quests and the pause card to flight.
    const leave = async (turns) => {
      if (turns === 0 || !(await quests.isVisible())) {
        return;
      }
      await page
        .locator('[data-action="quest-back"]:visible, [data-action="quest-close"]:visible')
        .first()
        .click();
      await page.waitForTimeout(250);
      await leave(turns - 1);
    };
    await leave(3);
    const resume = page.locator('[data-action="pause-resume"]');
    if (await resume.isVisible()) {
      await resume.click();
    }
    await page.waitForTimeout(600);
    await ctx.pageShot("chart-track-3-flight.png");
    await page.locator('[data-ui-navigation="pause"]').click();
    await page.locator('[data-action="pause-map"]').click();
    await page.locator('[data-dialog="map"]').waitFor({ state: "visible" });
    await page.waitForTimeout(400);
    await ctx.pageShot("chart-track-4-map.png");
  }

  // Focus order (game-policies "Controls and input"; tools/focus-order.ts): on each surface at
  // 1280x720 and 720x360, Tab from the first control in visual order reaches every control in
  // that order, rows left to right and top to bottom, with the close X last. Each set saves its
  // surfaces' expected and reached orders as <set>.json and fails on any mismatch.
  const FOCUS_VIEWS = [
    { name: "1280x720", viewport: { height: 720, width: 1280 } },
    { name: "720x360", viewport: { height: 360, width: 720 } },
  ];
  // The Map's order (art/map.md "Interaction"): tools, places in reading order, the Place panel,
  // Travel here, the footer, then the close X.
  const MAP_GROUPS = [
    { selector: ".ada-map-tools button" },
    { order: "centres", selector: ".ada-map-places button" },
    { selector: ".ada-map-panel" },
    { selector: '[data-action="map-travel"]' },
  ];
  function focusOrderRun(name) {
    const results = [];
    const record = (surface, error) =>
      results.push({ error: error.stack ?? String(error), passed: false, surface });
    return {
      /** Checks the surface under `scope` in each focus view, leaving the page at 1280x720. */
      async check(page, surface, options = {}) {
        await inTurn(FOCUS_VIEWS, async (view) => {
          await page.setViewportSize(view.viewport);
          await page.waitForTimeout(300);
          try {
            const result = await checkFocusOrder(page, surface, { scope: "body", ...options });
            results.push({ view: view.name, ...result });
          } catch (error) {
            record(`${surface} (${view.name})`, error);
          }
        });
        await page.setViewportSize(FOCUS_VIEWS[0].viewport);
        await page.waitForTimeout(200);
      },
      /** Runs one surface's steps; a failure is recorded and the run goes on. */
      async step(surface, run) {
        try {
          await run();
        } catch (error) {
          record(surface, error);
        }
      },
      finish() {
        save(`${name}.json`, results);
        const failed = results.filter(({ passed }) => !passed);
        assert.deepEqual(failed, [], `Focus order mismatches: ${JSON.stringify(failed, null, 1)}`);
      },
    };
  }
  // An action button, or the navigation disc in that mode.
  const visibleAction = (page, action) =>
    page.locator(
      `:is([data-action="${action}"], [data-ui-navigation="${action}"]) >> visible=true`,
    );
  /** Clicks `action`, then waits for `selector` to show. */
  async function openWith(page, action, selector) {
    await visibleAction(page, action).first().click();
    await page.locator(`${selector} >> visible=true`).first().waitFor({ state: "visible" });
    await page.waitForTimeout(300);
  }

  // The start screen, a first launch's storybook pages, and the Menu's cards from the start
  // screen of a saved game: Restart, Menu, Settings, Cheats with its galaxy reset confirmation, and
  // Achievements with its pager.
  async function focusOrderHome() {
    const run = focusOrderRun("focus-order");
    // The start screen's actions, then the HUD row left to right (Menu, then Exit where shown).
    const startGroups = [{ selector: ".ada-start *" }];
    // A storybook page (art/layout.md "Storybook page"): the text column while it scrolls, the
    // choices, Previous and the primary, then the HUD row left to right with Skip.
    const storyGroups = [{ selector: ".ada-story-panel :not(.ada-story-skip)" }];
    const first = await ctx.openHome(null);
    await run.step("start-new", async () => {
      await first.locator('.ada-start [data-action="start"]').waitFor({ state: "visible" });
      await run.check(first, "start-new", { groups: startGroups });
    });
    await run.step("story", async () => {
      await first.locator('.ada-start [data-action="start"]').click();
      const next = '.ada-story-panel:not([hidden]) [data-action="story-next"]';
      await first.locator(next).waitFor({ state: "visible" });
      await first.waitForTimeout(1500);
      await run.check(first, "story-first-page", { groups: storyGroups });
      await first.locator(next).click();
      await first.waitForTimeout(1500);
      await run.check(first, "story-second-page", { groups: storyGroups });
    });
    const page = await ctx.openHome(canonical(flightModel(1), "focus-order-home"));
    await page.locator('.ada-start [data-action="continue"]').waitFor({ state: "visible" });
    await run.step("start-saved", () => run.check(page, "start-saved", { groups: startGroups }));
    await run.step("restart", async () => {
      await openWith(page, "restart", '[data-dialog="restart"]');
      await run.check(page, "restart", { scope: '[data-dialog="restart"]' });
      await page.keyboard.press("Escape");
      await page.locator('[data-dialog="restart"]').waitFor({ state: "hidden" });
    });
    const menu = '[data-dialog="pause"][data-navigation="menu"]';
    await run.step("menu", async () => {
      await openWith(page, "menu", menu);
      await run.check(page, "menu", { scope: menu });
    });
    await run.step("settings", async () => {
      await openWith(page, "pause-settings", '[data-dialog="settings"]');
      // The switch rows read down each column, the left column first.
      await run.check(page, "settings", {
        groups: [
          { selector: '[data-settings-column="left"] *' },
          { selector: '[data-settings-column="right"] *' },
        ],
        scope: '[data-dialog="settings"]',
      });
      await visibleAction(page, "settings-close").click();
      await page.locator(menu).waitFor({ state: "visible" });
    });
    await run.step("cheats", async () => {
      await openWith(page, "pause-cheats", ".ada-cheats-card, [data-cheat]");
      const cheats = page.getByRole("dialog", { name: CHEAT_COPY.title, exact: true });
      await cheats.evaluate((node) => node.setAttribute("data-focus-order-scope", ""));
      await run.check(page, "cheats", {
        groups: columnGroups("[data-focus-order-scope] .ui-modal-content > .ui-layout-columns"),
        scope: "[data-focus-order-scope]",
      });
      await cheats.locator('[data-cheat="resetGalaxy"]').click();
      const reset = '[data-dialog="reset-galaxy"]';
      await page.locator(reset).waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await run.check(page, "reset-galaxy", { scope: reset });
      await visibleAction(page, "reset-galaxy-cancel").click();
      await page.locator(reset).waitFor({ state: "hidden" });
      await cheats.evaluate((node) => node.removeAttribute("data-focus-order-scope"));
      await visibleAction(page, "dismiss-cheats").click();
      await page.locator(menu).waitFor({ state: "visible" });
    });
    await run.step("achievements", async () => {
      await openWith(page, "pause-achievements", '[data-dialog="achievements"]');
      await run.check(page, "achievements", { scope: '[data-dialog="achievements"]' });
      await visibleAction(page, "achievements-next").click();
      await page.waitForTimeout(300);
      await run.check(page, "achievements-second-page", {
        scope: '[data-dialog="achievements"]',
      });
    });
    run.finish();
  }

  // In flight with two delivery jobs and Scattershot: the HUD, Paused, the Ship card and the
  // detail cards it opens, Quests with its pager and a job's detail, the Map and Galaxies.
  async function focusOrderFlight() {
    const run = focusOrderRun("focus-order-flight");
    const model = twoJobs();
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    const flight = model.state.flight;
    flight.objects = [];
    flight.ownedWeapons = [...new Set([...flight.ownedWeapons, "scattershot"])];
    flight.ammo.scattershot = Math.max(flight.ammo.scattershot, 20);
    await ctx.openFixture(canonical(model, "focus-order-flight"), { live: true });
    const page = ctx.page();
    await page.clock.resume();
    await page.locator(".ada-weapon-group > .ada-weapon").first().waitFor({ state: "visible" });
    // The HUD's order: the top row (pause, the status pill, then the weapons), the conversation
    // box, the shield pill, then the edge markers, with the opening line in the box and a job's
    // marker at the edge, held on a paused clock.
    await run.step("hud", async () => {
      await page.locator(".ada-conversation:not([hidden])").waitFor({ state: "visible" });
      await page.locator(".ada-penny-marker >> visible=true").first().waitFor();
      await pauseClock(page);
      await run.check(page, "hud", {
        groups: [
          { selector: '[data-ui-navigation="pause"], .ada-status *, .ada-weapon-group *' },
          { selector: ".ada-conversation, .ada-conversation *" },
          { selector: ".ada-shield, .ada-shield *" },
          { selector: ".ada-penny-markers *" },
        ],
        scope: [
          '[data-ui-navigation="pause"]',
          ".ada-status",
          ".ada-weapon-group",
          ".ada-conversation",
          ".ada-shield",
          ".ada-penny-markers",
        ].join(", "),
      });
      await page.clock.resume();
    });
    const pause = '[data-dialog="pause"]';
    const ship = '[data-dialog="ship"]';
    await run.step("paused", async () => {
      await openWith(page, "pause", pause);
      await run.check(page, "paused", {
        groups: columnGroups(`${pause} .ui-layout-columns`),
        scope: pause,
      });
    });
    await run.step("ship", async () => {
      await openWith(page, "pause-ship", ship);
      await run.check(page, "ship", {
        groups: columnGroups(`${ship} .ada-ship-sections`, 5),
        scope: ship,
      });
    });
    const detail = async (surface, item, dialog, dismiss) => {
      await run.step(surface, async () => {
        await page.locator(`${ship} [data-item${item}]`).first().click();
        await page.locator(`${dialog} >> visible=true`).first().waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        const scope = page.locator(`${dialog} >> visible=true`).first();
        await scope.evaluate((node) => node.setAttribute("data-focus-order-scope", ""));
        await run.check(page, surface, { scope: "[data-focus-order-scope]" });
        await scope.evaluate((node) => node.removeAttribute("data-focus-order-scope"));
        await visibleAction(page, dismiss).click();
        await page.locator(ship).waitFor({ state: "visible" });
      });
    };
    await detail(
      "resource",
      '="resource:stardust"',
      '[data-dialog="resource"]',
      "dismiss-resource",
    );
    await detail(
      "weapon-detail",
      '^="weapon:"',
      '[role="dialog"]:has([data-action="dismiss-weapon-detail"])',
      "dismiss-weapon-detail",
    );
    await detail(
      "ship-paint",
      '="equipment:paint"',
      '[data-dialog="ship-paint"]',
      "dismiss-ship-paint",
    );
    await run.step("quests", async () => {
      await visibleAction(page, "back-ship").click();
      await page.locator(pause).waitFor({ state: "visible" });
      await openWith(page, "pause-quests", ".ada-quests-screen");
      await run.check(page, "quests", { scope: ".ada-quests-screen" });
      await page
        .locator('.ada-quests-screen [data-quest-id]:not([data-quest-id^="story"])')
        .first()
        .click();
      await visibleAction(page, "quest-back").waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await run.check(page, "quest-detail", { scope: ".ada-quests-screen" });
      await visibleAction(page, "quest-back").click();
      await page.waitForTimeout(300);
      await page.keyboard.press("Escape");
      await page.locator(pause).waitFor({ state: "visible" });
    });
    await run.step("map", async () => {
      await openWith(page, "pause-map", '[data-dialog="map"]');
      await page.waitForTimeout(400);
      await run.check(page, "map", { groups: MAP_GROUPS, scope: '[data-dialog="map"]' });
    });
    await run.step("galaxies", async () => {
      await openWith(page, "map-galaxies", '[data-dialog="galaxies"]');
      await page.waitForTimeout(400);
      // Gameplay's order: the markers in route order, left to right, then Earth, the destination
      // action and the close X.
      await run.check(page, "galaxies", {
        groups: [
          { order: "across", selector: ".ada-route-marker:not([data-earth])" },
          { selector: ".ada-route-marker[data-earth]" },
        ],
        scope: '[data-dialog="galaxies"]',
      });
    });
    run.finish();
  }

  // Docked at Cartwheel's hub with its introduction due in Talk: the welcome page, Talk's
  // choices, the Shop, Jobs and Trade, and a purchase confirmation; then Drop's confirmation
  // at Sunflower's nearest station.
  async function focusOrderStation() {
    const run = focusOrderRun("focus-order-station");
    const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    hub.state.progress[2].opened = true;
    hub.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, hub);
    hub.state.economy.stardust = 2000;
    hub.state.flight.dangerFor = 0;
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
    await ctx.openFixture(canonical(hub, "focus-order-station"), { live: true });
    const page = ctx.page();
    await page.clock.resume();
    const station = "[data-station]";
    await visibleAction(page, "undock").waitFor({ state: "visible" });
    await page.waitForTimeout(300);
    await run.step("station-welcome", () => run.check(page, "station-welcome", { scope: station }));
    await inTurn(["talk", "shop", "jobs", "exchange"], (name) =>
      run.step(`station-${name}`, async () => {
        await visibleAction(page, `open-${name}`).click();
        await page.waitForTimeout(500);
        await run.check(page, `station-${name}`, {
          groups: columnGroups(`${station} .ada-station-panes`, 5),
          scope: station,
        });
      }),
    );
    await run.step("purchase-confirm", async () => {
      await visibleAction(page, "open-shop").click();
      await page
        .locator(".ada-shop-row:has(.ada-price):not(:disabled) >> visible=true")
        .first()
        .click();
      await page.locator("[data-station-confirm]").waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await assertStationConfirmOnTop(page, "in purchase-confirm");
      await run.check(page, "purchase-confirm", { scope: "[data-station-confirm]" });
    });
    await run.step("drop-confirm", async () => {
      const model = stationModel(1);
      const [docked, target] = worldStationsNear(
        flightStationContext(model.state.flight),
        ECONOMY,
        1,
        40000,
        { x: 0, y: 0 },
      ).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
      model.state.docked = docked.id;
      model.state.progress[1].stations = [docked.id];
      model.state.tasks = {
        1: {
          id: "job:focus-order-drop",
          item: "a crate of seedling trays",
          kind: "job",
          reward: 20,
          rewardIsFinal: true,
          station: docked.id,
          target: { id: target.id, x: target.x, y: target.y },
          type: "delivery",
        },
      };
      await ctx.openFixture(canonical(model, "focus-order-drop"), { live: true });
      const dropPage = ctx.page();
      await dropPage.clock.resume();
      await visibleAction(dropPage, "open-jobs").click();
      await dropPage.locator('[data-job*="focus-order-drop"]').click();
      await visibleAction(dropPage, "drop-confirm").waitFor({ state: "visible" });
      await dropPage.waitForTimeout(300);
      const scope = dropPage.locator(
        '[role="dialog"]:has([data-action="drop-confirm"]) >> visible=true',
      );
      await scope.first().evaluate((node) => node.setAttribute("data-focus-order-scope", ""));
      await run.check(dropPage, "drop-confirm", { scope: "[data-focus-order-scope]" });
    });
    run.finish();
  }

  // Pause keyboard (game-policies "Controls and input", gc-0016 D2): at 1280x720 and 720x360,
  // Escape opens Pause from flight; on every Pause surface the arrow keys step focus through the
  // same order Tab takes (ArrowDown and ArrowRight forward, ArrowUp and ArrowLeft back, wrapping);
  // Enter and Space activate the focused control; Escape backs out one layer and restores focus
  // to the control that opened it, and on Pause resumes. Each set saves its results as
  // <set>.json and fails on any miss.
  function pauseKeyboardRun(name) {
    const results = [];
    const fail = (view, surface, error) =>
      results.push({ error: error.stack ?? String(error), passed: false, surface, view });
    return {
      /** The arrow keys' order on the surface under `scope`, each key from its first control. */
      async arrows(page, view, surface, { keys = ["ArrowDown", "ArrowUp"], ...options } = {}) {
        await inTurn(keys, async (key) => {
          try {
            const result = await checkFocusOrder(page, surface, { key, scope: "body", ...options });
            results.push({ view, ...result });
          } catch (error) {
            fail(view, `${surface} ${key}`, error);
          }
        });
      },
      /** Runs one surface's steps; a failure is recorded and the run goes on. */
      async step(view, surface, run) {
        try {
          await run();
          results.push({ passed: true, surface, view });
        } catch (error) {
          fail(view, surface, error);
        }
      },
      finish() {
        save(`${name}.json`, results);
        const failed = results.filter(({ passed }) => !passed);
        assert.deepEqual(failed, [], `Pause keyboard misses: ${JSON.stringify(failed, null, 1)}`);
      },
    };
  }
  /** The focused control's action, item, cheat, label or tag. */
  const focusName = (page) =>
    page.evaluate(() => {
      const active = document.activeElement;
      return active instanceof HTMLElement
        ? (active.dataset.action ??
            active.dataset.item ??
            active.dataset.cheat ??
            active.getAttribute("aria-label") ??
            active.tagName.toLowerCase())
        : "none";
    });
  const focusMatches = (page, selector) =>
    page.evaluate((match) => document.activeElement?.matches(match) ?? false, selector);
  /** Presses ArrowDown until focus is on `selector`, at most `left` more times. */
  async function arrowTo(page, selector, left = 40) {
    if (await focusMatches(page, selector)) {
      return;
    }
    if (left === 0) {
      throw new Error(`ArrowDown never reached ${selector}; focus is on ${await focusName(page)}`);
    }
    await page.keyboard.press("ArrowDown");
    await arrowTo(page, selector, left - 1);
  }
  const shows = async (page, selector) => {
    await page.locator(`${selector} >> visible=true`).first().waitFor({ state: "visible" });
    await page.waitForTimeout(300);
  };
  /** Arrows to `selector`, presses `key` (Enter or Space) and waits for `opened` to show. */
  async function keyOpen(page, selector, key, opened) {
    await arrowTo(page, selector);
    await page.keyboard.press(key);
    await shows(page, opened);
  }
  /** Presses Escape, waits for `shown` and checks focus returned to `focus`. */
  async function escapeTo(page, shown, focus) {
    await page.keyboard.press("Escape");
    await shows(page, shown);
    if (focus !== undefined && !(await focusMatches(page, focus))) {
      throw new Error(`Escape restored focus to ${await focusName(page)}, not ${focus}`);
    }
  }

  // In flight with two delivery jobs and Scattershot, at each size: Escape opens Pause; then
  // Paused, the Ship card and a detail card, Quests, the Map and Galaxies, Achievements, Settings
  // with a switch, Cheats with its galaxy reset confirmation, Escape resuming from Pause, Back to
  // title, and the start screen's Menu with its Settings.
  async function pauseKeyboard() {
    const run = pauseKeyboardRun("pause-keyboard");
    const model = twoJobs();
    model.state.prologueSeen = true;
    model.state.progress[1].opened = true;
    const flight = model.state.flight;
    flight.objects = [];
    flight.ownedWeapons = [...new Set([...flight.ownedWeapons, "scattershot"])];
    flight.ammo.scattershot = Math.max(flight.ammo.scattershot, 20);
    const serialized = canonical(model, "pause-keyboard");
    const pause = '[data-dialog="pause"]';
    const ship = '[data-dialog="ship"]';
    const map = '[data-dialog="map"]';
    const settings = '[data-dialog="settings"]';
    const menu = '[data-dialog="pause"][data-navigation="menu"]';
    const action = (id) => `:is([data-action="${id}"], [data-ui-navigation="${id}"])`;
    await inTurn(FOCUS_VIEWS, async ({ name: view, viewport }) => {
      await ctx.openFixture(serialized, { live: true, viewport });
      const page = ctx.page();
      await page.clock.resume();
      await page.locator(".ada-weapon-group > .ada-weapon").first().waitFor({ state: "visible" });
      await page.waitForTimeout(500);
      await run.step(view, "escape-opens-pause", async () => {
        await page.keyboard.press("Escape");
        await shows(page, pause);
      });
      await run.arrows(page, view, "paused", {
        groups: columnGroups(`${pause} .ui-layout-columns`),
        keys: ["ArrowDown", "ArrowUp", "ArrowRight", "ArrowLeft"],
        scope: pause,
      });
      await run.step(view, "ship-enter", async () => {
        await keyOpen(page, action("pause-ship"), "Enter", ship);
      });
      await run.arrows(page, view, "ship", {
        groups: columnGroups(`${ship} .ada-ship-sections`, 5),
        scope: ship,
      });
      await run.step(view, "resource-space", async () => {
        await keyOpen(page, '[data-item="resource:stardust"]', " ", '[data-dialog="resource"]');
        await escapeTo(page, ship, '[data-item="resource:stardust"]');
        await escapeTo(page, pause, action("pause-ship"));
      });
      await run.step(view, "quests-space", async () => {
        await keyOpen(page, action("pause-quests"), " ", ".ada-quests-screen");
      });
      await run.arrows(page, view, "quests", { scope: ".ada-quests-screen" });
      await run.step(view, "quests-escape", () => escapeTo(page, pause, action("pause-quests")));
      await run.step(view, "map-enter", () => keyOpen(page, action("pause-map"), "Enter", map));
      await run.arrows(page, view, "map", { groups: MAP_GROUPS, scope: '[data-dialog="map"]' });
      await run.step(view, "galaxies-enter", async () => {
        await keyOpen(page, action("map-galaxies"), "Enter", '[data-dialog="galaxies"]');
      });
      // Left and Right step the route chart's galaxy, a key the chart owns.
      await run.arrows(page, view, "galaxies", {
        groups: [
          { order: "across", selector: ".ada-route-marker:not([data-earth])" },
          { selector: ".ada-route-marker[data-earth]" },
        ],
        scope: '[data-dialog="galaxies"]',
      });
      await run.step(view, "galaxies-escape", async () => {
        await escapeTo(page, map, action("map-galaxies"));
        await escapeTo(page, pause, action("pause-map"));
      });
      await run.step(view, "achievements-enter", async () => {
        await keyOpen(page, action("pause-achievements"), "Enter", '[data-dialog="achievements"]');
      });
      await run.arrows(page, view, "achievements", { scope: '[data-dialog="achievements"]' });
      await run.step(view, "achievements-escape", () =>
        escapeTo(page, pause, action("pause-achievements")),
      );
      await run.step(view, "settings-space", () =>
        keyOpen(page, action("pause-settings"), " ", settings),
      );
      await run.arrows(page, view, "settings", {
        groups: [
          { selector: '[data-settings-column="left"] *' },
          { selector: '[data-settings-column="right"] *' },
        ],
        scope: settings,
      });
      // Each distinct Enter or Space press toggles a focused switch once.
      await run.step(view, "settings-switch", async () => {
        const toggle = `${settings} [role="switch"]`;
        await arrowTo(page, toggle);
        const checked = () =>
          page.evaluate(() => document.activeElement?.getAttribute("aria-checked"));
        const before = await checked();
        await page.keyboard.press(" ");
        await page.waitForTimeout(200);
        const spaced = await checked();
        await page.keyboard.press("Enter");
        await page.waitForTimeout(200);
        const entered = await checked();
        assert.notEqual(spaced, before, "Space toggles the focused switch");
        assert.equal(entered, before, "Enter toggles it back");
        await escapeTo(page, pause, action("pause-settings"));
      });
      await run.step(view, "cheats-enter", () =>
        keyOpen(page, action("pause-cheats"), "Enter", ".ada-cheats-card, [data-cheat]"),
      );
      const cheats = page.getByRole("dialog", { name: CHEAT_COPY.title, exact: true });
      await run.step(view, "cheats-scope", () =>
        cheats.evaluate((node) => node.setAttribute("data-focus-order-scope", "")),
      );
      await run.arrows(page, view, "cheats", {
        groups: columnGroups("[data-focus-order-scope] .ui-modal-content > .ui-layout-columns"),
        scope: "[data-focus-order-scope]",
      });
      const reset = '[data-dialog="reset-galaxy"]';
      await run.step(view, "reset-galaxy-enter", () =>
        keyOpen(page, '[data-cheat="resetGalaxy"]', "Enter", reset),
      );
      await run.arrows(page, view, "reset-galaxy", { scope: reset });
      await run.step(view, "reset-galaxy-escape", async () => {
        await escapeTo(page, "[data-focus-order-scope]", '[data-cheat="resetGalaxy"]');
        await cheats.evaluate((node) => node.removeAttribute("data-focus-order-scope"));
        await escapeTo(page, pause, action("pause-cheats"));
      });
      await run.step(view, "escape-resumes", async () => {
        await page.keyboard.press("Escape");
        await page.locator(pause).waitFor({ state: "hidden" });
        await page.locator(`${action("pause")} >> visible=true`).waitFor({ state: "visible" });
        await page.waitForTimeout(300);
        await page.keyboard.press("Escape");
        await shows(page, pause);
      });
      await run.step(view, "back-to-title-enter", async () => {
        await keyOpen(
          page,
          action("pause-backToTitle"),
          "Enter",
          `.ada-start ${action("continue")}`,
        );
        await waitForWarpEnd(page);
      });
      await run.step(view, "start-escape-menu", async () => {
        await page.keyboard.press("Escape");
        await shows(page, menu);
      });
      await run.arrows(page, view, "menu", { scope: menu });
      await run.step(view, "pause-settings", async () => {
        await keyOpen(page, action("pause-settings"), "Enter", settings);
        await escapeTo(page, menu, action("pause-settings"));
        await page.keyboard.press("Escape");
        await page.locator(menu).waitFor({ state: "hidden" });
      });
    });
    run.finish();
  }

  // Docked at Cartwheel's hub, at each size: the arrow keys on the welcome and each pane, Enter
  // opening a pane, Escape from a pane back to the welcome, Escape on the welcome undocking
  // (art/shop.md), then Escape in flight opening Pause.
  async function pauseKeyboardStation() {
    const run = pauseKeyboardRun("pause-keyboard-station");
    const hub = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(hub.state, { prologueSeen: true, started: true, unlocked: [1, 2] });
    hub.state.progress[2].opened = true;
    hub.startGalaxy(2);
    visitCartwheelHubFixture(CONTENT, hub);
    hub.state.economy.stardust = 2000;
    hub.state.flight.dangerFor = 0;
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: true });
    assert.equal(hub.state.docked, "hub", "The fixture docks at the hub");
    const serialized = canonical(hub, "pause-keyboard-station");
    const station = "[data-station]";
    await inTurn(FOCUS_VIEWS, async ({ name: view, viewport }) => {
      await ctx.openFixture(serialized, { live: true, viewport });
      const page = ctx.page();
      await page.clock.resume();
      await visibleAction(page, "undock").waitFor({ state: "visible" });
      await page.waitForTimeout(300);
      await run.arrows(page, view, "station-welcome", { scope: station });
      await inTurn(["shop", "jobs", "exchange"], async (pane) => {
        await run.step(view, `station-${pane}-enter`, () =>
          keyOpen(page, `[data-action="open-${pane}"]`, "Enter", `[data-dialog="${pane}"]`),
        );
        await run.arrows(page, view, `station-${pane}`, {
          groups: columnGroups(`${station} .ada-station-panes`, 5),
          scope: station,
        });
        await run.step(view, `station-${pane}-escape`, () =>
          escapeTo(page, '[data-dialog="station"]', `[data-action="open-${pane}"]`),
        );
      });
      await run.step(view, "station-escape-undocks", async () => {
        await page.keyboard.press("Escape");
        await page.locator(station).waitFor({ state: "hidden" });
        await page.waitForTimeout(500);
        await page.keyboard.press("Escape");
        await shows(page, '[data-dialog="pause"]');
      });
    });
    run.finish();
  }

  // The Kit update offer card (src/ui/updateCard.ts) through the real update path, at 720x360 and
  // on the notched phone: after the first install, the deployed pointer (/.game-kit/build.json)
  // names a new version whose manifest lists the same files, so staging copies every entry by
  // digest. Continue leaves the start screen, which asks for an update check; the clock runs past
  // the shared check cooldown, the build stages and the card opens over the flight. Saves
  // update-card-<view>.png open, with the card focused as it opens, and
  // update-card-<view>-focus.png after Tab gives a control keyboard focus, and update-card.json
  // with each footer button's box in logical px, then fails unless each button takes the width Kit
  // arranged for it, BUTTON_GAP apart, and Update now closes the card.
  const UPDATE_CARD_VIEWS = [
    { insets: false, name: "720x360", viewport: { height: 360, width: 720 } },
    { insets: true, name: NOTCH_VIEW.name, viewport: NOTCH_VIEW.viewport },
  ];
  async function updateCard() {
    const serialized = canonical(flightModel(1), "update-card");
    const report = {};
    await inTurn(UPDATE_CARD_VIEWS, async ({ insets, name, viewport }) => {
      const page = await ctx.openHome(serialized, { viewport });
      if (insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      const pointer = await page.evaluate(async (url) => {
        const response = await fetch(url, { cache: "no-store" });
        return response.json();
      }, BUILD_POINTER_URL);
      const manifest = await page.evaluate(async (url) => {
        const response = await fetch(url, { cache: "no-store" });
        return response.json();
      }, pointer.manifest);
      // A version the device has not seen, of the same 16 hex digits.
      const version = [...pointer.version].reverse().join("");
      assert.notEqual(version, pointer.version, "The staged version differs from the active one");
      const manifestUrl = buildManifestUrl(version);
      const json = (body) => ({ body: JSON.stringify(body), contentType: "application/json" });
      // Routed on the context, so the service worker's requests take them too.
      await page
        .context()
        .route(`**${BUILD_POINTER_URL}`, (route) =>
          route.fulfill(json({ ...pointer, manifest: manifestUrl, version })),
        );
      await page
        .context()
        .route(`**${manifestUrl}`, (route) => route.fulfill(json({ ...manifest, version })));
      await page.locator('.ada-start [data-action="continue"]').click();
      await page.locator('#game-status[data-mode="space"]').waitFor({ state: "attached" });
      await page.clock.fastForward("01:05");
      const card = page.locator(".ada-update-modal:not([hidden]) .ada-card");
      await card.waitFor({ state: "visible", timeout: 60000 });
      await page.waitForTimeout(500);
      await ctx.pageShot(`update-card-${name}.png`);
      // The footer's buttons, which the Kit footer group places itself, in logical px.
      const { buttons, gap } = await card.evaluate((node) => {
        const unit =
          Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) ||
          1;
        const round = (value) => Math.round(value * 100) / 100;
        const placed = [...node.querySelectorAll(".ada-action-footer > .ui-action:not([hidden])")];
        const rects = placed.map((button) => button.getBoundingClientRect());
        return {
          buttons: placed.map((button, index) => ({
            arranged: Number(button.style.getPropertyValue("--ui-action-width")),
            height: round(rects[index].height / unit),
            label: button.textContent.trim(),
            width: round(rects[index].width / unit),
            x: round(rects[index].left / unit),
          })),
          gap: rects.length === 2 ? round((rects[1].left - rects[0].right) / unit) : null,
        };
      });
      report[name] = { buttons, gap };
      save("update-card.json", report);
      assert.equal(buttons.length, 2, `The update card's footer places two buttons at ${name}`);
      // Within one 1/64 CSS px layout unit of the arrangement.
      for (const button of buttons) {
        assert.ok(
          Math.abs(button.width - button.arranged) <= 0.02,
          `${button.label} takes its arranged ${button.arranged} at ${name}: ${button.width}`,
        );
      }
      assert.ok(
        Math.abs(gap - BUTTON_GAP) <= 0.02,
        `The update card's buttons are ${BUTTON_GAP} apart at ${name}: ${gap}`,
      );
      // Update now carries the Kit button role mark, which draws Ada's primary face; Cancel does
      // not.
      const roles = await card.evaluate((node) =>
        [...node.querySelectorAll("button:not([hidden])")]
          .filter((button) => button.textContent.trim() !== "")
          .map((button) => [
            button.textContent.trim(),
            button.getAttribute("data-ui-button-role") === "primary",
          ]),
      );
      assert.deepEqual(
        roles,
        [
          [CONTENT.update.cancel, false],
          [CONTENT.update.accept, true],
        ],
        `Update now is the update card's one primary button at ${name}`,
      );
      await page.keyboard.press("Tab");
      await page.waitForTimeout(300);
      const focused = await page.evaluate(() => ({
        action: document.activeElement?.dataset.action ?? null,
        inCard: Boolean(document.activeElement?.closest(".ada-update-modal")),
      }));
      assert.ok(
        focused.inCard,
        `Tab keeps the focus on the update card: ${JSON.stringify(focused)}`,
      );
      await ctx.pageShot(`update-card-${name}-focus.png`);
      // Update now closes the card at once; the switch saves and reloads with no card.
      await card.getByRole("button", { name: CONTENT.update.accept, exact: true }).click();
      await page.locator(".ada-update-modal .ada-card").waitFor({ state: "hidden", timeout: 5000 });
    });
  }

  // Held keys (gc-0064): a held focus-move key moves focus on its press and on each auto-repeat,
  // and a held Enter or Space acts once. The page route is Settings from the start screen's Menu,
  // from its first switch; the dialog route is the storybook's resolution page, which asks a
  // choice, from its first choice. Each key is held as trusted CDP key events: a press, three
  // auto-repeats and the release. held-key-focus.json records each focus sequence and how often
  // each activation acted.
  const HELD_REPEATS = 3;
  const HELD_KEYS = {
    ArrowDown: { code: "ArrowDown", key: "ArrowDown", vk: 40 },
    Enter: { code: "Enter", key: "Enter", text: "\r", vk: 13 },
    Space: { code: "Space", key: " ", text: " ", vk: 32 },
    Tab: { code: "Tab", key: "Tab", vk: 9 },
  };
  /** Holds `name`: its press, HELD_REPEATS auto-repeats and its release. */
  async function holdKey(session, name) {
    const { code, key, text, vk } = HELD_KEYS[name];
    for (let count = 0; count <= HELD_REPEATS; count++) {
      // Each key event follows the one before it.
      // eslint-disable-next-line no-await-in-loop
      await session.send("Input.dispatchKeyEvent", {
        autoRepeat: count > 0,
        code,
        key,
        type: text === undefined ? "rawKeyDown" : "keyDown",
        windowsVirtualKeyCode: vk,
        ...(text === undefined ? {} : { text, unmodifiedText: text }),
      });
    }
    await session.send("Input.dispatchKeyEvent", {
      code,
      key,
      type: "keyUp",
      windowsVirtualKeyCode: vk,
    });
  }
  /**
   * Focuses `start`, holds `name` and returns the focus sequence it took: each focused control,
   * numbered by identity, with its action, setting or label.
   */
  async function heldFocus(page, session, start, name) {
    await page.locator(start).first().focus();
    const first = await page.evaluate(() => {
      const label = (node) =>
        node.dataset.action ??
        node.dataset.setting ??
        node.getAttribute("aria-label") ??
        node.textContent.trim().slice(0, 40);
      const numbered = new Map();
      const name = (node) => {
        if (!numbered.has(node)) {
          numbered.set(node, numbered.size);
        }
        return `${numbered.get(node)}:${label(node)}`;
      };
      const sequence = [];
      document.addEventListener("focusin", ({ target }) => sequence.push(name(target)));
      Reflect.set(window, "adaHeldFocus", () => sequence.splice(0));
      return name(document.activeElement);
    });
    await holdKey(session, name);
    await page.waitForTimeout(300);
    const moves = await page.evaluate(() => Reflect.get(window, "adaHeldFocus")());
    const sequence = [first, ...moves];
    const moved = moves.length === HELD_REPEATS + 1 && moves.every((at, i) => at !== sequence[i]);
    return { moved, sequence };
  }
  async function heldKeyFocus() {
    const results = {};
    const page = await ctx.openHome(canonical(flightModel(1), "held-key-focus"));
    const session = await page.context().newCDPSession(page);
    await page.locator('.ada-start [data-action="continue"]').waitFor({ state: "visible" });
    const menu = '[data-dialog="pause"][data-navigation="menu"]';
    const settings = '[data-dialog="settings"]';
    await openWith(page, "menu", menu);
    await openWith(page, "pause-settings", settings);
    const firstSwitch = `${settings} [role="switch"]`;
    results.page = {
      ArrowDown: await heldFocus(page, session, firstSwitch, "ArrowDown"),
      Tab: await heldFocus(page, session, firstSwitch, "Tab"),
    };
    // A held Enter, then a held Space, on a switch: each toggles it once.
    const toggle = page.locator(firstSwitch).first();
    const toggles = async (name) => {
      await toggle.focus();
      await toggle.evaluate((node) => {
        // Each change of state, not each write of the attribute.
        const changes = [node.getAttribute("aria-checked")];
        new MutationObserver(() => {
          const state = node.getAttribute("aria-checked");
          if (state !== changes.at(-1)) {
            changes.push(state);
          }
        }).observe(node, { attributeFilter: ["aria-checked"] });
        Reflect.set(window, "adaHeldChanges", changes);
      });
      await holdKey(session, name);
      await page.waitForTimeout(300);
      return page.evaluate(() => Reflect.get(window, "adaHeldChanges").length - 1);
    };
    results.page.Enter = await toggles("Enter");
    results.page.Space = await toggles("Space");
    // The dialog route: a storybook page with its choices.
    const story = await ctx.openHome(storyResizeModel().save());
    const storySession = await story.context().newCDPSession(story);
    await story.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
    const choice = '.ada-story-panel:not([hidden]) [data-action="story-choice"]';
    // A page takes keys once its reveal has run.
    await story.locator(choice).first().waitFor();
    await story.waitForTimeout(1500);
    results.dialog = {
      ArrowDown: await heldFocus(story, storySession, choice, "ArrowDown"),
      Tab: await heldFocus(story, storySession, choice, "Tab"),
    };
    // A held Enter, then a held Space, on the first choice: each chooses once. A choice turns the
    // page, so each press starts on the resolution page again; the pages it showed are counted
    // by their paragraph text.
    const chooses = async (name) => {
      const opened = await ctx.openHome(storyResizeModel().save());
      const openedSession = await opened.context().newCDPSession(opened);
      await opened.locator('.ada-start > .ui-layout-row > [data-action="continue"]').click();
      await opened.locator(choice).first().waitFor();
      await opened.waitForTimeout(1500);
      await opened.locator(choice).first().focus();
      await opened.evaluate(() => {
        const paragraph = () =>
          document.querySelector(".ada-story-panel:not([hidden]) .ada-story-paragraph")
            ?.textContent ?? "";
        const pages = [paragraph()];
        new MutationObserver(() => {
          const text = paragraph();
          if (text !== "" && text !== pages.at(-1)) {
            pages.push(text);
          }
        }).observe(document.body, { characterData: true, childList: true, subtree: true });
        Reflect.set(window, "adaHeldPages", pages);
      });
      await holdKey(openedSession, name);
      await opened.waitForTimeout(1000);
      return opened.evaluate(() => Reflect.get(window, "adaHeldPages").length - 1);
    };
    results.dialog.Enter = await chooses("Enter");
    results.dialog.Space = await chooses("Space");
    save("held-key-focus.json", results);
    const misses = [];
    for (const [route, keys] of Object.entries(results)) {
      for (const name of ["ArrowDown", "Tab"]) {
        if (!keys[name].moved) {
          misses.push({ key: name, route, sequence: keys[name].sequence });
        }
      }
      for (const name of ["Enter", "Space"]) {
        if (keys[name] !== 1) {
          misses.push({ acted: keys[name], key: name, route });
        }
      }
    }
    assert.deepEqual(misses, [], `Held key misses: ${JSON.stringify(misses, null, 1)}`);
  }

  // Disabled switch rows (art/controls.md "Disabled states", art/polish-handoff.md): no Settings switch
  // is disabled in play, so the set marks Sound (on) and Reduced motion (off) as a disabled row
  // shows (aria-disabled and tab index -1). At
  // 1280x720 and 720x360 it saves Settings at rest and with Aim, an enabled neighbour, focused by
  // keyboard. It fails unless each disabled row shows its disabled frame, its title, note and
  // state in #9a96ad and its icon as a #9a96ad mask; Tab, ArrowDown and ArrowUp from Aim never
  // reach a disabled row; and the enabled rows keep their own frames, colours and icons.
  async function switchDisabled() {
    const DISABLED = ["sound", "reducedMotion"];
    const MARK = "rgb(154, 150, 173)";
    const settings = '[data-dialog="settings"]';
    const results = [];
    const page = await ctx.openHome(canonical(flightModel(1), "switch-disabled"));
    await page.locator('.ada-start [data-action="continue"]').waitFor({ state: "visible" });
    await openWith(page, "menu", '[data-dialog="pause"][data-navigation="menu"]');
    await openWith(page, "pause-settings", settings);
    await page.evaluate(
      ({ dialog, rows }) => {
        for (const setting of rows) {
          const row = document.querySelector(`${dialog} [data-setting="${setting}"]`);
          if (row) {
            row.setAttribute("aria-disabled", "true");
            row.setAttribute("tabindex", "-1");
          }
        }
      },
      { dialog: settings, rows: DISABLED },
    );
    const focusName = () =>
      page.evaluate(() => {
        const active = document.activeElement;
        return active?.dataset?.setting ?? active?.dataset?.action ?? active?.tagName ?? "none";
      });
    /** The focus each of `count` presses of `key` reaches from Aim. */
    const walk = async (key, count) => {
      await page.locator(`${settings} [data-setting="aim"]`).focus();
      const step = async (left, seen) => {
        if (left === 0) {
          return seen;
        }
        await page.keyboard.press(key);
        return step(left - 1, [...seen, await focusName()]);
      };
      return step(count, []);
    };
    const rows = () =>
      page.evaluate(
        (dialog) =>
          [...document.querySelectorAll(`${dialog} .ada-row[role=switch]`)].map((row) => {
            const icon = getComputedStyle(row.querySelector(".ada-icon"));
            const toggle = row.querySelector(".ada-switch");
            const colour = (selector) => {
              const part = row.querySelector(selector);
              return part ? getComputedStyle(part).color : null;
            };
            return {
              background: icon.backgroundColor,
              disabled: row.getAttribute("aria-disabled") === "true",
              focused: row === document.activeElement,
              image: icon.backgroundImage,
              mask: icon.maskImage || icon.webkitMaskImage,
              note: colour(".ada-setting-note"),
              setting: row.dataset.setting,
              state: colour(".ada-setting-state"),
              frame: getComputedStyle(toggle).backgroundImage,
              title: colour(".ui-form-row-label"),
            };
          }),
        settings,
      );
    await inTurn(FOCUS_VIEWS, async ({ name, viewport }) => {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(300);
      await page.evaluate(() => document.activeElement?.blur?.());
      await page.waitForTimeout(200);
      await ctx.pageShot(`switch-disabled-${name}-rest.png`);
      const rest = await rows();
      const presses = await page.evaluate(
        (dialog) => document.querySelectorAll(`${dialog} button, ${dialog} [tabindex]`).length,
        settings,
      );
      const walks = {
        ArrowDown: await walk("ArrowDown", presses),
        ArrowUp: await walk("ArrowUp", presses),
        Tab: await walk("Tab", presses),
      };
      await page.keyboard.press("Shift");
      await page.locator(`${settings} [data-setting="aim"]`).focus();
      await page.waitForTimeout(200);
      await ctx.pageShot(`switch-disabled-${name}-aim-focused.png`);
      results.push({ focused: await rows(), rest, view: name, walks });
    });
    save("switch-disabled.json", results);
    for (const { focused, rest, view, walks } of results) {
      for (const [key, reached] of Object.entries(walks)) {
        for (const setting of DISABLED) {
          assert.ok(!reached.includes(setting), `${key} from Aim at ${view} skips ${setting}`);
        }
      }
      assert.ok(
        focused.some((row) => row.setting === "aim" && row.focused),
        `Aim holds keyboard focus at ${view}`,
      );
      for (const row of rest) {
        const where = `${row.setting} at ${view}`;
        if (row.disabled) {
          assert.match(row.frame, /-disabled\.svg/u, `${where} shows its disabled frame`);
          for (const part of ["title", "note", "state"]) {
            if (row[part] !== null) {
              assert.equal(row[part], MARK, `${where} draws its ${part} in #9a96ad`);
            }
          }
          assert.equal(row.background, MARK, `${where} masks its icon in #9a96ad`);
          assert.equal(row.image, "none", `${where} draws no icon image under the mask`);
          assert.match(row.mask, /^url\(/u, `${where} masks with its icon`);
        } else {
          assert.doesNotMatch(row.frame, /-disabled\.svg/u, `${where} keeps its own frame`);
          assert.notEqual(row.title, MARK, `${where} keeps its title colour`);
          assert.match(row.image, /^url\(/u, `${where} draws its icon image`);
        }
      }
    }
  }

  // The close X and Settings switches drawn from Art's SVGs (ada-0659): Settings from the start
  // screen's Menu on the notched phone and at 720x360, at rest (switches on and off), with the
  // close X focused, pressed, and then disabled beside Sound and Reduced motion rows marked
  // disabled (aria-disabled and tab index -1). Each state saves a crop of the close X and one of
  // the switch column, and at one device px per CSS px the whole page too.
  const GLYPH_VIEWS = POLICY_VIEWS;
  async function svgGlyphs(deviceScaleFactor) {
    const serialized = canonical(flightModel(1), "ada-0659-svg-glyphs");
    const settings = '[data-dialog="settings"]';
    const pad = 8;
    const around = (box) => ({
      height: box.height + 2 * pad,
      width: box.width + 2 * pad,
      x: box.x - pad,
      y: box.y - pad,
    });
    await inTurn(GLYPH_VIEWS, async (view) => {
      const page = await ctx.openHome(serialized, { deviceScaleFactor, viewport: view.viewport });
      await page.locator('[data-ui-navigation="menu"]').waitFor({ state: "visible" });
      if (view.insets) {
        await pauseClock(page);
        await ctx.phoneInsets();
        await page.clock.resume();
      }
      await page.locator('[data-ui-navigation="menu"]').click();
      await page
        .locator('[data-dialog="pause"][data-navigation="menu"] [data-action="pause-settings"]')
        .click();
      const close = page.locator(`${settings} [data-action="close-settings"]`);
      await close.waitFor({ state: "visible" });
      await page.waitForTimeout(400);
      const scale = deviceScaleFactor === 1 ? "" : `-${deviceScaleFactor}x`;
      const switches = () =>
        page.evaluate((dialog) => {
          const boxes = [...document.querySelectorAll(`${dialog} .ada-switch`)].map((node) =>
            node.getBoundingClientRect(),
          );
          const x = Math.min(...boxes.map((box) => box.left));
          const y = Math.min(...boxes.map((box) => box.top));
          return {
            height: Math.max(...boxes.map((box) => box.bottom)) - y,
            width: Math.max(...boxes.map((box) => box.right)) - x,
            x,
            y,
          };
        }, settings);
      const shots = async (state) => {
        const name = `ada-0659-svg-glyphs-${view.name}${scale}-${state}`;
        if (deviceScaleFactor === 1) {
          await ctx.pageShot(`${name}.png`);
        }
        await ctx.pageShot(`${name}-close.png`, around(await close.boundingBox()));
        await ctx.pageShot(`${name}-switches.png`, around(await switches()));
      };
      await shots("rest");
      // Tab through the card until the close X holds keyboard focus.
      const tabToClose = async (left) => {
        assert.ok(left > 0, `Tab reaches the close X at ${view.name}`);
        await page.keyboard.press("Tab");
        const reached = await close.evaluate(
          (node) => node === document.activeElement && node.matches(":focus-visible"),
        );
        if (!reached) {
          await tabToClose(left - 1);
        }
      };
      await tabToClose(20);
      await page.waitForTimeout(200);
      await shots("close-focused");
      await page.evaluate(() => document.activeElement?.blur?.());
      const box = await close.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(150);
      await shots("close-pressed");
      await page.mouse.move(0, 0);
      await page.mouse.up();
      await page.evaluate((dialog) => {
        document.activeElement?.blur?.();
        document.querySelector(`${dialog} [data-action="close-settings"]`).disabled = true;
        for (const setting of ["sound", "reducedMotion"]) {
          const row = document.querySelector(`${dialog} [data-setting="${setting}"]`);
          row.setAttribute("aria-disabled", "true");
          row.setAttribute("tabindex", "-1");
        }
      }, settings);
      await page.waitForTimeout(200);
      await shots("disabled");
    });
  }

  /** A galaxy's own kind's landmark by its permanent id (GALAXY_KIND_SITES). */
  function kindSite(galaxy, id) {
    const site = landmarkSites({}, galaxy).find((entry) => entry.id === id);
    assert.ok(site, `Galaxy ${galaxy} has landmark ${id}`);
    return site;
  }

  // Each galaxy's own two landmark kinds in flight (ada-0480): Ada beside the nearest of each kind,
  // held still; the eddy, ghost light and echo shell show frame A, the others their layers.
  async function landmarkKinds() {
    await inTurn(GALAXY_KIND_SITES, async ([galaxy, kind, id]) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      beside(flight, kindSite(galaxy, id), { x: -110, y: -20 });
      withoutEnemies(flight);
      await still(`landmark-kinds-${GALAXY_ID[galaxy]}-${kind}`, model);
    });
  }

  // The same landmarks on the local map at 800x360 (ada-0480): each charted beside Ada, its chip
  // the kind's glyph on the generic face and its panel's type line naming the kind.
  async function mapLandmarkKinds() {
    await inTurn(GALAXY_KIND_SITES, async ([galaxy, kind, id]) => {
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      const site = kindSite(galaxy, id);
      beside(flight, site, { x: -110, y: -20 });
      withoutEnemies(flight);
      const progress = model.state.progress[galaxy];
      progress.charted = [...new Set([...progress.charted, site.id])];
      exploreAround(progress, [site, flight.player]);
      const name = `map-landmark-kinds-${GALAXY_ID[galaxy]}-${kind}`;
      await open(canonical(model, name), {
        live: true,
        viewport: { height: 360, width: 800 },
      });
      const page = ctx.page();
      await page.clock.resume();
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      const map = page.locator('[data-dialog="map"]');
      await map.waitFor({ state: "visible" });
      const chip = map.locator(`button[data-place="${site.id}"]`);
      if (await chip.count()) {
        const box = await chip.boundingBox();
        assert.ok(box, "The landmark's chip is laid out");
        await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
      }
      await page.waitForTimeout(400);
      await ctx.pageShot(`${name}.png`);
    });
  }

  // Compare selected faces at several fractional centres on base and notched Local Maps.
  async function mapRing() {
    const phone = NOTCH_INSET_VIEW;
    const small = { insets: false, viewport: { height: 360, width: 720 } };
    // Far enough that Ada's map ship clears the chip and its ring.
    const away = { x: -2400, y: -20 };
    // Sunflower's seed cloud and sunstone, and Phantom's ghost light.
    const views = [
      ...["landmark:1:30", "landmark:6:30"].flatMap((id) => [
        { id, offset: away, view: phone },
        { id, offset: away, view: small },
      ]),
      { id: "landmark:1:31", offset: { x: -2311, y: -57 }, suffix: "sunstone", view: phone },
      { id: "landmark:1:31", offset: { x: -2357, y: 13 }, suffix: "sunstone", view: small },
      { id: "landmark:1:30", offset: { x: -2263, y: 37 }, suffix: "offset", view: small },
    ];
    const results = [];
    await inTurn(views, async ({ id, offset, suffix, view: { insets, viewport } }) => {
      const [galaxy] = GALAXY_KIND_SITES.find(([, , site]) => site === id);
      const model = flightModel(galaxy);
      const flight = model.state.flight;
      const site = kindSite(galaxy, id);
      beside(flight, site, offset);
      withoutEnemies(flight);
      const progress = model.state.progress[galaxy];
      progress.charted = [...new Set([...progress.charted, site.id])];
      exploreAround(progress, [site, flight.player]);
      const size = sizeName(insets, viewport);
      const name = [`map-ring-${GALAXY_ID[galaxy]}`, suffix, size].filter(Boolean).join("-");
      await open(canonical(model, name), { deviceScaleFactor: 2, live: true, viewport });
      const page = ctx.page();
      if (insets) {
        await ctx.phoneInsets();
      }
      await page.clock.resume();
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      const map = page.locator('[data-dialog="map"]');
      await map.waitFor({ state: "visible" });
      const chip = map.locator(`button[data-place="${site.id}"]`);
      await chip.waitFor({ state: "visible" });
      const tap = await chip.boundingBox();
      assert.ok(tap, `${name}: the landmark's chip is laid out`);
      await page.touchscreen.tap(tap.x + tap.width / 2, tap.y + tap.height / 2);
      await page.waitForFunction(
        (place) =>
          document.querySelector(`button[data-place="${place}"]`)?.getAttribute("aria-pressed") ===
          "true",
        site.id,
      );
      await page.waitForTimeout(500);
      await ctx.pageShot(`${name}.png`);
      const box = await chip.boundingBox();
      const centre = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await ctx.pageShot(`${name}-chip.png`, {
        height: 60,
        width: 60,
        x: centre.x - 30,
        y: centre.y - 30,
      });
      assert.deepEqual(
        { height: box.height, width: box.width },
        { height: tap.height, width: tap.width },
        `${name}: selection keeps the resting layout diameter`,
      );
      results.push({ name, rays: await fillRays(page, centre, 13) });
    });
    save("map-ring.json", results);
  }

  async function mapSelectedFaces() {
    const faces = [];
    const face = (locator) =>
      locator.evaluate((node) => {
        const { height, width } = node.getBoundingClientRect();
        const style = getComputedStyle(node);
        return {
          border: parseFloat(style.borderLeftWidth),
          boxShadow: style.boxShadow,
          fill: style.backgroundImage === "none" ? style.backgroundColor : style.backgroundImage,
          height,
          width,
        };
      });
    const assertSize = (selected, resting) => {
      assert.equal(selected.width, resting.width);
      assert.equal(selected.height, resting.height);
      assert.equal(selected.boxShadow, resting.boxShadow);
    };
    const expectFill = async (page, selected, forcedColors) => {
      const expected = await page.evaluate(
        (colour) => {
          const sample = document.createElement("span");
          sample.style.cssText = `forced-color-adjust:none;background:${colour}`;
          document.body.append(sample);
          const paint = getComputedStyle(sample).backgroundColor;
          sample.remove();
          return paint;
        },
        forcedColors === "active" ? "SelectedItem" : UNLISTED_COLOURS.mapSelection,
      );
      assert.ok(selected.fill.includes(expected), `Expected ${expected}, got ${selected.fill}`);
    };
    await inTurn([BASE_VIEW, NOTCH_VIEW], async (device) => {
      const view = { ...device, insets: device === NOTCH_VIEW };
      const options = { deviceScaleFactor: 2, viewport: view.viewport };
      await inTurn(["none", "active"], async (forcedColors) => {
        const name = `map-selected-${view.name}-${forcedColors}`;
        const page = await galaxyMap(name, options);
        await policyView(page, view);
        await page.emulateMedia({ forcedColors });
        await inTurn(
          [
            ["locked", "3"],
            ["earth", "earth"],
            ["numbered", "1"],
          ],
          async ([kind, position]) => {
            const selector = `[data-dialog="galaxies"] [data-position="${position}"]`;
            const marker = page.locator(selector);
            const disc = marker.locator(".ada-route-disc");
            if (kind === "locked") {
              assert.notEqual(
                await page.locator('[data-route-label="3"]').getAttribute("data-locked"),
                null,
              );
            }
            assert.equal(await marker.getAttribute("data-selected"), null);
            const resting = await face(disc);
            const target = await marker.boundingBox();
            await ctx.pageShot(`${name}-${kind}-resting.png`);
            await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2);
            await page.mouse.down();
            await page.locator(`${selector}[data-ui-pressed]`).waitFor();
            await ctx.pageShot(`${name}-${kind}-press.png`);
            await page.mouse.up();
            await page.locator(`${selector}[data-selected]`).waitFor();
            const selected = await face(disc);
            assertSize(selected, resting);
            assert.deepEqual(await marker.boundingBox(), target);
            await expectFill(page, selected, forcedColors);
            const box = await disc.boundingBox();
            const rays =
              forcedColors === "none"
                ? await fillRays(
                    page,
                    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
                    10.5,
                  )
                : null;
            await ctx.pageShot(`${name}-${kind}.png`);
            await keyboardFocus(page, selector);
            await ctx.pageShot(`${name}-${kind}-focus.png`);
            faces.push({ kind, name, rays, resting, selected, target });
          },
        );

        const { growers, model } = supplyModel({ x: -2600, y: -550 });
        const progress = model.state.progress[1];
        const workshop = located(model, "workshop");
        progress.known.push(workshop.id);
        exploreAround(progress, [growers, workshop]);
        assert.ok(model.trackQuest("greenhouseRing"));
        await open(canonical(model, `${name}-local`), { ...options, live: true });
        const local = ctx.page();
        await local.clock.resume();
        await policyView(local, view);
        await local.emulateMedia({ forcedColors });
        await local.locator('[data-ui-navigation="pause"]').click();
        await local.locator('[data-action="pause-map"]').click();
        const map = local.locator('[data-dialog="map"]');
        const selector = `[data-dialog="map"] button[data-place="${growers.id}"]`;
        const chip = local.locator(selector);
        const indicator = map.locator(`.ada-map-tracked[data-place="${growers.id}"]`);
        const cuePlacement = () =>
          map.evaluate((node) => {
            const triangle = node.querySelector(".ada-map-tracked").getBoundingClientRect();
            const header = node.querySelector(".ada-map-header").getBoundingClientRect();
            return {
              overlaps:
                triangle.right > header.left &&
                triangle.left < header.right &&
                triangle.bottom > header.top &&
                triangle.top < header.bottom,
              x: triangle.x,
              y: triangle.y,
            };
          });
        const initialCue = await cuePlacement();
        assert.equal(initialCue.overlaps, false, `${name}: opening cue clears the header`);
        const resting = await face(chip);
        const restingBox = await chip.boundingBox();
        const tipOffset = async () =>
          (await indicator.boundingBox()).y - (await chip.boundingBox()).y;
        const trackOffset = await tipOffset();
        await ctx.pageShot(`${name}-local-tracked.png`);
        await local.touchscreen.tap(
          restingBox.x + restingBox.width / 2,
          restingBox.y + restingBox.height / 2,
        );
        await local.locator(`${selector}[aria-pressed="true"]`).waitFor();
        const selected = await face(chip);
        assert.equal(selected.width, resting.width);
        assert.equal(selected.height, resting.height);
        assert.ok(Math.abs((await tipOffset()) - trackOffset) < 0.05);
        await expectFill(local, selected, forcedColors);
        await ctx.pageShot(`${name}-local-selected.png`);
        await keyboardFocus(local, selector);
        await ctx.pageShot(`${name}-local-focus.png`);
        const other = `[data-dialog="map"] button[data-place="${workshop.id}"]`;
        await keyboardFocus(local, other);
        await local.keyboard.press("Enter");
        await local.locator(`${other}[aria-pressed="true"]`).waitFor();
        assert.equal(await indicator.getAttribute("data-selected"), null);
        await ctx.pageShot(`${name}-local-other-selected.png`);
        const remoteCue = await cuePlacement();
        assert.equal(remoteCue.overlaps, false, `${name}: remote cue clears the header`);
        // The user can drag the map under its chrome. Both places must follow the same delta.
        const dragStart = { x: view.viewport.width * 0.85, y: view.viewport.height * 0.55 };
        const beforeDrag = await chip.boundingBox();
        const selectedBeforeDrag = await local.locator(other).boundingBox();
        await local.mouse.move(dragStart.x, dragStart.y);
        await local.mouse.down();
        await local.mouse.move(dragStart.x - 210, dragStart.y - 65, { steps: 1 });
        await local.mouse.up();
        await local.evaluate(() => new Promise(requestAnimationFrame));
        await local.evaluate(() => new Promise(requestAnimationFrame));
        const afterDrag = await chip.boundingBox();
        const selectedAfterDrag = await local.locator(other).boundingBox();
        assert.ok(Math.abs(afterDrag.x - beforeDrag.x + 210) < 0.1);
        assert.ok(Math.abs(afterDrag.y - beforeDrag.y + 65) < 0.1);
        assert.ok(Math.abs(selectedAfterDrag.x - selectedBeforeDrag.x + 210) < 0.1);
        assert.ok(Math.abs(selectedAfterDrag.y - selectedBeforeDrag.y + 65) < 0.1);
        const draggedCue = await cuePlacement();
        await ctx.pageShot(`${name}-local-panned.png`);
        await keyboardFocus(local, selector);
        const focusedCue = await cuePlacement();
        assert.equal(focusedCue.overlaps, false, `${name}: focused cue clears the header`);
        await ctx.pageShot(`${name}-local-panned-focus.png`);
        assert.equal(await local.locator(other).getAttribute("aria-pressed"), "true");
        faces.push({
          draggedCue,
          focusedCue,
          initialCue,
          kind: "local",
          name,
          remoteCue,
          resting,
          selected,
          trackOffset,
        });
      });
    });
    save("map-selected-faces.json", faces);
  }

  // Opposite rays cancel the centre's rounding to a whole device pixel.
  async function fillRays(page, centre, outerRadius, cssBorder = 0) {
    const clip = {
      height: 40,
      width: 40,
      x: Math.floor(centre.x) - 20,
      y: Math.floor(centre.y) - 20,
    };
    const { data, width } = decodePng(await page.screenshot({ clip }));
    const unit = await page.evaluate(
      () =>
        parseFloat(
          getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
        ) || 1,
    );
    const radius = outerRadius - cssBorder / unit;
    const scale = width / clip.width;
    const cx = Math.floor((centre.x - clip.x) * scale);
    const cy = Math.floor((centre.y - clip.y) * scale);
    const lime = rgb(UNLISTED_COLOURS.mapSelection.slice(1));
    const rays = [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ].map(([dx, dy]) => {
      for (let offset = Math.floor(width / 2) - 2; offset >= 0; offset -= 1) {
        const index = ((cy + dy * offset) * width + cx + dx * offset) * 4;
        const distance = Math.hypot(...lime.map((value, channel) => value - data[index + channel]));
        if (distance < 40) {
          return offset;
        }
      }
      return -1;
    });
    for (const [first, second] of [
      [0, 1],
      [2, 3],
    ]) {
      assert.ok(rays[first] >= 0 && rays[second] >= 0, "The resting face paints lime on both rays");
      const actual = (rays[first] + rays[second] + 1) / (2 * scale * unit);
      assert.ok(Math.abs(actual - radius) <= 1, `Lime radius ${actual}, expected ${radius}`);
    }
    return rays;
  }

  /**
   * Sunflower with its chapter complete, Ada `screen` from a supply run's offering outpost, the
   * growers' unless `place` names another.
   */
  function supplyModel(screen, place = "growers") {
    const model = flightModel(1);
    Object.assign(model.state.progress[1], {
      ...friendStoryOver(1),
      holodisk: true,
      introduced: true,
      questComplete: true,
      resolved: true,
      stage: 4,
    });
    const flight = model.state.flight;
    const growers = located(model, place);
    const progress = model.state.progress[1];
    progress.known = [...new Set([...progress.known, place])];
    const [station] = worldStationsNear(
      flightStationContext(model.state.flight),
      ECONOMY,
      1,
      40000,
      growers,
    )
      .filter((site) => Math.hypot(site.x - growers.x, site.y - growers.y) >= 3000)
      .sort(
        (a, b) =>
          Math.hypot(a.x - growers.x, a.y - growers.y) -
          Math.hypot(b.x - growers.x, b.y - growers.y),
      );
    assert.ok(station, "Sunflower has a station for the supply run");
    progress.stations = [...new Set([...progress.stations, station.id])];
    beside(flight, growers, screen);
    exploreAround(progress, [growers, flight.player]);
    withoutEnemies(flight);
    flight.shots = [];
    model.state.dialogue = null;
    return { growers, model };
  }

  // The repeat badge (ada-0483) at 800x360: an offered supply run's outpost off the view's right
  // edge, its edge marker and Map chip badged upper left; then Cartwheel's hub offering the mining
  // contract with a posted lead, badged in both corners on its edge marker and chip; then the hub
  // in forced colours.
  // The single track (gameplay/quests.md "Tracking"): the HUD and the Local Map with one track of
  // each kind and with nothing tracked, in each policy view. Each map asserts the one chip
  // carrying the tracked indicator and its fill (art/map.md "Symbols"). The job and manual point
  // guide to the growers, so their faces compare at one chip.
  async function mapTracked() {
    const idle = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
    /**
     * A Sunflower flight at its origin, on the food step or with the chapter resolved, the workshop,
     * growers and salvagers known at their own places.
     */
    const scene = (resolved = false) => {
      const model = flightModel(1);
      const flight = model.state.flight;
      withoutEnemies(flight);
      const progress = model.state.progress[1];
      Object.assign(
        progress,
        resolved
          ? { holodisk: true, introduced: true, questComplete: true, resolved: true, stage: 4 }
          : { introduced: true, questItem: "food", stage: 1 },
      );
      const places = Object.fromEntries(
        ["growers", "salvagers", "workshop"].map((id) => [id, located(model, id)]),
      );
      progress.known = [...new Set([...progress.known, ...Object.keys(places)])];
      exploreAround(progress, [flight.player, places.growers, places.workshop]);
      return { flight, model, places, progress };
    };
    const kinds = [
      [
        "story",
        () => {
          const s = scene();
          assert.equal(s.model.trackedQuest, "story:1:1", "Arrival tracks the story step");
          return { ...s, point: s.places.workshop.id };
        },
      ],
      [
        "job",
        () => {
          const s = scene();
          const growers = s.places.growers.id;
          const posted = (id) =>
            s.model.state.jobs.boards[1]?.[id]?.find(({ target }) => target.id === growers);
          const issuer = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).find(({ id }) => {
            ensureStation(CONTENT, id, s.flight);
            s.model.state.docked = id;
            s.model.jobBoard();
            return posted(id) !== undefined;
          });
          assert.ok(issuer, "A Sunflower station posts a job to the growers");
          s.progress.stations.push(issuer.id);
          const offer = posted(issuer.id);
          assert.equal(s.model.acceptJob(offer.id), "accepted", "Ada takes the job");
          s.model.undock();
          assert.equal(s.model.trackedQuest, `job:1:${offer.id}`, "Accepting tracks the job");
          return { ...s, point: s.places.growers.id };
        },
      ],
      [
        "manual",
        () => {
          const s = scene();
          s.flight.track = { id: s.places.growers.id, kind: "point" };
          return { ...s, point: s.places.growers.id };
        },
      ],
      [
        "none",
        () => {
          const s = scene();
          assert.ok(s.model.stopTrackingQuest("story:1:1"), "Untrack empties the track");
          return { ...s, point: null };
        },
      ],
    ];
    const fills = { ...TASK_COLORS, manual: MAP_COLORS.ink };
    await inTurn(kinds, async ([kind, build]) => {
      const { model, point } = build();
      model.step(1 / 60, idle);
      model.state.dialogue = null;
      const faces = model.map.places.filter(({ tracked }) => tracked);
      assert.deepEqual(
        faces.map(({ id, tracked }) => [id, tracked]),
        point ? [[point, kind]] : [],
        `The model marks only the ${kind} track's point`,
      );
      const serialized = canonical(model, `map-tracked-${kind}`);
      save(`map-tracked-${kind}.json`, serialized);
      await inTurn(POLICY_VIEWS, async (view) => {
        await open(serialized, {
          deviceScaleFactor: view.deviceScaleFactor,
          live: true,
          viewport: view.viewport,
        });
        const page = ctx.page();
        await page.clock.resume();
        await page.locator('[data-ui-navigation="pause"]').waitFor({ state: "visible" });
        await policyView(page, view);
        await page.waitForTimeout(600);
        await ctx.pageShot(`map-tracked-${kind}-hud-${view.name}.png`);
        await page.locator('[data-ui-navigation="pause"]').click();
        await page.locator('[data-action="pause-map"]').click();
        const map = page.locator('[data-dialog="map"]');
        await map.waitFor({ state: "visible" });
        await page.waitForTimeout(500);
        const drawn = await map.evaluate((node) =>
          [...node.querySelectorAll("button[data-place]")]
            .filter((chip) => chip.dataset.tracked)
            .map((chip) => {
              const indicator = node.querySelector(
                `.ada-map-tracked[data-place="${CSS.escape(chip.dataset.place)}"]`,
              );
              const paths = indicator ? [...indicator.querySelectorAll("path")] : [];
              return {
                face: indicator?.dataset.face ?? null,
                fill: paths.at(-1)?.getAttribute("fill") ?? null,
                id: chip.dataset.place,
                tracked: chip.dataset.tracked ?? null,
              };
            }),
        );
        assert.deepEqual(
          drawn,
          point ? [{ face: kind, fill: fills[kind], id: point, tracked: kind }] : [],
          `The ${kind} map draws one tracked indicator in its face (${view.name})`,
        );
        await ctx.pageShot(`map-tracked-${kind}-map-${view.name}.png`);
      });
    });
  }

  async function mapRepeat() {
    const viewport = { height: 360, width: 800 };
    const openMap = async (page) => {
      await page.locator('[data-ui-navigation="pause"]').click();
      await page.locator('[data-action="pause-map"]').click();
      await page.locator('[data-dialog="map"]').waitFor({ state: "visible" });
      await page.waitForTimeout(400);
    };
    const shots = async (model, name, forced = false) => {
      await open(canonical(model, name), { live: true, viewport });
      const page = ctx.page();
      if (forced) {
        await page.emulateMedia({ forcedColors: "active" });
      }
      await page.clock.resume();
      await page.waitForTimeout(400);
      await ctx.pageShot(`${name}-flight.png`);
      await openMap(page);
      await ctx.pageShot(`${name}-map.png`);
      if (forced) {
        await page.emulateMedia({ forcedColors: "none" });
      }
    };
    const { model: supply } = supplyModel({ x: 560, y: -60 });
    supply.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    supply.state.dialogue = null;
    withoutEnemies(supply.state.flight);
    await shots(supply, "map-repeat-1-outpost");

    const hub = hubModel([]);
    Object.assign(hub.state.progress[2], { holodisk: true });
    const hubFlight = hub.state.flight;
    const at = ensureDestination(CONTENT, "hub", hubFlight);
    const spot = { x: Math.round(at.x + 3000), y: Math.round(at.y) };
    const boards = (hub.state.jobs.boards[2] ??= {});
    boards.hub = [
      ...(boards.hub ?? []),
      {
        id: `lead:poi:2:${spot.x},${spot.y}:0`,
        item: JOB_POOL[2].craft[0],
        reward: 105,
        rewardIsFinal: true,
        station: "hub",
        target: { id: "", ...spot },
        type: "rescue",
      },
    ];
    beside(hubFlight, at, { x: -560, y: 60 });
    exploreAround(hub.state.progress[2], [at, hubFlight.player]);
    hub.step(1 / 60, { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false });
    hub.state.dialogue = null;
    withoutEnemies(hubFlight);
    hubFlight.shots = [];
    await shots(hub, "map-repeat-2-hub-lead");
    await shots(hub, "map-repeat-3-forced", true);
  }

  // The Repeatable mark (ada-0483) at 800x360: the supply run's Talk offer headed by its name, the
  // hub board's mining contract row, and the held supply run's Quests row.
  async function repeatableLabels() {
    const viewport = { height: 360, width: 800 };
    const { model: offer } = supplyModel({ x: -40, y: -10 });
    offer.interact();
    assert.ok(offer.state.dialogue, "Talk at the growers offers the supply run");
    await open(canonical(offer, "repeatable-labels-1-talk"), { live: true, viewport });
    const talk = ctx.page();
    await talk.clock.resume();
    await talk.waitForTimeout(500);
    await ctx.pageShot("repeatable-labels-1-talk.png");

    const hub = hubModel([]);
    Object.assign(hub.state.progress[2], { holodisk: true });
    hub.state.docked = "hub";
    hub.jobBoard();
    await open(canonical(hub, "repeatable-labels-2-board"), { live: true, viewport });
    const board = ctx.page();
    await board.clock.resume();
    await board.locator('[data-action="open-jobs"]').click();
    await board.locator(".ada-job-list").waitFor({ state: "visible" });
    await board.waitForTimeout(300);
    await ctx.pageShot("repeatable-labels-2-board.png");

    offer.choose("take");
    offer.state.dialogue = null;
    await open(canonical(offer, "repeatable-labels-3-quests"), { live: true, viewport });
    const quests = ctx.page();
    await quests.clock.resume();
    await quests.locator('[data-ui-navigation="pause"]').click();
    await quests.locator('[data-action="pause-quests"]').click();
    await quests.locator('[data-dialog="quests"]').waitFor({ state: "visible" });
    await quests.waitForTimeout(300);
    await ctx.pageShot("repeatable-labels-3-quests.png");
  }

  // The gc-0063 views (art/layout.md): 720x360 and the notched phone with its insets.
  const GC0063_VIEWS = [{ insets: false, viewport: BASE_VIEW.viewport }, NOTCH_INSET_VIEW];
  /** Opens `model`'s flight or docked page at `view`, with the phone's insets where it has them. */
  async function gc0063Open(name, view, model) {
    const page = await openView(name, view.viewport, true, model);
    if (view.insets) {
      await pauseClock(page);
      await ctx.phoneInsets();
      await page.clock.resume();
    }
    return page;
  }
  // In the page: the shown footer faces under `scope`, each with its action and label, and their
  // row, all in logical px of the view (CSS over --ada-unit), x from the view's left edge.
  const gc0063Faces = (scope, selector = ".ada-footer-face") =>
    scope.evaluate((node, faceSelector) => {
      const unit =
        Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) ||
        1;
      const round = (value) => Math.round(value * 100) / 100;
      const shown = [...node.querySelectorAll(faceSelector)].filter(
        (face) => face.getClientRects().length > 0 && !face.closest("[hidden]"),
      );
      const boxes = shown.map((face) => face.getBoundingClientRect());
      return {
        faces: shown.map((face, index) => {
          const button = face.querySelector("button");
          return {
            action: button.dataset.action,
            label: button.textContent.trim(),
            top: round(boxes[index].top / unit),
            width: round(boxes[index].width / unit),
            x: round(boxes[index].left / unit),
          };
        }),
        // The gaps between neighbouring faces, the faces' total width and their span.
        gaps: boxes.slice(1).map((box, index) => round((box.left - boxes[index].right) / unit)),
        span: boxes.length ? round((boxes.at(-1).right - boxes[0].left) / unit) : 0,
        sum: round(boxes.reduce((total, box) => total + box.width, 0) / unit),
        unit: Math.round(unit * 1e5) / 1e5,
      };
    }, selector);
  // In the page: the card's rows (`selector`) in logical px of the view, and every box in its body
  // that scrolls (its content outgrows it) or clips (hidden overflow cutting its content, or a
  // row past the body).
  const cardFit = (card, selector) =>
    card.evaluate((node, rowSelector) => {
      const unit =
        Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) ||
        1;
      const round = (value) => Math.round(value * 100) / 100;
      const body = node.querySelector(".ui-modal-body");
      const bodyBox = body.getBoundingClientRect();
      const boxes = [body, ...body.querySelectorAll("*")].filter(
        (box) => box.getClientRects().length > 0,
      );
      const name = (box) => box.className || box.tagName.toLowerCase();
      const scrolls = boxes
        .filter(
          (box) =>
            /auto|scroll/u.test(getComputedStyle(box).overflowY) &&
            box.scrollHeight > box.clientHeight + 1,
        )
        .map((box) => `${name(box)}: ${box.scrollHeight} in ${box.clientHeight}`);
      const clips = boxes
        .filter((box) => {
          const style = getComputedStyle(box);
          return (
            (/hidden|clip/u.test(style.overflowX) && box.scrollWidth > box.clientWidth + 1) ||
            (/hidden|clip/u.test(style.overflowY) && box.scrollHeight > box.clientHeight + 1)
          );
        })
        .map(
          (box) =>
            `${name(box)}: ${box.scrollWidth}x${box.scrollHeight} in ${box.clientWidth}x${box.clientHeight}`,
        );
      const rows = [...node.querySelectorAll(rowSelector)]
        .filter((row) => row.getClientRects().length > 0)
        .map((row) => {
          const box = row.getBoundingClientRect();
          return {
            height: round(box.height / unit),
            label: row.textContent.trim().replace(/\s+/gu, " ").slice(0, 40),
            past:
              box.top < bodyBox.top - 0.5 ||
              box.bottom > bodyBox.bottom + 0.5 ||
              box.left < bodyBox.left - 0.5 ||
              box.right > bodyBox.right + 0.5,
            width: round(box.width / unit),
            x: round(box.left / unit),
            y: round(box.top / unit),
          };
        });
      const cardBox = node.getBoundingClientRect();
      return {
        body: {
          height: round(bodyBox.height / unit),
          width: round(bodyBox.width / unit),
          x: round(bodyBox.left / unit),
          y: round(bodyBox.top / unit),
        },
        card: {
          height: round(cardBox.height / unit),
          width: round(cardBox.width / unit),
          x: round(cardBox.left / unit),
          y: round(cardBox.top / unit),
        },
        clips,
        rows,
        scrolls,
      };
    }, selector);

  // gc-0063 flight measures at 720x360 and on the notched phone: the map's Quests, Galaxies and
  // Back faces, then the Ship card's rows, scrolling and clipping for the ordinary inventory (a
  // Sunflower flight) and a populated one (every weapon owned and levelled, with ammunition,
  // cargo and Stardust). Saves gc0063-flight-<view>-<surface>.png and gc0063-flight.json.
  async function gc0063Flight() {
    const report = {};
    const ordinary = () => {
      const model = flightModel(1);
      model.state.prologueSeen = true;
      model.state.progress[1].opened = true;
      model.state.flight.objects = [];
      return model;
    };
    const populated = () => {
      const model = fullRack(1, "multiLaser");
      Object.assign(model.state, { prologueSeen: true });
      model.state.progress[1].opened = true;
      model.state.flight.objects = [];
      model.state.flight.cargo = 12_345;
      model.state.economy.stardust = 12_345;
      return model;
    };
    const openShip = async (page) => {
      if (!(await page.locator('[data-action="pause-ship"]').isVisible())) {
        await page.locator('[data-ui-navigation="pause"]').click();
      }
      await page.locator('[data-action="pause-ship"]').click();
      const ship = page.locator('[data-dialog="ship"]');
      await ship.waitFor({ state: "visible" });
      await page.waitForTimeout(400);
      return ship;
    };
    await inTurn(GC0063_VIEWS, async (view) => {
      const size = sizeName(view.insets, view.viewport);
      const measured = {};
      report[size] = measured;
      const page = await gc0063Open(`gc0063-flight-${size}`, view, ordinary());
      const ship = await openShip(page);
      await ctx.pageShot(`gc0063-flight-${size}-ship.png`);
      measured.shipOrdinary = await cardFit(ship, ".ada-ship-row");
      await page.locator('[data-action="close-ship"]').click();
      await page.locator('[data-action="pause-map"]').click();
      const map = page.locator('[data-dialog="map"]');
      await page.locator('[data-action="map-close"]').waitFor({ state: "visible" });
      await page.waitForTimeout(400);
      await ctx.pageShot(`gc0063-flight-${size}-map.png`);
      measured.mapFooter = await gc0063Faces(map);
      const full = await gc0063Open(`gc0063-flight-${size}-full`, view, populated());
      const fullShip = await openShip(full);
      await ctx.pageShot(`gc0063-flight-${size}-ship-populated.png`);
      measured.shipPopulated = await cardFit(fullShip, ".ada-ship-row");
      save("gc0063-flight.json", report);
    });
  }

  // gc-0063 Station measures at 720x360 and on the notched phone, docked at Cartwheel's hub with
  // its chapter resolved: the welcome page's footer faces, their gaps, total width and span, then
  // the same footer with the Talk face and with the Projects face hidden in the page (the two
  // five-button sets), refitted by the view scale event with the clock held; and the title room:
  // the card, its header, the title box, the start slot (the balances) and the close X. Saves
  // gc0063-station-<view>-<footer>.png and gc0063-station.json.
  async function gc0063Station() {
    const report = {};
    await inTurn(GC0063_VIEWS, async (view) => {
      const size = sizeName(view.insets, view.viewport);
      const measured = {};
      report[size] = measured;
      // Cartwheel's chapter resolved, so its projects open and Projects shows.
      const hub = shopStockHub(2000);
      Object.assign(hub.state.progress[2], {
        holodisk: true,
        questComplete: true,
        resolved: true,
      });
      const page = await gc0063Open(`gc0063-station-${size}`, view, hub);
      await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(400);
      await pauseClock(page);
      const card = page.locator("[data-station] .ada-station-page >> visible=true");
      await ctx.pageShot(`gc0063-station-${size}-six.png`);
      measured.footer = await gc0063Faces(card, ".ui-modal-footer .ada-footer-face");
      measured.title = await card.evaluate((node) => {
        const unit =
          Number(getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit")) ||
          1;
        const round = (value) => Math.round(value * 100) / 100;
        const box = (selector) => {
          const element = selector ? node.querySelector(selector) : node;
          if (!element || element.getClientRects().length === 0) {
            return null;
          }
          const rect = element.getBoundingClientRect();
          return {
            height: round(rect.height / unit),
            right: round(rect.right / unit),
            width: round(rect.width / unit),
            x: round(rect.left / unit),
          };
        };
        const start = box(".ui-modal-start");
        const close = box(".ui-modal-close, .ada-close");
        const header = box(".ui-modal-header");
        return {
          card: box(),
          close,
          header,
          room: close && start ? round(close.x - start.right) : null,
          start,
          text: node.querySelector(".ui-modal-title")?.textContent.trim(),
          title: box(".ui-modal-title"),
          titleText: box(".ui-modal-title-text"),
        };
      });
      const without = async (service) => {
        await page.evaluate(
          ({ action, event }) => {
            for (const button of document.querySelectorAll(`[data-action="${action}"]`)) {
              button.hidden = true;
              button.parentElement.hidden = true;
            }
            window.dispatchEvent(new Event(event));
          },
          { action: `open-${service}`, event: "ada-view-scale" },
        );
        await page.clock.runFor(100);
        await page.waitForTimeout(200);
        await ctx.pageShot(`gc0063-station-${size}-no-${service}.png`);
        const faces = await gc0063Faces(card, ".ui-modal-footer .ada-footer-face");
        await page.evaluate(
          ({ action, event }) => {
            for (const button of document.querySelectorAll(`[data-action="${action}"]`)) {
              button.hidden = false;
              button.parentElement.hidden = false;
            }
            window.dispatchEvent(new Event(event));
          },
          { action: `open-${service}`, event: "ada-view-scale" },
        );
        await page.clock.runFor(100);
        return faces;
      };
      measured.footerNoTalk = await without("talk");
      measured.footerNoProjects = await without("projects");
      save("gc0063-station.json", report);
    });
  }

  // Mica and Pip in the Captain Claim fight (gameplay/ships.md "Cartwheel allies"), at 720x360
  // (claim-allies-720x360) or on the notched phone (claim-allies-874x402-notch): the jump in, the
  // escort slots under power, the fight 2 seconds on, the arrival line, the jump out and
  // the hub with and without Mica's ship. claim-talk-<view> takes every page of the talk that
  // charts the carrier, and fails if one scrolls.
  const CLAIM = CARTWHEEL_CLAIM.id;
  const REST = { aim: { x: 0, y: 0 }, move: { x: 0, y: 0 }, use: false };
  /** Cartwheel with Mica's talk open, played there from the hub, the carrier charted by it. */
  function claimTalkModel() {
    const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
    Object.assign(model.state, { prologueSeen: true, started: true, unlocked: ALL });
    model.state.economy.levels.shield = 3;
    model.state.progress[2].opened = true;
    model.state.progress[5].stage = 3;
    model.startGalaxy(2);
    const hub = visitCartwheelHubFixture(CONTENT, model);
    completeCartwheelHubIntroductionFixture(model);
    const flight = model.state.flight;
    const [first, second] = CONTENT.tuning.miningMilestones;
    const talk = () => {
      model.interact();
      model.choose("continue");
    };
    const visit = ({ x, y }) => {
      flight.player = { x, y };
      flight.velocity = { x: 0, y: 0 };
      model.step(0.001, REST);
    };
    flight.cargo = first;
    talk();
    flight.time = flight.storyScene.at + CARTWHEEL_STORY_SHIPS.scenes.blocked.duration;
    model.step(0.001, REST);
    model.choose("continue");
    visit(hub);
    flight.cargo = second - first;
    talk();
    visit(flight.objects.find(({ id }) => id === "miner"));
    model.interact();
    assert.equal(model.state.dialogue?.context, "miner", "Mica's talk opens");
    assert.equal(model.state.progress[2].claim?.phase, "active", "The talk charts the carrier");
    return model;
  }
  /** The fight as the carrier engages Ada, both allies just arrived. */
  function claimFightModel() {
    const model = claimTalkModel();
    model.choose("continue");
    const flight = model.state.flight;
    asLaterFlight(flight);
    // The mining story's own line is heard, so the allies' lines come next.
    model.state.seenConversations.push("chapter:cartwheel:firstDeposit");
    const { site } = model.state.progress[2].claim;
    flight.player = { x: site.x + 300, y: site.y };
    for (let step = 0; step < 600 && !flight.claimAllies?.allies.length; step++) {
      model.step(0.01, REST);
    }
    assert.deepEqual(
      flight.claimAllies?.allies.map(({ id }) => id),
      ["mica", "pip"],
      "Both allies join as the carrier engages",
    );
    return { flight, model };
  }
  const heard = (model, ...moments) =>
    model.state.seenConversations.push(...moments.map((moment) => `${CLAIM}:${moment}`));
  async function openClaim({ insets, viewport }, name, live, model) {
    await open(canonical(model, name), { live, viewport });
    if (insets) {
      await ctx.phoneInsets();
    }
    return ctx.page();
  }
  // A chart sale's notice on the Station page (art/layout.md "Station pages") at 720x360
  // (docked-payout-720x360) or on the notched phone (docked-payout-874x402-notch): over the welcome
  // and over Jobs. It fails if the notice covers the balances or reaches the close X's press area
  // or the view's edge, if a press on it does not reach the page, or if it shows after Undock.
  async function dockedPayout(view) {
    const name = `docked-payout-${sizeName(view.insets, view.viewport)}`;
    const model = stationModel(1);
    const [site] = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 }).sort(
      (a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y),
    );
    model.state.docked = site.id;
    model.state.economy.stardust = 345;
    model.state.notice = CONTENT.labels.chartsSold.replace("{amount}", "45");
    const page = await openClaim(view, name, true, model);
    const notice = page.locator(".ada-station-notice:visible");
    await notice.waitFor();
    await pauseClock(page);
    await ctx.pageShot(`${name}-welcome.png`);
    const placed = await notice.evaluate((node) => {
      const card = node.parentElement;
      const box = (element) => element.getBoundingClientRect();
      const { bottom, left, right, top } = box(node);
      const close = box(card.querySelector(".ui-modal-close"));
      return {
        clearOfBalances: bottom <= box(card.querySelector(".ada-station-balances")).top,
        clearOfClose: right < close.left - (close.width * 12) / 24,
        inView: top >= 0 && left >= 0,
        passesPresses: !node.contains(
          document.elementFromPoint((left + right) / 2, (top + bottom) / 2),
        ),
      };
    });
    assert.deepEqual(
      placed,
      { clearOfBalances: true, clearOfClose: true, inView: true, passesPresses: true },
      "The payout notice clears the balances and the close X and takes no press",
    );
    await page.locator('[data-station] [data-action="open-jobs"] >> visible=true').click();
    await page.clock.runFor(100);
    await notice.waitFor();
    await ctx.pageShot(`${name}-jobs.png`);
    await page.locator('[data-station] [data-action="undock"] >> visible=true').click();
    await page.clock.runFor(200);
    assert.equal(await notice.count(), 0, "Undock ends the payout notice");
    assert.equal(
      await page.locator("#game-status").textContent(),
      "",
      "Flight does not repeat the payout notice",
    );
    await ctx.pageShot(`${name}-undocked.png`);
  }
  // The boss edge markers (art/space-palette.md "Threat discs") at both verification views, among
  // the boss's large escorts and a route guard: Cartwheel's optional carrier on its light field and
  // Phantom's flagship on its dark one.
  async function bossMarkers() {
    const views = [{ viewport: { height: 360, width: 720 } }, NOTCH_INSET_VIEW];
    const escorts = [
      { x: 560, y: -150 },
      { x: 560, y: -60 },
      { x: 480, y: -300 },
    ];
    const scenes = [
      ["light", "optionalBoss", CLAIM, () => claimFightModel().model],
      [
        "dark",
        "storyBoss",
        PHANTOM_FLAGSHIP,
        () => {
          const model = flightModel(6);
          withoutEnemies(model.state.flight);
          phantomFlagship(model, { x: 560, y: -110 });
          return model;
        },
      ],
    ];
    await inTurn(scenes, async ([field, symbol, id, build]) => {
      const model = build();
      const flight = model.state.flight;
      const boss = flight.objects.find((object) => object.id === id);
      flight.objects = [boss];
      flight.shots = [];
      flight.velocity = { x: 0, y: 0 };
      beside(flight, boss, { x: 560, y: -110 });
      const ships = escorts.map((screen, index) =>
        addEnemy(model, { archetype: "frigate", id: `browser-boss:escort:${index}`, screen }),
      );
      flight.markerActors = {
        encounterSeed: flightEncounterSeed(flight),
        knowledge: Object.fromEntries([boss, ...ships].map((ship) => [ship.id, "identified"])),
      };
      const shown = model.targetMarkers(GAME_AREA).find((marker) => marker.id === id);
      assert.equal(shown?.symbol, symbol, `The ${field} field marks its boss`);
      await inTurn(views, async ({ insets, viewport }) => {
        const name = `boss-markers-${field}-${sizeName(insets, viewport)}`;
        await open(canonical(model, name), { viewport });
        if (insets) {
          await ctx.phoneInsets();
        }
        const disc = ctx.page().locator(`.ada-penny-marker[data-threat="${symbol}"]`);
        assert.equal(await disc.count(), 1, "The boss disc draws");
        await ctx.pageShot(`${name}.png`);
      });
    });
  }
  async function claimAllies(view) {
    const nameOf = (moment) => `claim-allies-${moment}-${sizeName(view.insets, view.viewport)}`;
    const held = async (moment, model) => {
      await openClaim(view, nameOf(moment), false, model);
      await settle();
      await ctx.pageShot(`${nameOf(moment)}.png`);
    };
    const line = async (moment, model) => {
      const page = await openClaim(view, nameOf(moment), true, model);
      await page.clock.resume();
      const [{ text }] = CLAIM_ALLY_COPY[moment];
      await page.locator(".ada-conversation-line:visible").filter({ hasText: text }).waitFor();
      await pauseClock(page);
      await ctx.pageShot(`${nameOf(moment)}.png`);
    };
    // Seconds into the jump, while its light draws (public/art/phantom/allies.json).
    const jumping = { in: 0.08, out: 0.2 };
    const arrived = claimFightModel();
    for (const ally of arrived.flight.claimAllies.allies) {
      ally.jumpAge = jumping.in;
    }
    await held("jump-in", arrived.model);
    for (const ally of arrived.flight.claimAllies.allies) {
      Object.assign(ally, { facing: { x: -1, y: 0 }, jumpAge: 10, velocity: { x: -150, y: 0 } });
    }
    await held("slots", arrived.model);
    const fight = claimFightModel();
    for (let step = 0; step < 120; step++) {
      fight.model.step(1 / 60, { ...REST, move: { x: 0, y: 1 } });
    }
    await held("fight", fight.model);

    const greeting = claimFightModel();
    heard(greeting.model, "approach");
    await line("arrival", greeting.model);

    const { flight, model } = claimFightModel();
    heard(model, "approach", "arrival", "resolved", "farewell");
    const carrier = flight.objects.find(({ id }) => id === CLAIM);
    flight.shots = [
      {
        damage: 1e6,
        enemy: false,
        hitIds: flight.objects.filter((object) => object !== carrier).map(({ id }) => id),
        id: "capture:claim",
        life: 1,
        piercing: false,
        velocity: { x: 0, y: 0 },
        x: carrier.x,
        y: carrier.y,
      },
    ];
    model.step(1e-6, REST);
    assert.equal(model.state.progress[2].claim.phase, "resolved", "The carrier is destroyed");
    withoutEnemies(flight);
    flight.shots = [];
    flight.mines = [];
    for (const ally of flight.claimAllies.allies) {
      ally.jumpAge = 10;
    }
    const departures = flight.claimAllies.allies.map(({ facing, id, x, y }) => ({
      age: jumping.out,
      facing,
      id,
      x,
      y,
    }));
    flight.claimAllies = { allies: [], departures };
    await held("jump-out", model);

    const { allies } = claimFightModel().flight.claimAllies;
    await inTurn(["with", "without"], async (mica) => {
      const hub = claimTalkModel();
      hub.choose("continue");
      const { flight: moored } = hub.state;
      // Mica's buoy is on the hub's left.
      beside(moored, located(hub, "hub"), { x: 170, y: -10 });
      if (mica === "without") {
        moored.claimAllies = {
          allies: allies.map((ally, index) => ({
            ...ally,
            ...at(moored, { x: -20, y: index ? 90 : -90 }),
            jumpAge: 10,
          })),
        };
      }
      await held(`hub-${mica}-mica`, hub);
    });
  }
  // A project ally in its own galaxy (gameplay/ships.md "Project ally visits"), at 720x360
  // (ally-visits-720x360) or on the notched phone (ally-visits-874x402-notch): the longest new
  // friend line in an affordable, a guarded and a funded project's details, which fail if one
  // scrolls; the
  // crane ship waiting beside the station and its first line; its jump in, a fight beside Ada, its
  // farewell and its jump out in Sunflower; and the nursery whale's song in Whirlpool.
  async function allyVisits(view) {
    const nameOf = (moment) => `ally-visits-${moment}-${sizeName(view.insets, view.viewport)}`;
    const held = async (moment, model) => {
      await openClaim(view, nameOf(moment), false, model);
      await settle();
      await ctx.pageShot(`${nameOf(moment)}.png`);
    };
    const line = async (moment, text, model) => {
      const page = await openClaim(view, nameOf(moment), true, model);
      await page.clock.resume();
      await page.locator(".ada-conversation-line:visible").filter({ hasText: text }).waitFor();
      await pauseClock(page);
      await ctx.pageShot(`${nameOf(moment)}.png`);
    };
    /** A calm flight whose galaxy's `project` is funded, its ally met when `met`. */
    const friendModel = (galaxy, project, met) => {
      const model = flightModel(galaxy);
      const { flight } = model.state;
      withoutEnemies(flight);
      asLaterFlight(flight);
      Object.assign(model.state.progress[galaxy], {
        donated: { [project]: galaxyProjects(galaxy).find(({ id }) => id === project).cost },
        holodisk: true,
        questComplete: true,
        resolved: true,
        ...(met ? { metAllies: [project] } : {}),
      });
      model.state.seenConversations.push(`projects:relay:${galaxy}`, `funded:${project}`);
      return { flight, model };
    };
    /** `project`'s ally with Ada in a fight, arrived `jumpAge` seconds ago. */
    const visitModel = (galaxy, project, jumpAge, fighting = true) => {
      const { flight, model } = friendModel(galaxy, project, true);
      const id = `project:${galaxy}:${project}`;
      const whale = project === "nurseryBeacon";
      const ally = {
        ...at(flight, whale ? { x: -170, y: 40 } : { x: -90, y: 60 }),
        behavior: whale ? "whale" : "chase",
        facing: { x: 1, y: 0 },
        fireIn: 0,
        galaxy,
        id,
        jumpAge,
        radius: 21,
        velocity: { x: 0, y: 0 },
        ...(whale ? { song: true } : {}),
      };
      flight.allyVisit = { allies: [ally], farewell: 0, project, since: 1 };
      if (fighting) {
        for (const [index, screen] of [
          { x: 150, y: -60 },
          { x: 200, y: 50 },
        ].entries()) {
          addEnemy(model, { archetype: "swarm", id: `browser-visit:${index}`, screen });
        }
      }
      return { flight, id, model };
    };

    const longest = "channelLights";
    await inTurn(["affordable", "guarded", "funded"], async (state) => {
      const model = stationModel(4);
      Object.assign(model.state.progress[4], {
        holodisk: true,
        questComplete: true,
        resolved: true,
      });
      model.state.economy.stardust = state === "affordable" ? 9000 : 0;
      if (state === "funded") {
        fund(model, 4, [longest]);
      }
      const lessons = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];
      model.state.seenConversations.push(...lessons, "arrival:4", "projects:relay:4");
      const page = await openClaim(view, nameOf(`details-${state}`), true, model);
      await page.clock.resume();
      await page.evaluate(() => document.activeElement?.blur());
      await page.keyboard.press("KeyE");
      await page.locator('[data-station] [data-action="undock"] >> visible=true').waitFor();
      await page.locator('[data-station] [data-action="open-projects"] >> visible=true').click();
      await page.locator(`[data-item="project:${longest}"] >> visible=true`).click();
      const card = page.locator("[data-station-confirm]:visible");
      await card.getByText("New friend: young Avi's glider").waitFor();
      await page.mouse.move(0, 0);
      await page.waitForTimeout(300);
      await ctx.pageShot(`${nameOf(`details-${state}`)}.png`);
      const scrolls = await card.evaluate((node) =>
        [...node.querySelectorAll("*")]
          .filter(
            (box) =>
              /auto|scroll/u.test(getComputedStyle(box).overflowY) &&
              box.scrollHeight > box.clientHeight + 1,
          )
          .map((box) => box.className),
      );
      assert.deepEqual(scrolls, [], `The ${state} details fit their card`);
    });

    const crane = "workshopCrane";
    const { flight, model } = friendModel(1, crane, false);
    const station = stationsNear(ECONOMY, 1, 40000, { x: 0, y: 0 })
      .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))
      .map(({ id }) => ensureStation(CONTENT, id, flight))
      .find(Boolean);
    beside(flight, station, { x: -120, y: -20 });
    withoutEnemies(flight);
    flight.dangerFor = 0;
    model.step(1 / 60, { ...REST, use: true });
    assert.equal(model.state.docked, station.id, "Ada docks");
    model.undock();
    assert.equal(flight.allyVisit?.project, crane, "The crane ship waits for Ada");
    await line("meeting", PROJECT_FRIENDS[crane].meeting[0].text, model);
    // Ada holds the centre of the page, and the ally's sprite stands at its offset from her.
    const [waiting] = flight.allyVisit.allies;
    const offset = toScreen({ x: waiting.x - flight.player.x, y: waiting.y - flight.player.y });
    const { assets } = await ctx.served("/art/phantom/manifest.json");
    const frames = assets.filter(({ id }) => /^craft-crane-\d+$/u.test(id));
    assert.ok(frames.length > 0, "The crane ship has frames");
    const covered = await ctx.page().evaluate(
      ({ height, width, x, y }) => {
        const app = document.querySelector("#app");
        const unit = parseFloat(getComputedStyle(app).getPropertyValue("--ada-unit")) || 1;
        const across = innerWidth / 2 + x * unit;
        const down = innerHeight / 2 + y * unit;
        const sprite = {
          bottom: down + (height / 2) * unit,
          left: across - (width / 2) * unit,
          right: across + (width / 2) * unit,
          top: down - (height / 2) * unit,
        };
        return [...document.querySelectorAll(".ada-conversation, .ada-conversation *")]
          .filter((node) => node.checkVisibility())
          .map((node) => node.getBoundingClientRect())
          .some(
            (box) =>
              box.width > 0 &&
              box.left < sprite.right &&
              box.right > sprite.left &&
              box.top < sprite.bottom &&
              box.bottom > sprite.top,
          );
      },
      {
        ...offset,
        height: Math.max(...frames.map(({ displayHeight }) => displayHeight)),
        width: Math.max(...frames.map(({ displayWidth }) => displayWidth)),
      },
    );
    assert.equal(covered, false, "The speech box leaves the waiting ally in view");

    await held("jump-in", visitModel(1, crane, 0.08).model);
    await held("fight", visitModel(1, crane, 10).model);
    await line("farewell", ALLY_VISIT_COPY.farewell[0].line, visitModel(1, crane, 10, false).model);
    const leaving = visitModel(1, crane, 10, false);
    const [{ facing, id, x, y }] = leaving.flight.allyVisit.allies;
    Object.assign(leaving.flight.allyVisit, {
      allies: [],
      departures: [{ age: 0.2, facing, id, x, y }],
    });
    await held("jump-out", leaving.model);
    await held("whale", visitModel(3, "nurseryBeacon", 10).model);
  }
  async function claimTalk(view) {
    const name = `claim-talk-${sizeName(view.insets, view.viewport)}`;
    const page = await openClaim(view, name, true, claimTalkModel());
    await page.clock.resume();
    const card = page.locator('[data-dialog="conversation"]');
    await card.waitFor({ state: "visible" });
    // Each page's primary button reads on, past the topics, until every topic is read.
    const primary = card.locator('button[data-ui-button-role="primary"]:visible');
    const readOn = async (index) => {
      await page.mouse.move(0, 0);
      await page.waitForTimeout(400);
      if ((await primary.count()) === 0) {
        return;
      }
      assert.ok(index <= 12, "Mica's talk is read within twelve pages");
      await ctx.pageShot(`${name}-${index}.png`);
      const scrolls = await card.evaluate((node) =>
        [...node.querySelectorAll("*")]
          .filter(
            (box) =>
              /auto|scroll/u.test(getComputedStyle(box).overflowY) &&
              box.scrollHeight > box.clientHeight + 1,
          )
          .map((box) => box.className),
      );
      assert.deepEqual(scrolls, [], `Talk page ${index} fits its card`);
      await primary.first().click();
      await readOn(index + 1);
    };
    await readOn(1);
  }

  return {
    ...Object.fromEntries(
      STATION_TALK_VIEWS.flatMap((view) => {
        const size = sizeName(view.insets, view.viewport);
        return [
          [`ally-visits-${size}`, () => allyVisits(view)],
          [`claim-allies-${size}`, () => claimAllies(view)],
          [`docked-payout-${size}`, () => dockedPayout(view)],
          [`claim-talk-${size}`, () => claimTalk(view)],
        ];
      }),
    ),
    "ada-0602-galaxy-warp": () => galaxyWarp(),
    "ada-0603-warp-landmarks": () => galaxyWarp(true),
    "ada-0388-polish": polish0388,
    "focus-order": focusOrderHome,
    "focus-order-flight": focusOrderFlight,
    "focus-order-station": focusOrderStation,
    "held-key-focus": heldKeyFocus,
    "update-card": updateCard,
    "pause-keyboard": pauseKeyboard,
    "pause-keyboard-station": pauseKeyboardStation,
    "switch-disabled": switchDisabled,
    "ada-0659-svg-glyphs": () => svgGlyphs(1),
    "ada-0659-svg-glyphs-2x": () => svgGlyphs(2),
    "ada-0659-svg-glyphs-4x": () => svgGlyphs(4),
    "ada-0390-achievements-insets": achievementsInsets,
    ...Object.fromEntries(
      STATION_TALK_VIEWS.map((view) => [
        `station-talk-${sizeName(view.insets, view.viewport)}`,
        () => stationTalk(view),
      ]),
    ),
    "activity-keep": activityKeep,
    "growers-greeting": growersGreeting,
    "ada-0659-story-press": artPolicyStoryPress,
    "ada-0390-station-header": stationHeader,
    ...Object.fromEntries(
      STATION_PAGE_VIEWS.map((view) => [
        `ada-0642-station-pages-${view.name}`,
        () => stationPages(view),
      ]),
    ),
    "ada-0493-station-shops": () => stationShops(NOTCH_VIEW.name, NOTCH_VIEW.viewport, true),
    "ada-0493-station-shops-720": () => stationShops("720x360", { height: 360, width: 720 }, false),
    "ada-0493-station-shops-1280": () =>
      stationShops("1280x720", { height: 720, width: 1280 }, false),
    "ada-0493-station-shops-1920": () =>
      stationShops("1920x1080", { height: 1080, width: 1920 }, false),
    "ada-0494-projects-intro": projectsIntro,
    "jobs-active-padding": jobsActivePadding,
    "gc0063-flight": gc0063Flight,
    "gc0063-station": gc0063Station,
    "gk0124-shells": shells,
    "approach-ring": approachRing,
    "sense-range": senseRange,
    "chart-sales": chartSales,
    "chart-track": chartTrack,
    "quest-tracking": questTracking,
    "quest-tracking-label": questTrackingLabel,
    "target-card": targetCard,
    "use-proximity": useProximity,
    "salvagers-yard": salvagersYard,
    "rescue-delivery": rescueDelivery,
    "job-completion-dialogue": jobCompletionDialogue,
    "quest-handover": questHandover,
    "asteroid-clumps": () => asteroidClumps(),
    "asteroid-density": asteroidDensity,
    backdrops,
    controls,
    craft,
    "crystal-rocks": crystalRocks,
    effects,
    "enemy-facing": enemyFacing,
    "enemy-missiles": enemyMissiles,
    "ambient-capital": ambientCapital,
    "escort-formations": escortFormations,
    "enemy-ranges": enemyRanges,
    "enemy-render-cost": enemyRenderCost,
    "enemy-render-scale": enemyRenderScale,
    "enemy-weapons": enemyWeaponSet("enemy-weapons"),
    "enemy-hull-bars": enemyWeaponSet("enemy-hull-bars"),
    "enemy-weapons-battle": enemyWeaponSet("enemy-weapons-battle"),
    fleet,
    "fleet-craft": fleetCraft,
    "fleet-tops": fleetTops,
    "focus-and-galaxy-action": focusAndGalaxyAction,
    "heavy-front-lasers": heavyFrontLasers,
    "holodisk-icon": holodiskIcon,
    "jobs-board": jobsBoard,
    hostile,
    "hostile-tops": hostileTops,
    "keep-moving": keepMoving,
    landmarks,
    "landmark-kinds": landmarkKinds,
    "map-bounds": mapBounds,
    "charting-line": chartingLine,
    "map-currents": mapCurrents,
    "map-explored-cartwheel": mapExplored(2),
    "map-explored-phantom": mapExplored(6),
    "map-explored-sunflower": mapExplored(1),
    "map-followups": mapFollowups,
    "map-landmark-kinds": mapLandmarkKinds,
    "map-ring": mapRing,
    "map-selected-faces": mapSelectedFaces,
    "map-leads": mapLeads,
    "map-poi-phantom": mapPoi(6),
    "map-poi-sunflower": mapPoi(1),
    "map-repeat": mapRepeat,
    "map-tracked": mapTracked,
    "boss-markers": bossMarkers,
    "boss-moves": bossMoves(false),
    mines,
    "boss-moves-reduced": bossMoves(true),
    "course-clock": courseClock,
    "friend-phantom": friendPhantom,
    "friend-cartwheel": friendCartwheel,
    "friend-andromeda": friendAndromeda,
    "friend-needle": friendNeedle,
    "friend-sunflower": friendSunflower,
    "place-tags": placeTags,
    "place-tag-unknown": placeTagUnknown,
    "friend-whirlpool": friendWhirlpool,
    "lamp-lanes": lampLanes,
    "station-defeat": stationDefeat,
    markers,
    needle,
    "ore-field-dust": oreFieldDust,
    "ore-field-labels": oreFieldLabels,
    "zone-markers": zoneMarkers,
    palette: () => palette({ insets: false, viewport: { height: 360, width: 720 } }),
    "palette-notch": () => palette(NOTCH_INSET_VIEW),
    "nose-heavy-missile": noseSet("heavyMissile", 1),
    "nose-laser": noseSet("laser", 1),
    "nose-multi-laser": noseSet("multiLaser", 3),
    "nose-phaser": noseSet("phaser", 1),
    "nose-rapid-missile": noseSet("rapidMissile", 1),
    "nose-scattershot": noseSet("scattershot", 1),
    "phaser-ring": phaserRing,
    "ring-gate-axes": ringGateAxes,
    "ring-speed-signs": ringSpeedSigns,
    "phaser-ring-720": () => phaserRingHud({ height: 360, width: 720 }),
    pickups,
    placements,
    "repeatable-labels": repeatableLabels,
    resources,
    ship,
    "ship-fixes": shipFixes,
    "ship-keyline": shipKeyline,
    "ship-motion": shipMotion,
    "ship-shape": shipShape,
    "shop-rows": shopRows,
    "ship-fixes-l": plumeSet("l"),
    "ship-fixes-m": plumeSet("m"),
    "ship-fixes-s": plumeSet("s"),
    "stations-andromeda-phantom": stationsAndromedaPhantom,
    "stations-sunflower-cartwheel": stationsSunflowerCartwheel,
    "stations-whirlpool-needle": stationsWhirlpoolNeedle,
    "shop-row-centring": shopRowCentring,
    "story-spacing-sunflower": storySpacingSunflower,
    "station-footer-gap": stationFooterGap,
    "two-button-centre": twoButtonCentre,
    "two-button-centre-paging": twoButtonCentrePaging,
    "two-button-centre-station": twoButtonCentreStation,
    "station-welcome-fit": () => stationWelcomeFit(NOTCH_VIEW.viewport, true),
    "station-welcome-fit-1280": () => stationWelcomeFit({ height: 720, width: 1280 }, false),
    "focus-ring-flight": focusRingFlight,
    "focus-ring-home": focusRingHome,
    "focus-ring-station": focusRingStation,
    "ui-policy": uiPolicy,
    "ui-policy-flight": uiPolicyFlight,
    "story-resize": storyResize,
    "final-level-hud": finalLevelHud,
    "weapon-selected": () => weaponSelected({ height: 720, width: 1280 }),
    "weapon-selected-720": () => weaponSelected({ height: 360, width: 720 }),
    weapons,
    "weapons-flat": weaponsFlat,
  };
}
