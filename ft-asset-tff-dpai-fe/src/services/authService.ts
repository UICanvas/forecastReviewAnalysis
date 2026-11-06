import type { HttpResponse } from "../types/globalTypes";
import axios, { type AxiosResponse } from "axios";

// Auth service uses dedicated auth base URL (microservices architecture)
const VITE_AUTH_BASE_URL = import.meta.env.VITE_AUTH_BASE_URL;

const http = axios.create({
  baseURL: VITE_AUTH_BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
    // ngrok header removed for production security
    // Only add development-specific headers in local environment
    ...(import.meta.env.DEV && { "ngrok-skip-browser-warning": "true" }),
  },
});

//Helper function to handle responses
const handleResponse = (response: AxiosResponse): HttpResponse => {
  return response.data;
};

//Helper function to handle errors
const handleError = (error: any) => {
  console.error("API Error:", error.response?.data || error.message);
  throw error.response?.data || error;
};

const authService = {
  // IBM w3id (SSO) login — navigate browser directly via URL, follows the
  // 302 → Keycloak → IBM w3id chain natively
  login(email: string) {
    window.location.href = `${VITE_AUTH_BASE_URL}/login?email=${email}`;
  },

  // Keycloak local login (username + password) — BE returns 200 with
  // { success: true, redirect_url: "..." }, navigate browser there.
  async nonSSOlogin(email: string, password: string) {
    try {
      const response = await http.post<{
        success: boolean;
        redirect_url?: string;
      }>("/login", { email, password });
      const data = response.data;
      if (data?.redirect_url) {
        window.location.href = data.redirect_url;
        return;
      }
      return data;
    } catch (error: any) {
      handleError(error);
    }
  },

  // Get current user info (check authentication status)
  async getCurrentUser() {
    try {
      const response = await http.get("/me");
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },

  // Logout - Call backend to clear cookies
  async logout() {
    try {
      // Configure axios to NOT follow redirects (maxRedirects: 0)
      // Backend returns 302 redirect to "/" but we handle navigation in frontend
      const response = await http.get("/logout", {
        withCredentials: true,
        maxRedirects: 0, // Don't follow backend's 302 redirect
      });
      return handleResponse(response);
    } catch (error: any) {
      // Axios throws error when maxRedirects:0 and gets 302
      // Check if it's a 302 redirect (expected behavior from backend)
      if (
        error.code === "ERR_FR_MAX_REDIRECTS_EXCEEDED" ||
        error.response?.status === 302
      ) {
        // Backend successfully cleared cookies, return success
        return { success: true, message: "Logged out successfully" };
      }
      // For other errors, throw them
      handleError(error);
    }
  },

  // Manual token refresh (fallback - not needed with auto-refresh middleware)
  async refreshToken() {
    try {
      const response = await http.post("/refresh");
      return handleResponse(response);
    } catch (error) {
      handleError(error);
    }
  },
};

export default authService;
