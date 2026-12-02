import type { Hit } from './types';
import { liveSources } from './corpus';
import { words } from './text';

/**
 * BM25 over the corpus, cut into passages of roughly a screenful.
 *
 * Plain keyword ranking is a choice, not a shortcut: the corpus is a few
 * dozen pages chosen by hand, the vocabulary is exact ("secondary threshold",
 * "return of allotment"), and a reviewer can see why a page was picked.
 */

const K1 = 1.4;
const B = 0.75;
const PASSAGE_CHARS = 1100;

interface Passage {
  sourceId: string;
  text: string;
  tf: Map<string, number>;
  length: number;
}

interface Index {
  passages: Passage[];
  df: Map<string, number>;
  averageLength: number;
}

let index: Index | null = null;

function chunk(text: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const line of text.split('\n')) {
    if (current && current.length + line.length > PASSAGE_CHARS) {
      out.push(current);
      current = '';
    }
    current += (current ? '\n' : '') + line;
  }
  if (current) out.push(current);
  return out;
}

function build(): Index {
  const passages: Passage[] = [];
  const df = new Map<string, number>();
  for (const source of liveSources()) {
    // The title and the reason the page is in the corpus count twice: they say what the page is about.
    const heading = `${source.title} ${source.use} `.repeat(2);
    for (const text of chunk(source.text)) {
      const tokens = words(heading + text);
      const tf = new Map<string, number>();
      for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
      for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
      passages.push({ sourceId: source.id, text, tf, length: tokens.length });
    }
  }
  const averageLength = passages.reduce((sum, p) => sum + p.length, 0) / Math.max(1, passages.length);
  return { passages, df, averageLength };
}

/** The k sources most relevant to the query, best passage first. */
export function retrieve(query: string, k = 6): Hit[] {
  index ??= build();
  const { passages, df, averageLength } = index;
  const terms = [...new Set(words(query))];
  const best = new Map<string, Hit>();
  for (const p of passages) {
    let score = 0;
    for (const term of terms) {
      const tf = p.tf.get(term);
      if (!tf) continue;
      const idf = Math.log(1 + (passages.length - (df.get(term) ?? 0) + 0.5) / ((df.get(term) ?? 0) + 0.5));
      score += (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * p.length) / averageLength));
    }
    if (score <= 0) continue;
    const held = best.get(p.sourceId);
    if (!held || score > held.score) best.set(p.sourceId, { sourceId: p.sourceId, score, passage: p.text });
  }
  return [...best.values()].sort((a, b) => b.score - a.score).slice(0, k);
}
