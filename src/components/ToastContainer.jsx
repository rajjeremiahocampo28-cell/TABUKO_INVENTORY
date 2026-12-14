import React from 'react';

export default function ToastContainer({ toasts }) {
  return (
    <div className="toast-container" aria-live="polite" aria-atomic="true">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast show${t.type ? ` toast-${t.type}` : ''}`}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
