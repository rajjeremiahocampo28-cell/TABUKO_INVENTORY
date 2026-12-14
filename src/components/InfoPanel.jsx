import React, { useMemo, useState } from 'react';
import { parseNum, formatComma } from '../format.js';
import { resizeImageToDataURL } from '../utils/inventorySync.js';

export default function InfoPanel({
  infoRows,
  onUpdateInfoRows,
  onClose,
  onOpenLightbox,
  showConfirm,
  showAlert,
  showToast
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState('name-asc');
  const [saveStatus, setSaveStatus] = useState('');

  const flashStatus = (label) => {
    setSaveStatus(label);
    setTimeout(() => setSaveStatus(''), 1800);
  };

  const orderedRows = useMemo(() => {
    const synced = [];
    const manual = [];
    infoRows.forEach((r, idx) => {
      const entry = { ...r, _origIndex: idx };
      if (r && r.itemKey) synced.push(entry);
      else manual.push(entry);
    });

    if (sortMode === 'name-asc') {
      synced.sort((a, b) =>
        String(a.name || a.code || '').localeCompare(
          String(b.name || b.code || ''),
          undefined,
          { numeric: true, sensitivity: 'base' }
        )
      );
      return [...synced, ...manual];
    }

    if (sortMode === 'qty-desc') {
      synced.sort((a, b) => parseNum(b.qty) - parseNum(a.qty));
      return [...synced, ...manual];
    }

    return infoRows.map((r, idx) => ({ ...r, _origIndex: idx }));
  }, [infoRows, sortMode]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return orderedRows;
    return orderedRows.filter(
      (r) =>
        String(r.text || '').toLowerCase().includes(q) ||
        String(r.name || '').toLowerCase().includes(q) ||
        String(r.code || '').toLowerCase().includes(q)
    );
  }, [orderedRows, searchQuery]);

  const handleTextChange = (origIndex, text) => {
    const next = infoRows.map((r, i) => (i === origIndex ? { ...r, text } : r));
    onUpdateInfoRows(next);
    flashStatus('Auto-saved');
  };

  const handlePhotoUpload = async (origIndex, file) => {
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataURL(file, 640);
      const next = infoRows.map((r, i) => (i === origIndex ? { ...r, pic: dataUrl } : r));
      onUpdateInfoRows(next);
      flashStatus('Auto-saved');
    } catch {
      await showAlert('Could not load the selected image.');
    }
  };

  const handleClearPhoto = (origIndex) => {
    const next = infoRows.map((r, i) => (i === origIndex ? { ...r, pic: '' } : r));
    onUpdateInfoRows(next);
    flashStatus('Auto-saved');
  };

  const handleRemoveRow = async (row) => {
    const isSynced = Boolean(row.itemKey);
    const hasContent =
      isSynced || String(row.text || '').trim() !== '' || Boolean(row.pic);

    if (hasContent) {
      const label = row.name || 'this Info row';
      const msg = isSynced
        ? `Remove "${label}" from Info? (It will re-sync automatically if updated in Inventory.)`
        : 'Remove this Info row?';
      const confirmed = await showConfirm(msg);
      if (!confirmed) return;
    }

    const next = infoRows.filter((_, i) => i !== row._origIndex);
    onUpdateInfoRows(next);
    flashStatus('Auto-saved');
  };

  const handleAddManualRow = () => {
    setSearchQuery('');
    const next = [
      ...infoRows,
      { id: `manual-${Date.now()}`, text: '', pic: '' }
    ];
    onUpdateInfoRows(next);
  };

  const handleExplicitSave = () => {
    const cleaned = infoRows.filter(
      (r) => r.itemKey || String(r.text || '').trim() || r.pic
    );
    onUpdateInfoRows(cleaned);
    flashStatus('Saved!');
    showToast('Info entries saved!', 'success');
  };

  return (
    <section className="panel active" id="infoPanel" aria-labelledby="infoHeading" style={{ display: 'flex' }}>
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 id="infoHeading">Equipment &amp; Item Info</h2>
          <span className="status-pill status-pill-saved">Auto-synced from Inventory</span>
          <span className="count-badge">
            {infoRows.length} entr{infoRows.length === 1 ? 'y' : 'ies'}
          </span>
        </div>
        <button
          type="button"
          className="panel-close"
          aria-label="Close Info panel"
          onClick={onClose}
        >
          &times;
        </button>
      </div>

      <div className="panel-toolbar info-toolbar">
        <div className="search-field-wrap">
          <input
            type="search"
            className="toolbar-input"
            placeholder="Filter by item name, code, or notes..."
            aria-label="Filter info entries"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="toolbar-controls">
          <label className="sr-only" htmlFor="infoSortSelect">Sort info</label>
          <select
            id="infoSortSelect"
            className="toolbar-select"
            aria-label="Sort info entries"
            value={sortMode}
            onChange={(e) => setSortMode(e.target.value)}
          >
            <option value="name-asc">Auto: Name (A&ndash;Z)</option>
            <option value="qty-desc">Sort: Highest Quantity</option>
            <option value="default">Sort: Original Order</option>
          </select>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={handleAddManualRow}
          >
            + Add Note / Photo
          </button>
        </div>
      </div>

      <div className="panel-table-wrap panel-table-scroll">
        <table className="data-table info-table" id="infoTable">
          <thead>
            <tr>
              <th>No.</th>
              <th>Item &amp; Notes</th>
              <th>Picture</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filteredRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="empty-state-cell">
                  {infoRows.length === 0
                    ? 'No Info entries yet. Items added in Inventory will appear here automatically.'
                    : 'No Info entries match your search.'}
                </td>
              </tr>
            ) : (
              filteredRows.map((row, displayIdx) => {
                const isSynced = Boolean(row.itemKey);
                const qtyNum = parseNum(row.qty);
                const hasPic = Boolean(row.pic);

                return (
                  <tr key={row.id || row.itemKey || row._origIndex}>
                    <td className="info-row-no">{displayIdx + 1}</td>
                    <td className="info-text-cell">
                      {isSynced && (
                        <div className="info-item-header">
                          <div className="info-item-title-group">
                            <span className="info-item-name">
                              {row.name || row.code || 'Unnamed Item'}
                            </span>
                            {row.code && <span className="info-code-pill">{row.code}</span>}
                          </div>
                          <div className="info-item-metrics">
                            <span
                              className={`info-stock-pill ${
                                qtyNum > 0 ? 'in-stock' : 'out-of-stock'
                              }`}
                            >
                              Qty: {formatComma(qtyNum, 0)}
                            </span>
                            <span className="info-metric-pill">
                              Cost: {formatComma(parseNum(row.cost), 2)}
                            </span>
                            <span className="info-metric-pill">
                              Total: {formatComma(parseNum(row.total), 2)}
                            </span>
                          </div>
                        </div>
                      )}
                      <textarea
                        className="info-text"
                        placeholder={
                          isSynced
                            ? 'Add item description, specifications, or notes...'
                            : 'Enter item description, part number, or notes...'
                        }
                        value={row.text || ''}
                        onChange={(e) => handleTextChange(row._origIndex, e.target.value)}
                      />
                    </td>
                    <td className="info-pic-cell">
                      <div className="info-pic-stack">
                        <label
                          className="info-pic-box"
                          title={hasPic ? 'Click to change photo' : 'Click to add photo'}
                        >
                          <input
                            type="file"
                            accept="image/*"
                            className="info-pic-input"
                            hidden
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handlePhotoUpload(row._origIndex, file);
                            }}
                          />
                          {hasPic ? (
                            <img
                              className="info-pic-preview"
                              src={row.pic}
                              alt="Item photo"
                              style={{ display: 'block' }}
                            />
                          ) : (
                            <span className="info-pic-placeholder" style={{ display: 'flex' }}>
                              + Add Photo
                            </span>
                          )}
                        </label>
                        {hasPic && (
                          <div className="info-pic-actions" style={{ display: 'flex' }}>
                            <button
                              type="button"
                              className="info-mini-btn info-pic-zoom"
                              onClick={() =>
                                onOpenLightbox(
                                  row.pic,
                                  row.name || String(row.text || '').trim() || 'Equipment Photo'
                                )
                              }
                            >
                              View
                            </button>
                            <button
                              type="button"
                              className="info-mini-btn danger info-pic-clear"
                              onClick={() => handleClearPhoto(row._origIndex)}
                            >
                              Clear
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="row-remove"
                        title="Remove row"
                        aria-label="Remove info row"
                        onClick={() => handleRemoveRow(row)}
                      >
                        &times;
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="panel-footer">
        <div className="panel-actions">
          <span className={`save-status${saveStatus ? ' show' : ''}`}>{saveStatus}</span>
          <button type="button" className="btn btn-primary" onClick={handleExplicitSave}>
            Save Info
          </button>
        </div>
      </div>
    </section>
  );
}
