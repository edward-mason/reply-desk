import rawCorpus from '../data/corpus.json';
import rawSuperseded from '../data/superseded.json';
import type { Corpus, Source, Superseded } from './types';
import { figureSet } from './figures';
import { sentences, words } from './text';

/** The only text the check may rely on. Built by scripts/ingest.mjs. */
export const corpus = rawCorpus as unknown as Corpus;
export const superseded = rawSuperseded as unknown as Superseded[];

const byId = new Map(corpus.sources.map((s) => [s.id.toUpperCase(), s]));

export function getSource(id: string): Source | undefined {
  return byId.get(id.toUpperCase());
}

export function liveSources(): Source[] {
  return corpus.sources.filter((s) => s.ok);
}

export interface IndexedSentence {
  text: string;
  words: Set<string>;
  figures: Set<string>;
}

const sentenceCache = new Map<string, IndexedSentence[]>();

/** A source cut into sentences, each with its content words and figures. */
export function sourceSentences(id: string): IndexedSentence[] {
  const key = id.toUpperCase();
  const cached = sentenceCache.get(key);
  if (cached) return cached;
  const source = byId.get(key);
  const built = source?.ok
    ? sentences(source.text).map((s) => ({ text: s.text, words: new Set(words(s.text)), figures: figureSet(s.text) }))
    : [];
  sentenceCache.set(key, built);
  return built;
}

export { formatDate } from './format';
