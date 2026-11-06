import {
  ChatCustomElement,
  BusEventType,
  MessageResponseTypes,
  ReasoningStepOpenState,
  CornersType,
  MinimizeButtonIconType,
  UserType,
} from "@carbon/ai-chat";
import { Loading } from "@carbon/react";
import headsetUrl from "../../../assets/images/headset.svg?url";

import type {
  ChatInstance,
  MessageRequest,
  CustomSendMessageOptions,
  StreamChunk,
  ReasoningSteps,
} from "@carbon/ai-chat";

import {
  useMemo,
  useState,
  useCallback,
  useEffect,
  useRef,
  useContext,
} from "react";
import type { Dispatch, SetStateAction } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ThemeContext } from "../../../contexts/ThemeContext";

import { renderUserDefinedResponseFactory } from "./renderUserDefinedResponse";
import { CAROUSEL_SUMMARY_PREFIX } from "./clarification/carouselSentinel";
import { ChatHistoryExample } from "./CustomHistoryPanel";
import { WorkspaceExample } from "./workspace/WorkspaceExample";
import socketService from "../../../services/socketService";
import { chatBotActions } from "../../../features/chatBotSlice";
import type { StateType } from "../../../types/globalTypes";
import {
  loadConversationsFromAPI,
  clearHistorySelection,
} from "../chat-history-float/chat-history-data";

// Sentinel prefix for history user messages — customSendMessage intercepts this
// to skip the WebSocket while Carbon still renders the right-aligned user bubble.
const HISTORY_USER_PREFIX = "__HISTORY_USER__:";

import "@carbon/styles/css/styles.css";
import "./ChatBotCarbon.scss";

interface ChatBotCarbonProps {
  selectedConv: any;
  setSelectedConv: Dispatch<SetStateAction<any>>;
  closeChat: () => void;
  onInstanceReady?: (instance: ChatInstance) => void;
  onWorkspaceMaximizeToggle?: (isMaximized: boolean) => void;
}

// Global instance storage
let globalChatInstance: ChatInstance | null = null;

export function getChatInstance(): ChatInstance | null {
  return globalChatInstance;
}

