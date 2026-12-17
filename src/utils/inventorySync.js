import {
  parseNum,
  formatComma,
  getLocalDateString,
  getLocalTimeString,
  makeItemKey
} from '../format.js';

export const INVENTORY_KEY = 'tabuko-inventory';
export const RECORDS_KEY = 'tabuko-by-date-records';
export const INFO_KEY = 'tabuko-info-rows';
export const HISTORY_UNDO_KEY = 'tabuko-history-undo';

export function readStorageJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function writeStorageJSON(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function escapeHTML(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function findInventoryItem(inventory, name, code) {
  const n = String(name || '').trim().toLowerCase();
  const c = String(code || '').trim().toLowerCase();
  return inventory.find(
    (item) =>
      String(item.name || '').trim().toLowerCase() === n &&
      String(item.code || '').trim().toLowerCase() === c
  );
}

export function findInventoryItemSmart(inventory, name, code) {
  const exact = findInventoryItem(inventory, name, code);
  if (exact) return exact;

  const n = String(name || '').trim().toLowerCase();
  const c = String(code || '').trim().toLowerCase();
  if (n && !c) {
    return inventory.find((item) => String(item.name || '').trim().toLowerCase() === n);
  }
  if (c && !n) {
    return inventory.find((item) => String(item.code || '').trim().toLowerCase() === c);
  }
  return undefined;
}

export function syncInventoryToInfoRows(inventory, existingInfo) {
  const existingByKey = new Map();
  const manualRows = [];

  (Array.isArray(existingInfo) ? existingInfo : []).forEach((row) => {
    if (row && row.itemKey) {
      if (!existingByKey.has(row.itemKey)) existingByKey.set(row.itemKey, []);
      existingByKey.get(row.itemKey).push(row);
    } else if (row && (String(row.text || '').trim() || row.pic)) {
      manualRows.push({
        id: row.id || `manual-${Math.random().toString(36).slice(2, 9)}`,
        text: String(row.text || ''),
        pic: String(row.pic || '')
      });
    }
  });

  const syncedRows = [];
  const occurrence = new Map();
  const usedIds = new Set(manualRows.map((r) => r.id));

  (Array.isArray(inventory) ? inventory : []).forEach((item) => {
    const name = String(item.name || '').trim();
    const code = String(item.code || '').trim();
    if (!name && !code) return;
    const key = makeItemKey(name, code);
    const count = (occurrence.get(key) || 0) + 1;
    occurrence.set(key, count);

    const queue = existingByKey.get(key) || [];
    const prev = queue.shift();
    const baseId = `item-${key}`;
    let id =
      prev && prev.id && !usedIds.has(prev.id)
        ? prev.id
        : count === 1
          ? baseId
          : `${baseId}#${count}`;
    let suffix = count;
    while (usedIds.has(id)) {
      suffix += 1;
      id = `${baseId}#${suffix}`;
    }
    usedIds.add(id);

    syncedRows.push({
      id,
      itemKey: key,
      name,
      code,
      qty: parseNum(item.qty),
      cost: parseNum(item.cost),
      total: parseNum(item.total),
      text: prev ? String(prev.text || '') : '',
      pic: prev ? String(prev.pic || '') : ''
    });
  });

  return [...syncedRows, ...manualRows];
}

/**
 * Ensures net quantities in byDateRecords match current All Items inventory.
 * Appends an IN or OUT reconciliation transaction for any item whose net history differs.
 */
export function reconcileInventoryToByDate(inventory, records) {
  const nextRecords = {};
  Object.keys(records || {}).forEach((d) => {
    if (Array.isArray(records[d])) {
      nextRecords[d] = records[d].map((r) => ({ ...r }));
    }
  });

  const netByKey = new Map();
  Object.keys(nextRecords).forEach((d) => {
    nextRecords[d].forEach((r) => {
      const key = makeItemKey(r.name, r.code);
      const q = Math.max(0, parseNum(r.quantity));
      const signed = r.type === 'OUT' ? -q : q;
      netByKey.set(key, (netByKey.get(key) || 0) + signed);
    });
  });

  const today = getLocalDateString();
  const time = getLocalTimeString();
  let changed = false;

  // Multiple inventory rows can share the same name + code (e.g. repeated
  // entries from a printed list). History is tracked per name + code, so
  // reconcile against the combined quantity of those rows.
  const inventoryByKey = new Map();
  (Array.isArray(inventory) ? inventory : []).forEach((item) => {
    const name = String(item.name || '').trim();
    const code = String(item.code || '').trim();
    if (!name && !code) return;

    const key = makeItemKey(name, code);
    const qty = Math.max(0, parseNum(item.qty));
    const prev = inventoryByKey.get(key);
    if (prev) {
      prev.qty += qty;
      if (!prev.cost && parseNum(item.cost) > 0) {
        prev.cost = Math.max(0, parseNum(item.cost));
      }
    } else {
      inventoryByKey.set(key, {
        name,
        code,
        qty,
        cost: Math.max(0, parseNum(item.cost))
      });
    }
  });

  inventoryByKey.forEach((entry, key) => {
    const invQty = entry.qty;
    const netQty = netByKey.get(key) || 0;
    const diff = invQty - netQty;

    if (Math.abs(diff) > 0.001) {
      if (!Array.isArray(nextRecords[today])) nextRecords[today] = [];
      nextRecords[today].push({
        type: diff > 0 ? 'IN' : 'OUT',
        quantity: Math.abs(diff),
        name: entry.name,
        code: entry.code,
        cost: entry.cost,
        date: today,
        time
      });
      netByKey.set(key, invQty);
      changed = true;
    }
  });

  return { records: nextRecords, changed };
}

export function updateCostInByDateRecords(records, name, code, newCost) {
  const targetKey = makeItemKey(name, code);
  const costVal = Math.max(0, parseNum(newCost));
  const nextRecords = {};
  let changed = false;

  Object.keys(records || {}).forEach((d) => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    nextRecords[d] = rows.map((r) => {
      if (makeItemKey(r.name, r.code) === targetKey) {
        changed = true;
        return { ...r, cost: costVal };
      }
      return r;
    });
  });

  return { records: nextRecords, changed };
}

export function removeItemFromByDateRecords(records, name, code) {
  const targetKey = makeItemKey(name, code);
  const nextRecords = {};

  Object.keys(records || {}).forEach((d) => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    const filtered = rows.filter((r) => makeItemKey(r.name, r.code) !== targetKey);
    if (filtered.length) {
      nextRecords[d] = filtered;
    }
  });

  return nextRecords;
}

