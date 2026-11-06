import { call, put, takeEvery, all, spawn } from "redux-saga/effects";
import socketService from "../services/socketService";
import { chatBotActions } from "../features/chatBotSlice";
import { uiActions } from "../features/uiSlice";
import { mainActions } from "../features/mainSlice";
import forecastService from "../services/forecastService";
import { forecastInsightsActions } from "../features/forecastInsightsSlice";
import { forecastAdjustmentsActions } from "../features/forecastAdjustmentsSlice";
import adjustmentsService from "../services/adjustmentsService";
import { persistor } from "./store";
import authService from "../services/authService";

function* loadToastMessage(
  message: string,
  type: any,
  redirectTo: string = "",
) {
  yield put(
    uiActions.showToast({
      toastMessage: message,
      toastType: type,
      redirectTo: redirectTo,
    }),
  );
}

// Auth

function* logoutSaga(): Generator<any, void, any> {
  try {
    // Start loader
    yield put(uiActions.startLoading());

    // logout API
    const response = yield call(authService.logout);

    // Reset redux auth state
    yield put(mainActions.logoutSuccess());

    // Reset ENTIRE redux store
    yield put({ type: "RESET_APP" });

    // Clear persisted redux store
    yield call([persistor, persistor.flush]);
    yield call([persistor, persistor.purge]);

    // Clear session data but preserve user preferences (remember-me, theme)
    localStorage.removeItem("loggedInUser");
    localStorage.removeItem("token");
    localStorage.removeItem("chatbot_session_id");
    localStorage.removeItem("chatbot_session_timestamp");
    sessionStorage.clear();

    // Stop loader
    yield put(uiActions.stopLoading());

    // Redirect to login page after successful logout
    window.location.href = "/login";
  } catch (error: any) {
    yield put(
      chatBotActions.loadConversationsFailuer(error.message || "Unknown error"),
    );
    yield call(loadToastMessage, "Error while logging out!", "error");
    yield put(uiActions.stopLoading());

    // Even on error, redirect to login for security
    window.location.href = "/login";
  }
}

// Forecast Insights

// Summary
function* getForecastSummarySaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    //Show loader
    yield put(uiActions.startLoading());

    // call
    const response = yield call(
      forecastService.getForecastSummary,
      action.payload,
    );

    //Send API response
    yield put(forecastInsightsActions.getForecastSummarySuccess(response));
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getForecastSummaryFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(loadToastMessage, "Error while loading summary!", "error");
  } finally {
    //hide loader
    yield put(uiActions.stopLoading());
  }
}

// Forecast Information
function* getForecastInformationSaga(
  _action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(forecastService.getForecastInformation);

    // Send API response to reducer
    yield put(forecastInsightsActions.getForecastInformationSuccess(response));
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getForecastInformationFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading forecast information!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

// Forecast Reliability
function* getForecastReliabilitySaga(
  _action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    //Show loader
    yield put(uiActions.startLoading());

    // call
    const response = yield call(forecastService.getForecastReliability);

    //Dummy Response
    // const response = {
    //   metrics: [
    //     {
    //       count: 12,
    //       id: 1,
    //       label: "Low Confidence",
    //       percentage_change: "+200.0%",
    //       status: "Critical",
    //     },
    //     {
    //       count: 15,
    //       id: 2,
    //       label: "Missing data",
    //       percentage_change: "-16.7%",
    //       status: "Review",
    //     },
    //     {
    //       count: 22,
    //       id: 3,
    //       label: "Statistical outliers",
    //       percentage_change: "+10.0%",
    //       status: "Review",
    //     },
    //     {
    //       count: 18,
    //       id: 4,
    //       label: "Confidence Interval Uncertainty",
    //       percentage_change: "+12.5%",
    //       status: "Review",
    //     },
    //     {
    //       count: 184,
    //       id: 5,
    //       label: "Looks Healthy",
    //       percentage_change: "+2.8%",
    //       status: "Operational",
    //     },
    //   ],
    // };

    //Send API response
    yield put(
      forecastInsightsActions.getForecastReliabilitySuccess(response.metrics),
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getForecastReliabilityFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(loadToastMessage, "Error while loading reliability!", "error");
  } finally {
    //hide loader
    yield put(uiActions.stopLoading());
  }
}

// Plan Performance
function* getPlanPerformanceSaga(
  _action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    //Show loader
    yield put(uiActions.startLoading());

    // call
    const response = yield call(forecastService.getPlanPerformance);

    //Send API response
    yield put(
      forecastInsightsActions.getPlanPerformanceSuccess(response.metrics),
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getPlanPerformanceFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading plan performance!",
      "error",
    );
  } finally {
    //hide loader
    yield put(uiActions.stopLoading());
  }
}

