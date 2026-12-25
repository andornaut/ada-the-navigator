import { lerp } from "@andornaut/game-kit/runtime/numbers";
import { streamSeed } from "@andornaut/game-kit/runtime/random";
import { renderScale } from "@andornaut/game-kit/runtime/view/renderScale";
import { createDecodedImageCache } from "@andornaut/game-kit/runtime/web/ui/dom/imageReady";

import {
  canvasFit,
  emergencyGlow,
  emergencyStartMs,
  irisRadius,
  jetsInFront,
  type JumpFrame,
  type JumpStep,
  jumpStepAt,
  posePaths,
  type QuantumJump,
  reducedShipWeights,
  reducedWeights,
  type ShipJets,
  spriteHeading,
  switchMs,
  tunnelScale,
  warpPoseSize,
} from "../art/index.ts";
import { EMERGENCY_RETURN } from "../data/emergencyReturn.ts";
import { START_SHIP_HEADING } from "../data/startShip.ts";
import type { Vec } from "../data/types.ts";
import { WARP_COLOURS } from "../data/uiColours.ts";
import { WARP_BEND_FILTER_ID } from "../data/warpView.ts";
import { SHIP_HEADINGS } from "../model/index.ts";
import {
  cinematicFrame,
  IGNITION_RADIUS,
  JUMP_MIN_MS,
  revealAfterMs,
  TELEPORT_FLASH_RADIUS,
  TELEPORT_SOURCE_PEAK_MS,
  traceWarpDisc,
} from "./cinematicWarp.ts";
import { COLOURS, START_SCREEN } from "./layout/index.ts";
import { readViewUnit } from "./layoutDom/index.ts";
import { drawShipJets, drawShipTail } from "./shipJetCanvas.ts";
import { createWarpCurrent } from "./warpCurrent.ts";
import {
  drawWarpPortal,
  IGNITION_TURN_MS,
  titleApertureRadius,
  WARP_APEX_MS,
  WARP_COVER_MS,
  WARP_DURATION_MS,
  WARP_REOPEN_MS,
  type WarpFrame,
  warpFrameAt,
  type WarpIris,
  warpOpeningOpacity,
} from "./warpSequence.ts";

// Draws Art's quantum jump over the play area (art/quantum-jump.md). The real scene shows through
// the transparent canvas: the source until the switch, then the destination the game switched to.
// Each step holds for its ms; the warp ship draws over the scene from the first step with a ship.

/** A sprite sheet from the root art manifest: frames in rows of `width / frameWidth`. */
export interface SheetArt {
  readonly frameHeight: number;
  readonly frameWidth: number;
  readonly frames: Readonly<Record<string, number>>;
  readonly height: number;
  readonly url: string;
  readonly width: number;
}
interface JumpArt {
  readonly current?: SheetArt | undefined;
  /** The reduced-motion stills. */
  readonly field: SheetArt;
  readonly glow: SheetArt;
  readonly jump: QuantumJump;
  readonly star: SheetArt;
  readonly tunnel: SheetArt;
}
/** A scene as the effect needs it, in view logical px. */
export interface JumpScene {
  readonly size?: number;
  /** The jump centre in the live scene, including the title ship's authored anchor. */
  readonly center: Vec;
  /** Ada's ship heading in the scene; null for a scene without her ship, which draws no warp ship. */
  readonly heading: number | null;
  /** Background specks that streak toward the centre. */
  readonly specks: readonly Vec[];
}
export interface JumpPlay {
  readonly cinematic?: boolean;
  /** Lets the covered destination finish its first actual draw. */
  readonly arrivalReady?: () => boolean;
  readonly destination: () => JumpScene;
  /** Enter Earth through its authored tunnel with no live-flight pullback. */
  readonly earthArrival?: boolean;
  readonly emergency: boolean;
  /** Called once, as the warp ship first draws, so the scene hides its own ship until done. */
  readonly onCover: () => void;
  /**
   * Called once the destination is ready, with the time in ms for which the cinematic warp still
   * covers all of it. The other jumps do not call it.
   */
  readonly onArrival?: (coveredMs: number) => void;
  readonly onDone: () => void;
  /** Synchronize a transient source cue with the shared wide-view phase. */
  readonly onOpeningFrame?: (elapsedMs: number, opacity: number, zoom: number) => void;
  /** Called once, when the source is fully covered, to switch the game to the destination. */
  readonly onSwitch: () => void;
  /**
   * Called once for each phase of the warp's sound (art/flight-sound.md "Warp voice"), or with
   * "cancel" if the jump stops before its end.
   */
  readonly onPhase?: (phase: "cancel" | "jump" | "swell") => void;
  /** Compose the cinematic warp's view scale and distortion. */
  readonly onView?: (zoom: number, distortion: number) => void;
  readonly reducedMotion: boolean;
  readonly source: JumpScene;
  /** Close or open on the live title without replacing its ship. */
  readonly title?: "departure" | "arrival";
}
/** The paint in use: its scheme for the warp poses and its in-game idle frame URL per heading. */
export interface WarpPaint {
  /** Read at draw time so engine and field changes do not depend on a paint reload. */
  readonly jets?: () => ShipJets | undefined;
  readonly poses?: ReadonlyMap<string, string>;
  readonly scheme: string;
  readonly sprites: readonly string[];
}

