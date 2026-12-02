export type Topic =
  | 'vat'
  | 'payroll'
  | 'corporation-tax'
  | 'seis-eis'
  | 'emi'
  | 'companies-house'
  | 'dividends-expenses';

export const TOPIC_LABEL: Record<Topic, string> = {
  vat: 'VAT',
  payroll: 'Payroll and benefits',
  'corporation-tax': 'Corporation Tax',
  'seis-eis': 'SEIS and EIS',
  emi: 'EMI options',
  'companies-house': 'Companies House',
  'dividends-expenses': 'Dividends and loans',
};

export type SourceKind = 'hmrc-manual' | 'govuk-guidance';

/** One row of data/sources.json: a page the check is allowed to rely on. */
export interface SourceSpec {
  id: string;
  kind: SourceKind;
  topic: Topic;
  path: string;
  /** Slug of one part of a multi-part GOV.UK guide. */
  part?: string;
  /** Why the page is in the corpus. */
  use: string;
  /** A known weakness of this page, shown wherever it is cited. */
  caveat?: string;
}

/** A source after ingestion: the spec plus the text and dates GOV.UK returned. */
export interface Source extends SourceSpec {
  url: string;
  title: string;
  /** ISO date GOV.UK last changed the page, or null if ingestion failed. */
  updated: string | null;
  text: string;
  hash: string;
  ok: boolean;
  error?: string;
}

export interface Corpus {
  generatedAt: string;
  /** "fixture" means invented test text, never shown as HMRC's. */
  mode: 'live' | 'fixture';
  sources: Source[];
}

export type FigureKind = 'money' | 'percent' | 'duration' | 'date' | 'count';

/** A checkable quantity found in text: an amount, rate, time limit, date or count. */
export interface Figure {
  raw: string;
  /** Canonical form, so "£1m", "£1 million" and "£1,000,000" compare equal. */
  norm: string;
  kind: FigureKind;
  start: number;
  end: number;
  /** The sentence the figure sits in. */
  sentence: string;
}

/**
 * traced: found in a source, in a sentence about the same thing.
 * superseded: matches a figure on the watch list of recent changes.
 * from-question: the client's own number, repeated back; nothing to trace.
 * not-found: no source retrieved carries it. A person looks.
 */
export type FigureStatus = 'traced' | 'superseded' | 'from-question' | 'not-found';

export interface FigureFinding {
  figure: Figure;
  status: FigureStatus;
  /** Where the figure was found, or the source that replaced a superseded one. */
  sourceId?: string;
  /** The sentence in the source that carries the figure. */
  evidence?: string;
  note?: string;
}

export interface Hit {
  sourceId: string;
  score: number;
  /** Best-matching passage of the source, for display. */
  passage: string;
}

/** A figure that changed recently and what replaced it. Maintained by hand after each Budget. */
export interface Superseded {
  /** The old figure as people write it, e.g. "£85,000" or "92 days". */
  was: string;
  /** The reply sentence must contain one of these phrases for the entry to apply. */
  context: string[];
  /** If set, the question or the sentence must also mention one of these. */
  topic?: string[];
  what: string;
  now: string;
  since: string;
  sourceId: string;
}

export type ClaimVerdict = 'supported' | 'contradicted' | 'not-in-sources';

/** One claim as judged by the model, before and after the quote check. */
export interface ModelClaim {
  claim: string;
  verdict: ClaimVerdict;
  sourceId: string | null;
  /** Words the model says it is relying on. Must appear in the source verbatim. */
  quote: string | null;
  why: string;
  /** Set by verify(): false means the quote was not found in the cited source. */
  quoteFound?: boolean;
}

export interface ModelRisk {
  risk: string;
  sourceId: string | null;
  quote: string | null;
  quoteFound?: boolean;
}

export interface ModelOutput {
  claims: ModelClaim[];
  risks: ModelRisk[];
  colleague: { needed: boolean; reason: string };
  model: string;
  ms: number;
}

/** What the page needs to show about a source, without its full text. */
export interface SourceMeta {
  id: string;
  kind: SourceKind;
  title: string;
  url: string;
  updated: string | null;
  caveat?: string;
}

export type Overall = 'traced' | 'attention' | 'colleague' | 'nothing-to-check';

export interface CheckResult {
  overall: Overall;
  headline: string;
  figures: FigureFinding[];
  hits: Hit[];
  /** HMRC manual paragraphs the reply names, and whether each is in the corpus. */
  cited: Array<{ id: string; known: boolean }>;
  /** Null when the model is switched off or failed; the figure check still stands. */
  model: ModelOutput | null;
  modelNote: string;
  corpusDate: string;
  /** Details of every source the result refers to. */
  sources: Record<string, SourceMeta>;
}

export type SeedType = 'stale-figure' | 'wrong-figure' | 'wrong-deadline' | 'wrong-condition' | 'missed-risk';

export const SEED_LABEL: Record<SeedType, string> = {
  'stale-figure': 'Out-of-date figure',
  'wrong-figure': 'Wrong figure',
  'wrong-deadline': 'Wrong deadline',
  'wrong-condition': 'Wrong condition',
  'missed-risk': 'Risk left out',
};

/** One deliberate error: swap `find` for `replace` in the reference reply. */
export interface Seed {
  id: string;
  type: SeedType;
  find: string;
  /** Empty string deletes the text (used for "risk left out"). */
  replace: string;
  /** What is wrong, written for the person reviewing the miss. */
  note: string;
}

export interface CaseSpec {
  id: string;
  topic: Topic;
  title: string;
  /** The client's message. */
  question: string;
  /** A reply an accountant could send, checked by hand against the sources below. */
  reply: string;
  sources: string[];
  /** Novabook's own public guide on the subject, where one exists. */
  guide?: { title: string; url: string };
  /** Set when a careful reviewer would want a colleague's view whatever the figures say. */
  colleague?: string;
  seeds: Seed[];
}

/** A reply under test: the reference reply, or the reference reply with one seeded error. */
export interface Variant {
  id: string;
  caseId: string;
  topic: Topic;
  title: string;
  question: string;
  reply: string;
  seed: Seed | null;
}

/** One recorded model reading of the evaluation set. Written by scripts/eval.ts, never by hand. */
export interface ModelRun {
  generatedAt: string;
  model: string;
  corpusDate: string;
  promptHash: string;
  results: Record<string, ModelOutput>;
}
