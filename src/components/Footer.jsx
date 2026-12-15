import React, { useEffect, useRef, useState } from 'react';

export default function Footer({
  cloudStatus,
  isCloudConnected,
  onOpenCloudSync,
  onExportBackup,
  onImportBackup
}) {
  const fileInputRef = useRef(null);
  const [installPrompt, setInstallPrompt] = useState(null);

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault();
      setInstallPrompt(e);
    };
    const onAppInstalled = () => setInstallPrompt(null);

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const { outcome } = await installPrompt.userChoice;
    if (outcome === 'accepted') setInstallPrompt(null);
  };

  return (
    <footer>
      <p>
        &copy; 2026 Tabuko Energy Network Corporation &middot; Inventory Management System
        <button
          type="button"
          className={`cloud-status-pill${isCloudConnected ? ' connected' : ''}${
            cloudStatus === 'Saving...' || cloudStatus === 'Syncing...' ? ' saving' : ''
          }`}
          onClick={onOpenCloudSync}
          title="Changes save automatically to the cloud database"
        >
          {cloudStatus}
        </button>
      </p>
      <div className="footer-backup" aria-label="Data backup tools">
        {installPrompt && (
          <button type="button" className="footer-backup-btn" onClick={handleInstallClick}>
            Install App
          </button>
        )}
        <button type="button" className="footer-backup-btn" onClick={onOpenCloudSync}>
          Cloud Sync
        </button>
        <button type="button" className="footer-backup-btn" onClick={onExportBackup}>
          Export Backup (.json)
        </button>
        <button
          type="button"
          className="footer-backup-btn"
          onClick={() => {
            if (fileInputRef.current) {
              fileInputRef.current.value = '';
              fileInputRef.current.click();
            }
          }}
        >
          Import Backup (.json)
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onImportBackup(file);
          }}
        />
      </div>
    </footer>
  );
}
