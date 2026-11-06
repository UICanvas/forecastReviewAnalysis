import React from "react";
import type { ChatInstance, RenderUserDefinedState } from "@carbon/ai-chat";
import CardCarousel from "./clarification/CardCarousel";
import ClarificationMessage from "./clarification/ClarificationMessage";
import WorkspaceCard from "./workspace/WorkspaceCard";
import AnswerMessage from "./AnswerMessage/AnswerMessage";
import ErrorMessage from "./ErrorMessage/ErrorMessage";
import InlineChart from "./InlineChart/InlineChart";

export function renderUserDefinedResponseFactory(
  _activeResponseId: string | null,
  _onCarouselSubmitted?: () => void,
  _onSummarySubmit?: (summaryText: string, payload: any, instance: ChatInstance) => void,
) {
  return function renderUserDefinedResponse(
    state: RenderUserDefinedState,
    instance: ChatInstance,
  ) {
    const messageItem = (state as any).messageItem;
    const userDefined = messageItem?.user_defined;

    if (!userDefined?.type) {
      return undefined;
    }

    const chatState = instance.getState();

    // Handle different message types
    switch (userDefined.type) {
      case "answer":
        return React.createElement(AnswerMessage, {
          markdown: userDefined.markdown || "",
        });

      case "error":
        return React.createElement(ErrorMessage, {
          message: userDefined.message || "An error occurred",
          code: userDefined.code,
        });

      case "clarification":
        return React.createElement(ClarificationMessage, {
          question: userDefined.question || "",
          clarification_type: userDefined.clarification_type || "single_select",
          options: userDefined.options || [],
          onSubmit: userDefined.onSubmit,
        });

      case "card_carousel":
        return React.createElement(CardCarousel, {
          key: userDefined._msgId,
          messageId: userDefined._msgId,
          onSubmitted: _onCarouselSubmitted,
          onSummarySubmit: _onSummarySubmit
            ? (text: string, payload: any) => _onSummarySubmit(text, payload, instance)
            : undefined,
          data: userDefined,
          isLatestMessage: (state as any).isLatestMessage,
          activeResponseId: _activeResponseId,
          latestResponseId: chatState.activeResponseId,
          instance: instance,
        });

      case "workspace_card":
        return React.createElement(WorkspaceCard, {
          title: userDefined.title || "Workspace",
          description: userDefined.description || "",
          workspaceId: userDefined.workspace_id || "",
          workspaceType: userDefined.workspace_type || "default",
          additionalData: userDefined.additional_data,
          instance: instance,
        });

      // Inline Carbon chart — rendered directly inside the message bubble.
      // user_defined shape:
      //   { type: "inline_chart", chart_type: "bar"|"line"|"grouped_bar"|"donut",
      //     title: string, data: { group, key?, value }[], x_label?, y_label?, height? }
      case "inline_chart":
        return React.createElement(InlineChart, {
          chart_type: userDefined.chart_type || "bar",
          title: userDefined.title || "",
          data: userDefined.data || [],
          x_label: userDefined.x_label,
          y_label: userDefined.y_label,
          height: userDefined.height,
        });

      default:
        console.warn("Unknown user_defined type:", userDefined.type);
        return undefined;
    }
  };
}
