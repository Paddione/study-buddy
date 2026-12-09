import { ExerciseCard } from '../components/ExerciseCard';
import { ExerciseBadge } from '../components/Status';
import { useActiveTime } from '../activity';
import { href, navigate } from '../router';
import { useApp } from '../state';
import { STATUS_LABEL, type ExerciseStatus } from '../store';

const KIND_LABEL = { inline: 'Übung im Text', selfcheck: 'Selbstüberprüfung', assignment: 'Einsendeaufgabe' } as const;

function plain(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&amp;|&lt;|&gt;/g, (m) => ({ '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>' })[m]!).replace(/\s+/g, ' ').trim();
}

export function ExercisesView({ query }: { query: URLSearchParams }) {
  const { manifest, exercises, exerciseState } = useApp();
  const heft = query.get('heft') ?? '';
  const kapitel = query.get('kapitel') ?? '';
  const art = query.get('art') ?? '';
  const status = query.get('status') ?? '';
  const set = (k: string, v: string) => {
    const q = new URLSearchParams(query);
    if (v) q.set(k, v);
    else q.delete(k);
    if (k === 'heft') q.delete('kapitel');
    navigate(`${href('uebungen')}?${q.toString()}`);
  };
  const statusOf = (id: string): ExerciseStatus => exerciseState[id]?.status ?? 'offen';
  const list = exercises.filter(
    (e) => (!heft || e.heftId === heft) && (!kapitel || e.chapterId === kapitel) && (!art || e.kind === art) && (!status || statusOf(e.id) === status),
  );
  const counts = (['offen', 'versucht', 'unsicher', 'geloest'] as ExerciseStatus[]).map((s) => [s, exercises.filter((e) => statusOf(e.id) === s).length] as const);

  return (
    <div className="page exercises">
      <header className="page-head">
        <h1>Übungen</h1>
        <p className="lede">
          Alle {exercises.length} Aufgaben der Hefte, unabhängig vom Kapitel bearbeitbar.{' '}
          {counts.map(([s, n], i) => (
            <span key={s}>
              {i > 0 && ', '}
              {n} {STATUS_LABEL[s].toLowerCase()}
            </span>
          ))}
          .
        </p>
      </header>
      <form className="filters" aria-label="Übungen filtern" onSubmit={(e) => e.preventDefault()}>
        <label>
          Heft
          <select value={heft} onChange={(e) => set('heft', e.target.value)}>
            <option value="">Alle</option>
            {manifest.hefte.map((h) => (
              <option key={h.id} value={h.id}>
                {h.id} {h.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Kapitel
          <select value={kapitel} onChange={(e) => set('kapitel', e.target.value)}>
            <option value="">Alle</option>
            {manifest.chapters
              .filter((c) => !heft || c.heftId === heft)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.heftId} K{c.number} {c.title}
                </option>
              ))}
          </select>
        </label>
        <label>
          Art
          <select value={art} onChange={(e) => set('art', e.target.value)}>
            <option value="">Alle</option>
            {Object.entries(KIND_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Status
          <select value={status} onChange={(e) => set('status', e.target.value)}>
            <option value="">Alle</option>
            {Object.entries(STATUS_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </form>
      <p className="result-count" aria-live="polite">
        {list.length} Aufgaben
      </p>
      <ul className="exercise-list">
        {list.map((e) => {
          const ch = manifest.chapters.find((c) => c.id === e.chapterId);
          return (
            <li key={e.id} className={`exercise-row row-${statusOf(e.id)}`}>
              <a href={href('uebungen', e.id)}>
                <span className="row-title">
                  {e.heftId} {e.label}
                </span>
                <span className="row-text">{plain(e.questionHtml).slice(0, 140)}</span>
                <span className="row-meta">
                  {KIND_LABEL[e.kind]}
                  {ch ? `, Kapitel ${ch.number} ${ch.title}` : ''}
                </span>
              </a>
              <ExerciseBadge status={statusOf(e.id)} />
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="notice">Keine Aufgabe passt zu diesen Filtern. Setze einen Filter auf „Alle“ zurück.</p>}
    </div>
  );
}

export function ExerciseDetail({ id }: { id: string }) {
  const { exercises, manifest } = useApp();
  const idx = exercises.findIndex((e) => e.id === id);
  const ex = exercises[idx];
  useActiveTime(ex?.chapterId, 'uebung');
  if (!ex) return <p className="notice">Diese Aufgabe gibt es nicht. <a href={href('uebungen')}>Zur Übungsliste</a></p>;
  const ch = manifest.chapters.find((c) => c.id === ex.chapterId);
  const prev = exercises[idx - 1];
  const next = exercises[idx + 1];
  return (
    <div className="page exercise-detail">
      <p className="crumb">
        <a href={href('uebungen')}>Übungen</a>, {ex.heftId}
        {ch && (
          <>
            , <a href={href('kapitel', ch.id)}>Kapitel {ch.number} {ch.title}</a>
          </>
        )}
      </p>
      <ExerciseCard key={ex.id} exercise={ex} headingLevel={2} />
      <nav className="chapter-pager" aria-label="Aufgaben blättern">
        {prev ? <a href={href('uebungen', prev.id)}>Vorige: {prev.label}</a> : <span />}
        {next ? <a href={href('uebungen', next.id)}>Nächste: {next.label}</a> : <span />}
      </nav>
    </div>
  );
}
