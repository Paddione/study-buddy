import { rewriteImages } from '../data';

/** Rendert beim Import bereinigtes Kapitel-HTML (Tag-Whitelist, keine Attribute außer Bildquelle). */
export function Html({ pkg, html, className }: { pkg: string; html: string; className?: string }) {
  return <div className={className} dangerouslySetInnerHTML={{ __html: rewriteImages(pkg, html) }} />;
}
