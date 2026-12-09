import { nextItem } from '../../planner/planner';
import { RouteTrace } from '../components/RouteTrace';
import { daysBetween, fmtDate, hours, pct } from '../format';
import { href } from '../router';
import { useApp } from '../state';

export function Dashboard() {
  const { manifest, exercises, exerciseState, quizzes, plan, planError, settings, chapterStatus, today } = useApp();
  const passed = manifest.chapters.filter((c) => chapterStatus(c.id) === 'bestanden').length;
  const solved = exercises.filter((e) => exerciseState[e.id]?.status === 'geloest').length;
  const attempts = Object.values(quizzes).filter((q) => q.attempts.length);
  const avg = attempts.length ? attempts.reduce((a, q) => a + q.best, 0) / attempts.length : null;
  const todays = plan?.days.find((d) => d.date === today);
  const next = plan ? nextItem(plan, today) : null;
  const current = (todays?.items.find((i) => i.kind === 'learn') ?? next?.item)?.chapterId ?? manifest.chapters.find((c) => chapterStatus(c.id) !== 'bestanden')?.id ?? null;
  const daysLeft = settings ? daysBetween(today, settings.examDate) : null;

  return (
    <div className="page dashboard">
      <header className="page-head">
        <h1>{manifest.exam.title || manifest.title}</h1>
        <p className="lede">
          {daysLeft != null && daysLeft > 0 ? (
            <>
              Noch <strong>{daysLeft} Tage</strong> bis zur Klausur am {fmtDate(settings!.examDate)}.
            </>
          ) : (
            <>
              <a href={href('plan')}>Klausurdatum eintragen</a>, dann verteilt study-buddy die Kapitel auf deine Lerntage.
            </>
          )}
        </p>
      </header>

      <RouteTrace currentChapterId={current} />

      <section className="today" aria-labelledby="today-h">
        <h2 id="today-h">Heute</h2>
        {planError && <p className="notice notice-warn">{planError}</p>}
        {todays?.items.length ? (
          <ul className="plan-items">
            {todays.items.map((i, n) => (
              <li key={n} className={`plan-item plan-${i.kind}`}>
                <a href={href('kapitel', i.chapterId)}>{i.title}</a>
                <span>{i.kind === 'learn' ? 'Lernen' : 'Wiederholen'}, {hours(i.hours)}</span>
              </li>
            ))}
          </ul>
        ) : next ? (
          <p>
            Heute ist kein Lerntag. Weiter geht es am {fmtDate(next.date)} mit <a href={href('kapitel', next.item.chapterId)}>{next.item.title}</a>.
          </p>
        ) : current ? (
          <p>
            Nächstes Kapitel: <a href={href('kapitel', current)}>{manifest.chapters.find((c) => c.id === current)?.title}</a>
          </p>
        ) : (
          <p>Alle Kapitel bestanden. Wiederhole schwache Übungen in der <a href={href('uebungen')}>Übungsliste</a>.</p>
        )}
      </section>

      <section className="stats" aria-label="Fortschritt">
        <dl>
          <div>
            <dt>Kapitel bestanden</dt>
            <dd>
              {passed} von {manifest.chapters.length}
            </dd>
          </div>
          <div>
            <dt>Übungen gelöst</dt>
            <dd>
              {solved} von {exercises.length}
            </dd>
          </div>
          <div>
            <dt>Quiz-Bestwert im Schnitt</dt>
            <dd>{avg == null ? 'noch kein Quiz' : pct(avg)}</dd>
          </div>
        </dl>
      </section>

      <section className="core-topics" aria-labelledby="core-h">
        <h2 id="core-h">Kernthemen der Klausur</h2>
        <ul>
          {manifest.exam.coreTopics.map((t) => {
            const chapters = manifest.chapters.filter((c) => c.coreTopics.includes(t));
            const done = chapters.filter((c) => chapterStatus(c.id) === 'bestanden').length;
            return (
              <li key={t}>
                <span className="topic-name">{t}</span>
                <span className="topic-chapters">
                  {chapters.length ? (
                    chapters.map((c) => (
                      <a key={c.id} href={href('kapitel', c.id)} className={`topic-chip chip-${chapterStatus(c.id)}`}>
                        {c.heftId} K{c.number}
                      </a>
                    ))
                  ) : (
                    <em>kein Kapitel zugeordnet</em>
                  )}
                </span>
                <span className="topic-progress">{chapters.length ? `${done}/${chapters.length}` : ''}</span>
              </li>
            );
          })}
        </ul>
        {manifest.exam.aids.length > 0 && <p className="aids">Erlaubte Hilfsmittel: {manifest.exam.aids.join('; ')}</p>}
      </section>
    </div>
  );
}
