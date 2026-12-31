import assert from "node:assert/strict";

import { NOTCH_VIEW } from "../src/testing/deviceViews.ts";
import { measureJobCopy } from "./browser-job-copy.mjs";
import { output, pauseClock, save } from "./browser-support.mjs";

// The Quest details review sets for tools/browser-captures.mjs (art/layout.md "Quest detail"),
// each at 720x360 and on the notched phone. `quest-titles` opens the widest story titles,
// Sunflower's Hammer step, its tool kit and spare parts steps with their routes, and an accepted
// posted lead. `quest-bodies` opens held jobs naming the widest known stations: deliveries in
// Sunflower and Andromeda, whose routes drop To to a second row, Sunflower's widest supply run and
// Needle's ring course with a best time. Each saves <set>-<view>-<fixture>.png and <set>.json, and
// fails when a title takes more lines than it may (two for a known station name, else one), a
// description more than two, or a box in the card scrolls, or a reward without objective rows is
// off the box's middle. The JSON records the scroll body's client and scroll heights and each
// route's box, endpoint faces and
// press areas, and arrow in CSS px.

const [
  { GameModel },
  { CONTENT },
  { supportEntropy },
  { onFixedLayouts },
  { SAVE_RESTORE, restoreSave },
  { ECONOMY },
  { ensureStation },
  { flightStationContext, stationDisplayName, worldStationsNear },
  { JOB_POOL },
  { SUPPLY_ITEMS },
  { measure },
  { TYPE },
  { fill },
] = await Promise.all([
  import(new URL("../src/model/game/gameModel.ts", import.meta.url)),
  import(new URL("../src/data/content.ts", import.meta.url)),
  import(new URL("../src/testing/launch.ts", import.meta.url)),
  import(new URL("../src/testing/fixedLayouts.ts", import.meta.url)),
  import(new URL("../src/saving/index.ts", import.meta.url)),
  import(new URL("../src/data/economy.ts", import.meta.url)),
  import(new URL("../src/model/flight/index.ts", import.meta.url)),
  import(new URL("../src/model/stations/index.ts", import.meta.url)),
  import(new URL("../src/data/jobs.ts", import.meta.url)),
  import(new URL("../src/data/activities.ts", import.meta.url)),
  import(new URL("../src/testing/textMetrics.ts", import.meta.url)),
  import(new URL("../src/data/layout.ts", import.meta.url)),
  import(new URL("../src/model/shop.ts", import.meta.url)),
]);

/** Each view's viewport and whether it takes the notched phone's insets. */
const VIEWS = {
  [NOTCH_VIEW.name]: [NOTCH_VIEW.viewport, true],
  "720x360": [{ height: 360, width: 720 }, false],
};
/** The most lines a description may take. */
const LINE_BUDGET = 2;
const LESSONS = ["lesson:move", "lesson:aim", "lesson:dock", "lesson:stardust"];

const SUNFLOWER_KNOWN = ["growers", "workshop", "salvagers"];
/** Story fixtures whose step has an authored description (gameplay/quests.md). */
const DESCRIBED = [
  "go-home",
  "go-home-unlock",
  "toolkit",
  "hammer",
  "spare-parts",
  "carrier",
  "regulars",
];
/** Story fixtures: each chapter progress and the objective it makes current. */
const STORIES = [
  {
    galaxy: 2,
    index: CONTENT.chapters[2].objectives.length - 1,
    name: "go-home",
    progress: { holodisk: true, introduced: true, questComplete: true, stage: 5 },
  },
  {
    galaxy: 1,
    index: CONTENT.chapters[1].objectives.length - 1,
    name: "go-home-unlock",
    progress: {
      holodisk: true,
      introduced: true,
      known: SUNFLOWER_KNOWN,
      questComplete: true,
      stage: 4,
    },
    unlocked: [1],
  },
  {
    galaxy: 1,
    index: 2,
    name: "toolkit",
    progress: { introduced: true, known: SUNFLOWER_KNOWN, stage: 2 },
  },
  {
    galaxy: 1,
    index: 3,
    name: "hammer",
    progress: { introduced: true, known: SUNFLOWER_KNOWN, questItem: "parts", stage: 3 },
  },
  {
    galaxy: 1,
    index: 4,
    name: "spare-parts",
    progress: { captainReleased: true, introduced: true, known: SUNFLOWER_KNOWN, stage: 3 },
  },
  {
    galaxy: 2,
    index: 3,
    name: "carrier",
    progress: { introduced: true, stage: 3 },
  },
  {
    galaxy: 2,
    index: 4,
    name: "regulars",
    progress: { captainReleased: true, introduced: true, stage: 3 },
  },
  {
    galaxy: 4,
    index: 2,
    name: "practice-channel",
    progress: {
      introduced: true,
      known: ["elderLoom", "needlePractice"],
      needle: { approach: "independent", briefed: true, eyeLit: 0, met: true, practiceLit: 0 },
    },
  },
];