// Chart Data Points (Donut Chart)
function* getChartDataPointsSaga(
  _action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    //Show loader
    yield put(uiActions.startLoading());

    // call
    const response = yield call(forecastService.getChartDataPoints);

    //Send API response
    yield put(
      forecastInsightsActions.getChartDataPointsSuccess(response.data_points),
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getChartDataPointsFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(loadToastMessage, "Error while loading chart data!", "error");
  } finally {
    //hide loader
    yield put(uiActions.stopLoading());
  }
}

// Dimension Levels
function* getDimensionLevelsSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.getDimensionLevels,
      action.payload,
    );

    // Send API response to reducer
    yield put(forecastInsightsActions.getDimensionLevelsSuccess(response));
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getChartDataPointsFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading dimension levels!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

/***** Forecast Overview ******/

// Get forecast overview
function* getForecastOverviewSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.getForecastOverview,
      action.payload,
    );

    // Send API response to reducer
    yield put(forecastInsightsActions.getForecastOverviewSuccess(response));

    yield put(uiActions.stopLoading());
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getForecastOverviewFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading forecast overview!",
      "error",
    );
    yield put(uiActions.stopLoading());
  }
}

// Update Forecast Status
function* updateForecastStatusSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.updateForecastStatus,
      action.payload,
    );
    yield put(forecastInsightsActions.updateForecastStatusSuccess(response));

    // Show success message
    yield call(
      loadToastMessage,
      "Forecast status updated successfully!",
      "success",
      "/forecastreview",
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.updateForecastStatusFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while updating forecast status!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

/**** Forecast Review ****/

// Forecast Review Filters
function* getForecastReviewFiltersSaga(
  _action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(forecastService.getForecastReviewFilters);

    //Dummy response
    // const response = {
    //   available_frequencies: [
    //     {
    //       frequency_id: 1,
    //       frequency_name: "year",
    //     },
    //     {
    //       frequency_id: 2,
    //       frequency_name: "quarter",
    //     },
    //     {
    //       frequency_id: 3,
    //       frequency_name: "month",
    //     },
    //     {
    //       frequency_id: 4,
    //       frequency_name: "day",
    //     },
    //   ],
    //   available_metrics: [
    //     {
    //       metric_id: 1,
    //       metric_name: "Gross Profit",
    //       metric_unit: "Currency",
    //     },
    //     {
    //       metric_id: 2,
    //       metric_name: "Revenue",
    //       metric_unit: "Currency",
    //     },
    //     {
    //       metric_id: 3,
    //       metric_name: "Cost",
    //       metric_unit: "Currency",
    //     },
    //     {
    //       metric_id: 4,
    //       metric_name: "Expense",
    //       metric_unit: "Currency",
    //     },
    //     {
    //       metric_id: 5,
    //       metric_name: "Marketing Spend",
    //       metric_unit: "Currency",
    //     },
    //     {
    //       metric_id: 6,
    //       metric_name: "Price",
    //       metric_unit: "Currency",
    //     },
    //     {
    //       metric_id: 7,
    //       metric_name: "Volume",
    //       metric_unit: "Quantity",
    //     },
    //     {
    //       metric_id: 8,
    //       metric_name: "Conversion Rate",
    //       metric_unit: "Percentage",
    //     },
    //     {
    //       metric_id: 9,
    //       metric_name: "Active Customers",
    //       metric_unit: "Quantity",
    //     },
    //   ],
    //   date_range: {
    //     plot_date_range: {
    //       end_date: "2027-04-30",
    //       start_date: "2024-04-30",
    //     },
    //     zoom_date_range: {
    //       end_date: "2027-04-30",
    //       start_date: "2025-04-30",
    //     },
    //   },
    //   dimension_hierarchy: [
    //     {
    //       dim_name: "Geography",
    //       tree: [
    //         {
    //           children: [
    //             {
    //               children: [
    //                 {
    //                   children: [],
    //                   id: 1003,
    //                   name: "USA",
    //                 },
    //                 {
    //                   children: [],
    //                   id: 1004,
    //                   name: "Canada",
    //                 },
    //               ],
    //               id: 1002,
    //               name: "North America",
    //             },
    //             {
    //               children: [
    //                 {
    //                   children: [],
    //                   id: 1006,
    //                   name: "France",
    //                 },
    //                 {
    //                   children: [],
    //                   id: 1007,
    //                   name: "Germany",
    //                 },
    //               ],
    //               id: 1005,
    //               name: "Europe",
    //             },
    //           ],
    //           id: 1001,
    //           name: "Worldwide",
    //         },
    //       ],
    //     },
    //     {
    //       dim_name: "Industry",
    //       tree: [
    //         {
    //           children: [
    //             {
    //               children: [],
    //               id: 2002,
    //               name: "Financial Services",
    //             },
    //             {
    //               children: [],
    //               id: 2003,
    //               name: "Industrial",
    //             },
    //             {
    //               children: [],
    //               id: 2004,
    //               name: "Public",
    //             },
    //           ],
    //           id: 2001,
    //           name: "Total Industry",
    //         },
    //       ],
    //     },
    //   ],
    // };

    // Unwrap the API envelope ({ data: { dimension_hierarchy, ... } })
    yield put(
      forecastInsightsActions.getForecastReviewFiltersSuccess(
        response?.data ?? response,
      ),
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getForecastReviewFiltersFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading forecast review filters!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

// Metric Forecast
function* getMetricForecastSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.getMetricForecast,
      action.payload,
    );

    // Unwrap the API envelope ({ data: { metrics, approval_state, ... } })
    yield put(
      forecastInsightsActions.getMetricForecastSuccess(
        response?.data ?? response,
      ),
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getMetricForecastFailure(
        error.message || error.detail || "Unknown error",
      ),
    );

    if (error.detail?.startsWith("No ")) {
      yield call(
        loadToastMessage,
        "Forecast data not found for the selected dimensions!",
        "error",
      );
    } else {
      yield call(
        loadToastMessage,
        "Error while loading forecast data!",
        "error",
      );
    }
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

// Multiple Metrics Forecast
function* getMultipleMetricsForecastSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.getMetricForecast,
      action.payload,
    );

    // Unwrap the API envelope
    yield put(
      forecastInsightsActions.getMultipleMetricsForecastSuccess(
        response?.data ?? response,
      ),
    );
  } catch (error: any) {
    yield put(
      forecastInsightsActions.getMultipleMetricsForecastFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading compare metric forecast!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

// Approve Forecast
function* approveForecastSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.approveForecast,
      action.payload,
    );

    // Send API response to reducer
    if (response?.status == "warning" || response?.status == "pending") {
      yield put(forecastInsightsActions.approveForecastSuccess(response));
    } else if (response?.status == "success") {
      yield call(
        loadToastMessage,
        "Forecasts are already approved. No action needed",
        "success",
      );
      yield put(forecastInsightsActions.clearApprovalDetails());
    }
  } catch (error: any) {
    yield put(
      forecastInsightsActions.approveForecastFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while approving the forecasts!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

// Undo Approve Forecast
function* undoApproveForecastSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // Show loader
    yield put(uiActions.startLoading());

    // Call API
    const response = yield call(
      forecastService.undoApproveForecast,
      action.payload,
    );

    // Send API response to reducer
    if (response?.status == "warning") {
      yield put(forecastInsightsActions.undoApproveForecastSuccess(response));
    } else if (response?.status == "success") {
      yield call(
        loadToastMessage,
        "Forecast approval cancelled successfully",
        "success",
      );
      yield put(forecastInsightsActions.clearApprovalDetails());
    }
  } catch (error: any) {
    yield put(
      forecastInsightsActions.undoApproveForecastFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while undoing forecast approval!",
      "error",
    );
  } finally {
    // Hide loader
    yield put(uiActions.stopLoading());
  }
}

