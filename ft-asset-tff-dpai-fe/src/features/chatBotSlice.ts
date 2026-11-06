// features/ui/chatBotSlice.ts
import { createSlice } from '@reduxjs/toolkit'
import type { ChatBotStateType  } from '../types/globalTypes'

const initialState: ChatBotStateType = {
  conversations: [] as any,
  messages: [] as any,
  loading: false,
}

const chatBotSlice = createSlice({
  name: 'chatbot',
  initialState,
  reducers: {

    //Messages
    getMessages: (state) => {
      state.loading = true
    },
    getMessagesSuccess: (state, action) => {
      state.loading = false
      state.messages = action.payload
    },
    getMessagesFailuer: (state) => {
      state.loading = false
    },
    addMessage: (state, action) => {
      const current = Array.isArray(state.messages) ? state.messages : [];
      state.messages = [...current, action.payload] as any;
    },
    resetMessages: (state) => {
      state.messages = [] as any;
    },


    // Conversations
    loadConversations: (state) => {
      state.loading = true
    },
    loadConversationsSuccess: (state, action) => {
      state.loading = false
      state.conversations = action.payload
    },
    loadConversationsFailuer: (state) => {
      state.loading = false
    },

    //Conversation messages by id
    loadConversationById: (state) => {
      state.loading = true
      state.messages = [] as any
    },
    loadConversationByIdSuccess: (state, action) => {
      state.loading = false
      state.messages = action.payload
    },
    loadConversationByIdFailuer: (state) => {
      state.loading = false
    },

    //Clear conversation messages
    clearConversationById: (state) => {
      state.loading = true
    },
    clearConversationByIdSuccess: (state) => {
      state.loading = false
      state.messages = [] as any;
    },
    clearConversationByIdFailuer: (state) => {
      state.loading = false
    }

  },
})

export const chatBotActions = chatBotSlice.actions

export default chatBotSlice.reducer