/** The pixel rectangle of a named frame within its sheet. */
export function sheetFrame(
  sheet: SheetArt,
  frame: string,
): { x: number; y: number; width: number; height: number } | null {
  const index = sheet.frames[frame];
  if (index === undefined) {
    return null;
  }
  const columns = Math.max(1, Math.floor(sheet.width / sheet.frameWidth));
  return {
    height: sheet.frameHeight,
    width: sheet.frameWidth,
    x: (index % columns) * sheet.frameWidth,
    y: Math.floor(index / columns) * sheet.frameHeight,
  };
}

// Bound recovery if the renderer never reports an arrival. Optional assets stream independently.
const MAX_ARRIVAL_HOLD_MS = 2500;

const ready = (image: HTMLImageElement) => image.complete && image.naturalWidth > 0;

/** Fit and clear a full-view canvas, then draw into it in logical pixels. */
function warpContext(
  canvas: HTMLCanvasElement,
  view: { readonly height: number; readonly width: number },
  pixels: number,
): CanvasRenderingContext2D | null {
  const width = Math.round(view.width * pixels);
  const height = Math.round(view.height * pixels);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const context = canvas.getContext("2d");
  if (context) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, width, height);
    context.setTransform(pixels, 0, 0, pixels, 0, 0);
  }
  return context;
}

function drawCinematicFlash(
  ctx: CanvasRenderingContext2D,
  at: Vec,
  radius: number,
  intensity: number,
  ring = false,
): void {
  if (intensity <= 0) {
    return;
  }
  const glow = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, radius);
  glow.addColorStop(0, WARP_COLOURS.core);
  glow.addColorStop(0.3, WARP_COLOURS.ice);
  if (ring) {
    glow.addColorStop(0.58, "transparent");
    // Keep the ring 1.5 logical pixels wide, tapering only as the entire flash vanishes.
    const halfWidth = Math.min(0.04, 0.75 / radius);
    const ringLight = `${WARP_COLOURS.ice}99`;
    const halo = `${WARP_COLOURS.ice}14`;
    glow.addColorStop(0.8 - 2 * halfWidth, halo);
    glow.addColorStop(0.8 - halfWidth, ringLight);
    glow.addColorStop(0.8 + halfWidth, ringLight);
    glow.addColorStop(0.8 + 2 * halfWidth, halo);
  }
  glow.addColorStop(1, "transparent");
  ctx.fillStyle = glow;
  ctx.globalAlpha = intensity;
  ctx.fillRect(at.x - radius, at.y - radius, 2 * radius, 2 * radius);
  ctx.globalAlpha = 1;
}

