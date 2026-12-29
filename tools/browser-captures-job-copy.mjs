import assert from "node:assert/strict";

import { NOTCH_VIEW } from "../src/testing/deviceViews.ts";
import { measureJobCopy } from "./browser-job-copy.mjs";
import { output, pauseClock, save } from "./browser-support.mjs";

// The Station job copy review sets for tools/browser-captures.mjs (gameplay/quests.md "Station
// jobs", two rendered lines for each description and checklist item). `job-copy-<view>-<galaxy>`
// docks at the resolved galaxy's nearest seeded station, its Jobs pane beside Projects, with one
// offer of each job type the galaxy gives, each naming the longest pool item, landmark or
// destination title its board can show. It measures the Jobs rows, then each offer's Accept, a
// refused Accept while a job is held, its Drop and, held, its Quests detail; then, holding the
// galaxy's repeatable
// activity, the activity row, its Drop, its refused offers and its Quests detail (Cartwheel's
// single-shipment mining contract). Each text is counted in its actual
// column (tools/browser-job-copy.mjs). The views are 720x360 and the notched phone (874x402 with
// its safe-area insets). The set saves job-copy-<view>-<galaxy>.json and fails on any text
// over two lines or clipped, a Jobs pane showing other than its board's first four rows, a box on
// the page that scrolls or a footer on more than one row.

const [
  { GameModel },
  { CONTENT },
  { ECONOMY },
  { supportEntropy },
  { onFixedLayouts },
  { SAVE_RESTORE, restoreSave },
  { ensureDestination, ensureStation },
  { flightStationContext, settlementsNear, worldStationsNear },
  { landmarkSites },
  { JOB_POOL, JOB_REWARDS, JOB_TUNING },
  {
    ACTIVITIES,
    DOCK_REPAIR_REWARD,
    MINING_CONTRACT_REWARD,
    MINING_CONTRACT_SHIPMENT,
    SUPPLY_ITEMS,
  },
  { PHANTOM_DESTINATIONS },
  { deliveryDestination },
  { GALAXY_ID, ROUTE_POSITION },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/data/economy.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/testing/fixedLayouts.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/model/flight/index.ts", import.meta.url)),
  import(new URL("../src/model/stations/index.ts", import.meta.url)),
  import(new URL("../src/model/landmarks.ts", import.meta.url)),
  import(new URL("../src/data/jobs.ts", import.meta.url)),
  import(new URL("../src/data/activities.ts", import.meta.url)),
  import(new URL("../src/data/phantom.ts", import.meta.url)),
  import(new URL("../src/data/destinations.ts", import.meta.url)),
  import(new URL("../src/data/galaxies.ts", import.meta.url)),
]);

const GALAXIES = [1, 2, 3, 4, 5, 6];
/** Each view's viewport and whether it takes the notched phone's insets. */
const VIEWS = {
  [NOTCH_VIEW.name]: [NOTCH_VIEW.viewport, true],
  "720x360": [{ height: 360, width: 720 }, false],
};
/** The most lines each fitted description or checklist item may take. */
const LINE_BUDGET = 2;
/** World units between Ada and the docked station: inside Talk range, where Use offers Dock. */
const DOCK_OFFSET = 150;
const LESSONS = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];
/** Story places that take deliveries (src/data/destinations.ts), by galaxy. */
const DELIVERY_PLACES = { 1: ["growers", "workshop", "salvagers"], 2: ["hub"] };

/** Runs `step` for each item in turn, one renderer at a time. */
const inTurn = (items, step) =>
  items.reduce(
    (previous, item, index) => previous.then(() => step(item, index)),
    Promise.resolve(),
  );
const longest = (values, text = (value) => value) =>
  values.reduce((best, value) => (text(value).length > text(best).length ? value : best));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/**
 * Galaxy `galaxy`'s resolved flight docked at its nearest seeded station, every seeded station
 * known.
 */
