import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  parseNum,
  formatComma,
  getLocalDateString,
  getLocalTimeString
} from './format.js';
import {
  INVENTORY_KEY,
  RECORDS_KEY,
  INFO_KEY,
  HISTORY_UNDO_KEY,
  readStorageJSON,
  writeStorageJSON,
  findInventoryItemSmart,
  syncInventoryToInfoRows,
  reconcileInventoryToByDate,
  updateCostInByDateRecords,
  removeItemFromByDateRecords,
  saveTextFileWithPicker
} from './utils/inventorySync.js';
import Header from './components/Header.jsx';
import Dashboard from './components/Dashboard.jsx';
import InventoryPanel from './components/InventoryPanel.jsx';
import InfoPanel from './components/InfoPanel.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import Lightbox from './components/Lightbox.jsx';
import ToastContainer from './components/ToastContainer.jsx';
import CloudSyncModal from './components/CloudSyncModal.jsx';
import {
  getCloudConfig,
  saveCloudConfig,
  fetchCloudState,
  pushCloudState,
  stateHasData
} from './utils/cloudSync.js';

export default function App() {
  const [activeView, setActiveView] = useState('hero');

  const [inventory, setInventory] = useState(() => {
    const list = readStorageJSON(INVENTORY_KEY, []);
    return Array.isArray(list) ? list : [];
  });

  const [records, setRecords] = useState(() => {
    const rawInv = readStorageJSON(INVENTORY_KEY, []);
    const inv = Array.isArray(rawInv) ? rawInv : [];
    const rawRec = readStorageJSON(RECORDS_KEY, {});
    const rec = rawRec && !Array.isArray(rawRec) ? rawRec : {};
    const { records: reconciled, changed } = reconcileInventoryToByDate(inv, rec);
    if (changed) writeStorageJSON(RECORDS_KEY, reconciled);
    return reconciled;
  });

  const [infoRows, setInfoRows] = useState(() => {
    const rawInv = readStorageJSON(INVENTORY_KEY, []);
    const inv = Array.isArray(rawInv) ? rawInv : [];
    const rawInfo = readStorageJSON(INFO_KEY, []);
    const info = Array.isArray(rawInfo) ? rawInfo : [];
    const synced = syncInventoryToInfoRows(inv, info);
    writeStorageJSON(INFO_KEY, synced);
    return synced;
  });

  const [historyUndo, setHistoryUndo] = useState(() => {
    const state = readStorageJSON(HISTORY_UNDO_KEY, {});
    return state && !Array.isArray(state) ? state : {};
  });

  const [toasts, setToasts] = useState([]);
  const [dialog, setDialog] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [cloudConfig, setCloudConfig] = useState(() => getCloudConfig());
  const [cloudStatus, setCloudStatus] = useState(() =>
    getCloudConfig() ? 'Syncing...' : 'Not Connected'
  );
  const [cloudModalOpen, setCloudModalOpen] = useState(false);

  const latestStateRef = useRef({ inventory, records, infoRows, historyUndo });
  latestStateRef.current = { inventory, records, infoRows, historyUndo };
  const cloudConfigRef = useRef(cloudConfig);
  cloudConfigRef.current = cloudConfig;
  const cloudUpdatedAtRef = useRef('');
  const cloudPushTimerRef = useRef(null);
  const cloudRetryTimerRef = useRef(null);
  const pendingCloudRef = useRef(null);

  const showToast = useCallback((message, type = '') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2600);
  }, []);

  const showConfirm = useCallback((message, options = {}) => {
    const alertOnly = Boolean(options.alertOnly);
    return new Promise((resolve) => {
      setDialog({
        title: options.title || (alertOnly ? 'Notice' : 'Please Confirm'),
        message,
        alertOnly,
        okText: options.okText || (alertOnly ? 'OK' : 'Yes'),
        resolve
      });
    });
  }, []);

  const showAlert = useCallback(
    (message, title) => showConfirm(message, { alertOnly: true, title: title || 'Notice' }),
    [showConfirm]
  );

  const handleResolveDialog = useCallback(
    (result) => {
      if (dialog?.resolve) dialog.resolve(result);
      setDialog(null);
    },
    [dialog]
  );

  const pushToCloudBackground = useCallback((cfg, stateSnapshot, immediate = false) => {
    if (!cfg) return;
    pendingCloudRef.current = stateSnapshot;

    if (cloudPushTimerRef.current) {
      clearTimeout(cloudPushTimerRef.current);
      cloudPushTimerRef.current = null;
    }
    if (cloudRetryTimerRef.current) {
      clearTimeout(cloudRetryTimerRef.current);
      cloudRetryTimerRef.current = null;
    }

    const run = () => {
      cloudPushTimerRef.current = null;
      const target = pendingCloudRef.current;
      if (!target) return;

      setCloudStatus('Saving...');
      pushCloudState(cfg, target)
        .then((saved) => {
          if (saved && saved.updatedAt) cloudUpdatedAtRef.current = saved.updatedAt;
          if (pendingCloudRef.current === target) {
            pendingCloudRef.current = null;
            setCloudStatus('Cloud Synced');
          } else {
            // A newer change arrived while saving — send it right away.
            cloudPushTimerRef.current = setTimeout(run, 150);
          }
        })
        .catch(() => {
          setCloudStatus(navigator.onLine ? 'Cloud Error' : 'Offline (Local)');
          // Keep the change queued and retry automatically while online.
          if (navigator.onLine) {
            cloudRetryTimerRef.current = setTimeout(run, 5000);
          }
        });
    };

    if (immediate) {
      run();
      return;
    }

    setCloudStatus('Saving...');
    cloudPushTimerRef.current = setTimeout(run, 400);
  }, []);

  const pullOrSeedCloud = useCallback(
    async (cfg, quiet = true) => {
      if (!cfg) {
        setCloudStatus('Not Connected');
        return false;
      }
      // Never overwrite changes that are still waiting to be uploaded.
      if (pendingCloudRef.current) {
        return false;
      }
      setCloudStatus('Syncing...');
      try {
        const cloud = await fetchCloudState(cfg);
        const local = latestStateRef.current;

        if (cloud && cloud.updatedAt && cloud.updatedAt === cloudUpdatedAtRef.current) {
          setCloudStatus('Cloud Synced');
          return true;
        }
        if (cloud) cloudUpdatedAtRef.current = cloud.updatedAt || '';

        if (cloud && stateHasData(cloud)) {
          const { records: reconciledRec } = reconcileInventoryToByDate(
            cloud.inventory,
            cloud.byDateRecords
          );
          const syncedInfo = syncInventoryToInfoRows(cloud.inventory, cloud.infoRows);
          writeStorageJSON(INVENTORY_KEY, cloud.inventory);
          writeStorageJSON(RECORDS_KEY, reconciledRec);
          writeStorageJSON(INFO_KEY, syncedInfo);
          writeStorageJSON(HISTORY_UNDO_KEY, cloud.historyUndo || {});
          setInventory(cloud.inventory);
          setRecords(reconciledRec);
          setInfoRows(syncedInfo);
          setHistoryUndo(cloud.historyUndo || {});
          setCloudStatus('Cloud Synced');
          if (!quiet) showToast('Synced latest data from cloud!', 'success');
          return true;
        }

        if (
          stateHasData({
            inventory: local.inventory,
            byDateRecords: local.records,
            infoRows: local.infoRows
          })
        ) {
          const saved = await pushCloudState(cfg, {
            inventory: local.inventory,
            byDateRecords: local.records,
            infoRows: local.infoRows,
            historyUndo: local.historyUndo
          });
          if (saved && saved.updatedAt) cloudUpdatedAtRef.current = saved.updatedAt;
          setCloudStatus('Cloud Synced');
          if (!quiet) showToast('Uploaded local data to cloud!', 'success');
          return true;
        }

        setCloudStatus('Cloud Synced');
        if (!quiet) showToast('Connected to cloud database!', 'success');
        return true;
      } catch (err) {
        setCloudStatus(navigator.onLine ? 'Cloud Error' : 'Offline (Local)');
        if (!quiet) {
          await showAlert(
            `Could not connect to Supabase: ${err?.message || 'Check URL, Anon Key, and table schema.'}`
          );
        }
        return false;
      }
    },
    [showAlert, showToast]
  );

  // Pull the latest cloud data on open, when the tab regains focus, when the
  // device goes back online, and every 20 seconds while visible.
  useEffect(() => {
    if (!cloudConfig) return undefined;

    pullOrSeedCloud(cloudConfig, true);

    const refresh = () => {
      // If a change is still queued, push it first so nothing gets lost.
      if (pendingCloudRef.current) {
        pushToCloudBackground(cloudConfigRef.current, pendingCloudRef.current, true);
        return;
      }
      pullOrSeedCloud(cloudConfig, true);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refresh();
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh();
    }, 20000);

    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [cloudConfig, pullOrSeedCloud, pushToCloudBackground]);

  // Make sure a change made seconds before closing the tab still reaches Supabase.
  useEffect(() => {
    const flushPending = () => {
      const cfg = cloudConfigRef.current;
      const target = pendingCloudRef.current;
      if (!cfg || !target) return;
      if (cloudPushTimerRef.current) {
        clearTimeout(cloudPushTimerRef.current);
        cloudPushTimerRef.current = null;
      }
      if (cloudRetryTimerRef.current) {
        clearTimeout(cloudRetryTimerRef.current);
        cloudRetryTimerRef.current = null;
      }
      pushCloudState(cfg, target, { keepalive: true })
        .then((saved) => {
          if (saved && saved.updatedAt) cloudUpdatedAtRef.current = saved.updatedAt;
          // Only drop the queued change when it actually reached the database.
          if (pendingCloudRef.current === target) pendingCloudRef.current = null;
        })
        .catch(() => {
          // Keep it queued; the next open will upload it again.
        });
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushPending();
    };

    window.addEventListener('pagehide', flushPending);
    window.addEventListener('beforeunload', flushPending);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushPending);
      window.removeEventListener('beforeunload', flushPending);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const syncNow = useCallback(async () => {
    const cfg = cloudConfigRef.current;
    if (!cfg) {
      await showAlert('Connect a Supabase project first.');
      return false;
    }
    return pullOrSeedCloud(cfg, false);
  }, [pullOrSeedCloud, showAlert]);

  const persistAll = useCallback(
    (nextInv, nextRec, nextInfo, nextUndoOverride) => {
      if (nextInv !== undefined) {
        if (!writeStorageJSON(INVENTORY_KEY, nextInv)) {
          showAlert('Browser storage is full or unavailable. Try exporting a JSON backup.');
          return false;
        }
        setInventory(nextInv);
      }
      if (nextRec !== undefined) {
        if (!writeStorageJSON(RECORDS_KEY, nextRec)) {
          showAlert('Browser storage is full or unavailable. Try exporting a JSON backup.');
          return false;
        }
        setRecords(nextRec);
      }
      if (nextInfo !== undefined) {
        if (!writeStorageJSON(INFO_KEY, nextInfo)) {
          showAlert('Browser storage is full or unavailable. Try exporting a JSON backup or removing large photos.');
          return false;
        }
        setInfoRows(nextInfo);
      }

      if (cloudConfig) {
        const cur = latestStateRef.current;
        pushToCloudBackground(cloudConfig, {
          inventory: nextInv !== undefined ? nextInv : cur.inventory,
          byDateRecords: nextRec !== undefined ? nextRec : cur.records,
          infoRows: nextInfo !== undefined ? nextInfo : cur.infoRows,
          historyUndo: nextUndoOverride !== undefined ? nextUndoOverride : cur.historyUndo
        });
      }
      return true;
    },
    [cloudConfig, pushToCloudBackground, showAlert]
  );

  const appendTransaction = useCallback((baseRecords, tx) => {
    const date = getLocalDateString();
    const time = getLocalTimeString();
    const existingDay = Array.isArray(baseRecords[date]) ? baseRecords[date] : [];
    return {
      ...baseRecords,
      [date]: [
        ...existingDay,
        {
          type: tx.type === 'OUT' ? 'OUT' : 'IN',
          quantity: Math.max(0, parseNum(tx.quantity)),
          name: String(tx.name || '').trim(),
          code: String(tx.code || '').trim(),
          cost: Math.max(0, parseNum(tx.cost)),
          date,
          time,
          // Marks a real user-recorded movement (shown on printed sheets).
          // Auto-reconciled rows created when encoding inventory are excluded.
          manual: true
        }
      ]
    };
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeView]);

  const handleRecordTransaction = async ({
    type,
    qty,
    name,
    code,
    rawCost,
    focusQty,
    focusName
  }) => {
    if (!name && !code) {
      await showAlert('Please enter an Item Name or Name Code first.');
      focusName?.();
      return false;
    }

    if (qty <= 0) {
      await showAlert('Please enter a quantity greater than 0.');
      focusQty?.();
      return false;
    }

    const nextInv = inventory.map((item) => ({ ...item }));
    const existing = findInventoryItemSmart(nextInv, name, code);

    if (type === 'OUT') {
      if (!existing) {
        await showAlert(`Cannot record Stock OUT: "${name || code}" is not in Inventory.`);
        focusName?.();
        return false;
      }

      const available = Math.max(0, parseNum(existing.qty));
      const itemLabel = existing.name || existing.code || name || code;
      if (available <= 0) {
        await showAlert(`Insufficient stock for "${itemLabel}". Available stock is 0.`);
        return false;
      }
      if (qty > available) {
        await showAlert(
          `Insufficient stock for "${itemLabel}". Available: ${formatComma(
            available,
            0
          )}, requested OUT: ${formatComma(qty, 0)}.`
        );
        focusQty?.();
        return false;
      }

      const txCost = rawCost === '' ? parseNum(existing.cost) : Math.max(0, parseNum(rawCost));
      existing.qty = available - qty;
      existing.total = existing.qty * parseNum(existing.cost);

      const nextRec = appendTransaction(records, {
        type: 'OUT',
        name: existing.name,
        code: existing.code,
        quantity: qty,
        cost: txCost
      });
      const nextInfo = syncInventoryToInfoRows(nextInv, infoRows);
      if (!persistAll(nextInv, nextRec, nextInfo)) return false;

      showToast(
        `Stock OUT: −${formatComma(qty, 0)} "${itemLabel}" (Remaining: ${formatComma(
          existing.qty,
          0
        )}).`,
        'success'
      );
      return true;
    }

    const cost =
      rawCost === '' && existing
        ? parseNum(existing.cost)
        : Math.max(0, parseNum(rawCost));
    const targetName = existing ? existing.name : name;
    const targetCode = existing ? existing.code : code;

    if (existing) {
      existing.qty = parseNum(existing.qty) + qty;
      if (rawCost !== '') existing.cost = cost;
      existing.total = existing.qty * parseNum(existing.cost);
    } else {
      nextInv.push({
        name: targetName,
        code: targetCode,
        qty,
        cost,
        total: qty * cost
      });
    }

    const nextRec = appendTransaction(records, {
      type: 'IN',
      name: targetName,
      code: targetCode,
      quantity: qty,
      cost
    });
    const nextInfo = syncInventoryToInfoRows(nextInv, infoRows);
    if (!persistAll(nextInv, nextRec, nextInfo)) return false;

    const label = targetName || targetCode;
    showToast(
      existing
        ? `Stock IN: +${formatComma(qty, 0)} "${label}" (Total: ${formatComma(
            existing.qty,
            0
          )}).`
        : `Stock IN: Added "${label}" (+${formatComma(qty, 0)}) & synced to Info.`,
      'success'
    );
    return true;
  };

  const handleQtyChange = (index, rawNextQty, isStepper) => {
    const nextInv = inventory.map((item) => ({ ...item }));
    const item = nextInv[index];
    if (!item) return;

    const oldQty = parseNum(item.qty);
    if (isStepper && rawNextQty < 0) {
      showToast(
        `Insufficient stock for "${item.name || item.code || 'item'}". Available stock is 0.`,
        'error'
      );
      return;
    }
    if (rawNextQty < 0) {
      showToast(
        `Insufficient stock for "${item.name || item.code || 'item'}". Available: ${formatComma(
          oldQty,
          0
        )}.`,
        'error'
      );
      return;
    }

    const nextQty = Math.max(0, rawNextQty);
    const delta = nextQty - oldQty;
    if (delta === 0) return;

    const cost = parseNum(item.cost);
    item.qty = nextQty;
    item.total = nextQty * cost;

    const nextRec = appendTransaction(records, {
      type: delta > 0 ? 'IN' : 'OUT',
      name: item.name,
      code: item.code,
      quantity: Math.abs(delta),
      cost
    });
    const nextInfo = syncInventoryToInfoRows(nextInv, infoRows);
    persistAll(nextInv, nextRec, nextInfo);
  };

  const handleCostChange = (index, rawNextCost) => {
    const nextInv = inventory.map((item) => ({ ...item }));
    const item = nextInv[index];
    if (!item) return;

    const nextCost = Math.max(0, rawNextCost);
    item.cost = nextCost;
    item.total = parseNum(item.qty) * nextCost;

    const { records: nextRec, changed } = updateCostInByDateRecords(
      records,
      item.name,
      item.code,
      nextCost
    );
    const nextInfo = syncInventoryToInfoRows(nextInv, infoRows);
    persistAll(nextInv, changed ? nextRec : undefined, nextInfo);
  };

  const handleRemoveItem = async (index) => {
    const targetItem = inventory[index];
    if (!targetItem) return;

    const label = targetItem.name || targetItem.code || 'this item';
    const confirmed = await showConfirm(
      `Remove "${label}" from Inventory? This will also remove its records from By Date (History) and Info.`
    );
    if (!confirmed) return;

    const nextInv = inventory.filter((_, i) => i !== index);
    const nextRec = removeItemFromByDateRecords(records, targetItem.name, targetItem.code);
    const nextInfo = syncInventoryToInfoRows(nextInv, infoRows);

    if (!persistAll(nextInv, nextRec, nextInfo)) return;
    showToast('Item removed from Inventory, By Date & Info.', 'success');
  };

  const handleClearAll = async () => {
    const transactionCount = Object.keys(records || {}).reduce(
      (total, date) => total + (Array.isArray(records[date]) ? records[date].length : 0),
      0
    );

    if (inventory.length === 0 && transactionCount === 0 && infoRows.length === 0) {
      await showAlert('Inventory is already empty.');
      return;
    }

    const confirmed = await showConfirm(
      `Delete ALL data? This will remove ${inventory.length} item${
        inventory.length === 1 ? '' : 's'
      }, ${transactionCount} transaction${transactionCount === 1 ? '' : 's'}, and ${
        infoRows.length
      } info note${infoRows.length === 1 ? '' : 's'}. This cannot be undone.`,
      { title: 'Clear All Data', okText: 'Clear All' }
    );
    if (!confirmed) return;

    writeStorageJSON(HISTORY_UNDO_KEY, {});
    setHistoryUndo({});
    if (!persistAll([], {}, [], {})) return;
    showToast('All inventory data cleared.', 'success');
  };

  const handleClearHistoryType = async (targetType) => {
    if (targetType !== 'IN' && targetType !== 'OUT') return;
    const hiddenField = targetType === 'IN' ? 'hiddenFromInView' : 'hiddenFromOutView';
    const batchField = targetType === 'IN' ? 'inClearedBatch' : 'outClearedBatch';

    let matchCount = 0;
    Object.keys(records).forEach((d) => {
      const rows = Array.isArray(records[d]) ? records[d] : [];
      rows.forEach((r) => {
        const rowType = r && r.type === 'OUT' ? 'OUT' : 'IN';
        if (rowType === targetType && !r[hiddenField]) matchCount++;
      });
    });

    if (matchCount === 0) {
      await showAlert(`No Stock ${targetType} records to clear.`);
      return;
    }

    const otherType = targetType === 'IN' ? 'OUT' : 'IN';
    const confirmed = await showConfirm(
      `Clear all ${matchCount} Stock ${targetType} record${
        matchCount === 1 ? '' : 's'
      } from this dashboard? All Types transaction history, main inventory, item quantities, and Stock ${otherType} records will remain intact.`,
      { title: `Clear Stock ${targetType} Data`, okText: 'Clear Data' }
    );
    if (!confirmed) return;

    const batchId = Date.now();
    const nextRec = {};
    Object.keys(records).forEach((d) => {
      const rows = Array.isArray(records[d]) ? records[d] : [];
      nextRec[d] = rows.map((r) => {
        const rowType = r && r.type === 'OUT' ? 'OUT' : 'IN';
        if (rowType === targetType && !r[hiddenField]) {
          return { ...r, [hiddenField]: true, [batchField]: batchId };
        }
        return r;
      });
    });

    const nextUndo = { ...historyUndo, [targetType]: batchId };
    writeStorageJSON(HISTORY_UNDO_KEY, nextUndo);
    setHistoryUndo(nextUndo);
    if (!persistAll(undefined, nextRec, undefined, nextUndo)) return;
    showToast(
      `Cleared Stock ${targetType} dashboard. You can click "Undo Deletion" to restore.`,
      'success'
    );
  };

  const handleUndoHistoryClear = (targetType) => {
    if (targetType !== 'IN' && targetType !== 'OUT') return;
    const batchId = historyUndo?.[targetType];
    if (!batchId) return;

    const hiddenField = targetType === 'IN' ? 'hiddenFromInView' : 'hiddenFromOutView';
    const batchField = targetType === 'IN' ? 'inClearedBatch' : 'outClearedBatch';
    let restoredCount = 0;

    const nextRec = {};
    Object.keys(records).forEach((d) => {
      const rows = Array.isArray(records[d]) ? records[d] : [];
      nextRec[d] = rows.map((r) => {
        if (r && r[batchField] === batchId) {
          restoredCount++;
          const copy = { ...r };
          delete copy[hiddenField];
          delete copy[batchField];
          return copy;
        }
        return r;
      });
    });

    const nextUndo = { ...historyUndo };
    delete nextUndo[targetType];
    writeStorageJSON(HISTORY_UNDO_KEY, nextUndo);
    setHistoryUndo(nextUndo);
    if (!persistAll(undefined, nextRec, undefined, nextUndo)) return;
    showToast(
      restoredCount
        ? `Restored ${restoredCount} Stock ${targetType} record${restoredCount === 1 ? '' : 's'}.`
        : `Nothing to restore for Stock ${targetType}.`,
      'success'
    );
  };

  const handleExportBackup = async () => {
    const payload = {
      app: 'Tabuko Energy Network Corporation - Inventory System',
      version: 1,
      exportedAt: new Date().toISOString(),
      inventory,
      byDateRecords: records,
      infoRows
    };

    const saved = await saveTextFileWithPicker(
      JSON.stringify(payload, null, 2),
      `tabuko-backup-${getLocalDateString()}.json`,
      'application/json',
      '.json',
      'JSON Backup',
      showAlert
    );
    if (saved) showToast('Backup exported!', 'success');
  };

  const handleImportBackup = async (file) => {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object') {
        await showAlert('Invalid backup file format.');
        return;
      }

      const nextInv = Array.isArray(data.inventory) ? data.inventory : [];
      const rawRec =
        data.byDateRecords &&
        typeof data.byDateRecords === 'object' &&
        !Array.isArray(data.byDateRecords)
          ? data.byDateRecords
          : {};
      const rawInfo = Array.isArray(data.infoRows) ? data.infoRows : [];

      const confirmed = await showConfirm(
        'Import this backup? Existing data in this browser will be replaced.'
      );
      if (!confirmed) return;

      const { records: reconciledRec } = reconcileInventoryToByDate(nextInv, rawRec);
      const syncedInfo = syncInventoryToInfoRows(nextInv, rawInfo);

      writeStorageJSON(HISTORY_UNDO_KEY, {});
      setHistoryUndo({});
      if (!persistAll(nextInv, reconciledRec, syncedInfo, {})) return;
      showToast('Backup restored successfully!', 'success');
    } catch {
      await showAlert('Could not read the backup file. Make sure it is a valid .json backup.');
    }
  };

  return (
    <>
      <Header
        activeView={activeView}
        onNavigate={setActiveView}
        cloudStatus={cloudStatus}
        onOpenCloudSync={() => setCloudModalOpen(true)}
      />
      <ConfirmDialog dialog={dialog} onResolve={handleResolveDialog} />
      <Lightbox lightbox={lightbox} onClose={() => setLightbox(null)} />
      <ToastContainer toasts={toasts} />

      <main>
        {activeView === 'hero' && (
          <Dashboard
            inventory={inventory}
            infoRows={infoRows}
            onNavigate={setActiveView}
          />
        )}

        {activeView === 'inventory' && (
          <InventoryPanel
            inventory={inventory}
            records={records}
            historyUndo={historyUndo}
            onRecordTransaction={handleRecordTransaction}
            onQtyChange={handleQtyChange}
            onCostChange={handleCostChange}
            onRemoveItem={handleRemoveItem}
            onClearAll={handleClearAll}
            onClearHistoryType={handleClearHistoryType}
            onUndoHistoryClear={handleUndoHistoryClear}
            onClose={() => setActiveView('hero')}
            showConfirm={showConfirm}
            showAlert={showAlert}
            showToast={showToast}
          />
        )}

        {activeView === 'info' && (
          <InfoPanel
            infoRows={infoRows}
            onUpdateInfoRows={(nextInfo) => persistAll(undefined, undefined, nextInfo)}
            onClose={() => setActiveView('hero')}
            onOpenLightbox={(src, caption) => setLightbox({ src, caption })}
            showConfirm={showConfirm}
            showAlert={showAlert}
            showToast={showToast}
          />
        )}
      </main>

      <CloudSyncModal
        open={cloudModalOpen}
        config={cloudConfig}
        cloudStatus={cloudStatus}
        onClose={() => setCloudModalOpen(false)}
        onSyncNow={syncNow}
        onSaveConfig={async (nextCfg) => {
          saveCloudConfig(nextCfg);
          const loaded = getCloudConfig();
          setCloudConfig(loaded);
          const ok = await pullOrSeedCloud(loaded, false);
          if (ok) setCloudModalOpen(false);
        }}
        onDisconnect={() => {
          saveCloudConfig(null);
          setCloudConfig(null);
          setCloudStatus('Not Connected');
          setCloudModalOpen(false);
          showToast('Disconnected from cloud database.', 'success');
        }}
      />
    </>
  );
}
