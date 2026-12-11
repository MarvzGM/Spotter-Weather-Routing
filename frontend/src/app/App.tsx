// The app shell (plan T6a): colour mode on <html>, the MUI theme read from tokens.css for that mode, the offline
// notice, and the router.
import CssBaseline from '@mui/material/CssBaseline';
import { StyledEngineProvider, ThemeProvider } from '@mui/material/styles';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { RouterProvider } from 'react-router-dom';
import { Icon } from '../shared/ui';
import { makeRouter } from './router';
import { buildTheme, pickMode, type ColorMode } from './theme';
import { useOnline } from './useOnline';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function useColorMode(): ColorMode {
  const media = typeof window.matchMedia === 'function' ? window.matchMedia(DARK_QUERY) : null;
  const [mode, setMode] = useState<ColorMode>(() => pickMode(window.location.search, media?.matches ?? false));
  useEffect(() => {
    if (!media) return;
    const onChange = () => setMode(pickMode(window.location.search, media.matches));
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, [media]);
  return mode;
}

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
