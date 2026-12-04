import { describe, expect, it } from "vitest";

import { markdownSection, markdownTable, markdownTables, namedRow } from "./markdownTable.ts";

const MARKDOWN = [
  "# Doc",
  "## One",
  "| Value | Setting |",
  "| ----: | ------- |",
  "|   150 | Talk    |",
  "### Inner",
  "  | Parameter | Value |",
  "  | --------- | ----- |",
  "  | Speed     | 2 max |",
  "## Two",
  "| Not | a table |",
  "",
  "| Setting | Value |",
  "| ------- | ----- |",
  "| Talk    | 160   |",
].join("\n");

describe("Markdown table reader", () => {
  it("reads every table, indented ones included, and skips rows without a separator", () => {
    expect(markdownTables(MARKDOWN)).toEqual([
      { header: ["Value", "Setting"], rows: [["150", "Talk"]] },
      { header: ["Parameter", "Value"], rows: [["Speed", "2 max"]] },
      { header: ["Setting", "Value"], rows: [["Talk", "160"]] },
    ]);
  });

  it("keeps a section's subsections and stops at the next heading of its level", () => {
    const one = markdownSection(MARKDOWN, "## One");
    expect(markdownTables(one).map(({ header }) => header[0])).toEqual(["Value", "Parameter"]);
    expect(() => markdownSection(MARKDOWN, "## Three")).toThrow();
  });

  it("finds one table by its leading columns and one row by its name", () => {
    expect(markdownTable(MARKDOWN, "Parameter").rows).toEqual([["Speed", "2 max"]]);
    expect(() => markdownTable(MARKDOWN, "Missing")).toThrow();
    expect(namedRow(MARKDOWN, "Speed")).toEqual({ Parameter: "Speed", Value: "2 max" });
    expect(() => namedRow(MARKDOWN, "Talk")).toThrow();
    expect(namedRow(markdownSection(MARKDOWN, "## Two"), "Talk").Value).toBe("160");
  });
});
