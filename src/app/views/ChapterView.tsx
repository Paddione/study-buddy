import { useEffect, useState } from 'react';
import type { Block, Chapter, GeneratedChapter } from '../../schema/package';
import { ExerciseCard } from '../components/ExerciseCard';
import { Html } from '../components/Html';
import { Mermaid } from '../components/Mermaid';
import { RevealVisual } from '../components/RevealVisual';
import { SequenceVisual } from '../components/SequenceVisual';
import { RichText } from '../components/RichText';
import { ChapterBadge } from '../components/Status';
import { assetUrl, loadChapter, loadGenerated } from '../data';
import { pct } from '../format';
import { href, navigate } from '../router';
import { useActiveTime } from '../activity';
import { todayIso, useApp } from '../state';
import { store } from '../store';
import { Flashcard } from '../components/Flashcard';
import { ReadAloud } from '../components/ReadAloud';
import {
  explanationSectionKey,
  explanationSummaryKey,
  groupStudytextSections,
  markdownToSpeechText,
  studytextSectionKey,
} from '../../tts/slots';

type Tab = 'erklaerung' | 'text' | 'karten';
const TABS: [Tab, string][] = [
  ['erklaerung', 'Erklärung'],
  ['text', 'Studientext'],
  ['karten', 'Merkkarten'],
];

function BlockView({ block }: { block: Block }) {
  const { pkg, exercises } = useApp();
  switch (block.type) {
    case 'heading': {
      const H = (`h${block.level}` as 'h2' | 'h3' | 'h4');
      return (
        <H id={block.sectionId} className="text-heading" tabIndex={-1}>
          {block.number && <span className="section-no">{block.number}</span>} {block.text}
        </H>
      );
    }
    case 'html':
      return <Html pkg={pkg} html={block.html} className={`text-block text-${block.kind}`} />;
    case 'figure':
      return (
        <figure className="text-figure">
          <img src={assetUrl(pkg, block.src)} alt={block.caption || block.label} loading="lazy" />
          <figcaption>
            {block.label && <strong>{block.label}</strong>} {block.caption}
          </figcaption>
        </figure>
      );
    case 'box':
      return (
        <aside className={`text-box box-${block.kind}`} aria-label={block.title}>
          <p className="box-title">{block.title}</p>
          <Html pkg={pkg} html={block.html} />
        </aside>
      );
    case 'exercise': {
      const ex = exercises.find((e) => e.id === block.exerciseId);
      return ex ? <ExerciseCard exercise={ex} headingLevel={3} /> : null;
    }
  }
}

