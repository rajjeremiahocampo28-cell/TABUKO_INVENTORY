export const CLOUD_CONFIG_KEY = 'tabuko-cloud-config';

export function getCloudConfig() {
  const envUrl =
    typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.VITE_SUPABASE_URL || '').trim()
      : '';
  const envKey =
    typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim()
      : '';
  const envWorkspace =
    typeof import.meta !== 'undefined' && import.meta.env
      ? String(import.meta.env.VITE_SUPABASE_WORKSPACE || 'default').trim()
      : 'default';

  if (envUrl && envKey) {
    return {
      url: envUrl.replace(/\/+$/, ''),
      anonKey: envKey,
      workspaceId: envWorkspace || 'default',
      fromEnv: true
    };
  }

  try {
    const raw = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.url && parsed.anonKey) {
      return {
        url: String(parsed.url).trim().replace(/\/+$/, ''),
        anonKey: String(parsed.anonKey).trim(),
        workspaceId: String(parsed.workspaceId || 'default').trim() || 'default',
        fromEnv: false
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function saveCloudConfig(config) {
  try {
    if (!config || !config.url || !config.anonKey) {
      localStorage.removeItem(CLOUD_CONFIG_KEY);
      return true;
    }
    localStorage.setItem(
      CLOUD_CONFIG_KEY,
      JSON.stringify({
        url: String(config.url).trim().replace(/\/+$/, ''),
        anonKey: String(config.anonKey).trim(),
        workspaceId: String(config.workspaceId || 'default').trim() || 'default'
      })
    );
    return true;
  } catch {
    return false;
  }
}

export function stateHasData(state) {
  if (!state) return false;
  const invLen = Array.isArray(state.inventory) ? state.inventory.length : 0;
  const recLen =
    state.byDateRecords && typeof state.byDateRecords === 'object'
      ? Object.keys(state.byDateRecords).length
      : 0;
  const infoLen = Array.isArray(state.infoRows) ? state.infoRows.length : 0;
  return invLen > 0 || recLen > 0 || infoLen > 0;
}

function buildHeaders(config) {
  return {
    apikey: config.anonKey,
    Authorization: `Bearer ${config.anonKey}`,
    'Content-Type': 'application/json'
  };
}

function normalizeConfig(config) {
  if (!config || !config.url || !config.anonKey) return null;
  return {
    url: String(config.url).trim().replace(/\/+$/, ''),
    anonKey: String(config.anonKey).trim(),
    workspaceId: String(config.workspaceId || 'default').trim() || 'default'
  };
}

async function describeError(res, action) {
  let detail = '';
  try {
    const text = await res.text();
    detail = String(text || '').replace(/\s+/g, ' ').slice(0, 220);
  } catch {
    detail = '';
  }

  if (res.status === 404) {
    return new Error(
      `${action} failed (404). The table "tabuko_app_state" was not found — run supabase/schema.sql in the Supabase SQL Editor first.`
    );
  }
  if (res.status === 401 || res.status === 403) {
    return new Error(
      `${action} failed (${res.status}). Check the Supabase anon key and the row-level security policy in schema.sql.`
    );
  }
  if (res.status === 409) {
    return new Error(`${action} failed (409 conflict). Try "Sync Now" again.`);
  }
  return new Error(`${action} failed (${res.status})${detail ? `: ${detail}` : ''}`);
}

/**
 * Quick connection check used by the Cloud Sync dialog.
 * Returns the row count and the latest server timestamp.
 */
export async function pingCloud(config) {
  const cfg = normalizeConfig(config);
  if (!cfg) throw new Error('Enter a Supabase project URL and anon key first.');

  const endpoint = `${cfg.url}/rest/v1/tabuko_app_state?select=id,updated_at&limit=1`;
  const res = await fetch(endpoint, {
    method: 'GET',
    headers: buildHeaders(cfg),
    cache: 'no-store'
  });

  if (!res.ok) throw await describeError(res, 'Connection test');

  const rows = await res.json();
  return {
    ok: true,
    rows: Array.isArray(rows) ? rows.length : 0,
    updatedAt: Array.isArray(rows) && rows[0] ? rows[0].updated_at || '' : ''
  };
}

export async function fetchCloudState(config) {
  const cfg = normalizeConfig(config);
  if (!cfg) return null;

  const endpoint = `${cfg.url}/rest/v1/tabuko_app_state?id=eq.${encodeURIComponent(
    cfg.workspaceId
  )}&select=inventory,by_date_records,info_rows,history_undo,updated_at`;

  const res = await fetch(endpoint, {
    method: 'GET',
    headers: buildHeaders(cfg),
    cache: 'no-store'
  });

  if (!res.ok) throw await describeError(res, 'Cloud read');

  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const row = rows[0];
  return {
    inventory: Array.isArray(row.inventory) ? row.inventory : [],
    byDateRecords:
      row.by_date_records && typeof row.by_date_records === 'object' && !Array.isArray(row.by_date_records)
        ? row.by_date_records
        : {},
    infoRows: Array.isArray(row.info_rows) ? row.info_rows : [],
    historyUndo:
      row.history_undo && typeof row.history_undo === 'object' && !Array.isArray(row.history_undo)
        ? row.history_undo
        : {},
    updatedAt: row.updated_at || ''
  };
}

export async function pushCloudState(config, state, options = {}) {
  const cfg = normalizeConfig(config);
  if (!cfg) return null;

  const endpoint = `${cfg.url}/rest/v1/tabuko_app_state`;

  const payload = {
    id: cfg.workspaceId,
    inventory: Array.isArray(state.inventory) ? state.inventory : [],
    by_date_records:
      state.byDateRecords && typeof state.byDateRecords === 'object' ? state.byDateRecords : {},
    info_rows: Array.isArray(state.infoRows) ? state.infoRows : [],
    history_undo:
      state.historyUndo && typeof state.historyUndo === 'object' ? state.historyUndo : {},
    updated_at: new Date().toISOString()
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      ...buildHeaders(cfg),
      Prefer: 'resolution=merge-duplicates,return=representation'
    },
    body: JSON.stringify(payload),
    keepalive: Boolean(options.keepalive)
  });

  if (!res.ok) throw await describeError(res, 'Cloud save');

  let saved = null;
  try {
    const rows = await res.json();
    saved = Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    saved = null;
  }

  return {
    ...payload,
    updatedAt: (saved && saved.updated_at) || payload.updated_at
  };
}
