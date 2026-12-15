import { z } from 'zod';

/** Inhaltsblock eines Kapitels. `html` ist beim Import auf eine Tag-Whitelist bereinigt. */
export const BlockSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('heading'), level: z.number().int().min(2).max(4), number: z.string(), text: z.string(), sectionId: z.string() }),
  z.object({ type: z.literal('html'), kind: z.enum(['text', 'list', 'table', 'code', 'quote', 'goals', 'summary']), html: z.string() }),
  z.object({ type: z.literal('figure'), src: z.string(), caption: z.string(), label: z.string() }),
  z.object({ type: z.literal('box'), kind: z.enum(['example', 'note', 'definition']), title: z.string(), html: z.string() }),
  z.object({ type: z.literal('exercise'), exerciseId: z.string() }),
]);
export type Block = z.infer<typeof BlockSchema>;

export const SectionSchema = z.object({
  id: z.string(),
  number: z.string(),
  title: z.string(),
  level: z.number().int(),
});
export type Section = z.infer<typeof SectionSchema>;

export const ChapterSchema = z.object({
  id: z.string(),
  heftId: z.string(),
  number: z.number().int().positive(),
  title: z.string().min(1),
  wordCount: z.number().int().nonnegative(),
  goals: z.array(z.string()),
  sections: z.array(SectionSchema),
  blocks: z.array(BlockSchema),
  exerciseIds: z.array(z.string()),
});
export type Chapter = z.infer<typeof ChapterSchema>;

export const ExerciseSchema = z.object({
  id: z.string(),
  heftId: z.string(),
  chapterId: z.string().nullable(),
  /** inline = "Übung" im Text, selfcheck = "Aufgaben zur Selbstüberprüfung", assignment = Einsendeaufgabe ohne Musterlösung */
  kind: z.enum(['inline', 'selfcheck', 'assignment']),
  label: z.string(),
  questionHtml: z.string().min(1),
  solutionHtml: z.string().nullable(),
  points: z.number().nullable(),
  /** Gemeinsame Ausgangssituation (Einsendeaufgaben) */
  contextHtml: z.string().nullable(),
  sectionId: z.string().nullable(),
});
export type Exercise = z.infer<typeof ExerciseSchema>;

export const HeftSchema = z.object({
  id: z.string(),
  title: z.string(),
  sourceFile: z.string(),
  sourceFormat: z.enum(['html', 'pdf']),
  chapterIds: z.array(z.string()),
  /** Zahl der Aufgaben-Anker im Quelldokument; der Validator vergleicht sie mit den erfassten Aufgaben. */
  sourceExerciseCount: z.number().int().nonnegative(),
  imageCount: z.number().int().nonnegative(),
});
export type Heft = z.infer<typeof HeftSchema>;

export const ExamSchema = z.object({
  module: z.string(),
  title: z.string(),
  relevantHefte: z.array(z.string()),
  coreTopics: z.array(z.string()),
  aids: z.array(z.string()),
  notes: z.array(z.string()),
});
export type Exam = z.infer<typeof ExamSchema>;

export const TtsScopeSchema = z.enum(['explanation', 'studytext', 'exercises']);
export type TtsScope = z.infer<typeof TtsScopeSchema>;

export const TtsConfigSchema = z.object({
  /** Beim Ingest ausgewählte Bereiche, die mit Qwen3-TTS vertont werden sollen. */
  scopes: z.array(TtsScopeSchema).default([]),
  /** Optional: Einschränkung auf bestimmte Kapitel-IDs (leer/fehlend = alle Kapitel). */
  chapters: z.array(z.string().min(1)).optional(),
  /** Bevorzugte Stimme für `npm run tts`. */
  voice: z.string().min(1).default('mann-ruhig'),
});
export type TtsConfig = z.infer<typeof TtsConfigSchema>;

/** Zuordnung Slot-Schlüssel -> relativer Audiodatei-Pfad unter `audio/`. */
export const AudioMapSchema = z.record(z.string().min(1), z.string().regex(/^audio\/[A-Za-z0-9._-]+\.(ogg|opus|mp3|wav)$/));
export type AudioMap = z.infer<typeof AudioMapSchema>;

export const ManifestSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().regex(/^[a-z0-9-]+$/),
  title: z.string(),
  createdAt: z.string(),
  exam: ExamSchema,
  hefte: z.array(HeftSchema).min(1),
  chapters: z.array(z.object({ id: z.string(), heftId: z.string(), number: z.number(), title: z.string(), wordCount: z.number(), exerciseCount: z.number(), coreTopics: z.array(z.string()) })),
  tts: TtsConfigSchema.optional(),
  audio: AudioMapSchema.optional(),
});
export type Manifest = z.infer<typeof ManifestSchema>;

