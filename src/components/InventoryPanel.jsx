import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { parseNum, formatComma, getLocalDateString, makeItemKey } from '../format.js';
import {
  buildInventoryExcelHTML,
  saveTextFileWithPicker
} from '../utils/inventorySync.js';

const PRINT_ROWS_PER_PAGE = { portrait: 32, landscape: 21 };
const A4_PAGE_PX = {
  portrait: { width: 793.7, height: 1122.5 },
  landscape: { width: 1122.5, height: 793.7 }
};

function PrintSheet({
  rows,
  printDate,
  preview = false,
  orientation = 'portrait',
  pageIndex = 0,
  totalPages = 1,
  startIndex = 0,
  isLast = true
}) {
  return (
    <div
      className={`print-sheet${orientation === 'landscape' ? ' print-sheet--landscape' : ''}${
        preview ? ' print-sheet--preview' : ''
      }${isLast ? ' print-sheet--last' : ''}`}
      aria-hidden={preview ? undefined : 'true'}
    >
      <img className="print-letterhead" src="/print-header.png" alt="" />
      <div className="print-sheet-fields">
        <span>Date: {printDate}</span>
        <span>Prepared by: ____________________</span>
      </div>
      <table className="print-table">
        <thead>
          <tr>
            <th className="print-col-no">No.</th>
            <th className="print-col-name">Product Name</th>
            <th className="print-col-code">Product Code</th>
            <th className="print-col-qty">Quantity</th>
            <th className="print-col-in">In</th>
            <th className="print-col-out">Out</th>
            <th className="print-col-date">Date</th>
            <th className="print-col-sign">Signature</th>
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={8} className="print-empty">
                No records to print.
              </td>
            </tr>
          ) : (
            rows.map((row, i) => (
              <tr key={`${row.name}-${row.code}-${startIndex + i}`}>
                <td className="print-center">{startIndex + i + 1}</td>
                <td>{row.name}</td>
                <td className="print-center">{row.code}</td>
                <td className="print-center">{formatComma(row.quantity, 0)}</td>
                <td className="print-center">
                  {row.inQty ? formatComma(row.inQty, 0) : ''}
                </td>
                <td className="print-center">
                  {row.outQty ? formatComma(row.outQty, 0) : ''}
                </td>
                <td className="print-center">
                  {row.date ? `${row.date}${row.time ? ` ${row.time}` : ''}` : ''}
                </td>
                <td></td>
              </tr>
            ))
          )}
        </tbody>
      </table>
      <div className="print-sheet-pageno">
        Page {pageIndex + 1} of {totalPages}
      </div>
    </div>
  );
}

function PrintDocument({ rows, printDate, preview = false, page = 0, orientation = 'portrait' }) {
  const rowsPerPage = PRINT_ROWS_PER_PAGE[orientation] || PRINT_ROWS_PER_PAGE.portrait;
  const pages = useMemo(() => {
    if (!rows.length) return [[]];
    const chunks = [];
    for (let i = 0; i < rows.length; i += rowsPerPage) {
      chunks.push(rows.slice(i, i + rowsPerPage));
    }
    return chunks;
  }, [rows, rowsPerPage]);

  const totalPages = pages.length;
  const currentPage = preview ? Math.min(Math.max(page, 0), totalPages - 1) : 0;
  const visiblePages = preview ? [currentPage] : pages.map((_, i) => i);

  return visiblePages.map((pageIndex) => (
    <PrintSheet
      key={pageIndex}
      rows={pages[pageIndex]}
      printDate={printDate}
      preview={preview}
      orientation={orientation}
      pageIndex={pageIndex}
      totalPages={totalPages}
      startIndex={pageIndex * rowsPerPage}
      isLast={pageIndex === totalPages - 1}
    />
  ));
}

