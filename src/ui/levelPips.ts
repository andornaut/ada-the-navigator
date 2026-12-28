import { COMPACT_LEVEL_PIPS } from "../data/layout.ts";
import { UPGRADE_TIER_COLOURS } from "../data/upgradeTiers.ts";
import { COLOURS, HUD_WEAPON_LEVEL, pixels, units } from "./layout/index.ts";

export const LEVEL_PIPS = {
  2: UPGRADE_TIER_COLOURS[2],
  3: UPGRADE_TIER_COLOURS[3],
  4: UPGRADE_TIER_COLOURS[3],
  5: UPGRADE_TIER_COLOURS[5],
} as const;

function pipTier(level: number | undefined): keyof typeof LEVEL_PIPS | undefined {
  if (level !== undefined && Number.isFinite(level) && level >= 2) {
    return Math.min(5, Math.round(level)) as keyof typeof LEVEL_PIPS;
  }
  return undefined;
}

export function setLevelPips(
  document: Document,
  level: number | undefined,
  pips: HTMLSpanElement,
): void {
  const tier = pipTier(level);
  if (pips.dataset.level === (tier === undefined ? undefined : String(tier))) {
    return;
  }
  if (tier === undefined) {
    delete pips.dataset.level;
    pips.hidden = true;
    pips.replaceChildren();
    return;
  }
  pips.dataset.level = String(tier);
  pips.hidden = false;
  pips.style.setProperty("--ada-level-pip-fill", LEVEL_PIPS[tier]);
  pips.replaceChildren(...Array.from({ length: tier }, () => document.createElement("span")));
}

/** A decorative pip row. The caller still owns the action and its spoken name. */
export function createLevelPips(
  document: Document,
  size: "compact" | "regular",
  level?: number,
): HTMLSpanElement {
  const pips = document.createElement("span");
  pips.className = "ada-level-pips";
  pips.dataset.size = size;
  pips.setAttribute("aria-hidden", "true");
  pips.hidden = true;
  setLevelPips(document, level, pips);
  return pips;
}

/** A fixed-size slot keeps the pips outside the glyph's mask. */
export function withIconLevel(
  document: Document,
  level: number | undefined,
  icon: HTMLElement,
): HTMLElement {
  if (pipTier(level) === undefined) {
    return icon;
  }
  const slot = document.createElement("span");
  slot.className = "ada-level-icon";
  slot.setAttribute("aria-hidden", "true");
  slot.append(icon, createLevelPips(document, "compact", level));
  return slot;
}

const regular = HUD_WEAPON_LEVEL.pip;
const compact = COMPACT_LEVEL_PIPS;

// The browser rounds each box to whole device px, which turns small pips oval at a fractional
// scale. The row is laid out at whole px, this many times its size, then scaled down as one.
const OVERDRAW = 8;
const drawn = (logical: number) => pixels(logical * OVERDRAW);
const PIP_SCALE = `scale(calc(var(--ada-unit) / ${OVERDRAW}))`;

/** Centres a pip row on its anchor point, for a parent that places the row by its centre. */
export const CENTRED_PIPS = `transform:translate(-50%,-50%) ${PIP_SCALE};
  transform-origin:50% 50%`;

export const LEVEL_PIPS_STYLE = `
.ada-controls .ada-level-pips{
  position:absolute;
  left:50%;
  bottom:${units(regular.outline)};
  transform:translateX(-50%) ${PIP_SCALE};
  transform-origin:50% 100%;
  display:flex;
  width:max-content;
  gap:var(--ada-level-pip-gap);
  pointer-events:none;
  --ada-level-pip-size:${drawn(regular.size)};
  --ada-level-pip-gap:${drawn(regular.pitch - regular.size)};
  --ada-level-pip-outline:${drawn(regular.outline)}
}
.ada-controls .ada-level-pips[hidden]{display:none}
.ada-controls .ada-level-pips[data-size=compact]{
  --ada-level-pip-size:${drawn(compact.size)};
  --ada-level-pip-gap:${drawn(compact.pitch - compact.size)};
  --ada-level-pip-outline:${drawn(compact.outline)}
}
.ada-controls .ada-level-pips[data-level="5"]{
  --ada-level-pip-gap:${drawn(regular.topPitch - regular.size)}
}
.ada-controls .ada-level-pips[data-size=compact][data-level="5"]{
  --ada-level-pip-gap:${drawn(compact.topPitch - compact.size)}
}
.ada-controls .ada-level-pips > span{
  flex:none;
  width:var(--ada-level-pip-size);
  height:var(--ada-level-pip-size);
  border-radius:50%;
  background:var(--ada-level-pip-fill);
  box-shadow:0 0 0 var(--ada-level-pip-outline) ${COLOURS.ink}
}
.ada-controls [data-state=unaffordable] .ada-level-pips > span{
  background:currentColor
}
@media (forced-colors:active){
  .ada-controls .ada-level-pips > span{
    forced-color-adjust:none;
    background:ButtonText;
    box-shadow:0 0 0 var(--ada-level-pip-outline) ButtonFace
  }
  .ada-controls [data-state=unaffordable] .ada-level-pips > span{
    background:GrayText
  }
}
.ada-controls .ada-level-icon{
  position:relative;
  display:inline-grid;
  justify-items:center;
  align-items:start;
  flex:none;
  width:${units(compact.slot)};
  height:${units(compact.slot)}
}
.ada-controls .ada-level-icon > :first-child{
  width:${units(compact.glyph)};
  height:${units(compact.glyph)}
}
`;
