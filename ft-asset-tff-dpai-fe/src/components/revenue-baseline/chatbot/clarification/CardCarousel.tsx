import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "@carbon/icons-react";
import { Button, Checkbox, RadioButton } from "@carbon/react";
import type { ChatInstance } from "@carbon/ai-chat";
import "./CardCarousel.scss";

type ClarificationType = "single_select" | "multi_select";

interface ClarificationOptionValue {
  source?: string;
  values: Record<string, unknown>;
}

interface ClarificationOption {
  id: string;
  optionKey: string;
  source?: string;
  values: Record<string, unknown>;
  label: string;
}

interface ClarificationCard {
  gallery_id: string;
  title: string;
  subtitle: string;
  description: string;
  clarification_type: ClarificationType;
  clarification_options: Record<string, ClarificationOptionValue>;
}

interface ClarificationResponseItem {
  gallery_id: string;
  clarification_response: Record<string, ClarificationOptionValue>;
}

interface RequestFromUserPayload {
  schema_version: string;
  session_id: string;
  conversation_id: string;
  user_id: string;
  markdown: string;
  components: {
    clarifications: ClarificationResponseItem[];
  };
  files: unknown[];
}

interface CardCarouselData {
  schema_version?: string;
  session_id?: string;
  conversation_id?: string;
  user_id?: string;
  markdown?: string;
  components?: {
    clarifications?: ClarificationCard[];
  };
}

interface CardCarouselProps {
  data?: CardCarouselData;
  messageId?: string;
  onSubmitted?: () => void;
  onSummarySubmit?: (summaryText: string, payload: RequestFromUserPayload) => void;
  isLatestMessage?: boolean;
  activeResponseId?: string | null;
  latestResponseId?: string | null;
  instance?: ChatInstance;
}

const fallbackClarificationData: CardCarouselData = {
  schema_version: "1.0",
  session_id: "sess_f47ac10b58cc4372a5670e02b2c3d479",
  conversation_id: "conv_f47ac10b58cc4372a5670e02b2c3d479",
  user_id: "f47ac10b-58cc-4372-a567-0e02b2c3d479",
  markdown:
    "I need a few more details before I can run this analysis across all 3 segments you referenced.",
  components: {
    clarifications: [
      {
        gallery_id: "seg_0.not_found_context_source",
        title:
          "Which values should I use for: dimension:Industry, dimension:Unified Taxonomy?",
        subtitle: "Segment Entity - Context Source",
        description:
          "Segment 1 | Metric: Cost | Period: 2027-01-01 to 2027-12-31 | Dimensions: Geography=France",
        clarification_type: "single_select",
        clarification_options: {
          "0": {
            source: "page_context",
            values: {
              dimensions: {
                Industry: "Financial Services",
                "Unified Taxonomy": "Finance Transformation",
              },
            },
          },
          "1": {
            source: "default",
            values: {
              dimensions: {
                Industry: "Total Industry",
                "Unified Taxonomy": "IBM",
              },
            },
          },
        },
      },
      {
        gallery_id: "seg_1.not_found_context_source",
        title: "Which regions should be included in the comparison?",
        subtitle: "Segment Entity - Context Source",
        description:
          "Segment 2 | Metric: Revenue | Period: 2027-01-01 to 2027-12-31 | Dimensions: Geography=Multiple",
        clarification_type: "multi_select",
        clarification_options: {
          "0": {
            source: "page_context",
            values: {
              dimensions: {
                Geography: "France",
              },
            },
          },
          "1": {
            source: "default",
            values: {
              dimensions: {
                Geography: "Germany",
              },
            },
          },
          "2": {
            source: "default",
            values: {
              dimensions: {
                Geography: "United Kingdom",
              },
            },
          },
        },
      },
      {
        gallery_id: "seg_2.time_period",
        title: "Over what time horizon should the comparison run?",
        subtitle: "Segment Entity - Context Source",
        description: "Segment 3 | Metric: Headcount | Period: not specified",
        clarification_type: "single_select",
        clarification_options: {
          "0": {
            values: {
              dimensions: {
                Period: "Next 6 months",
              },
            },
          },
          "1": {
            values: {
              dimensions: {
                Period: "Next 8 months",
              },
            },
          },
          "2": {
            values: {
              dimensions: {
                Period: "Next 12 months",
              },
            },
          },
        },
      },
    ],
  },
};

const formatValuesLabel = (values: Record<string, unknown>) => {
  const dimensions = values.dimensions;

  if (
    dimensions &&
    typeof dimensions === "object" &&
    !Array.isArray(dimensions)
  ) {
    return Object.entries(dimensions as Record<string, unknown>)
      .map(([key, value]) => `${key}: ${String(value)}`)
      .join(" • ");
  }

  return JSON.stringify(values);
};

