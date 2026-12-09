import { useState, type FormEvent } from 'react';
import { daysBetween, fmtDay, hours } from '../format';
import { href } from '../router';
import { useApp } from '../state';
import { store } from '../store';

const WEEKDAYS: [number, string][] = [
  [1, 'Mo'],
  [2, 'Di'],
  [3, 'Mi'],
  [4, 'Do'],
  [5, 'Fr'],
  [6, 'Sa'],
  [0, 'So'],
];

export function PlanSettingsForm() {
  const { pkg, settings, today } = useApp();
  const [examDate, setExamDate] = useState(settings?.examDate ?? '');
  const [hoursPerWeek, setHoursPerWeek] = useState(String(settings?.hoursPerWeek ?? 8));
  const [days, setDays] = useState<number[]>(settings?.studyDays ?? [1, 2, 3, 4, 5, 6]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const h = Number(hoursPerWeek.replace(',', '.'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(examDate) || daysBetween(today, examDate) < 1) return setError('Das Klausurdatum muss in der Zukunft liegen.');
    if (!(h > 0 && h <= 80)) return setError('Gib zwischen 1 und 80 Stunden pro Woche an.');
    if (!days.length) return setError('Wähle mindestens einen Lerntag.');
    setError(null);
    await store.setSettings(pkg, { examDate, hoursPerWeek: h, studyDays: days });
    setSaved(true);
  };

  return (
    <form className="plan-form" onSubmit={submit} aria-label="Lernplan einstellen">
      <div className="field">
        <label htmlFor="exam-date">Klausurdatum</label>
        <input id="exam-date" type="date" value={examDate} min={today} onChange={(e) => setExamDate(e.target.value)} required />
      </div>
      <div className="field">
        <label htmlFor="hours">Stunden pro Woche</label>
        <input id="hours" type="number" inputMode="decimal" min={1} max={80} step={0.5} value={hoursPerWeek} onChange={(e) => setHoursPerWeek(e.target.value)} required />
      </div>
      <fieldset className="field weekdays">
        <legend>Lerntage</legend>
        {WEEKDAYS.map(([d, label]) => (
          <label key={d}>
            <input type="checkbox" checked={days.includes(d)} onChange={(e) => setDays((prev) => (e.target.checked ? [...prev, d] : prev.filter((x) => x !== d)))} />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <div className="form-actions">
        <button className="btn btn-primary" type="submit">
          Plan speichern
        </button>
        {saved && !error && <span role="status">Plan gespeichert.</span>}
      </div>
      {error && (
        <p className="notice notice-warn" role="alert">
          {error}
        </p>
      )}
    </form>
  );
}

export function PlanView() {
  const { plan, planError, today, manifest, chapterStatus } = useApp();
  const weeks = new Map<string, NonNullable<typeof plan>['days']>();
  for (const d of plan?.days ?? []) {
    const date = new Date(`${d.date}T00:00:00Z`);
    const monday = new Date(date);
    monday.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    const k = monday.toISOString().slice(0, 10);
    weeks.set(k, [...(weeks.get(k) ?? []), d]);
  }
  return (
    <div className="page plan">
      <header className="page-head">
        <h1>Lernplan</h1>
        <p className="lede">
          Der Plan verteilt alle offenen Kapitel gleichmäßig bis zur Klausur, gibt Kapiteln mit Kernthema mehr Zeit und hält die letzten Tage für Wiederholung frei.
          Bestandene Kapitel fallen heraus, der Rest wird neu verteilt.
        </p>
      </header>
      <PlanSettingsForm />
      {planError && (
        <p className="notice notice-warn" role="alert">
          {planError}
        </p>
      )}
      {plan && (
        <>
          <p className="plan-summary">
            {hours(plan.learnHours)} Lernen und {hours(plan.reviewHours)} Wiederholung bei {hours(plan.availableHours)} verfügbarer Zeit ({hours(plan.hoursPerDay)} pro Lerntag).
            {manifest.chapters.some((c) => chapterStatus(c.id) === 'bestanden') && ' Bestandene Kapitel sind nicht mehr eingeplant.'}
          </p>
          <ol className="weeks">
            {[...weeks.entries()].map(([week, days]) => (
              <li key={week} className="week">
                <h2>Woche ab {fmtDay(week)}</h2>
                <ol className="days">
                  {days.map((d) => (
                    <li key={d.date} className={`day${d.date === today ? ' day-today' : ''}${d.items.every((i) => i.kind === 'review') && d.items.length ? ' day-review' : ''}`} aria-current={d.date === today ? 'date' : undefined}>
                      <span className="day-date">{fmtDay(d.date)}</span>
                      {d.items.length ? (
                        <ul>
                          {d.items.map((i, n) => (
                            <li key={n} className={`plan-item plan-${i.kind}`}>
                              <a href={href('kapitel', i.chapterId)}>{i.title}</a>
                              <span>
                                {i.kind === 'learn' ? 'Lernen' : 'Wiederholen'}, {hours(i.hours)}
                              </span>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="day-free">frei</span>
                      )}
                    </li>
                  ))}
                </ol>
              </li>
            ))}
          </ol>
        </>
      )}
    </div>
  );
}