function dockedModel(galaxy) {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = GALAXIES;
  model.startGalaxy(galaxy);
  const flight = model.state.flight;
  assert.ok(flight, `The fixture requires galaxy ${galaxy}'s flight`);
  // A resolved chapter offers its activity and community projects, so the Jobs pane shares the
  // page with Projects at its narrowest.
  Object.assign(model.state.progress[galaxy], {
    holodisk: true,
    introduced: true,
    questComplete: true,
    resolved: true,
  });
  model.state.dialogue = null;
  model.state.seenConversations.push(...LESSONS, `arrival:${galaxy}`, `projects:welcome:${galaxy}`);
  flight.shots = [];
  flight.mines = [];
  flight.velocity = { x: 0, y: 0 };
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  const sites = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40000, {
    x: 0,
    y: 0,
  }).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const [issuer] = sites;
  assert.ok(issuer, `Galaxy ${galaxy} has a seeded station`);
  const station = ensureStation(CONTENT, issuer.id, flight);
  flight.player = { x: station.x - DOCK_OFFSET, y: station.y };
  model.state.progress[galaxy].stations = sites.map(({ id }) => id);
  model.state.docked = issuer.id;
  return { issuer, model, sites };
}

/**
 * One offer of each job type the galaxy gives, all at the issuer, each with the longest title
 * its board can show: the boards of the galaxy's stations supply each type's real target, then
 * each takes the pool's longest item, the longest-named eligible landmark or the longest-named
 * known destination.
 */
function copyBoard(galaxy, model, issuer, sites) {
  const flight = model.state.flight;
  for (const site of sites) {
    model.state.docked = site.id;
    model.jobBoard();
  }
  const made = Object.values(model.state.jobs.boards[galaxy] ?? {}).flat();
  const pool = JOB_POOL[galaxy];
  const offers = [];
  const title = (offer) => model.jobText(offer).title;
  const withType = (type) => made.filter((offer) => offer.type === type);
  const survey = withType("survey")[0];
  if (survey) {
    const eligible = model.jobContext(flight).landmarks ?? landmarkSites({}, galaxy);
    const site = longest(eligible, (entry) => title({ ...survey, target: { id: entry.id } }));
    offers.push({ ...survey, target: { id: site.id, x: site.x, y: site.y } });
  }
  const delivery = withType("delivery")[0];
  if (delivery && pool.delivery.length) {
    const progress = model.state.progress[galaxy];
    const known = (DELIVERY_PLACES[galaxy] ?? []).map((id) => {
      assert.ok(deliveryDestination(id), `${id} takes deliveries`);
      progress.known = [...new Set([...progress.known, id])];
      return ensureDestination(CONTENT, id, flight);
    });
    const targets = [...sites.filter(({ id }) => id !== issuer.id), ...known].filter(
      (place) => distance(place, issuer) >= JOB_TUNING.delivery.min,
    );
    const item = longest(pool.delivery);
    const target = longest(targets, (place) => title({ ...delivery, item, target: place }));
    const long = distance(target, issuer) >= JOB_TUNING.delivery.longFrom;
    offers.push({
      ...delivery,
      item,
      // The range's widest amount, for copy fit.
      reward: JOB_REWARDS[ROUTE_POSITION[galaxy]][long ? "deliveryLong" : "deliveryShort"][1],
      target: { id: target.id, x: target.x, y: target.y },
    });
  }
  const rescue = withType("rescue")[0];
  if (rescue && pool.craft.length) {
    offers.push({ ...rescue, item: longest(pool.craft) });
  }
  const search = withType("search")[0];
  if (search && pool.lost.length) {
    offers.push({ ...search, item: longest(pool.lost) });
  }
  const given = [
    "survey",
    ...(pool.delivery.length ? ["delivery"] : []),
    ...(pool.craft.length ? ["rescue"] : []),
    ...(pool.lost.length ? ["search"] : []),
  ];
  assert.deepEqual(
    offers.map(({ type }) => type),
    given,
    `Galaxy ${galaxy}'s boards give each of its job types`,
  );
  const board = offers.map((offer) => ({ ...offer, station: issuer.id }));
  model.state.jobs.boards[galaxy] = { [issuer.id]: board };
  model.state.docked = issuer.id;
  const rows = model.jobBoard().map(({ id }) => id);
  assert.deepEqual(
    rows.slice(0, board.length),
    board.map(({ id }) => id),
    `Galaxy ${galaxy}'s board keeps the copy offers first`,
  );
  return board;
}

