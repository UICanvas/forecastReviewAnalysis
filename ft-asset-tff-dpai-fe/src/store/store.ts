import { combineReducers, configureStore } from '@reduxjs/toolkit'
import uiReducer from '../features/uiSlice'
import chatBotReducer from '../features/chatBotSlice'
import mainReducer from '../features/mainSlice'
import forecastReducer from '../features/forecastInsightsSlice'
import forecastAdjustmentsReducer from '../features/forecastAdjustmentsSlice'

import createSagaMiddleware from 'redux-saga'
import rootSaga from './saga'

import storage from "redux-persist/es/storage";

import {
  persistStore,
  persistReducer
} from "redux-persist";

const sagaMiddleware = createSagaMiddleware()

// App Reducer
const appReducer = combineReducers({
  ui: uiReducer,
  chatbot: chatBotReducer,
  main: mainReducer,
  forecastInsights: forecastReducer,
  forecastAdjustments: forecastAdjustmentsReducer,
})

// Root Reducer
const rootReducer = (
  state: any,
  action: any
) => {

  // Reset entire redux state on logout
  if (action.type === "RESET_APP") {
    state = undefined
  }

  return appReducer(state, action)
}

// Persist only auth state (main slice).
// Server-fetched data (forecastInsights, forecastAdjustments) and transient
// UI flags (ui.loading) must never be persisted — stale `loading: true` values
// rehydrated from localStorage cause skeletons/spinners that never resolve.
//
// IMPORTANT: the key is versioned ("root-v2"). Bumping the key makes
// redux-persist treat any previously stored "root" entry as belonging to a
// different config and ignore it, so old stale loading-flag snapshots from
// the previous whitelist-less config are never rehydrated.
const persistConfig = {
  key: "root-v2",
  storage,
  // Only persist auth (main slice). All server-fetched data
  // (forecastInsights, forecastAdjustments) and transient UI flags are
  // excluded — persisting them causes stale loading-state bugs on reload.
  whitelist: ["main"],
};

// Purge any legacy "root" key written before the whitelist was introduced.
storage.removeItem("persist:root");

// Persist Reducer
const persistedReducer = persistReducer(
  persistConfig,
  rootReducer
)

export const store = configureStore({
  reducer: persistedReducer,

  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      thunk: false,
      serializableCheck: false
    }).concat(sagaMiddleware),
})

sagaMiddleware.run(rootSaga)

export const persistor = persistStore(store)

// Types
export type RootState = ReturnType<typeof store.getState>
export type AppDispatch = typeof store.dispatch