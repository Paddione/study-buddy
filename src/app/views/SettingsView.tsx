import { useRef, useState } from 'react';
import { useApp } from '../state';
import { store } from '../store';
import { PlanSettingsForm } from './PlanView';

export function SettingsView() {
  const { pkg, manifest } = useApp();
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    const data = await store.exportProgress(pkg);
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `study-buddy-${pkg}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    setMsg({ kind: 'ok', text: `Fortschritt exportiert (${Object.keys(data.entries).length} Einträge).` });
  };

  const doImport = async (file: File) => {
    try {
      const n = await store.importProgress(pkg, JSON.parse(await file.text()));
      setMsg({ kind: 'ok', text: `Fortschritt importiert (${n} Einträge).` });
    } catch (e) {
      setMsg({ kind: 'warn', text: e instanceof Error ? e.message : String(e) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="page settings">
      <header className="page-head">
        <h1>Einstellungen</h1>
        <p className="lede">Paket {manifest.title}, importiert am {new Date(manifest.createdAt).toLocaleDateString('de-DE')}.</p>
      </header>
      <section aria-labelledby="plan-h">
        <h2 id="plan-h">Lernplan</h2>
        <PlanSettingsForm />
      </section>
      <section aria-labelledby="backup-h">
        <h2 id="backup-h">Fortschritt sichern</h2>
        <p>Der Fortschritt liegt nur in diesem Browser. Exportiere ihn als Datei, um ihn zu sichern oder in einen anderen Browser zu übernehmen. Ein Import ersetzt den Stand dieses Pakets.</p>
        <div className="form-actions">
          <button type="button" className="btn btn-primary" onClick={() => void doExport()}>
            Fortschritt exportieren
          </button>
          <label className="btn btn-quiet file-btn">
            Fortschritt importieren
            <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])} />
          </label>
        </div>
        {msg && (
          <p className={`notice ${msg.kind === 'warn' ? 'notice-warn' : 'notice-ok'}`} role="status">
            {msg.text}
          </p>
        )}
      </section>
      <section aria-labelledby="hefte-h">
        <h2 id="hefte-h">Hefte im Paket</h2>
        <ul className="heft-list">
          {manifest.hefte.map((h) => (
            <li key={h.id}>
              <strong>{h.id}</strong> {h.title}: {h.chapterIds.length} Kapitel aus {h.sourceFormat.toUpperCase()}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