/** The galaxy's repeatable activity, held: each variant the Quests and board views can show. */
function heldActivities(galaxy, model, issuer, sites) {
  const flight = model.state.flight;
  const activity = ACTIVITIES[galaxy];
  if (activity.id === "supplyRun") {
    const place = longest(Object.keys(activity.places), (id) => SUPPLY_ITEMS[id] ?? "");
    const target = longest(
      sites.filter((site) => distance(site, issuer) >= JOB_TUNING.delivery.min),
      (site) => model.placeLabel(site.id),
    );
    return [
      {
        carrying: true,
        id: activity.id,
        kind: "activity",
        place,
        reward: JOB_REWARDS[ROUTE_POSITION[galaxy]].deliveryShort[1],
        rewardIsFinal: true,
        target: { id: target.id, x: target.x, y: target.y },
      },
    ];
  }
  if (activity.id === "miningContract") {
    return [
      {
        id: activity.id,
        kind: "activity",
        place: "hub",
        reward: MINING_CONTRACT_REWARD,
        rewardIsFinal: true,
        shipmentOre: MINING_CONTRACT_SHIPMENT,
      },
    ];
  }
  if (activity.id === "guideCalf") {
    const start = { x: flight.player.x + 5000, y: flight.player.y };
    return [
      {
        id: activity.id,
        kind: "activity",
        place: "family",
        reward: activity.reward,
        rewardIsFinal: true,
        start,
      },
    ];
  }
  if (activity.id === "threadNeedle") {
    return [
      {
        cleanRun: true,
        id: activity.id,
        kind: "activity",
        lit: 0,
        place: "elderLoom",
        reward: activity.reward,
        rewardIsFinal: true,
      },
    ];
  }
  if (activity.id === "courierRun") {
    const settlement = longest(settlementsNear({}, ECONOMY, 20000, flight.player), (site) =>
      model.placeLabel(site.id),
    );
    const start = { x: flight.player.x, y: flight.player.y };
    return [
      {
        courier: { patrolSpawned: false, position: start },
        id: activity.id,
        kind: "activity",
        place: "pip",
        reward: activity.reward,
        rewardIsFinal: true,
        start,
        target: { id: settlement.id, x: settlement.x, y: settlement.y },
      },
    ];
  }
  const [place, destination] = PHANTOM_DESTINATIONS;
  const site = flight.objects.find(({ id }) => id === destination) ?? flight.player;
  return [
    {
      // Accept loads the repair parts aboard, as it loads a supply run's item.
      carrying: true,
      id: activity.id,
      kind: "activity",
      place,
      reward: DOCK_REPAIR_REWARD,
      rewardIsFinal: true,
      target: { id: destination, x: site.x, y: site.y },
    },
  ];
}

/**
 * Builds the job copy sets over the runner's fixture helpers: `ctx` supplies openFixture,
 * phoneInsets, fixtureFile and page.
 */