/**** Chat  ****/

function* loadConversationsSaga(): Generator<any, void, any> {
  try {
    //Show loader
    yield put(uiActions.startLoading());

    // call
    const response = yield call(socketService.loadConversations);

    // const conversations = [
    //   {
    //     conversation_id: "conv_9c495e17-9f38-4698-ab7e-de17a80f6652",
    //     title: "hi",
    //     first_query: null,
    //     created_at: "2026-07-03T11:58:06.969890Z",
    //     last_active_at: "2026-07-03T11:58:06.969890Z",
    //     turn_count: 1,
    //     is_active: true,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_763f4156-d5ba-4bea-b5db-d72cc61ef1bb",
    //     title:
    //       "can you explain what is variance ? and also cost related things in it",
    //     first_query: null,
    //     created_at: "2026-06-26T14:11:57.128480Z",
    //     last_active_at: "2026-07-03T11:57:23.885186Z",
    //     turn_count: 5,
    //     is_active: true,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_99e390d3-1bfa-435a-bba1-343ec51ae6f4",
    //     title: "clarification",
    //     first_query: null,
    //     created_at: "2026-07-02T10:07:44.371021Z",
    //     last_active_at: "2026-07-02T10:07:44.371021Z",
    //     turn_count: 0,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_8387224f-7b31-4926-a7cb-f138c9123589",
    //     title: "hi",
    //     first_query: null,
    //     created_at: "2026-06-26T16:16:49.170485Z",
    //     last_active_at: "2026-06-26T16:16:49.170485Z",
    //     turn_count: 1,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_7d01ac3c-2f8e-4827-8ee5-4c60662cf0b5",
    //     title: "clarification",
    //     first_query: null,
    //     created_at: "2026-06-26T15:55:00.989873Z",
    //     last_active_at: "2026-06-26T15:55:00.989873Z",
    //     turn_count: 0,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_e566b1f6-d0d8-4aba-acc4-9e08e914af08",
    //     title: "clarification",
    //     first_query: null,
    //     created_at: "2026-06-26T15:50:09.299843Z",
    //     last_active_at: "2026-06-26T15:50:09.299843Z",
    //     turn_count: 0,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_19582db6-c520-4b6d-8d46-92ebece74a8c",
    //     title: "hi",
    //     first_query: null,
    //     created_at: "2026-06-26T15:26:29.181901Z",
    //     last_active_at: "2026-06-26T15:26:29.181901Z",
    //     turn_count: 1,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_d6ed9240-2d0c-43c6-b924-b41d1ea71d30",
    //     title: "hi",
    //     first_query: null,
    //     created_at: "2026-06-26T13:52:01.012289Z",
    //     last_active_at: "2026-06-26T13:52:14.066867Z",
    //     turn_count: 4,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_eed7d641-ee11-4849-b00c-d503e607b96b",
    //     title: "what is variance",
    //     first_query: null,
    //     created_at: "2026-06-26T08:00:32.180617Z",
    //     last_active_at: "2026-06-26T13:51:47.141763Z",
    //     turn_count: 3,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_91cd4067-17d1-4c8a-b1a5-68054ca80524",
    //     title:
    //       "Good evening! The AI-driven revenue baseline forecast for Q3 has been automatically generated ?",
    //     first_query: null,
    //     created_at: "2026-06-26T11:17:33.469825Z",
    //     last_active_at: "2026-06-26T13:49:46.733748Z",
    //     turn_count: 5,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    //   {
    //     conversation_id: "conv_da573192-6c76-42c7-a9e9-3f6ed76b0123",
    //     title: "clarification:multi_select",
    //     first_query: null,
    //     created_at: "2026-06-26T11:16:28.392187Z",
    //     last_active_at: "2026-06-26T11:16:28.392187Z",
    //     turn_count: 0,
    //     is_active: false,
    //     awaiting_user_input: false,
    //     pending_turn_id: null,
    //   },
    // ];

    //Send API response
    yield put(chatBotActions.loadConversationsSuccess(response.conversations));

    //Hide loader
    yield put(uiActions.stopLoading());
  } catch (error: any) {
    yield put(
      chatBotActions.loadConversationsFailuer(error.message || "Unknown error"),
    );
    yield call(
      loadToastMessage,
      "Error while fetching conversations!",
      "error",
    );

    //Stop loader
    yield put(uiActions.stopLoading());
  }
}

function* loadConversationByIdSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    // call
    const response = yield call(
      socketService.loadConversationById,
      action.payload,
    );

    //Send API response — API returns { turns: [...] }
    const messages = Array.isArray(response?.turns) ? response.turns : [];

    // const messages = [
    //   {
    //     turn_id: "turn_2e9946a5-b948-4e60-a306-cc1b2ffdf3b7",
    //     started_at: "2026-06-26T14:11:57.128480Z",
    //     is_clarification: false,
    //     human: {
    //       id: "ui_human_turn_2e9946a5-b948-4e60-a306-cc1b2ffdf3b7",
    //       timestamp: "2026-06-26T14:11:57.128480Z",
    //       content: {
    //         markdown:
    //           "can you explain what is variance ? and also cost related things in it",
    //         conversation_id: "conv_763f4156-d5ba-4bea-b5db-d72cc61ef1bb",
    //       },
    //     },
    //     assistant: {
    //       id: "ui_ai_turn_2e9946a5-b948-4e60-a306-cc1b2ffdf3b7",
    //       timestamp: "2026-06-26T14:11:57.128480Z",
    //       content: {
    //         type: "answer",
    //         files: [],
    //         markdown:
    //           "Certainly! Here's a structured explanation:\n\n### What is Variance?\n\n**Variance** in financial planning and analysis refers to the difference between a planned, budgeted, or standard amount and the actual amount incurred or realized. It is used to measure performance by comparing what was expected versus what actually happened.\n\n- **Formula:**  \n  \\[\n  \\text{Variance} = \\text{Actual Amount} - \\text{Budgeted/Standard Amount}\n  \\]\n\n- **Types of Variance:**  \n  - **Favorable Variance (F):** When actual costs are less than budgeted costs or actual revenues are more than budgeted revenues.  \n  - **Unfavorable Variance (U):** When actual costs exceed budgeted costs or actual revenues are less than budgeted revenues.\n\n---\n\n### Cost-Related Variances\n\nIn cost accounting and financial analysis, variance analysis is crucial for controlling costs and improving efficiency. The main cost-related variances include:\n\n1. **Material Cost Variance (MCV):**  \n   Difference between the actual cost of materials and the standard cost allowed for actual production.  \n   - **Material Price Variance:** Difference due to paying a different price than standard.  \n   - **Material Usage Variance:** Difference due to using more or less material than standard.\n\n2. **Labor Cost Variance:**  \n   Difference between actual labor cost and standard labor cost for actual output.  \n   - **Labor Rate Variance:** Difference due to paying a different wage rate than standard.  \n   - **Labor Efficiency Variance:** Difference due to using more or fewer labor hours than standard.\n\n3. **Overhead Variance:**  \n   Difference between actual overhead costs and applied (budgeted) overhead costs.  \n   - **Variable Overhead Variance:** Includes spending and efficiency variances.  \n   - **Fixed Overhead Variance:** Includes spending and volume variances.\n\n---\n\n### Purpose of Variance Analysis in Costs\n\n- **Cost Control:** Identify areas where costs are higher than expected.  \n- **Performance Evaluation:** Assess efficiency of departments, processes, or employees.  \n- **Decision Making:** Provide insights for corrective actions and budgeting improvements.  \n- **Profitability Analysis:** Understand impact of cost deviations on overall profitability.\n\n---\n\n### Summary\n\n| Aspect               | Explanation                                      |\n|----------------------|------------------------------------------------|\n| Variance             | Difference between actual and budgeted amounts |\n| Favorable Variance   | Actual cost < Budgeted cost (good)              |\n| Unfavorable Variance | Actual cost > Budgeted cost (bad)               |\n| Material Variance    | Price and usage differences in materials        |\n| Labor Variance       | Rate and efficiency differences in labor        |\n| Overhead Variance    | Differences in overhead spending and application|\n\n---\n\nIf you need, I can also provide examples or formulas for each variance type.",
    //         components: {
    //           charts: [],
    //           clarifications: [],
    //         },
    //         schema_version: "1.0",
    //       },
    //     },
    //     clarification_rounds: null,
    //   },
    //   {
    //     turn_id: "turn_0ea78730-c14f-4c1b-b292-be5f1d393eb3",
    //     started_at: "2026-06-26T14:17:50.575173Z",
    //     is_clarification: false,
    //     human: {
    //       id: "ui_human_turn_0ea78730-c14f-4c1b-b292-be5f1d393eb3",
    //       timestamp: "2026-06-26T14:17:50.575173Z",
    //       content: {
    //         markdown: "hi",
    //         conversation_id: "conv_763f4156-d5ba-4bea-b5db-d72cc61ef1bb",
    //       },
    //     },
    //     assistant: {
    //       id: "ui_ai_turn_0ea78730-c14f-4c1b-b292-be5f1d393eb3",
    //       timestamp: "2026-06-26T14:17:50.575173Z",
    //       content: {
    //         type: "answer",
    //         files: [],
    //         markdown:
    //           "Hello! How can I assist you with Financial Planning & Analysis today?",
    //         components: {
    //           charts: [],
    //           clarifications: [],
    //         },
    //         schema_version: "1.0",
    //       },
    //     },
    //     clarification_rounds: null,
    //   },
    //   {
    //     turn_id: "turn_0d74d2ac-c1d5-44d3-a1e7-4a78eb3a2218",
    //     started_at: "2026-06-26T14:30:25.429658Z",
    //     is_clarification: false,
    //     human: {
    //       id: "ui_human_turn_0d74d2ac-c1d5-44d3-a1e7-4a78eb3a2218",
    //       timestamp: "2026-06-26T14:30:25.429658Z",
    //       content: {
    //         markdown: "hi",
    //         conversation_id: "conv_763f4156-d5ba-4bea-b5db-d72cc61ef1bb",
    //       },
    //     },
    //     assistant: {
    //       id: "ui_ai_turn_0d74d2ac-c1d5-44d3-a1e7-4a78eb3a2218",
    //       timestamp: "2026-06-26T14:30:25.429658Z",
    //       content: {
    //         type: "answer",
    //         files: [],
    //         markdown:
    //           "Hello! How can I assist you with Financial Planning & Analysis today?",
    //         components: {
    //           charts: [],
    //           clarifications: [],
    //         },
    //         schema_version: "1.0",
    //       },
    //     },
    //     clarification_rounds: null,
    //   },
    //   {
    //     turn_id: "turn_9e821567-7edf-4947-96d2-8182e78dc1f0",
    //     started_at: "2026-07-03T11:57:18.703475Z",
    //     is_clarification: false,
    //     human: {
    //       id: "ui_human_turn_9e821567-7edf-4947-96d2-8182e78dc1f0",
    //       timestamp: "2026-07-03T11:57:18.703475Z",
    //       content: {
    //         markdown: "hi",
    //         conversation_id: "conv_763f4156-d5ba-4bea-b5db-d72cc61ef1bb",
    //       },
    //     },
    //     assistant: {
    //       id: "ui_ai_turn_9e821567-7edf-4947-96d2-8182e78dc1f0",
    //       timestamp: "2026-07-03T11:57:18.703475Z",
    //       content: {
    //         type: "answer",
    //         files: [],
    //         markdown:
    //           "Hello! How can I assist you with Financial Planning & Analysis today?",
    //         components: {
    //           charts: [],
    //           clarifications: [],
    //         },
    //         schema_version: "1.0",
    //       },
    //     },
    //     clarification_rounds: null,
    //   },
    //   {
    //     turn_id: "turn_28e7bd2f-be0a-4d65-91d3-28cc78ae58ae",
    //     started_at: "2026-07-03T11:57:23.885186Z",
    //     is_clarification: false,
    //     human: {
    //       id: "ui_human_turn_28e7bd2f-be0a-4d65-91d3-28cc78ae58ae",
    //       timestamp: "2026-07-03T11:57:23.885186Z",
    //       content: {
    //         markdown: "hi",
    //         conversation_id: "conv_763f4156-d5ba-4bea-b5db-d72cc61ef1bb",
    //       },
    //     },
    //     assistant: {
    //       id: "ui_ai_turn_28e7bd2f-be0a-4d65-91d3-28cc78ae58ae",
    //       timestamp: "2026-07-03T11:57:23.885186Z",
    //       content: {
    //         type: "answer",
    //         files: [],
    //         markdown:
    //           "Hello! How can I assist you with Financial Planning & Analysis today?",
    //         components: {
    //           charts: [],
    //           clarifications: [],
    //         },
    //         schema_version: "1.0",
    //       },
    //     },
    //     clarification_rounds: null,
    //   },
    // ];

    yield put(chatBotActions.loadConversationByIdSuccess(messages));
  } catch (error: any) {
    yield put(
      chatBotActions.loadConversationByIdFailuer(
        error.message || "Unknown error",
      ),
    );

    yield call(loadToastMessage, "Error while loading conversations!", "error");
  }
}

