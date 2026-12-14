import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { bootstrapStorage } from './utils/inventorySync.js';
import './styles.css';

const root = ReactDOM.createRoot(document.getElementById('root'));

// Load the database state into localStorage before the first render,
// so the app opens with the data saved in tabuko.db.
bootstrapStorage().finally(() => {
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
});

if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  window.location.protocol.startsWith('http')
) {
  window.addEventListener('load', () => {
    const base = import.meta.env.BASE_URL || '/';
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((registration) => {
        // Check for a newer app shell in the background.
        registration.update().catch(() => {});
      })
      .catch(() => {});
  });
}
