/* ===== TOAST NOTIFICATIONS ===== */
const toastContainer = document.getElementById('toastContainer');

function showToast(message, type){
  const toast = document.createElement('div');
  toast.className = `toast${type ? ` toast-${type}` : ''}`;
  toast.textContent = message;
  toastContainer.appendChild(toast);

  void toast.offsetWidth;
  toast.classList.add('show');

  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 220);
  }, 2600);
}

/* ===== CUSTOM CONFIRM / ALERT POPUP ===== */
const confirmOverlay = document.getElementById('confirmOverlay');
const confirmTitle = document.getElementById('confirmTitle');
const confirmMessage = document.getElementById('confirmMessage');
const confirmOk = document.getElementById('confirmOk');
const confirmCancel = document.getElementById('confirmCancel');

function showConfirm(message, options){
  const opts = options || {};
  const alertOnly = Boolean(opts.alertOnly);

  confirmTitle.textContent = opts.title || (alertOnly ? 'Notice' : 'Please Confirm');
  confirmMessage.textContent = message;
  confirmCancel.style.display = alertOnly ? 'none' : '';
  confirmOk.textContent = opts.okText || (alertOnly ? 'OK' : 'Yes');
  confirmOverlay.classList.add('show');

  return new Promise(resolve => {
    function cleanup(result){
      confirmOverlay.classList.remove('show');
      confirmOk.removeEventListener('click', onOk);
      confirmCancel.removeEventListener('click', onCancel);
      confirmOverlay.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKeyDown);
      resolve(result);
    }
    function onOk(){ cleanup(true); }
    function onCancel(){ cleanup(false); }
    function onBackdrop(e){
      if (e.target === confirmOverlay) cleanup(alertOnly);
    }
    function onKeyDown(e){
      if (e.key === 'Escape') cleanup(alertOnly);
    }

    confirmOk.addEventListener('click', onOk);
    confirmCancel.addEventListener('click', onCancel);
    confirmOverlay.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKeyDown);
    confirmOk.focus();
  });
}

function showAlert(message, title){
  return showConfirm(message, { alertOnly: true, title: title || 'Notice' });
}

/* ===== LIGHTBOX (for Info photos) ===== */
const lightboxOverlay = document.getElementById('lightboxOverlay');
const lightboxImg = document.getElementById('lightboxImg');
const lightboxCaption = document.getElementById('lightboxCaption');
const lightboxClose = document.getElementById('lightboxClose');

function openLightbox(src, caption){
  if (!src) return;
  lightboxImg.src = src;
  lightboxCaption.textContent = caption || '';
  lightboxOverlay.classList.add('show');
}

function closeLightbox(){
  lightboxOverlay.classList.remove('show');
}

lightboxClose.addEventListener('click', closeLightbox);
lightboxOverlay.addEventListener('click', (e) => {
  if (e.target === lightboxOverlay) closeLightbox();
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && lightboxOverlay.classList.contains('show')){
    closeLightbox();
  }
});

/* ===== STORAGE, DATE & ESCAPING HELPERS ===== */
const INVENTORY_KEY = 'tabuko-inventory';
const RECORDS_KEY = 'tabuko-by-date-records';
const INFO_KEY = 'tabuko-info-rows';
const HISTORY_UNDO_KEY = 'tabuko-history-undo';
const MIGRATED_KEY = 'tabuko-bydate-migrated';

const memoryStore = {
  [INVENTORY_KEY]: [],
  [RECORDS_KEY]: {},
  [INFO_KEY]: [],
  [HISTORY_UNDO_KEY]: {},
  [MIGRATED_KEY]: null
};

let databaseOnline = false;
let baseUpdatedAt = '';
let persistChain = Promise.resolve();
let persistTimer = null;

function readLocalJSON(key, fallback){
  try{
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === 'object' ? parsed : fallback;
  } catch (err){
    return fallback;
  }
}

function mirrorLocal(key, value){
  try{
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
  } catch (err){}
}

function snapshotState(){
  return {
    inventory: Array.isArray(memoryStore[INVENTORY_KEY]) ? memoryStore[INVENTORY_KEY] : [],
    byDateRecords: memoryStore[RECORDS_KEY] && typeof memoryStore[RECORDS_KEY] === 'object' ? memoryStore[RECORDS_KEY] : {},
    infoRows: Array.isArray(memoryStore[INFO_KEY]) ? memoryStore[INFO_KEY] : [],
    historyUndo: memoryStore[HISTORY_UNDO_KEY] && typeof memoryStore[HISTORY_UNDO_KEY] === 'object' ? memoryStore[HISTORY_UNDO_KEY] : {},
    byDateMigrated: memoryStore[MIGRATED_KEY] === '1',
    baseUpdatedAt
  };
}

function applyState(data){
  memoryStore[INVENTORY_KEY] = Array.isArray(data.inventory) ? data.inventory : [];
  memoryStore[RECORDS_KEY] = data.byDateRecords && typeof data.byDateRecords === 'object' && !Array.isArray(data.byDateRecords)
    ? data.byDateRecords
    : {};
  memoryStore[INFO_KEY] = Array.isArray(data.infoRows) ? data.infoRows : [];
  memoryStore[HISTORY_UNDO_KEY] = data.historyUndo && typeof data.historyUndo === 'object' && !Array.isArray(data.historyUndo)
    ? data.historyUndo
    : {};
  memoryStore[MIGRATED_KEY] = data.byDateMigrated ? '1' : null;
  baseUpdatedAt = typeof data.updatedAt === 'string' ? data.updatedAt : '';
  mirrorLocal(INVENTORY_KEY, memoryStore[INVENTORY_KEY]);
  mirrorLocal(RECORDS_KEY, memoryStore[RECORDS_KEY]);
  mirrorLocal(INFO_KEY, memoryStore[INFO_KEY]);
  mirrorLocal(HISTORY_UNDO_KEY, memoryStore[HISTORY_UNDO_KEY]);
  mirrorLocal(MIGRATED_KEY, memoryStore[MIGRATED_KEY]);
}

function loadMemoryFromLocal(){
  memoryStore[INVENTORY_KEY] = readLocalJSON(INVENTORY_KEY, []);
  if (!Array.isArray(memoryStore[INVENTORY_KEY])) memoryStore[INVENTORY_KEY] = [];
  const records = readLocalJSON(RECORDS_KEY, {});
  memoryStore[RECORDS_KEY] = records && !Array.isArray(records) ? records : {};
  memoryStore[INFO_KEY] = readLocalJSON(INFO_KEY, []);
  if (!Array.isArray(memoryStore[INFO_KEY])) memoryStore[INFO_KEY] = [];
  const undo = readLocalJSON(HISTORY_UNDO_KEY, {});
  memoryStore[HISTORY_UNDO_KEY] = undo && !Array.isArray(undo) ? undo : {};
  memoryStore[MIGRATED_KEY] = localStorage.getItem(MIGRATED_KEY);
}

function stateHasData(data){
  const inventory = data && data.inventory;
  const records = data && data.byDateRecords;
  const infoRows = data && data.infoRows;
  return (Array.isArray(inventory) && inventory.length > 0) ||
    (records && typeof records === 'object' && !Array.isArray(records) && Object.keys(records).length > 0) ||
    (Array.isArray(infoRows) && infoRows.length > 0);
}

function localHasData(){
  return stateHasData({
    inventory: readLocalJSON(INVENTORY_KEY, []),
    byDateRecords: readLocalJSON(RECORDS_KEY, {}),
    infoRows: readLocalJSON(INFO_KEY, [])
  });
}

function setDbStatus(online){
  const el = document.getElementById('dbStatus');
  if (!el) return;
  el.hidden = false;
  el.textContent = online ? 'Saved in database' : 'Browser only — start the database';
  el.classList.toggle('db-status-off', !online);
}

async function persistNow(){
  const res = await fetch('/api/state', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(snapshotState()),
    keepalive: true
  });
  if (res.status === 409){
    const fresh = await fetch('/api/state', { cache: 'no-store' });
    if (fresh.ok) applyState(await fresh.json());
    return;
  }
  if (!res.ok) throw new Error('save failed');
  const result = await res.json();
  if (result && typeof result.updatedAt === 'string') baseUpdatedAt = result.updatedAt;
}

