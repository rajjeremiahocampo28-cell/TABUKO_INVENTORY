import React from 'react';

export default function Header({
  activeView,
  onNavigate,
  cloudStatus = 'Not Connected',
  onOpenCloudSync
}) {
  const isSaving = cloudStatus === 'Saving...' || cloudStatus === 'Syncing...';
  const isSynced = cloudStatus === 'Cloud Synced';
  const isOffline = cloudStatus === 'Offline (Local)';
  const isError = cloudStatus === 'Cloud Error' || isOffline;
  const syncLabel = isSynced
    ? 'Synced'
    : isSaving
      ? 'Saving...'
      : isOffline
        ? 'Offline'
        : isError
          ? 'Sync Error'
          : 'Not Connected';
  const syncClass = isSynced ? ' synced' : isSaving ? ' saving' : isError ? ' error' : '';

  return (
    <header className="site-header">
      <button
        type="button"
        className="brand-trigger"
        title="Go to Dashboard"
        onClick={() => onNavigate('hero')}
      >
        <span className="logo">
          <img src="/Tabuko_logo.png" alt="Tabuko Energy Network Corporation logo" />
        </span>
        <span className="company-name">
          <span className="company-title">Tabuko Energy Network Corporation</span>
          <span className="company-subtitle">Inventory System</span>
        </span>
      </button>

      <div className="header-right">
        <nav className="header-nav" aria-label="Primary navigation">
          <button
            type="button"
            className={`header-tab${activeView === 'hero' ? ' active' : ''}`}
            onClick={() => onNavigate('hero')}
          >
            Dashboard
          </button>
          <button
            type="button"
            className={`header-tab${activeView === 'inventory' ? ' active' : ''}`}
            onClick={() => onNavigate('inventory')}
          >
            Inventory
          </button>
          <button
            type="button"
            className={`header-tab${activeView === 'info' ? ' active' : ''}`}
            onClick={() => onNavigate('info')}
          >
            Info
          </button>
        </nav>
        <button
          type="button"
          className={`header-sync-pill${syncClass}`}
          onClick={onOpenCloudSync}
          title={isSynced ? 'All changes are saved to the cloud' : `Cloud status: ${cloudStatus}`}
          aria-label={`Cloud status: ${syncLabel}`}
        >
          {isSynced ? (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          ) : (
            <span className="header-sync-dot" aria-hidden="true" />
          )}
          <span>{syncLabel}</span>
        </button>
      </div>
    </header>
  );
}
