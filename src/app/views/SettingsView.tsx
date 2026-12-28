import { useRef, useState, type FormEvent } from 'react';
import { MIN_CALIBRATION_CHAPTERS } from '../../planner/planner';
import { saveBackup, useBackupStatus } from '../backup';
import { fmtStamp } from '../components/BackupGate';
import { PackageTransfer } from '../components/PackageTransfer';
import { hours } from '../format';
import { useApp } from '../state';
import { store } from '../store';
import { PlanSettingsForm } from './PlanView';
import { DAILY_GOAL_OPTIONS } from '../gamification';
import { normalizeThemeMode, useTheme, type ThemeMode } from '../theme';

const fmt = (n: number) => n.toLocaleString('de-DE');

/** Lesetempo: Annahme einstellen, Messwert ansehen. Ab zwei abgeschlossenen Kapiteln gilt der Messwert. */
function TempoSettings() {
  const { pkg, tempo, times } = useApp();
  const [value, setValue] = useState(String(tempo.assumed));
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);
  const total = Object.values(times).reduce((a, t) => a + (t.kapitel ?? 0) + (t.quiz ?? 0) + (t.uebung ?? 0), 0) / 3600;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Math.round(Number(value.replace(',', '.')));
    if (!(n >= 100 && n <= 10000)) return setMsg({ kind: 'warn', text: 'Gib ein Lesetempo zwischen 100 und 10 000 Wörtern pro Stunde an.' });
    await store.setTempo(pkg, { wordsPerHour: n });
    setMsg({ kind: 'ok', text: 'Lesetempo gespeichert.' });
  };

  return (
    <section aria-labelledby="tempo-h">
      <h2 id="tempo-h">Lerntempo</h2>
      <p>
        study-buddy misst deine aktive Zeit in Kapitel, Quiz und Übungen, nur bei sichtbarem Tab und ohne Pausen über 5 Minuten. Ab {MIN_CALIBRATION_CHAPTERS} abgeschlossenen Kapiteln ersetzt das gemessene Lesetempo die Annahme.
      </p>
      <form className="plan-form" onSubmit={submit} aria-label="Lesetempo einstellen">
        <div className="field">
          <label htmlFor="wph">Angenommenes Lesetempo (Wörter pro Stunde)</label>
          <input id="wph" type="number" inputMode="numeric" min={100} max={10000} step={50} value={value} onChange={(e) => setValue(e.target.value)} required />
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" type="submit">
            Lesetempo speichern
          </button>
        </div>
      </form>
      {msg && (
        <p className={`notice ${msg.kind === 'warn' ? 'notice-warn' : 'notice-ok'}`} role="status">
          {msg.text}
        </p>
      )}
      <dl className="tempo-values">
        <div>
          <dt>Angenommen</dt>
          <dd data-testid="tempo-assumed">{fmt(tempo.assumed)} Wörter/h</dd>
        </div>
        <div>
          <dt>Gemessen</dt>
          <dd data-testid="tempo-measured">
            {tempo.measured ? `${fmt(tempo.measured)} Wörter/h aus ${tempo.basis} Kapiteln` : `noch offen (${tempo.basis} von ${MIN_CALIBRATION_CHAPTERS} Kapiteln)`}
          </dd>
        </div>
        <div>
          <dt>Im Plan verwendet</dt>
          <dd data-testid="tempo-effective">
            {fmt(tempo.effective)} Wörter/h, {tempo.measured ? 'gemessen' : 'Annahme'}
          </dd>
        </div>
        <div>
          <dt>Gemessene Lernzeit</dt>
          <dd>{total > 0 ? hours(total) : 'noch keine'}</dd>
        </div>
      </dl>
    </section>
  );
}

/** Tagesziel: XP-Menge pro Tag, die Serie und Tagesbalken antreibt. */
function DailyGoalSettings() {
  const { pkg, gamify, dailyXpGoal } = useApp();
  const [value, setValue] = useState(String(dailyXpGoal));
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const n = Number(value);
    if (!(DAILY_GOAL_OPTIONS as readonly number[]).includes(n)) return setMsg({ kind: 'warn', text: 'Wähle ein Tagesziel aus der Liste.' });
    await store.setGamify(pkg, { dailyXpGoal: n });
    setMsg({ kind: 'ok', text: 'Tagesziel gespeichert.' });
  };

  return (
    <section aria-labelledby="dailygoal-h">
      <h2 id="dailygoal-h">Tagesziel</h2>
      <p>
        Punkte gibt es für richtige Quizantworten, gelöste Übungen, wiederholte Karten und abgeschlossene Probeklausuren. Heute stehen{' '}
        <span data-testid="daily-goal-today">{gamify.todayXp} XP</span> auf dem Tageskonto.
      </p>
      <form className="plan-form" onSubmit={submit} aria-label="Tagesziel einstellen">
        <div className="field">
          <label htmlFor="daily-goal">Tagesziel (XP pro Tag)</label>
          <select id="daily-goal" value={value} onChange={(e) => setValue(e.target.value)} required>
            {DAILY_GOAL_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n} XP
              </option>
            ))}
          </select>
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" type="submit">
            Tagesziel speichern
          </button>
        </div>
      </form>
      {msg && (
        <p className={`notice ${msg.kind === 'warn' ? 'notice-warn' : 'notice-ok'}`} role="status">
          {msg.text}
        </p>
      )}
    </section>
  );
}

