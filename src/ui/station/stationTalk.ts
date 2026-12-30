import type { ButtonView } from "@andornaut/game-kit/runtime/web/ui/dom/button";
import { setButtonRole } from "@andornaut/game-kit/runtime/web/ui/dom/buttonLayout";
import { focusTarget } from "@andornaut/game-kit/runtime/web/ui/dom/focusModality";

import { CONTENT } from "../../data/content.ts";
import {
  conversationRead,
  type DialogueState,
  type InteractionContext,
  InteractionConversation,
  interactionCopy,
} from "../../model/index.ts";
import { adaActions, invalidatePressScope } from "../actions/index.ts";
import { ADA_FACED_TEXT_BUTTON } from "../buttonPresentation.ts";
import { showDialogueChoiceStatus, showStoryRoute } from "../dialogueChoice.ts";
import type { createDialoguePanel, DialoguePageAction, DialoguePaging } from "../dialoguePanel.ts";
import { matchingDialogueText } from "../dialogueText.ts";

/** The caller supplies the eligible conversation and accepts only the current panel's choice. */
export interface StationTalkVisit {
  readonly stationId: string;
  readonly context: InteractionContext;
  readonly continues?: boolean;
  readonly panel: DialogueState | null;
  /** The label that leaves a finished story conversation, else Done. */
  readonly nextStep?: string | undefined;
  readonly choose: (panel: DialogueState, id: string) => void;
  /** Closes the conversation with Done, which may leave another one due. */
  readonly close?: () => void;
  /** Keeps the ids of the topics read in a conversation. */
  readonly readTopics: (context: string, topics: readonly string[]) => void;
}

/**
 * A pane of the station card. It uses the enclosing station's modal, root and visit, and the
 * panel's stable Previous and Next.
 */
export function createStationTalk(
  actionRoot: HTMLElement,
  card: Pick<
    ReturnType<typeof createDialoguePanel>,
    "choices" | "controls" | "fit" | "setChoices" | "showLine"
  >,
  paging: Pick<DialoguePaging, "next" | "previous" | "show">,
  readVisit: () => StationTalkVisit | null,
  canUse: (button: HTMLButtonElement) => boolean,
  audit: (scope: HTMLElement) => void,
  showWelcome: () => void,
  /** Closes a finished or open conversation onto the station's welcome. */
  finish: () => void,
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
    paging.show({});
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
      state.show(
        interactionCopy(visit.context, panel),
        panel,
        visit.continues,
        conversationRead(visit.context, panel.context),
      );
    } else {
      state.hide();
      clearActions();
    }
    return true;
  };
  const draw = (visit: StationTalkVisit): void => {
    const apply = (id: string) => () => {
      const live = readVisit();
      if (live?.stationId === visit.stationId && live.panel && live.panel === visit.panel) {
        live.choose(live.panel, id);
        const next = readVisit();
        if (next?.stationId === visit.stationId) {
          update(next);
        }
      }
    };
    if (state.endDue) {
      state.commitEnd(apply("continue"));
      const next = readVisit();
      if (next?.panel && next.panel !== visit.panel) {
        draw(next);
        return;
      }
    }
    const read = state.takeReadTopics();
    if (read) {
      visit.readTopics(read.context, read.topics);
    }
    clearActions();
    // The choices, on the panel's choice stack, and the page's Previous and Next.
    const choices: HTMLButtonElement[] = [];
    const navigation: { next?: DialoguePageAction; previous?: DialoguePageAction } = {};
    const add = (
      label: string,
      run: () => void,
      placement: "choice" | "start" | "end",
      preferFocus = false,
      status?: "completed" | "quest",
      disabled = false,
      route = false,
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
      if (placement !== "choice") {
        const edge = placement === "start" ? "previous" : "next";
        navigation[edge] = { activate, current, label, route };
        if (preferFocus || preferred === undefined) {
          preferred = paging[edge];
        }
        return;
      }
      const action = adaActions(actionRoot).button({
        appearance: ADA_FACED_TEXT_BUTTON,
        content: { kind: "text", label },
        getAction: (button) => (current(button) ? { activate } : null),
        getState: () => ({ availability: { kind: disabled ? "disabled" : "available" } }),
      });
      const { element: button } = action;
      actions.push(action);
      button.disabled = disabled;
      button.classList.add("ada-story-button");
      setButtonRole("secondary", button);
      if (route) {
        showStoryRoute(button);
      }
      if (status) {
        showDialogueChoiceStatus(button, label, status);
      }
      if (!disabled && (preferFocus || preferred === undefined)) {
        preferred = button;
      }
      choices.push(button);
    };
    const choose = (id: string) => state.choose(id, apply(id));
    if (state.hasPrevious) {
      add(CONTENT.labels.previous, () => state.previous(), "start");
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
      add(
        state.topicExitLabel,
        state.topicExitAction(),
        "choice",
        !state.completedTopicExit,
        state.completedTopicExit ? "completed" : undefined,
        false,
        state.routeTopicExit,
      );
    } else if (state.nextAction === "page") {
      add(
        CONTENT.labels[state.forwardLabel!],
        () => state.advance(),
        "end",
        true,
        undefined,
        false,
        state.routeForward,
      );
    } else if (state.nextAction === "continue") {
      add(
        CONTENT.labels[state.forwardLabel!],
        () => choose("continue"),
        "end",
        true,
        undefined,
        false,
        state.routeForward,
      );
    } else {
      for (const choice of state.choices) {
        add(
          choice.label,
          () => choose(choice.id),
          "choice",
          state.choices.length === 1,
          !choice.refused && state.questChoice(choice.id, visit.context) ? "quest" : undefined,
          choice.refused || !state.canReplayChoice(choice.id),
          state.routeChoice(choice.id),
        );
      }
    }
    if (state.canFinish) {
      const story = state.category === "story" && state.completedTopicExit;
      navigation.next = {
        activate: finish,
        current: canUse,
        label: (story ? visit.nextStep : undefined) ?? CONTENT.labels.done,
        leaves: true,
        route: story,
      };
      preferred = paging.next;
    }
    card.setChoices(choices);
    paging.show(navigation);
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
