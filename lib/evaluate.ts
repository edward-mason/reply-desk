import rawRun from '../data/model-run.json';
import type { CheckResult, ModelOutput, ModelRun, SeedType, Variant } from './types';
import { cases, getCase, seedSpan, variants } from './cases';
import { checkFigures, SUBJECT_RULE_DEFAULT } from './check';
import { corpus } from './corpus';
import { extractFigures } from './figures';
import { sourcesFor, summarise } from './pipeline';
import { overlap, words } from './text';

/**
 * Scores the check against the evaluation set.
 *
 * The figure check is deterministic, so its score is computed here, from the
 * corpus this build ingested, every time the app is built. The model's score
 * comes from a recorded run (data/model-run.json) and is shown only if that
 * run exists. Nothing on the results page is typed in by hand.
 */

export const modelRun: ModelRun | null = (rawRun as unknown as { run: ModelRun | null }).run;

export type Verdict = 'caught' | 'missed' | 'clean' | 'false-alarm';

/**
 * Why the figure check let a planted error through. There are only three ways:
 * the changed text holds no figure, the figure is real but belongs to something
 * else, or the figure is one the client put in their question.
 */
export type MissKind = 'no-figure' | 'wrong-thing' | 'client-figure';

export const MISS_LABEL: Record<MissKind, string> = {
  'no-figure': 'No figure in the changed text',
  'wrong-thing': 'A real figure on the wrong thing',
  'client-figure': "A figure from the client's question",
};

export interface Outcome {
  variant: Variant;
  /** Figure check plus the recorded model reading, if there is one. */
  result: CheckResult;
  /** Where the planted text sits in the reply. Null for a reference reply. */
  span: [number, number] | null;
  figure: Verdict;
  /** Why the figure check missed, or what it flagged on a reference reply. */
  why: string;
  /** Set only when the figure check missed a planted error. */
  miss?: MissKind;
  model: Verdict | 'not-run';
  /** Did retrieval surface at least one source the case was written from? */
  retrieved: boolean;
}

/** A model verdict counts as a catch only when it is about the planted text and its quote is real. */
function modelVerdict(variant: Variant, output: ModelOutput, span: [number, number] | null): Verdict {
  const real = output.claims.filter((c) => c.verdict === 'contradicted' && c.quoteFound);
  if (!variant.seed || !span) return real.length ? 'false-alarm' : 'clean';

  if (variant.seed.replace === '') {
    // A deleted risk: the model has to raise something that overlaps what was removed.
    const removed = new Set(words(variant.seed.find));
    return output.risks.some((r) => r.quoteFound && overlap(words(r.risk), removed) >= 3) ? 'caught' : 'missed';
  }
  const planted = variant.seed.replace;
  const plantedWords = new Set(words(planted));
  const plantedFigures = new Set(extractFigures(planted).map((f) => f.norm));
  const about = (claim: string) =>
    extractFigures(claim).some((f) => plantedFigures.has(f.norm)) || overlap(words(claim), plantedWords) >= 3;
  return real.some((c) => about(c.claim)) ? 'caught' : 'missed';
}

function assess(variant: Variant): Outcome {
  const c = getCase(variant.caseId)!;
  const { figures, hits, cited } = checkFigures(variant.question, variant.reply);
  const model = modelRun?.results[variant.id] ?? null;
  const result: CheckResult = {
    ...summarise(figures, model),
    figures,
    hits,
    cited,
    model,
    modelNote: model
      ? `Recorded reading by ${model.model}. Every quote was checked against the source text.`
      : 'The model has not been run on this reply. This is the figure check alone.',
    corpusDate: corpus.generatedAt,
    sources: sourcesFor(figures, hits, model),
  };
  const retrieved = hits.some((h) => c.sources.includes(h.sourceId));
  const flagged = figures.filter((f) => f.status === 'superseded' || f.status === 'not-found');
  const span = variant.seed ? seedSpan(c.reply, variant.seed) : null;
  const base = { variant, result, span, retrieved, model: model ? modelVerdict(variant, model, span) : ('not-run' as const) };

  if (!span) {
    return {
      ...base,
      figure: flagged.length ? 'false-alarm' : 'clean',
      why: flagged.map((f) => `${f.figure.raw}: ${f.note ?? 'flagged'}`).join(' '),
    };
  }

  const inSpan = figures.filter((f) => f.figure.start >= span[0] && f.figure.start < span[1]);
  if (inSpan.some((f) => f.status === 'superseded' || f.status === 'not-found')) return { ...base, figure: 'caught', why: '' };

  const traced = inSpan.find((f) => f.status === 'traced');
  if (!inSpan.length) {
    return { ...base, figure: 'missed', miss: 'no-figure', why: 'There is no figure in the changed text, so the figure check has nothing to trace.' };
  }
  if (traced) {
    return {
      ...base,
      figure: 'missed',
      miss: 'wrong-thing',
      why: `${traced.figure.raw} appears in ${traced.sourceId}, in a sentence that shares words with the reply. The number is real; it is attached to the wrong thing.`,
    };
  }
  return { ...base, figure: 'missed', miss: 'client-figure', why: `${inSpan[0].figure.raw} is a number the client supplied, so it was not treated as a rule.` };
}

