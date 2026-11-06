import { Tag, TextArea, TextInput, Tooltip } from "@carbon/react";
import { Help } from "@carbon/icons-react";
import "./ReviewApply.scss";

// ── Types ─────────────────────────────────────────────────────────────────────

interface DimensionTag {
  label: string;
  /** Carbon Tag type — controls background colour */
  type: "blue" | "teal" | "purple" | "green" | "magenta" | "cyan" | "gray";
}

interface ReviewApplyProps {
  /** Selected metric name, e.g. "Expense" */
  metric?: string;
  /** Dimension grain chips to display */
  dimensionTags?: DimensionTag[];
  /** Period range label, e.g. "FY26 M5 – FY26 M8" */
  period?: string;
  /** Adjustment label, e.g. "10% (≈ 100,000.00 USD)" */
  adjustment?: string;
  /** Metric propagation description */
  metricPropagation?: string;
  /** Dimension propagation description */
  dimensionPropagation?: string;
  /**
   * Controlled adjustment name — lifted to the parent so Apply Adjustments
   * validation (FOR-045) can enforce non-empty and per-grain uniqueness rules,
   * and so the value survives the payload build for Save/Apply.
   */
  adjustmentName?: string;
  onAdjustmentNameChange?: (name: string) => void;
  /**
   * Controlled reason — lifted to the parent so FOR-045 can flag an empty
   * Reason as a blocking validation error.
   */
  reason?: string;
  onReasonChange?: (reason: string) => void;
}

const MAX_REASON_LENGTH = 100;

// ── Component ─────────────────────────────────────────────────────────────────

const ReviewApply = ({
  metric             = "—",
  dimensionTags      = [],
  period             = "—",
  adjustment         = "—",
  metricPropagation  = "—",
  dimensionPropagation = "—",
  adjustmentName    = "",
  onAdjustmentNameChange,
  reason            = "",
  onReasonChange,
}: ReviewApplyProps) => {

  return (
    <div className="ra-root">
      {/* ── Section heading ── */}
      <div className="ra-heading-row">
        <h4 className="ra-heading">Adjustment Summary</h4>
        <Tooltip
          align="bottom"
          label="A summary of all the adjustments you are about to apply. Review carefully before confirming."
        >
          <button type="button" className="ra-help-btn" aria-label="Adjustment summary help">
            <Help size={16} />
          </button>
        </Tooltip>
      </div>

      {/* ── Single summary row (6 columns) ── */}
      <div className="ra-summary-grid">
        {/* Metric */}
        <div className="ra-summary-cell">
          <p className="ra-summary-label">Metric</p>
          <p className="ra-summary-value">{metric}</p>
        </div>

        {/* Dimension grain */}
        <div className="ra-summary-cell">
          <p className="ra-summary-label">Dimension grain</p>
          <div className="ra-tags">
            {dimensionTags.length > 0 ? (
              dimensionTags.map((tag) => (
                <Tag key={tag.label} type={tag.type} size="md">
                  {tag.label}
                </Tag>
              ))
            ) : (
              <p className="ra-summary-value">—</p>
            )}
          </div>
        </div>

        {/* Period */}
        <div className="ra-summary-cell">
          <p className="ra-summary-label">Period</p>
          <p className="ra-summary-value">{period}</p>
        </div>

        {/* Adjustment */}
        <div className="ra-summary-cell">
          <p className="ra-summary-label">Adjustment</p>
          <p className="ra-summary-value">{adjustment}</p>
        </div>

        {/* Metric propagation */}
        <div className="ra-summary-cell">
          <p className="ra-summary-label">Metric propagation</p>
          <p className="ra-summary-value">{metricPropagation}</p>
        </div>

        {/* Dimension propagation */}
        <div className="ra-summary-cell">
          <p className="ra-summary-label">Dimension propagation</p>
          <p className="ra-summary-value">{dimensionPropagation}</p>
        </div>
      </div>

      {/* ── Adjustment Name ── */}
      <div className="ra-name-block">
        <TextInput
          id="ra-adjustment-name"
          labelText="Adjustment Name"
          placeholder=""
          value={adjustmentName}
          onChange={(e) => onAdjustmentNameChange?.(e.target.value)}
          className="ra-name-input"
        />
      </div>

      {/* ── Reason for adjustment ── */}
      <div className="ra-reason-block">
        <div className="ra-reason-header">
          <label className="ra-summary-label" htmlFor="ra-reason-textarea">
            Reason for adjustment
          </label>
          <span className="ra-char-counter">
            {reason.length}/{MAX_REASON_LENGTH}
          </span>
        </div>
        <TextArea
          id="ra-reason-textarea"
          labelText=""
          hideLabel
          placeholder=""
          value={reason}
          rows={4}
          onChange={(e) => {
            if (e.target.value.length <= MAX_REASON_LENGTH) {
              onReasonChange?.(e.target.value);
            }
          }}
          className="ra-textarea"
        />
      </div>
    </div>
  );
};

export default ReviewApply;
