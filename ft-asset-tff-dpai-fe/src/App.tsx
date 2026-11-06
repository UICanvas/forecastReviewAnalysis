import { BrowserRouter, Route, Routes } from "react-router-dom";
import Layout from "./components/layout/Layout";
import "./App.scss";
import RevenuBaseLine from "./components/revenue-baseline/RevenueBaseLine";
import { Loading } from "@carbon/react";
import { useSelector, useDispatch } from "react-redux";
import type { StateType } from "./types/globalTypes";
import ProtectedRoute from "./routes/protectedRoute";
import ForecastInsights from "./components/forecast-insights/ForecastInsights";
import { ForecastInfoProvider } from "./contexts/ForecastInfoContext";
import ForecastOverview from "./components/forecast-overview/ForecastOverview";
import ForecastReview from "./components/forecast-review/ForecastReview";
import { useEffect } from "react";
import authService from "./services/authService";
import { mainActions } from "./features/mainSlice";
import Login from "./components/auth/Login";
import PageNotFound from "./components/shared/page-not-found/PageNotFound";
import ForecastAdjustments from "./components/forecast-adjustments/ForecastAdjustments";

function App() {
  const loading = useSelector((state: StateType) => state.ui.loading);
  const dispatch = useDispatch();

  useEffect(() => {
    // Check authentication status on app load
    const checkAuth = async () => {
      try {
        const response = await authService.getCurrentUser();
        if (response?.user) {
          dispatch(
            mainActions.setAuthStatus({
              isAuthenticated: true,
              user: response.user,
            }),
          );
        }
      } catch (error) {
        // User not authenticated
        dispatch(mainActions.clearToken());
      }
    };

    checkAuth();
  }, [dispatch]);

  return (
    <>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Login />} />
            <Route index path="/login" element={<Login />} />

            <Route
              path="/forecastinsights"
              element={
                <ProtectedRoute>
                  <ForecastInsights />
                </ProtectedRoute>
              }
            />

            <Route
              path="/forecastoverview"
              element={
                <ProtectedRoute>
                  <ForecastInfoProvider>
                    <ForecastOverview />
                  </ForecastInfoProvider>
                </ProtectedRoute>
              }
            />

            <Route
              path="/forecastreview"
              element={
                <ProtectedRoute>
                  <ForecastInfoProvider>
                    <ForecastReview />
                  </ForecastInfoProvider>
                </ProtectedRoute>
              }
            />

            <Route
              path="/forecastadjustments"
              element={
                <ProtectedRoute>
                  <ForecastInfoProvider>
                    <ForecastAdjustments />
                  </ForecastInfoProvider>
                </ProtectedRoute>
              }
            />

            <Route
              path="/revenue"
              element={
                <ProtectedRoute>
                  <RevenuBaseLine />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<PageNotFound />} />
        </Routes>
      </BrowserRouter>

      <Loading active={loading} className="some-class" description="Loading" />
    </>
  );
}

export default App;

// Made with Bob
