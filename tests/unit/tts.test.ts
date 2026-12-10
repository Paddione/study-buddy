import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { buildPackage } from '../../src/ingest/build.js';
import { validatePackage } from '../../src/ingest/validate.js';
import { exportPackage, importPackage } from '../../src/server/packages.js';
import { ManifestSchema } from '../../src/schema/package.js';
import {
  collectTtsSlots,
  explanationSummaryKey,
  groupStudytextSections,
  htmlToSpeechText,
  markdownToSpeechText,
  parseTtsScopes,
  slotToAudioFile,
} from '../../src/tts/slots.js';

const SOURCE = new URL('../fixtures/source', import.meta.url).pathname;
const GENERATED = new URL('../fixtures/generated', import.meta.url).pathname;
const AUDIO_FIXTURE = new URL('../fixtures/audio/exp-DEMO01-K1-summary.ogg', import.meta.url).pathname;
const ROOT = new URL('../..', import.meta.url).pathname;

const work = mkdtempSync(join(tmpdir(), 'sb-tts-unit-'));
afterAll(() => rmSync(work, { recursive: true, force: true }));

describe('TTS-Slots und Scope-Parser', () => {
  it('parst --tts-Bereiche inkl. Aliasen und lehnt Unbekanntes ab', () => {
    expect(parseTtsScopes('none')).toEqual([]);
    expect(parseTtsScopes('both')).toEqual(['explanation', 'studytext']);
    expect(parseTtsScopes('all')).toEqual(['explanation', 'studytext', 'exercises']);
    expect(parseTtsScopes('erklaerung, uebungen')).toEqual(['explanation', 'exercises']);
    expect(() => parseTtsScopes('video')).toThrow(/Unbekannter TTS-Bereich/);
  });

  it('bereinigt HTML und Markdown für flüssige Sprachausgabe', () => {
    expect(htmlToSpeechText('<p>Ein <b>Betrieb</b>↱ und ↰Unternehmen.</p><p>Zweiter Satz.</p>')).toBe('Ein Betrieb und Unternehmen. Zweiter Satz.');
    expect(markdownToSpeechText('Ein **Paket** liegt in `Schicht 3`.\n\n- Punkt eins\n- Punkt zwei')).toBe('Ein Paket liegt in Schicht 3. Punkt eins Punkt zwei');
  });

  it('gruppiert Studientext nach Überschriften und filtert lange Prosa-Slots', async () => {
    const out = join(work, 'slots');
    const report = await buildPackage({ source: SOURCE, packageId: 'demo', out });
    cpSync(GENERATED, join(report.packageDir, 'generated'), { recursive: true });
    const manifest = ManifestSchema.parse(JSON.parse(readFileSync(join(report.packageDir, 'manifest.json'), 'utf8')));
    const chapters = manifest.chapters.map((c) => JSON.parse(readFileSync(join(report.packageDir, 'chapters', `${c.id}.json`), 'utf8')));
    const exercises = JSON.parse(readFileSync(join(report.packageDir, 'exercises.json'), 'utf8'));
    const generated = Object.fromEntries(manifest.chapters.map((c) => [c.id, JSON.parse(readFileSync(join(report.packageDir, 'generated', `${c.id}.json`), 'utf8'))]));

    const sections = groupStudytextSections(chapters[0].blocks);
    expect(sections.find((s) => s.number === '1.1')?.spokenText.length).toBeGreaterThanOrEqual(200);

    const all = collectTtsSlots({ chapters, generated, exercises, scopes: ['explanation', 'studytext', 'exercises'] });
    expect(all.some((s) => s.key === explanationSummaryKey('DEMO01-K1'))).toBe(true);
    expect(all.some((s) => s.scope === 'studytext' && s.sectionNumber === '1.1')).toBe(true);
    expect(all.some((s) => s.scope === 'exercises' && s.key.endsWith(':context'))).toBe(true);

    const onlySec = collectTtsSlots({ chapters, generated, exercises, scopes: ['studytext'], chapterIds: ['DEMO01-K1'], sectionNumbers: ['1.1'] });
    expect(onlySec).toHaveLength(1);
    expect(onlySec[0].file).toBe(slotToAudioFile(onlySec[0].key));
  });
});

