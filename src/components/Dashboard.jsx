import React from 'react';
import { parseNum, formatComma } from '../format.js';

export default function Dashboard({ inventory, infoRows, onNavigate }) {
  const totalUnits = inventory.reduce((sum, item) => sum + parseNum(item.qty), 0);
  const totalValue = inventory.reduce((sum, item) => sum + parseNum(item.total), 0);

  return (
    <section className="dashboard-view" aria-label="Home Dashboard">
      <div className="simple-welcome">
        <div className="hero-emblem">
          <img src="/Tabuko_logo.png" alt="Tabuko Energy Network Corporation emblem" />
        </div>
        <h1>Welcome to Tabuko Inventory</h1>
        <p>Pick a section below to get started.</p>
      </div>

      <div className="simple-summary-bar" aria-label="Quick inventory summary">
        <div className="summary-stat">
          <span className="summary-label">Items in Stock</span>
          <strong className="summary-val">{formatComma(inventory.length, 0)}</strong>
        </div>
        <div className="summary-divider" aria-hidden="true"></div>
        <div className="summary-stat">
          <span className="summary-label">Total Units</span>
          <strong className="summary-val">{formatComma(totalUnits, 0)}</strong>
        </div>
        <div className="summary-divider" aria-hidden="true"></div>
        <div className="summary-stat">
          <span className="summary-label">Total Value</span>
          <strong className="summary-val summary-val-primary">{formatComma(totalValue, 2)}</strong>
        </div>
      </div>

      <div className="simple-actions-grid" aria-label="Main sections">
        <button
          type="button"
          className="action-card action-card-primary"
          onClick={() => onNavigate('inventory')}
        >
          <span className="action-icon" aria-hidden="true">&#9776;</span>
          <span className="action-title">Inventory</span>
          <span className="action-desc">Add items, view by date, print, or save Excel</span>
          <span className="action-meta">
            {inventory.length} item{inventory.length === 1 ? '' : 's'}
          </span>
        </button>

        <button
          type="button"
          className="action-card"
          onClick={() => onNavigate('info')}
        >
          <span className="action-icon" aria-hidden="true">&#9432;</span>
          <span className="action-title">Info</span>
          <span className="action-desc">Save item notes and photos</span>
          <span className="action-meta">
            {infoRows.length} note{infoRows.length === 1 ? '' : 's'}
          </span>
        </button>
      </div>
    </section>
  );
}
