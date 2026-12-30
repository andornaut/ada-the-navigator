import { existsSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { CONTENT } from "../data/content.ts";
import { ECONOMY } from "../data/economy.ts";
import { uiIconUrl } from "../data/uiIconUrl.ts";
import { weaponAt } from "../data/weaponCatalog.ts";
import { SHIP_TRACKS, type ShopRow, shopRow } from "../model/shop.ts";
import { newEconomy } from "../model/upgrades.ts";
import { SHIPPED_SHIP_SOURCES } from "../testing/shippedShipSources.ts";
import { itemDetailName } from "./itemDetailContent.ts";
import { itemGlyph, shopDisplayPrice, shopItemDetail, stationRow } from "./shopView.ts";
import { upgradeableItemDetail, upgradeDetailTitle } from "./upgradeableItemDetail.ts";

const publicFile = (path: string) => new URL(`../../public${path}`, import.meta.url);

describe("shop rows on the station view", () => {
  it("maps items to Art's shop glyphs", () => {
    for (const weapon of [
      "rapidMissile",
      "multiLaser",
      "heavyMissile",
      "scattershot",
      "phaser",
    ] as const) {
      const path = uiIconUrl(`weapon-${weapon}`);
      expect(itemGlyph(ECONOMY, { kind: "weapon", weapon })).toEqual({ kind: "mask", path });
      expect(readFileSync(publicFile(path), "utf8")).toContain('viewBox="0 0 20 20"');
    }
    for (const [weapon, ammo] of [
      ["rapidMissile", "missile"],
      ["heavyMissile", "missile"],
      ["multiLaser", "energy"],
      ["phaser", "energy"],
      ["scattershot", "shell"],
    ] as const) {
      const path = uiIconUrl(`ammo-${ammo}`);
      expect(itemGlyph(ECONOMY, { kind: "ammo", weapon })).toEqual({ kind: "mask", path });
      expect(readFileSync(publicFile(path), "utf8")).toContain('viewBox="0 0 20 20"');
    }
    expect(itemGlyph(ECONOMY, { kind: "weaponUpgrade", weapon: "laser" })).toEqual({
      kind: "upgrade",
      weapon: "laser",
    });
    for (const [track, key] of [
      ["shield", "icon-shop-shield"],
      ["engine", "icon-shop-engine-tuning"],
      ["tractor", "icon-shop-tractor-beam"],
      ["radar", "icon-shop-radar"],
    ] as const) {
      expect(itemGlyph(ECONOMY, { kind: "track", track })).toEqual({ key, kind: "stateVector" });
    }
  });

  it("ships equipment glyphs in both SVG states without legacy sprite pairs", () => {
    for (const key of [
      "icon-shop-engine-tuning",
      "icon-shop-shield",
      "icon-shop-ship-paint",
      "icon-shop-tractor-beam",
      "icon-shop-radar",
    ]) {
      for (const suffix of ["", "-disabled"]) {
        expect(readFileSync(publicFile(uiIconUrl(`${key}${suffix}`)), "utf8")).toContain(
          'width="20" height="20"',
        );
      }
      for (const extension of ["png", "json"]) {
        expect(existsSync(publicFile(`/art/ui/sprites/${key}.${extension}`))).toBe(false);
      }
    }
  });

  it("draws each paint scheme's swatch from its idle frame 48", () => {
    const source = SHIPPED_SHIP_SOURCES!;
    const swatch = (scheme: string) =>
      scheme === ECONOMY.defaultPaint
        ? source.standaloneClassic(48)?.url
        : source.ship(scheme, 48)?.url;
    for (const scheme of ECONOMY.paintOrder) {
      const item = { kind: "paint", scheme } as const;
      expect(itemGlyph(ECONOMY, item, swatch)).toEqual({
        kind: "swatch",
        path: swatch(scheme),
      });
      expect(swatch(scheme)).toMatch(/^data:image\/svg\+xml;base64,/u);
    }
    expect(itemGlyph(ECONOMY, { kind: "paint", scheme: ECONOMY.defaultPaint })).toEqual({
      kind: "swatch",
      path: "",
    });
  });

  it("uses the offered tier for upgrades and keeps ammo pack counts", () => {
    const labels = CONTENT.labels;
    const shield = {
      item: { kind: "track", track: "shield" },
      level: { current: 2, max: 3 },
      owned: false,
      price: 900,
    } as const;
    expect(shopItemDetail(ECONOMY, labels, shield)).toMatchObject({
      description: expect.arrayContaining(["Each level adds 5 shield HP."]),
      identity: { id: "shield", kind: "equipment" },
      level: 3,
      name: "Shield",
    });
    expect(stationRow(ECONOMY, labels, 900, shield)).toMatchObject({ level: "Level 3", tier: 3 });

    const ammo = {
      ...shield,
      item: { kind: "ammo", weapon: "heavyMissile" },
      level: null,
    } as const;
    const pack = shopItemDetail(ECONOMY, labels, ammo);
    expect(pack).toEqual({ description: "", name: "Heavy Missile ammo", quantity: "×45" });
    if ("identity" in pack) {
      throw new Error("Ammo packs are not upgrades");
    }
    expect(itemDetailName(pack)).toBe("Heavy Missile ammo [×45]");
    expect(stationRow(ECONOMY, labels, 900, ammo)).toMatchObject({ level: "×45" });
    expect(stationRow(ECONOMY, labels, 900, ammo).tier).toBeUndefined();
  });

  it("greys every offer Ada cannot buy now and keeps Owned rows normal", () => {
    const labels = CONTENT.labels;
    const economy = {
      ...newEconomy(ECONOMY),
      ownedWeapons: ["multiLaser" as const],
      paint: "cobalt",
      paints: ["classic", "cobalt"],
      stardust: 100,
    };
    economy.levels.engine = 3;
    const state = (row: ShopRow) => stationRow(ECONOMY, labels, economy.stardust, row).state;
    const row = (item: Parameters<typeof shopRow>[2]) => shopRow(ECONOMY, economy, item);
    const ammo = { kind: "ammo", weapon: "multiLaser" } as const;

    // Unaffordable, including an unowned paint swatch.
    expect(state(row({ kind: "track", track: "shield" }))).toBe("unaffordable");
    expect(state(row({ kind: "paint", scheme: "iris" }))).toBe("unaffordable");
    // Requires its weapon, whatever the balance.
    economy.stardust = 100_000;
    expect(
      state({ ...row({ kind: "ammo", weapon: "phaser" }), requiresWeapon: "phaser" as const }),
    ).toBe("unaffordable");
    // Ammunition at 9,999, still priced, against an affordable pack below it.
    expect(state(row(ammo))).toBe("forSale");
    economy.ammo.multiLaser = ECONOMY.ammo.capacity;
    expect(row(ammo)).toMatchObject({ full: true, price: ECONOMY.ammo.packPrice.multiLaser });
    expect(shopDisplayPrice(ECONOMY, row(ammo))).toBe(ECONOMY.ammo.packPrice.multiLaser);
    expect(state(row(ammo))).toBe("unaffordable");
    // The same paint is affordable once Ada has the Stardust.
    expect(state(row({ kind: "paint", scheme: "iris" }))).toBe("forSale");

    // Owned rows keep their normal state, even with no Stardust.
    economy.stardust = 0;
    expect(state(row({ kind: "track", track: "engine" }))).toBe("owned");
    expect(state(row({ kind: "paint", scheme: "cobalt" }))).toBe("owned");
    expect(state(row({ kind: "paint", scheme: "classic" }))).toBe("owned");
    const shield = row({ kind: "track", track: "shield" });
    expect(state({ ...shield, owned: true, price: null, purchased: true })).toBe("owned");
  });

  it.each([
    { kind: "track", track: "engine" },
    { kind: "track", track: "shield" },
    { kind: "track", track: "tractor" },
    { kind: "track", track: "radar" },
    { kind: "weaponUpgrade", weapon: "laser" },
  ] as const)("keeps list and detail tiers in sync for %j", (item) => {
    const labels = CONTENT.labels;
    const offer = shopRow(ECONOMY, newEconomy(ECONOMY), item);
    const purchased = {
      ...offer,
      level: { current: 2, max: 3 },
      owned: true,
      price: null,
      purchased: true,
    } as const;

    for (const row of [offer, purchased]) {
      const list = stationRow(ECONOMY, labels, 0, row);
      const detail = shopItemDetail(ECONOMY, labels, row);
      expect(list.level).toBe("Level 2");
      if (!("identity" in detail)) {
        throw new Error("Expected an upgrade");
      }
      expect(upgradeDetailTitle(detail)).toBe(`${list.name} [2]`);
      expect(detail.description).toEqual(upgradeableItemDetail(detail.identity, 2).description);
    }
  });

  it("shows the offered level on upgrades and marks the actual maximum", () => {
    const labels = CONTENT.labels;
    const economy = newEconomy(ECONOMY);
    const item = { kind: "track", track: "engine" } as const;
    economy.levels.engine = 4;
    const early = shopItemDetail(ECONOMY, labels, shopRow(ECONOMY, economy, item, 3));
    const available = shopItemDetail(ECONOMY, labels, shopRow(ECONOMY, economy, item, 5));
    economy.levels.engine = 5;
    const retained = shopItemDetail(ECONOMY, labels, shopRow(ECONOMY, economy, item, 1));
    const description = [
      "Raises your top speed and helps you accelerate and turn faster.",
      "Each level raises top speed and improves acceleration and turning.",
    ];
    expect(early).toMatchObject({ description, level: 4 });
    expect(available).toMatchObject({ description: description.slice(0, 1), level: 5 });
    expect(available).not.toHaveProperty("maxed");
    expect(retained).toEqual({ ...available, maxed: "Fully upgraded." });
  });

  it.each(["multiLaser", "scattershot"] as const)(
    "uses the offered %s projectile count with the weapon's actual ammunition",
    (weapon) => {
      const economy = newEconomy(ECONOMY);
      economy.ownedWeapons.push(weapon);
      economy.levels.weapons[weapon] = 2;
      const offer = shopRow(ECONOMY, economy, { kind: "weaponUpgrade", weapon }, 5);
      const shop = shopItemDetail(ECONOMY, CONTENT.labels, offer, {
        ownedWeapon: () => ({ ammo: 123, level: 2 }),
      });
      const ship = upgradeableItemDetail({ id: weapon, kind: "weapon" }, 3, { ammo: 123 });
      expect(shop).toEqual(ship);
      const count = weaponAt(weapon, 3).anglesDegrees.length;
      expect(shop.description[0]).toContain(
        weapon === "multiLaser" ? `${count} laser bolts` : `${count} short-range pellets`,
      );
      expect(shop).toMatchObject({ amount: { value: "123" } });
    },
  );

  it("keeps the offered max-level weapon description without its level summary", () => {
    const weapon = "multiLaser";
    const economy = newEconomy(ECONOMY);
    economy.ownedWeapons.push(weapon);
    economy.levels.weapons[weapon] = 4;
    const detail = shopItemDetail(
      ECONOMY,
      CONTENT.labels,
      shopRow(ECONOMY, economy, { kind: "weaponUpgrade", weapon }, 5),
    );
    expect(detail).toMatchObject({ description: ["Fires a fan of 11 laser bolts."], level: 5 });
    expect(detail).not.toHaveProperty("maxed");
  });

  it("keeps the actual tier and ammunition when inspecting an owned weapon row", () => {
    const weapon = "multiLaser";
    const economy = newEconomy(ECONOMY);
    economy.ownedWeapons.push(weapon);
    const row = shopRow(ECONOMY, economy, { kind: "weapon", weapon }, 5);
    expect(
      shopItemDetail(ECONOMY, CONTENT.labels, row, {
        ownedWeapon: () => ({ ammo: 0, level: 5 }),
      }),
    ).toMatchObject({
      amount: { value: "0" },
      description: ["Fires a fan of 11 laser bolts."],
      level: 5,
      maxed: "Fully upgraded.",
    });
  });

  it("puts paint rows in their own group with levels and prices for the rest", () => {
    const economy = { ...newEconomy(ECONOMY), stardust: 200 };
    const rows = [
      ...SHIP_TRACKS.map((track) => ({ kind: "track", track }) as const),
      ...ECONOMY.paintOrder.map((scheme) => ({ kind: "paint", scheme }) as const),
    ].map((item) =>
      stationRow(ECONOMY, CONTENT.labels, economy.stardust, shopRow(ECONOMY, economy, item)),
    );
    expect(rows[0]).toMatchObject({
      glyph: { key: "icon-shop-shield", kind: "stateVector" },
      group: "items",
      level: "Level 2",
      name: "Shield",
      price: 300,
      state: "unaffordable",
    });
    expect(rows[2]).toMatchObject({ name: "Tractor beam", price: 125, state: "forSale" });
    expect(rows[3]).toMatchObject({
      glyph: { key: "icon-shop-radar", kind: "stateVector" },
      group: "items",
      level: "Level 2",
      name: "Radar",
      price: 150,
      state: "forSale",
    });
    expect(rows.slice(4).map((row) => [row.group, row.name, row.state])).toEqual([
      ["paint", "Classic paint", "owned"],
      ["paint", "Cobalt paint", "unaffordable"],
      ["paint", "Obsidian paint", "unaffordable"],
      ["paint", "Crimson paint", "unaffordable"],
      ["paint", "Iris paint", "unaffordable"],
      ["paint", "Amber paint", "unaffordable"],
    ]);
  });
});

it("retains selected unsupported ammunition with caller-supplied requirement text", () => {
  const economy = newEconomy(ECONOMY);
  const row = {
    item: { kind: "ammo" as const, weapon: "rapidMissile" as const },
    level: null,
    owned: false,
    price: null,
    requiresWeapon: "rapidMissile" as const,
  };
  const view = stationRow(
    ECONOMY,
    CONTENT.labels,
    economy.stardust,
    row,
    (weapon) => `Caller requirement: ${weapon}`,
  );
  expect(view).toMatchObject({
    group: "ammo",
    price: ECONOMY.ammo.packPrice.rapidMissile,
    reason: "Caller requirement: rapidMissile",
    requiresWeapon: "rapidMissile",
    state: "unaffordable",
  });
  const supported: ShopRow = { ...row };
  delete supported.requiresWeapon;
  expect(shopDisplayPrice(ECONOMY, row)).toBe(ECONOMY.ammo.packPrice.rapidMissile);
  expect(shopDisplayPrice(ECONOMY, supported)).toBeNull();
  expect(stationRow(ECONOMY, CONTENT.labels, economy.stardust, supported).reason).toBeUndefined();
});