const inTurn = (items, step) =>
  items.reduce(
    (previous, item, index) => previous.then(() => step(item, index)),
    Promise.resolve(),
  );

/** Galaxy `galaxy`'s opened flight, cleared of enemies and lessons. */
function flightModel(galaxy) {
  const model = onFixedLayouts(new GameModel(CONTENT, supportEntropy, SAVE_RESTORE));
  model.state.unlocked = [1, 2, 3, 4, 5, 6];
  model.startGalaxy(galaxy);
  const flight = model.state.flight;
  assert.ok(flight, `The fixture requires galaxy ${galaxy}'s flight`);
  model.state.dialogue = null;
  model.state.seenConversations.push(...LESSONS, `arrival:${galaxy}`);
  flight.shots = [];
  flight.mines = [];
  flight.velocity = { x: 0, y: 0 };
  flight.objects = flight.objects.filter(({ kind }) => kind !== "enemy");
  return model;
}

/** Galaxy `galaxy`'s flight with `progress` applied and the objective at `index` current. */
function storyModel({ galaxy, index, progress, unlocked }) {
  const model = flightModel(galaxy);
  if (unlocked) {
    model.state.unlocked = unlocked;
  }
  const current = model.state.progress[galaxy];
  const { needle, ...rest } = progress;
  Object.assign(current, rest);
  if (needle) {
    current.needle = { ...current.needle, ...needle };
  }
  const title = CONTENT.chapters[galaxy].objectives[index];
  assert.equal(model.objective, title, `Galaxy ${galaxy}'s fixture shows "${title}"`);
  return { model, questId: `story:${galaxy}:${current.stage}`, title };
}

/**
 * Sunflower's flight holding a posted lead: a seeded station's search or rescue offer under a
 * point-of-interest lead id, as an exploration discovery posts it, accepted on its issuer's board.
 * Quests lists a posted lead only once it is accepted (gameplay/quests.md "Posted leads").
 */
function leadModel() {
  const galaxy = 1;
  const model = flightModel(galaxy);
  const flight = model.state.flight;
  const sites = worldStationsNear(flightStationContext(flight), ECONOMY, galaxy, 40000, {
    x: 0,
    y: 0,
  });
  for (const site of sites) {
    ensureStation(CONTENT, site.id, flight);
    model.state.docked = site.id;
    model.jobBoard();
  }
  model.state.docked = null;
  const offer = Object.values(model.state.jobs.boards[galaxy] ?? {})
    .flat()
    .find(({ type }) => type === "search" || type === "rescue");
  assert.ok(offer, "A Sunflower board offers a search or rescue to post as a lead");
  model.state.progress[galaxy].stations = sites.map(({ id }) => id);
  const lead = { ...structuredClone(offer), id: `lead:poi:${galaxy}:0,0:0` };
  model.state.jobs.boards[galaxy] = { [offer.station]: [lead] };
  model.state.docked = offer.station;
  model.jobBoard();
  assert.equal(model.acceptJob(lead.id), "accepted", "Ada accepts the posted lead");
  model.undock();
  return heldJobQuest(model, galaxy);
}

/** The galaxy's held job or activity as its Quests row lists it. */
function heldJobQuest(model, galaxy) {
  const entry = model.quests.find((quest) => quest.galaxy === galaxy && quest.line.kind === "job");
  assert.ok(entry, `Galaxy ${galaxy} lists its held job in Quests`);
  return { model, questId: entry.id, title: entry.line.text };
}

/** Width of `text` in the Quest detail title's type. */
const titleWidth = (text) => measure(text, TYPE.heading.size, "bold");

