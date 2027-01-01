import { SPACING } from "../../data/layout.ts";
import { uiIconUrl } from "../../data/uiIconUrl.ts";
import type { PlaceTag } from "../../model/index.ts";
import { COLOURS, CONVERSATION_BOX, font, FRAME_LINE, TYPE, units } from "../layout/index.ts";
import { chipBadgeStyle, chipFace, chipGlyph, heartBadgeStyle } from "../map/index.ts";

/** The place tag beside the speaker's tab (art/layout.md "Place tag"). */
const PLACE_TAG = {
  badge: { offset: -7.5, size: 11 },
  disc: 24,
  glyph: 18,
  /** The pill starts this far right of the disc's left edge, behind the disc. */
  pillInset: 6,
  radius: 10,
  textEnd: 8,
  textGap: 5,
} as const;

const { tab } = CONVERSATION_BOX;
const { badge, disc, glyph, pillInset, radius, textEnd, textGap } = PLACE_TAG;
const BADGE = ".ada-place-tag-icon>";
const badgeEdge = `calc(50% + ${units(badge.offset - badge.size / 2)})`;

/** The tag hangs off the name tab, so the tab's own width places it. */
export const PLACE_TAG_STYLE = `
.ada-place-tag{
  position:absolute;
  left:calc(100% + ${units(tab.edge + SPACING.markGap)});
  top:calc(50% - ${units(disc / 2)});
  display:flex;
  align-items:center;
  height:${units(disc)};
  pointer-events:none
}
.ada-place-tag-icon{
  position:relative;
  z-index:1;
  flex:none;
  box-sizing:border-box;
  width:${units(disc)};
  height:${units(disc)};
  border-radius:50%;
  background:var(--face);
  box-shadow:inset 0 0 0 ${units(FRAME_LINE)} ${COLOURS.ink};
  color:${COLOURS.ink};
  forced-color-adjust:none
}
.ada-place-tag-glyph{
  position:absolute;
  inset:${units((disc - glyph) / 2)};
  background:currentColor;
  -webkit-mask:var(--glyph) center / contain no-repeat;
  mask:var(--glyph) center / contain no-repeat
}
.ada-place-tag-name{
  box-sizing:border-box;
  height:${units(tab.height)};
  margin-left:${units(pillInset - disc)};
  padding:0 ${units(textEnd)} 0 ${units(disc + textGap - pillInset)};
  border-radius:${units(radius)};
  background:${COLOURS.ink};
  color:${COLOURS.cream};
  font:${font(TYPE.label)};
  line-height:${units(tab.height)};
  white-space:nowrap
}
${chipBadgeStyle(`${BADGE}.ada-place-tag-repeat`)}
${heartBadgeStyle(`${BADGE}.ada-place-tag-friend`)}
${BADGE}:is(.ada-place-tag-repeat,.ada-place-tag-friend){
  left:${badgeEdge};
  top:${badgeEdge};
  width:${units(badge.size)};
  height:${units(badge.size)}
}
@media (forced-colors:active){
  .ada-place-tag-icon{
    background:ButtonFace;
    box-shadow:inset 0 0 0 ${units(FRAME_LINE)} ButtonText;
    color:ButtonText
  }
  .ada-place-tag-name{
    forced-color-adjust:none;
    background:ButtonFace;
    color:ButtonText
  }
}
`;

/** The place's Map chip face, glyph and badge, then its name on a pill when it has one. */
export function placeTag({ name, place }: PlaceTag): HTMLElement {
  const part = (className: string) => {
    const element = document.createElement("span");
    element.className = className;
    return element;
  };
  const tag = part("ada-place-tag");
  tag.dataset.place = place.id;
  const icon = part("ada-place-tag-icon");
  icon.setAttribute("aria-hidden", "true");
  icon.style.setProperty("--face", chipFace(place));
  const key = chipGlyph(place);
  if (key) {
    icon.style.setProperty("--glyph", `url('${uiIconUrl(key)}')`);
    icon.append(part("ada-place-tag-glyph"));
  }
  if (place.friend || place.repeatable) {
    icon.append(part(place.friend ? "ada-place-tag-friend" : "ada-place-tag-repeat"));
  }
  tag.append(icon);
  if (name !== undefined) {
    const label = part("ada-place-tag-name");
    label.textContent = name;
    tag.append(label);
  }
  return tag;
}
