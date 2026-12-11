// The app shell (plan T6a): colour mode on <html>, the MUI theme read from tokens.css for that mode, the offline
// notice, and the router.
import CssBaseline from '@mui/material/CssBaseline';
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles';
import { useMemo, type ReactNode } from 'react';
import { RouterProvider } from 'react-router-dom';
import { useColorMode } from '../shared/lib';
import { Icon } from '../shared/ui';
import { makeRouter } from './router';
import { buildTheme } from './theme';
import { useOnline } from './useOnline';

export function OfflineNotice() {
  const online = useOnline();
  if (online) return null;
  return (
    <div className="ui-notice" data-part="offline-notice" role="status">
      <Icon name="offline" />
      You are offline — plans need a connection.
    </div>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const mode = useColorMode();
  // Set the mode on <html> BEFORE reading the tokens, so the theme reads that mode's values (idempotent).
  const theme = useMemo(() => {
    document.documentElement.dataset.theme = mode;
    return buildTheme(mode);
  }, [mode]);
  // injectFirst: MUI's own styles go in before ui.css, so our token-driven rules win at equal specificity.
  return (
    <StyledEngineProvider injectFirst>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <OfflineNotice />
        {children}
      </ThemeProvider>
    </StyledEngineProvider>
  );
}

export function App() {
  const router = useMemo(() => makeRouter(), []);
  return <Shell><RouterProvider router={router} /></Shell>;
}
