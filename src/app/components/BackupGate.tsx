import { useEffect, useRef, useState } from 'react';
import { checkBackup, resolveBackup, startAutoBackup, useBackupStatus } from '../backup';
import { useApp } from '../state';

const DATE_TIME = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const fmtStamp = (iso: string) => DATE_TIME.format(new Date(iso));

/** Startprüfung der Sicherung, automatisches Sichern und Dialog, wenn die Datei neuer ist. */
export function BackupGate() {
  const { pkg } = useApp();
  const status = useBackupStatus();
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void checkBackup(pkg);
    return startAutoBackup(pkg);
  }, [pkg]);

  const open = status.phase === 'frage' && !!status.pending;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const choose = async (choice: 'datei' | 'browser') => {
    setBusy(true);
    try {
      await resolveBackup(pkg, choice);
    } finally {
      setBusy(false);
    }
  };

  const p = status.pending;
  return (
    <dialog
      ref={ref}
      className="backup-dialog"
      aria-labelledby="backup-dialog-h"
      aria-describedby="backup-dialog-text"
      // Escape darf den Dialog nicht ohne Entscheidung schließen, sonst bliebe die Sicherung pausiert.
      onCancel={(e) => e.preventDefault()}
    >
      {p && (
        <>
          <h2 id="backup-dialog-h">Neuere Sicherung gefunden</h2>
          <p id="backup-dialog-text">
            Die Sicherungsdatei neben dem Lernpaket ist neuer als der Stand in diesem Browser. Welcher Stand soll gelten? Der andere wird nicht gelöscht: Ältere Sicherungen bleiben als <code>progress.&lt;zeit&gt;.json</code> erhalten.
          </p>
          <dl className="backup-compare">
            <div>
              <dt>Sicherungsdatei</dt>
              <dd>
                vom {fmtStamp(p.file.exportedAt)}, {p.fileEntries} Einträge
              </dd>
            </div>
            <div>
              <dt>Dieser Browser</dt>
              <dd>
                {p.localEntries} Einträge, {p.lastSync ? `zuletzt abgeglichen am ${fmtStamp(p.lastSync)}` : 'noch nie abgeglichen'}
              </dd>
            </div>
          </dl>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void choose('datei')}>
              Sicherung laden
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => void choose('browser')}>
              Browserstand behalten
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
