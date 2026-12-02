import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { useDispatch, useSelector } from 'react-redux';
import { api } from '../services/api';

export type ToastSeverity = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  message: string;
  severity: ToastSeverity;
}

interface UiState {
  mobileNavOpen: boolean;
  toast: Toast | null;
}

const uiSlice = createSlice({
  name: 'ui',
  initialState: { mobileNavOpen: false, toast: null } as UiState,
  reducers: {
    setMobileNavOpen: (state, action: PayloadAction<boolean>) => {
      state.mobileNavOpen = action.payload;
    },
    showToast: {
      reducer: (state, action: PayloadAction<Toast>) => {
        state.toast = action.payload;
      },
      prepare: (message: string, severity: ToastSeverity = 'success') => ({
        payload: { id: Date.now(), message, severity },
      }),
    },
    hideToast: (state) => {
      state.toast = null;
    },
  },
});

export const { setMobileNavOpen, showToast, hideToast } = uiSlice.actions;

export const store = configureStore({
  reducer: {
    ui: uiSlice.reducer,
    [api.reducerPath]: api.reducer,
  },
  middleware: (getDefault) => getDefault().concat(api.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch = useDispatch.withTypes<AppDispatch>();
export const useAppSelector = useSelector.withTypes<RootState>();
