import React, { useEffect, useRef } from 'react';

export default function ConfirmDialog({ dialog, onResolve }) {
  const okBtnRef = useRef(null);

  useEffect(() => {
    if (!dialog) return;
    okBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onResolve(Boolean(dialog.alertOnly));
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dialog, onResolve]);

  return (
    <div
      className={`confirm-overlay${dialog ? ' show' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirmTitle"
      aria-describedby="confirmMessage"
      onClick={(e) => {
        if (dialog && e.target === e.currentTarget) {
          onResolve(Boolean(dialog.alertOnly));
        }
      }}
    >
      <div className="confirm-box">
        <h3 className="confirm-title" id="confirmTitle">
          {dialog ? dialog.title : 'Please Confirm'}
        </h3>
        <p id="confirmMessage">{dialog ? dialog.message : ''}</p>
        <div className="confirm-actions">
          {!dialog?.alertOnly && (
            <button
              type="button"
              className="btn btn-secondary confirm-cancel"
              onClick={() => onResolve(false)}
            >
              Cancel
            </button>
          )}
          <button
            ref={okBtnRef}
            type="button"
            className="btn btn-primary confirm-ok"
            onClick={() => onResolve(true)}
          >
            {dialog?.okText || (dialog?.alertOnly ? 'OK' : 'Yes')}
          </button>
        </div>
      </div>
    </div>
  );
}
