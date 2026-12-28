import type { CSSProperties } from 'react';
import { href } from '../router';
import { useApp } from '../state';
import { fmtDate } from '../format';
import type { ChapterStatus } from '../state';
import { AvatarMark } from './Gamify';

const STATUS_TEXT: Record<ChapterStatus, string> = { bestanden: 'bestanden', begonnen: 'begonnen', offen: 'offen' };

/**
 * Lernroute im Traceroute-Stil: jedes Kapitel ist ein Hop, gruppiert nach Heft,
 * das Ziel ist die Klausur. Der Hop, den der Plan für heute vorsieht, ist markiert.
 */
export function RouteTrace({ currentChapterId }: { currentChapterId: string | null }) {
  const { manifest, chapterStatus, settings, gamify } = useApp();
  const avatarAt = currentChapterId ?? manifest.chapters.find((c) => chapterStatus(c.id) !== 'bestanden')?.id ?? null;
  return (
    <nav className="route" aria-label="Lernroute bis zur Klausur">
      <ol className="route-hefte">
        {manifest.hefte.map((heft) => (
          <li key={heft.id} className="route-heft">
            <span className="route-heft-name">{heft.id}</span>
            <ol className="route-hops">
              {manifest.chapters
                .filter((c) => c.heftId === heft.id)
                .map((c, i) => {
                  const status = chapterStatus(c.id);
                  const current = c.id === currentChapterId;
                  const avatarHere = c.id === avatarAt;
                  return (
                    <li key={c.id} className={`hop hop-${status}${current ? ' hop-current' : ''}`} style={{ '--i': i } as CSSProperties}>
                      <a href={href('kapitel', c.id)}>
                        <span className="sr-only">{heft.id} Kapitel {c.number}: </span>
                        <span className="hop-dot" aria-hidden="true">
                          {c.number}
                        </span>
                        {avatarHere && (
                          <span className="hop-avatar" aria-hidden="true">
                            <AvatarMark level={gamify.level} band={gamify.levelBand} size={18} />
                          </span>
                        )}
                        <span className="hop-label">{c.title}</span>
                        <span className="sr-only">
                          , {STATUS_TEXT[status]}
                          {current ? ', heute dran' : ''}
                          {avatarHere ? ', deine Position' : ''}
                        </span>
                      </a>
                    </li>
                  );
                })}
            </ol>
          </li>
        ))}
        <li className="route-target">
          {avatarAt === null && (
            <span className="hop-avatar" aria-hidden="true">
              <AvatarMark level={gamify.level} band={gamify.levelBand} size={18} />
            </span>
          )}
          <span className="route-target-dot" aria-hidden="true" />
          <span>Klausur{settings ? ` am ${fmtDate(settings.examDate)}` : ''}</span>
        </li>
      </ol>
    </nav>
  );
}
