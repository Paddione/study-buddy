import { useSyncExternalStore } from 'react';
import { store, type ExportFile, type PlanSettings } from './store';

/**
 * Automatische Sicherung des Fortschritts als `progress.json` neben dem Lernpaket
 * (Endpunkt `/api/progress/<paket>` des Vite-Servers). Gesichert wird gebündelt höchstens alle
 * 10 s nach Änderungen und beim Verlassen der Seite. Beim Start stellt `checkBackup` einen leeren
 * Browser aus der Datei wieder her oder meldet, dass die Datei neuer ist als der Browserstand.
 */

export const SAVE_GAP_MS = 10_000;
const FIRST_DELAY_MS = 1_000;

export type BackupPhase = 'pruefen' | 'frage' | 'bereit';

export interface BackupStatus {
  phase: BackupPhase;
  /** Zeitpunkt der letzten erfolgreichen Sicherung (diese Sitzung oder Stand der Datei) */
  lastSavedAt: string | null;
  error: string | null;
  restoredAt: string | null;
  /** neuere Sicherung, über die entschieden werden muss */
  pending: { file: ExportFile; fileEntries: number; localEntries: number; lastSync: string | null } | null;
}

let status: BackupStatus = { phase: 'pruefen', lastSavedAt: null, error: null, restoredAt: null, pending: null };
const listeners = new Set<() => void>();

function setStatus(patch: Partial<BackupStatus>): void {
  status = { ...status, ...patch };
  for (const l of listeners) l();
}

export function useBackupStatus(): BackupStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );
}

const url = (pkg: string) => `./api/progress/${encodeURIComponent(pkg)}`;
const syncKey = (pkg: string) => `study-buddy:sync:${pkg}`;
/** Die Auto-Sicherung läuft nach einer Entscheidung im Dialog weiter (siehe resolveBackup). */
export const BACKUP_FLUSH_EVENT = 'study-buddy:backup-flush';

/** Einträge, die nur Navigation festhalten, machen einen Browser nicht „nicht leer“. */
function meaningful(entries: Record<string, unknown>): string[] {
  return Object.keys(entries).filter((k) => !/\|(opened|time)\|/.test(k));
}

function sameEntries(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const norm = (e: Record<string, unknown>) => JSON.stringify(Object.keys(e).sort().map((k) => [k, e[k]]));
  return norm(a) === norm(b);
}

async function errorText(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ?? `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

export async function fetchBackup(pkg: string): Promise<ExportFile | null> {
  const res = await fetch(url(pkg), { cache: 'no-store' });
  if (res.status === 204) return null;
  if (!res.ok) throw new Error(await errorText(res));
  return (await res.json()) as ExportFile;
}

export async function saveBackup(pkg: string, keepalive = false): Promise<void> {
  const data = await store.exportProgress(pkg);
  try {
    const res = await fetch(url(pkg), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), keepalive });
    if (!res.ok) throw new Error(await errorText(res));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    setStatus({ error: `Sicherung fehlgeschlagen: ${message}` });
    throw e;
  }
  localStorage.setItem(syncKey(pkg), data.exportedAt);
  setStatus({ lastSavedAt: new Date().toISOString(), error: null });
}

/** Startprüfung: leeren Browser wiederherstellen, bei neuerer, abweichender Datei nachfragen. */
export async function checkBackup(pkg: string): Promise<void> {
  setStatus({ phase: 'pruefen', pending: null });
  let file: ExportFile | null;
  try {
    file = await fetchBackup(pkg);
  } catch (e) {
    setStatus({ phase: 'bereit', error: `Sicherung nicht lesbar: ${e instanceof Error ? e.message : String(e)}` });
    return;
  }
  if (!file) return setStatus({ phase: 'bereit' });
  const local = await store.exportProgress(pkg);
  const lastSync = localStorage.getItem(syncKey(pkg));
  if (!meaningful(local.entries).length) {
    await store.importProgress(pkg, file);
    localStorage.setItem(syncKey(pkg), file.exportedAt);
    return setStatus({ phase: 'bereit', restoredAt: file.exportedAt, lastSavedAt: file.exportedAt });
  }
  if ((lastSync && file.exportedAt <= lastSync) || sameEntries(file.entries, local.entries)) {
    localStorage.setItem(syncKey(pkg), lastSync && lastSync > file.exportedAt ? lastSync : file.exportedAt);
    return setStatus({ phase: 'bereit', lastSavedAt: status.lastSavedAt ?? file.exportedAt });
  }
  setStatus({ phase: 'frage', pending: { file, fileEntries: Object.keys(file.entries).length, localEntries: Object.keys(local.entries).length, lastSync } });
}

/** Entscheidung im Wiederherstellungsdialog. */
export async function resolveBackup(pkg: string, choice: 'datei' | 'browser'): Promise<void> {
  const pending = status.pending;
  if (!pending) return;
  if (choice === 'datei') {
    await store.importProgress(pkg, pending.file);
    localStorage.setItem(syncKey(pkg), pending.file.exportedAt);
    setStatus({ phase: 'bereit', pending: null, restoredAt: pending.file.exportedAt, lastSavedAt: pending.file.exportedAt });
    if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(BACKUP_FLUSH_EVENT));
  } else {
    // Klausurtermin aus der Datei übernehmen, wenn dieser Browser (noch) keinen Plan hat —
    // sonst würde das Sichern den Termin aus der Sicherungsdatei löschen.
    const fileSettings = pending.file.entries[`${pkg}|settings`] as PlanSettings | undefined;
    if (fileSettings?.examDate && !(await store.getSettings(pkg))?.examDate) {
      await store.setSettings(pkg, fileSettings);
    }
    setStatus({ phase: 'bereit', pending: null });
    await saveBackup(pkg).catch(() => undefined);
  }
}

/** Automatisches Sichern nach Änderungen; liefert eine Aufräumfunktion. */
export function startAutoBackup(pkg: string): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let last = 0;
  let dirty = false;

  const run = (keepalive = false) => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!dirty || status.phase !== 'bereit') return;
    dirty = false;
    last = Date.now();
    void (async () => {
      try {
        if (!keepalive) {
          // Niemals still eine neuere Datei überschreiben (z. B. offener Tab, während ein
          // anderer Stand gesichert hat): erst die Entscheidung im Dialog abwarten.
          const remote = await fetchBackup(pkg).catch(() => null);
          if (remote && remote.exportedAt > (localStorage.getItem(syncKey(pkg)) ?? '')) {
            dirty = true;
            await checkBackup(pkg);
            if (status.phase === 'bereit') run();
            return;
          }
        }
        await saveBackup(pkg, keepalive);
      } catch {
        dirty = true;
      }
    })();
  };
  const onChange = () => {
    dirty = true;
    if (timer || status.phase !== 'bereit') return;
    timer = setTimeout(run, Math.max(FIRST_DELAY_MS, last + SAVE_GAP_MS - Date.now()));
  };
  const onHidden = () => {
    if (document.visibilityState === 'hidden') run();
  };
  const onPageHide = () => run(true);
  const onFlush = () => run();

  window.addEventListener('study-buddy:store', onChange);
  window.addEventListener(BACKUP_FLUSH_EVENT, onFlush);
  document.addEventListener('visibilitychange', onHidden);
  window.addEventListener('pagehide', onPageHide);
  return () => {
    window.removeEventListener('study-buddy:store', onChange);
    window.removeEventListener(BACKUP_FLUSH_EVENT, onFlush);
    document.removeEventListener('visibilitychange', onHidden);
    window.removeEventListener('pagehide', onPageHide);
    if (timer) clearTimeout(timer);
  };
}