const buildResumeMarkdown = (
  clarifications: ClarificationCard[],
  selections: Record<string, string[]>,
  optionMap: Record<string, ClarificationOption[]>,
) =>
  clarifications
    .map((clarification) => {
      const selectedKeys = selections[clarification.gallery_id] || [];
      const selectedOptions = optionMap[clarification.gallery_id].filter(
        (option) => selectedKeys.includes(option.optionKey),
      );

      const answerText =
        selectedOptions.length > 0
          ? selectedOptions.map((option) => option.label).join(" ; ")
          : "No option selected";

      return `Q: ${clarification.title}\nA: ${answerText}`;
    })
    .join("\n\n");

const CardCarousel: React.FC<CardCarouselProps> = ({ data, instance, messageId, onSubmitted, onSummarySubmit }) => {
  const clarificationData = data?.components?.clarifications?.length
    ? data
    : fallbackClarificationData;

  const clarifications = clarificationData.components?.clarifications || [];
  const totalPages = clarifications.length;

  const [currentPage, setCurrentPage] = useState(1);
  const [submitted, setSubmitted] = useState(false);
  const [submittedPayload, setSubmittedPayload] =
    useState<RequestFromUserPayload | null>(null);
  const [selectedOptionsByGallery, setSelectedOptionsByGallery] = useState<
    Record<string, string[]>
  >({});

  // Reset all state whenever a new carousel is issued (messageId is unique per send)
  const prevMessageIdRef = useRef<string | undefined>(messageId);
  useEffect(() => {
    if (messageId && prevMessageIdRef.current !== messageId) {
      prevMessageIdRef.current = messageId;
      setCurrentPage(1);
      setSubmitted(false);
      setSubmittedPayload(null);
      setSelectedOptionsByGallery({});
    }
  }, [messageId]);

  const optionMap = useMemo(
    () =>
      clarifications.reduce<Record<string, ClarificationOption[]>>(
        (accumulator, clarification) => {
          accumulator[clarification.gallery_id] = Object.entries(
            clarification.clarification_options,
          ).map(([optionKey, optionValue]) => ({
            id: `${clarification.gallery_id}-${optionKey}`,
            optionKey,
            source: optionValue.source,
            values: optionValue.values,
            label: formatValuesLabel(optionValue.values),
          }));

          return accumulator;
        },
        {},
      ),
    [clarifications],
  );

  const currentClarification = clarifications[currentPage - 1];
  const currentOptions = currentClarification
    ? optionMap[currentClarification.gallery_id] || []
    : [];

  const currentSelections = currentClarification
    ? selectedOptionsByGallery[currentClarification.gallery_id] || []
    : [];

  const handleNext = () => {
    if (currentPage < totalPages) {
      setCurrentPage((previousPage) => previousPage + 1);
    }
  };

  const handlePrev = () => {
    if (currentPage > 1) {
      setCurrentPage((previousPage) => previousPage - 1);
    }
  };

  const handleSingleChange = (value: string | number | undefined) => {
    if (!currentClarification || value === undefined) {
      return;
    }

    setSelectedOptionsByGallery((previousSelections) => ({
      ...previousSelections,
      [currentClarification.gallery_id]: [String(value)],
    }));
  };

  const handleMultiChange = (checked: boolean, optionKey: string) => {
    if (!currentClarification) {
      return;
    }

    setSelectedOptionsByGallery((previousSelections) => {
      const existingSelections =
        previousSelections[currentClarification.gallery_id] || [];

      return {
        ...previousSelections,
        [currentClarification.gallery_id]: checked
          ? [...existingSelections, optionKey]
          : existingSelections.filter(
              (selectedKey) => selectedKey !== optionKey,
            ),
      };
    });
  };

  const isCurrentCardAnswered =
    currentClarification?.clarification_type === "single_select"
      ? currentSelections.length === 1
      : currentSelections.length > 0;

  const handleSkip = () => {
    if (!currentClarification) {
      return;
    }

    setSelectedOptionsByGallery((previousSelections) => ({
      ...previousSelections,
      [currentClarification.gallery_id]: [],
    }));

    if (currentPage < totalPages) {
      setCurrentPage((previousPage) => previousPage + 1);
    }
  };

  const handleSubmit = () => {
    const clarificationResponses = clarifications.map((clarification) => {
      const selectedKeys =
        selectedOptionsByGallery[clarification.gallery_id] || [];
      const selectedResponse = selectedKeys.reduce<
        Record<string, ClarificationOptionValue>
      >((accumulator, optionKey) => {
        const optionValue = clarification.clarification_options[optionKey];

        if (optionValue) {
          accumulator[optionKey] = optionValue;
        }

        return accumulator;
      }, {});

      return {
        gallery_id: clarification.gallery_id,
        clarification_response: selectedResponse,
      };
    });

    const payload: RequestFromUserPayload = {
      schema_version: clarificationData.schema_version || "1.0",
      session_id:
        clarificationData.session_id ||
        fallbackClarificationData.session_id ||
        "",
      conversation_id:
        clarificationData.conversation_id ||
        fallbackClarificationData.conversation_id ||
        "",
      user_id:
        clarificationData.user_id || fallbackClarificationData.user_id || "",
      markdown: buildResumeMarkdown(
        clarifications,
        selectedOptionsByGallery,
        optionMap,
      ),
      components: {
        clarifications: clarificationResponses,
      },
      files: [],
    };

    setSubmittedPayload(payload);
    setSubmitted(true);
    // Signal ChatBotCarbon that this carousel is no longer pending —
    // so a subsequent new message won't remove the submitted summary
    onSubmitted?.();

    // Build Q&A summary text from all selections
    const summaryText = clarifications
      .map((c) => {
        const keys = selectedOptionsByGallery[c.gallery_id] || [];
        const labels = (optionMap[c.gallery_id] || [])
          .filter((o) => keys.includes(o.optionKey))
          .map((o) => o.label);
        return `Q: ${c.title}\nA: ${labels.length > 0 ? labels.join(" ; ") : "No option selected"}`;
      })
      .join("\n\n");

    // Fire via ChatBotCarbon's customSendMessage — that path always renders
    // the text as a right-aligned "You HH:MM" user bubble.
    // Also pass the full structured payload so ChatBotCarbon can forward it
    // to the backend via WebSocket.
    onSummarySubmit?.(summaryText, payload);
  };

  if (!currentClarification) {
    return null;
  }

  // After submit the carousel hides itself. The Q&A summary is displayed
  // as its own right-aligned "You HH:MM" user bubble via onSummarySubmit.
  if (submitted) {
    return null;
  }

  return (
    <div className="card-carousel-container">
      {/* Top navigation row */}
      <div className="carousel-nav-row">
        <div className="carousel-nav-controls">
          <button
            className="carousel-nav-btn"
            onClick={handlePrev}
            disabled={currentPage === 1}
            aria-label="Previous clarification card"
            type="button"
          >
            <ChevronLeft size={20} />
          </button>
          <span className="carousel-page-indicator">
            {currentPage}/{totalPages}
          </span>
          <button
            className="carousel-nav-btn"
            onClick={handleNext}
            disabled={currentPage === totalPages}
            aria-label="Next clarification card"
            type="button"
          >
            <ChevronRight size={20} />
          </button>
        </div>
        <div className="carousel-action-controls">
          {currentPage < totalPages && (
            <Button
              kind="ghost"
              size="sm"
              onClick={handleSkip}
              type="button"
              className="carousel-skip-btn"
            >
              Skip
            </Button>
          )}
          {currentPage === totalPages && (
            <Button
              kind="ghost"
              size="sm"
              onClick={handleSubmit}
              type="button"
              className="carousel-skip-btn"
            >
              Submit
            </Button>
          )}
        </div>
      </div>

      {/* Question section */}
      <div className="carousel-question-section">
        <h3 className="carousel-title">{currentClarification.title}</h3>
        {currentClarification.subtitle && (
          <p className="carousel-subtitle">{currentClarification.subtitle}</p>
        )}
        {currentClarification.description && (
          <p className="carousel-subtitle">
            {currentClarification.description}
          </p>
        )}
      </div>

      {/* Options section */}
      <div className="carousel-body">
        <div className="carousel-card-panel">
          {currentClarification.clarification_type === "single_select" ? (
            <fieldset
              className="carousel-radio-group"
              name={`clarification-group-${currentClarification.gallery_id}-${messageId}`}
            >
              {currentOptions.map((option) => (
                <div key={option.id} className="carousel-option-card">
                  <RadioButton
                    labelText={option.label}
                    value={option.optionKey}
                    id={`${option.id}-${messageId}`}
                    name={`clarification-group-${currentClarification.gallery_id}-${messageId}`}
                    checked={currentSelections[0] === option.optionKey}
                    onChange={() => handleSingleChange(option.optionKey)}
                  />
                </div>
              ))}
            </fieldset>
          ) : (
            <div className="carousel-checkboxes">
              {currentOptions.map((option) => (
                <div key={option.id} className="carousel-option-card">
                  <Checkbox
                    labelText={option.label}
                    id={`${option.id}-${messageId}`}
                    checked={currentSelections.includes(option.optionKey)}
                    onChange={(event) =>
                      handleMultiChange(
                        (event.target as HTMLInputElement).checked,
                        option.optionKey,
                      )
                    }
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

    </div>
  );
};

export default CardCarousel;

// Made with Bob
