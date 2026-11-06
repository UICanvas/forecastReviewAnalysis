import axios from "axios";
import { store } from "../store/store";
import { uiActions } from "../features/uiSlice";
import { mainActions } from "../features/mainSlice";

const api_base_url = import.meta.env.VITE_API_BASE_URL;

// withCredentials must be false when the backend returns a wildcard
// Access-Control-Allow-Origin (*). Browsers reject that combination per spec.
// In production the API is same-origin (/api), so cookies are sent regardless.
// In local dev the URL is cross-origin (http://localhost:8001) and the backend
// uses wildcard CORS, so withCredentials must be off.
const isCrossOrigin =
  api_base_url?.startsWith("http://") || api_base_url?.startsWith("https://");

const http = axios.create({
  baseURL: api_base_url,
  timeout: 30000,
  withCredentials: import.meta.env.PROD ? true : false, //CRITICAL: Enable cookies for httpOnly authentication
  headers: {
    "Content-Type": "application/json",
    // ngrok header removed for production security
    // Only add development-specific headers in local environment
    ...(import.meta.env.DEV && { "ngrok-skip-browser-warning": "true" }),
  },
});

// ❌ REMOVED: Authorization header interceptor
// Backend uses httpOnly cookies, not Authorization headers
// Tokens are automatically sent via cookies by the browser

//Response Interceptor - Enhanced for cookie-based auth
http.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    // Handle 401 Unauthorized - redirect to login
    if (error.response?.status === 401) {
      store.dispatch(mainActions.clearToken());
      // Only redirect if not already on login page
      if (window.location.pathname !== "/login") {
        window.location.href = "/login";
      }
      return Promise.reject(error);
    }

    // Handle other errors
    store.dispatch(
      uiActions.showToast({
        toastMessage:
          error.response?.data?.detail ||
          "Unable to connect, Please try again after sometime!",
        toastType: "error",
        redirectTo: null,
      }),
    );

    return Promise.reject(error);
  },
);

export default http;
