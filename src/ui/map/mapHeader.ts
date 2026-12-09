import { opaqueBounds } from "@andornaut/game-kit/runtime/opaqueBounds";
import type { EdgeBox } from "@andornaut/game-kit/runtime/rect";
import { safeRect } from "@andornaut/game-kit/runtime/view/playView";
import { layoutBorderBoxSize } from "@andornaut/game-kit/runtime/web/ui/dom/layoutSize";

import { pixels, type Size, SPACING, units } from "../layout/index.ts";
import {
  filledPips,
  MAP_SCREEN,
  mapHeaderGeometry,
  mapHeaderLeft,
  mapHeaderWidthForView,
} from "./layout/index.ts";

/** The passive header's nodes and painter. The Map mounts the chrome and owns its refits. */
export function createMapHeader(
  document: Document,
  labels: { readonly mapPercent: string; readonly mapSurveyInfo?: string },
) {
  const header = document.createElement("div");
  header.className = "ada-map-header";
  const galaxy = document.createElement("span");
  galaxy.className = "ada-map-galaxy";
  const dividers = Array.from({ length: MAP_SCREEN.header.dividerCount }, () => {
    const divider = document.createElement("span");
    divider.className = "ada-map-divider";
    divider.setAttribute("aria-hidden", "true");
    return divider;
  });
  const percent = document.createElement("span");
  percent.className = "ada-map-percent";
  const pips = document.createElement("span");
  pips.className = "ada-map-pips";
  pips.setAttribute("aria-hidden", "true");
  pips.append(
    ...Array.from({ length: MAP_SCREEN.header.pips }, () => {
      const pip = document.createElement("span");
      pip.className = "ada-map-pip";
      return pip;
    }),
  );
  const headerRow = document.createElement("div");
  headerRow.className = "ada-map-header-row";
  const surveyInfo = document.createElement("p");
  surveyInfo.className = "ada-map-survey-info";
  surveyInfo.setAttribute("role", "note");
  surveyInfo.textContent = labels.mapSurveyInfo ?? "";
  surveyInfo.hidden = !labels.mapSurveyInfo;
  const galaxyInk = document.createElement("span");
  const percentInk = document.createElement("span");
  const noteInk = document.createElement("span");
  for (const ink of [galaxyInk, percentInk, noteInk]) {
    ink.className = "ada-map-ink";
  }
  galaxy.append(galaxyInk);
  percent.append(percentInk);
  noteInk.textContent = surveyInfo.textContent;
  surveyInfo.replaceChildren(noteInk);

  let textMeasure: CanvasRenderingContext2D | null | undefined;
  const inkMeasurements = new Map<string, { offset: number; width: number }>();

  const paint = (
    {
      insets,
      size,
      unit,
    }: { readonly insets: EdgeBox; readonly size: Size; readonly unit: number },
    {
      mapped,
      name,
      surveyed,
    }: { readonly mapped: number; readonly name: string; readonly surveyed: number },
  ): void => {
    galaxyInk.textContent = name;
    percentInk.textContent = labels.mapPercent.replace("{percent}", String(mapped));
    const filled = filledPips(surveyed);
    if (pips.dataset.filled !== String(filled)) {
      pips.dataset.filled = String(filled);
      for (const [index, pip] of [...pips.children].entries()) {
        pip.toggleAttribute("data-filled", index < filled);
      }
    }
    const density = devicePixelRatio;
    const pixelUnit = unit * density;
    const measureInk = (box: HTMLElement, ink: HTMLElement) => {
      const measure = (textMeasure ??= document.createElement("canvas").getContext("2d"));
      if (!measure) {
        return layoutBorderBoxSize(ink).width / unit;
      }
      const style = getComputedStyle(box);
      // Forced colors can leave the computed shorthand empty.
      const inkFont =
        style.font ||
        `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      const text = ink.textContent ?? "";
      const key = `${inkFont}:${density}:${text}`;
      const cached = inkMeasurements.get(key);
      if (cached) {
        box.style.width = pixels(cached.width / density);
        ink.style.transform = `translateX(${pixels(cached.offset / density)})`;
        return cached.width / pixelUnit;
      }
      measure.font = inkFont;
      const em = parseFloat(style.fontSize);
      const metrics = measure.measureText(text);
      const advance = metrics.width;
      const origin = Math.ceil(em * density);
      measure.canvas.width = Math.ceil(advance * density) + 2 * origin;
      const baseline = Math.ceil(metrics.actualBoundingBoxAscent * density) + origin;
      const descent = Math.ceil(metrics.actualBoundingBoxDescent * density);
      measure.canvas.height = baseline + descent + origin;
      measure.scale(density, density);
      measure.font = inkFont;
      measure.fillStyle = "white";
      measure.fillText(text, origin / density, baseline / density);
      const raster = measure.getImageData(0, 0, measure.canvas.width, measure.canvas.height);
      const inked = opaqueBounds(
        raster.width,
        raster.height,
        (x, y) => raster.data[(y * raster.width + x) * 4 + 3]! >= 128,
      );
      // Blank text has no width and keeps the offset at the raster's right edge.
      const left = inked?.left ?? raster.width;
      const width = inked ? inked.right - inked.left : 0;
      inkMeasurements.set(key, { offset: origin - left, width });
      box.style.width = pixels(width / density);
      ink.style.transform = `translateX(${pixels((origin - left) / density)})`;
      return width / pixelUnit;
    };
    const nameWidth = measureInk(galaxy, galaxyInk);
    const percentWidth = measureInk(percent, percentInk);
    const noteWidth = measureInk(noteInk, noteInk);
    const geometry = mapHeaderGeometry(nameWidth, percentWidth, noteWidth, pixelUnit);
    const headerWidth = mapHeaderWidthForView(insets, size, geometry.width, pixelUnit);
    const page = safeRect(insets, SPACING.pageInset, size);
    header.style.left = pixels(Math.ceil(mapHeaderLeft(insets, size) * pixelUnit) / density);
    header.style.top = pixels(Math.ceil(page.y * pixelUnit) / density);
    header.style.width = units(headerWidth);
    const dividerWidth = pixels(Math.round(MAP_SCREEN.header.divider.width * pixelUnit) / density);
    for (const divider of dividers) {
      divider.style.width = dividerWidth;
    }
    const diameter = Math.round(MAP_SCREEN.header.pip * pixelUnit);
    pips.style.position = "relative";
    pips.style.height = pixels(diameter / density);
    pips.style.width = pixels(
      (Math.round((MAP_SCREEN.header.pips - 1) * MAP_SCREEN.header.pipPitch * pixelUnit) +
        diameter) /
        density,
    );
    for (const [index, pip] of [...pips.children].entries()) {
      const style = (pip as HTMLElement).style;
      style.position = "absolute";
      style.left = pixels(Math.round(index * MAP_SCREEN.header.pipPitch * pixelUnit) / density);
      style.width = pixels(diameter / density);
      style.height = pixels(diameter / density);
      style.borderWidth = pixels(Math.round(MAP_SCREEN.header.pipRing * pixelUnit) / density);
    }
  };

  return {
    element: header,
    leaves: {
      galaxy,
      nameDivider: dividers[0]!,
      percent,
      pips,
      progressDivider: dividers[1]!,
      surveyInfo,
    },
    paint,
    row: headerRow,
  };
}
