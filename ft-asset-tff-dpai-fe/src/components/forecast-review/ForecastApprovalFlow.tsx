import { Button, Table, TableBody, TableCell, TableRow } from "@carbon/react";
import { CheckmarkFilled, Warning } from "@carbon/icons-react";
import type {
  AvailableMetric,
  ApprovalStateType,
} from "../../types/globalTypes";
import ConfirmModal from "../modals/ConfirmModal";
import TimedToast from "../shared/TimedToast";
import { useForecastApproval } from "../../hooks/useForecastApproval";
import { formatNumber } from "../../Utilities/formatNumbers";

interface SelectedDimensionFilter {
  dim_id: number | null;
  dim_level_id: number;
}

interface ForecastApprovalFlowProps {
  approvalState: ApprovalStateType | null;
  selectedDimensions: SelectedDimensionFilter[];
  frequency: number | null | undefined;
  selectedMetric: AvailableMetric | null;
}

/**
 * Self-contained approval flow:
 *  - "Approve Forecast" button + status labels
 *  - Warning confirmation modal (force-approve path)
 *  - Timed undo toast after a successful approval
 */
const ForecastApprovalFlow = ({
  approvalState,
  selectedDimensions,
  frequency,
  selectedMetric,
}: ForecastApprovalFlowProps) => {
  const {
    showConfirmModal,
    showTimedToast,
    forecastApprovalDetails,
    approveForecast,
    undoForecastApproval,
    handleTimedToastClose,
    clearApprovalDetails,
  } = useForecastApproval({ selectedDimensions, frequency, selectedMetric });

  return (
    <>
      {/* Approve Forecast button + sub-labels */}
      <div className="button-with-label">
        <Button
          onClick={approveForecast}
          disabled={approvalState ? !approvalState.can_approve : true}
          size="md"
        >
          Approve Forecast
        </Button>
        {approvalState?.can_approve && (
          <span className="button-sub-label warning">
            <Warning size={16} /> Forecast Not Approved
          </span>
        )}
        {approvalState?.last_approval_timestamp && (
          <span className="button-sub-label success">
            <CheckmarkFilled size={16} /> Approved:{" "}
            {new Date(
              approvalState.last_approval_timestamp,
            ).toLocaleDateString()}
          </span>
        )}
      </div>

      {/* Warning / force-approve confirmation modal */}
      {showConfirmModal && (
        <ConfirmModal
          onRequestClose={clearApprovalDetails}
          onRequestSubmit={approveForecast}
          modalHeading="Approve Forecast ?"
          primaryButtonText="Yes"
          secondaryButtonText="No"
        >
          {forecastApprovalDetails?.message}

          <Table size="md" className="approval-summary-table">
            <TableBody>
              <TableRow>
                <TableCell>Pending for Review</TableCell>
                <TableCell>
                  {formatNumber(forecastApprovalDetails?.to_review)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Review in Progress</TableCell>
                <TableCell>
                  {formatNumber(forecastApprovalDetails?.review_in_progress)}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Already Approved</TableCell>
                <TableCell>
                  {formatNumber(forecastApprovalDetails?.approved)}
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </ConfirmModal>
      )}

      {/* Timed undo toast */}
      {showTimedToast && (
        <TimedToast
          timeInSeconds={forecastApprovalDetails?.undo_window_seconds || 30}
          title="Forecast approval has been scheduled successfully"
          subtitle=""
          kind="success"
          showUndo={true}
          onUndo={undoForecastApproval}
          onClose={handleTimedToastClose}
        />
      )}
    </>
  );
};

export default ForecastApprovalFlow;
