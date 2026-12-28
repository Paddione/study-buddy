import { BackupGate } from './components/BackupGate';
import { BadgeWatcher, GamifyHud } from './components/Gamify';
import { ThemeToggle } from './components/ThemeToggle';
import { PackageTransfer } from './components/PackageTransfer';
import { href, useRoute } from './router';
import { AppProvider, useApp } from './state';
import { ChapterView } from './views/ChapterView';
import { Dashboard } from './views/Dashboard';
import { ExamView } from './views/ExamView';
import { ExerciseDetail, ExercisesView } from './views/ExercisesView';
import { HelpView } from './views/HelpView';
import { PlanView } from './views/PlanView';
import { QuizView } from './views/QuizView';
import { ReviewView } from './views/ReviewView';
import { SettingsView } from './views/SettingsView';

const NAV: [string, string, string][] = [
  ['', 'Übersicht', href()],
  ['plan', 'Lernplan', href('plan')],
  ['wiederholung', 'Wiederholung', href('wiederholung')],
  ['probeklausur', 'Probeklausur', href('probeklausur')],
  ['uebungen', 'Übungen', href('uebungen')],
  ['einstellungen', 'Einstellungen', href('einstellungen')],
  ['hilfe', 'Hilfe', href('hilfe')],
];

function Shell() {
  const { parts, query } = useRoute();
  const { manifest, chapterStatus } = useApp();
  const [section, a, b] = parts;
  let view;
  if (section === 'plan') view = <PlanView />;
  else if (section === 'wiederholung') view = <ReviewView autostart={query.get('runde') === '1'} />;
  else if (section === 'probeklausur') view = <ExamView key={a ?? ''} id={a} />;
  else if (section === 'uebungen') view = a ? <ExerciseDetail id={a} /> : <ExercisesView query={query} />;
  else if (section === 'einstellungen') view = <SettingsView />;
  else if (section === 'hilfe') view = <HelpView section={query.get('abschnitt')} />;
  else if (section === 'kapitel' && a && b === 'quiz') view = <QuizView chapterId={a} />;
  else if (section === 'kapitel' && a) {
    const t = query.get('ansicht');
    view = <ChapterView id={a} tab={t === 'text' || t === 'karten' ? t : 'erklaerung'} section={query.get('abschnitt')} />;
  } else view = <Dashboard />;

  return (
    <div className="shell">
      <a className="skip" href="#main">
        Zum Inhalt springen
      </a>
      <aside className="rail">
        <a className="brand" href={href()}>
          <span className="brand-mark" aria-hidden="true" />
          study-buddy
        </a>
        <GamifyHud />
        <ThemeToggle />
        <nav aria-label="Hauptnavigation">
          <ul className="nav">
            {NAV.map(([key, label, to]) => (
              <li key={label}>
                <a href={to} aria-current={(section ?? '') === key ? 'page' : undefined}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Kapitel" className="rail-chapters">
          {manifest.hefte.map((h) => (
            <div key={h.id} className="rail-heft">
              <p className="rail-heft-title" title={h.title}>
                {h.id} {h.title}
              </p>
              <ol>
                {manifest.chapters
                  .filter((c) => c.heftId === h.id)
                  .map((c) => (
                    <li key={c.id} className={`rail-ch rail-${chapterStatus(c.id)}`}>
                      <a href={href('kapitel', c.id)} aria-current={section === 'kapitel' && a === c.id ? 'page' : undefined}>
                        <span className="rail-no">{c.number}</span> {c.title}
                      </a>
                    </li>
                  ))}
              </ol>
            </div>
          ))}
        </nav>
      </aside>
      <main id="main" tabIndex={-1}>
        {view}
      </main>
      <BackupGate />
      <BadgeWatcher />
    </div>
  );
}

export function App() {
  return (
    <AppProvider
      fallback={(s) => (
        <main className="boot">
          {s.status === 'loading' && <p>Lernpaket wird geladen …</p>}
          {s.status === 'empty' && (
            <div>
              <h1>Noch kein Lernpaket</h1>
              <p>Hast du eine Paketdatei (<code>.studybuddy.zip</code>) bekommen? Dann importiere sie hier.</p>
              <PackageTransfer exportList={false} />
              <p>
                Eigene Hefte verarbeitest du mit <code>npm run ingest -- --source &lt;ordner&gt; --package &lt;id&gt;</code> und lässt danach Erklärungen, Merkkarten und Quiz erzeugen; die Schritte stehen in der README unter „Eigene Hefte“.
              </p>
            </div>
          )}
          {s.status === 'error' && (
            <div>
              <h1>Lernpaket nicht erreichbar</h1>
              <p>{s.message}</p>
              <p>
                Prüfe, ob der Server läuft und das Datenverzeichnis erreichbar ist (<code>STUDY_BUDDY_DATA</code>, sonst F: oder <code>_built/</code> im Repo-Ordner).
              </p>
            </div>
          )}
        </main>
      )}
    >
      <Shell />
    </AppProvider>
  );
}
