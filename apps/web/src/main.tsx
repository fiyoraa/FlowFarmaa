import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App } from './App';
import './index.css';

// Restore deep links redirected by GitHub Pages 404.html (?p=/route)
const params = new URLSearchParams(window.location.search);
const redirectedPath = params.get('p');
if (redirectedPath) {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
  const cleanTarget = redirectedPath.startsWith('/') ? redirectedPath : `/${redirectedPath}`;
  window.history.replaceState(null, '', `${base}${cleanTarget}`);
}

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      refetchOnWindowFocus: false,
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
