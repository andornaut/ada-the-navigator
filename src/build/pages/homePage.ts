import { readFile } from "node:fs/promises";

import { webManifestPlugin as kitWebManifestPlugin } from "@andornaut/game-kit/build/webManifestPlugin";
import { installStepsDialogHtml } from "@andornaut/game-kit/runtime/web/pwa/installSteps";
import type { Plugin } from "vite";

import {
  readQuantumJump,
  readShipMaterialPalettes,
  readShipMaterials,
  ShipMaterialSources,
} from "../../art/index.ts";
import { CONTENT } from "../../data/content.ts";
import { CONTROL_WORDS } from "../../data/controlWords.ts";
import { ECONOMY } from "../../data/economy.ts";
import { HOME_COPY } from "../../data/homeCopy.ts";
import { START_SHIP_HEADING } from "../../data/startShip.ts";
import { controlHelpMarkup, escaped } from "../../ui/controlHelp/index.ts";

interface HomeCopy {
  readonly description: string;
  readonly mobile: string;
}

// The landing page's install steps dialog, which the kit's landing page setup opens: the kit's
// steps for each browser kind, styled by public/site.css.
const INSTALL_STEPS_DIALOG = installStepsDialogHtml({
  classes: { body: "site-steps-body", close: "site-steps-close", dialog: "site-steps" },
  closeLabel: CONTENT.labels.close!,
  id: "install-steps",
});

// pages/index.html with each %HOME_<KEY>% token replaced by its escaped string, so the visible
// subline and its meta description come from one string. The Mobile controls line follows each
// named control with its icon, as the game's lessons do, and %HOME_INSTALL_STEPS% is the install
// steps dialog.
export function homePageHtml(copy: HomeCopy, html: string): string {
  const values: Readonly<Record<string, string>> = {
    DESCRIPTION: escaped(copy.description),
    INSTALL_STEPS: INSTALL_STEPS_DIALOG,
    MOBILE: controlHelpMarkup(CONTROL_WORDS, copy.mobile),
  };
  return html.replace(/%HOME_([A-Z_]+)%/gu, (_, key: string) => {
    const value = values[key];
    if (value === undefined) {
      throw new Error(`Unknown home page copy token ${key}`);
    }
    return value;
  });
}

const CLASSIC_SHIP = /%CLASSIC_SHIP_(START|40)%/gu;

export function prebootShipHtml(html: string, sources: ShipMaterialSources): string {
  return html.replace(CLASSIC_SHIP, (_, token: string) => {
    const heading = token === "START" ? START_SHIP_HEADING : Number(token);
    const frame = sources.standaloneClassic(heading);
    if (!frame) {
      throw new Error(`Required preboot ship heading ${heading} is missing`);
    }
    return frame.url;
  });
}

async function prebootShipSources(): Promise<ShipMaterialSources> {
  const art = new URL("../../../public/art/", import.meta.url);
  const json = async (path: string): Promise<unknown> =>
    JSON.parse(await readFile(new URL(path, art), "utf8"));
  const [payload, colors, jumpData] = await Promise.all([
    json("ship-materials.json"),
    json("ship-paint.json"),
    json("quantum-jump.json"),
  ]);
  const jump = readQuantumJump(jumpData);
  const geometry =
    jump &&
    readShipMaterials(
      { poses: jump.warp.poses.map(({ id }) => id), warpHeading: jump.warp.heading },
      payload,
    );
  const palettes = readShipMaterialPalettes(ECONOMY.paintOrder, colors);
  if (!geometry || !palettes) {
    throw new Error("Required preboot ship materials are invalid");
  }
  return new ShipMaterialSources(geometry, palettes);
}

// Resolve the two pre-script Classic images before Vite resolves HTML asset paths.
export function homePagePlugin(): Plugin {
  return {
    name: "ada-home-page-copy",
    transformIndexHtml: {
      async handler(html) {
        const resolved = homePageHtml(HOME_COPY, html);
        return resolved.includes("%CLASSIC_SHIP_")
          ? prebootShipHtml(resolved, await prebootShipSources())
          : resolved;
      },
      order: "pre",
    },
  };
}

// The web app manifest (public/manifest.webmanifest) with the landing page's description in
// place of its "%HOME_DESCRIPTION%" string, in dev and in the build output. In a build it runs
// after the kit's hashedIconsPlugin writes the manifest and before precachePlugin reads it, so
// vite.config.ts lists it between them.
export function webManifestPlugin(): Plugin {
  return kitWebManifestPlugin({
    token: '"%HOME_DESCRIPTION%"',
    value: HOME_COPY.description,
    webManifest: "/manifest.webmanifest",
  });
}
