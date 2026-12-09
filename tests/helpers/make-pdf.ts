/** Erzeugt ein minimales Text-PDF (Helvetica, WinAnsi) aus Seiten mit Zeilen. `''` erzeugt einen Absatzabstand. */
const WIN_ANSI: Record<string, number> = { '•': 0x95, '–': 0x96, '…': 0x85, '„': 0x84, '“': 0x93 };

function encode(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = WIN_ANSI[ch] ?? ch.charCodeAt(0);
    if (ch === '(' || ch === ')' || ch === '\\') out += `\\${ch}`;
    else if (code < 32 || code > 126) out += `\\${code.toString(8).padStart(3, '0')}`;
    else out += ch;
  }
  return out;
}

export function makePdf(pages: string[][]): Uint8Array {
  const objects: string[] = [];
  const add = (body: string) => objects.push(body) ;
  add('<< /Type /Catalog /Pages 2 0 R >>');
  add('PAGES');
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const pageIds: number[] = [];
  for (const lines of pages) {
    let y = 800;
    const ops: string[] = ['BT', '/F1 11 Tf'];
    for (const line of lines) {
      if (line === '') {
        y -= 12;
        continue;
      }
      ops.push(`1 0 0 1 60 ${y} Tm (${encode(line)}) Tj`);
      y -= 14;
    }
    ops.push('ET');
    const stream = ops.join('\n');
    add(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
    const contentId = objects.length;
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(objects.length);
  }
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((i) => `${i} 0 R`).join(' ')}] /Count ${pageIds.length} >>`;
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(pdf, 'latin1');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, 'latin1'));
}

/** Erfundenes Mini-Heft im Seitenaufbau eines Studienheft-PDFs. */
export const DEMO_PDF_PAGES: string[][] = [
  ['DEMO02', 'Netze als PDF', '0101A01'],
  [
    'Inhaltsverzeichnis',
    '1 Pakete und Wege ........................................ 1',
    '1.1 Rahmen und Pakete ................................ 1',
    'Zusammenfassung ......................................... 2',
    'Aufgaben zur Selbstüberprüfung ...................... 2',
    '2 Schutz am Rand ........................................ 3',
    '2.1 Paketfilter ......................................... 3',
    'Aufgaben zur Selbstüberprüfung ...................... 3',
    'A. Lösungen der Übungen im Text ...................... 4',
    'B. Lösungen der Aufgaben zur Selbstüberprüfung ...... 4',
    'C. Einsendeaufgabe Typ A ............................. 5',
  ],
  [
    '1',
    'DEMO02 1',
    '1 Pakete und Wege',
    '',
    'Nach Durcharbeiten dieses Kapitels',
    '• können Sie Rahmen und Pakete unter-',
    'scheiden.',
    '',
    'Ein Paket trägt Daten durch ein Netz und besteht',
    'aus Kopf und Nutzlast.',
    '',
    '1.1 Rahmen und Pakete',
    '',
    'Ein Rahmen umschließt ein Paket.',
    '',
    'Übung 1.1:',
    'Welches Gerät liest Rahmen?',
    '',
    'Abb. 1.1: Rahmen und Paket',
    '© Test, 01.01.30, Muster, Max (123456)',
  ],
  [
    '2 DEMO02',
    '1 Pakete und Wege',
    '',
    'Zusammenfassung',
    '',
    'Rahmen gehören zur Schicht 2.',
    '',
    'Aufgaben zur Selbstüberprüfung',
    '',
    '1.1 Nennen Sie zwei Felder',
    'eines Paketkopfs.',
    '1.2 Was liest ein Router?',
  ],
  [
    '2',
    'DEMO02 3',
    '2 Schutz am Rand',
    '',
    'Eine Firewall filtert Verkehr.',
    '',
    '2.1 Paketfilter',
    '',
    'Regeln werden der Reihe nach geprüft.',
    '',
    'Aufgaben zur Selbstüberprüfung',
    '',
    '2.1 Was passiert ohne passende Regel?',
  ],
  [
    '4 DEMO02',
    'A',
    'A. Lösungen der Übungen im Text',
    '',
    '1.1 Der Switch liest Rahmen.',
    '',
    'B. Lösungen der Aufgaben zur Selbstüberprüfung',
    '',
    '1.1 Quelladresse und Zieladresse.',
    '1.2 Pakete.',
    '2.1 Sie wird verworfen.',
  ],
  ['DEMO02 5', 'C. Einsendeaufgabe Typ A', 'Ausgangssituation', 'Die Beispiel AG plant ein Netz.', '1. Skizzieren Sie die Zonen.', '10 Pkt.', '2. Begründen Sie die Firewall.', '5 Pkt.'],
];
