import { castFrames, type CastKey, castPortrait } from "../../data/cast.ts";
import { portraitBackground, selectPortraitCrop } from "../dialoguePortraits.ts";
import { PROJECT_FRIEND, units } from "../layout/index.ts";

/** A project's ally and what its speaker says of it (gameplay/player-copy.md "Project friends"). */
export interface ProjectFriendView {
  readonly line: string;
  readonly name: string;
  readonly portrait: CastKey;
}

/** A speaker's framed neutral portrait, `art` logical px wide; decorative. */
export function createFriendFace(portrait: CastKey, art: number): HTMLElement {
  const frame = document.createElement("span");
  frame.className = "ada-friend-face";
  frame.setAttribute("aria-hidden", "true");
  const face = document.createElement("span");
  face.style.width = units(art);
  face.style.height = units(art);
  const sheet = castPortrait(portrait, true);
  face.style.background = portraitBackground(sheet, art, castFrames(portrait).neutral);
  selectPortraitCrop(face, sheet);
  frame.append(face);
  return frame;
}

/** The new friend in a project's details (art/projects.md "New friend"). */
export function createProjectFriend(friend: ProjectFriendView): HTMLElement {
  const block = document.createElement("div");
  block.className = "ada-project-friend";
  const text = document.createElement("div");
  const name = document.createElement("p");
  name.className = "ada-prose ada-friend-name";
  name.textContent = friend.name;
  const line = document.createElement("p");
  line.className = "ada-prose ada-friend-line";
  line.textContent = `"${friend.line}"`;
  text.append(name, line);
  block.append(createFriendFace(friend.portrait, PROJECT_FRIEND.portrait.art), text);
  return block;
}
