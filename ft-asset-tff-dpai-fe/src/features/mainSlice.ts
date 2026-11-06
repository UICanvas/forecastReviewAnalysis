import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { MainStateType } from "../types/globalTypes";

const initialState: MainStateType = {
  token: null, //Keep for backward compatibility only
  loggedInUser: null,
  isAuthenticated: false, //Track authentication status
  user: null, //Store user info from /api/auth/me
};

const mainSlice = createSlice({
  name: "main",
  initialState,
  reducers: {
    // DEPRECATED: Token management (keep for backward compatibility)
    setToken: (state, action: PayloadAction<any>) => {
      state.token = action.payload;
      // REMOVED: localStorage.setItem('token', action.payload);
      // Tokens are now in httpOnly cookies managed by backend
    },

    clearToken: (state) => {
      state.token = null;
      state.isAuthenticated = false;
      state.user = null;
      state.loggedInUser = null;
      // Clear only non-sensitive data from localStorage
      localStorage.removeItem("loggedInUser");
    },

    // NEW: Set authentication status and user info
    setAuthStatus: (
      state,
      action: PayloadAction<{ isAuthenticated: boolean; user: any }>,
    ) => {
      state.isAuthenticated = action.payload.isAuthenticated;
      state.user = action.payload.user;
      state.loggedInUser = action.payload.user;
      // Store only non-sensitive user info in localStorage
      if (action.payload.user) {
        localStorage.setItem(
          "loggedInUser",
          JSON.stringify(action.payload.user),
        );
      }
    },

    // Logout
    logout: () => {},

    logoutSuccess: (state) => {
      state.loggedInUser = null;
      state.token = null;
      state.isAuthenticated = false;
      state.user = null;
      // Clear session data but preserve user preferences (remember-me, theme)
      localStorage.removeItem("loggedInUser");
      localStorage.removeItem("token");
      localStorage.removeItem("chatbot_session_id");
      localStorage.removeItem("chatbot_session_timestamp");
    },
  },
});

export const mainActions = mainSlice.actions;

export default mainSlice.reducer;