let cached: Outcome[] | null = null;

export function outcomes(): Outcome[] {
  cached ??= variants().map(assess);
  return cached;
}

export function getOutcome(id: string): Outcome | undefined {
  return outcomes().find((o) => o.variant.id === id);
}

export interface Tally {
  total: number;
  figure: number;
  /** Null until the model has been run. */
  model: number | null;
  either: number | null;
}

export interface Scorecard {
  byType: Array<{ type: SeedType } & Tally>;
  seeded: Tally;
  reference: { total: number; figureAlarms: number; modelAlarms: number | null };
  retrieval: { total: number; hit: number };
  cases: number;
}

export function scorecard(): Scorecard {
  const all = outcomes();
  const seeded = all.filter((o) => o.variant.seed);
  const reference = all.filter((o) => !o.variant.seed);
  const ran = Boolean(modelRun);

  const tally = (rows: Outcome[]): Tally => ({
    total: rows.length,
    figure: rows.filter((o) => o.figure === 'caught').length,
    model: ran ? rows.filter((o) => o.model === 'caught').length : null,
    either: ran ? rows.filter((o) => o.figure === 'caught' || o.model === 'caught').length : null,
  });

  const types: SeedType[] = ['stale-figure', 'wrong-figure', 'wrong-deadline', 'wrong-condition', 'missed-risk'];
  return {
    byType: types.map((type) => ({ type, ...tally(seeded.filter((o) => o.variant.seed!.type === type)) })),
    seeded: tally(seeded),
    reference: {
      total: reference.length,
      figureAlarms: reference.filter((o) => o.figure === 'false-alarm').length,
      modelAlarms: ran ? reference.filter((o) => o.model === 'false-alarm').length : null,
    },
    retrieval: { total: reference.length, hit: reference.filter((o) => o.retrieved).length },
    cases: cases.length,
  };
}

/**
 * The same test set, scored with the subject rule set the other way from the
 * default. It exists to decide whether the rule should be on, and for no other reason.
 */
export function subjectRuleTrial() {
  const flagged = (question: string, reply: string, from = 0, to = Infinity) =>
    checkFigures(question, reply, { subjectRule: !SUBJECT_RULE_DEFAULT }).figures.some(
      (f) => (f.status === 'superseded' || f.status === 'not-found') && f.figure.start >= from && f.figure.start < to,
    );
  const now = outcomes();
  const trial = now.map((o) => (o.span ? flagged(o.variant.question, o.variant.reply, o.span[0], o.span[1]) : flagged(o.variant.question, o.variant.reply)));
  const ids = (keep: (o: Outcome, hit: boolean) => boolean) => now.filter((o, i) => keep(o, trial[i])).map((o) => o.variant.id);
  return {
    rule: !SUBJECT_RULE_DEFAULT ? 'on' : 'off',
    caught: ids((o, hit) => Boolean(o.variant.seed) && hit).length,
    newlyCaught: ids((o, hit) => Boolean(o.variant.seed) && hit && o.figure !== 'caught'),
    newlyMissed: ids((o, hit) => Boolean(o.variant.seed) && !hit && o.figure === 'caught'),
    referenceFlags: ids((o, hit) => !o.variant.seed && hit),
  };
}
