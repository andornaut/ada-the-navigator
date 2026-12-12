import { validateLayoutTree } from "@andornaut/game-kit/runtime/ui/layoutTree";
import { describe, expect, it } from "vitest";

import type { StationRow } from "./station.ts";
import { stationShopRowTree, stationShopTree } from "./stationShopTree.ts";

const labels = {
  inUse: "In use",
  owned: "Owned",
  projectContribution: "Donation",
  projectFunded: "Funded",
  stardust: "Stardust",
};
const row: StationRow = {
  glyph: { key: "icon-shop-shield", kind: "stateVector" },
  group: "items",
  key: "opaque",
  level: "[2]",
  name: "Item",
  price: 17,
  state: "forSale",
};
describe("native Shop configuration", () => {
  it.each(["forSale", "owned", "inUse"] as const)(
    "preserves %s presentation without action policy",
    (state) => {
      const tree = stationShopRowTree(labels, { ...row, state });
      validateLayoutTree({ name: [], row: ["parts"], trailing: [], well: [] }, tree);
      const text = state === "inUse" ? "In use" : state === "owned" ? "Owned" : "17";
      expect(tree.props).toEqual({ ariaLabel: `Item, [2], ${text}`, id: "opaque", state });
      expect(tree.slots!.parts!.map((node) => node.key)).toEqual(["well", "name", "trailing"]);
      expect(tree.slots!.parts![0]).toMatchObject({ props: { glyph: row.glyph } });
      expect(tree.slots!.parts![2]).toMatchObject({
        props: { className: text === "17" ? "ada-price" : "ada-owned", text },
      });
    },
  );
  it("retains funded wording, absent levels and null prices", () => {
    expect(
      stationShopRowTree(labels, { ...row, project: true, state: "owned" }).props.ariaLabel,
    ).toBe("Item, [2], Funded");
    expect(stationShopRowTree(labels, { ...row, level: "", price: null }).props.ariaLabel).toBe(
      "Item",
    );
  });
  it.each([
    { level: "", price: 10, spoken: "Item, Donation: 10 Stardust", state: "unaffordable" },
    { level: "3 of 10", price: 7, spoken: "Item, 3 of 10, Donation: 7 Stardust", state: "forSale" },
  ] as const)(
    "signs a $state project's visible donation only",
    ({ level, price, spoken, state }) => {
      const tree = stationShopRowTree(labels, { ...row, level, price, project: true, state });
      expect(tree.props.ariaLabel).toBe(spoken);
      expect(tree.slots!.parts![2]).toMatchObject({
        props: { className: "ada-price", text: `−${price}` },
      });
    },
  );
  it.each([1, 3])("keeps group order and one paint heading with %i columns", (columns) => {
    const rows = ["paint", "items", "ammo", "paint", "items", "paint"].map((group, index) => ({
      ...row,
      group: group as StationRow["group"],
      key: String(index),
    }));
    const trees = stationShopTree({ columns, paintHeading: "Paint" }, rows);
    for (const tree of trees) {
      validateLayoutTree({ group: [] }, tree);
    }
    expect(trees.flatMap((tree) => tree.props.indices)).toEqual([2, 1, 4, 0, 3, 5]);
    expect(trees.filter((tree) => tree.props.heading !== null).map((tree) => tree.props)).toEqual([
      { heading: "Paint", indices: [0, 3, 5].slice(0, columns) },
    ]);
    expect(trees.every((tree) => tree.props.indices.length <= columns)).toBe(true);
    expect(stationShopTree({ columns, paintHeading: "Paint" }, [])).toEqual([]);
  });
});

it("shows the caller requirement and the quoted price on locked ammo", () => {
  const tree = stationShopRowTree(labels, {
    ...row,
    group: "ammo",
    reason: "Caller requirement",
    requiresWeapon: "rapidMissile",
    state: "unaffordable",
  });
  expect(tree.props).toMatchObject({
    ariaLabel: "Item, [2], Caller requirement, 17",
    requiresWeapon: "rapidMissile",
    state: "unaffordable",
  });
  expect(tree.slots!.parts![2]).toMatchObject({
    props: { className: "ada-price", text: "17" },
  });
});

it("keeps pack/level information alongside requirement text in the native name port", () => {
  const tree = stationShopRowTree(labels, {
    ...row,
    group: "ammo",
    price: null,
    reason: "Caller requirement",
    requiresWeapon: "rapidMissile",
    state: "unaffordable",
  });
  expect(tree.slots!.parts![1]).toMatchObject({
    props: { level: "[2]", reason: "Caller requirement", title: "Item" },
  });
});
