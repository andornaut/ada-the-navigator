import { expect, it } from "vitest";

import { downloadSizeAssetsPlugin } from "./downloadSizeAssets.ts";

type Bundle = Record<
  string,
  { fileName: string; source?: string | Uint8Array; type: "asset" | "chunk" }
>;

function compact(bundle: Bundle): Bundle {
  const generateBundle = downloadSizeAssetsPlugin().generateBundle as (
    options: unknown,
    bundle: Bundle,
  ) => void;
  generateBundle({}, bundle);
  return bundle;
}
const asset = (fileName: string, source: string | Uint8Array) => ({
  fileName,
  source,
  type: "asset" as const,
});

it("removes only the whitespace between JSON tokens", () => {
  const source = [
    "{",
    '  "plain": [ 1.50, -0.0, 1e3 ,\ttrue , null ],',
    '  "spaced  key" : "two  spaces,\\ttab and { \\"quoted\\" : [ 1 , 2 ] }",',
    '  "ends with a backslash \\\\" : "next \\u00e9" ,',
    '  "nested": { "b": 2, "a": 1 }',
    "}",
    "",
  ].join("\r\n");
  const { "data.json": file } = compact({ "data.json": asset("art/data.json", source) });
  expect(file!.source).toBe(
    '{"plain":[1.50,-0.0,1e3,true,null],' +
      '"spaced  key":"two  spaces,\\ttab and { \\"quoted\\" : [ 1 , 2 ] }",' +
      '"ends with a backslash \\\\":"next \\u00e9",' +
      '"nested":{"b":2,"a":1}}',
  );
  expect(JSON.parse(file!.source as string)).toEqual(JSON.parse(source));
});

it("compacts a JSON asset emitted as bytes and leaves other files alone", () => {
  const svg = '<svg viewBox="0 0 1 1">\n  <path d="M 0 0"/>\n</svg>\n';
  const code = 'export default { "a": 1 };\n';
  const bundle = compact({
    "bytes.json": asset("art/bytes.json", new TextEncoder().encode('{ "é": [ 1, 2 ] }\n')),
    "chunk.json": { fileName: "assets/chunk.json", source: code, type: "chunk" },
    "shape.svg": asset("art/shape.svg", svg),
  });
  expect(bundle["bytes.json"]!.source).toBe('{"é":[1,2]}');
  expect(bundle["chunk.json"]!.source).toBe(code);
  expect(bundle["shape.svg"]!.source).toBe(svg);
});

it("fails the build on a JSON asset that does not parse", () => {
  expect(() => compact({ "bad.json": asset("art/bad.json", '{ "a": 1, }') })).toThrow(SyntaxError);
});
