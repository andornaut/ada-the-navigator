import type { ButtonView } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";

import { CONTENT } from "../../data/content.ts";
import {
  type DialogueState,
  type InteractionContext,
  InteractionConversation,
  interactionCopy,
} from "../../model/index.ts";
import type { FooterAction } from "../actionFooter.ts";
import { adaActions, invalidatePressScope } from "../actions/index.ts";
import { ADA_FACED_TEXT_BUTTON } from "../buttonPresentation.ts";
import type { createDialoguePanel } from "../conversation/index.ts";
import { showDialogueChoiceStatus } from "../dialogueChoice.ts";
import { matchingDialogueText } from "../dialogueText.ts";

/** The caller supplies the eligible conversation and accepts only the current panel's choice. */
export interface StationTalkVisit {
  readonly stationId: string;
  readonly context: InteractionContext;
  readonly panel: DialogueState | null;
  readonly choose: (panel: DialogueState, id: string) => void;
}

/** A pane of the station card. It uses the enclosing station's modal, root and visit. */
export function createStationTalk(
  actionRoot: HTMLElement,
  card: Pick<
    ReturnType<typeof createDialoguePanel>,
    "choices" | "controls" | "fit" | "setChoices" | "setControls" | "showLine"
  >,
  readVisit: () => StationTalkVisit | null,
  canUse: (button: HTMLButtonElement) => boolean,
  audit: (scope: HTMLElement) => void,
  showWelcome: () => void,
) {
  const state = new InteractionConversation();
  let stationId: string | undefined;
  let panel: DialogueState | null = null;
  let actions: ButtonView[] = [];
  let preferred: HTMLButtonElement | undefined;
  const clearActions = () => {
    for (const action of actions) {
      action.dispose();
    }
    actions = [];
    preferred = undefined;
    card.setChoices([]);
    card.setControls([]);
  };
  const reset = () => {
    state.setDocked(undefined);
    state.reset();
    stationId = undefined;
    panel = null;
    clearActions();
  };
  const update = (visit: StationTalkVisit) => {
    if (stationId !== visit.stationId) {
      state.setDocked(visit.stationId);
      stationId = visit.stationId;
      panel = null;
      clearActions();
    }
    if (panel === visit.panel) {
      return false;
    }
    panel = visit.panel;
    if (panel) {
      state.show(interactionCopy(visit.context, panel), panel);
    } else {
      state.hide();
      clearActions();
    }
    return true;
  };
  const draw = (visit: StationTalkVisit) => {
    clearActions();
    // The choices, on the panel's choice stack, and Previous and Next, on its paging footer.
    const choices: HTMLButtonElement[] = [];
    const navigation: FooterAction[] = [];
    const add = (
      label: string,
      run: () => void,
      placement: "choice" | "start" | "end",
      preferFocus = false,
      status?: "completed" | "quest",
      enabled = true,
    ) => {
      const current = (button: HTMLButtonElement): boolean => {
        if (!canUse(button)) {
          return false;
        }
        const live = readVisit();
        return live?.stationId === visit.stationId && live.panel === visit.panel;
      };
      const activate = () => {
        run();
        const next = readVisit();
        if (next?.stationId === visit.stationId) {
          update(next);
          if (next.panel) {
            draw(next);
            if (preferred && canUse(preferred)) {
              focusTarget(preferred);
            }
          } else {
            showWelcome();
          }
        }
      };
      const action = adaActions(actionRoot).button({
        appearance: ADA_FACED_TEXT_BUTTON,
        content: { kind: "text", label },
        getAction: (button) => (current(button) ? { activate } : null),
        getState: () => ({ availability: { kind: enabled ? "available" : "disabled" } }),
      });
      const { element: button } = action;
      actions.push(action);
      button.disabled = !enabled;
      button.classList.add("ada-story-button");
      setButtonRole("secondary", button);
      if (status) {
        showDialogueChoiceStatus(button, label, status);
      }
      if (enabled && (preferFocus || preferred === undefined)) {
        preferred = button;
      }
      if (placement === "choice") {
        choices.push(button);
      } else {
        navigation.push({ button, edge: placement, role: "secondary" });
      }
    };
    const choose = (id: string) =>
      state.choose(id, () => {
        const live = readVisit();
        if (live?.stationId === visit.stationId && live.panel && live.panel === visit.panel) {
          live.choose(live.panel, id);
          const next = readVisit();
          if (next?.stationId === visit.stationId) {
            update(next);
          }
        }
      });
    if (state.hasPrevious) {
      add(CONTENT.labels.previous ?? "", () => state.previous(), "start");
    }
    for (const topic of state.topics) {
      add(
        topic.label,
        state.topicAction(topic.id),
        "choice",
        false,
        state.completedTopic(topic.id) ? "completed" : undefined,
      );
    }
    if (state.topicExitLabel) {
      add(state.topicExitLabel, state.topicExitAction(), "choice", true);
    } else if (state.nextAction === "page") {
      add(CONTENT.labels.next ?? "", () => state.advance(), "end", true);
    } else if (state.nextAction === "continue") {
      add(CONTENT.labels.next ?? "", () => choose("continue"), "end", true);
    } else {
      for (const choice of state.choices) {
        add(
          choice.label,
          () => choose(choice.id),
          "choice",
          state.choices.length === 1,
          !choice.refused && state.questChoice(choice.id, visit.context) ? "quest" : undefined,
          !choice.refused && state.canReplayChoice(choice.id),
        );
      }
    }
    card.setChoices(choices);
    card.setControls(navigation);
    invalidatePressScope(actionRoot);
    audit(card.choices);
    audit(card.controls);
    const line = state.line;
    card.showLine(
      line?.speaker,
      matchingDialogueText(line?.text ?? "", line?.inlineText),
      state.category,
    );
    card.fit();
  };
  return {
    /** A render without a panel uses the visit's existing keeper greeting. */
    render(visit: StationTalkVisit | null): boolean {
      if (!visit) {
        if (stationId !== undefined) {
          reset();
        }
        return false;
      }
      const changed = update(visit);
      if (visit.panel && changed) {
        draw(visit);
      }
      return visit.panel !== null;
    },
    reset,
  };
}
