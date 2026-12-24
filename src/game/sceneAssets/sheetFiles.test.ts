import { EventEmitter } from "node:events";

import { expect, it, vi } from "vitest";

import { splitSheetFiles } from "./sheetFiles.ts";

function add(loader: EventEmitter, type: string, responseText: string) {
  const whole = vi.fn();
  const file = {
    data: undefined as unknown,
    onProcess: whole,
    onProcessComplete: vi.fn(),
    onProcessError: vi.fn(),
    type,
    xhrLoader: { responseText },
  };
  loader.emit("addfile", "key", type, loader, file);
  file.onProcess();
  return { file, whole };
}

it("caches an XML file as its split sheet, and fails text that is no sheet", () => {
  const loader = new EventEmitter();
  const stop = splitSheetFiles(loader as unknown as Parameters<typeof splitSheetFiles>[0]);
  const { file, whole } = add(loader, "xml", `<svg><svg id="a"/></svg>`);
  expect(whole).not.toHaveBeenCalled();
  expect(file.data).toMatchObject({ members: expect.any(Function) as unknown });
  expect(file.onProcessComplete).toHaveBeenCalledOnce();

  const page = add(loader, "xml", "<!doctype html>").file;
  expect(page.onProcessComplete).not.toHaveBeenCalled();
  expect(page.onProcessError).toHaveBeenCalledOnce();

  expect(add(loader, "json", "{}").whole).toHaveBeenCalledOnce();
  stop();
  expect(add(loader, "xml", "<svg></svg>").whole).toHaveBeenCalledOnce();
});