export function createJumpOverlay(
  clock: () => number,
  host: HTMLElement,
  art: JumpArt,
): {
  readonly active: () => boolean;
  readonly dispose: () => void;
  readonly play: (play: JumpPlay) => void;
  /** Loads the paint's poses and sprite frames; a pose still loading draws the sprite instead. */
  readonly setPaint: (paint: WarpPaint) => void;
} {
  const positionLayer = <T extends HTMLElement>(
    element: T,
    className: string,
    pointerEvents: "auto" | "none",
  ): T => {
    element.className = className;
    Object.assign(element.style, {
      height: "100%",
      inset: "0",
      pointerEvents,
      position: "absolute",
      width: "100%",
      zIndex: String(EMERGENCY_RETURN.layers.jump),
    });
    element.setAttribute("aria-hidden", "true");
    return element;
  };
  const layer = (className: string, pointerEvents: "auto" | "none") =>
    positionLayer(document.createElement("canvas"), className, pointerEvents);
  // The upper iris layer also takes input so nothing acts mid-jump.
  const canvas = layer("ada-jump", "auto");
  let bentLayers:
    { readonly field: HTMLCanvasElement; readonly ship: HTMLCanvasElement } | undefined;

  let tunnelLayer: { readonly art: HTMLCanvasElement; readonly cover: HTMLDivElement } | undefined;

  const tunnelContext = (
    view: { readonly height: number; readonly width: number },
    centre: Vec,
    radius: number,
    unit: number,
    pixels: number,
  ): CanvasRenderingContext2D | null => {
    if (!tunnelLayer) {
      const cover = positionLayer(document.createElement("div"), "ada-jump-tunnel", "none");
      Object.assign(cover.style, { backgroundColor: COLOURS.baseField, overflow: "hidden" });
      const art = layer("ada-jump-tunnel-art", "none");
      art.style.filter = `url(#${WARP_BEND_FILTER_ID})`;
      cover.append(art);
      canvas.before(cover);
      tunnelLayer = { art, cover };
    }
    const { art, cover } = tunnelLayer;
    const texture = warpContext(art, view, pixels);
    if (!texture) {
      cover.hidden = true;
      return null;
    }
    // Compositing order matters: bend the art, then clip it and its opaque backing to the iris.
    if (radius > 0) {
      const x = centre.x * unit;
      const y = centre.y * unit;
      const r = radius * unit;
      const bounds = `M0 0H${view.width * unit}V${view.height * unit}H0Z`;
      const hole = `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      cover.style.clipPath = `path(evenodd, "${bounds}${hole}")`;
    } else {
      cover.style.clipPath = "";
    }
    cover.hidden = false;
    canvas.style.backgroundColor = "";
    return texture;
  };

  const hideBentLayers = (): void => {
    if (bentLayers) {
      bentLayers.field.hidden = true;
      bentLayers.ship.hidden = true;
    }
  };

  const bentContexts = (
    view: { readonly height: number; readonly width: number },
    pixels: number,
  ) => {
    if (!bentLayers) {
      const field = layer("ada-jump-field", "none");
      const ship = layer("ada-jump-ship", "none");
      ship.style.filter = `url(#${WARP_BEND_FILTER_ID})`;
      // All three planes share CSS bounds, so the ship samples the same positions as the world.
      const nextLayer = tunnelLayer?.cover ?? canvas;
      nextLayer.before(field, ship);
      bentLayers = { field, ship };
    }
    const field = warpContext(bentLayers.field, view, pixels);
    const ship = warpContext(bentLayers.ship, view, pixels);
    if (!field || !ship) {
      hideBentLayers();
      return undefined;
    }
    bentLayers.field.hidden = false;
    bentLayers.ship.hidden = false;
    return { field, ship };
  };
  // Each sheet and paint image, one element per URL, decoded off the frame.
  const decoded = createDecodedImageCache(document);
  const load = (url: string) => decoded.image(url);
  const jump = art.jump;
  const { warp } = jump;
  const currentFrames = art.current ? Object.keys(art.current.frames).length : 0;
  const current = art.current ? load(art.current.url) : undefined;
  const images = {
    field: load(art.field.url),
    glow: load(art.glow.url),
    star: load(art.star.url),
    tunnel: load(art.tunnel.url),
  };
  // The paint's poses by id and its sprite frames by heading, loaded when the paint is set; and
  // the rasterized ship and its white silhouette per image and device px size.
  let paint: WarpPaint | null = null;
  let poses = new Map<string, HTMLImageElement>();
  let sprites: readonly (HTMLImageElement | null)[] = [];
  let rasters = new Map<string, HTMLCanvasElement>();
  let running:
    | (JumpPlay & {
        cinematicDestination?: JumpScene;
        burstShown?: true;
        arrivalPaused?: true;
        arrivalStartedAt?: number;
        coverStartedAt?: number;
        covered: boolean;
        departureFlashShown?: true;
        readonly ribbons?: ReturnType<typeof createWarpCurrent>;
        ignitionCovered?: true;
        readonly start: number;
        switched: boolean;
        sounded?: true;
      })
    | null = null;
  let sequence = 0;
  let request = 0;
  let titleLayer: HTMLDivElement | undefined;
  let restoreTitle: (() => void) | undefined;

  const takeTitleHull = () => {
    const root = host.closest("#app")?.querySelector(".ada-start");
    const parts = root?.querySelectorAll(
      ":scope > :is(.ada-start-keyline,.ada-start-jets,.ada-start-ship)",
    );
    if (!parts?.length) {
      return;
    }
    const layer = positionLayer(document.createElement("div"), "ada-warp-title-hull", "none");
    const slots = Array.from(parts, (part) => {
      const slot = document.createComment("title hull");
      part.replaceWith(slot);
      layer.append(part);
      return { part, slot };
    });
    host.append(layer);
    titleLayer = layer;
    restoreTitle = () => {
      for (const { part, slot } of slots) {
        slot.replaceWith(part);
      }
      layer.remove();
      titleLayer = undefined;
      restoreTitle = undefined;
    };
  };

  const stop = (cancelled = true, held = false) => {
    const play = running;
    running = null;
    bentLayers?.field.remove();
    bentLayers?.ship.remove();
    bentLayers = undefined;
    tunnelLayer?.cover.remove();
    tunnelLayer = undefined;
    restoreTitle?.();
    if (!held) {
      canvas.remove();
    }
    play?.onView?.(1, 0);
    if (cancelled) {
      play?.onPhase?.("cancel");
    }
  };
  /**
   * Ends a jump that ran its length. The scene draws its own ship again from the next frame on, so
   * a picture that drew the warp's ship stays until then.
   */
  const finish = (play: Pick<JumpPlay, "onDone"> & { readonly covered: boolean }) => {
    stop(false, play.covered);
    if (play.covered) {
      request = requestAnimationFrame(() => canvas.remove());
    }
    play.onDone();
  };

  const raster = (image: HTMLImageElement, pixels: number, white: boolean): HTMLCanvasElement => {
    const size = Math.max(1, Math.round(pixels));
    const key = `${image.src}|${size}|${white ? 1 : 0}`;
    let drawn = rasters.get(key);
    if (!drawn) {
      drawn = document.createElement("canvas");
      drawn.width = size;
      drawn.height = size;
      const paint2d = drawn.getContext("2d");
      if (paint2d) {
        paint2d.drawImage(image, 0, 0, size, size);
        if (white) {
          paint2d.globalCompositeOperation = "source-in";
          paint2d.fillStyle = COLOURS.white;
          paint2d.fillRect(0, 0, size, size);
        }
      }
      rasters.set(key, drawn);
    }
    return drawn;
  };

  const drawSheet = (
    context: CanvasRenderingContext2D,
    sheet: SheetArt,
    image: HTMLImageElement,
    frame: string,
    at: { x: number; y: number; width: number; height: number },
    alpha = 1,
  ): void => {
    const source = sheetFrame(sheet, frame);
    if (!source || !ready(image)) {
      return;
    }
    context.globalAlpha = alpha;
    // Art's sheets are pixel art: nearest at their fractional scale.
    context.imageSmoothingEnabled = false;
    context.drawImage(
      image,
      source.x,
      source.y,
      source.width,
      source.height,
      at.x,
      at.y,
      at.width,
      at.height,
    );
    context.globalAlpha = 1;
  };

  const centred = (sheet: SheetArt, centre: Vec, scale: number) => ({
    height: sheet.frameHeight * scale,
    width: sheet.frameWidth * scale,
    x: centre.x - (sheet.frameWidth * scale) / 2,
    y: centre.y - (sheet.frameHeight * scale) / 2,
  });

  // The ship at the centre: a pose's SVG, or the sprite frame at a heading, then its whitening.
  const drawShip = (
    context: CanvasRenderingContext2D,
    options: {
      readonly alpha: number;
      readonly centre: Vec;
      readonly heading: number;
      readonly pixels: number;
      readonly pose: string | null;
      readonly push?: number;
      readonly scale: number;
      readonly square?: number | undefined;
      readonly white: number;
    },
  ): boolean => {
    const pose = options.pose === null ? undefined : poses.get(options.pose);
    let image: HTMLImageElement | null = null;
    let size = 0;
    if (pose && ready(pose)) {
      image = pose;
      size = warpPoseSize(warp, options.scale);
    } else {
      const frame = sprites[options.heading];
      if (frame && ready(frame)) {
        image = frame;
        // The sprite frame at the poses' display scale: its in-game size at scale 1.
        size = frame.naturalWidth * warp.displayScale * options.scale;
      }
    }
    if (!image) {
      return false;
    }
    size = options.square ?? size;
    const { push } = options;
    if (push !== undefined) {
      size += (START_SCREEN.ship.size - size) * push;
    }
    // A continuously changing draw size reuses one backing raster per heading and view scale.
    const rasterPixels = (push === undefined ? size : START_SCREEN.ship.size) * options.pixels;
    const x = options.centre.x - size / 2;
    const y = options.centre.y - size / 2;
    context.imageSmoothingEnabled = true;
    const geometry =
      image === pose ? warp.poses.find(({ id }) => id === options.pose)?.jets : undefined;
    const material = image === pose ? paint?.jets?.() : undefined;
    // The pose's projected mouths take the selected material's layers and the shared plume profile.
    const jets =
      geometry && material
        ? {
            ...geometry,
            layers: material.layers,
            ...(material.profile ? { profile: material.profile } : {}),
          }
        : undefined;
    const front = jetsInFront(jets, 0);
    // The plumes keep their order about the hull.
    const drawJets = () => {
      if (jets) {
        drawShipJets(
          context,
          jets,
          { displayHeight: size, displayWidth: size, pivot: { x: 0.5, y: 0.5 } },
          0,
          options.centre,
          options.alpha,
          options.white,
        );
      }
    };
    if (!front) {
      drawJets();
    }
    const drawHull = () => {
      context.globalAlpha = options.alpha;
      context.drawImage(raster(image, rasterPixels, false), x, y, size, size);
      if (options.white > 0) {
        context.globalAlpha = options.alpha * options.white;
        context.drawImage(raster(image, rasterPixels, true), x, y, size, size);
      }
    };
    drawHull();
    if (front && jets) {
      drawJets();
      drawShipTail(
        context,
        jets,
        { displayHeight: size, displayWidth: size, pivot: { x: 0.5, y: 0.5 } },
        0,
        options.centre,
        drawHull,
      );
    }
    context.globalAlpha = 1;
    return true;
  };

  const drawTunnel = (
    context: CanvasRenderingContext2D,
    view: { height: number; width: number },
    centre: Vec,
    step: Pick<JumpStep, "iris" | "tunnel">,
    opaqueFallback = false,
    motion?: { readonly pixels: number; readonly unit: number },
  ): void => {
    const scale = tunnelScale(
      { height: art.tunnel.frameHeight, width: art.tunnel.frameWidth },
      centre,
      view,
    );
    const radius = step.iris ? irisRadius(view, step.iris) : 0;
    const texture = motion && tunnelContext(view, centre, radius, motion.unit, motion.pixels);
    const surface = texture || context;
    surface.save();
    if (step.iris && !texture) {
      // The tunnel outside the iris; the scene shows through inside it.
      context.beginPath();
      context.rect(0, 0, view.width, view.height);
      context.arc(centre.x, centre.y, radius, 0, Math.PI * 2, true);
      context.clip("evenodd");
    }
    if (
      opaqueFallback &&
      (!step.tunnel || !sheetFrame(art.tunnel, step.tunnel) || !ready(images.tunnel))
    ) {
      surface.fillStyle = COLOURS.baseField;
      surface.fillRect(0, 0, view.width, view.height);
    } else if (step.tunnel) {
      drawSheet(
        surface,
        art.tunnel,
        images.tunnel,
        step.tunnel,
        centred(art.tunnel, centre, scale),
      );
    }
    surface.restore();
    if (step.iris) {
      const { line, rim } = jump.iris;
      context.strokeStyle = rim.colour;
      context.lineWidth = rim.to - rim.from;
      context.beginPath();
      context.arc(centre.x, centre.y, radius + (rim.from + rim.to) / 2, 0, Math.PI * 2);
      context.stroke();
      context.strokeStyle = line.colour;
      context.lineWidth = line.width;
      context.beginPath();
      context.arc(centre.x, centre.y, radius + line.at, 0, Math.PI * 2);
      context.stroke();
    }
  };

  const closing = jump.frames.find(({ name }) => name === "close");
  const covered = jump.frames.find(({ name }) => name === "tight");
  const opening = jump.frames.find(({ name }) => name === "open");
  const clearing = jump.frames.find(({ name }) => name === "clear");
  const lastIris = clearing ?? opening;
  const reducedHold = jump.reducedMotion.steps.find(
    (step) => "show" in step && step.show === "still",
  );
  const tunnelOpeningMs =
    opening && lastIris ? lastIris.startMs + lastIris.ms - opening.startMs : 0;
  const irisStep = ({ phase, progress }: WarpIris): Pick<JumpStep, "iris" | "tunnel"> => {
    const frame = phase === "close" ? closing : phase === "covered" ? covered : opening;
    if (!frame) {
      return {};
    }
    const last = phase === "open" ? (lastIris ?? frame) : frame;
    const end = last.startMs + last.ms;
    const time = frame.startMs + progress * (end - frame.startMs);
    return jumpStepAt(jump, time)?.step ?? {};
  };

  const drawStep = (
    context: CanvasRenderingContext2D,
    play: JumpPlay,
    scene: JumpScene,
    frame: JumpFrame,
    step: JumpStep,
    view: { height: number; width: number },
    pixels: number,
  ): boolean => {
    const centre = scene.center;
    if (step.streak) {
      context.strokeStyle = jump.streak.colour;
      context.lineWidth = jump.streak.width;
      context.beginPath();
      for (const speck of scene.specks) {
        const dx = centre.x - speck.x;
        const dy = centre.y - speck.y;
        const gap = Math.hypot(dx, dy);
        if (gap < 1) {
          continue;
        }
        const reach = Math.min(gap, jump.streak.length * step.streak);
        context.moveTo(speck.x, speck.y);
        context.lineTo(speck.x + (dx / gap) * reach, speck.y + (dy / gap) * reach);
      }
      context.stroke();
    }
    if (step.tunnel) {
      drawTunnel(context, view, centre, step);
    }
    const glow = play.emergency ? emergencyGlow(jump, frame, step) : step.glow;
    if (glow) {
      drawSheet(context, art.glow, images.glow, glow, centred(art.glow, centre, 1));
    }
    let drewShip = false;
    if (step.ship && scene.heading !== null) {
      const source = play.source.heading ?? warp.heading;
      drewShip = drawShip(context, {
        alpha: 1,
        centre,
        heading: spriteHeading(source, warp.heading, step.ship.turn, SHIP_HEADINGS),
        pixels,
        pose: step.ship.pose === "sprite" ? null : step.ship.pose,
        scale: step.ship.scale,
        white: step.ship.white ?? 0,
      });
    }
    if (step.star) {
      drawSheet(context, art.star, images.star, "jump", centred(art.star, centre, 1));
    }
    if (play.emergency && frame.name === "charge") {
      context.globalAlpha = jump.emergency.charge.wash.alpha;
      context.fillStyle = jump.emergency.charge.wash.colour;
      context.fillRect(0, 0, view.width, view.height);
      context.globalAlpha = 1;
    }
    return drewShip;
  };

  const drawSequence = (
    context: CanvasRenderingContext2D,
    {
      elapsedMs,
      frame,
      ms,
      pixels,
      play,
      scene,
      unit,
      view,
    }: {
      readonly elapsedMs: number;
      readonly frame: WarpFrame;
      readonly ms: number;
      readonly pixels: number;
      readonly play: JumpPlay;
      readonly scene: JumpScene;
      readonly unit: number;
      readonly view: { readonly height: number; readonly width: number };
    },
  ): boolean => {
    const centre = scene.center;
    const motion =
      play.onView && frame.distortion > 0 && frame.zoom > 1 ? { pixels, unit } : undefined;
    if (frame.iris?.phase === "covered") {
      hideBentLayers();
      drawTunnel(context, view, centre, irisStep(frame.iris), true, motion);
      return false;
    }
    if (play.earthArrival && frame.heading === "arrival") {
      hideBentLayers();
      const iris = irisStep({ phase: "open", progress: (ms - WARP_REOPEN_MS) / tunnelOpeningMs });
      drawTunnel(context, view, centre, iris, true, motion);
      return false;
    }
    const heading =
      frame.heading === "arrival"
        ? scene.heading
        : frame.heading === "warp" && play.source.heading !== null
          ? START_SHIP_HEADING
          : play.source.heading;
    const sprite = heading === null ? null : sprites[heading];
    const layers =
      frame.distortion > 0 && play.onView && frame.shipAlpha > 0 && sprite && ready(sprite)
        ? bentContexts(view, pixels)
        : undefined;
    if (!layers) {
      hideBentLayers();
    }
    if (frame.distortion > 0) {
      drawWarpPortal(
        layers?.field ?? context,
        view,
        centre,
        elapsedMs,
        frame.distortion,
        frame.heading === "arrival",
      );
    }
    const drewShip =
      heading !== null &&
      frame.shipAlpha > 0 &&
      drawShip(layers?.ship ?? context, {
        alpha: frame.shipAlpha,
        centre,
        heading,
        pixels,
        pose: null,
        push: frame.push,
        scale: frame.zoom,
        white: 0,
      });
    if (frame.iris) {
      drawTunnel(
        context,
        view,
        centre,
        irisStep(frame.iris),
        true,
        layers || !drewShip ? motion : undefined,
      );
    }
    return drewShip;
  };

  const soundJump = (play: NonNullable<typeof running>): void => {
    if (!play.sounded) {
      play.sounded = true;
      play.onPhase?.("jump");
    }
  };

  const render = (now: number): void => {
    if (!running) {
      return;
    }
    const play = running;
    const ms = now - play.start + (play.emergency ? emergencyStartMs(play.reducedMotion, jump) : 0);
    if (play.cinematic && !play.reducedMotion) {
      if (!play.switched && play.coverStartedAt !== undefined) {
        restoreTitle?.();
        play.switched = true;
        play.onSwitch();
        if (running !== play) {
          return;
        }
      }
      const sourceHeading = play.title === "departure" ? START_SHIP_HEADING : play.source.heading;
      // The cover holds until the earliest jump, and for a destination that is not ready, for at
      // most MAX_ARRIVAL_HOLD_MS.
      const coveredFor = play.coverStartedAt === undefined ? 0 : now - play.coverStartedAt;
      if (
        play.switched &&
        play.arrivalStartedAt === undefined &&
        ms >= JUMP_MIN_MS - TELEPORT_SOURCE_PEAK_MS &&
        (coveredFor >= MAX_ARRIVAL_HOLD_MS || play.arrivalReady?.() !== false)
      ) {
        const arriving = play.destination();
        // The first flash peaks at the earliest jump. Without one, the reveal waits for it.
        if (sourceHeading !== null || arriving.heading !== null || ms >= JUMP_MIN_MS) {
          play.arrivalStartedAt = ms;
          play.cinematicDestination = arriving;
          play.onArrival?.(
            revealAfterMs({
              destination: arriving.heading !== null,
              source: sourceHeading !== null,
            }),
          );
        }
      }
      const source = play.source.center;
      const destination = play.cinematicDestination;
      const end = destination?.center ?? source;
      const target = destination?.heading ?? null;
      const hulls = {
        destination: target !== null,
        source: sourceHeading !== null,
      };
      if (
        hulls.source &&
        !play.departureFlashShown &&
        play.arrivalStartedAt !== undefined &&
        ms - play.arrivalStartedAt >= TELEPORT_SOURCE_PEAK_MS
      ) {
        play.arrivalStartedAt = ms - TELEPORT_SOURCE_PEAK_MS;
        play.departureFlashShown = true;
      }
      let frame = cinematicFrame(ms, play.arrivalStartedAt, hulls);
      if (frame.arrival && !play.burstShown && play.arrivalStartedAt !== undefined) {
        // Present the destination peak even if the next RAF landed past the pulse.
        play.arrivalStartedAt = ms - frame.destinationPeak;
        frame = cinematicFrame(ms, play.arrivalStartedAt, hulls);
        play.burstShown = true;
      }
      // The first flash at its peak or, without one, the reveal.
      const peaked = hulls.source ? play.departureFlashShown : play.burstShown;
      if (hulls.source || hulls.destination ? peaked : play.arrivalStartedAt !== undefined) {
        soundJump(play);
      }
      if (frame.reveal === 1) {
        finish(play);
        return;
      }
      const unit = readViewUnit(host);
      const pixels = renderScale(Infinity, window.devicePixelRatio) * unit;
      const view = { height: host.clientHeight / unit, width: host.clientWidth / unit };
      const ctx = warpContext(canvas, view, pixels);
      if (!ctx) {
        return;
      }
      const centre = frame.arrival ? end : source;
      play.onOpeningFrame?.(ms, warpOpeningOpacity(ms), 1);
      ctx.save();
      if (frame.enter < 1 || frame.reveal > 0) {
        traceWarpDisc(ctx, view, frame.reveal > 0 ? end : source, frame.enter * (1 - frame.reveal));
      }
      ctx.fillStyle = COLOURS.baseField;
      ctx.fillRect(0, 0, view.width, view.height);
      if (play.ribbons && typeof ctx.quadraticCurveTo === "function") {
        play.ribbons(ctx, view.width, view.height, ms / 1000);
      } else {
        const sec = ms / 1000;
        const phase = 47 * sec + 2.4 * Math.sin(4.9 * sec);
        if (art.current && current && currentFrames > 0 && ready(current)) {
          const at = { height: view.height, width: view.width, x: 0, y: 0 };
          const index = Math.floor(phase);
          drawSheet(ctx, art.current, current, `t${index % currentFrames}`, at);
          drawSheet(
            ctx,
            art.current,
            current,
            `t${(index + 1) % currentFrames}`,
            at,
            phase - index,
          );
        } else {
          const scale =
            Math.hypot(view.width, view.height) /
            Math.min(art.tunnel.frameHeight, art.tunnel.frameWidth);
          ctx.save();
          ctx.translate(view.width / 2, view.height / 2);
          ctx.rotate(phase / 24);
          drawSheet(
            ctx,
            art.tunnel,
            images.tunnel,
            "t3",
            centred(art.tunnel, { x: 0, y: 0 }, scale),
          );
          ctx.restore();
        }
        if (!current || !ready(current)) {
          drawWarpPortal(ctx, view, { x: view.width / 2, y: view.height / 2 }, ms * 3, 1, false);
        }
      }
      ctx.restore();
      const titleArriving =
        play.title === "arrival" && frame.arrival && destination?.heading != null;
      if (!titleLayer && ((play.title === "departure" && !play.switched) || titleArriving)) {
        takeTitleHull();
      }
      if (titleLayer) {
        const anchor = titleArriving ? end : source;
        const fullSize = titleArriving ? frame.reveal : 1 - frame.enter;
        const from = 42 / START_SCREEN.ship.size;
        titleLayer.style.transformOrigin = `${(anchor.x / view.width) * 100}% ${(anchor.y / view.height) * 100}%`;
        titleLayer.style.transform = `scale(${lerp(from, 1, fullSize)})`;
      }
      const heading = frame.arrival ? target : sourceHeading;
      if (!titleLayer && frame.hullVisible && heading !== null) {
        const drew = drawShip(ctx, {
          alpha: 1,
          centre,
          heading,
          pixels,
          pose: null,
          push: play.title === "departure" ? 1 - frame.enter : 0,
          scale: 1,
          square: frame.arrival ? destination?.size : play.source.size,
          white: 0,
        });
        if (drew && !play.covered) {
          play.covered = true;
          play.onCover();
        }
      }
      if (play.title !== "departure") {
        drawCinematicFlash(ctx, source, IGNITION_RADIUS, frame.glow);
      }
      drawCinematicFlash(
        ctx,
        source,
        TELEPORT_FLASH_RADIUS * frame.sourcePulse,
        frame.sourcePulse,
        true,
      );
      drawCinematicFlash(ctx, end, TELEPORT_FLASH_RADIUS * frame.pulse, frame.pulse, true);
      if (frame.enter === 1 && play.coverStartedAt === undefined) {
        play.coverStartedAt = now;
      }
      request = requestAnimationFrame(render);
      return;
    }
    const title = !play.emergency && play.title !== undefined;
    const titleIris = title && !play.reducedMotion;
    const sequence =
      !play.emergency &&
      !play.reducedMotion &&
      (titleIris || play.earthArrival || play.onView !== undefined);
    const switchAt = titleIris
      ? (closing?.ms ?? 0)
      : sequence
        ? WARP_APEX_MS
        : switchMs(jump, play.reducedMotion);
    const reopenAt = sequence
      ? switchAt + WARP_COVER_MS
      : ((play.reducedMotion ? reducedHold?.toMs : opening?.startMs) ?? switchAt);
    if (!play.switched && ms >= switchAt) {
      if ((sequence || title || play.arrivalReady) && play.coverStartedAt === undefined) {
        // Present the cover before running the synchronous destination transaction.
        play.coverStartedAt = now;
      } else {
        play.switched = true;
        play.onSwitch();
        if (running !== play) {
          return;
        }
      }
    }
    const coveredFor = play.coverStartedAt === undefined ? 0 : now - play.coverStartedAt;
    const holding =
      play.coverStartedAt !== undefined &&
      (!play.switched || (coveredFor < MAX_ARRIVAL_HOLD_MS && play.arrivalReady?.() === false));
    let visualMs = ms;
    if (play.coverStartedAt !== undefined) {
      if (sequence) {
        if (coveredFor < WARP_COVER_MS || holding) {
          visualMs = switchAt + Math.min(coveredFor, WARP_COVER_MS - 1);
        } else {
          play.arrivalStartedAt = now;
          delete play.coverStartedAt;
        }
      } else if (holding) {
        if (!play.switched) {
          visualMs = switchAt;
        } else if (ms >= reopenAt) {
          // A delayed render extends the authored opaque still, leaving the reveal intact.
          visualMs = Math.max(switchAt, reopenAt - 1);
          play.arrivalPaused = true;
        }
      } else {
        if (play.arrivalPaused) {
          play.arrivalStartedAt = now;
        }
        delete play.coverStartedAt;
      }
    }
    if (play.arrivalStartedAt !== undefined) {
      visualMs = reopenAt + now - play.arrivalStartedAt;
    }
    if (visualMs >= (play.reducedMotion ? switchAt : reopenAt)) {
      soundJump(play);
    }
    const done = sequence
      ? visualMs >= (titleIris || play.earthArrival ? reopenAt + tunnelOpeningMs : WARP_DURATION_MS)
      : play.reducedMotion
        ? reducedWeights(jump, visualMs) === null
        : !jumpStepAt(jump, visualMs);
    // The opaque base covers authored assets that are still decoding.
    canvas.style.backgroundColor = holding ? COLOURS.baseField : "";
    if (done) {
      finish(play);
      return;
    }
    const s = readViewUnit(host);
    const ratio = renderScale(Infinity, window.devicePixelRatio);
    const view = { height: host.clientHeight / s, width: host.clientWidth / s };
    const context = warpContext(canvas, view, ratio * s);
    if (!context) {
      return;
    }
    const scene = play.switched ? play.destination() : play.source;
    if (tunnelLayer) {
      tunnelLayer.cover.hidden = true;
    }
    let drewShip = false;
    if (titleIris) {
      const iris: WarpIris =
        visualMs < switchAt
          ? { phase: "close", progress: visualMs / switchAt }
          : visualMs < reopenAt
            ? { phase: "covered", progress: (visualMs - switchAt) / WARP_COVER_MS }
            : { phase: "open", progress: (visualMs - reopenAt) / tunnelOpeningMs };
      play.onView?.(1, 0);
      const centre = iris.phase === "open" ? scene.center : play.source.center;
      const step = irisStep(iris);
      if (iris.phase === "covered") {
        drawTunnel(context, view, centre, step, true);
      } else {
        drawTunnel(
          context,
          view,
          centre,
          { ...step, iris: { radius: titleApertureRadius(view, centre, iris) } },
          true,
        );
      }
    } else if (sequence) {
      const frame = warpFrameAt(visualMs, ms);
      play.onView?.(
        play.earthArrival && frame.heading === "arrival" ? 1 : frame.zoom,
        frame.distortion,
      );
      if (!play.switched) {
        play.onOpeningFrame?.(visualMs, warpOpeningOpacity(visualMs), frame.zoom);
      }
      const needsIgnitionCover =
        !play.ignitionCovered &&
        visualMs >= IGNITION_TURN_MS &&
        visualMs < WARP_APEX_MS &&
        frame.iris?.phase !== "covered";
      if (needsIgnitionCover || frame.iris?.phase === "covered") {
        play.ignitionCovered = true;
      }
      drewShip = drawSequence(context, {
        elapsedMs: ms,
        // If the closed iris was skipped, present it for one RAF before revealing the turn.
        frame: needsIgnitionCover ? warpFrameAt(IGNITION_TURN_MS) : frame,
        ms: visualMs,
        pixels: ratio * s,
        play,
        scene,
        unit: s,
        view,
      });
    } else if (play.reducedMotion) {
      // A cross-fade through the still in-between, the ship held over it: no iris, streaks, glow,
      // whitening or star.
      const weights = reducedWeights(jump, visualMs)!;
      const fit = canvasFit({ height: art.field.frameHeight, width: art.field.frameWidth }, view);
      const still = play.emergency ? jump.emergency.still : jump.reducedMotion.still;
      drawSheet(
        context,
        art.field,
        images.field,
        still,
        {
          height: art.field.frameHeight * fit.scale,
          width: art.field.frameWidth * fit.scale,
          x: fit.x,
          y: fit.y,
        },
        weights.still,
      );
      if (!title) {
        const ship = reducedShipWeights(jump, visualMs);
        const arrival = play.destination().heading;
        for (const [heading, alpha] of [
          [play.source.heading, ship.source],
          [play.switched ? arrival : null, ship.destination],
        ] as const) {
          if (heading !== null && alpha > 0) {
            const drawn = drawShip(context, {
              alpha,
              centre: scene.center,
              heading,
              pixels: ratio * s,
              pose: null,
              scale: 1,
              white: 0,
            });
            drewShip ||= drawn;
          }
        }
      }
    } else {
      const { frame, step } = jumpStepAt(jump, visualMs)!;
      drewShip = drawStep(context, play, scene, frame, step, view, ratio * s);
    }
    if (drewShip && !play.covered) {
      play.covered = true;
      play.onCover();
    }
    request = requestAnimationFrame(render);
  };

  return {
    active: () => running !== null,
    dispose: () => {
      cancelAnimationFrame(request);
      stop();
    },
    play: (play) => {
      cancelAnimationFrame(request);
      if (running) {
        stop();
      }
      // A hidden page draws no frames, so the jump completes at once.
      if (document.hidden) {
        play.onView?.(1, 0);
        play.onSwitch();
        play.onDone();
        return;
      }
      const start = clock();
      running = {
        ...play,
        covered: false,
        ...(play.cinematic && !play.reducedMotion
          ? { ribbons: createWarpCurrent(streamSeed(Math.floor(start), `warp:${++sequence}`)) }
          : {}),
        start,
        switched: false,
      };
      canvas.style.backgroundColor = "";
      host.append(canvas);
      play.onPhase?.("swell");
      request = requestAnimationFrame(render);
    },
    setPaint: (next) => {
      if (
        paint &&
        paint.scheme === next.scheme &&
        paint.sprites.join("\n") === next.sprites.join("\n") &&
        paint.poses === next.poses
      ) {
        paint = next;
        return;
      }
      paint = next;
      poses = new Map(
        [...(next.poses ?? posePaths(warp, next.scheme))].map(([id, url]) => [id, load(url)]),
      );
      sprites = next.sprites.map((url) => (url ? load(url) : null));
      rasters = new Map();
    },
  };
}
