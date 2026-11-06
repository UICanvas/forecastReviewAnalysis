import { useEffect, useRef, useState } from "react";
import { useDispatch, useSelector } from "react-redux";
import { forecastInsightsActions } from "../features/forecastInsightsSlice";
import type {
  AvailableMetric,
  ForecastApprovalDetails,
  StateType,
} from "../types/globalTypes";

interface SelectedDimensionFilter {
  dim_id: number | null;
  dim_level_id: number;
}

interface UseForecastApprovalOptions {
  selectedDimensions: SelectedDimensionFilter[];
  frequency: number | null | undefined;
  selectedMetric: AvailableMetric | null;
}

export interface UseForecastApprovalReturn {
  showConfirmModal: boolean;
  showTimedToast: boolean;
  forecastApprovalDetails: ForecastApprovalDetails | null;
  approveForecast: () => void;
  undoForecastApproval: () => void;
  handleTimedToastClose: () => void;
  clearApprovalDetails: () => void;
}

/**
 * Encapsulates all forecast approval logic:
 *  - modal visibility (ConfirmModal)
 *  - timed-toast visibility (TimedToast)
 *  - approve / undo / clear handlers
 *  - post-undo-window summary refresh timeout
 */
export function useForecastApproval({
  selectedDimensions,
  frequency,
  selectedMetric,
}: UseForecastApprovalOptions): UseForecastApprovalReturn {
  const dispatch = useDispatch();
  const user = useSelector((state: StateType) => state.main.user);
  const forecastApprovalDetails = useSelector(
    (state: StateType) => state.forecastInsights.forecastApprovalDetails,
  );

  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showTimedToast, setShowTimedToast] = useState(false);

  // Persists across renders without triggering re-renders
  const summaryUpdateTimeoutRef = useRef<number | null>(null);

  // React to incoming approval details from the store
  useEffect(() => {
    if (forecastApprovalDetails?.status === "warning") {
      setShowConfirmModal(true);
    }

    if (forecastApprovalDetails?.undo_window_seconds) {
      setShowConfirmModal(false);
      setShowTimedToast(true);

      if (!summaryUpdateTimeoutRef.current) {
        summaryUpdateTimeoutRef.current = setTimeout(() => {
          dispatch(
            forecastInsightsActions.getForecastSummary({ user_id: user?.uid ?? null }),
          );
          summaryUpdateTimeoutRef.current = null;
        }, forecastApprovalDetails.undo_window_seconds * 1000);
      }
    }
  }, [forecastApprovalDetails]);

  // Cleanup timeout on unmount only
  useEffect(() => {
    return () => {
      if (summaryUpdateTimeoutRef.current) {
        clearTimeout(summaryUpdateTimeoutRef.current);
        summaryUpdateTimeoutRef.current = null;
      }
    };
  }, []);

  const approveForecast = () => {
    setShowConfirmModal(false);

    const isForceApprove = forecastApprovalDetails?.status === "warning";
    const payload = {
      dimension_filters: selectedDimensions,
      force_approve: isForceApprove,
      frequency_id: frequency,
      user_id: user?.uid ?? null,
      metric_id: selectedMetric?.metric_id,
    };
    dispatch(forecastInsightsActions.approveForecast(payload));
  };

  const undoForecastApproval = () => {
    const approval_id = forecastApprovalDetails?.approval_id;
    dispatch(forecastInsightsActions.undoApproveForecast(approval_id));
    setShowTimedToast(false);
  };

  const handleTimedToastClose = () => {
    setShowTimedToast(false);
    dispatch(forecastInsightsActions.clearApprovalDetails());
  };

  const clearApprovalDetails = () => {
    setShowConfirmModal(false);
    dispatch(forecastInsightsActions.clearApprovalDetails());
  };

  return {
    showConfirmModal,
    showTimedToast,
    forecastApprovalDetails,
    approveForecast,
    undoForecastApproval,
    handleTimedToastClose,
    clearApprovalDetails,
  };
}