export function jobCopyCaptures(ctx) {
  function canonical(model, name) {
    const serialized = model.save();
    assert.deepEqual(restoreSave(serialized), model.state, `Canonical restore accepts ${name}`);
    ctx.fixtureFile(name, "Station job copy fixture", serialized);
    return serialized;
  }
  async function open(model, name, [viewport, insets]) {
    await ctx.openFixture(canonical(model, name), { live: true, viewport });
    const page = ctx.page();
    if (insets) {
      await pauseClock(page);
      await ctx.phoneInsets();
    }
    await page.clock.resume();
    return page;
  }
  const visible = (page, selector) => page.locator(`${selector} >> visible=true`);
  async function settle(page) {
    await page.mouse.move(0, 0);
    await page.evaluate(
      () =>
        new Promise((done) => {
          requestAnimationFrame(() => requestAnimationFrame(done));
        }),
    );
  }
  async function openJobs(page) {
    await visible(page, '[data-station] [data-action="open-jobs"]').click();
    await visible(page, ".ada-job-list .ada-job-row").first().waitFor();
    await settle(page);
  }
  /**
   * The Jobs list and the page around it: rows, scroll and footer, in CSS px, beside the rows the
   * pane shows of the model's board.
   */
  async function jobsGeometry(page, model) {
    const expected = Math.min(JOB_TUNING.paneRows, model.jobBoard().length);
    const geometry = await visible(page, "[data-station] .ada-station-page").evaluate((card) => {
      const list = card.querySelector(".ada-job-list");
      const rows = [...list.querySelectorAll(".ada-job-row")].filter(
        (row) => row.getClientRects().length,
      );
      const footer = [...card.querySelectorAll(".ui-modal-footer button")].filter(
        (button) => button.getClientRects().length,
      );
      const scrolling = [card, ...card.querySelectorAll("*")]
        .filter(
          (node) =>
            ["auto", "scroll"].includes(getComputedStyle(node).overflowY) &&
            node.scrollHeight > node.clientHeight,
        )
        .map((node) => ({
          className: String(node.className),
          client: node.clientHeight,
          scroll: node.scrollHeight,
        }));
      return {
        footerRows: new Set(footer.map((button) => Math.round(button.getBoundingClientRect().top)))
          .size,
        list: { client: list.clientHeight, scroll: list.scrollHeight },
        rowHeights: rows.map((row) => row.getBoundingClientRect().height),
        rows: rows.map((row) => row.dataset.job),
        scrolling,
      };
    });
    return { expected, ...geometry };
  }
  async function shoot(page, file) {
    await page.screenshot({ path: `${output}/${file}` });
  }
  async function measure(page, record, surface, file) {
    await settle(page);
    for (const item of await measureJobCopy(page)) {
      record.copy.push({ ...item, surface: `${surface}:${item.surface}` });
    }
    await shoot(page, file);
  }
  async function confirmation(page, id) {
    await visible(page, `.ada-job-list .ada-job-row[data-job="${id}"]`).click();
    await visible(page, `[data-dialog="confirm"][data-job="${id}"]`).waitFor();
  }
  /** Opens Quests from Pause in flight and measures the quest's detail page. */
  async function questDetail(page, record, questId, file) {
    await visible(page, '[data-ui-navigation="pause"]').click();
    await visible(page, '[data-action="pause-quests"]').click();
    const entry = page.locator(`.ada-quests-screen [data-quest-id="${questId}"]`);
    const next = page
      .locator(".ada-quests-screen .ada-quest-footer")
      .getByRole("button", { exact: true, name: CONTENT.labels.next });
    // The list pages until the quest's entry shows.
    const find = async () => {
      if (!(await entry.isVisible())) {
        await next.click();
        await find();
      }
    };
    await find();
    await entry.click();
    await visible(page, `[data-job-quest="${questId}"]`).waitFor();
    await measure(page, record, "quest", file);
  }
  async function undock(page) {
    await visible(page, '[data-station] [data-action="jobs-back"]').click();
    await visible(page, '[data-station] [data-action="undock"]').click();
  }

  /** Each offer's Accept and Drop, with the held board and a refused Accept once. */
  async function jobsPhase(galaxy, view, record) {
    const { issuer, model, sites } = dockedModel(galaxy);
    const board = copyBoard(galaxy, model, issuer, sites);
    const name = `job-copy-${view}-${GALAXY_ID[galaxy]}`;
    const page = await open(model, name, VIEWS[view]);
    await openJobs(page);
    // CSS px per logical px, for reading the measured widths in logical px.
    record.unit = await page.evaluate(
      () =>
        parseFloat(
          getComputedStyle(document.querySelector("#app")).getPropertyValue("--ada-unit"),
        ) || 1,
    );
    record.jobs.push({ phase: "offers", ...(await jobsGeometry(page, model)) });
    await measure(page, record, "jobs", `${name}-jobs.png`);
    await inTurn(board, async (offer, index) => {
      await confirmation(page, offer.id);
      await measure(page, record, "accept", `${name}-${offer.type}-accept.png`);
      await visible(page, '[data-action="confirm-buy"]').click();
      await visible(page, `.ada-job-row[data-job="${offer.id}"][data-state="inUse"]`).waitFor();
      await settle(page);
      if (index === 0) {
        record.jobs.push({ phase: "held", ...(await jobsGeometry(page, model)) });
        await measure(page, record, "jobs-held", `${name}-jobs-held.png`);
        await confirmation(page, board[1].id);
        await measure(page, record, "accept-busy", `${name}-busy.png`);
        await visible(page, '[data-action="confirm-cancel"]').click();
      }
      await confirmation(page, offer.id);
      await measure(page, record, "drop", `${name}-${offer.type}-drop.png`);
      await visible(page, '[data-action="drop-confirm"]').click();
      await visible(page, `.ada-job-row[data-job="${offer.id}"][data-state="forSale"]`).waitFor();
    });
    return board;
  }

  /** Each offer held as Accept holds it, its Quests detail opened in flight. */
  async function questPhase(galaxy, view, record, board) {
    await inTurn(board, async (offer) => {
      const { model } = dockedModel(galaxy);
      model.state.docked = null;
      model.state.tasks = {
        [galaxy]: {
          ...structuredClone(offer),
          kind: "job",
          ...(offer.type === "delivery" ? { carrying: true } : {}),
        },
      };
      const name = `job-copy-${view}-${GALAXY_ID[galaxy]}-${offer.type}-quest`;
      const page = await open(model, name, VIEWS[view]);
      await questDetail(page, record, `job:${galaxy}:${offer.id}`, `${name}.png`);
    });
  }

  /** The held activity's row, its Drop, a refused Accept and its Quests detail. */
  async function activityPhase(galaxy, view, record) {
    const { issuer, model, sites } = dockedModel(galaxy);
    const board = copyBoard(galaxy, model, issuer, sites);
    await inTurn(heldActivities(galaxy, model, issuer, sites), async (held, index) => {
      model.state.tasks = { [galaxy]: held };
      const name = `job-copy-${view}-${GALAXY_ID[galaxy]}-activity-${index}`;
      const page = await open(model, name, VIEWS[view]);
      await openJobs(page);
      record.jobs.push({ phase: `activity-${index}`, ...(await jobsGeometry(page, model)) });
      await measure(page, record, "jobs-activity", `${name}-jobs.png`);
      await confirmation(page, board[0].id);
      await measure(page, record, "accept-busy", `${name}-busy.png`);
      await visible(page, '[data-action="confirm-cancel"]').click();
      await confirmation(page, held.id);
      await measure(page, record, "drop", `${name}-drop.png`);
      await visible(page, '[data-action="drop-cancel"]').click();
      await undock(page);
      await questDetail(page, record, `activity:${galaxy}:${held.id}`, `${name}-quest.png`);
    });
  }

  async function jobCopy(view, galaxy) {
    const record = { copy: [], galaxy: GALAXY_ID[galaxy], jobs: [], view };
    try {
      const board = await jobsPhase(galaxy, view, record);
      await questPhase(galaxy, view, record, board);
      await activityPhase(galaxy, view, record);
    } catch (error) {
      await shoot(ctx.page(), `job-copy-${view}-${GALAXY_ID[galaxy]}-failure.png`);
      throw error;
    } finally {
      save(`job-copy-${view}-${GALAXY_ID[galaxy]}.json`, record);
    }
    assert.deepEqual(
      record.copy.filter(({ clipped, lines }) => clipped || lines > LINE_BUDGET),
      [],
      `Job copy fits ${LINE_BUDGET} lines at ${view} in ${GALAXY_ID[galaxy]}`,
    );
    assert.deepEqual(
      record.jobs.filter(
        ({ expected, footerRows, list, rows, scrolling }) =>
          rows.length !== expected ||
          list.scroll > list.client ||
          scrolling.length > 0 ||
          footerRows !== 1,
      ),
      [],
      `Jobs rows, scroll and footer at ${view} in ${GALAXY_ID[galaxy]}`,
    );
  }

  return Object.fromEntries(
    Object.keys(VIEWS).flatMap((view) =>
      GALAXIES.map((galaxy) => [
        `job-copy-${view}-${GALAXY_ID[galaxy]}`,
        () => jobCopy(view, galaxy),
      ]),
    ),
  );
}