/* ---------- Vom Agenten generierte Lerninhalte je Kapitel ---------- */

/** Ein Schritt eines Ablaufs: Nachricht von Akteur `from` an `to` (gleicher Index = Aktion am Ort). */
export const SequenceStepSchema = z.object({
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
  label: z.string().min(1).max(40),
  detail: z.string().min(10),
});

/** Ein aufdeckbarer Bereich eines Aufbaus (Schicht, Zone, Rolle). */
export const RevealPartSchema = z.object({
  label: z.string().min(1).max(60),
  detail: z.string().min(10),
});

const SequenceVisualSchema = z.object({
  type: z.literal('sequence'),
  title: z.string().min(1),
  /** Abschnittsnummer im Heft wie bei Quizfragen */
  sectionRef: z.string().min(1),
  actors: z.array(z.string().min(1).max(30)).min(2).max(5),
  steps: z.array(SequenceStepSchema).min(2).max(12),
});

const RevealVisualSchema = z.object({
  type: z.literal('reveal'),
  title: z.string().min(1),
  sectionRef: z.string().min(1),
  /** stack = übereinanderliegende Schichten, grid = nebeneinanderliegende Bereiche */
  layout: z.enum(['stack', 'grid']).default('stack'),
  intro: z.string().min(10).optional(),
  parts: z.array(RevealPartSchema).min(2).max(8),
});

export const VisualSchema = z
  .discriminatedUnion('type', [
    z.object({ type: z.literal('mermaid'), title: z.string().min(1), code: z.string().min(10) }),
    z.object({ type: z.literal('table'), title: z.string().min(1), columns: z.array(z.string()).min(2), rows: z.array(z.array(z.string())).min(1) }),
    SequenceVisualSchema,
    RevealVisualSchema,
  ])
  .superRefine((v, ctx) => {
    if (v.type !== 'sequence') return;
    v.steps.forEach((s, i) => {
      for (const k of ['from', 'to'] as const)
        if (s[k] >= v.actors.length) ctx.addIssue({ code: 'custom', path: ['steps', i, k], message: `Akteur ${s[k]} gibt es nicht (${v.actors.length} Akteure)` });
    });
  });
export type Visual = z.infer<typeof VisualSchema>;
export type SequenceVisual = Extract<Visual, { type: 'sequence' }>;
export type RevealVisual = Extract<Visual, { type: 'reveal' }>;

/** Visual-Typen, die die lernende Person selbst bedient. */
export const INTERACTIVE_VISUALS = ['sequence', 'reveal'] as const;
export const isInteractiveVisual = (v: Visual): v is SequenceVisual | RevealVisual => (INTERACTIVE_VISUALS as readonly string[]).includes(v.type);

const QuizBase = {
  id: z.string(),
  question: z.string().min(5),
  explanation: z.string().min(5),
  /** Abschnittsnummer im Heft, z. B. "3.2.1" */
  sectionRef: z.string().min(1),
};

export const QuizQuestionSchema = z.discriminatedUnion('type', [
  z.object({ ...QuizBase, type: z.literal('mc'), options: z.array(z.string()).min(2).max(6), correct: z.array(z.number().int().nonnegative()).min(1) }),
  z.object({ ...QuizBase, type: z.literal('short'), accepted: z.array(z.string().min(1)).min(1) }),
]);
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const GeneratedChapterSchema = z
  .object({
    chapterId: z.string(),
    summary: z.string().min(40),
    keyPoints: z.array(z.string()).min(3).max(8),
    explanation: z.array(z.object({ heading: z.string(), body: z.string().min(40) })).min(2),
    visuals: z.array(VisualSchema).min(1),
    flashcards: z.array(z.object({ front: z.string().min(2), back: z.string().min(2) })).min(5),
    quiz: z.array(QuizQuestionSchema).min(8),
    examTips: z.array(z.string()).default([]),
  })
  .superRefine((g, ctx) => {
    const types = new Set(g.quiz.map((q) => q.type));
    if (!types.has('mc') || !types.has('short')) ctx.addIssue({ code: 'custom', message: 'quiz braucht MC- und Kurzantwort-Fragen' });
    const ids = new Set<string>();
    g.quiz.forEach((q, i) => {
      if (ids.has(q.id)) ctx.addIssue({ code: 'custom', path: ['quiz', i, 'id'], message: `doppelte Frage-ID ${q.id}` });
      ids.add(q.id);
      if (q.type === 'mc' && q.correct.some((c) => c >= q.options.length))
        ctx.addIssue({ code: 'custom', path: ['quiz', i, 'correct'], message: 'Index außerhalb der Optionen' });
    });
  });