export function buildInventoryExcelHTML(inventory) {
  let grand = 0;

  const rowsHTML = inventory
    .map((item, i) => {
      const qty = parseNum(item.qty);
      const cost = parseNum(item.cost);
      const total = parseNum(item.total);
      grand += total;
      return `
        <tr>
          <td style="text-align:center;border:1px solid #000;">${i + 1}</td>
          <td style="border:1px solid #000;">${formatComma(qty, 0)}</td>
          <td style="border:1px solid #000;">${escapeHTML(item.name || '')}</td>
          <td style="border:1px solid #000;">${escapeHTML(item.code || '')}</td>
          <td style="text-align:center;border:1px solid #000;">${formatComma(cost, 2)}</td>
          <td style="text-align:center;border:1px solid #000;">${formatComma(total, 2)}</td>
        </tr>`;
    })
    .join('');

  return `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
    <head><meta charset="UTF-8"></head>
    <body>
      <table style="border-collapse:collapse;font-family:'Times New Roman',serif;font-size:13px;">
        <tr style="background:#eae6da;font-weight:bold;">
          <th style="border:1px solid #000;padding:6px;">No.</th>
          <th style="border:1px solid #000;padding:6px;">Quantity</th>
          <th style="border:1px solid #000;padding:6px;">Name</th>
          <th style="border:1px solid #000;padding:6px;">Name Code</th>
          <th style="border:1px solid #000;padding:6px;">Cost</th>
          <th style="border:1px solid #000;padding:6px;">Total Amount</th>
        </tr>
        ${rowsHTML}
        <tr style="background:#eae6da;font-weight:bold;">
          <td colspan="4" style="border:1px solid #000;padding:6px;text-align:right;">Grand Total</td>
          <td style="border:1px solid #000;padding:6px;"></td>
          <td style="border:1px solid #000;padding:6px;text-align:center;">${formatComma(grand, 2)}</td>
        </tr>
      </table>
    </body>
    </html>`;
}

export async function saveTextFileWithPicker(content, suggestedName, mimeType, acceptExt, description, onAlert) {
  if (window.showSaveFilePicker) {
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [
          {
            description,
            accept: { [mimeType]: [acceptExt] }
          }
        ]
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return true;
    } catch (err) {
      if (err && err.name === 'AbortError') return false;
      if (onAlert) await onAlert('Could not save the file. Please try again.');
      return false;
    }
  }

  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = suggestedName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return true;
}

export function resizeImageToDataURL(file, maxSize) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || (w <= maxSize && h <= maxSize && file.size <= 120 * 1024)) {
          resolve(reader.result);
          return;
        }
        const scale = Math.min(1, maxSize / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
