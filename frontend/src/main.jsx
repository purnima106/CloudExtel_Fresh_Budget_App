import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import App from './App.jsx';
import FreshVolumesPage from './FreshVolumesPage.jsx';
import './styles.css';

// #region agent log (disabled by default)
// This was used during development to send runtime errors to a local ingest service.
// Leaving it enabled causes noisy "ERR_CONNECTION_REFUSED" console errors for most users.
const ENABLE_LOCAL_INGEST = false;
const INGEST_URL = 'http://127.0.0.1:7242/ingest/c24a2337-d6a1-4725-8996-ee8470e3a1ec';

if (ENABLE_LOCAL_INGEST) {
  window.addEventListener('error', (e) => {
    fetch(INGEST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'debug-session',
        runId: 'pre-fix',
        hypothesisId: 'H-runtime',
        location: 'frontend/src/main.jsx:agent-global-error',
        message: 'window.error',
        data: { message: String(e.message || ''), filename: String(e.filename || ''), lineno: e.lineno, colno: e.colno },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  });

  window.addEventListener('unhandledrejection', (e) => {
    fetch(INGEST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId: 'debug-session',
        runId: 'pre-fix',
        hypothesisId: 'H-runtime',
        location: 'frontend/src/main.jsx:agent-unhandledrejection',
        message: 'window.unhandledrejection',
        data: { reason: String(e.reason || '') },
        timestamp: Date.now(),
      }),
    }).catch(() => {});
  });
}
// #endregion

const el = document.getElementById('root');
if (el) {
  const root = createRoot(el);
  root.render(
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<App />} />
        <Route path="/fresh-volumes" element={<FreshVolumesPage />} />
      </Routes>
    </BrowserRouter>
  );
} else {
  console.error('Root element not found');
}
