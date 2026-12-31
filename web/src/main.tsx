import { startTransition, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import { useEffect } from 'react';
import { makeTheme, useResolvedMode } from './theme';
import App, { openPage } from './App';
import ErrorBoundary from './ErrorBoundary';
import { setupPwa } from './pwa';
import { setupViewport } from './viewport';

setupPwa();
setupViewport();

// El fondo bajo la barra de estado del iPhone sigue el tema que eliges en la app (no el del sistema).
function ThemeChrome() {
  const mode = useResolvedMode();
  useEffect(() => {
    const bg = mode === 'dark' ? '#0E0E0F' : '#F6F4EE';
    document.documentElement.style.backgroundColor = bg;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bg));
  }, [mode]);
  return null;
}

// `noSsr`: aquí no hay servidor que pinte antes, así que el tema se sabe a la primera y no se pinta todo dos veces.
// Como transición: React prepara la primera pantalla a trocitos y el móvil no se queda bloqueado mientras tanto.
const show = () => {
  const theme = makeTheme();
  startTransition(() => createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <ThemeProvider theme={theme} defaultMode="system" disableTransitionOnChange noSsr>
        <CssBaseline enableColorScheme />
        <ThemeChrome />
        <ErrorBoundary full><App /></ErrorBoundary>
      </ThemeProvider>
    </StrictMode>,
  ));
};
// Los datos los pide index.html a la vez que este archivo, y también el de la página que se abre.
// `setTimeout`: si ya está todo, pintar va en otra tarea y el móvil respira entre cargar el código y usarlo.
Promise.all([window.__READY__, openPage()]).then(() => setTimeout(show));
