import { CONTENT } from "../../data/content.ts";
import { EMERGENCY_RETURN } from "../../data/emergencyReturn.ts";
import {
  font,
  fromAreaLeft,
  fromAreaTop,
  SPACING,
  START_SCREEN,
  TEXT_TOKENS,
  TYPE,
} from "../layout/index.ts";
import type { TitleScreenArt } from "./titleScreen.ts";
import { titleShipView } from "./titleShipView.ts";

/** The still Start ship over the late-warp cover. Arrival never waits for presentation art. */
export function mountArrivalLoading(
  host: HTMLElement,
  art: TitleScreenArt | null,
  paint: string | null,
): () => void {
  const document = host.ownerDocument;
  const root = document.createElement("div");
  root.className = "ada-warp-arrival";
  Object.assign(root.style, {
    inset: "0",
    overflow: "hidden",
    pointerEvents: "none",
    position: "absolute",
    zIndex: String(EMERGENCY_RETURN.layers.jump),
  });

  if (art) {
    const ship = document.createElement("div");
    ship.style.visibility = "hidden";
    ship.append(...titleShipView(art, paint));
    const hull = ship.querySelector<HTMLImageElement>(".ada-start-ship")!;
    const showShip = () => {
      ship.style.visibility = "";
    };
    if (hull.complete && hull.naturalWidth > 0) {
      showShip();
    } else {
      void hull.decode().then(showShip, () => {});
    }
    root.append(ship);
  }

  const { wordmark } = START_SCREEN;
  const label = document.createElement("p");
  label.className = "ada-warp-arrival-label";
  label.setAttribute("role", "status");
  label.textContent = CONTENT.labels.loading ?? "";
  Object.assign(label.style, {
    color: TEXT_TOKENS.title,
    font: font(TYPE.heading),
    left: fromAreaLeft(wordmark.left + wordmark.width / 2),
    margin: "0",
    position: "absolute",
    top: fromAreaTop(wordmark.top + SPACING.gap),
    transform: "translateX(-50%)",
  });
  root.append(label);
  host.append(root);
  return () => root.remove();
}