/** Darstellung: Automatisch folgt dem System, Hell/Dunkel sind feste Wahlen (geräteweit). */
function ThemeSettings() {
  const { mode, applied, setMode } = useTheme();
  const [value, setValue] = useState<ThemeMode>(mode);
  const [msg, setMsg] = useState<{ kind: 'ok' | 'warn'; text: string } | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setMode(normalizeThemeMode(value));
    setMsg({ kind: 'ok', text: 'Design gespeichert.' });
  };

  return (
    <section aria-labelledby="theme-h">
      <h2 id="theme-h">Darstellung</h2>
      <p>
        Aktuell aktiv: <span data-testid="theme-applied">{applied === 'dark' ? 'Dunkel' : 'Hell'}</span>. Automatisch folgt der Hell/Dunkel-Einstellung
        deines Geräts; die Wahl gilt in diesem Browser für alle Lernpakete.
      </p>
      <form className="plan-form" onSubmit={submit} aria-label="Design einstellen">
        <div className="field">
          <label htmlFor="theme-mode">Design</label>
          <select id="theme-mode" value={value} onChange={(e) => setValue(normalizeThemeMode(e.target.value))} required>
            <option value="auto">Automatisch (System)</option>
            <option value="light">Hell</option>
            <option value="dark">Dunkel</option>
          </select>
        </div>
        <div className="form-actions">
          <button className="btn btn-primary" type="submit">
            Design speichern
          </button>
        </div>
      </form>
      {msg && (
        <p className={`notice ${msg.kind === 'warn' ? 'notice-warn' : 'notice-ok'}`} role="status">
          {msg.text}
        </p>
      )}
    </section>
  );
}

export function SettingsView() {
  const { pkg, manifest } = useApp();
  const backup = useBackupStatus();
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
      <TempoSettings />
      <DailyGoalSettings />
      <ThemeSettings />
      <section aria-labelledby="backup-h">
        <h2 id="backup-h">Fortschritt sichern</h2>
        <p>
          Der Fortschritt wird automatisch als <code>progress.json</code> neben dem Lernpaket gesichert, höchstens alle 10 Sekunden nach einer Änderung und beim Verlassen der Seite. Die letzten 5 Stände bleiben als <code>progress.&lt;zeit&gt;.json</code> erhalten. Öffnest du die App in einem leeren Browser, wird die Sicherung automatisch geladen.
        </p>
        <dl className="tempo-values backup-values">
          <div>
            <dt>Letzte Sicherung</dt>
            <dd data-testid="backup-last">{backup.lastSavedAt ? fmtStamp(backup.lastSavedAt) : 'noch keine'}</dd>
          </div>
          <div>
            <dt>Wiederhergestellt</dt>
            <dd>{backup.restoredAt ? `Stand vom ${fmtStamp(backup.restoredAt)}` : 'nicht nötig'}</dd>
          </div>
        </dl>
        {backup.error && (
          <p className="notice notice-warn" role="alert" data-testid="backup-error">
            {backup.error}
          </p>
        )}
        <div className="form-actions">
          <button type="button" className="btn btn-quiet" onClick={() => void saveBackup(pkg).catch(() => undefined)}>
            Jetzt sichern
          </button>
        </div>
        <h3>Als Datei exportieren</h3>
        <p>Exportiere den Stand als Datei, um ihn in einen anderen Browser zu übernehmen. Ein Import ersetzt den Stand dieses Pakets.</p>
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
      <section aria-labelledby="pakete-h">
        <h2 id="pakete-h">Lernpakete</h2>
        <p>
          Ein ganzes Modul als eine Datei weitergeben oder auf einen anderen Rechner bringen: Exportieren erzeugt <code>&lt;paket&gt;.studybuddy.zip</code> mit Kapiteln, Erklärungen, Grafiken, Merkkarten, Quiz und Übungen. Dein Fortschritt ist nicht enthalten. Beim Import prüft die App das Paket vollständig, bevor sie es übernimmt.
        </p>
        <PackageTransfer current={pkg} />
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