describe('Ingest, Validierung, ZIP-Austausch und Content-Check für Audio', () => {
  it('speichert TTS-Auswahl beim Ingest, erhält audio/ beim Re-Ingest und validiert Referenzen', async () => {
    const out = join(work, 'pkg');
    const report = await buildPackage({
      source: SOURCE,
      packageId: 'demo',
      out,
      tts: { scopes: ['explanation', 'studytext'], chapters: ['DEMO01-K1'], voice: 'mann-ruhig' },
    });
    const dir = report.packageDir;
    cpSync(GENERATED, join(dir, 'generated'), { recursive: true });
    mkdirSync(join(dir, 'audio'), { recursive: true });
    cpSync(AUDIO_FIXTURE, join(dir, 'audio', 'exp-DEMO01-K1-summary.ogg'));

    const mPath = join(dir, 'manifest.json');
    const m = JSON.parse(readFileSync(mPath, 'utf8'));
    expect(m.tts).toEqual({ scopes: ['explanation', 'studytext'], chapters: ['DEMO01-K1'], voice: 'mann-ruhig' });
    m.audio = { 'exp:DEMO01-K1:summary': 'audio/exp-DEMO01-K1-summary.ogg' };
    writeFileSync(mPath, JSON.stringify(m, null, 2));

    const ok = validatePackage(dir, 'full');
    expect(ok.errors).toEqual([]);
    expect(ok.stats.audioCount).toBe(1);

    // Re-Ingest ohne --tts erhält sowohl tts-Konfiguration als auch audio/-Dateien
    await buildPackage({ source: SOURCE, packageId: 'demo', out });
    const afterReingest = JSON.parse(readFileSync(mPath, 'utf8'));
    expect(afterReingest.tts).toEqual({ scopes: ['explanation', 'studytext'], chapters: ['DEMO01-K1'], voice: 'mann-ruhig' });
    expect(afterReingest.audio).toEqual({ 'exp:DEMO01-K1:summary': 'audio/exp-DEMO01-K1-summary.ogg' });

    // ZIP-Export + Import übernimmt audio/ vollständig
    const zip = exportPackage(out, 'demo');
    const target = join(work, 'imported');
    const res = importPackage(target, zip.data);
    expect(res.package.id).toBe('demo');
    const importedVal = validatePackage(join(target, 'demo'), 'full');
    expect(importedVal.errors).toEqual([]);
    expect(importedVal.stats.audioCount).toBe(1);

    // Fehlende Audiodatei wird als Validierungsfehler gemeldet
    rmSync(join(target, 'demo', 'audio', 'exp-DEMO01-K1-summary.ogg'));
    const broken = validatePackage(join(target, 'demo'), 'full');
    expect(broken.errors.some((e) => e.includes('Audio für exp:DEMO01-K1:summary fehlt'))).toBe(true);
  });

  it('check-no-content.mjs lehnt Audiodateien außerhalb tests/fixtures/ ab', () => {
    const leak = join(ROOT, 'leak-test-tmp.ogg');
    try {
      cpSync(AUDIO_FIXTURE, leak);
      const count = execFileSync(process.execPath, [join(ROOT, 'scripts/check-no-content.mjs'), '--count'], { cwd: ROOT, encoding: 'utf8' }).trim();
      expect(Number(count)).toBeGreaterThanOrEqual(1);
    } finally {
      rmSync(leak, { force: true });
    }
    const clean = execFileSync(process.execPath, [join(ROOT, 'scripts/check-no-content.mjs'), '--count'], { cwd: ROOT, encoding: 'utf8' }).trim();
    expect(clean).toBe('0');
  });

  it('render-tts.py wählt Geräte priorisiert inkl. Intel-iGPU über Vulkan', () => {
    const script = join(ROOT, 'scripts/render-tts.py');
    const out = execFileSync(
      'python3',
      [
        '-B',
        '-c',
        `import importlib.util, json
spec = importlib.util.spec_from_file_location('render_tts', ${JSON.stringify(script)})
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
sample = '''
VULKAN:0 "llvmpipe" [CPU]
VULKAN:1 "Intel(R) Iris(R) Xe Graphics" [GPU]
CPU:0 "Intel Core i7" [CPU]
'''
devs = m.parse_audiocpp_devices(sample)
print(json.dumps({
  'igpu': m.select_audiocpp_device(devs, 'igpu'),
  'auto_vulkan_only': m.select_audiocpp_device(devs, 'auto'),
  'auto_with_cuda': m.select_audiocpp_device([{'backend':'cuda','index':0,'name':'RTX 3060 Ti','kind':'GPU'}, *devs], 'auto'),
  'cpu': m.select_audiocpp_device(devs, 'cpu'),
}))`,
      ],
      { encoding: 'utf8' },
    );
    const parsed = JSON.parse(out.trim());
    expect(parsed.igpu).toEqual(['vulkan', 1, 'Intel(R) Iris(R) Xe Graphics']);
    expect(parsed.auto_vulkan_only[0]).toBe('vulkan');
    expect(parsed.auto_with_cuda).toEqual(['cuda', 0, 'RTX 3060 Ti']);
    expect(parsed.cpu).toEqual(['cpu', 0, 'Intel Core i7']);
  });
});
