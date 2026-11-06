import { Information } from "@carbon/icons-react";
import { Tooltip } from "@carbon/react";
import "./AutoBalanceTooltip.scss";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AutoBalanceTooltipProps {
  /**
   * Alignment of the tooltip popover relative to the trigger icon.
   * Mirrors the Carbon Tooltip `align` prop.
   * Defaults to "right".
   */
  align?: React.ComponentProps<typeof Tooltip>["align"];
  /**
   * Override the tooltip message text.
   * Defaults to the full metric-hierarchy auto-balance description.
   */
  message?: string;
  /** Additional className applied to the wrapping span. */
  className?: string;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/** Tooltip message for the Metric Hierarchy Propagation screen. */
export const AUTO_BALANCE_MESSAGE_METRIC =
  "Auto-balance values across the selected metric hierarchy levels. " +
  "Edit any amount or percentage, and the remaining metrics will automatically " +
  "rebalance to keep the total percentage at 100%. The corresponding amounts are " +
  "adjusted proportionally so the total distribution value remains consistent.";

/** Tooltip message for the Period and Amount screen. */
export const AUTO_BALANCE_MESSAGE_PERIOD =
  "Auto-balance values across the selected dimension grains. " +
  "Edit any amount or percentage, and the remaining metrics will automatically " +
  "rebalance to keep the total percentage at 100%. The corresponding amounts are " +
  "adjusted proportionally so the total distribution value remains consistent.";

// ─── Component ────────────────────────────────────────────────────────────────

/**
 * Reusable info tooltip for the Auto-balance feature.
 * Drop it next to any "Auto-balance" label throughout the app.
 *
 * ```tsx
 * // Metric hierarchy (default message):
 * <AutoBalanceTooltip />
 *
 * // Other contexts (custom short message):
 * <AutoBalanceTooltip message="Auto-balance remaining amount across selected dimension grains." />
 * ```
 */
const AutoBalanceTooltip = ({
  align = "right",
  message = AUTO_BALANCE_MESSAGE_METRIC,
  className,
}: AutoBalanceTooltipProps) => (
  <span className={`auto-balance-tooltip${className ? ` ${className}` : ""}`}>
    <Tooltip align={align} label={message}>
      <button
        type="button"
        className="cds--tooltip__trigger"
        aria-label="Auto-balance information"
      >
        <Information size={16} />
      </button>
    </Tooltip>
  </span>
);

export default AutoBalanceTooltip;