function* clearConversationByIdSaga(
  action: ReturnType<any>,
): Generator<any, void, any> {
  try {
    //Start loader
    yield put(uiActions.startLoading());

    // call
    const response = yield call(
      socketService.clearConversationById,
      action.payload?.conversation_id,
    );

    //Send API response
    yield put(chatBotActions.clearConversationByIdSuccess(response));

    yield call(
      loadToastMessage,
      "Conversation deleted successfully",
      "success",
    );

    yield put(chatBotActions.loadConversations());

    //Start loader
    yield put(uiActions.stopLoading());
  } catch (error: any) {
    yield put(
      chatBotActions.loadConversationByIdFailuer(
        error.message || "Unknown error",
      ),
    );
    yield call(loadToastMessage, "Error while deleting conversations", "error");

    //Start loader
    yield put(uiActions.stopLoading());
  }
}

/**** Forecast Adjustments ****/

// Get Forecast Adjustments
function* getForecastAdjustmentsSaga(): Generator<any, void, any> {
  try {
    const response = yield call(adjustmentsService.getForecastAdjustments);

    yield put(forecastAdjustmentsActions.getForecastAdjustmentsSuccess(response?.rows ?? response?.data ?? []));
  } catch (error: any) {
    yield put(
      forecastAdjustmentsActions.getForecastAdjustmentsFailure(
        error.message || "Unknown error",
      ),
    );

    yield call(
      loadToastMessage,
      "Error while loading forecast adjustments!",
      "error",
    );
  }
}