function queuePersist(){
  if (!databaseOnline) return;
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistChain = persistChain
      .then(() => persistNow())
      .catch(() => {
        showToast('Could not save to the database. Leave Start Inventory running and try again.', 'error');
      });
  }, 150);
}

function readStorageJSON(key, fallback){
  const parsed = memoryStore[key];
  if (parsed === undefined || parsed === null) return fallback;
  return typeof parsed === 'object' ? parsed : fallback;
}

function writeStorageJSON(key, value){
  try{
    memoryStore[key] = value;
    mirrorLocal(key, value);
    queuePersist();
    return true;
  } catch (err){
    showAlert('Could not save. Leave the Start Inventory window open, or export a JSON backup.');
    return false;
  }
}

function setMigratedFlag(on){
  memoryStore[MIGRATED_KEY] = on ? '1' : null;
  mirrorLocal(MIGRATED_KEY, memoryStore[MIGRATED_KEY]);
  queuePersist();
}

window.addEventListener('pagehide', () => {
  if (!databaseOnline) return;
  clearTimeout(persistTimer);
  try{
    fetch('/api/state', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshotState()),
      keepalive: true
    });
  } catch (err){}
});

function escapeHTML(str){
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getLocalDateString(dateObj){
  const d = dateObj || new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getLocalTimeString(dateObj){
  const d = dateObj || new Date();
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}

function parseNum(str){
  return parseFloat(String(str || '').replace(/,/g, '')) || 0;
}

function formatComma(n, decimals){
  const num = isNaN(n) ? 0 : n;
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function getInventory(){
  const list = readStorageJSON(INVENTORY_KEY, []);
  return Array.isArray(list) ? list : [];
}

function saveInventory(inventory){
  return writeStorageJSON(INVENTORY_KEY, inventory);
}

function getAllRecords(){
  const rec = readStorageJSON(RECORDS_KEY, {});
  return rec && !Array.isArray(rec) ? rec : {};
}

function saveAllRecords(records){
  return writeStorageJSON(RECORDS_KEY, records);
}

function getInfoRows(){
  const rows = readStorageJSON(INFO_KEY, []);
  return Array.isArray(rows) ? rows : [];
}

function saveInfoRowsToStorage(rows){
  return writeStorageJSON(INFO_KEY, rows);
}

/* ===== NAVIGATION & PANEL SWITCHING ===== */
const homeLogoTrigger = document.getElementById('homeLogoTrigger');
const headerTabs = document.querySelectorAll('.header-tab');

const heroFigure = document.getElementById('heroFigure');
const panels = {
  inventory: document.getElementById('inventoryPanel'),
  info: document.getElementById('infoPanel')
};

let activeView = 'hero';
let inventorySubView = 'all';

function setActiveHeaderTab(navKey){
  activeView = navKey;
  headerTabs.forEach(btn => {
    btn.classList.toggle('active', btn.dataset.nav === navKey);
  });
}

function showHero(){
  Object.values(panels).forEach(p => {
    p.classList.remove('active');
    p.style.display = 'none';
  });
  heroFigure.style.display = 'flex';
  void heroFigure.offsetWidth;
  heroFigure.classList.remove('hidden');
  setActiveHeaderTab('hero');
  renderDashboard();
}

function showPanel(name, onShow){
  const target = panels[name];
  heroFigure.classList.add('hidden');
  heroFigure.style.display = 'none';

  Object.values(panels).forEach(p => {
    if (p !== target){
      p.classList.remove('active');
      p.style.display = 'none';
    }
  });

  if (onShow) onShow();
  target.style.display = 'flex';
  void target.offsetWidth;
  target.classList.add('active');
  setActiveHeaderTab(name);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function navigateTo(view){
  if (view === 'hero'){
    showHero();
  } else if (view === 'inventory'){
    showPanel('inventory', () => {
      refreshAutocompleteLists();
      renderInventoryActiveView();
    });
  } else if (view === 'info'){
    showPanel('info', () => {
      syncInventoryToInfo();
      renderInfoRows();
    });
  }
}

homeLogoTrigger.addEventListener('click', () => navigateTo('hero'));
document.getElementById('dashboardNavBtn').addEventListener('click', () => navigateTo('hero'));
document.getElementById('inventoryNavBtn').addEventListener('click', () => navigateTo('inventory'));
document.getElementById('infoNavBtn').addEventListener('click', () => navigateTo('info'));

document.getElementById('inventoryPanelClose').addEventListener('click', showHero);
document.getElementById('infoPanelClose').addEventListener('click', showHero);

document.getElementById('dashViewInventoryBtn').addEventListener('click', () => navigateTo('inventory'));
document.getElementById('dashViewInfoBtn').addEventListener('click', () => navigateTo('info'));

/* ===== SIMPLE DASHBOARD SUMMARY (100% REAL DATA) ===== */
const kpiProductsEl = document.getElementById('kpiProducts');
const kpiUnitsEl = document.getElementById('kpiUnits');
const kpiValueEl = document.getElementById('kpiValue');
const dashInventoryMetaEl = document.getElementById('dashInventoryMeta');
const dashInfoMetaEl = document.getElementById('dashInfoMeta');

function renderDashboard(){
  const inventory = getInventory();
  const infoRows = getInfoRows();

  const totalUnits = inventory.reduce((sum, item) => sum + parseNum(item.qty), 0);
  const totalValue = inventory.reduce((sum, item) => sum + parseNum(item.total), 0);

  kpiProductsEl.textContent = formatComma(inventory.length, 0);
  kpiUnitsEl.textContent = formatComma(totalUnits, 0);
  kpiValueEl.textContent = formatComma(totalValue, 2);

  dashInventoryMetaEl.textContent = `${inventory.length} item${inventory.length === 1 ? '' : 's'}`;
  dashInfoMetaEl.textContent = `${infoRows.length} note${infoRows.length === 1 ? '' : 's'}`;
}

/* ===== INVENTORY PANEL ===== */
const inventoryTbody = document.getElementById('inventoryTbody');
const inventoryGrandTotal = document.getElementById('inventoryGrandTotal');
const inventoryUnitsSummary = document.getElementById('inventoryUnitsSummary');
const inventoryCountBadge = document.getElementById('inventoryCountBadge');
const inventorySearchInput = document.getElementById('inventorySearchInput');
const inventorySortSelect = document.getElementById('inventorySortSelect');
const historyTypeFilter = document.getElementById('historyTypeFilter');
const clearHistoryTypeBtn = document.getElementById('clearHistoryTypeBtn');
const undoHistoryClearBtn = document.getElementById('undoHistoryClearBtn');
const printInventoryBtn = document.getElementById('printInventoryBtn');

const saveAsInventoryBtn = document.getElementById('saveAsInventoryBtn');

const inventoryAllView = document.getElementById('inventoryAllView');
const inventoryAddBar = document.getElementById('inventoryAddBar');
const byDateGroupsWrap = document.getElementById('byDateGroupsWrap');
const invViewAllBtn = document.getElementById('invViewAllBtn');
const invViewByDateBtn = document.getElementById('invViewByDateBtn');

const invAddQty = document.getElementById('invAddQty');
const invAddQtyMinus = document.getElementById('invAddQtyMinus');
const invAddQtyPlus = document.getElementById('invAddQtyPlus');
const invAddName = document.getElementById('invAddName');
const invAddCode = document.getElementById('invAddCode');
const invAddCost = document.getElementById('invAddCost');
const invAddTotal = document.getElementById('invAddTotal');
const invAddItemBtn = document.getElementById('invAddItemBtn');

function makeItemKey(name, code){
  return `${String(name || '').trim().toLowerCase()}||${String(code || '').trim().toLowerCase()}`;
}

function syncInventoryToInfo(){
  const inventory = getInventory();
  const existingInfo = getInfoRows();

  const existingByKey = new Map();
  const manualRows = [];

  existingInfo.forEach(row => {
    if (row && row.itemKey){
      if (!existingByKey.has(row.itemKey)){
        existingByKey.set(row.itemKey, row);
      }
    } else if (row && (String(row.text || '').trim() || row.pic)){
      manualRows.push({
        text: String(row.text || ''),
        pic: String(row.pic || '')
      });
    }
  });

  const syncedRows = [];
  const seenKeys = new Set();

  inventory.forEach(item => {
    const name = String(item.name || '').trim();
    const code = String(item.code || '').trim();
    const key = makeItemKey(name, code);
    if ((!name && !code) || seenKeys.has(key)) return;
    seenKeys.add(key);

    const prev = existingByKey.get(key);
    syncedRows.push({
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

  const nextInfoRows = [...syncedRows, ...manualRows];
  saveInfoRowsToStorage(nextInfoRows);

  if (activeView === 'info'){
    renderInfoRows();
  } else if (activeView === 'hero'){
    renderDashboard();
  }
}

function findInventoryItem(inventory, name, code){
  const n = name.trim().toLowerCase();
  const c = code.trim().toLowerCase();
  return inventory.find(item =>
    String(item.name || '').trim().toLowerCase() === n &&
    String(item.code || '').trim().toLowerCase() === c
  );
}

function findInventoryItemSmart(inventory, name, code){
  const exact = findInventoryItem(inventory, name, code);
  if (exact) return exact;

  const n = name.trim().toLowerCase();
  const c = code.trim().toLowerCase();
  if (n && !c){
    return inventory.find(item => String(item.name || '').trim().toLowerCase() === n);
  }
  if (c && !n){
    return inventory.find(item => String(item.code || '').trim().toLowerCase() === c);
  }
  return undefined;
}

function renderInventory(){
  const inventory = getInventory();
  const query = inventorySearchInput.value.trim().toLowerCase();
  const sortMode = inventorySortSelect.value;

  let indexed = inventory.map((item, idx) => ({ item, idx }));
  if (query){
    indexed = indexed.filter(({ item }) =>
      String(item.name || '').toLowerCase().includes(query) ||
      String(item.code || '').toLowerCase().includes(query)
    );
  }

  if (sortMode === 'name-asc'){
    indexed.sort((a, b) => String(a.item.name || '').localeCompare(String(b.item.name || '')));
  } else if (sortMode === 'qty-desc'){
    indexed.sort((a, b) => parseNum(b.item.qty) - parseNum(a.item.qty));
  } else if (sortMode === 'total-desc'){
    indexed.sort((a, b) => parseNum(b.item.total) - parseNum(a.item.total));
  }

  inventoryTbody.innerHTML = '';
  let grand = 0;
  let totalUnits = 0;

  inventoryCountBadge.textContent = query
    ? `${indexed.length} of ${inventory.length} items`
    : `${inventory.length} item${inventory.length === 1 ? '' : 's'}`;

  if (indexed.length === 0){
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 7;
    td.className = 'empty-state-cell';
    td.textContent = inventory.length === 0
      ? 'No inventory items yet. Add items above, in "By Date", or import a JSON backup.'
      : 'No items match your search.';
    tr.appendChild(td);
    inventoryTbody.appendChild(tr);
    inventoryGrandTotal.textContent = formatComma(0, 2);
    inventoryUnitsSummary.textContent = '0 total units';
    return;
  }

  indexed.forEach(({ item, idx }, displayIndex) => {
    const qty = parseNum(item.qty);
    const total = parseNum(item.total);
    const cost = parseNum(item.cost);
    grand += total;
    totalUnits += qty;

    const tr = document.createElement('tr');
    tr.dataset.inventoryIndex = String(idx);

    const tdNo = document.createElement('td');
    tdNo.textContent = String(displayIndex + 1);

    const tdQty = document.createElement('td');
    tdQty.className = 'qty-col';

    const stepper = document.createElement('div');
    stepper.className = 'qty-stepper';

    const minusBtn = document.createElement('button');
    minusBtn.type = 'button';
    minusBtn.className = 'qty-step-btn';
    minusBtn.dataset.step = '-1';
    minusBtn.title = 'Decrease quantity';
    minusBtn.setAttribute('aria-label', `Decrease quantity for ${item.name || 'item'}`);
    minusBtn.textContent = '−';

    const qtyInput = document.createElement('input');
    qtyInput.type = 'text';
    qtyInput.inputMode = 'decimal';
    qtyInput.className = 'qty-step-input';
    qtyInput.setAttribute('aria-label', `Quantity for ${item.name || 'item'}`);
    qtyInput.value = formatComma(qty, 0);

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'qty-step-btn';
    plusBtn.dataset.step = '1';
    plusBtn.title = 'Increase quantity';
    plusBtn.setAttribute('aria-label', `Increase quantity for ${item.name || 'item'}`);
    plusBtn.textContent = '+';

    stepper.append(minusBtn, qtyInput, plusBtn);
    tdQty.appendChild(stepper);

    const tdName = document.createElement('td');
    tdName.className = 'cell-text';
    tdName.textContent = item.name || '';

    const tdCode = document.createElement('td');
    tdCode.className = 'cell-text';
    tdCode.textContent = item.code || '';

    const tdCost = document.createElement('td');
    tdCost.className = 'cost-col';
    const costInput = document.createElement('input');
    costInput.type = 'text';
    costInput.inputMode = 'decimal';
    costInput.className = 'cost-edit-input';
    costInput.placeholder = '0.00';
    costInput.title = 'Click to edit unit cost';
    costInput.setAttribute('aria-label', `Unit cost for ${item.name || 'item'}`);
    costInput.value = formatComma(cost, 2);
    tdCost.appendChild(costInput);

    const tdTotal = document.createElement('td');
    tdTotal.className = 'cell-text total-col';
    tdTotal.textContent = formatComma(total, 2);

    const tdRemove = document.createElement('td');
    const btnRemove = document.createElement('button');
    btnRemove.type = 'button';
    btnRemove.className = 'row-remove';
    btnRemove.title = 'Remove item';
    btnRemove.setAttribute('aria-label', `Remove ${item.name || 'item'}`);
    btnRemove.textContent = '×';
    tdRemove.appendChild(btnRemove);

    tr.append(tdNo, tdQty, tdName, tdCode, tdCost, tdTotal, tdRemove);
    inventoryTbody.appendChild(tr);
  });

  inventoryGrandTotal.textContent = formatComma(grand, 2);
  inventoryUnitsSummary.textContent = `${formatComma(totalUnits, 0)} total units`;
}

function updateInventoryFooterTotals(inventory){
  let grand = 0;
  let totalUnits = 0;
  inventory.forEach(item => {
    grand += parseNum(item.total);
    totalUnits += parseNum(item.qty);
  });
  inventoryGrandTotal.textContent = formatComma(grand, 2);
  inventoryUnitsSummary.textContent = `${formatComma(totalUnits, 0)} total units`;
}

function applyInventoryQtyChange(tr, index, rawNextQty){
  const inventory = getInventory();
  const item = inventory[index];
  if (!item) return;

  const oldQty = parseNum(item.qty);
  if (rawNextQty < 0){
    showToast(`Insufficient stock for "${item.name || item.code || 'item'}". Available: ${formatComma(oldQty, 0)}.`, 'error');
    const qtyInput = tr.querySelector('.qty-step-input');
    if (qtyInput) qtyInput.value = formatComma(oldQty, 0);
    return;
  }

  const nextQty = Math.max(0, rawNextQty);
  const delta = nextQty - oldQty;
  if (delta === 0){
    const qtyInput = tr.querySelector('.qty-step-input');
    if (qtyInput) qtyInput.value = formatComma(nextQty, 0);
    return;
  }

  const cost = parseNum(item.cost);
  item.qty = nextQty;
  item.total = nextQty * cost;

  if (!saveInventory(inventory)) return;
  recordTransactionByDate({
    type: delta > 0 ? 'IN' : 'OUT',
    name: item.name,
    code: item.code,
    quantity: Math.abs(delta),
    cost
  });
  syncInventoryToInfo();

  const qtyInput = tr.querySelector('.qty-step-input');
  if (qtyInput) qtyInput.value = formatComma(nextQty, 0);
  const totalCell = tr.querySelector('.total-col');
  if (totalCell) totalCell.textContent = formatComma(item.total, 2);
  updateInventoryFooterTotals(inventory);
}

function applyInventoryCostChange(tr, index, rawNextCost, shouldFormat){
  const inventory = getInventory();
  const item = inventory[index];
  if (!item) return;

  const nextCost = Math.max(0, rawNextCost);
  const qty = parseNum(item.qty);
  item.cost = nextCost;
  item.total = qty * nextCost;

  if (!saveInventory(inventory)) return;
  syncInventoryToInfo();

  if (shouldFormat){
    const costInput = tr.querySelector('.cost-edit-input');
    if (costInput) costInput.value = formatComma(nextCost, 2);
  }
  const totalCell = tr.querySelector('.total-col');
  if (totalCell) totalCell.textContent = formatComma(item.total, 2);
  updateInventoryFooterTotals(inventory);
}

function updateInvAddTotal(){
  const qty = Math.max(0, parseNum(invAddQty.value));
  const cost = Math.max(0, parseNum(invAddCost.value));
  invAddTotal.textContent = formatComma(qty * cost, 2);
}

function tryAutofillInvAdd(changedField){
  const inventory = getInventory();
  if (!inventory.length) return;

  if (changedField === 'name'){
    const val = invAddName.value.trim().toLowerCase();
    if (!val) return;
    const match = inventory.find(i => String(i.name || '').trim().toLowerCase() === val);
    if (match){
      if (!invAddCode.value.trim() && match.code) invAddCode.value = match.code;
      if (!invAddCost.value.trim() && parseNum(match.cost) > 0){
        invAddCost.value = formatComma(parseNum(match.cost), 2);
        updateInvAddTotal();
      }
    }
  } else if (changedField === 'code'){
    const val = invAddCode.value.trim().toLowerCase();
    if (!val) return;
    const match = inventory.find(i => String(i.code || '').trim().toLowerCase() === val);
    if (match){
      if (!invAddName.value.trim() && match.name) invAddName.value = match.name;
      if (!invAddCost.value.trim() && parseNum(match.cost) > 0){
        invAddCost.value = formatComma(parseNum(match.cost), 2);
        updateInvAddTotal();
      }
    }
  }
}

async function addItemFromInventoryBar(){
  const name = invAddName.value.trim();
  const code = invAddCode.value.trim();
  const qty = parseNum(invAddQty.value);

  if (!name && !code){
    await showAlert('Please enter an Item Name or Name Code first.');
    invAddName.focus();
    return;
  }

  if (qty <= 0){
    await showAlert('Please enter a quantity greater than 0.');
    invAddQty.focus();
    return;
  }

  const inventory = getInventory().map(item => ({ ...item }));
  const existing = findInventoryItemSmart(inventory, name, code);
  const rawCost = invAddCost.value.trim();
  const cost = rawCost === '' && existing
    ? parseNum(existing.cost)
    : Math.max(0, parseNum(rawCost));

  const targetName = existing ? existing.name : name;
  const targetCode = existing ? existing.code : code;

  if (existing){
    existing.qty = parseNum(existing.qty) + qty;
    if (rawCost !== '') existing.cost = cost;
    existing.total = existing.qty * parseNum(existing.cost);
  } else {
    inventory.push({ name: targetName, code: targetCode, qty, cost, total: qty * cost });
  }

  if (!saveInventory(inventory)) return;

  recordTransactionByDate({
    type: 'IN',
    name: targetName,
    code: targetCode,
    quantity: qty,
    cost
  });
  syncInventoryToInfo();
  refreshAutocompleteLists();
  renderInventoryActiveView();

  const label = targetName || targetCode;
  showToast(
    existing
      ? `Updated "${label}" (+${formatComma(qty, 0)} qty) & synced to Info.`
      : `Added "${label}" to Inventory & synced to Info!`,
    'success'
  );

  invAddQty.value = '1';
  invAddName.value = '';
  invAddCode.value = '';
  invAddCost.value = '';
  updateInvAddTotal();
  invAddName.focus();
}

invAddQtyMinus.addEventListener('click', () => {
  const next = Math.max(0, parseNum(invAddQty.value) - 1);
  invAddQty.value = formatComma(next, 0);
  updateInvAddTotal();
});

invAddQtyPlus.addEventListener('click', () => {
  const next = Math.max(0, parseNum(invAddQty.value) + 1);
  invAddQty.value = formatComma(next, 0);
  updateInvAddTotal();
});

invAddQty.addEventListener('input', updateInvAddTotal);
invAddCost.addEventListener('input', updateInvAddTotal);
invAddName.addEventListener('input', () => tryAutofillInvAdd('name'));
invAddCode.addEventListener('input', () => tryAutofillInvAdd('code'));

invAddQty.addEventListener('focusout', () => {
  const val = Math.max(0, parseNum(invAddQty.value));
  invAddQty.value = formatComma(val, 0);
  updateInvAddTotal();
});

invAddCost.addEventListener('focusout', () => {
  if (invAddCost.value.trim() !== ''){
    invAddCost.value = formatComma(Math.max(0, parseNum(invAddCost.value)), 2);
  }
  updateInvAddTotal();
});

[invAddQty, invAddName, invAddCode, invAddCost].forEach(inp => {
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter'){
      e.preventDefault();
      addItemFromInventoryBar();
    }
  });
});

invAddItemBtn.addEventListener('click', addItemFromInventoryBar);

function renderInventoryActiveView(){
  if (inventorySubView === 'byDate'){
    renderByDateGroups();
  } else {
    renderInventory();
  }
}

function getHistoryUndoState(){
  const state = readStorageJSON(HISTORY_UNDO_KEY, {});
  return state && !Array.isArray(state) ? state : {};
}

function saveHistoryUndoState(state){
  return writeStorageJSON(HISTORY_UNDO_KEY, state);
}

function hasUndoableClear(targetType){
  if (targetType !== 'IN' && targetType !== 'OUT') return false;
  const undoState = getHistoryUndoState();
  const batchId = undoState[targetType];
  if (!batchId) return false;

  const batchField = targetType === 'IN' ? 'inClearedBatch' : 'outClearedBatch';
  const records = getAllRecords();
  return Object.keys(records).some(d => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    return rows.some(r => r && r[batchField] === batchId);
  });
}

function updateClearHistoryBtnVisibility(){
  const targetType = historyTypeFilter.value;
  const isTypeDash = inventorySubView === 'byDate' &&
    (targetType === 'IN' || targetType === 'OUT');
  clearHistoryTypeBtn.hidden = !isTypeDash;
  undoHistoryClearBtn.hidden = !(isTypeDash && hasUndoableClear(targetType));
}

function setInventorySubView(mode){
  inventorySubView = mode === 'byDate' ? 'byDate' : 'all';
  const isByDate = inventorySubView === 'byDate';

  invViewAllBtn.classList.toggle('active', !isByDate);
  invViewAllBtn.setAttribute('aria-selected', String(!isByDate));
  invViewByDateBtn.classList.toggle('active', isByDate);
  invViewByDateBtn.setAttribute('aria-selected', String(isByDate));

  inventoryAllView.hidden = isByDate;
  inventoryAddBar.hidden = isByDate;
  byDateGroupsWrap.hidden = !isByDate;
  inventorySortSelect.hidden = isByDate;
  historyTypeFilter.hidden = !isByDate;
  updateClearHistoryBtnVisibility();

  renderInventoryActiveView();
}

invViewAllBtn.addEventListener('click', () => setInventorySubView('all'));
invViewByDateBtn.addEventListener('click', () => setInventorySubView('byDate'));

inventorySearchInput.addEventListener('input', renderInventoryActiveView);
inventorySortSelect.addEventListener('change', renderInventory);
historyTypeFilter.addEventListener('change', () => {
  updateClearHistoryBtnVisibility();
  renderByDateGroups();
});

clearHistoryTypeBtn.addEventListener('click', async () => {
  if (inventorySubView !== 'byDate') return;
  const targetType = historyTypeFilter.value;
  if (targetType !== 'IN' && targetType !== 'OUT') return;

  const hiddenField = targetType === 'IN' ? 'hiddenFromInView' : 'hiddenFromOutView';
  const batchField = targetType === 'IN' ? 'inClearedBatch' : 'outClearedBatch';
  const records = getAllRecords();
  let matchCount = 0;

  Object.keys(records).forEach(d => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    rows.forEach(r => {
      const rowType = r && r.type === 'OUT' ? 'OUT' : 'IN';
      if (rowType === targetType && !r[hiddenField]) matchCount++;
    });
  });

  if (matchCount === 0){
    await showAlert(`No Stock ${targetType} records to clear.`);
    return;
  }

  const otherType = targetType === 'IN' ? 'OUT' : 'IN';
  const confirmed = await showConfirm(
    `Clear all ${matchCount} Stock ${targetType} record${matchCount === 1 ? '' : 's'} from this dashboard? All Types transaction history, main inventory, item quantities, and Stock ${otherType} records will remain intact.`,
    { title: `Clear Stock ${targetType} Data`, okText: 'Clear Data' }
  );
  if (!confirmed) return;

  const batchId = Date.now();
  const nextRecords = {};
  Object.keys(records).forEach(d => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    nextRecords[d] = rows.map(r => {
      const rowType = r && r.type === 'OUT' ? 'OUT' : 'IN';
      if (rowType === targetType && !r[hiddenField]){
        return { ...r, [hiddenField]: true, [batchField]: batchId };
      }
      return r;
    });
  });

  if (!saveAllRecords(nextRecords)) return;
  const undoState = getHistoryUndoState();
  undoState[targetType] = batchId;
  saveHistoryUndoState(undoState);

  updateClearHistoryBtnVisibility();
  renderByDateGroups();
  showToast(`Cleared Stock ${targetType} dashboard. You can click "Undo Deletion" to restore.`, 'success');
});

undoHistoryClearBtn.addEventListener('click', () => {
  if (inventorySubView !== 'byDate') return;
  const targetType = historyTypeFilter.value;
  if (targetType !== 'IN' && targetType !== 'OUT') return;

  const undoState = getHistoryUndoState();
  const batchId = undoState[targetType];
  if (!batchId) return;

  const hiddenField = targetType === 'IN' ? 'hiddenFromInView' : 'hiddenFromOutView';
  const batchField = targetType === 'IN' ? 'inClearedBatch' : 'outClearedBatch';
  const records = getAllRecords();
  let restoredCount = 0;

  const nextRecords = {};
  Object.keys(records).forEach(d => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    nextRecords[d] = rows.map(r => {
      if (r && r[batchField] === batchId){
        restoredCount++;
        const copy = { ...r };
        delete copy[hiddenField];
        delete copy[batchField];
        return copy;
      }
      return r;
    });
  });

  if (!saveAllRecords(nextRecords)) return;
  delete undoState[targetType];
  saveHistoryUndoState(undoState);

  updateClearHistoryBtnVisibility();
  renderByDateGroups();
  showToast(
    restoredCount
      ? `Restored ${restoredCount} Stock ${targetType} record${restoredCount === 1 ? '' : 's'}.`
      : `Nothing to restore for Stock ${targetType}.`,
    'success'
  );
});

inventoryTbody.addEventListener('click', async (e) => {
  const stepBtn = e.target.closest('.qty-step-btn');
  if (stepBtn){
    const tr = stepBtn.closest('tr');
    const index = Number(tr.dataset.inventoryIndex);
    const inventory = getInventory();
    const item = inventory[index];
    if (!item) return;

    const delta = Number(stepBtn.dataset.step) || 0;
    const currentQty = parseNum(item.qty);
    if (delta < 0 && currentQty <= 0){
      showToast(`Insufficient stock for "${item.name || item.code || 'item'}". Available stock is 0.`, 'error');
      return;
    }

    const nextQty = Math.max(0, currentQty + delta);
    applyInventoryQtyChange(tr, index, nextQty);
    return;
  }

  if (!e.target.classList.contains('row-remove')) return;

  const tr = e.target.closest('tr');
  const index = Number(tr.dataset.inventoryIndex);
  const inventory = getInventory();
  const targetItem = inventory[index];
  if (!targetItem) return;

  const label = targetItem.name || targetItem.code || 'this item';
  const confirmed = await showConfirm(`Remove "${label}" from Inventory? This will also remove its records from By Date (History) and Info.`);
  if (!confirmed) return;

  inventory.splice(index, 1);
  if (!saveInventory(inventory)) return;
  removeItemFromByDate(targetItem.name, targetItem.code);
  syncInventoryToInfo();
  refreshAutocompleteLists();
  renderInventory();
  showToast('Item removed from Inventory, By Date & Info.', 'success');
});

inventoryTbody.addEventListener('focusin', (e) => {
  if (e.target.classList.contains('qty-step-input') || e.target.classList.contains('cost-edit-input')){
    e.target.select();
  }
});

inventoryTbody.addEventListener('input', (e) => {
  if (!e.target.classList.contains('cost-edit-input')) return;
  const tr = e.target.closest('tr');
  const index = Number(tr.dataset.inventoryIndex);
  const nextCost = Math.max(0, parseNum(e.target.value));
  applyInventoryCostChange(tr, index, nextCost, false);
});

inventoryTbody.addEventListener('change', (e) => {
  const tr = e.target.closest('tr');
  if (!tr) return;
  const index = Number(tr.dataset.inventoryIndex);

  if (e.target.classList.contains('qty-step-input')){
    const raw = parseNum(e.target.value);
    applyInventoryQtyChange(tr, index, raw);
    return;
  }

  if (e.target.classList.contains('cost-edit-input')){
    const nextCost = Math.max(0, parseNum(e.target.value));
    applyInventoryCostChange(tr, index, nextCost, true);
  }
});

inventoryTbody.addEventListener('keydown', (e) => {
  if ((e.target.classList.contains('qty-step-input') || e.target.classList.contains('cost-edit-input')) && e.key === 'Enter'){
    e.preventDefault();
    e.target.blur();
  }
});

printInventoryBtn.addEventListener('click', async () => {
  const ok = await showConfirm('Print the current inventory list?');
  if (!ok) return;
  window.print();
});

function buildInventoryExcelHTML(){
  const inventory = getInventory();
  let grand = 0;

  const rowsHTML = inventory.map((item, i) => {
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
  }).join('');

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

async function saveTextFileWithPicker(content, suggestedName, mimeType, acceptExt, description){
  if (window.showSaveFilePicker){
    try{
      const handle = await window.showSaveFilePicker({
        suggestedName,
        types: [{
          description,
          accept: { [mimeType]: [acceptExt] }
        }]
      });
      const writable = await handle.createWritable();
      await writable.write(content);
      await writable.close();
      return true;
    } catch (err){
      if (err && err.name === 'AbortError') return false;
      await showAlert('Could not save the file. Please try again.');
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

saveAsInventoryBtn.addEventListener('click', async () => {
  const ok = await showConfirm('Save the current inventory as an Excel (.xls) file?');
  if (!ok) return;

  const html = buildInventoryExcelHTML();
  const saved = await saveTextFileWithPicker(
    html,
    'tabuko-inventory.xls',
    'application/vnd.ms-excel',
    '.xls',
    'Excel file'
  );
  if (saved) showToast('Excel file saved!', 'success');
});

/* ===== INFO PANEL (Auto-Synced + Description + Picture + Search + Lightbox) ===== */
const infoTbody = document.getElementById('infoTbody');
const addInfoRowBtn = document.getElementById('addInfoRowBtn');
const saveInfoBtn = document.getElementById('saveInfoBtn');
const infoSaveStatus = document.getElementById('infoSaveStatus');
const infoSearchInput = document.getElementById('infoSearchInput');
const infoSortSelect = document.getElementById('infoSortSelect');
const infoCountBadge = document.getElementById('infoCountBadge');

let infoAutoSaveTimer = null;

function updateInfoCountBadge(){
  const total = infoTbody.querySelectorAll('tr[data-info-row="1"]').length;
  infoCountBadge.textContent = `${total} entr${total === 1 ? 'y' : 'ies'}`;
}

function renumberInfoRows(){
  let num = 1;
  infoTbody.querySelectorAll('tr[data-info-row="1"]').forEach(tr => {
    const noCell = tr.querySelector('.info-row-no');
    if (noCell) noCell.textContent = String(num++);
  });
}

function getOrderedInfoRows(rows, sortMode){
  const synced = [];
  const manual = [];

  rows.forEach(r => {
    if (r && r.itemKey){
      synced.push(r);
    } else if (r){
      manual.push(r);
    }
  });

  if (sortMode === 'name-asc'){
    synced.sort((a, b) =>
      String(a.name || a.code || '').localeCompare(
        String(b.name || b.code || ''),
        undefined,
        { numeric: true, sensitivity: 'base' }
      )
    );
    return [...synced, ...manual];
  }

  if (sortMode === 'qty-desc'){
    synced.sort((a, b) => parseNum(b.qty) - parseNum(a.qty));
    return [...synced, ...manual];
  }

  return rows;
}

function resizeImageToDataURL(file, maxSize){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(reader.result);
      img.onload = () => {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h || (w <= maxSize && h <= maxSize && file.size <= 120 * 1024)){
          resolve(reader.result);
          return;
        }
        const scale = Math.min(1, maxSize / Math.max(w, h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx){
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

function createInfoRow(data){
  data = data || { text: '', pic: '' };
  const hasPic = Boolean(data.pic);
  const isSynced = Boolean(data.itemKey);

  const tr = document.createElement('tr');
  tr.dataset.infoRow = '1';
  if (isSynced){
    tr.dataset.itemKey = data.itemKey;
    tr.dataset.name = data.name || '';
    tr.dataset.code = data.code || '';
    tr.dataset.qty = String(parseNum(data.qty));
    tr.dataset.cost = String(parseNum(data.cost));
    tr.dataset.total = String(parseNum(data.total));
  }

  const tdNo = document.createElement('td');
  tdNo.className = 'info-row-no';

  const tdText = document.createElement('td');
  tdText.className = 'info-text-cell';

  if (isSynced){
    const header = document.createElement('div');
    header.className = 'info-item-header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'info-item-title-group';

    const nameEl = document.createElement('span');
    nameEl.className = 'info-item-name';
    nameEl.textContent = data.name || data.code || 'Unnamed Item';
    titleGroup.appendChild(nameEl);

    if (data.code){
      const codePill = document.createElement('span');
      codePill.className = 'info-code-pill';
      codePill.textContent = data.code;
      titleGroup.appendChild(codePill);
    }

    const metrics = document.createElement('div');
    metrics.className = 'info-item-metrics';

    const qtyNum = parseNum(data.qty);
    const stockPill = document.createElement('span');
    stockPill.className = `info-stock-pill ${qtyNum > 0 ? 'in-stock' : 'out-of-stock'}`;
    stockPill.textContent = `Qty: ${formatComma(qtyNum, 0)}`;
    metrics.appendChild(stockPill);

    const costPill = document.createElement('span');
    costPill.className = 'info-metric-pill';
    costPill.textContent = `Cost: ${formatComma(parseNum(data.cost), 2)}`;
    metrics.appendChild(costPill);

    const totalPill = document.createElement('span');
    totalPill.className = 'info-metric-pill';
    totalPill.textContent = `Total: ${formatComma(parseNum(data.total), 2)}`;
    metrics.appendChild(totalPill);

    header.append(titleGroup, metrics);
    tdText.appendChild(header);
  }

  const textarea = document.createElement('textarea');
  textarea.className = 'info-text';
  textarea.placeholder = isSynced
    ? 'Add item description, specifications, or notes...'
    : 'Enter item description, part number, or notes...';
  textarea.value = data.text || '';
  tdText.appendChild(textarea);

  const tdPic = document.createElement('td');
  tdPic.className = 'info-pic-cell';

  const picStack = document.createElement('div');
  picStack.className = 'info-pic-stack';

  const label = document.createElement('label');
  label.className = 'info-pic-box';
  label.title = hasPic ? 'Click to change photo' : 'Click to add photo';

  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.className = 'info-pic-input';
  input.hidden = true;

  const img = document.createElement('img');
  img.className = 'info-pic-preview';
  img.alt = 'Item photo';
  if (hasPic){
    img.src = data.pic;
    img.style.display = 'block';
  } else {
    img.style.display = 'none';
  }

  const placeholder = document.createElement('span');
  placeholder.className = 'info-pic-placeholder';
  placeholder.textContent = '+ Add Photo';
  placeholder.style.display = hasPic ? 'none' : 'flex';

  label.append(input, img, placeholder);

  const actions = document.createElement('div');
  actions.className = 'info-pic-actions';
  actions.style.display = hasPic ? 'flex' : 'none';

  const zoomBtn = document.createElement('button');
  zoomBtn.type = 'button';
  zoomBtn.className = 'info-mini-btn info-pic-zoom';
  zoomBtn.textContent = 'View';

  const clearPicBtn = document.createElement('button');
  clearPicBtn.type = 'button';
  clearPicBtn.className = 'info-mini-btn danger info-pic-clear';
  clearPicBtn.textContent = 'Clear';

  actions.append(zoomBtn, clearPicBtn);
  picStack.append(label, actions);
  tdPic.appendChild(picStack);

  const tdRemove = document.createElement('td');
  const btnRemove = document.createElement('button');
  btnRemove.type = 'button';
  btnRemove.className = 'row-remove';
  btnRemove.title = 'Remove row';
  btnRemove.setAttribute('aria-label', 'Remove info row');
  btnRemove.textContent = '×';
  tdRemove.appendChild(btnRemove);

  tr.append(tdNo, tdText, tdPic, tdRemove);
  infoTbody.appendChild(tr);
  renumberInfoRows();
  updateInfoCountBadge();
  return tr;
}

function collectInfoRowsFromDOM(){
  const rows = [];
  infoTbody.querySelectorAll('tr[data-info-row="1"]').forEach(tr => {
    const text = tr.querySelector('.info-text').value;
    const img = tr.querySelector('.info-pic-preview');
    const pic = img.style.display !== 'none' ? img.src : '';

    if (tr.dataset.itemKey){
      rows.push({
        itemKey: tr.dataset.itemKey,
        name: tr.dataset.name || '',
        code: tr.dataset.code || '',
        qty: parseNum(tr.dataset.qty),
        cost: parseNum(tr.dataset.cost),
        total: parseNum(tr.dataset.total),
        text,
        pic
      });
    } else if (text.trim() || pic){
      rows.push({ text, pic });
    }
  });
  return rows;
}

function persistInfoFromDOM(statusLabel){
  const rows = collectInfoRowsFromDOM();
  if (!saveInfoRowsToStorage(rows)) return false;
  if (statusLabel){
    infoSaveStatus.textContent = statusLabel;
    infoSaveStatus.classList.add('show');
    setTimeout(() => infoSaveStatus.classList.remove('show'), 1800);
  }
  return true;
}

function scheduleInfoAutoSave(){
  clearTimeout(infoAutoSaveTimer);
  infoAutoSaveTimer = setTimeout(() => {
    persistInfoFromDOM('Auto-saved');
  }, 350);
}

function applyInfoFilter(){
  const q = infoSearchInput.value.trim().toLowerCase();
  infoTbody.querySelectorAll('tr[data-info-row="1"]').forEach(tr => {
    const text = tr.querySelector('.info-text').value.toLowerCase();
    const name = (tr.dataset.name || '').toLowerCase();
    const code = (tr.dataset.code || '').toLowerCase();
    const matches = !q || text.includes(q) || name.includes(q) || code.includes(q);
    tr.style.display = matches ? '' : 'none';
  });
}

function renderInfoRows(){
  infoTbody.innerHTML = '';
  const rows = getOrderedInfoRows(getInfoRows(), infoSortSelect ? infoSortSelect.value : 'name-asc');
  if (rows.length){
    rows.forEach(r => createInfoRow(r));
  } else {
    createInfoRow();
  }
  applyInfoFilter();
  renumberInfoRows();
  updateInfoCountBadge();
}

infoSearchInput.addEventListener('input', applyInfoFilter);
if (infoSortSelect){
  infoSortSelect.addEventListener('change', renderInfoRows);
}

addInfoRowBtn.addEventListener('click', () => {
  infoSearchInput.value = '';
  applyInfoFilter();
  const tr = createInfoRow();
  tr.querySelector('.info-text').focus();
});

infoTbody.addEventListener('input', (e) => {
  if (e.target.classList.contains('info-text')){
    scheduleInfoAutoSave();
  }
});

infoTbody.addEventListener('change', async (e) => {
  if (!e.target.classList.contains('info-pic-input')) return;
  const file = e.target.files[0];
  if (!file) return;

  try{
    const dataUrl = await resizeImageToDataURL(file, 640);
    const tr = e.target.closest('tr');
    const img = tr.querySelector('.info-pic-preview');
    const placeholder = tr.querySelector('.info-pic-placeholder');
    const actions = tr.querySelector('.info-pic-actions');
    img.src = dataUrl;
    img.style.display = 'block';
    placeholder.style.display = 'none';
    actions.style.display = 'flex';
    persistInfoFromDOM('Auto-saved');
  } catch (err){
    await showAlert('Could not load the selected image.');
  }
});

infoTbody.addEventListener('click', async (e) => {
  const tr = e.target.closest('tr');
  if (!tr) return;

  if (e.target.classList.contains('info-pic-zoom')){
    const img = tr.querySelector('.info-pic-preview');
    const caption = tr.dataset.name || tr.querySelector('.info-text').value.trim();
    if (img && img.src && img.style.display !== 'none'){
      openLightbox(img.src, caption || 'Equipment Photo');
    }
    return;
  }

  if (e.target.classList.contains('info-pic-clear')){
    const img = tr.querySelector('.info-pic-preview');
    const placeholder = tr.querySelector('.info-pic-placeholder');
    const actions = tr.querySelector('.info-pic-actions');
    const fileInput = tr.querySelector('.info-pic-input');
    img.removeAttribute('src');
    img.style.display = 'none';
    placeholder.style.display = 'flex';
    actions.style.display = 'none';
    fileInput.value = '';
    persistInfoFromDOM('Auto-saved');
    return;
  }

  if (e.target.classList.contains('row-remove')){
    const isSynced = Boolean(tr.dataset.itemKey);
    const hasContent = isSynced ||
      tr.querySelector('.info-text').value.trim() !== '' ||
      tr.querySelector('.info-pic-preview').style.display !== 'none';

    if (hasContent){
      const label = tr.dataset.name || 'this Info row';
      const msg = isSynced
        ? `Remove "${label}" from Info? (It will re-sync automatically if updated in Inventory.)`
        : 'Remove this Info row?';
      const confirmed = await showConfirm(msg);
      if (!confirmed) return;
    }

    tr.remove();
    persistInfoFromDOM('Auto-saved');
    if (infoTbody.children.length === 0){
      createInfoRow();
    }
    renumberInfoRows();
    updateInfoCountBadge();
  }
});

saveInfoBtn.addEventListener('click', async () => {
  if (!persistInfoFromDOM('Saved!')) return;
  showToast('Info entries saved!', 'success');
});

/* ===== ORGANIZED BY-DATE VIEW (inside Inventory tab) ===== */
const itemNameSuggestions = document.getElementById('itemNameSuggestions');
const itemCodeSuggestions = document.getElementById('itemCodeSuggestions');

function refreshAutocompleteLists(){
  const inventory = getInventory();
  const seenNames = new Set();
  const seenCodes = new Set();

  itemNameSuggestions.innerHTML = '';
  itemCodeSuggestions.innerHTML = '';

  inventory.forEach(item => {
    const name = String(item.name || '').trim();
    const code = String(item.code || '').trim();
    if (name && !seenNames.has(name.toLowerCase())){
      seenNames.add(name.toLowerCase());
      const opt = document.createElement('option');
      opt.value = name;
      if (code) opt.label = code;
      itemNameSuggestions.appendChild(opt);
    }
    if (code && !seenCodes.has(code.toLowerCase())){
      seenCodes.add(code.toLowerCase());
      const opt = document.createElement('option');
      opt.value = code;
      if (name) opt.label = name;
      itemCodeSuggestions.appendChild(opt);
    }
  });
}

function removeItemFromByDate(name, code){
  const targetKey = makeItemKey(name, code);
  const records = getAllRecords();
  let changed = false;

  Object.keys(records).forEach(d => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    const filtered = rows.filter(r => makeItemKey(r.name, r.code) !== targetKey);
    if (filtered.length !== rows.length){
      changed = true;
      if (filtered.length){
        records[d] = filtered;
      } else {
        delete records[d];
      }
    }
  });

  if (changed){
    saveAllRecords(records);
  }
}

function recordTransactionByDate(tx){
  const cleanName = String(tx.name || '').trim();
  const cleanCode = String(tx.code || '').trim();
  const qty = Math.max(0, parseNum(tx.quantity));
  if ((!cleanName && !cleanCode) || qty <= 0) return;

  const type = tx.type === 'OUT' ? 'OUT' : 'IN';
  const date = tx.dateOverride || getLocalDateString();
  const time = tx.time || getLocalTimeString();
  const cost = Math.max(0, parseNum(tx.cost));

  const records = getAllRecords();
  const rows = Array.isArray(records[date]) ? records[date].map(r => ({ ...r })) : [];

  rows.push({
    type,
    quantity: qty,
    name: cleanName,
    code: cleanCode,
    cost,
    date,
    time
  });

  records[date] = rows;
  saveAllRecords(records);

  if (activeView === 'inventory' && inventorySubView === 'byDate'){
    renderByDateGroups();
  }
}

function ensureInventorySyncedToByDate(){
  if (memoryStore[MIGRATED_KEY] === '1') return;

  const inventory = getInventory();
  if (!inventory.length){
    setMigratedFlag(true);
    return;
  }

  const records = getAllRecords();
  const recordedKeys = new Set();

  Object.keys(records).forEach(d => {
    const rows = Array.isArray(records[d]) ? records[d] : [];
    rows.forEach(r => {
      recordedKeys.add(makeItemKey(r.name, r.code));
    });
  });

  const today = getLocalDateString();
  const time = getLocalTimeString();
  const todayRows = Array.isArray(records[today]) ? records[today].map(r => ({ ...r })) : [];
  let changed = false;

  inventory.forEach(item => {
    const name = String(item.name || '').trim();
    const code = String(item.code || '').trim();
    const key = makeItemKey(name, code);
    const qty = Math.max(0, parseNum(item.qty));
    if ((!name && !code) || qty <= 0) return;

    if (!recordedKeys.has(key)){
      todayRows.push({
        type: 'IN',
        quantity: qty,
        name,
        code,
        cost: Math.max(0, parseNum(item.cost)),
        date: today,
        time
      });
      recordedKeys.add(key);
      changed = true;
    }
  });

  if (changed){
    records[today] = todayRows;
    saveAllRecords(records);
  }
  setMigratedFlag(true);
}

function renderByDateGroups(){
  const records = getAllRecords();
  const allDates = Object.keys(records).sort().reverse();
  const query = inventorySearchInput.value.trim().toLowerCase();
  const typeFilter = historyTypeFilter ? historyTypeFilter.value : 'all';
  const today = getLocalDateString();

  byDateGroupsWrap.innerHTML = '';

  let visibleDatesCount = 0;
  let totalInUnits = 0;
  let totalOutUnits = 0;
  let netValue = 0;

  allDates.forEach(date => {
    const rows = Array.isArray(records[date]) ? records[date] : [];
    const dateMatches = query && date.toLowerCase().includes(query);

    const chronological = rows.map((row, idx) => ({
      row,
      type: row.type === 'OUT' ? 'OUT' : 'IN',
      idx
    })).reverse();

    const filteredRows = chronological.filter(({ row, type }) => {
      if (typeFilter === 'IN' && (type !== 'IN' || row.hiddenFromInView)) return false;
      if (typeFilter === 'OUT' && (type !== 'OUT' || row.hiddenFromOutView)) return false;
      if (!query || dateMatches) return true;
      return String(row.name || '').toLowerCase().includes(query) ||
             String(row.code || '').toLowerCase().includes(query) ||
             type.toLowerCase().includes(query);
    });

    if (filteredRows.length === 0) return;

    visibleDatesCount++;

    let dateInUnits = 0;
    let dateOutUnits = 0;
    let dateNetValue = 0;
    filteredRows.forEach(({ row, type }) => {
      const q = Math.max(0, parseNum(row.quantity));
      const c = Math.max(0, parseNum(row.cost));
      const amount = q * c;
      if (type === 'OUT'){
        dateOutUnits += q;
        dateNetValue -= amount;
      } else {
        dateInUnits += q;
        dateNetValue += amount;
      }
    });
    totalInUnits += dateInUnits;
    totalOutUnits += dateOutUnits;
    netValue += dateNetValue;

    const groupEl = document.createElement('div');
    groupEl.className = 'bydate-group';
    groupEl.dataset.date = date;

    const headerEl = document.createElement('div');
    headerEl.className = 'bydate-group-header';

    const titleEl = document.createElement('div');
    titleEl.className = 'bydate-group-title';

    const dateText = document.createElement('span');
    dateText.className = 'bydate-group-date';
    dateText.textContent = date;
    titleEl.appendChild(dateText);

    if (date === today){
      const todayPill = document.createElement('span');
      todayPill.className = 'bydate-today-pill';
      todayPill.textContent = 'Today';
      titleEl.appendChild(todayPill);
    }

    const txCountPill = document.createElement('span');
    txCountPill.className = 'count-badge';
    txCountPill.textContent = `${filteredRows.length} transaction${filteredRows.length === 1 ? '' : 's'}`;
    titleEl.appendChild(txCountPill);

    const summaryEl = document.createElement('div');
    summaryEl.className = 'bydate-group-summary';

    if (dateInUnits > 0){
      const inPill = document.createElement('span');
      inPill.className = 'tx-badge tx-badge-in';
      inPill.textContent = `IN: +${formatComma(dateInUnits, 0)}`;
      summaryEl.appendChild(inPill);
    }
    if (dateOutUnits > 0){
      const outPill = document.createElement('span');
      outPill.className = 'tx-badge tx-badge-out';
      outPill.textContent = `OUT: −${formatComma(dateOutUnits, 0)}`;
      summaryEl.appendChild(outPill);
    }

    headerEl.append(titleEl, summaryEl);

    const tableWrap = document.createElement('div');
    tableWrap.className = 'panel-table-wrap';

    const showTypeCol = typeFilter !== 'all';
    const table = document.createElement('table');
    table.className = `data-table bydate-group-table${showTypeCol ? ' has-type-col' : ''}`;

    const thead = document.createElement('thead');
    thead.innerHTML = showTypeCol
      ? '<tr><th>No.</th><th>Type</th><th>Qty</th><th>Name</th><th>Name Code</th><th>Unit Cost</th><th>Total</th><th>Date</th></tr>'
      : '<tr><th>No.</th><th>Qty</th><th>Name</th><th>Name Code</th><th>Unit Cost</th><th>Total</th><th>Date</th></tr>';

    const tbody = document.createElement('tbody');

    filteredRows.forEach(({ row, type }, displayIdx) => {
      const qty = Math.max(0, parseNum(row.quantity));
      const cost = Math.max(0, parseNum(row.cost));
      const total = qty * cost;
      const rowDate = row.date || date;
      const dateLabel = row.time ? `${rowDate} · ${row.time}` : rowDate;

      const tr = document.createElement('tr');

      const tdNo = document.createElement('td');
      tdNo.textContent = String(displayIdx + 1);

      const tdQty = document.createElement('td');
      tdQty.className = 'cell-text qty-col';
      tdQty.textContent = `${type === 'OUT' ? '−' : '+'}${formatComma(qty, 0)}`;

      const tdName = document.createElement('td');
      tdName.className = 'cell-text';
      tdName.textContent = row.name || '';

      const tdCode = document.createElement('td');
      tdCode.className = 'cell-text';
      tdCode.textContent = row.code || '';

      const tdCost = document.createElement('td');
      tdCost.className = 'cell-text cost-col';
      tdCost.textContent = formatComma(cost, 2);

      const tdTotal = document.createElement('td');
      tdTotal.className = 'cell-text total-col';
      tdTotal.textContent = formatComma(total, 2);

      const tdDate = document.createElement('td');
      tdDate.className = 'cell-text';
      tdDate.textContent = dateLabel;

      if (showTypeCol){
        const tdType = document.createElement('td');
        const badge = document.createElement('span');
        badge.className = `tx-badge ${type === 'OUT' ? 'tx-badge-out' : 'tx-badge-in'}`;
        badge.textContent = type;
        tdType.appendChild(badge);
        tr.append(tdNo, tdType, tdQty, tdName, tdCode, tdCost, tdTotal, tdDate);
      } else {
        tr.append(tdNo, tdQty, tdName, tdCode, tdCost, tdTotal, tdDate);
      }
      tbody.appendChild(tr);
    });

    table.append(thead, tbody);
    tableWrap.appendChild(table);
    groupEl.append(headerEl, tableWrap);
    byDateGroupsWrap.appendChild(groupEl);
  });

  if (visibleDatesCount === 0){
    const empty = document.createElement('div');
    empty.className = 'bydate-empty-state';
    empty.textContent = allDates.length === 0
      ? 'No Stock IN or Stock OUT transactions yet. Record an item in All Items to start tracking.'
      : 'No transactions match your search or filter.';
    byDateGroupsWrap.appendChild(empty);
  }

  const netUnits = totalInUnits - totalOutUnits;
  inventoryCountBadge.textContent = (query || typeFilter !== 'all')
    ? `${visibleDatesCount} of ${allDates.length} date${allDates.length === 1 ? '' : 's'}`
    : `${allDates.length} date${allDates.length === 1 ? '' : 's'}`;
  inventoryUnitsSummary.textContent = `IN: +${formatComma(totalInUnits, 0)} · OUT: −${formatComma(totalOutUnits, 0)} · Net: ${formatComma(netUnits, 0)} units`;
  inventoryGrandTotal.textContent = formatComma(netValue, 2);
  updateClearHistoryBtnVisibility();
}

/* ===== BACKUP EXPORT / IMPORT (.json) ===== */
const exportBackupBtn = document.getElementById('exportBackupBtn');
const importBackupBtn = document.getElementById('importBackupBtn');
const importBackupInput = document.getElementById('importBackupInput');

exportBackupBtn.addEventListener('click', async () => {
  const payload = {
    app: 'Tabuko Energy Network Corporation - Inventory System',
    version: 1,
    exportedAt: new Date().toISOString(),
    inventory: getInventory(),
    byDateRecords: getAllRecords(),
    infoRows: getInfoRows()
  };

  const saved = await saveTextFileWithPicker(
    JSON.stringify(payload, null, 2),
    `tabuko-backup-${getLocalDateString()}.json`,
    'application/json',
    '.json',
    'JSON Backup'
  );
  if (saved) showToast('Backup exported!', 'success');
});

importBackupBtn.addEventListener('click', () => {
  importBackupInput.value = '';
  importBackupInput.click();
});

importBackupInput.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  try{
    const text = await file.text();
    const data = JSON.parse(text);
    if (!data || typeof data !== 'object'){
      await showAlert('Invalid backup file format.');
      return;
    }

    const inventory = Array.isArray(data.inventory) ? data.inventory : [];
    const byDateRecords = data.byDateRecords && typeof data.byDateRecords === 'object' && !Array.isArray(data.byDateRecords)
      ? data.byDateRecords
      : {};
    const infoRows = Array.isArray(data.infoRows) ? data.infoRows : [];

    const confirmed = await showConfirm('Import this backup? Existing data in this browser will be replaced.');
    if (!confirmed) return;

    if (!saveInventory(inventory) || !saveAllRecords(byDateRecords) || !saveInfoRowsToStorage(infoRows)){
      return;
    }

    memoryStore[HISTORY_UNDO_KEY] = {};
    mirrorLocal(HISTORY_UNDO_KEY, {});
    setMigratedFlag(false);
    ensureInventorySyncedToByDate();
    syncInventoryToInfo();
    refreshAutocompleteLists();
    if (activeView === 'hero') renderDashboard();
    if (activeView === 'inventory') renderInventoryActiveView();
    if (activeView === 'info') renderInfoRows();

    showToast('Backup restored successfully!', 'success');
  } catch (err){
    await showAlert('Could not read the backup file. Make sure it is a valid .json backup.');
  }
});

/* ===== INITIALIZE ON LOAD ===== */
async function startApp(){
  try{
    const res = await fetch('/api/state', { cache: 'no-store' });
    if (!res.ok) throw new Error('database unavailable');
    const data = await res.json();
    databaseOnline = true;
    if (stateHasData(data)){
      applyState(data);
    } else if (localHasData()){
      loadMemoryFromLocal();
      await persistNow();
    } else {
      applyState(data);
    }
    setDbStatus(true);
  } catch (err){
    databaseOnline = false;
    loadMemoryFromLocal();
    setDbStatus(false);
    showAlert('The database is not running, so new entries stay in this browser only and can disappear. Close this page, then double-click "Start Inventory.bat" and use the page it opens.');
  }

  ensureInventorySyncedToByDate();
  syncInventoryToInfo();
  showHero();
}

startApp();

/* ===== PWA SERVICE WORKER & INSTALL PROMPT ===== */
const installAppBtn = document.getElementById('installAppBtn');
let deferredInstallPrompt = null;

if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')){
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
  if (installAppBtn) installAppBtn.hidden = false;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (installAppBtn) installAppBtn.hidden = true;
});

if (installAppBtn){
  installAppBtn.addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    await deferredInstallPrompt.prompt();
    const { outcome } = await deferredInstallPrompt.userChoice;
    if (outcome === 'accepted'){
      deferredInstallPrompt = null;
      installAppBtn.hidden = true;
    }
  });
}
