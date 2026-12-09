import { useEffect, useId, useState } from 'react';

let ready: Promise<typeof import('mermaid').default> | null = null;

function loadMermaid() {
  ready ??= import('mermaid').then((m) => {
    m.default.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      fontFamily: 'Atkinson Hyperlegible, system-ui, sans-serif',
      theme: 'base',
      themeVariables: {
        primaryColor: '#E3EAF9',
        primaryBorderColor: '#2457D6',
        primaryTextColor: '#1B2430',
        lineColor: '#4A5868',
        secondaryColor: '#E2F2EA',
        tertiaryColor: '#F7F1E1',
        fontSize: '15px',
      },
    });
    return m.default;
  });
  return ready;
}

export function Mermaid({ code, title }: { code: string; title: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    loadMermaid()
      .then((m) => m.render(`mmd${id}`, code))
      .then((r) => alive && setSvg(r.svg))
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)));
    return () => {
      alive = false;
    };
  }, [code, id]);
  if (error) return <pre className="diagram-fallback" aria-label={title}>{code}</pre>;
  if (!svg) return <div className="diagram-loading">Diagramm wird gezeichnet …</div>;
  return <div className="diagram" role="img" aria-label={title} dangerouslySetInnerHTML={{ __html: svg }} />;
}