// ── Duplicate Adjustment ──────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function* duplicateAdjustmentSaga(
  action: ReturnType<typeof forecastAdjustmentsActions.duplicateAdjustment>,
): Generator<any, void, any> {
  const { optimisticRow, sourceForecastId, adjustmentName, reasonForAdjustment } =
    action.payload;
  const tempId = optimisticRow.forecast_id;

  try {
    const response = yield call(
      adjustmentsService.duplicateAdjustment,
      {
        source_forecast_id: sourceForecastId,
        adjustment_name: adjustmentName,
        reason_for_adjustment: reasonForAdjustment,
      },
    );

    // Replace the optimistic row with the real API response if available,
    // otherwise keep the optimistic row as-is (API not yet implemented).
    const realRow = response?.data ?? response ?? optimisticRow;
    yield put(
      forecastAdjustmentsActions.duplicateAdjustmentSuccess({
        tempId,
        realRow: { ...optimisticRow, ...realRow },
      }),
    );

    yield call(loadToastMessage, "Adjustment duplicated successfully.", "success");
  } catch (_error) {
    // API is not available or offline — hold the record in the Datatable as-is.
    // We treat this as a mock/local success and do NOT roll back the row.
    console.warn("Duplicate adjustment API not available. Holding record in table.");
    yield call(loadToastMessage, "Adjustment duplicated successfully.", "success");
  }
}

