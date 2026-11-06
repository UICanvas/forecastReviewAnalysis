import { Modal } from "@carbon/react";
import "./ResetModal.scss";

export interface ResetModalProps {
  /** Controls whether the modal is rendered */
  open: boolean;
  /** Modal heading – defaults to "Reset metric propagation?" */
  heading?: string;
  /** Body text describing what the reset action does */
  description?: string;
  /** Label for the danger (confirm) button – defaults to "Reset" */
  primaryButtonText?: string;
  /** Label for the cancel button – defaults to "Cancel" */
  secondaryButtonText?: string;
  /** Called when the user confirms the reset */
  onRequestSubmit: () => void;
  /** Called when the user cancels (Cancel button or close icon) */
  onRequestClose: () => void;
}

const DEFAULT_HEADING = "Reset metric propagation?";
const DEFAULT_DESCRIPTION =
  "Propagation percentages return to the AI-suggested distribution based on the current expense split. The period, adjustment value, and dimension propagation are not affected.";

/**
 * ResetModal
 *
 * A reusable Carbon danger modal for reset confirmations throughout the
 * application.  Matches the Figma design:
 *   - Dark (#262626) background
 *   - "Cancel" secondary button (grey #6F6F6F)
 *   - "Reset" danger-primary button (red #DA1E28)
 *   - Close (×) icon in the top-right corner
 *   - IBM Plex Sans heading-03 title, body-01 description
 *
 * Usage:
 * ```tsx
 * <ResetModal
 *   open={showResetModal}
 *   onRequestSubmit={handleReset}
 *   onRequestClose={() => setShowResetModal(false)}
 * />
 * ```
 *
 * Custom text:
 * ```tsx
 * <ResetModal
 *   open={showResetModal}
 *   heading="Reset period and amount?"
 *   description="All period values will be restored to their initial state."
 *   primaryButtonText="Reset"
 *   secondaryButtonText="Cancel"
 *   onRequestSubmit={handleReset}
 *   onRequestClose={() => setShowResetModal(false)}
 * />
 * ```
 */
const ResetModal = ({
  open,
  heading = DEFAULT_HEADING,
  description = DEFAULT_DESCRIPTION,
  primaryButtonText = "Reset",
  secondaryButtonText = "Cancel",
  onRequestSubmit,
  onRequestClose,
}: ResetModalProps) => {
  return (
    <Modal
      className="reset-modal"
      open={open}
      danger
      modalHeading={heading}
      primaryButtonText={primaryButtonText}
      secondaryButtonText={secondaryButtonText}
      onRequestSubmit={onRequestSubmit}
      onRequestClose={onRequestClose}
      onSecondarySubmit={onRequestClose}
    >
      <p className="reset-modal__description">{description}</p>
    </Modal>
  );
};

export default ResetModal;
