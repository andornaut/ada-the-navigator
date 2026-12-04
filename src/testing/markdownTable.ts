import { readFileSync } from "node:fs";

// Reads Gameplay's Markdown documents and their tables, for the checks that compare source values
// with the values Gameplay records in tables.

/** A Markdown table: its header cells and its body rows, as trimmed cells. */
export interface MarkdownTable {
  readonly header: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/** A Gameplay document's Markdown (gameplay/<name>). */
export function gameplayDoc(name: string): string {
  return readFileSync(new URL(`../../gameplay/${name}`, import.meta.url), "utf8");
}

const headingLevel = (line: string) => /^(#+) /.exec(line)?.[1]!.length ?? 0;

/**
 * The text under the heading line `heading` (such as "## Ranges"), up to the next heading of the
 * same or a higher level.
 */
export function markdownSection(markdown: string, heading: string): string {
  const lines = markdown.split("\n");
  const start = lines.indexOf(heading);
  if (start < 0) {
    throw new Error(`No heading "${heading}"`);
  }
  const level = headingLevel(heading);
  const end = lines.findIndex((line, index) => {
    const own = headingLevel(line);
    return index > start && own > 0 && own <= level;
  });
  return lines.slice(start + 1, end < 0 ? undefined : end).join("\n");
}

const cellsOf = (line: string) =>
  line
    .trim()
    .slice(1, -1)
    .split("|")
    .map((cell) => cell.trim());

/** Every table in `markdown`, in order. */
export function markdownTables(markdown: string): MarkdownTable[] {
  const tables: MarkdownTable[] = [];
  let block: string[] = [];
  const flush = () => {
    if (block.length >= 2 && cellsOf(block[1]!).every((cell) => /^:?-+:?$/.test(cell))) {
      tables.push({ header: cellsOf(block[0]!), rows: block.slice(2).map(cellsOf) });
    }
    block = [];
  };
  for (const line of markdown.split("\n")) {
    if (line.trim().startsWith("|")) {
      block.push(line);
    } else {
      flush();
    }
  }
  flush();
  return tables;
}

/** The one table in `markdown` whose header starts with `columns`. */
export function markdownTable(markdown: string, ...columns: string[]): MarkdownTable {
  const found = markdownTables(markdown).filter(({ header }) =>
    columns.every((column, index) => header[index] === column),
  );
  if (found.length !== 1) {
    throw new Error(`${found.length} tables start with the columns ${columns.join(", ")}`);
  }
  return found[0]!;
}

/** A table's body rows as records keyed by header cell. */
export function tableRecords(table: MarkdownTable): Record<string, string>[] {
  return table.rows.map((row) =>
    Object.fromEntries(table.header.map((column, index) => [column, row[index] ?? ""])),
  );
}

/**
 * The one row, among every table in `markdown`, that has a cell exactly `name`, keyed by its
 * table's header cells. Gameplay's value tables name a row in one column and give its value in
 * another, in either order.
 */
export function namedRow(markdown: string, name: string): Record<string, string> {
  const found = markdownTables(markdown).flatMap((table) =>
    tableRecords(table).filter((record) => Object.values(record).includes(name)),
  );
  if (found.length !== 1) {
    throw new Error(`${found.length} table rows are named "${name}"`);
  }
  return found[0]!;
}
