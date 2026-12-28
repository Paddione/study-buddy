import { nextItem } from '../../planner/planner';
import { RouteTrace } from '../components/RouteTrace';
import { itemHref, itemLabel, TierLadder } from '../components/TierLadder';
import { daysBetween, fmtDate, hours, pct } from '../format';
import { useReview } from '../review-data';
import { href } from '../router';
import { useApp } from '../state';
import { CountUp } from '../components/CountUp';
import { AvatarMark, BadgeShelf, ClockMark, FlameMark, GamifyMeter } from '../components/Gamify';
import { pacingLabel } from '../../planner/pacing';
import { dailyTierLabel } from '../gamification';

export function Dashboard() {
  const { manifest, exercises, exerciseState, quizzes, mistakes, plan, planError, settings, chapterStatus, today, tiers, tierOptions, gamify, dailyXpGoal, pacing } = useApp();
  const review = useReview();
  const mistakeCount = Object.keys(mistakes).length;
  const passed = manifest.chapters.filter((c) => chapterStatus(c.id) === 'bestanden').length;
  const solved = exercises.filter((e) => exerciseState[e.id]?.status === 'geloest').length;
  const attempts = Object.values(quizzes).filter((q) => q.attempts.length);
  const avg = attempts.length ? attempts.reduce((a, q) => a + q.best, 0) / attempts.length : null;
  const todays = plan?.days.find((d) => d.date === today);
  const next = plan ? nextItem(plan, today) : null;
  const current = (todays?.items.find((i) => i.kind === 'learn') ?? (next?.item.kind !== 'exam' ? next?.item : undefined))?.chapterId ?? manifest.chapters.find((c) => chapterStatus(c.id) !== 'bestanden')?.id ?? null;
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
              <a href={href('plan')}>Klausurdatum eintragen</a>, dann verteilt study-buddy die Kapitel auf deine Lerntage. Neu hier? Die{' '}
              <a href={`${href('hilfe')}?abschnitt=start`}>Hilfe</a> erklärt den Einstieg in sechs Schritten.
            </>
          )}
        </p>
      </header>

      <section className="gamify-hero" aria-labelledby="hero-h">
        <AvatarMark level={gamify.level} band={gamify.levelBand} size={64} />
        <div className="hero-body">
          <h2 id="hero-h" data-testid="hero-level">
            Level {gamify.level} · {gamify.title}
          </h2>
          <p data-testid="hero-xp">
            {gamify.xp} XP · noch {Math.max(0, gamify.spanToNext - gamify.intoLevel)} XP bis Level {gamify.level + 1}
          </p>
          {GamifyMeter(gamify.levelRatio, 'hero-meter')}
          <p className="hero-row">
            <FlameMark size={18} />{' '}
            <span data-testid="hero-streak">
              Serie: {gamify.streak} {gamify.streak === 1 ? 'Tag' : 'Tage'} (beste Serie: {gamify.longestStreak})
            </span>
          </p>
          <p data-testid="hero-daily">
            Tagesziel: {gamify.todayXp} von {dailyXpGoal} XP heute{gamify.todayTier !== 'none' ? ` · ${dailyTierLabel(gamify.todayTier)}` : ''}
          </p>
          {GamifyMeter(dailyXpGoal > 0 ? gamify.todayXp / dailyXpGoal : 0, 'hero-meter')}
          <p className={`hero-row pacing pacing-${pacing.state}`} data-testid="hero-pacing">
            <ClockMark size={18} />{' '}
            <span>
              Zeitplan: <strong>{pacingLabel(pacing)}</strong>
              {(pacing.state === 'ahead' || pacing.state === 'behind' || pacing.state === 'on-track') &&
                ` · ${pct(pacing.doneFrac)} des Stoffs geschafft, ${pct(pacing.expectedFrac)} der Zeit vorbei`}
            </span>
          </p>
        </div>
      </section>

      <RouteTrace currentChapterId={current} />

      <section className="today" aria-labelledby="today-h">
        <h2 id="today-h">Heute</h2>
        {planError && <p className="notice notice-warn">{planError}</p>}
        {todays?.items.length ? (
          <ul className="plan-items">
            {todays.items.map((i, n) => (
              <li key={n} className={`plan-item plan-${i.kind}`}>
                <a href={itemHref(i)}>{i.title}</a>
                <span>
                  {itemLabel(i)}, {hours(i.hours)}
                </span>
              </li>
            ))}
          </ul>
        ) : next ? (
          <p>
            Heute ist kein Lerntag. Weiter geht es am {fmtDate(next.date)} mit <a href={itemHref(next.item)}>{next.item.title}</a>.
          </p>
        ) : current ? (
          <p>
            Nächstes Kapitel: <a href={href('kapitel', current)}>{manifest.chapters.find((c) => c.id === current)?.title}</a>
          </p>
        ) : (
          <p>Alle Kapitel bestanden. Wiederhole schwache Übungen in der <a href={href('uebungen')}>Übungsliste</a>.</p>
        )}
      </section>

      {tierOptions && settings && (
        <section className="plan-tiers" aria-labelledby="dash-tiers-h">
          <h2 id="dash-tiers-h">Planstufe</h2>
          <TierLadder options={tierOptions} chosen={tiers?.chosen ?? null} budget={settings.hoursPerWeek} compact />
        </section>
      )}

      <section className="review-summary" aria-labelledby="review-h">
        <h2 id="review-h">Wiederholung</h2>
        <div className="review-strip">
          <dl>
            <div>
              <dt>Karteikarten fällig</dt>
              <dd data-testid="due-cards">{review.ready ? review.due.length : '…'}</dd>
            </div>
            <div>
              <dt>Fehlerkorb</dt>
              <dd data-testid="mistake-count">
                {mistakeCount} {mistakeCount === 1 ? 'Frage' : 'Fragen'}
              </dd>
            </div>
          </dl>
          {review.ready && review.due.length + review.questions.length > 0 ? (
            <a className="btn btn-primary" href={`${href('wiederholung')}?runde=1`}>
              Wiederholungsrunde starten
            </a>
          ) : (
            <p className="review-none">{review.ready ? 'Heute ist nichts fällig. Öffne ein Kapitel, dann kommen die Fragen seiner Übungen in den Karteikasten.' : ''}</p>
          )}
        </div>
      </section>

      <section className="stats" aria-label="Fortschritt">
        <dl>
          <div>
            <dt>Kapitel bestanden</dt>
            <dd>
              <CountUp value={passed} /> von {manifest.chapters.length}
            </dd>
          </div>
          <div>
            <dt>Übungen gelöst</dt>
            <dd>
              <CountUp value={solved} /> von {exercises.length}
            </dd>
          </div>
          <div>
            <dt>Quiz-Bestwert im Schnitt</dt>
            <dd>{avg == null ? 'noch kein Quiz' : <CountUp value={avg} format={pct} />}</dd>
          </div>
        </dl>
      </section>

      <BadgeShelf />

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
