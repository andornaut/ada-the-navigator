import { readFileSync } from "node:fs";

import { LOADER_CONFIG } from "@andornaut/game-kit/runtime/load/loaderConfig";
import { createRequiredLoading } from "@andornaut/game-kit/runtime/load/loadingAttempts";
import { afterEach, expect, it, vi } from "vitest";

import { uiIconUrl } from "../../data/uiIconUrl.ts";
import { STATION_STYLE } from "../layout/stationStyle.ts";
import { MODAL_STYLE } from "../modal/style.ts";
import { requireBootUi, type UiManifestIcon, uiManifestUrls } from "./requiredUi.ts";

async function settle() {
  for (let n = 0; n < 20; n++) {
    /* Each turn advances a native decode/registry boundary. */
    // eslint-disable-next-line no-await-in-loop
    await Promise.resolve();
  }
}
function fixture() {
  const images: {
    src: string;
    naturalWidth: number;
    naturalHeight: number;
    resolve: () => void;
    reject: () => void;
    removeAttribute: ReturnType<typeof vi.fn>;
  }[] = [];
  const fetch = vi.fn();
  const required = createRequiredLoading();
  const document = {
    baseURI: "https://game.test/play/",
    createElement: () => {
      let resolve!: () => void, reject!: () => void;
      const decoded = new Promise<void>((yes, no) => {
        resolve = yes;
        reject = () => no(new Error("decode failed"));
      });
      const image = {
        decode: () => decoded,
        naturalHeight: 10,
        naturalWidth: 10,
        reject,
        removeAttribute: vi.fn(),
        resolve,
        src: "",
      };
      images.push(image);
      return image;
    },
  } as unknown as Document;
  const page = {
    document,
    window: {
      clearTimeout: globalThis.clearTimeout,
      fetch,
      setTimeout: globalThis.setTimeout,
    } as unknown as Window,
  };
  return { fetch, images, page, required };
}
const manifest = {
  fonts: [{ png: "fonts/body.png" }],
  icons: [{ key: "close", svg: "icons/close.svg" }],
  sprites: [{ png: "sprites/button.png" }],
};
const shipped = JSON.parse(
  readFileSync(new URL("../../../public/art/ui/manifest.json", import.meta.url), "utf8"),
) as { icons: UiManifestIcon[] };
afterEach(() => vi.useRealTimers());
it("rejects malformed manifest and retries its body before discovering all required sheets", async () => {
  const f = fixture();
  f.fetch
    .mockResolvedValueOnce({ json: async () => ({ sprites: [] }), ok: true })
    .mockResolvedValue({ json: async () => manifest, ok: true });
  const ui = requireBootUi(f.required, f.page);
  await settle();
  expect(f.required.state.kind).toBe("failed");
  expect(f.images).toHaveLength(0);
  expect(ui.manifest).toBeUndefined();
  const retry = f.required.retry();
  await settle();
  expect(f.images).toHaveLength(3);
  f.images.forEach((i) => i.resolve());
  await retry;
  expect(f.required.state.kind).toBe("ready");
  expect(ui.manifest).toBe(manifest);
  f.required.dispose();
  ui.dispose();
});
it("preserves successful bitmap decodes and retries only the failed image, entering once", async () => {
  const f = fixture();
  f.fetch.mockResolvedValue({ json: async () => manifest, ok: true });
  const ui = requireBootUi(f.required, f.page);
  const enter = vi.fn();
  f.required.wait(enter);
  await settle();
  f.images[0]!.resolve();
  f.images[1]!.reject();
  f.images[2]!.resolve();
  await settle();
  expect(enter).not.toHaveBeenCalled();
  const retry = f.required.retry();
  expect(f.required.retry()).toBe(retry);
  await settle();
  expect(f.fetch).toHaveBeenCalledOnce();
  expect(f.images).toHaveLength(4);
  expect(f.images[3]!.src).toBe(f.images[1]!.src);
  f.images[3]!.resolve();
  await retry;
  expect(enter).toHaveBeenCalledOnce();
  f.required.dispose();
  ui.dispose();
});
it("times out required manifest bodies without converting failure into fallback readiness", async () => {
  vi.useFakeTimers();
  const f = fixture();
  f.fetch.mockResolvedValue({ json: () => new Promise(() => {}), ok: true });
  const ui = requireBootUi(f.required, f.page);
  await settle();
  await vi.advanceTimersByTimeAsync(LOADER_CONFIG.timeout);
  expect(f.required.state.kind).toBe("failed");
  expect(f.images).toHaveLength(0);
  f.required.dispose();
  ui.dispose();
});
it("discards stale decode and manifest results after cancellation", async () => {
  const f = fixture();
  let json!: (v: unknown) => void;
  f.fetch.mockResolvedValue({
    json: () =>
      new Promise((resolve) => {
        json = resolve;
      }),
    ok: true,
  });
  const ui = requireBootUi(f.required, f.page);
  await settle();
  f.required.dispose();
  ui.dispose();
  json(manifest);
  await settle();
  expect(f.images).toHaveLength(0);
  expect(f.required.state.kind).toBe("disposed");
});

