import React from 'react';

export default function Header({ activeView, onNavigate, storageMode = 'browser' }) {
  const isDatabase = storageMode === 'database';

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

        <span
          className={`storage-pill ${isDatabase ? 'storage-pill-db' : 'storage-pill-local'}`}
          title={
            isDatabase
              ? 'Data is saved in tabuko.db (SQLite)'
              : 'Database server is not running. Data is saved in this browser only.'
          }
        >
          {isDatabase ? 'Database' : 'Browser only'}
        </span>
      </div>
    </header>
  );
}