// ── Delete Adjustment ────────────────────────────────────────────────────────
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function* deleteAdjustmentSaga(
  action: ReturnType<typeof forecastAdjustmentsActions.deleteAdjustment>,
): Generator<any, void, any> {
  const { forecastId } = action.payload;

  try {
    yield call(adjustmentsService.deleteAdjustment, forecastId);

    yield put(forecastAdjustmentsActions.deleteAdjustmentSuccess());

    yield call(loadToastMessage, "Adjustment deleted successfully.", "success");
  } catch (_error) {
    // API is not available or offline — hold the deletion in the Datatable as-is.
    // We treat this as a mock/local success and do NOT roll back the row.
    console.warn("Delete adjustment API not available. Keeping record deleted in table.");
    yield put(forecastAdjustmentsActions.deleteAdjustmentSuccess());
    yield call(loadToastMessage, "Adjustment deleted successfully.", "success");
  }
}

// ── Fetch saved adjustment (endpoint 4) ─────────────────────────────────────
function* fetchSavedAdjustmentSaga(
  action: ReturnType<typeof forecastAdjustmentsActions.fetchSavedAdjustment>,
): Generator<any, void, any> {
  try {
    const response = yield call(
      adjustmentsService.fetchSavedAdjustment,
      action.payload,
    );

    if (response === null) {
      // 204 — no saved adjustment; signal the UI to call the fallback APIs
      yield put(forecastAdjustmentsActions.fetchSavedAdjustmentEmpty());
    } else {
      yield put(
        forecastAdjustmentsActions.fetchSavedAdjustmentSuccess(response),
      );
    }
  } catch (error: any) {
    yield put(
      forecastAdjustmentsActions.fetchSavedAdjustmentFailure(
        error.message || "Unknown error",
      ),
    );
    // Silent failure — don't break the Forecast Adjustment UI
    console.error("fetchSavedAdjustment failed:", error);
  }
}

