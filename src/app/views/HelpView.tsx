import { useEffect, useState, type ReactNode } from 'react';
import { PASS_THRESHOLD } from '../../schema/package';
import { EXAM_LENGTHS, QUESTION_SHARE } from '../../exam/exam';
import { BOX_INTERVALS, MISTAKE_EXIT_STREAK } from '../../review/review';
import { SAVE_GAP_MS } from '../backup';
import { TIER_INFO } from '../components/TierLadder';
import { loadIndex, type PackageIndex } from '../data';
import { pct } from '../format';
import { href } from '../router';
import { useApp } from '../state';

/** Abschnitte der Hilfe; die ID ist zugleich `?abschnitt=` im Link (z. B. `#/hilfe?abschnitt=grafiken`). */
const SECTIONS: [id: string, title: string][] = [
  ['start', 'In fünf Schritten startklar'],
  ['kapitel', 'Ein Kapitel lernen'],
  ['grafiken', 'Interaktive Grafiken bedienen'],
  ['wiederholung', 'Wiederholung und Fehlerkorb'],
  ['uebungen', 'Original-Übungen'],
  ['probeklausur', 'Probeklausur'],
  ['lernplan', 'Lernplan und Planstufen'],
  ['sicherung', 'Fortschritt und Sicherung'],
  ['system', 'App starten und neue Lernpakete'],
  ['bedienung', 'Tastatur und Barrierefreiheit'],
  ['probleme', 'Wenn etwas nicht klappt'],
];

const days = (n: number) => (n === 1 ? '1 Tag' : `${n} Tage`);