/** The galaxy's seeded stations around Ada, widest display name first. */
function widestStations(model, galaxy) {
  const flight = model.state.flight;
  const sites = worldStationsNear(
    flightStationContext(flight),
    ECONOMY,
    galaxy,
    130000,
    flight.player,
  );
  assert.ok(sites.length > 1, `Galaxy ${galaxy} has stations`);
  return sites
    .map((site) => ({ site, width: titleWidth(stationDisplayName(site.id)) }))
    .sort((a, b) => b.width - a.width)
    .map(({ site }) => site);
}

/** The galaxy's flight carrying a delivery between its two widest known stations. */
function deliveryModel(galaxy) {
  const model = flightModel(galaxy);
  const [target, source] = widestStations(model, galaxy);
  model.state.progress[galaxy].stations = [source.id, target.id];
  const place = stationDisplayName(target.id);
  const title = (item) => titleWidth(fill(CONTENT.labels.deliveryTitle, { item, place }));
  const [item] = [...JOB_POOL[galaxy].delivery].sort((a, b) => title(b) - title(a));
  model.state.tasks[galaxy] = {
    carrying: true,
    id: "named-delivery",
    item,
    kind: "job",
    reward: 60,
    rewardIsFinal: true,
    station: source.id,
    target: { id: target.id, x: target.x, y: target.y },
    type: "delivery",
  };
  return heldJobQuest(model, galaxy);
}

/** Sunflower's flight holding its widest supply run, bound for its widest known station. */
function supplyModel() {
  const galaxy = 1;
  const model = flightModel(galaxy);
  const [target] = widestStations(model, galaxy);
  model.state.progress[galaxy].stations = [target.id];
  const [place] = Object.keys(SUPPLY_ITEMS).sort(
    (a, b) => titleWidth(SUPPLY_ITEMS[b]) - titleWidth(SUPPLY_ITEMS[a]),
  );
  model.state.tasks[galaxy] = {
    carrying: false,
    id: "supplyRun",
    kind: "activity",
    place,
    reward: 50,
    rewardIsFinal: true,
    target: { id: target.id, x: target.x, y: target.y },
  };
  return heldJobQuest(model, galaxy);
}

/** Needle's flight in a clean Thread the needle run, with a best time. */
function ringCourseModel() {
  const galaxy = 4;
  const model = flightModel(galaxy);
  model.state.progress[galaxy].courseBest = 1234;
  model.state.tasks[galaxy] = {
    cleanRun: true,
    id: "threadNeedle",
    kind: "activity",
    lit: 2,
    place: "elderLoom",
    reward: 220,
    rewardIsFinal: true,
    seconds: 41.2,
  };
  return heldJobQuest(model, galaxy);
}

/** Each set's fixtures by name, and the most lines their titles may take. */
const SETS = {
  "quest-bodies": {
    fixtures: [
      ["delivery-sunflower", () => deliveryModel(1)],
      ["delivery-andromeda", () => deliveryModel(5)],
      ["supply", supplyModel],
      ["ring-course", ringCourseModel],
    ],
    // A title naming a known station may take two lines (art/layout.md "Quest detail").
    titleLines: 2,
  },
  "quest-titles": {
    fixtures: [
      ...STORIES.map((story) => [story.name, () => storyModel(story)]),
      ["lead", leadModel],
    ],
    titleLines: 1,
  },
};

/**
 * Builds the Quest details sets over the runner's fixture helpers: `ctx` supplies openFixture,
 * phoneInsets, fixtureFile and page.
 */
