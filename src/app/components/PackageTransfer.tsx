import { useEffect, useRef, useState } from 'react';
import { exportUrl, fetchPackages, openPackageUrl, uploadPackage, type ImportOk, type PackagesInfo } from '../packages-api';

type Msg = { kind: 'ok'; result: ImportOk } | { kind: 'warn'; text: string } | { kind: 'conflict'; text: string; file: File } | { kind: 'busy' };

/**
 * Ganze Lernpakete austauschen: jedes Paket als `.studybuddy.zip` exportieren, eine solche Datei
 * importieren. `exportList` blendet die Liste aus (z. B. im leeren Startzustand).
 */
export function PackageTransfer({ current, exportList = true }: { current?: string; exportList?: boolean }) {
  const [info, setInfo] = useState<PackagesInfo | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [msg, setMsg] = useState<Msg | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const refresh = () => fetchPackages().then(setInfo, (e: unknown) => setLoadError(e instanceof Error ? e.message : String(e)));
  useEffect(() => {
    void refresh();
  }, []);

  const send = async (file: File, replace: boolean) => {
    setMsg({ kind: 'busy' });
    try {
      const r = await uploadPackage(file, replace);
      if (r.kind === 'conflict') setMsg({ kind: 'conflict', text: r.message, file });
      else {
        setMsg({ kind: 'ok', result: r.result });
        void refresh();
      }
    } catch (e) {
      setMsg({ kind: 'warn', text: e instanceof Error ? e.message : String(e) });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <div className="pkg-transfer">
      {exportList && info && info.packages.length > 0 && (
        <ul className="pkg-list" aria-label="Lernpakete auf diesem Rechner">
          {info.packages.map((p) => (
            <li key={p.id}>
              <span className="pkg-name">
                <strong>{p.title}</strong>
                <span className="pkg-meta">
                  {p.id}, {p.chapters} Kapitel{p.id === current ? ', geöffnet' : ''}
                </span>
              </span>
              <span className="pkg-actions">
                {p.id !== current && (
                  <a className="btn btn-quiet" href={openPackageUrl(p.id)}>
                    Öffnen
                  </a>
                )}
                <a className="btn btn-quiet" href={exportUrl(p.id)} download={`${p.id}.studybuddy.zip`} aria-label={`${p.title} exportieren`}>
                  Exportieren
                </a>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="form-actions">
        <label className="btn btn-primary file-btn">
          Lernpaket importieren
          <input ref={fileRef} type="file" accept=".zip,application/zip" disabled={msg?.kind === 'busy'} onChange={(e) => e.target.files?.[0] && void send(e.target.files[0], false)} />
        </label>
      </div>
      <div role="status" aria-live="polite">
        {msg?.kind === 'busy' && <p className="notice">Lernpaket wird geprüft und übernommen …</p>}
        {msg?.kind === 'ok' && (
          <p className="notice notice-ok">
            {msg.result.replaced ? 'Ersetzt' : 'Importiert'}: {msg.result.package.title} ({msg.result.package.chapters} Kapitel).{' '}
            {msg.result.package.id !== current && <a href={openPackageUrl(msg.result.package.id)}>Jetzt öffnen</a>}
          </p>
        )}
        {msg?.kind === 'warn' && <p className="notice notice-warn">{msg.text}</p>}
      </div>
      {msg?.kind === 'conflict' && (
        <div className="notice notice-warn pkg-conflict" role="alert">
          <p>{msg.text} Ersetzen tauscht die Inhalte aus, dein Fortschritt bleibt erhalten.</p>
          <div className="form-actions">
            <button type="button" className="btn btn-primary" onClick={() => void send(msg.file, true)}>
              Ersetzen
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setMsg(null)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
      {info && <p className="pkg-meta">Datenordner: <code>{info.dataRoot}</code></p>}
      {loadError && <p className="notice notice-warn">Paketliste nicht abrufbar: {loadError}</p>}
    </div>
  );
}
