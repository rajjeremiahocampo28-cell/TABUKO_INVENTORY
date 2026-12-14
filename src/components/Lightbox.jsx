import React, { useEffect } from 'react';

export default function Lightbox({ lightbox, onClose }) {
  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [lightbox, onClose]);

  return (
    <div
      className={`lightbox-overlay${lightbox ? ' show' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="lightbox-box">
        <button
          type="button"
          className="lightbox-close"
          aria-label="Close preview"
          onClick={onClose}
        >
          &times;
        </button>
        <img src={lightbox?.src || '/Tabuko_logo.png'} alt="Full size item preview" />
        <p className="lightbox-caption">{lightbox?.caption || ''}</p>
      </div>
    </div>
  );
}