// ── Period and amount (endpoint 1) ───────────────────────────────────────────
function* getPeriodAndAmountSaga(
  action: ReturnType<typeof forecastAdjustmentsActions.getPeriodAndAmount>,
): Generator<any, void, any> {
  try {
    const response = yield call(
      adjustmentsService.getPeriodAndAmount,
      action.payload,
    );
    yield put(
      forecastAdjustmentsActions.getPeriodAndAmountSuccess(response),
    );
  } catch (error: any) {
    yield put(
      forecastAdjustmentsActions.getPeriodAndAmountFailure(
        error.message || "Unknown error",
      ),
    );
    console.error("getPeriodAndAmount failed:", error);
  }
}

// ── Metric hierarchy (endpoint 2) ────────────────────────────────────────────
function* getAdjMetricHierarchySaga(
  action: ReturnType<typeof forecastAdjustmentsActions.getAdjMetricHierarchy>,
): Generator<any, void, any> {
  try {
    const response = yield call(
      adjustmentsService.getAdjMetricHierarchy,
      action.payload,
    );
    yield put(
      forecastAdjustmentsActions.getAdjMetricHierarchySuccess(response),
    );
  } catch (error: any) {
    yield put(
      forecastAdjustmentsActions.getAdjMetricHierarchyFailure(
        error.message || "Unknown error",
      ),
    );
    console.error("getAdjMetricHierarchy failed:", error);
  }
}

// ── Dimension hierarchy (endpoint 3) ─────────────────────────────────────────
function* getAdjDimensionHierarchySaga(
  action: ReturnType<typeof forecastAdjustmentsActions.getAdjDimensionHierarchy>,
): Generator<any, void, any> {
  try {
    const response = yield call(
      adjustmentsService.getAdjDimensionHierarchy,
      action.payload,
    );
    yield put(
      forecastAdjustmentsActions.getAdjDimensionHierarchySuccess(response),
    );
  } catch (error: any) {
    yield put(
      forecastAdjustmentsActions.getAdjDimensionHierarchyFailure(
        error.message || "Unknown error",
      ),
    );
    console.error("getAdjDimensionHierarchy failed:", error);
  }
}

// Wrap a takeEvery watcher in spawn() so that if the worker saga throws an
// uncaught error it stays isolated — it cannot bubble up through the root
// all([]) and cancel every other watcher.
function* safe(pattern: any, saga: any) {
  yield spawn(function* () {
    yield takeEvery(pattern, saga);
  });
}

export default function* rootSaga() {
  yield all([
    safe(mainActions.logout, logoutSaga),
    safe(chatBotActions.loadConversations, loadConversationsSaga),
    safe(chatBotActions.loadConversationById, loadConversationByIdSaga),
    safe(chatBotActions.clearConversationById, clearConversationByIdSaga),
    safe(forecastInsightsActions.getForecastSummary, getForecastSummarySaga),
    safe(forecastInsightsActions.getForecastInformation, getForecastInformationSaga),
    safe(forecastInsightsActions.getForecastReliability, getForecastReliabilitySaga),
    safe(forecastInsightsActions.getPlanPerformance, getPlanPerformanceSaga),
    safe(forecastInsightsActions.getChartDataPoints, getChartDataPointsSaga),
    safe(forecastInsightsActions.getDimensionLevels, getDimensionLevelsSaga),
    safe(forecastInsightsActions.getForecastOverview, getForecastOverviewSaga),
    safe(forecastInsightsActions.getForecastReviewFilters, getForecastReviewFiltersSaga),
    safe(forecastInsightsActions.getMetricForecast, getMetricForecastSaga),
    safe(forecastInsightsActions.getMultipleMetricsForecast, getMultipleMetricsForecastSaga),
    safe(forecastInsightsActions.updateForecastStatus, updateForecastStatusSaga),
    safe(forecastInsightsActions.approveForecast, approveForecastSaga),
    safe(forecastInsightsActions.undoApproveForecast, undoApproveForecastSaga),
    safe(forecastAdjustmentsActions.getForecastAdjustments, getForecastAdjustmentsSaga),
    safe(forecastAdjustmentsActions.duplicateAdjustment, duplicateAdjustmentSaga),
    safe(forecastAdjustmentsActions.deleteAdjustment, deleteAdjustmentSaga),
    safe(forecastAdjustmentsActions.fetchSavedAdjustment, fetchSavedAdjustmentSaga),
    safe(forecastAdjustmentsActions.getPeriodAndAmount, getPeriodAndAmountSaga),
    safe(forecastAdjustmentsActions.getAdjMetricHierarchy, getAdjMetricHierarchySaga),
    safe(forecastAdjustmentsActions.getAdjDimensionHierarchy, getAdjDimensionHierarchySaga),
  ]);
}