function InventoryRow({ item, idx, displayIndex, onQtyChange, onCostChange, onRemove }) {
  const qty = parseNum(item.qty);
  const cost = parseNum(item.cost);
  const total = parseNum(item.total);

  const [qtyDraft, setQtyDraft] = useState(null);
  const [costDraft, setCostDraft] = useState(null);

  return (
    <tr>
      <td>{displayIndex + 1}</td>
      <td className="qty-col">
        <div className="qty-stepper">
          <button
            type="button"
            className="qty-step-btn"
            data-step="-1"
            title="Decrease quantity"
            aria-label={`Decrease quantity for ${item.name || 'item'}`}
            onClick={() => onQtyChange(idx, qty - 1, true)}
          >
            &minus;
          </button>
          <input
            type="text"
            inputMode="decimal"
            className="qty-step-input"
            aria-label={`Quantity for ${item.name || 'item'}`}
            value={qtyDraft !== null ? qtyDraft : formatComma(qty, 0)}
            onFocus={(e) => {
              setQtyDraft(String(qty));
              e.target.select();
            }}
            onChange={(e) => setQtyDraft(e.target.value)}
            onBlur={() => {
              if (qtyDraft !== null) {
                onQtyChange(idx, parseNum(qtyDraft), false);
                setQtyDraft(null);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.target.blur();
              }
            }}
          />
          <button
            type="button"
            className="qty-step-btn"
            data-step="1"
            title="Increase quantity"
            aria-label={`Increase quantity for ${item.name || 'item'}`}
            onClick={() => onQtyChange(idx, qty + 1, true)}
          >
            +
          </button>
        </div>
      </td>
      <td className="cell-text">{item.name || ''}</td>
      <td className="cell-text">{item.code || ''}</td>
      <td className="cost-col">
        <input
          type="text"
          inputMode="decimal"
          className="cost-edit-input"
          placeholder="0.00"
          title="Click to edit unit cost"
          aria-label={`Unit cost for ${item.name || 'item'}`}
          value={costDraft !== null ? costDraft : formatComma(cost, 2)}
          onFocus={(e) => {
            setCostDraft(cost === 0 ? '' : String(cost));
            e.target.select();
          }}
          onChange={(e) => {
            setCostDraft(e.target.value);
            onCostChange(idx, Math.max(0, parseNum(e.target.value)));
          }}
          onBlur={() => setCostDraft(null)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.target.blur();
            }
          }}
        />
      </td>
      <td className="cell-text total-col">{formatComma(total, 2)}</td>
      <td>
        <button
          type="button"
          className="row-remove"
          title="Remove item"
          aria-label={`Remove ${item.name || 'item'}`}
          onClick={() => onRemove(idx)}
        >
          &times;
        </button>
      </td>
    </tr>
  );
}