function Explanation({ gen }: { gen: GeneratedChapter }) {
  return (
    <div className="explanation">
      <ReadAloud slotKey={explanationSummaryKey(gen.chapterId)} text={markdownToSpeechText(gen.summary)} label="Zusammenfassung" />
      <p className="summary">{gen.summary}</p>
      <section aria-labelledby="kp-h" className="keypoints">
        <h2 id="kp-h">Das Wichtigste</h2>
        <ol>
          {gen.keyPoints.map((k, i) => (
            <li key={i}>{k}</li>
          ))}
        </ol>
      </section>
      {gen.explanation.map((s, i) => (
        <section key={i} className="explain-section">
          <h2>{s.heading}</h2>
          <ReadAloud
            slotKey={explanationSectionKey(gen.chapterId, i)}
            text={`${s.heading}. ${markdownToSpeechText(s.body)}`}
            label={s.heading}
          />
          <RichText text={s.body} />
          {gen.visuals[i] && <Visual v={gen.visuals[i]} />}
        </section>
      ))}
      {gen.visuals.slice(gen.explanation.length).map((v, i) => (
        <Visual key={`v${i}`} v={v} />
      ))}
      {gen.examTips.length > 0 && (
        <section className="exam-tips" aria-labelledby="tips-h">
          <h2 id="tips-h">Für die Klausur</h2>
          <ul>
            {gen.examTips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Visual({ v }: { v: GeneratedChapter['visuals'][number] }) {
  if (v.type === 'sequence') return <SequenceVisual v={v} />;
  if (v.type === 'reveal') return <RevealVisual v={v} />;
  return (
    <figure className="visual">
      {v.type === 'mermaid' ? (
        <Mermaid code={v.code} title={v.title} />
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {v.columns.map((c, i) => (
                  <th key={i} scope="col">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {v.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((cell, j) => (j === 0 ? <th key={j} scope="row">{cell}</th> : <td key={j}>{cell}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <figcaption>{v.title}</figcaption>
    </figure>
  );
}

function Flashcards({ gen }: { gen: GeneratedChapter }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = gen.flashcards[i];
  const go = (d: number) => {
    setI((x) => (x + d + gen.flashcards.length) % gen.flashcards.length);
    setFlipped(false);
  };
  return (
    <div className="flashcards">
      <p className="flash-count" aria-live="polite">
        Karte {i + 1} von {gen.flashcards.length}
      </p>
      <Flashcard
        key={i}
        flipped={flipped}
        onFlip={() => setFlipped((f) => !f)}
        hint={flipped ? 'umdrehen für Frage' : 'umdrehen für Antwort'}
        front={
          <>
            <span className="flash-side">Frage</span>
            <span className="flash-text">{card.front}</span>
          </>
        }
        back={
          <>
            <span className="flash-side">Antwort</span>
            <span className="flash-text">{card.back}</span>
          </>
        }
      />
      <div className="flash-nav">
        <button type="button" className="btn btn-quiet" onClick={() => go(-1)}>
          Vorige Karte
        </button>
        <button type="button" className="btn btn-quiet" onClick={() => go(1)}>
          Nächste Karte
        </button>
      </div>
    </div>
  );
}

/** `section`: Abschnitts-ID (`?abschnitt=`), zu der der Studientext nach dem Laden springt. */
export function ChapterView({ id, tab, section }: { id: string; tab: Tab; section?: string | null }) {
  const { pkg, manifest, chapterStatus, quizzes } = useApp();
  const [chapter, setChapter] = useState<Chapter | null>(null);
  const [gen, setGen] = useState<GeneratedChapter | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const ref = manifest.chapters.find((c) => c.id === id);

  useActiveTime(ref?.id, 'kapitel');

  // Ab dem ersten Öffnen sind die Merkkarten des Kapitels in der Wiederholung fällig.
  useEffect(() => {
    if (manifest.chapters.some((c) => c.id === id)) void store.markOpened(pkg, id, todayIso());
  }, [pkg, id, manifest]);

  useEffect(() => {
    setChapter(null);
    setGen(undefined);
    setError(null);
    Promise.all([loadChapter(pkg, id), loadGenerated(pkg, id)])
      .then(([c, g]) => {
        setChapter(c);
        setGen(g);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [pkg, id]);

  useEffect(() => {
    if (!chapter || !section || tab !== 'text') return;
    const h = document.getElementById(section);
    if (!h) return;
    h.scrollIntoView({ block: 'start' });
    h.focus({ preventScroll: true });
  }, [chapter, section, tab]);

  if (!ref) return <p className="notice">Kapitel {id} gibt es in diesem Paket nicht. <a href={href()}>Zur Übersicht</a></p>;
  const idx = manifest.chapters.indexOf(ref);
  const prev = manifest.chapters[idx - 1];
  const next = manifest.chapters[idx + 1];
  const heft = manifest.hefte.find((h) => h.id === ref.heftId);
  const quiz = quizzes[id];
  const activeTab: Tab = gen === null && tab !== 'text' ? 'text' : tab;

  return (
    <div className="page chapter">
      <header className="page-head chapter-head">
        <p className="crumb">
          {heft?.id} {heft?.title}, Kapitel {ref.number}
        </p>
        <h1>{ref.title}</h1>
        <div className="chapter-meta">
          <ChapterBadge status={chapterStatus(id)} />
          {quiz && <span>Quiz-Bestwert {pct(quiz.best)}</span>}
          {ref.coreTopics.map((t) => (
            <span key={t} className="tag-core" title="Kernthema der Klausur">
              {t}
            </span>
          ))}
        </div>
        {chapter && chapter.goals.length > 0 && (
          <div className="goals">
            <p>Nach diesem Kapitel</p>
            <ul>
              {chapter.goals.map((g, i) => (
                <li key={i}>{g}</li>
              ))}
            </ul>
          </div>
        )}
      </header>

      <div className="tabs" role="tablist" aria-label="Ansicht">
        {TABS.map(([t, label]) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={activeTab === t}
            disabled={t !== 'text' && gen === null}
            onClick={() => navigate(`${href('kapitel', id)}?ansicht=${t}`)}
          >
            {label}
          </button>
        ))}
      </div>

      {error && <p className="notice notice-warn">Kapitel konnte nicht geladen werden: {error}</p>}
      {!chapter && !error && <p className="loading">Kapitel wird geladen …</p>}
      {chapter && (
        <div role="tabpanel" className="chapter-body">
          {gen === null && activeTab === 'text' && (
            <p className="notice">Für dieses Kapitel gibt es noch keine Erklärung und keine Wissensabfrage. Erzeuge sie nach dem Skill „study-package“.</p>
          )}
          {activeTab === 'erklaerung' && gen && <Explanation gen={gen} />}
          {activeTab === 'karten' && gen && <Flashcards gen={gen} />}
          {activeTab === 'text' && (
            <div className="studytext">
              {groupStudytextSections(chapter.blocks).map((sec) => {
                const secLabel = sec.heading ? `${sec.number} ${sec.heading.text}`.trim() : 'Einleitung';
                return (
                  <div key={sec.id} className="studytext-section">
                    {sec.heading && <BlockView block={sec.heading} />}
                    <ReadAloud slotKey={studytextSectionKey(chapter.id, sec.id)} text={sec.spokenText} label={secLabel} />
                    {sec.blocks.map((b, i) => (
                      <BlockView key={i} block={b} />
                    ))}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <footer className="chapter-foot">
        {gen && (
          <a className="btn btn-primary btn-quiz" href={href('kapitel', id, 'quiz')}>
            Wissensabfrage starten ({gen.quiz.length} Fragen)
          </a>
        )}
        <nav className="chapter-pager" aria-label="Kapitel blättern">
          {prev ? <a href={href('kapitel', prev.id)}>Voriges: {prev.title}</a> : <span />}
          {next ? <a href={href('kapitel', next.id)}>Nächstes: {next.title}</a> : <span />}
        </nav>
      </footer>
    </div>
  );
}