it.each(["http", "network", "json"])(
  "keeps a required UI %s failure failed until explicit Retry",
  async (kind) => {
    const f = fixture();
    if (kind === "http") {
      f.fetch.mockResolvedValueOnce({ ok: false });
    } else if (kind === "network") {
      f.fetch.mockRejectedValueOnce(new Error("offline"));
    } else {
      f.fetch.mockResolvedValueOnce({
        json: async () => {
          throw new Error("malformed body");
        },
        ok: true,
      });
    }
    f.fetch.mockResolvedValue({ json: async () => manifest, ok: true });
    const ui = requireBootUi(f.required, f.page);
    await settle();
    expect(f.required.state.kind).toBe("failed");
    expect(f.images).toHaveLength(0);
    const retry = f.required.retry();
    await settle();
    f.images.forEach((image) => image.resolve());
    await retry;
    expect(f.required.state.kind).toBe("ready");
    f.required.dispose();
    ui.dispose();
  },
);
it("times out a required bitmap and rejects late decode completion without granting entry", async () => {
  vi.useFakeTimers();
  const f = fixture();
  f.fetch.mockResolvedValue({ json: async () => manifest, ok: true });
  const ui = requireBootUi(f.required, f.page),
    enter = vi.fn();
  f.required.wait(enter);
  await settle();
  f.images[0]!.resolve();
  f.images[2]!.resolve();
  await vi.advanceTimersByTimeAsync(LOADER_CONFIG.timeout);
  expect(f.required.state.kind).toBe("failed");
  f.images[1]!.resolve();
  await settle();
  expect(enter).not.toHaveBeenCalled();
  const retry = f.required.retry();
  await settle();
  f.images[3]!.resolve();
  await retry;
  expect(enter).toHaveBeenCalledOnce();
  f.required.dispose();
  ui.dispose();
});

it("requires each listed SVG control, entering only once it decodes and retrying it alone", async () => {
  const f = fixture();
  f.fetch.mockResolvedValue({ json: async () => manifest, ok: true });
  const ui = requireBootUi(f.required, f.page);
  const enter = vi.fn();
  f.required.wait(enter);
  await settle();
  const svg = f.images.find((image) => image.src === "https://game.test/art/ui/icons/close.svg")!;
  f.images.filter((image) => image !== svg).forEach((image) => image.resolve());
  await settle();
  expect(enter).not.toHaveBeenCalled();
  expect(f.required.state.kind).toBe("loading");
  svg.reject();
  await settle();
  expect(f.required.state.kind).toBe("failed");
  const retry = f.required.retry();
  await settle();
  expect(f.fetch).toHaveBeenCalledOnce();
  expect(f.images).toHaveLength(4);
  expect(f.images[3]!.src).toBe(svg.src);
  f.images[3]!.resolve();
  await retry;
  expect(enter).toHaveBeenCalledOnce();
  f.required.dispose();
  ui.dispose();
});

it.each([
  ["no icons list", { fonts: manifest.fonts, sprites: manifest.sprites }],
  ["an empty icons list", { ...manifest, icons: [] }],
  ["an icon without a key", { ...manifest, icons: [{ svg: "icons/close.svg" }] }],
  ["an icon with an empty key", { ...manifest, icons: [{ key: "", svg: "icons/close.svg" }] }],
  ["an icon without an svg path", { ...manifest, icons: [{ key: "close" }] }],
  ["an icon with a raster path", { ...manifest, icons: [{ key: "close", svg: "close.png" }] }],
  ["an icon that is not an object", { ...manifest, icons: ["icons/close.svg"] }],
  ["an icon outside the UI package", { ...manifest, icons: [{ key: "x", svg: "../x.svg" }] }],
])("rejects a manifest with %s", (_, data) => {
  expect(() => uiManifestUrls(data, "https://game.test/play/")).toThrow();
});

it("boot-gates every SVG control the modal and station CSS draw, at the URL the CSS names", () => {
  const urls = uiManifestUrls(shipped, "https://game.test/play/");
  const icons = shipped.icons.map(({ key, svg }) => {
    expect(`/art/ui/${svg}`).toBe(uiIconUrl(key));
    return `https://game.test${uiIconUrl(key)}`;
  });
  expect(urls).toEqual(expect.arrayContaining(icons));
  const drawn = new Set(
    [
      ...`${MODAL_STYLE}${STATION_STYLE}`.matchAll(
        /url\('(\/art\/ui\/icons\/ui-(?:close|no-entry|switch-[a-z-]+)\.svg)'\)/gu,
      ),
    ].map(([, url]) => url!),
  );
  expect([...drawn].sort()).toEqual(shipped.icons.map(({ key }) => uiIconUrl(key)).sort());
});