export default function InventoryPanel({
  inventory,
  records,
  historyUndo,
  onRecordTransaction,
  onQtyChange,
  onCostChange,
  onRemoveItem,
  onClearAll,
  onClearHistoryType,
  onUndoHistoryClear,
  onClose,
  showConfirm,
  showAlert,
  showToast
}) {
  const [subView, setSubView] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState('default');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('all');
  const [historyDateFilter, setHistoryDateFilter] = useState('');

  const [addQty, setAddQty] = useState('1');
  const [addName, setAddName] = useState('');
  const [addCode, setAddCode] = useState('');
  const [addCost, setAddCost] = useState('');
  const [printPreviewOpen, setPrintPreviewOpen] = useState(false);
  const [printOrientation, setPrintOrientation] = useState('portrait');
  const [previewPage, setPreviewPage] = useState(0);
  const [previewScale, setPreviewScale] = useState(1);
  const [printDateFilter, setPrintDateFilter] = useState('today');
  const [today, setToday] = useState(() => getLocalDateString());

  // Roll the day over automatically at 12:00 AM so daily IN/OUT (and the
  // printable sheet) start fresh even if the app stays open overnight.
  useEffect(() => {
    let timerId = null;

    const tick = () => setToday(getLocalDateString());

    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        0,
        0
      );
      const delay = Math.max(500, nextMidnight.getTime() - now.getTime());
      timerId = window.setTimeout(() => {
        tick();
        scheduleNextMidnight();
      }, delay);
    };
    scheduleNextMidnight();

    const onVisible = () => {
      if (document.visibilityState === 'visible') tick();
    };
    // Safety net for devices that slept through midnight.
    const interval = window.setInterval(tick, 60000);

    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      if (timerId) window.clearTimeout(timerId);
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
  const nameInputRef = useRef(null);
  const qtyInputRef = useRef(null);
  const historyDateInputRef = useRef(null);
  const previewPageRef = useRef(null);

  useEffect(() => {
    if (!printPreviewOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setPrintPreviewOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [printPreviewOpen]);

  useLayoutEffect(() => {
    if (!printPreviewOpen) return undefined;

    const computeScale = () => {
      const page = previewPageRef.current;
      if (!page) return;
      const availableWidth = Math.max(160, page.clientWidth - 32);
      const availableHeight = Math.max(160, page.clientHeight - 32);
      // Fit one A4 page at a time, never the whole multi-page document.
      const pageSize = A4_PAGE_PX[printOrientation] || A4_PAGE_PX.portrait;
      const nextScale = Math.min(
        availableWidth / pageSize.width,
        availableHeight / pageSize.height,
        1
      );
      setPreviewScale(nextScale > 0 ? nextScale : 1);
    };

    computeScale();
    window.addEventListener('resize', computeScale);

    let observer = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(computeScale);
      if (previewPageRef.current) observer.observe(previewPageRef.current);
    }

    return () => {
      window.removeEventListener('resize', computeScale);
      if (observer) observer.disconnect();
    };
  }, [printPreviewOpen, printOrientation]);

  const suggestions = useMemo(() => {
    const names = [];
    const codes = [];
    const seenNames = new Set();
    const seenCodes = new Set();

    inventory.forEach((item) => {
      const name = String(item.name || '').trim();
      const code = String(item.code || '').trim();
      if (name && !seenNames.has(name.toLowerCase())) {
        seenNames.add(name.toLowerCase());
        names.push({ value: name, label: code });
      }
      if (code && !seenCodes.has(code.toLowerCase())) {
        seenCodes.add(code.toLowerCase());
        codes.push({ value: code, label: name });
      }
    });
    return { names, codes };
  }, [inventory]);

  const handleNameInput = (val) => {
    setAddName(val);
    const lower = val.trim().toLowerCase();
    if (!lower) return;
    const match = inventory.find((i) => String(i.name || '').trim().toLowerCase() === lower);
    if (match) {
      if (!addCode.trim() && match.code) setAddCode(match.code);
      if (!addCost.trim() && parseNum(match.cost) > 0) {
        setAddCost(formatComma(parseNum(match.cost), 2));
      }
    }
  };

  const handleCodeInput = (val) => {
    setAddCode(val);
    const lower = val.trim().toLowerCase();
    if (!lower) return;
    const match = inventory.find((i) => String(i.code || '').trim().toLowerCase() === lower);
    if (match) {
      if (!addName.trim() && match.name) setAddName(match.name);
      if (!addCost.trim() && parseNum(match.cost) > 0) {
        setAddCost(formatComma(parseNum(match.cost), 2));
      }
    }
  };

  const addPreviewTotal = Math.max(0, parseNum(addQty)) * Math.max(0, parseNum(addCost));

  const submitTransaction = async () => {
    const ok = await onRecordTransaction({
      type: 'IN',
      qty: parseNum(addQty),
      name: addName.trim(),
      code: addCode.trim(),
      rawCost: addCost.trim(),
      focusQty: () => qtyInputRef.current?.focus(),
      focusName: () => nameInputRef.current?.focus()
    });
    if (ok) {
      setAddQty('1');
      setAddName('');
      setAddCode('');
      setAddCost('');
      nameInputRef.current?.focus();
    }
  };

  const filteredInventory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = inventory.map((item, idx) => ({ item, idx }));
    if (q) {
      list = list.filter(
        ({ item }) =>
          String(item.name || '').toLowerCase().includes(q) ||
          String(item.code || '').toLowerCase().includes(q)
      );
    }
    if (sortMode === 'name-asc') {
      list.sort((a, b) => String(a.item.name || '').localeCompare(String(b.item.name || '')));
    } else if (sortMode === 'qty-desc') {
      list.sort((a, b) => parseNum(b.item.qty) - parseNum(a.item.qty));
    } else if (sortMode === 'total-desc') {
      list.sort((a, b) => parseNum(b.item.total) - parseNum(a.item.total));
    }
    return list;
  }, [inventory, searchQuery, sortMode]);

  const inventoryTotals = useMemo(() => {
    let grand = 0;
    let units = 0;
    filteredInventory.forEach(({ item }) => {
      grand += parseNum(item.total);
      units += parseNum(item.qty);
    });
    return { grand, units };
  }, [filteredInventory]);

  const historyData = useMemo(() => {
    const allDates = Object.keys(records || {}).sort().reverse();
    const q = searchQuery.trim().toLowerCase();

    const groups = [];
    let totalInUnits = 0;
    let totalOutUnits = 0;
    let netValue = 0;

    allDates.forEach((date) => {
      const rows = Array.isArray(records[date]) ? records[date] : [];
      const dateMatches = q && date.toLowerCase().includes(q);

      const chronological = rows
        .map((row, idx) => ({
          row,
          type: row.type === 'OUT' ? 'OUT' : 'IN',
          idx
        }))
        .reverse();

      const filteredRows = chronological.filter(({ row, type }) => {
        if (historyTypeFilter === 'IN' && (type !== 'IN' || row.hiddenFromInView)) return false;
        if (historyTypeFilter === 'OUT' && (type !== 'OUT' || row.hiddenFromOutView)) return false;
        if (!q || dateMatches) return true;
        return (
          String(row.name || '').toLowerCase().includes(q) ||
          String(row.code || '').toLowerCase().includes(q) ||
          type.toLowerCase().includes(q)
        );
      });

      if (filteredRows.length === 0) return;

      let dateInUnits = 0;
      let dateOutUnits = 0;
      let dateNetValue = 0;
      filteredRows.forEach(({ row, type }) => {
        const qty = Math.max(0, parseNum(row.quantity));
        const cost = Math.max(0, parseNum(row.cost));
        const amount = qty * cost;
        if (type === 'OUT') {
          dateOutUnits += qty;
          dateNetValue -= amount;
        } else {
          dateInUnits += qty;
          dateNetValue += amount;
        }
      });

      totalInUnits += dateInUnits;
      totalOutUnits += dateOutUnits;
      netValue += dateNetValue;

      groups.push({
        date,
        isToday: date === today,
        rows: filteredRows,
        dateInUnits,
        dateOutUnits,
        dateNetValue
      });
    });

    return {
      allDatesCount: allDates.length,
      groups,
      totalInUnits,
      totalOutUnits,
      netUnits: totalInUnits - totalOutUnits,
      netValue
    };
  }, [records, searchQuery, historyTypeFilter, today]);

  const visibleHistoryGroups = useMemo(() => {
    if (!historyDateFilter) return historyData.groups;
    return historyData.groups.filter((group) => group.date === historyDateFilter);
  }, [historyData.groups, historyDateFilter]);

  const visibleHistoryTotals = useMemo(() => {
    let totalInUnits = 0;
    let totalOutUnits = 0;
    let netValue = 0;
    visibleHistoryGroups.forEach((group) => {
      totalInUnits += group.dateInUnits;
      totalOutUnits += group.dateOutUnits;
      netValue += group.dateNetValue;
    });
    return {
      totalInUnits,
      totalOutUnits,
      netUnits: totalInUnits - totalOutUnits,
      netValue
    };
  }, [visibleHistoryGroups]);

  const isByDate = subView === 'byDate';
  const showTypeCol = historyTypeFilter !== 'all';
  const isTypeDashboard = isByDate && (historyTypeFilter === 'IN' || historyTypeFilter === 'OUT');

  const historyDateOptions = useMemo(
    () =>
      Object.keys(records || {})
        .filter((date) => Array.isArray(records[date]) && records[date].length > 0)
        .sort()
        .reverse(),
    [records]
  );

  // "today" follows the local calendar and flips at 12:00 AM, so the daily
  // IN/OUT (and the printable sheet) always restart with the new day.
  const resolvedPrintDate = printDateFilter === 'today' ? today : printDateFilter;

  const printDate = useMemo(() => {
    const source = !resolvedPrintDate || resolvedPrintDate === 'all' ? today : resolvedPrintDate;
    const [y, m, d] = String(source).split('-').map(Number);
    const date = new Date(y || new Date().getFullYear(), (m || 1) - 1, d || 1);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  }, [resolvedPrintDate, today]);

  const printRows = useMemo(() => {
    if (isByDate) {
      const rows = [];
      historyData.groups.forEach((group) => {
        group.rows.forEach(({ row, type }) => {
          // Only real user-recorded movements belong on the print sheet;
          // auto-reconciled rows created while encoding inventory stay hidden.
          if (!row || row.manual !== true) return;
          const qty = Math.max(0, parseNum(row.quantity));
          rows.push({
            name: row.name || '',
            code: row.code || '',
            quantity: qty,
            inQty: type === 'IN' ? qty : 0,
            outQty: type === 'OUT' ? qty : 0,
            date: row.date || group.date,
            time: row.time || ''
          });
        });
      });
      return rows;
    }

    const todayRows = Array.isArray(records?.[today]) ? records[today] : [];
    const movementByKey = new Map();

    todayRows.forEach((row) => {
      // Only real user-recorded movements count; ignore auto-reconciled IN/OUT
      // rows so freshly encoded items print with blank In/Out/Date columns.
      if (!row || row.manual !== true) return;
      const key = makeItemKey(row.name, row.code);
      const qty = Math.max(0, parseNum(row.quantity));
      const entry = movementByKey.get(key) || { inQty: 0, outQty: 0, time: '' };
      if (row.type === 'OUT') {
        entry.outQty += qty;
      } else {
        entry.inQty += qty;
      }
      if (row.time) entry.time = row.time;
      movementByKey.set(key, entry);
    });

    return filteredInventory.map(({ item }) => {
      const movement = movementByKey.get(makeItemKey(item.name, item.code)) || null;

      return {
        name: item.name || '',
        code: item.code || '',
        quantity: Math.max(0, parseNum(item.qty)),
        inQty: movement && movement.inQty > 0 ? movement.inQty : 0,
        outQty: movement && movement.outQty > 0 ? movement.outQty : 0,
        date: movement ? today : '',
        time: movement?.time || ''
      };
    });
  }, [isByDate, historyData, filteredInventory, records, today]);

  const printSheetRows = useMemo(() => {
    if (!isByDate || resolvedPrintDate === 'all') return printRows;
    return printRows.filter((row) => (row.date || '') === resolvedPrintDate);
  }, [isByDate, resolvedPrintDate, printRows]);

  const printRowsPerPage =
    PRINT_ROWS_PER_PAGE[printOrientation] || PRINT_ROWS_PER_PAGE.portrait;
  const printPagePx = A4_PAGE_PX[printOrientation] || A4_PAGE_PX.portrait;
  const printTotalPages = Math.max(
    1,
    Math.ceil(printSheetRows.length / printRowsPerPage)
  );

  useEffect(() => {
    setPreviewPage((page) => Math.max(0, Math.min(page, printTotalPages - 1)));
  }, [printTotalPages]);

  const hasUndo = useMemo(() => {
    if (!isTypeDashboard) return false;
    const batchId = historyUndo?.[historyTypeFilter];
    if (!batchId) return false;
    const batchField = historyTypeFilter === 'IN' ? 'inClearedBatch' : 'outClearedBatch';
    return Object.keys(records || {}).some((d) =>
      (Array.isArray(records[d]) ? records[d] : []).some((r) => r && r[batchField] === batchId)
    );
  }, [isTypeDashboard, historyTypeFilter, historyUndo, records]);

  const handlePrint = () => {
    setPrintDateFilter(isByDate && historyDateFilter ? historyDateFilter : 'today');
    setPreviewPage(0);
    setPrintPreviewOpen(true);
  };

  const handleSaveExcel = async () => {
    const ok = await showConfirm('Save the current inventory as an Excel (.xls) file?');
    if (!ok) return;
    const html = buildInventoryExcelHTML(inventory);
    const saved = await saveTextFileWithPicker(
      html,
      'tabuko-inventory.xls',
      'application/vnd.ms-excel',
      '.xls',
      'Excel file',
      showAlert
    );
    if (saved) showToast('Excel file saved!', 'success');
  };

  const countBadgeText = isByDate
    ? searchQuery.trim() || historyTypeFilter !== 'all' || historyDateFilter
      ? `${visibleHistoryGroups.length} of ${historyData.allDatesCount} date${historyData.allDatesCount === 1 ? '' : 's'}`
      : `${historyData.allDatesCount} date${historyData.allDatesCount === 1 ? '' : 's'}`
    : searchQuery.trim()
      ? `${filteredInventory.length} of ${inventory.length} items`
      : `${inventory.length} item${inventory.length === 1 ? '' : 's'}`;

  return (
    <section className="panel active" id="inventoryPanel" aria-labelledby="inventoryHeading" style={{ display: 'flex' }}>
      <style>{`@page { size: A4 ${printOrientation}; margin: 0; }`}</style>
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 id="inventoryHeading">Inventory</h2>
          <span className="status-pill status-pill-saved">Live Inventory &middot; Auto-syncs to Info</span>
        </div>
        <div className="panel-header-right">
          <div className="inv-view-toggle" role="tablist" aria-label="Inventory view mode">
            <button
              type="button"
              className={`inv-view-btn${!isByDate ? ' active' : ''}`}
              role="tab"
              aria-selected={!isByDate}
              onClick={() => setSubView('all')}
            >
              All Items
            </button>
            <button
              type="button"
              className={`inv-view-btn${isByDate ? ' active' : ''}`}
              role="tab"
              aria-selected={isByDate}
              onClick={() => setSubView('byDate')}
            >
              By Date (History)
            </button>
          </div>
          <button
            type="button"
            className="panel-close"
            aria-label="Close Inventory panel"
            onClick={onClose}
          >
            &times;
          </button>
        </div>
      </div>

      <div className="panel-toolbar inventory-toolbar">
        <div className="search-field-wrap">
          <input
            type="search"
            className={`toolbar-input${isByDate ? ' search-with-actions' : ''}`}
            placeholder="Search by item name, code, or date..."
            aria-label="Search inventory"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {isByDate && (
            <div className="search-field-actions">
              {historyDateFilter && (
                <button
                  type="button"
                  className="search-icon-btn clear"
                  aria-label="Clear date filter"
                  title="Clear date filter"
                  onClick={() => setHistoryDateFilter('')}
                >
                  &times;
                </button>
              )}
              <button
                type="button"
                className={`search-icon-btn${historyDateFilter ? ' active' : ''}`}
                aria-label="Filter by date"
                title={historyDateFilter ? `Date filter: ${historyDateFilter}` : 'Filter by date'}
                onClick={() => {
                  const el = historyDateInputRef.current;
                  if (!el) return;
                  if (typeof el.showPicker === 'function') {
                    try {
                      el.showPicker();
                      return;
                    } catch {
                      /* fall through to focus */
                    }
                  }
                  el.focus();
                  el.click();
                }}
              >
                <svg
                  width="17"
                  height="17"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="3" y="4" width="18" height="18" rx="2" />
                  <line x1="16" y1="2" x2="16" y2="6" />
                  <line x1="8" y1="2" x2="8" y2="6" />
                  <line x1="3" y1="10" x2="21" y2="10" />
                </svg>
              </button>
              <input
                ref={historyDateInputRef}
                type="date"
                className="search-date-native"
                tabIndex={-1}
                aria-hidden="true"
                value={historyDateFilter}
                onChange={(e) => setHistoryDateFilter(e.target.value)}
              />
            </div>
          )}
        </div>
        <div className="toolbar-controls">
          {!isByDate && (
            <select
              className="toolbar-select"
              aria-label="Sort inventory"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value)}
            >
              <option value="default">Sort: Original Order</option>
              <option value="name-asc">Sort: Name (A–Z)</option>
              <option value="qty-desc">Sort: Highest Quantity</option>
              <option value="total-desc">Sort: Highest Amount</option>
            </select>
          )}
          {isByDate && (
            <>
              <select
                className="toolbar-select"
                aria-label="Filter transaction type"
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value)}
              >
                <option value="all">All Types (IN &amp; OUT)</option>
                <option value="IN">Stock IN Only</option>
                <option value="OUT">Stock OUT Only</option>
              </select>
              <button
                type="button"
                className="btn btn-danger-outline btn-sm clear-all-btn"
                onClick={onClearAll}
                title="Delete all items, transactions, and info notes"
              >
                Clear All
              </button>
            </>
          )}
          {isTypeDashboard && (
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={() => onClearHistoryType(historyTypeFilter)}
            >
              Clear Data
            </button>
          )}
          {hasUndo && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => onUndoHistoryClear(historyTypeFilter)}
            >
              Undo Deletion
            </button>
          )}
          <span className="count-badge">{countBadgeText}</span>
        </div>
      </div>

      {!isByDate && (
        <div className="inventory-add-bar" aria-label="Quick add item to Inventory">
          <div className="inventory-add-field inventory-add-qty">
            <label htmlFor="invAddQty">Qty</label>
            <div className="qty-stepper">
              <button
                type="button"
                className="qty-step-btn"
                id="invAddQtyMinus"
                aria-label="Decrease quantity"
                onClick={() => setAddQty(formatComma(Math.max(0, parseNum(addQty) - 1), 0))}
              >
                &minus;
              </button>
              <input
                ref={qtyInputRef}
                type="text"
                id="invAddQty"
                className="qty-step-input"
                inputMode="decimal"
                aria-label="Transaction quantity"
                value={addQty}
                onChange={(e) => setAddQty(e.target.value)}
                onBlur={() => setAddQty(formatComma(Math.max(0, parseNum(addQty)), 0))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    submitTransaction();
                  }
                }}
              />
              <button
                type="button"
                className="qty-step-btn"
                aria-label="Increase quantity"
                onClick={() => setAddQty(formatComma(Math.max(0, parseNum(addQty) + 1), 0))}
              >
                +
              </button>
            </div>
          </div>
          <div className="inventory-add-field inventory-add-name">
            <label htmlFor="invAddName">Item Name</label>
            <input
              ref={nameInputRef}
              type="text"
              id="invAddName"
              className="toolbar-input"
              list="itemNameSuggestions"
              placeholder="Enter item name..."
              autoComplete="off"
              value={addName}
              onChange={(e) => handleNameInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitTransaction();
                }
              }}
            />
          </div>
          <div className="inventory-add-field inventory-add-code">
            <label htmlFor="invAddCode">Name Code</label>
            <input
              type="text"
              id="invAddCode"
              className="toolbar-input"
              list="itemCodeSuggestions"
              placeholder="Code (optional)"
              autoComplete="off"
              value={addCode}
              onChange={(e) => handleCodeInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitTransaction();
                }
              }}
            />
          </div>
          <div className="inventory-add-field inventory-add-cost">
            <label htmlFor="invAddCost">Unit Cost</label>
            <input
              type="text"
              id="invAddCost"
              className="toolbar-input"
              inputMode="decimal"
              placeholder="0.00 (optional)"
              autoComplete="off"
              value={addCost}
              onChange={(e) => setAddCost(e.target.value)}
              onBlur={() => {
                if (addCost.trim() !== '') {
                  setAddCost(formatComma(Math.max(0, parseNum(addCost)), 2));
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  submitTransaction();
                }
              }}
            />
          </div>
          <div className="inventory-add-total">
            <span>Total</span>
            <strong>{formatComma(addPreviewTotal, 2)}</strong>
          </div>
          <div className="inventory-add-action">
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={submitTransaction}
            >
              + Add Item
            </button>
          </div>
        </div>
      )}

      <div id="inventoryPrintArea">
        <PrintDocument
          rows={printSheetRows}
          printDate={printDate}
          orientation={printOrientation}
        />

        {!isByDate ? (
          <div className="panel-table-wrap inventory-table-scroll">
            <table className="data-table" id="inventoryTable">
              <thead>
                <tr>
                  <th>No.</th>
                  <th>Qty</th>
                  <th>Name</th>
                  <th>Name Code</th>
                  <th>Unit Cost</th>
                  <th>Total Amount</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filteredInventory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty-state-cell">
                      {inventory.length === 0
                        ? 'No inventory items yet. Add items above or import a JSON backup.'
                        : 'No items match your search.'}
                    </td>
                  </tr>
                ) : (
                  filteredInventory.map(({ item, idx }, displayIndex) => (
                    <InventoryRow
                      key={`${item.name || ''}-${item.code || ''}-${idx}`}
                      item={item}
                      idx={idx}
                      displayIndex={displayIndex}
                      onQtyChange={onQtyChange}
                      onCostChange={onCostChange}
                      onRemove={onRemoveItem}
                    />
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="bydate-groups-wrap">
            {visibleHistoryGroups.length === 0 ? (
              <div className="bydate-empty-state">
                {historyData.allDatesCount === 0
                  ? 'No Stock IN or Stock OUT transactions yet. Record an item in All Items to start tracking.'
                  : historyDateFilter
                    ? `No transactions on ${historyDateFilter}.`
                    : 'No transactions match your search or filter.'}
              </div>
            ) : (
              visibleHistoryGroups.map((group) => (
                <div className="bydate-group" key={group.date}>
                  <div className="bydate-group-header">
                    <div className="bydate-group-title">
                      <span className="bydate-group-date">{group.date}</span>
                      {group.isToday && <span className="bydate-today-pill">Today</span>}
                      <span className="count-badge">
                        {group.rows.length} transaction{group.rows.length === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="bydate-group-summary">
                      {group.dateInUnits > 0 && (
                        <span className="tx-badge tx-badge-in">
                          IN: +{formatComma(group.dateInUnits, 0)}
                        </span>
                      )}
                      {group.dateOutUnits > 0 && (
                        <span className="tx-badge tx-badge-out">
                          OUT: &minus;{formatComma(group.dateOutUnits, 0)}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="panel-table-wrap">
                    <table
                      className={`data-table bydate-group-table${showTypeCol ? ' has-type-col' : ''}`}
                    >
                      <thead>
                        <tr>
                          <th>No.</th>
                          {showTypeCol && <th>Type</th>}
                          <th>Qty</th>
                          <th>Name</th>
                          <th>Name Code</th>
                          <th>Unit Cost</th>
                          <th>Total</th>
                          <th>Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {group.rows.map(({ row, type }, displayIdx) => {
                          const qty = Math.max(0, parseNum(row.quantity));
                          const cost = Math.max(0, parseNum(row.cost));
                          const total = qty * cost;
                          const rowDate = row.date || group.date;
                          const dateLabel = row.time ? `${rowDate} · ${row.time}` : rowDate;

                          return (
                            <tr key={`${group.date}-${displayIdx}-${row.name || ''}`}>
                              <td>{displayIdx + 1}</td>
                              {showTypeCol && (
                                <td>
                                  <span
                                    className={`tx-badge ${
                                      type === 'OUT' ? 'tx-badge-out' : 'tx-badge-in'
                                    }`}
                                  >
                                    {type}
                                  </span>
                                </td>
                              )}
                              <td className="cell-text qty-col">
                                {type === 'OUT' ? '−' : '+'}
                                {formatComma(qty, 0)}
                              </td>
                              <td className="cell-text">{row.name || ''}</td>
                              <td className="cell-text">{row.code || ''}</td>
                              <td className="cell-text cost-col">{formatComma(cost, 2)}</td>
                              <td className="cell-text total-col">{formatComma(total, 2)}</td>
                              <td className="cell-text">{dateLabel}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        <div className="grand-total-footer">
          <span className="grand-total-meta">
            {isByDate
              ? `IN: +${formatComma(visibleHistoryTotals.totalInUnits, 0)} · OUT: −${formatComma(
                  visibleHistoryTotals.totalOutUnits,
                  0
                )} · Net: ${formatComma(visibleHistoryTotals.netUnits, 0)} units`
              : `${formatComma(inventoryTotals.units, 0)} total units`}
          </span>
          <span>
            Grand Total:{' '}
            <strong>
              {formatComma(isByDate ? visibleHistoryTotals.netValue : inventoryTotals.grand, 2)}
            </strong>
          </span>
        </div>
      </div>

      <div className="panel-footer print-footer">
        <button type="button" className="btn btn-info" onClick={handleSaveExcel}>
          Save As Excel (.xls)
        </button>
        <button type="button" className="btn btn-success" onClick={handlePrint}>
          Print Sheet
        </button>
      </div>

      <datalist id="itemNameSuggestions">
        {suggestions.names.map((s) => (
          <option key={s.value} value={s.value} label={s.label || undefined} />
        ))}
      </datalist>
      <datalist id="itemCodeSuggestions">
        {suggestions.codes.map((s) => (
          <option key={s.value} value={s.value} label={s.label || undefined} />
        ))}
      </datalist>

      {printPreviewOpen &&
        createPortal(
          <div
            className="print-preview-overlay"
            role="dialog"
            aria-modal="true"
            aria-label="Print preview"
          >
            <div className="print-preview-window">
              <div className="print-preview-head">
                <strong>Print Preview</strong>
                <div className="print-preview-head-right">
                  <div
                    className="print-orientation-picker"
                    role="group"
                    aria-label="Print orientation"
                  >
                    <span>Orientation</span>
                    <div className="print-orientation-toggle">
                      <button
                        type="button"
                        className={`print-orientation-btn${
                          printOrientation === 'portrait' ? ' active' : ''
                        }`}
                        aria-pressed={printOrientation === 'portrait'}
                        onClick={() => {
                          setPrintOrientation('portrait');
                          setPreviewPage(0);
                        }}
                      >
                        Portrait
                      </button>
                      <button
                        type="button"
                        className={`print-orientation-btn${
                          printOrientation === 'landscape' ? ' active' : ''
                        }`}
                        aria-pressed={printOrientation === 'landscape'}
                        onClick={() => {
                          setPrintOrientation('landscape');
                          setPreviewPage(0);
                        }}
                      >
                        Landscape
                      </button>
                    </div>
                  </div>
                  {isByDate && (
                    <label className="print-date-picker">
                      <span>Print date</span>
                      <select
                        className="toolbar-select print-date-select"
                        value={printDateFilter}
                        onChange={(e) => setPrintDateFilter(e.target.value)}
                      >
                        <option value="today">Today ({today})</option>
                        <option value="all">All dates</option>
                        {historyDateOptions
                          .filter((date) => date !== today)
                          .map((date) => (
                            <option key={date} value={date}>
                              {date}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <button
                    type="button"
                    className="print-preview-close"
                    aria-label="Close print preview"
                    onClick={() => setPrintPreviewOpen(false)}
                  >
                    &times;
                  </button>
                </div>
              </div>
              <div className="print-preview-page" ref={previewPageRef}>
                <div
                  className="print-preview-scaler"
                  style={{
                    width: `${printPagePx.width * previewScale}px`,
                    height: `${printPagePx.height * previewScale}px`
                  }}
                >
                  <div
                    className={`print-preview-sheet${
                      printOrientation === 'landscape'
                        ? ' print-preview-sheet--landscape'
                        : ''
                    }`}
                    style={{ transform: `scale(${previewScale})` }}
                  >
                    <PrintDocument
                      rows={printSheetRows}
                      printDate={printDate}
                      preview
                      page={previewPage}
                      orientation={printOrientation}
                    />
                  </div>
                </div>
              </div>
              <div className="print-preview-actions">
                <div className="print-preview-pager">
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={previewPage <= 0}
                    onClick={() => setPreviewPage((p) => Math.max(0, p - 1))}
                  >
                    Previous
                  </button>
                  <span>
                    Page {previewPage + 1} of {printTotalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    disabled={previewPage >= printTotalPages - 1}
                    onClick={() =>
                      setPreviewPage((p) => Math.min(printTotalPages - 1, p + 1))
                    }
                  >
                    Next
                  </button>
                </div>
                <div className="print-preview-action-buttons">
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setPrintPreviewOpen(false)}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    className="btn btn-success"
                    onClick={() => window.print()}
                  >
                    Print / Save as PDF
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </section>
  );
}
