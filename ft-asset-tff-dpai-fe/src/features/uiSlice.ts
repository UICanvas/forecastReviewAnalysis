// features/ui/uiSlice.ts
import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { ToastType, UIStateType } from '../types/globalTypes'

const initialState: UIStateType = {
  loading: false,
  toast: null,
  openChatSection: false
}

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    // Loader
    startLoading: (state) => {
      state.loading = true
    },
    stopLoading: (state) => {
      state.loading = false
    },

    // Toast
    showToast: (state, action: PayloadAction<ToastType>) => {
      state.toast = action.payload
    },
    clearToast: (state) => {
      state.toast = null
    },

    //Chat section
    openChatSection: (state) => {
      state.openChatSection = true
    },
    closeChatSection: (state) => {
      state.openChatSection = false
    }
  },
})

export const uiActions = uiSlice.actions

export default uiSlice.reducer