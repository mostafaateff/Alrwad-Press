import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router-dom';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { store } from './app/store';
import { router } from './app/router';
import { theme } from './theme/theme';
import { RtlProvider } from './theme/RtlProvider';

export default function App() {
  return (
    <Provider store={store}>
      <RtlProvider>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          <RouterProvider router={router} />
        </ThemeProvider>
      </RtlProvider>
    </Provider>
  );
}