function ChatBotCarbon({
  selectedConv,
  setSelectedConv,
  closeChat,
  onInstanceReady,
  onWorkspaceMaximizeToggle,
}: ChatBotCarbonProps) {
  const [activeResponseId, setActiveResponseId] = useState<string | null>(null);

  // Workspace state management
  const [workspaceData, setWorkspaceData] = useState<{
    type: string | null;
    workspaceId?: string;
    additionalData?: any;
  }>({ type: null });
  const [workspaceExpanded, setWorkspaceExpanded] = useState(false);
  const [workspaceAnimating, setWorkspaceAnimating] = useState(false);
  const [messagesLoaded, setMessagesLoaded] = useState(false);
  // Tracks whether the history panel should open once conversations load
  const pendingHistoryOpenRef = useRef(false);
  // Holds the conversation selected from View History until replay finishes,
  // then drives the WS reconnect — avoids reconnecting before replay is done.
  const pendingHistoryConvRef = useRef<any>(null);

  // Get conversations from Redux store
  const conversations = useSelector(
    (state: StateType) => state.chatbot.conversations,
  );
  const [chatInstance, setChatInstance] = useState<ChatInstance | null>(null);
  // Tracks whether we are in the initial-mount phase where messages should
  // NOT be synced (they are stale from the previous session and will be reset).
  const isResettingRef = useRef(false);
  // When true, the Redux sync effect will skip re-rendering (live WS session active)
  const isLiveSessionRef = useRef(false);
  // Tracks the last messages array replayed so the effect doesn't re-run on same data
  const lastReplayedMessagesRef = useRef<any[]>([]);
  // Resolves the pending customSendMessage promise when a WS response arrives
  const pendingResolveRef = useRef<(() => void) | null>(null);
  const currentTurnIdRef = useRef<string | null>(null);
  // Tracks the Carbon message ID of the last unanswered card_carousel
  const pendingCarouselIdRef = useRef<string | null>(null);
  // Set to true before reconnecting WS for a history conversation so the async
  // "connected" callback knows to skip the welcome message.
  const suppressWelcomeRef = useRef(false);
  // Set to true when the WS "connected" event fires for a history-resume session.
  // While true the spacer-zero CSS rule is kept alive so Carbon's ResizeObserver
  // cannot re-inflate the spacer on a scroll event. Cleared the moment the user
  // sends a real new message (not a sentinel / history prefix).
  const isHistoryResumeRef = useRef(false);
  // True while the history replay loop is executing — blocks carousel removal
  // in customSendMessage so sentinel send() calls during replay never remove
  // the just-added history carousel. Cleared once the last turn is committed.
  const isReplayingRef = useRef(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 672);
  const [loading, setLoading] = useState<boolean>(false);
  const themeContext = useContext(ThemeContext);
  const theme = themeContext?.theme ?? "dark";

  const dispatch = useDispatch();
  const messages = useSelector((state: StateType) => state.chatbot.messages);

  // WebSocket connection setup + initial conversations load
  useEffect(() => {
    if (!chatInstance) return;

    // Block the sync effect from replaying stale Redux messages while
    // the reset propagates. The sync effect checks this flag and skips.
    isResettingRef.current = true;
    chatInstance.messaging.clearConversation();
    dispatch(chatBotActions.resetMessages());

    // Pre-load conversations so the history panel is ready without needing
    // the user to click "View chats" first
    dispatch(chatBotActions.loadConversations());

    // Allow sync effect to work again after Redux has processed the reset
    // (next render after resetMessages() causes messages → [])
    setTimeout(() => {
      isResettingRef.current = false;
    }, 0);

    // Connect to WebSocket
    connectWebSocket();

    return () => {
      // Cleanup on unmount
      socketService.disconnect();
    };
  }, [chatInstance]);

  // Reconnect WS when a history conversation is selected.
  // Guard on conversation_id presence only — turn_count can be 0 (falsy)
  // for conversations that were started but never had a completed turn,
  // e.g. clarification:complex sessions that were never submitted.
  useEffect(() => {
    if (
      selectedConv &&
      selectedConv?.conversation_id &&
      selectedConv?.turn_count != null && // present (even if 0), not absent
      chatInstance
    ) {
      socketService.disconnect();

      setTimeout(() => {
        connectWebSocket(selectedConv?.conversation_id);
      }, 1000);
    }
  }, [selectedConv, chatInstance]);

  // Helper: render a single message object into Carbon Chat
  const addMessageToCarbon = useCallback((msg: any, instance: ChatInstance) => {
    let actualMessage = msg.message;

    if (
      typeof actualMessage === "string" &&
      actualMessage.trim().startsWith("{")
    ) {
      try {
        const parsed = JSON.parse(actualMessage);
        actualMessage = parsed.message || actualMessage;
      } catch (e) {
        console.warn("Failed to parse message JSON:", e);
      }
    }
    if (typeof actualMessage === "object" && actualMessage !== null) {
      actualMessage = actualMessage.message || JSON.stringify(actualMessage);
    }

    const isUserMessage = msg.role === "user" || msg.status === "message_sent";
    const feedbackId = `feedback-${Date.now()}-${String(actualMessage).substring(0, 20).replace(/\s+/g, "-")}`;
    // Optional history timestamp from API (history replay only; undefined for live messages)
    const historyEntry = msg._timestamp
      ? { timestamp: msg._timestamp as number }
      : undefined;

    // Plain user / bot text message
    if (msg?.message) {
      if (isUserMessage) {
        instance.messaging.addMessage({
          ...(historyEntry && { history: historyEntry }),
          output: {
            generic: [
              { response_type: MessageResponseTypes.TEXT, text: actualMessage },
            ],
          },
          message_options: {
            response_user_profile: {
              id: "user",
              nickname: "You",
              user_type: UserType.HUMAN,
            },
          },
        });
      } else {
        instance.messaging.addMessage({
          ...(historyEntry && { history: historyEntry }),
          output: {
            generic: [
              { response_type: MessageResponseTypes.TEXT, text: actualMessage },
            ],
          },
        });
      }
    }

    // Bot message with rai_response
    if (msg?.rai_response?.markdown) {
      const rai = msg.rai_response;

      //For clarification
      if (
        msg.response_type === "clarification" ||
        rai.type === "clarification"
      ) {
        const carouselMsgId = `carousel-${Date.now()}`;
        // Always track the latest carousel so customSendMessage can remove it
        // when the user sends the next message — this covers both live sessions
        // and conversations loaded from View History.
        // The removal in customSendMessage is gated on isLiveSessionRef so it
        // only fires once the WebSocket session is active, not during replay.
        pendingCarouselIdRef.current = carouselMsgId;
        instance.messaging.addMessage({
          id: carouselMsgId,
          ...(historyEntry && { history: historyEntry }),
          output: {
            generic: [
              {
                response_type: "user_defined" as any,
                user_defined: {
                  type: "card_carousel",
                  _msgId: carouselMsgId,
                  schema_version: rai.schema_version,
                  session_id: "sess_f47ac10b58cc4372a5670e02b2c3d479",
                  conversation_id: "conv_f47ac10b58cc4372a5670e02b2c3d479",
                  user_id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
                  markdown: rai.markdown,
                  components: rai.components,
                },
                message_item_options: {
                  feedback: {
                    id: feedbackId,
                    is_on: false,
                    show_negative_details: true,
                    show_positive_details: false,
                    categories: [
                      "Inaccurate",
                      "Unhelpful",
                      "Inappropriate",
                      "Not relevant",
                      "Too verbose",
                      "Missing information",
                    ],
                    show_prompt: true,
                    show_text_area: true,
                    prompt: "What was not helpful about this response?",
                    disclaimer:
                      "To better understand your feedback, a dedicated IBM team may review additional information (such as your prompt and the model output) to drive improvement of AI-powered features. Your content will not be used to train or enhance the AI model.",
                    disclaimerCheckbox:
                      "I agree to IBM collecting information related to my feedback.",
                  },
                },
              },
            ],
          },
        });
      }
      //For Answer
      else if (
        rai.type === "answer" &&
        Array.isArray(rai.components?.charts) &&
        rai.components.charts.length > 0
      ) {
        // Answer with embedded charts — surface as a workspace_card so the
        // user can click "View details" to open the workspace panel with the
        // full chart data. The entire rai payload is stored in additional_data
        // so WorkspaceExample can render it dynamically.
        instance.messaging.addMessage({
          ...(historyEntry && { history: historyEntry }),
          output: {
            generic: [
              {
                response_type: "user_defined" as any,
                user_defined: {
                  type: "workspace_card",
                  title: "Analysis Result",
                  description: rai.markdown,
                  workspace_id: `ws-${Date.now()}`,
                  workspace_type: "answer",
                  additional_data: {
                    markdown: rai.markdown,
                    components: rai.components,
                  },
                },
              },
            ],
          },
        });
      } else {
        // Plain answer — render as text (markdown displayed by Carbon)
        instance.messaging.addMessage({
          ...(historyEntry && { history: historyEntry }),
          output: {
            generic: [
              {
                response_type: MessageResponseTypes.TEXT,
                text: rai.markdown,
              },
            ],
          },
        });
      }
    }
  }, []);

  // Open history panel once conversations finish loading from the API
  useEffect(() => {
    if (!pendingHistoryOpenRef.current) return;
    if (!chatInstance) return;
    if (!conversations || !conversations.length) return;

    pendingHistoryOpenRef.current = false;
    loadConversationsFromAPI(conversations);

    const historyPanel = chatInstance.customPanels?.getPanel("history" as any);
    if (historyPanel) {
      historyPanel.open();
    }
  }, [conversations, chatInstance]);

  const [isHistoryReplaying, setIsHistoryReplaying] = useState(false);

  // Hides / shows the shadow-DOM message list during history replay so messages
  // load silently and appear all at once instead of popping in one by one.
  const setShadowMessagesVisibility = useCallback((visible: boolean) => {
    const aiChatEl = document.querySelector("cds-aichat-react");
    const shadowRoot = (aiChatEl as any)?.shadowRoot;
    if (!shadowRoot) return;

    const HIDE_STYLE_ID = "cds-history-replay-hide";
    const SPACER_STYLE_ID = "cds-history-spacer-zero";

    if (!visible) {
      setIsHistoryReplaying(true);
      if (!shadowRoot.getElementById(HIDE_STYLE_ID)) {
        const style = document.createElement("style");
        style.id = HIDE_STYLE_ID;
        style.textContent = `* { visibility: hidden !important; }`;
        shadowRoot.appendChild(style);
      }
    } else {
      shadowRoot.getElementById(HIDE_STYLE_ID)?.remove();
      setIsHistoryReplaying(false);

      // Carbon uses a #chat-bottom-spacer element whose block-size is set by
      // its auto-scroll algorithm whenever a message is pinned to the top of
      // the viewport.  During a live session the spacer can grow to fill the
      // remaining container height (e.g. after a clarification carousel is
      // displayed).  clearConversation() resets Carbon's internal counter but
      // does NOT clear the DOM element's inline style, so the stale height
      // survives into the next history replay and appears as blank whitespace
      // below the last message.
      //
      // Fix: inject a shadow-DOM scoped rule that forces the spacer to 0 and
      // also zero the inline style directly so there is no transition flash.
      const spacer = shadowRoot.getElementById(
        "chat-bottom-spacer",
      ) as HTMLElement | null;
      if (spacer) {
        spacer.style.blockSize = "0px";
        spacer.style.minBlockSize = "0px";
        spacer.style.flex = "none";
      }

      // Keep the zero-spacer rule alive via an injected shadow stylesheet so
      // Carbon's ResizeObserver callbacks cannot re-inflate it while the
      // history view is static (no live streaming).
      if (!shadowRoot.getElementById(SPACER_STYLE_ID)) {
        const style = document.createElement("style");
        style.id = SPACER_STYLE_ID;
        style.textContent = `#chat-bottom-spacer { block-size: 0px !important; min-block-size: 0px !important; flex: none !important; }`;
        shadowRoot.appendChild(style);
      }

      // Scroll to the bottom of the real content (after zeroing the spacer)
      // so the last message is in view and there is no residual scroll space.
      const scrollContainer = shadowRoot.querySelector(
        ".cds-aichat--messages__wrapper",
      ) as HTMLElement | null;
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, []);

  // Remove the spacer-zero override when a live WS session begins so Carbon's
  // auto-scroll algorithm can freely manage the spacer height again.
  // When called for a history-resume connection (isHistoryResumeRef = true) the
  // spacer-zero CSS rule is intentionally kept alive — the user has not yet sent
  // a new message so the chat is still in a static "view history" state and any
  // Carbon scroll event could re-inflate the spacer.  The rule is fully removed
  // only when the user sends a real new message (see customSendMessage).
  const removeShadowSpacerOverride = useCallback((force = false) => {
    const aiChatEl = document.querySelector("cds-aichat-react");
    const shadowRoot = (aiChatEl as any)?.shadowRoot;
    if (!shadowRoot) return;
    if (!force && isHistoryResumeRef.current) {
      // History-resume: keep the zero-rule, only clear the inline flex so
      // Carbon's layout doesn't break, but block-size stays at 0.
      const spacer = shadowRoot.getElementById(
        "chat-bottom-spacer",
      ) as HTMLElement | null;
      if (spacer) {
        spacer.style.blockSize = "0px";
        spacer.style.minBlockSize = "0px";
      }
      return;
    }
    shadowRoot.getElementById("cds-history-spacer-zero")?.remove();
    const spacer = shadowRoot.getElementById(
      "chat-bottom-spacer",
    ) as HTMLElement | null;
    if (spacer) {
      spacer.style.blockSize = "";
      spacer.style.minBlockSize = "";
      spacer.style.flex = "";
    }
  }, []);

  // Replay full conversation from Redux into Carbon (history load only).
  // Skipped during a live WS session — messages are pushed directly by addMessageToCarbon.
  useEffect(() => {
    if (!chatInstance || !messages) return;
    if (isResettingRef.current) return;
    if (isLiveSessionRef.current) return;

    const messageArray = Array.isArray(messages) ? messages : [];
    if (messageArray.length === 0) return;

    // Skip if this exact array was already replayed (prevents duplicate renders)
    if (lastReplayedMessagesRef.current === messageArray) return;
    lastReplayedMessagesRef.current = messageArray;

    chatInstance.messaging.clearConversation();

    // Mark replay in progress — blocks customSendMessage from removing the
    // history carousel while sentinel send() calls fire during replay turns.
    isReplayingRef.current = true;

    // Hide shadow DOM content while replaying so messages appear all at once
    setShadowMessagesVisibility(false);

    const TURN_DELAY_MS = 150;
    const lastIndex = messageArray.length - 1;

    // Defer reveal by two animation frames so Carbon's shadow DOM has time to
    // measure and lay out the carousel (or any custom component) before the
    // visibility:hidden style is removed.  Without the deferral, Carbon records
    // a stale/zero height for the carousel container which leaves a large blank
    // space below it when loading the conversation from View History.
    const revealIfLast = (index: number) => {
      if (index === lastIndex) {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            // Replay is fully committed — allow carousel removal again
            isReplayingRef.current = false;
            setShadowMessagesVisibility(true);

            // Now that replay is done, reconnect the WS to the history
            // conversation so the user can send new messages. Doing this
            // here (rather than in loadChat) ensures the WS never streams
            // history messages while the replay loop is still running.
            if (pendingHistoryConvRef.current) {
              const conv = pendingHistoryConvRef.current;
              pendingHistoryConvRef.current = null;
              setSelectedConv(conv);
            }
          });
        });
      }
    };

    messageArray.forEach((turn: any, index: number) => {
      setTimeout(() => {
        if (turn?.human || turn?.assistant) {
          // Convert ISO timestamps from API to Unix epoch ms for Carbon
          const humanTs = turn.human?.timestamp
            ? new Date(turn.human.timestamp).getTime()
            : undefined;
          const botTs = turn.assistant?.timestamp
            ? new Date(turn.assistant.timestamp).getTime()
            : undefined;

          const humanText = turn.human?.content?.markdown;

          // User bubble: instance.send() with sentinel so Carbon renders it
          // right-aligned natively. history.label = clean text displayed.
          //
          // For clarification turns (humanText starts with "clarification:"),
          // use the resume summary from the last clarification_round as the
          // user bubble text — this is the Q&A summary the user submitted.
          const isClarificationTurn =
            humanText && humanText.startsWith("clarification:");
          const resumeText =
            isClarificationTurn &&
            Array.isArray(turn.clarification_rounds) &&
            turn.clarification_rounds.length > 0
              ? turn.clarification_rounds[turn.clarification_rounds.length - 1]
                  ?.resume?.content?.markdown
              : null;

          // Determine the display text for the user bubble
          const displayText = isClarificationTurn ? resumeText : humanText;

          if (displayText) {
            chatInstance
              .send({
                input: { text: `${HISTORY_USER_PREFIX}${displayText}` },
                history: { label: displayText, timestamp: humanTs },
              } as any)
              .then(() => {
                // Bot reply added after send() resolves so order is preserved
                if (turn.assistant?.content) {
                  const content = turn.assistant.content;
                  if (content.type === "clarification") {
                    // Mirror the live-session behaviour: remove any previous
                    // unanswered carousel before adding the new one.
                    if (pendingCarouselIdRef.current) {
                      chatInstance.messaging.removeMessages([
                        pendingCarouselIdRef.current,
                      ]);
                      pendingCarouselIdRef.current = null;
                    }
                    addMessageToCarbon(
                      {
                        rai_response: content,
                        response_type: "clarification",
                        _timestamp: botTs,
                        _isHistory: true,
                      },
                      chatInstance,
                    );
                  } else {
                    addMessageToCarbon(
                      {
                        rai_response: content,
                        _timestamp: botTs,
                        _isHistory: true,
                      },
                      chatInstance,
                    );
                  }
                }
                revealIfLast(index);
              });
          } else if (turn.assistant?.content) {
            // No human text and no resume — just add bot reply directly
            const content = turn.assistant.content;
            if (content.type === "clarification") {
              // Mirror the live-session behaviour: remove any previous
              // unanswered carousel before adding the new one.
              if (pendingCarouselIdRef.current) {
                chatInstance.messaging.removeMessages([
                  pendingCarouselIdRef.current,
                ]);
                pendingCarouselIdRef.current = null;
              }
              addMessageToCarbon(
                {
                  rai_response: content,
                  response_type: "clarification",
                  _timestamp: botTs,
                  _isHistory: true,
                },
                chatInstance,
              );
            } else {
              addMessageToCarbon(
                { rai_response: content, _timestamp: botTs, _isHistory: true },
                chatInstance,
              );
            }
            revealIfLast(index);
          } else {
            revealIfLast(index);
          }
        } else {
          // Live WS message shape — pass through as-is
          addMessageToCarbon(turn, chatInstance);
          revealIfLast(index);
        }
      }, index * TURN_DELAY_MS);
    });
  }, [messages, chatInstance, addMessageToCarbon, setShadowMessagesVisibility]);

  // ── Chunk-wise streaming state ───────────────────────────────────────────────
  // These refs accumulate per-frame tokens across multiple WS frames and are
  // reset on every stream_start. They are ONLY used by handleStreamFrame().
  const streamResponseIdRef = useRef<string>("");
  const streamDisplayStepsRef = useRef<
    Array<{
      title: string;
      content?: string;
      open_state: ReasoningStepOpenState;
    }>
  >([]);
  const streamFullStepsRef = useRef<Array<{ title: string; content?: string }>>(
    [],
  );
  const streamAnswerTokensRef = useRef<string[]>([]);

  // Processes a single chunk-wise WS frame (chunk_type present).
  // Called both from connectWebSocket (real BE) and the "stream" test command.
  const handleStreamFrame = useCallback(
    (frame: any, instance: ChatInstance) => {
      const ITEM_ID = "1";

      const emitReasoningChunk = (payload: ReasoningSteps) => {
        instance.messaging.addMessageChunk({
          partial_item: {
            response_type: MessageResponseTypes.TEXT,
            text: "",
            streaming_metadata: { id: ITEM_ID, cancellable: false },
          },
          streaming_metadata: { response_id: streamResponseIdRef.current },
          partial_response: { message_options: { reasoning: payload } },
        } as StreamChunk);
      };

      switch (frame.chunk_type) {
        case "stream_start": {
          // Initialise accumulators for a fresh stream
          streamResponseIdRef.current = crypto.randomUUID();
          streamDisplayStepsRef.current = [];
          streamFullStepsRef.current = [];
          streamAnswerTokensRef.current = [];
          break;
        }

        case "reasoning_step": {
          // New step header — push with empty content (shows spinner)
          const newStep = {
            title: frame.title as string,
            content: "",
            open_state: ReasoningStepOpenState.DEFAULT,
          };
          streamDisplayStepsRef.current = [
            ...streamDisplayStepsRef.current,
            newStep,
          ];
          streamFullStepsRef.current = [
            ...streamFullStepsRef.current,
            { title: frame.title as string },
          ];
          emitReasoningChunk({ steps: streamDisplayStepsRef.current });
          break;
        }

        case "reasoning_content": {
          // Append token to the step at step_index
          const idx = frame.step_index as number;
          const steps = [...streamDisplayStepsRef.current];
          steps[idx] = {
            ...steps[idx],
            content: (steps[idx].content ?? "") + (frame.token as string),
          };
          streamDisplayStepsRef.current = steps;

          // Also update the full-steps accumulator
          const fullSteps = [...streamFullStepsRef.current];
          fullSteps[idx] = {
            ...fullSteps[idx],
            content: (fullSteps[idx].content ?? "") + (frame.token as string),
          };
          streamFullStepsRef.current = fullSteps;

          emitReasoningChunk({ steps: streamDisplayStepsRef.current });
          break;
        }

        case "text": {
          // Append one answer token
          streamAnswerTokensRef.current = [
            ...streamAnswerTokensRef.current,
            frame.token as string,
          ];
          instance.messaging.addMessageChunk({
            partial_item: {
              response_type: MessageResponseTypes.TEXT,
              text: frame.token as string,
              streaming_metadata: { id: ITEM_ID, cancellable: false },
            },
            streaming_metadata: { response_id: streamResponseIdRef.current },
          } as StreamChunk);
          break;
        }

        case "stream_end": {
          // Finalise — emit complete_item then final_response
          const finalAnswerText = streamAnswerTokensRef.current.join("");
          const reasoningFinal: ReasoningSteps = {
            steps: streamFullStepsRef.current.map((s) => ({
              ...s,
              open_state: ReasoningStepOpenState.DEFAULT,
            })),
          };
          const completeItem = {
            response_type: MessageResponseTypes.TEXT,
            text: finalAnswerText,
            streaming_metadata: { id: ITEM_ID, stream_stopped: false },
          };

          instance.messaging.addMessageChunk({
            complete_item: completeItem,
            streaming_metadata: { response_id: streamResponseIdRef.current },
            partial_response: {
              message_options: { reasoning: reasoningFinal },
            },
          } as StreamChunk);

          // Build the generic[] array for final_response.
          // If chart data is present in stream_end, add each chart as an
          // "inline_chart" user_defined item inside the SAME message bubble.
          // Each chart is rendered by InlineChart via renderUserDefinedResponseFactory.
          const rai = frame.rai_response;
          const charts: any[] =
            rai?.type === "answer" && Array.isArray(rai?.components?.charts)
              ? rai.components.charts
              : [];

          const finalGeneric: any[] = [completeItem];
          for (const chart of charts) {
            finalGeneric.push({
              response_type: "user_defined",
              user_defined: {
                type: "inline_chart",
                chart_type: chart.chart_type ?? "bar",
                title: chart.title ?? "",
                data: chart.data ?? [],
                x_label: chart.x_label,
                y_label: chart.y_label,
                height: chart.height,
              },
            });
          }

          instance.messaging.addMessageChunk({
            final_response: {
              id: streamResponseIdRef.current,
              output: { generic: finalGeneric },
              message_options: { reasoning: reasoningFinal },
            },
          } as StreamChunk);

          // Keep Redux in sync using the full data carried in stream_end
          dispatch(chatBotActions.addMessage(frame));
          currentTurnIdRef.current = null;

          console.log("stream_end: streaming complete");
          break;
        }

        default:
          break;
      }
    },
    [dispatch],
  );

  // Connect to WebSocket
  const connectWebSocket = (convId: string | null = null) => {
    socketService.connect(convId, (data: any) => {
      const receivedMessage = JSON.parse(data);

      console.log("Backend → UI:", receivedMessage);

      // ── Chunk-wise streaming frames from BE ──────────────────────────────
      // Route any frame that carries chunk_type straight into handleStreamFrame.
      // These frames are handled entirely here — they never fall through to the
      // existing response_type logic below.
      if (receivedMessage?.chunk_type && chatInstance) {
        if (receivedMessage.chunk_type === "stream_start") {
          // Hide loader — stream is starting
          setLoading(false);
          chatInstance.updateIsMessageLoadingCounter("decrease");
          if (pendingResolveRef.current) {
            pendingResolveRef.current();
            pendingResolveRef.current = null;
          }
        }
        handleStreamFrame(receivedMessage, chatInstance);
        return;
      }

      // Set conversation id for initial connection
      if (receivedMessage?.type === "connected") {
        console.log("WebSocket connection UI ↔ Backend Established");
        // Mark live session so the Redux sync effect stops replaying history
        isLiveSessionRef.current = true;
        let conversation = { conversation_id: receivedMessage.conversation_id };
        setSelectedConv(conversation);

        // For a history-resume, keep the spacer pinned at 0 until the user
        // sends a real new message (removeShadowSpacerOverride respects this).
        // For a fresh session, fully release the spacer to Carbon's algorithm.
        if (suppressWelcomeRef.current) {
          isHistoryResumeRef.current = true;
        }
        removeShadowSpacerOverride();

        // Skip the welcome message on the "connected" event when resuming history.
        if (
          !suppressWelcomeRef.current &&
          receivedMessage.message &&
          chatInstance
        ) {
          addMessageToCarbon(receivedMessage, chatInstance);
        }
        return;
      }

      // Drop ALL bot messages that arrive while suppressWelcomeRef is active.
      // The backend sometimes sends a welcome message as a standalone message
      // frame (not embedded in "connected") immediately after reconnecting to
      // an existing conversation — we must discard it too.
      if (suppressWelcomeRef.current) {
        suppressWelcomeRef.current = false; // consume the flag
        return;
      }

      // Only add actual messages (not "processing", "connected" or user echo)
      const isUserEcho =
        receivedMessage?.role === "user" ||
        receivedMessage?.status === "message_sent";

      if (receivedMessage?.type === "ack") {
        currentTurnIdRef.current = receivedMessage.turn_id || null;
        return;
      }

      if (
        receivedMessage?.type !== "processing" &&
        receivedMessage?.type !== "ack" &&
        !isUserEcho
      ) {
        // If the history replay is still running, the Redux replay loop is
        // already rendering every message. Drop WS messages that arrive during
        // replay to prevent the same carousel (or any message) being added twice.
        if (isReplayingRef.current) {
          return;
        }

        setLoading(false);
        // Decrease loading counter to hide the loader we manually incremented
        if (chatInstance) {
          chatInstance.updateIsMessageLoadingCounter("decrease");
        }
        console.log("Adding message to Redux:", receivedMessage);
        // Add bot reply directly into Carbon
        if (chatInstance) {
          addMessageToCarbon(receivedMessage, chatInstance);
        }
        // Still keep Redux in sync for history
        dispatch(chatBotActions.addMessage(receivedMessage));
        if (receivedMessage?.response_type === "answer") {
          currentTurnIdRef.current = null;
        }
        if (pendingResolveRef.current) {
          pendingResolveRef.current();
          pendingResolveRef.current = null;
        }

        // After a live bot reply is fully rendered, Carbon's auto-scroll
        // algorithm may leave #chat-bottom-spacer with a large block-size
        // (it inflates the spacer to keep the last message in view while the
        // response is streaming, then doesn't always deflate it once done).
        // Defer two animation frames so Carbon's ResizeObserver has settled,
        // then zero the spacer and scroll to the real bottom of the content.
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const aiChatEl = document.querySelector("cds-aichat-react");
            const shadowRoot = (aiChatEl as any)?.shadowRoot;
            if (!shadowRoot) return;
            const spacer = shadowRoot.getElementById(
              "chat-bottom-spacer",
            ) as HTMLElement | null;
            if (spacer) {
              spacer.style.blockSize = "0px";
              spacer.style.minBlockSize = "0px";
            }
            const scrollContainer = shadowRoot.querySelector(
              ".cds-aichat--messages__wrapper",
            ) as HTMLElement | null;
            if (scrollContainer) {
              scrollContainer.scrollTop = scrollContainer.scrollHeight;
            }
          });
        });
      }
    });
  };

  // Send message
  const customSendMessage = useCallback(
    (
      request: MessageRequest,
      requestOptions: CustomSendMessageOptions,
      instance: ChatInstance,
    ) => {
      if (!request.input.text || request.input.text.trim() === "") {
        return;
      }

      // Remove any pending unanswered carousel before the new response arrives.
      // Guard with isReplayingRef: during history replay chatInstance.send() is
      // called for sentinel user bubbles, but we must NOT remove the history
      // carousel at that point — only when the user actually sends a real message.
      if (pendingCarouselIdRef.current && !isReplayingRef.current) {
        instance.messaging.removeMessages([pendingCarouselIdRef.current]);
        pendingCarouselIdRef.current = null;
      }

      // Show loading indicator immediately — before Carbon's own render cycle
      instance.updateIsMessageLoadingCounter("increase");

      const userMessage = request.input.text.trim();

      // Add user message immediately to Redux
      let messageData = {
        status: "message_sent",
        conversation_id: selectedConv?.conversation_id || null,
        message: userMessage,
        task_id: "null",
        error: null,
        intent: null,
        role: "user",
        clarification_needed: null,
        clarification_turn: null,
        context_reset: null,
        handoff_target: null,
        confidence: null,
        metadata: null,
        timestamp: new Date(),
      };

      console.log("Send triggered - Sending message from UI");

      // Type "stream" — simulate chunk-wise BE frames via handleStreamFrame.
      // Fires hardcoded 6-step reasoning + answer text through the frame accumulator,
      // exactly as if the real BE were sending chunk_type frames over WS.
      if (userMessage === "stream") {
        setLoading(false);
        instance.updateIsMessageLoadingCounter("decrease");

        const WORD_DELAY_MS = 80;

        const reasoningSteps = [
          {
            title: "Interpret the request",
            content:
              "Identified the user is asking for a revenue performance summary across FY2025. Parsed the fiscal year scope, confirmed the metric is total revenue in $M, and noted the need to compare Actual versus Forecast and Budget baselines.",
          },
          {
            title: "Querying revenue data",
            // no content — title-only spinner step
          },
          {
            title: "Analysing actuals vs forecast",
            content:
              "Pulled monthly actuals and the corresponding forecast values for Jan–Dec 2025. Computed variance at each period and identified the quarters where actuals outperformed or lagged the forecast. Q1 came in 2 % above plan; Q3 showed a slight miss driven by the APAC segment.",
          },
          {
            title: "Comparing against budget",
            // no content — title-only spinner step
          },
          {
            title: "Identifying key drivers",
            content:
              "Cross-referenced the variance with the drivers table. The Q1 outperformance is primarily attributed to the North America enterprise segment closing two large deals earlier than planned. The Q3 shortfall traces back to delayed product launches in APAC that shifted revenue into Q4.",
          },
          {
            title: "Composing the summary",
            content:
              "Structured the response with a high-level headline, quarterly callouts, and a trend chart so the user can visually confirm the pattern. Verified all figures against the latest approved baseline before including them.",
          },
        ];

        const answerTextA =
          "FY2025 revenue closed at **$42.1M**, finishing **3.2 % above the forecast** of $40.8M " +
          "and **1.8 % above the annual budget** of $41.4M. " +
          "Q1 led performance, coming in $0.6M ahead of plan driven by early enterprise deal closures in North America. " +
          "Q2 tracked closely to forecast with a marginal +0.3M variance. " +
          "Q3 was the only quarter to miss, finishing $0.4M below forecast due to delayed APAC product launches that shifted revenue into Q4. " +
          "Q4 recovered strongly, landing $0.9M above forecast as the deferred APAC deals closed alongside a seasonal uplift in the SMB segment. " +
          "Overall the revenue baseline remains healthy, with the forecast model accuracy at 96.8 % for the year.";

        const sleep = (ms: number) =>
          new Promise<void>((resolve) => setTimeout(resolve, ms));

        (async () => {
          // Frame 1: stream_start — initialises accumulators
          handleStreamFrame(
            { chunk_type: "stream_start", role: "assistant" },
            instance,
          );

          // Frames 2..N: reasoning steps + content tokens
          for (let i = 0; i < reasoningSteps.length; i++) {
            await sleep(WORD_DELAY_MS);
            // reasoning_step frame — shows title with spinner
            handleStreamFrame(
              {
                chunk_type: "reasoning_step",
                step_index: i,
                title: reasoningSteps[i].title,
              },
              instance,
            );

            const content = reasoningSteps[i].content;
            if (!content) continue; // title-only step — skip content frames

            // reasoning_content frames — one word/token per frame
            const tokens = content.match(/\S+\s*/g) ?? [content];
            for (const token of tokens) {
              await sleep(WORD_DELAY_MS);
              handleStreamFrame(
                { chunk_type: "reasoning_content", step_index: i, token },
                instance,
              );
            }
          }

          // Frames M..Z: answer text tokens — one word per frame
          const words = answerTextA.split(" ");
          for (const word of words) {
            await sleep(WORD_DELAY_MS);
            handleStreamFrame(
              { chunk_type: "text", token: `${word} ` },
              instance,
            );
          }

          // Final frame: stream_end — carries full data for Redux/history
          // Also includes a sample chart rendered inline in the same bubble.
          handleStreamFrame(
            {
              chunk_type: "stream_end",
              response_type: "stream",
              role: "assistant",
              rai_response: {
                type: "answer",
                markdown: answerTextA,
                components: {
                  charts: [
                    {
                      // Carbon ChartTabularData format: { group, key, value }
                      // Three series: Actual, Forecast, Budget — monthly FY2025
                      // No color override — Carbon default palette applies automatically
                      chart_type: "line",
                      title:
                        "FY2025 Revenue — Actual vs Forecast vs Budget ($M)",
                      x_label: "Month",
                      y_label: "Revenue ($M)",
                      data: [
                        { group: "Actual", key: "Jan", value: 3.25 },
                        { group: "Actual", key: "Feb", value: 3.3 },
                        { group: "Actual", key: "Mar", value: 3.6 },
                        { group: "Actual", key: "Apr", value: 3.45 },
                        { group: "Actual", key: "May", value: 3.5 },
                        { group: "Actual", key: "Jun", value: 3.55 },
                        { group: "Actual", key: "Jul", value: 3.4 },
                        { group: "Actual", key: "Aug", value: 3.48 },
                        { group: "Actual", key: "Sep", value: 3.38 },
                        { group: "Actual", key: "Oct", value: 3.7 },
                        { group: "Actual", key: "Nov", value: 3.85 },
                        { group: "Actual", key: "Dec", value: 4.2 },
                        { group: "Forecast", key: "Jan", value: 3.2 },
                        { group: "Forecast", key: "Feb", value: 3.25 },
                        { group: "Forecast", key: "Mar", value: 3.5 },
                        { group: "Forecast", key: "Apr", value: 3.42 },
                        { group: "Forecast", key: "May", value: 3.48 },
                        { group: "Forecast", key: "Jun", value: 3.52 },
                        { group: "Forecast", key: "Jul", value: 3.45 },
                        { group: "Forecast", key: "Aug", value: 3.52 },
                        { group: "Forecast", key: "Sep", value: 3.55 },
                        { group: "Forecast", key: "Oct", value: 3.65 },
                        { group: "Forecast", key: "Nov", value: 3.78 },
                        { group: "Forecast", key: "Dec", value: 4.0 },
                        { group: "Budget", key: "Jan", value: 3.3 },
                        { group: "Budget", key: "Feb", value: 3.3 },
                        { group: "Budget", key: "Mar", value: 3.45 },
                        { group: "Budget", key: "Apr", value: 3.45 },
                        { group: "Budget", key: "May", value: 3.45 },
                        { group: "Budget", key: "Jun", value: 3.5 },
                        { group: "Budget", key: "Jul", value: 3.5 },
                        { group: "Budget", key: "Aug", value: 3.5 },
                        { group: "Budget", key: "Sep", value: 3.5 },
                        { group: "Budget", key: "Oct", value: 3.6 },
                        { group: "Budget", key: "Nov", value: 3.75 },
                        { group: "Budget", key: "Dec", value: 4.1 },
                      ],
                    },
                  ],
                },
              },
              reasoning: reasoningSteps.map(({ title, content }) =>
                content ? { title, content } : { title },
              ),
            },
            instance,
          );

          console.log("stream test complete (simulated chunk frames + chart)");
        })();

        return;
      }

      // // Type "error" - show error message
      // if (userMessage === "error") {
      //   setLoading(false);

      //   setTimeout(() => {
      //     instance.messaging.addMessage({
      //       output: {
      //         generic: [
      //           {
      //             response_type: "user_defined" as any,
      //             user_defined: {
      //               type: "error",
      //               message:
      //                 "Unable to process your request. Please try again.",
      //               code: "ERR_500",
      //             },
      //           },
      //         ],
      //       },
      //     });
      //     console.log("Added error message");
      //   }, 500);

      //   return;
      // }

      // // Type "clarification" - show static backend-shaped clarification carousel
      // if (userMessage === "clarification") {
      //   setLoading(false);

      //   setTimeout(() => {
      //     instance.messaging.addMessage({
      //       output: {
      //         generic: [
      //           {
      //             response_type: "user_defined" as any,
      //             user_defined: {
      //               type: "card_carousel",
      //               schema_version: "1.0",
      //               session_id: "sess_f47ac10b58cc4372a5670e02b2c3d479",
      //               conversation_id: "conv_f47ac10b58cc4372a5670e02b2c3d479",
      //               user_id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
      //               markdown:
      //                 "I need a few more details before I can run this analysis across all 3 segments you referenced.",
      //               components: {
      //                 clarifications: [
      //                   {
      //                     gallery_id: "seg_0.not_found_context_source",
      //                     title:
      //                       "Which values should I use for: dimension:Industry, dimension:Unified Taxonomy?",
      //                     subtitle: "Segment Entity - Context Source",
      //                     description:
      //                       "Segment 1 | Metric: Cost | Period: 2027-01-01 to 2027-12-31 | Dimensions: Geography=France",
      //                     clarification_type: "single_select",
      //                     clarification_options: {
      //                       "0": {
      //                         source: "page_context",
      //                         values: {
      //                           dimensions: {
      //                             Industry: "Financial Services",
      //                             "Unified Taxonomy": "Finance Transformation",
      //                           },
      //                         },
      //                       },
      //                       "1": {
      //                         source: "default",
      //                         values: {
      //                           dimensions: {
      //                             Industry: "Total Industry",
      //                             "Unified Taxonomy": "IBM",
      //                           },
      //                         },
      //                       },
      //                     },
      //                   },
      //                   {
      //                     gallery_id: "seg_1.not_found_context_source",
      //                     title:
      //                       "Which regions should be included in the comparison?",
      //                     subtitle: "Segment Entity - Context Source",
      //                     description:
      //                       "Segment 2 | Metric: Revenue | Period: 2027-01-01 to 2027-12-31 | Dimensions: Geography=Multiple",
      //                     clarification_type: "multi_select",
      //                     clarification_options: {
      //                       "0": {
      //                         source: "page_context",
      //                         values: {
      //                           dimensions: {
      //                             Geography: "France",
      //                           },
      //                         },
      //                       },
      //                       "1": {
      //                         source: "default",
      //                         values: {
      //                           dimensions: {
      //                             Geography: "Germany",
      //                           },
      //                         },
      //                       },
      //                       "2": {
      //                         source: "default",
      //                         values: {
      //                           dimensions: {
      //                             Geography: "United Kingdom",
      //                           },
      //                         },
      //                       },
      //                     },
      //                   },
      //                   {
      //                     gallery_id: "seg_2.time_period",
      //                     title:
      //                       "Over what time horizon should the comparison run?",
      //                     subtitle: "Segment Entity - Context Source",
      //                     description:
      //                       "Segment 3 | Metric: Headcount | Period: not specified",
      //                     clarification_type: "single_select",
      //                     clarification_options: {
      //                       "0": {
      //                         values: {
      //                           dimensions: {
      //                             Period: "Next 6 months",
      //                           },
      //                         },
      //                       },
      //                       "1": {
      //                         values: {
      //                           dimensions: {
      //                             Period: "Next 8 months",
      //                           },
      //                         },
      //                       },
      //                       "2": {
      //                         values: {
      //                           dimensions: {
      //                             Period: "Next 12 months",
      //                           },
      //                         },
      //                       },
      //                     },
      //                   },
      //                 ],
      //               },
      //             },
      //           },
      //         ],
      //       },
      //     });
      //     console.log("Added clarification carousel");
      //   }, 500);

      //   return;
      // }

      // // Type "carousel" - show card carousel
      // if (userMessage === "carousel") {
      //   setLoading(false);

      //   setTimeout(() => {
      //     instance.messaging.addMessage({
      //       output: {
      //         generic: [
      //           {
      //             response_type: "user_defined" as any,
      //             user_defined: {
      //               type: "card_carousel",
      //             },
      //           },
      //         ],
      //       },
      //     });
      //     console.log("Added card carousel");
      //   }, 500);

      //   return;
      // }

      // // Type "workspace" - show workspace card
      // if (userMessage === "workspace") {
      //   setLoading(false);

      //   setTimeout(() => {
      //     instance.messaging.addMessage({
      //       output: {
      //         generic: [
      //           {
      //             response_type: "user_defined" as any,
      //             user_defined: {
      //               type: "workspace_card",
      //               title: "Revenue Analysis Workspace",
      //               description:
      //                 "View detailed revenue analysis with charts and tables in the workspace panel.",
      //               workspace_id: "revenue-analysis-001",
      //               workspace_type: "chart_data",
      //               additional_data: {
      //                 chartType: "line",
      //                 dataPoints: 100,
      //               },
      //             },
      //           },
      //         ],
      //       },
      //     });
      //     console.log("Added workspace card");
      //   }, 500);

      //   return;
      // }

      // Carousel summary messages are display-only for Carbon rendering.
      // The actual WebSocket send happens in onCarouselSummarySubmit (below)
      // immediately after this sentinel send is fired, so all we do here is
      // suppress Carbon's loading indicator and let the promise stay pending
      // (pendingResolveRef will be set by onCarouselSummarySubmit and resolved
      // when the backend response arrives).
      if (userMessage.startsWith(CAROUSEL_SUMMARY_PREFIX)) {
        // Keep loading indicator alive — onCarouselSummarySubmit will send the
        // real WS message. Carbon's loading counter was already incremented
        // above; leave it as-is so the spinner shows while the backend replies.
        return new Promise<void>((resolve) => {
          pendingResolveRef.current = resolve;
        });
      }

      // History user messages — display-only, skip WebSocket entirely.
      // Carbon renders the right-aligned user bubble; history.label provides
      // the clean text; we just bail out here without touching the socket.
      if (userMessage.startsWith(HISTORY_USER_PREFIX)) {
        instance.updateIsMessageLoadingCounter("decrease");
        return Promise.resolve();
      }

      // This is a real new message — the history-resume static view is over.
      // Fully release the spacer so Carbon's auto-scroll algorithm can manage
      // it freely while the new response is streaming in.
      if (isHistoryResumeRef.current) {
        isHistoryResumeRef.current = false;
        removeShadowSpacerOverride(true);
      }

      // Send to WebSocket for normal messages
      setLoading(true);

      let messageToSend = {
        markdown: request.input.text,
        conversation_id: selectedConv?.conversation_id || null,
      };

      socketService.send(messageToSend);
      console.log("Send message to server UI→Backend:", messageToSend);

      // Return a promise that resolves when the WS bot reply arrives.
      // While pending, Carbon shows its built-in loading indicator.
      return new Promise<void>((resolve) => {
        pendingResolveRef.current = resolve;
      });
    },
    [selectedConv, dispatch, handleStreamFrame],
  );

  // Detect mobile viewport changes
  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 672);
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Base config with dynamic customSendMessage
  const baseConfig = useMemo(
    () => ({
      assistantName: "ask-fin",
      assistantAvatarUrl: headsetUrl,
      messaging: {
        customSendMessage,
        // Show loader immediately — we drive it via updateIsMessageLoadingCounter
        messageLoadingIndicatorTimeoutSecs: 0,
      },
      layout: {
        corners: CornersType.SQUARE,
      },
      header: {
        minimizeButtonIconType: MinimizeButtonIconType.SIDE_PANEL_RIGHT,
      },
      history: {
        isOn: true,
        showMobileMenu: false,
        startClosed: true,
      },
    }),
    [customSendMessage],
  );

  // Handle opening new chat
  const handleOpenNewChat = useCallback(() => {
    if (!chatInstance) return;

    console.log("New Chat clicked - restarting conversation");

    // Clear the selected highlight in the history panel (covers header-menu path)
    clearHistorySelection();

    // Cancel any in-flight history replay callbacks that might call setSelectedConv
    // with the old conversation after this fresh WS is already connected — that
    // would trigger useEffect([selectedConv]) and immediately disconnect the new WS.
    pendingHistoryConvRef.current = null;
    isReplayingRef.current = false;

    // Block the sync effect from replaying stale Redux messages during reset
    isResettingRef.current = true;
    // Reset live-session guard so a fresh WS connection sets it correctly
    isLiveSessionRef.current = false;
    // Clear the replay cache so a subsequent history load is not skipped
    lastReplayedMessagesRef.current = [];
    // Reset history-suppress flags so the fresh WS session receives and
    // displays the default welcome prompt. These are set by loadChat (history
    // resume) and are NOT consumed automatically — without this reset, the
    // welcome message is silently dropped after returning from a history thread.
    suppressWelcomeRef.current = false;
    isHistoryResumeRef.current = false;

    // Clear Redux messages
    dispatch(chatBotActions.resetMessages());
    dispatch(chatBotActions.loadConversations());

    // Clear Carbon chat
    chatInstance.messaging.clearConversation();

    // Disconnect and reconnect WebSocket
    socketService.disconnect();
    setSelectedConv(null);
    setMessagesLoaded(false);
    setLoading(false);

    setTimeout(() => {
      isResettingRef.current = false;
      connectWebSocket();
    }, 0);
  }, [chatInstance, dispatch, setSelectedConv]);

  // Handle clearing chat
  const handleClearChat = useCallback(() => {
    if (!chatInstance) return;

    console.log("Clear Chat clicked");

    // Clear messages immediately in Redux
    dispatch(chatBotActions.resetMessages());

    // Clear conversation on backend if there's a selected conversation
    if (selectedConv?.conversation_id) {
      dispatch(chatBotActions.clearConversationById(selectedConv));
    }

    // Clear Carbon chat
    chatInstance.messaging.clearConversation();

    // Reset local state
    setSelectedConv(null);
    setLoading(false);
    setMessagesLoaded(false);

    // Disconnect and reconnect WebSocket
    socketService.disconnect();

    setTimeout(() => {
      connectWebSocket();
    }, 1000);
  }, [chatInstance, dispatch, selectedConv, setSelectedConv]);

  // Configure header menu options dynamically
  const config = useMemo(() => {
    if (!chatInstance) {
      return baseConfig;
    }

    return {
      ...baseConfig,
      header: {
        ...baseConfig.header,
        menuOptions: [
          {
            text: "New chat",
            handler: handleOpenNewChat,
          },
          {
            text: "View chats",
            handler: () => {
              console.log("View Chats clicked - loading conversations");
              // Flag that the history panel should open once conversations arrive
              pendingHistoryOpenRef.current = true;
              dispatch(chatBotActions.loadConversations());
            },
          },
        ],
      },
    };
  }, [chatInstance, baseConfig, handleOpenNewChat, conversations, dispatch]);

  // Handle loading a chat from history
  const loadChat = useCallback(
    async (event: CustomEvent) => {
      if (!chatInstance) return;

      const conversationId = event.detail.itemId;
      console.log("Loading conversation from history:", conversationId);

      // Find the conversation in the conversations list
      const conversation = conversations?.find(
        (conv: any) => conv.conversation_id === conversationId,
      );

      if (!conversation) {
        console.error("Conversation not found:", conversationId);
        return;
      }

      console.log("Found conversation:", conversation);

      // Disable live-session guard so the sync effect can replay the history
      isLiveSessionRef.current = false;

      // Mark that the next WS "connected" event is for a history resume —
      // the welcome message must be suppressed. Set here (earliest possible
      // point) so the ref is definitely true when the async callback fires,
      // regardless of which code path eventually calls connectWebSocket.
      suppressWelcomeRef.current = true;

      // Clear the stale pending-carousel ref so customSendMessage does not try
      // to removeMessages() on a carousel from the previous live session.
      pendingCarouselIdRef.current = null;

      // Disconnect any live WS before loading history — prevents the backend
      // from streaming the same conversation messages over WS while the Redux
      // replay is also rendering them, which was causing duplicate carousels.
      socketService.disconnect();

      // Clear current conversation and Redux messages
      chatInstance.messaging.clearConversation();
      dispatch(chatBotActions.resetMessages());

      // Zero the bottom spacer immediately so the stale scroll height from
      // the previous live session does not persist while messages are hidden
      // during replay.  setShadowMessagesVisibility(true) will re-apply this
      // rule again once the replay is done, but zeroing it here prevents the
      // blank-space flash that would otherwise appear for the duration of the
      // replay (messages are invisible but the spacer is still large).
      {
        const aiChatEl = document.querySelector("cds-aichat-react");
        const shadowRoot = (aiChatEl as any)?.shadowRoot;
        if (shadowRoot) {
          const spacer = shadowRoot.getElementById(
            "chat-bottom-spacer",
          ) as HTMLElement | null;
          if (spacer) {
            spacer.style.blockSize = "0px";
            spacer.style.minBlockSize = "0px";
            spacer.style.flex = "none";
          }
          const SPACER_STYLE_ID = "cds-history-spacer-zero";
          if (!shadowRoot.getElementById(SPACER_STYLE_ID)) {
            const style = document.createElement("style");
            style.id = SPACER_STYLE_ID;
            style.textContent = `#chat-bottom-spacer { block-size: 0px !important; min-block-size: 0px !important; flex: none !important; }`;
            shadowRoot.appendChild(style);
          }
        }
      }

      // Store the conversation for WS reconnect but do NOT call setSelectedConv
      // yet — that triggers useEffect([selectedConv]) which reconnects the WS
      // immediately. We reconnect only after replay finishes (in revealIfLast).
      pendingHistoryConvRef.current = conversation;

      // Load conversation messages from API (saga expects just the conversation_id string)
      dispatch(
        chatBotActions.loadConversationById(conversation.conversation_id),
      );
    },
    [chatInstance, dispatch, conversations],
  );

  function injectShadowStyles(currentTheme: string) {
    const aiChatEl = document.querySelector("cds-aichat-react");
    const shadowRoot = (aiChatEl as any)?.shadowRoot;
    if (!shadowRoot) return;

    // Reuse the same <style> tag so theme changes update without accumulating nodes
    const STYLE_ID = "cds-avatar-theme-styles";
    let style = shadowRoot.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      shadowRoot.appendChild(style);
    }

    // Dark theme: white circle, icon kept dark (no invert — dark icon on white bg)
    // Light theme: blue circle, icon inverted to white (white icon on blue bg)
    const avatarBg = currentTheme === "dark" ? "#fff" : "#0f62fe";
    const avatarFilter =
      currentTheme === "dark" ? "brightness(0)" : "brightness(0) invert(1)";

    style.textContent = `
      /* ── User avatar: hidden ── */
      .cds-aichat--message--request .cds-aichat--message__avatar { display: none !important; }

      /* ── Bot avatar: themed circle ── */
      .cds-aichat--message__avatar { background-color: ${avatarBg}; border-radius: 50%; padding: 4px; width: 24px; height: 24px; }
      .cds-aichat--message__avatar img { filter: ${avatarFilter}; block-size: 19px !important; inline-size: 19px !important; }

      /* ── User message bubble: grey background, right-aligned ── */
      .cds-aichat--message--request .cds-aichat--message__content { background-color: #e0e0e0; border-radius: 12px 12px 0 12px; color: #161616; }

      /* ── Bot message bubble: light blue background, left-aligned ── */
      .cds-aichat--message--response .cds-aichat--message__content { background-color: #edf5ff; border-radius: 12px 12px 12px 0; color: #161616; }
    `;
  }

  // Re-inject styles whenever the theme changes (shadow DOM is already mounted)
  useEffect(() => {
    injectShadowStyles(theme);
  }, [theme]);

  const customFeedbackSubmit = (event: any) => {
    if (event?.interactionType == "submitted") {
      const messageItem = event?.message;
      const isPositive = event?.isPositive; // true for positive feedback, false for negative

      const feedbackData = {
        isPositive: isPositive,
        categories: event?.categories || [],
        comment: event?.text || "",
        timestamp: new Date().toISOString(),
      };

      // Get historyTimestamp from the event's messageItem
      const historyTimestamp = messageItem?.history?.timestamp;

      console.log("Feedback submitted:", { ...feedbackData, historyTimestamp });
    }
  };

  function onBeforeRender(instance: ChatInstance) {
    // Store instance globally
    globalChatInstance = instance;
    setChatInstance(instance);

    // Inject CSS into the shadow DOM on initial mount
    setTimeout(() => injectShadowStyles(theme), 0);

    // Notify parent component
    if (onInstanceReady) {
      onInstanceReady(instance);
    }

    instance.on({
      type: BusEventType.FEEDBACK,
      handler: customFeedbackSubmit,
    });

    const initialState = instance.getState();
    setActiveResponseId(initialState.activeResponseId ?? null);

    instance.on({
      type: BusEventType.STATE_CHANGE,
      handler: (event: any) => {
        if (
          event.previousState?.activeResponseId !==
          event.newState?.activeResponseId
        ) {
          setActiveResponseId(event.newState.activeResponseId ?? null);
        }

        // Detect when chat window closes
        if (
          event.previousState?.viewState?.mainWindow === true &&
          event.newState?.viewState?.mainWindow === false
        ) {
          closeChat();
        }
      },
    });

    // Workspace event handlers
    instance.on({
      type: BusEventType.WORKSPACE_PRE_OPEN,
      handler: (event: any) => {
        // Carbon fires WORKSPACE_PRE_OPEN with data in event.data (not event.detail)
        const eventData = event.data ?? event.detail ?? {};
        console.log(
          "Workspace pre-open event:",
          event,
          "resolved data:",
          eventData,
        );
        setWorkspaceAnimating(true);
        setWorkspaceData({
          type: eventData.additionalData?.type || "default",
          workspaceId: eventData.workspaceId,
          additionalData: eventData.additionalData,
        });
      },
    });

    instance.on({
      type: BusEventType.WORKSPACE_OPEN,
      handler: (event: any) => {
        console.log("Workspace open event:", event);
        setWorkspaceExpanded(true);
        setWorkspaceAnimating(false);
      },
    });

    instance.on({
      type: BusEventType.WORKSPACE_PRE_CLOSE,
      handler: () => {
        console.log("Workspace pre-close event");
        setWorkspaceAnimating(true);
      },
    });

    instance.on({
      type: BusEventType.WORKSPACE_CLOSE,
      handler: () => {
        console.log("Workspace close event");
        setWorkspaceExpanded(false);
        setWorkspaceAnimating(false);
        setWorkspaceData({ type: null });
      },
    });
  }

  const onCarouselSubmitted = useCallback(() => {
    pendingCarouselIdRef.current = null;
  }, []);

  // Called by CardCarousel after the user submits selections.
  // 1. Fires customSendMessage with the sentinel prefix so Carbon renders the
  //    Q&A summary as a right-aligned "You HH:MM" user bubble.
  // 2. Sends the full structured payload to the backend via WebSocket so the
  //    backend can process the clarification selections and return a response.
  const onCarouselSummarySubmit = useCallback(
    (summaryText: string, payload: any, instance: ChatInstance) => {
      // Display the Q&A summary as a user bubble (sentinel skips WS in customSendMessage,
      // but customSendMessage will keep the loading promise pending for us to resolve
      // once the real WS response arrives).
      instance.send({
        input: { text: `${CAROUSEL_SUMMARY_PREFIX}${summaryText}` },
        history: { label: summaryText },
      } as any);

      // Send the structured clarification response to the backend via WebSocket.
      // The payload from CardCarousel already contains schema_version, session_id,
      // conversation_id, user_id, markdown (Q&A summary), components.clarifications.
      // Patch in the live conversation_id in case the carousel was built before
      // the WS session assigned one.
      const wsPayload = {
        type: "resume",
        turn_id: currentTurnIdRef.current,
        data: {
          ...payload,
          conversation_id:
            selectedConv?.conversation_id || payload.conversation_id || null,
        },
      };

      console.log(
        "Send message to server UI→Backend (clarification submit):",
        wsPayload,
      );
      socketService.send(wsPayload);
      setLoading(true);
    },
    [selectedConv],
  );

  const renderUserDefinedResponse = useMemo(
    () =>
      renderUserDefinedResponseFactory(
        activeResponseId,
        onCarouselSubmitted,
        onCarouselSummarySubmit,
      ),
    [activeResponseId, onCarouselSubmitted, onCarouselSummarySubmit],
  );

  // Render custom history panel and workspace panel
  const renderWriteableElements = useMemo(() => {
    if (!chatInstance) return {};

    let workspacePanelElement = null;
    if (workspaceData.type) {
      workspacePanelElement = (
        <WorkspaceExample
          instance={chatInstance}
          workspaceId={workspaceData.workspaceId}
          additionalData={workspaceData.additionalData}
          onMaximizeToggle={onWorkspaceMaximizeToggle}
        />
      );
    }

    return {
      historyPanelElement: (
        <ChatHistoryExample
          instance={chatInstance}
          conversations={conversations ?? []}
          loadChat={loadChat}
          onNewChat={handleOpenNewChat}
          selectedConvId={selectedConv?.conversation_id ?? null}
        />
      ),
      workspacePanelElement,
    };
  }, [
    chatInstance,
    conversations,
    handleOpenNewChat,
    loadChat,
    workspaceData,
    selectedConv,
    onWorkspaceMaximizeToggle,
  ]);

  return (
    <div style={{ position: "relative", width: "100%", height: "100%" }}>
      {isHistoryReplaying && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 10,
            background: "var(--cds-background, #161616)",
          }}
        >
          <Loading description="Loading conversation…" withOverlay={false} />
        </div>
      )}
      <ChatCustomElement
        className="chat-custom-element-sidebar"
        {...config}
        onBeforeRender={onBeforeRender}
        renderUserDefinedResponse={renderUserDefinedResponse}
        renderWriteableElements={renderWriteableElements}
      />
    </div>
  );
}

export default ChatBotCarbon;

// Made with Bob