function Section({ id, children }: { id: string; children: ReactNode }) {
  const title = SECTIONS.find(([s]) => s === id)?.[1] ?? id;
  return (
    <section id={`hilfe-${id}`} className="help-section" aria-labelledby={`hilfe-${id}-h`}>
      <h2 id={`hilfe-${id}-h`} tabIndex={-1}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Packages() {
  const { pkg } = useApp();
  const [idx, setIdx] = useState<PackageIndex | null>(null);
  useEffect(() => {
    loadIndex().then(setIdx, () => setIdx(null));
  }, []);
  if (!idx || idx.packages.length < 2) return null;
  return (
    <>
      <p>Auf diesem Rechner liegen mehrere Lernpakete. Ein Klick wechselt das Paket, jedes hat seinen eigenen Fortschritt:</p>
      <ul className="help-packages">
        {idx.packages.map((p) => (
          <li key={p.id}>
            {p.id === pkg ? (
              <strong aria-current="true">{p.title} (geöffnet)</strong>
            ) : (
              <a href={`?paket=${encodeURIComponent(p.id)}${href()}`}>{p.title}</a>
            )}{' '}
            <span className="help-meta">{p.chapters} Kapitel</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export function HelpView({ section }: { section: string | null }) {
  useEffect(() => {
    if (!section) return;
    const h = document.getElementById(`hilfe-${section}-h`);
    if (!h) return;
    h.scrollIntoView({ block: 'start' });
    h.focus({ preventScroll: true });
  }, [section]);

  const lengths = Object.entries(EXAM_LENGTHS) as [string, number][];
  return (
    <div className="page help">
      <header className="page-head">
        <h1>Hilfe</h1>
        <p className="lede">So lernst du mit study-buddy: vom ersten Start über den Lernplan bis zur Probeklausur. Die App läuft lokal auf deinem Rechner, ohne Internet und ohne Konto.</p>
      </header>

      <nav className="help-toc" aria-label="Inhalt der Hilfe">
        <ol>
          {SECTIONS.map(([id, title]) => (
            <li key={id}>
              <a href={`${href('hilfe')}?abschnitt=${id}`} aria-current={section === id ? 'location' : undefined}>
                {title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Section id="start">
        <ol className="help-steps">
          <li>
            <strong>App öffnen.</strong> Unter Windows per Doppelklick auf <code>study-buddy.cmd</code> auf dem Desktop (siehe <a href={`${href('hilfe')}?abschnitt=system`}>App starten</a>).
          </li>
          <li>
            <strong>Lernplan anlegen.</strong> Unter <a href={href('plan')}>Lernplan</a> Klausurdatum, Stunden pro Woche und Lerntage eintragen und auf „Plan speichern“ klicken. Danach wählst du eine Planstufe.
          </li>
          <li>
            <strong>Übersicht lesen.</strong> Die <a href={href()}>Übersicht</a> zeigt die Lernroute bis zur Klausur, was heute dran ist und das nächste Kapitel.
          </li>
          <li>
            <strong>Kapitel lernen.</strong> Erklärung lesen, Grafiken durchspielen, Merkkarten umdrehen, dann die Wissensabfrage machen.
          </li>
          <li>
            <strong>Regelmäßig wiederholen.</strong> Sobald Merkkarten oder Fehler fällig sind, startest du auf der Übersicht eine Wiederholungsrunde.
          </li>
        </ol>
      </Section>

      <Section id="kapitel">
        <p>Jedes Kapitel hat drei Reiter:</p>
        <dl className="help-terms">
          <div>
            <dt>Erklärung</dt>
            <dd>Zusammenfassung, „Das Wichtigste“ als nummerierte Liste, Erklärungen in eigenen Worten mit Diagrammen, Tabellen und interaktiven Grafiken, am Ende Hinweise „Für die Klausur“.</dd>
          </div>
          <div>
            <dt>Studientext</dt>
            <dd>Der Originaltext des Hefts mit Abbildungen und den eingebetteten Übungen. Quizfragen nennen den passenden Abschnitt, z. B. „Im Heft: Abschnitt 3.2.1“.</dd>
          </div>
          <div>
            <dt>Merkkarten</dt>
            <dd>Karte antippen, um sie umzudrehen; mit „Vorige Karte“ und „Nächste Karte“ blätterst du.</dd>
          </div>
        </dl>
        <p>
          Unter dem Kapitel startest du die <strong>Wissensabfrage</strong>. Nach jeder Antwort siehst du sofort, ob sie stimmt, mit Begründung. Ab {pct(PASS_THRESHOLD)} richtig gilt das Kapitel als bestanden und wird auf der Lernroute grün. Falsch beantwortete Fragen landen im Fehlerkorb. Bei Kurzantworten kannst du dich mit „Meine Antwort war sinngemäß richtig“ selbst werten.
        </p>
      </Section>

      <Section id="grafiken">
        <p>Jedes Kapitel enthält mindestens eine Grafik, die du selbst bedienst.</p>
        <dl className="help-terms">
          <div>
            <dt>Abläufe</dt>
            <dd>
              Akteure stehen oben, jeder Schritt ist ein Pfeil. „Weiter“ und „Zurück“ gehen schrittweise, „Abspielen“ läuft automatisch bis zum Ende, die Punkte springen zu einem Schritt. Mit der Tastatur: Pfeiltasten links und rechts, Pos1 für den ersten und Ende für den letzten Schritt. Unter der Grafik steht, was im aktuellen Schritt passiert.
            </dd>
          </div>
          <div>
            <dt>Aufbauten</dt>
            <dd>Schichten, Zonen oder Fälle als Liste. Erst überlegen, dann den Bereich antippen (oder Enter bzw. Leertaste) und die Erklärung aufdecken. „Alle aufdecken“ zeigt alles auf einmal.</dd>
          </div>
        </dl>
      </Section>

      <Section id="wiederholung">
        <p>
          Sobald du ein Kapitel öffnest, kommen seine Merkkarten in den Karteikasten. Er hat {BOX_INTERVALS.length} Fächer mit den Abständen {BOX_INTERVALS.map(days).join(', ')}. „Gewusst“ schiebt eine Karte ins nächste Fach, „Nicht gewusst“ zurück in Fach 1.
        </p>
        <p>
          Der <strong>Fehlerkorb</strong> sammelt Quizfragen, die du falsch beantwortet hast. Eine Frage verlässt ihn, wenn du sie {MISTAKE_EXIT_STREAK}-mal hintereinander richtig beantwortest.
        </p>
        <p>
          Die <a href={href()}>Übersicht</a> zeigt, wie viele Karten fällig sind und wie viele Fragen im Fehlerkorb liegen. „Wiederholungsrunde starten“ führt durch alles Fällige, Kapitel mit Kernthema zuerst.
        </p>
      </Section>

      <Section id="uebungen">
        <p>
          Unter <a href={href('uebungen')}>Übungen</a> findest du alle Original-Aufgaben der Hefte, filterbar nach Heft, Kapitel, Art und Status. Antwort eintippen, „Musterlösung zeigen“ und dich selbst einstufen: Offen, Versucht, Unsicher oder Gelöst. Einsendeaufgaben haben keine Musterlösung. Antwort und Status werden sofort gespeichert.
        </p>
      </Section>

      <Section id="probeklausur">
        <p>
          Die <a href={href('probeklausur')}>Probeklausur</a> mischt Quizfragen (etwa {pct(QUESTION_SHARE)}) und Original-Übungen aus allen Heften, gewichtet nach den Kernthemen. Längen: {lengths.map(([l, m]) => `${l[0].toUpperCase()}${l.slice(1)} ${m} min`).join(', ')}.
        </p>
        <ol className="help-steps">
          <li>Länge wählen und „Probeklausur starten“. Oben läuft die Restzeit; läuft sie ab, wird automatisch abgegeben.</li>
          <li>Über die Aufgabenleiste frei springen, dann „Abgeben“.</li>
          <li>Die Übungen anhand der Musterlösung selbst bewerten: voll, teilweise oder nicht gelöst.</li>
          <li>Die Auswertung zeigt Punkte, Ergebnis je Kernthema mit Link zum Kapitel und die falschen Fragen. Frühere Versuche bleiben einsehbar.</li>
        </ol>
      </Section>

      <Section id="lernplan">
        <p>
          Der Plan verteilt die Kapitel auf deine Lerntage bis zur Klausur, gewichtet nach Umfang und Kernthemen, mit Wiederholung am Ende. Er plant bei jedem Fortschritt neu. Reicht die Zeit nicht, sagt die Übersicht, wie viele Stunden pro Woche nötig wären. Drei Stufen stehen zur Wahl:
        </p>
        <dl className="help-terms">
          {Object.values(TIER_INFO).map((t) => (
            <div key={t.name}>
              <dt>{t.name}</dt>
              <dd>{t.scope}</dd>
            </div>
          ))}
        </dl>
        <p>
          Die Zeiten schätzt die App aus deinem Lesetempo. Das angenommene Tempo stellst du unter <a href={href('einstellungen')}>Einstellungen</a> ein; gemessene Lernzeiten fließen mit ein.
        </p>
      </Section>

      <Section id="sicherung">
        <p>
          Dein Fortschritt liegt im Browser und wird automatisch als Datei <code>progress.json</code> neben dem Lernpaket gesichert: höchstens alle {SAVE_GAP_MS / 1000} Sekunden nach einer Änderung und beim Verlassen der Seite. Die letzten 5 Stände bleiben als Kopie erhalten.
        </p>
        <p>
          In einem leeren Browser lädt die App die Sicherung von selbst. Ist die Datei neuer als der Stand im Browser, fragt sie, welcher gelten soll. Unter <a href={href('einstellungen')}>Einstellungen</a> siehst du die letzte Sicherung und kannst den Stand als Datei exportieren oder importieren.
        </p>
      </Section>

      <Section id="system">
        <h3>Starten</h3>
        <ul>
          <li>
            <strong>Windows:</strong> Doppelklick auf <code>study-buddy.cmd</code> auf dem Desktop. Das Skript startet den Server in WSL und öffnet den Browser unter <code>http://localhost:5181/</code>. Das Fenster „study-buddy“ hält den Server; schließen beendet ihn. Läuft er schon, öffnet das Skript nur den Browser.
          </li>
          <li>
            <strong>WSL direkt:</strong> im Ordner <code>~/study-buddy</code> den Befehl <code>npm run dev</code> ausführen und <code>http://localhost:5181/</code> öffnen.
          </li>
        </ul>
        <Packages />
        <h3>Neues Lernpaket</h3>
        <ol className="help-steps">
          <li>
            Hefte als HTML oder PDF und die Klausurvorgaben als <code>Vorgaben.txt</code> zusammen in einen Ordner unter <code>F:\study-buddy-content</code> legen.
          </li>
          <li>
            Den Agenten bitten, das Paket zu verarbeiten, z. B. „Verarbeite das neue Lernpaket in F:\study-buddy-content\&lt;Ordner&gt;“. Er folgt dem Skill <code>study-package</code>: Hefte importieren, prüfen und je Kapitel Erklärung, Grafiken, Merkkarten und Quiz erzeugen.
          </li>
          <li>App neu laden. Sobald mehr als ein Paket da ist, steht oben in diesem Abschnitt eine Auswahl.</li>
        </ol>
        <p className="help-meta">
          Das Studienmaterial bleibt lokal auf F:, gebaute Pakete liegen unter <code>F:\study-buddy-content\_built</code>. Für Fortgeschrittene: <code>npm run ingest</code>, <code>npm run validate</code> und <code>npm run digest</code>, siehe README.
        </p>
      </Section>

      <Section id="bedienung">
        <ul>
          <li>Alles ist mit der Tastatur bedienbar: Tab springt zum nächsten Element, „Zum Inhalt springen“ überspringt die Navigation.</li>
          <li>Stellst du im Betriebssystem „Bewegung reduzieren“ ein, verzichtet die App auf Animationen; alle Zustände bleiben sichtbar.</li>
          <li>Rückmeldungen wie „Richtig.“ oder der aktuelle Schritt einer Grafik werden für Screenreader angesagt.</li>
        </ul>
      </Section>

      <Section id="probleme">
        <dl className="help-terms">
          <div>
            <dt>„Lernpaket nicht erreichbar“ oder „Noch kein Lernpaket“</dt>
            <dd>Ist Laufwerk F: eingehängt und liegt das Paket unter <code>F:\study-buddy-content\_built</code>? Danach die Seite neu laden.</dd>
          </div>
          <div>
            <dt>„Zeitbudget reicht nicht“</dt>
            <dd>Mehr Stunden pro Woche oder mehr Lerntage eintragen, eine kleinere Planstufe wählen oder das Klausurdatum prüfen.</dd>
          </div>
          <div>
            <dt>Sicherung meldet einen Fehler</dt>
            <dd>Die Meldung steht unter Einstellungen, „Fortschritt sichern“. Läuft der Server noch? Zur Not den Stand per „Fortschritt exportieren“ als Datei sichern.</dd>
          </div>
          <div>
            <dt>Seite reagiert nicht mehr</dt>
            <dd>Fenster „study-buddy“ prüfen; schließen und das Startskript erneut ausführen. Der Fortschritt bleibt erhalten.</dd>
          </div>
        </dl>
      </Section>
    </div>
  );
}
