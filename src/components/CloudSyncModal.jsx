import React, { useEffect, useState } from 'react';
import { pingCloud } from '../utils/cloudSync.js';

export default function CloudSyncModal({
  open,
  config,
  cloudStatus,
  onClose,
  onSaveConfig,
  onDisconnect,
  onSyncNow
}) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [workspaceId, setWorkspaceId] = useState('default');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');

  useEffect(() => {
    if (!open) return;
    setUrl(config?.url || '');
    setAnonKey(config?.anonKey || '');
    setWorkspaceId(config?.workspaceId || 'default');
    setTestResult('');
  }, [open, config]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setTestResult('');
    try {
      await onSaveConfig({
        url: url.trim(),
        anonKey: anonKey.trim(),
        workspaceId: workspaceId.trim() || 'default'
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const result = await pingCloud({ url, anonKey, workspaceId });
      setTestResult(
        `Connected. ${result.rows > 0 ? 'Existing cloud data found.' : 'Table is empty and ready.'}`
      );
    } catch (err) {
      setTestResult(`Failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setTesting(false);
    }
  };

  const handleSyncNow = async () => {
    if (!onSyncNow) return;
    setSaving(true);
    try {
      await onSyncNow();
    } finally {
      setSaving(false);
    }
  };

  const busy = saving || testing;

  return (
    <div
      className="confirm-overlay show"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloudModalTitle"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="confirm-box cloud-modal-box">
        <h3 className="confirm-title" id="cloudModalTitle">Cloud Database Sync</h3>
        <p className="cloud-modal-desc">
          {config?.fromEnv
            ? 'Your data saves automatically to the shared cloud database. Nothing to set up.'
            : 'Connect your Supabase project so all items, history, and Info notes/photos stay synced across all your devices automatically.'}
        </p>

        {!config?.fromEnv && (
          <p className="cloud-modal-hint">
            First time? Run <code>supabase/schema.sql</code> in the Supabase SQL Editor, then paste the
            Project URL and anon key below. Use the same Workspace ID on every device.
          </p>
        )}

        {config?.fromEnv && (
          <p className="cloud-modal-note">
            Connected automatically on every device — no configuration needed.
          </p>
        )}

        {!config?.fromEnv && (
          <form className="cloud-form" onSubmit={handleSubmit}>
            <label className="cloud-field">
              <span>Supabase Project URL</span>
              <input
                type="url"
                className="toolbar-input"
                placeholder="https://xxxxx.supabase.co"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                required
              />
            </label>

            <label className="cloud-field">
              <span>Supabase Anon Key</span>
              <input
                type="text"
                className="toolbar-input"
                placeholder="eyJhbGciOi..."
                value={anonKey}
                onChange={(e) => setAnonKey(e.target.value)}
                required
              />
            </label>

            <label className="cloud-field">
              <span>Workspace ID</span>
              <input
                type="text"
                className="toolbar-input"
                placeholder="default"
                value={workspaceId}
                onChange={(e) => setWorkspaceId(e.target.value)}
              />
            </label>

            <div className="cloud-status-row">
              <span>Status: <strong>{cloudStatus}</strong></span>
            </div>

            {testResult && (
              <p className={`cloud-test-result${testResult.startsWith('Failed') ? ' error' : ' ok'}`}>
                {testResult}
              </p>
            )}

            <div className="confirm-actions cloud-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-outline"
                onClick={handleTest}
                disabled={busy || !url.trim() || !anonKey.trim()}
              >
                {testing ? 'Testing...' : 'Test Connection'}
              </button>
              {config && (
                <button
                  type="button"
                  className="btn btn-danger-outline"
                  onClick={onDisconnect}
                  disabled={busy}
                >
                  Disconnect
                </button>
              )}
              {config && (
                <button
                  type="button"
                  className="btn btn-info"
                  onClick={handleSyncNow}
                  disabled={busy}
                >
                  {saving ? 'Syncing...' : 'Sync Now'}
                </button>
              )}
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {saving ? 'Connecting...' : 'Save & Sync'}
              </button>
            </div>
          </form>
        )}

        {config?.fromEnv && (
          <div className="cloud-actions cloud-actions-simple">
            <span className="cloud-status-row">
              Status: <strong>{cloudStatus}</strong>
            </span>
            <div className="cloud-actions-buttons">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-info"
                onClick={handleSyncNow}
                disabled={busy}
              >
                {saving ? 'Syncing...' : 'Sync Now'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
