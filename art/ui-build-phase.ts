import { readFileSync } from "node:fs";

import paths from "./build-paths.json" with { type: "json" };

const galaxyFields = "public/art/galaxies.json";
const layoutValues = ["src/data/uiColours.ts", "src/ui/layout"];
const derivedPaths = [galaxyFields, ...layoutValues];
const sharedInputs = [".nvmrc", "art/build.ts", "package-lock.json"];

// World supplies the Holodisk pair. Controls supplies the pause sprite metadata.
const uiInputs = [
  ".prettierrc",
  "art/build-paths.json",
  "art/sources/ui-manifest-seed.json",
  "art/tools/close-glyph.ts",
  "art/tools/control-glyphs-svg.ts",
  "art/tools/currency-svg.ts",
  "art/tools/earth-disc.ts",
  "art/tools/exit-disc.ts",
  "art/tools/hostile-station-icon.ts",
  "art/tools/hud-discs.ts",
  "art/tools/job-glyphs.ts",
  "art/tools/jobs-projects-svg.ts",
  "art/tools/map-icons.ts",
  "art/tools/no-entry-glyph.ts",
  "art/tools/ore.ts",
  "art/tools/palette.ts",
  "art/tools/polish-rows.ts",
  "art/tools/projection.ts",
  "art/tools/repeat-arrow.ts",
  "art/tools/resource-glyphs.ts",
  "art/tools/rock.ts",
  "art/tools/settings-icons.ts",
  "art/tools/shared-resource-svg.ts",
  "art/tools/sheet-grid.ts",
  "art/tools/shop-equipment-svg.ts",
  "art/tools/shop-icons.ts",
  "art/tools/sprite-sheet.ts",
  "art/tools/ui-icon-sheets.ts",
  "art/tools/ui-icon-sources.ts",
  "art/tools/weapon-icons.ts",
  "art/ui-build-phase.ts",
  "art/ui/icon-output.txt",
  "art/ui/icons/icon-aim-controls.svg",
  "art/ui/icons/icon-browser-menu.svg",
  "art/ui/icons/icon-difficulty.svg",
  "art/ui/icons/icon-fps-counter.svg",
  "art/ui/icons/icon-heart.svg",
  "art/ui/icons/icon-install.svg",
  "art/ui/icons/icon-ios-share.svg",
  "art/ui/icons/icon-move-controls.svg",
  "art/ui/icons/icon-music.svg",
  "art/ui/icons/icon-reduced-motion.svg",
  "art/ui/icons/icon-shop-check.svg",
  "art/ui/icons/icon-shop-upgrade-badge-disabled.svg",
  "art/ui/icons/icon-shop-upgrade-badge.svg",
  "art/ui/icons/icon-sound.svg",
  "art/ui/icons/icon-use-control.svg",
  "art/ui/icons/menu-disabled.svg",
  "art/ui/icons/menu-held.svg",
  "art/ui/icons/menu-press.svg",
  "art/ui/icons/menu.svg",
  "art/ui/icons/pause-disabled.svg",
  "art/ui/icons/pause-held.svg",
  "art/ui/icons/pause-press.svg",
  "art/ui/icons/pause.svg",
  "art/ui/icons/shield.svg",
  "package.json",
  "public/art/space-palette.json",
  "public/art/ui/sprites/icon-holodisk-24.json",
  "public/art/ui/sprites/icon-holodisk-24.png",
  "public/art/ui/sprites/ui-pause.json",
  "src/data/edgeMarkers.ts",
  "src/data/layout.ts",
  "src/data/ranges.ts",
  "src/data/screen.ts",
  "src/lib/svgText.ts",
  "src/model/shipHeadingContract.ts",
  "src/ui/touchChrome.ts",
];

export function uiBuildPhase(build: () => void) {
  return {
    check: { paths: paths.ui },
    sets: {
      ui: {
        build,
        derivedInput: {
          paths: derivedPaths,
          read: async () => {
            // The HUD uses the refusal colour. The callout measurements are read as touchChrome
            // initializes through this same layout entry.
            const { COLOURS, PENNY_MARKER, SPACING } = await import("../src/ui/layout/index.ts");
            const { ink, markerOutline } = JSON.parse(readFileSync(galaxyFields, "utf8"))
              .lightField as { ink: string; markerOutline: number };
            return JSON.stringify([
              ink,
              markerOutline,
              COLOURS.refusalRed,
              PENNY_MARKER.size,
              PENNY_MARKER.pointer.apex,
              SPACING.rowGap,
            ]);
          },
        },
        inputs: uiInputs,
        outputs: paths.ui,
      },
    },
    validation: {
      inputPaths: [...sharedInputs, ...uiInputs, ...derivedPaths],
      manifest: "art/ui-fingerprints.json",
      sharedInputs,
    },
  };
}