export function questTitleCaptures(ctx) {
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
  async function open(model, name, [viewport, insets]) {
    const serialized = model.save();
    assert.deepEqual(restoreSave(serialized), model.state, `Canonical restore accepts ${name}`);
    ctx.fixtureFile(name, "Quest title fixture", serialized);
    await ctx.openFixture(serialized, { live: true, viewport });
    const page = ctx.page();
    if (insets) {
      await pauseClock(page);
      await ctx.phoneInsets();
    }
    await page.clock.resume();
    return page;
  }
  /** The detail card's title lines and every box in it that scrolls. */
  function geometry(card) {
    const dialog = card.closest('[role="dialog"]') ?? card;
    const labelledBy = dialog.getAttribute("aria-labelledby");
    const heading =
      (labelledBy && document.getElementById(labelledBy)) ||
      dialog.querySelector('h1, h2, [role="heading"]');
    // Each line's top from the title's text alone: an icon or badge beside it sits at another top.
    const tops = new Set();
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) {
        if (rect.width > 0 && rect.height > 0) {
          tops.add(Math.round(rect.top));
        }
      }
    }
    const scroller = card.querySelector(".ui-modal-body");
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
    const box = (element) => {
      const rect = element.getBoundingClientRect();
      return { height: rect.height, width: rect.width, x: rect.x, y: rect.y };
    };
    const content = box(card.querySelector(".ada-quest-content"));
    const reward = box(card.querySelector(".ada-quest-reward"));
    const route = card.querySelector(".ada-quest-route");
    const press = (endpoint) => {
      const style = getComputedStyle(endpoint, "::before");
      const face = box(endpoint);
      // The press area's top and bottom offsets from the face, in CSS px.
      const chip = endpoint.firstElementChild !== endpoint.lastElementChild;
      return { bottom: -parseFloat(style.bottom), chip, face, top: -parseFloat(style.top) };
    };
    return {
      body: scroller && { client: scroller.clientHeight, scroll: scroller.scrollHeight },
      description: card.querySelector(".ada-quest-description")?.textContent.trim() ?? null,
      overflow: heading.dataset.titleOverflow ?? null,
      // How far a reward alone in its column centres from the middle of the box, in CSS px.
      rewardOffset: card.querySelector(".ada-quest-objectives")
        ? null
        : reward.y + reward.height / 2 - (content.y + content.height / 2),
      route: route && {
        arrow: box(route.querySelector(".ada-quest-arrow")),
        box: box(route),
        endpoints: [...route.querySelectorAll(".ada-quest-endpoint")].map(press),
        stacked: route.hasAttribute("data-stacked"),
      },
      text: heading.textContent.trim(),
      titleLines: tops.size,
      scrolling,
    };
  }

  async function questDetails(set) {
    const { fixtures, titleLines: lineLimit } = SETS[set];
    const report = [];
    try {
      await inTurn(Object.keys(VIEWS), (view) =>
        inTurn(fixtures, async ([fixture, build]) => {
          const { model, questId, title } = build();
          const name = `${set}-${view}-${fixture}`;
          const page = await open(model, name, VIEWS[view]);
          await visible(page, '[data-ui-navigation="pause"]').click();
          await visible(page, '[data-action="pause-quests"]').click();
          await visible(page, `.ada-quests-screen [data-quest-id="${questId}"]`).click();
          await visible(page, ".ada-quests-screen .ada-quest-objective").waitFor();
          await settle(page);
          const shown = await visible(page, ".ada-quests-screen").evaluate(geometry);
          const copy = (await measureJobCopy(page)).filter(
            ({ clipped, lines }) => clipped || lines > LINE_BUDGET,
          );
          await page.screenshot({ path: `${output}/${name}.png` });
          report.push({ copy, fixture, title, view, ...shown });
        }),
      );
    } finally {
      save(`${set}.json`, report);
    }
    assert.deepEqual(
      report.filter(
        ({
          copy,
          description,
          fixture,
          overflow,
          rewardOffset,
          route,
          scrolling,
          text,
          title,
          titleLines,
        }) =>
          !text.startsWith(title) ||
          Math.abs(rewardOffset ?? 0) > 0.5 ||
          // A described story step fills the left column.
          (DESCRIBED.includes(fixture) && !description) ||
          // Every chip endpoint face is its chip and place on one line, enabled or refused. An
          // unlocated endpoint has no chip, so its face is its text line.
          (route?.endpoints ?? [])
            .filter(({ chip }) => chip)
            .some(({ face }, _, chips) => Math.abs(face.height - chips[0].face.height) > 0.5) ||
          titleLines < 1 ||
          titleLines > lineLimit ||
          overflow !== null ||
          copy.length > 0 ||
          scrolling.length > 0,
      ),
      [],
      "Each Quest details title fits, its route faces match, a lone reward is centred and no box scrolls",
    );
  }

  return Object.fromEntries(Object.keys(SETS).map((set) => [set, () => questDetails(set)]));
}
