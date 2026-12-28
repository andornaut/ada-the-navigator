import { COMPACT_LEVEL_PIPS } from "../data/layout.ts";
import { UPGRADE_TIER_COLOURS } from "../data/upgradeTiers.ts";
import { COLOURS, HUD_WEAPON_LEVEL, units } from "./layout/index.ts";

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

export const LEVEL_PIPS_STYLE = `
.ada-controls .ada-level-pips{
  position:absolute;
  left:50%;
  bottom:${units(regular.outline)};
  transform:translateX(-50%);
  display:flex;
  gap:var(--ada-level-pip-gap);
  pointer-events:none;
  --ada-level-pip-size:${units(regular.size)};
  --ada-level-pip-gap:${units(regular.pitch - regular.size)};
  --ada-level-pip-outline:${units(regular.outline)}
}
.ada-controls .ada-level-pips[hidden]{display:none}
.ada-controls .ada-level-pips[data-size=compact]{
  --ada-level-pip-size:${units(compact.size)};
  --ada-level-pip-gap:${units(compact.pitch - compact.size)};
  --ada-level-pip-outline:${units(compact.outline)}
}
.ada-controls .ada-level-pips[data-level="5"]{
  --ada-level-pip-gap:${units(regular.topPitch - regular.size)}
}
.ada-controls .ada-level-pips[data-size=compact][data-level="5"]{
  --ada-level-pip-gap:${units(compact.topPitch - compact.size)}
}
.ada-controls .ada-level-pips > span{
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