export type GeneratedChapter = z.infer<typeof GeneratedChapterSchema>;

export const PASS_THRESHOLD = 0.8;

/* ---------- Vom Agenten generierte Multiple-Choice-Fragen zu Übungen ---------- */

const normOption = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Gemeinsame Felder aller Übungsfragen. */
const exerciseQuestionBase = {
  /** Teilaufgabe, z. B. "a"; null bei Übungen ohne Teilaufgaben */
  part: z.string().min(1).max(20).nullable(),
  /** Sachverhalt in eigenen Worten, wenn die Frage Heftinhalte (Fallbeispiel, Abbildung, Vorgängerfall) voraussetzt */
  context: z.string().min(10).optional(),
  question: z.string().min(5),
  explanation: z.string().min(5),
  /** Abschnitt im Heft; Pflicht bei Übungen ohne Musterlösung */
  sectionRef: z.string().min(1).optional(),
};

/** Einfachauswahl: genau 4 Optionen, genau eine richtig. `type` darf fehlen (Altbestand). */
export const ExerciseChoiceSchema = z
  .object({ ...exerciseQuestionBase, type: z.literal('choice').optional(), options: z.array(z.string().min(1)).length(4), correct: z.number().int().min(0).max(3) })
  .superRefine((c, ctx) => {
    if (new Set(c.options.map(normOption)).size !== c.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'doppelte Optionen' });
  });

/** Zuordnung: jedes Element bekommt eine der Kategorien (Kategorien dürfen mehrfach passen). */
export const ExerciseMatchSchema = z
  .object({
    ...exerciseQuestionBase,
    type: z.literal('match'),
    options: z.array(z.string().min(1)).min(2).max(10),
    items: z.array(z.object({ label: z.string().min(1), answer: z.number().int().min(0) })).min(2).max(12),
  })
  .superRefine((c, ctx) => {
    if (new Set(c.options.map(normOption)).size !== c.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'doppelte Kategorien' });
    if (new Set(c.items.map((i) => normOption(i.label))).size !== c.items.length) ctx.addIssue({ code: 'custom', path: ['items'], message: 'doppelte Elemente' });
    c.items.forEach((it, i) => it.answer >= c.options.length && ctx.addIssue({ code: 'custom', path: ['items', i, 'answer'], message: 'Kategorie existiert nicht' }));
  });

/** Zahleneingabe: richtig, wenn |Eingabe − answer| ≤ tolerance. */
export const ExerciseNumericSchema = z.object({
  ...exerciseQuestionBase,
  type: z.literal('numeric'),
  answer: z.number().finite(),
  tolerance: z.number().min(0),
  unit: z.string().min(1).max(20).optional(),
});

/** Kurze Texteingabe (z. B. IP-Adresse): richtig, wenn sie normalisiert einer der Varianten entspricht. */
export const ExerciseTextSchema = z.object({
  ...exerciseQuestionBase,
  type: z.literal('text'),
  accept: z.array(z.string().min(1)).min(1).max(10),
  placeholder: z.string().min(1).max(40).optional(),
});

export const ExerciseQuestionSchema = z.union([ExerciseMatchSchema, ExerciseNumericSchema, ExerciseTextSchema, ExerciseChoiceSchema]);
export type ExerciseChoice = z.infer<typeof ExerciseChoiceSchema>;
export type ExerciseMatch = z.infer<typeof ExerciseMatchSchema>;
export type ExerciseNumeric = z.infer<typeof ExerciseNumericSchema>;
export type ExerciseText = z.infer<typeof ExerciseTextSchema>;
export type ExerciseQuestion = z.infer<typeof ExerciseQuestionSchema>;

/** `generated/exercises/<heftId>.json`: interaktive Fragen je Übungs-ID eines Hefts. */
export const ExerciseChoicesFileSchema = z.object({
  heftId: z.string().min(1),
  exercises: z.record(z.string().min(1), z.array(ExerciseQuestionSchema).min(1).max(12)),
});
export type ExerciseChoicesFile = z.infer<typeof ExerciseChoicesFileSchema>;
