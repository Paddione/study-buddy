import { useEffect } from 'react';
import { ActiveTimer, startFlushing, type ActivityKind } from '../planner/activity';
import { store } from './store';

/** Eine Messuhr für die ganze App; Ansichten melden sich an und ab. */
const timer = new ActiveTimer();

/** Bedienereignisse und Sichtbarkeit verfolgen, gemessene Zeit regelmäßig speichern. */
export function useActivityTracking(pkg: string | null): void {
  useEffect(() => {
    if (!pkg) return;
    const onActivity = () => timer.activity();
    const onVisibility = () => timer.setVisible(document.visibilityState === 'visible');
    const events = ['pointerdown', 'keydown', 'wheel', 'scroll', 'touchstart', 'mousemove'] as const;
    for (const e of events) window.addEventListener(e, onActivity, { passive: true, capture: true });
    document.addEventListener('visibilitychange', onVisibility);
    const save = (taken: Record<string, number>) => void store.addTime(pkg, taken);
    const stopFlushing = startFlushing(timer, save);
    const onHide = () => {
      const taken = timer.take();
      if (Object.keys(taken).length) save(taken);
    };
    window.addEventListener('pagehide', onHide);
    return () => {
      for (const e of events) window.removeEventListener(e, onActivity, { capture: true });
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onHide);
      stopFlushing();
    };
  }, [pkg]);
}

/** Misst die aktive Zeit, solange die Ansicht angezeigt wird. */
export function useActiveTime(chapterId: string | null | undefined, kind: ActivityKind): void {
  useEffect(() => {
    if (!chapterId) return;
    timer.start(`${chapterId}|${kind}`);
    return () => timer.stop();
  }, [chapterId, kind]);
}
