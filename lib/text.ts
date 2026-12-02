/** Small text helpers shared by retrieval, the figure check and the quote check. */

const STOP = new Set(
  (
    'a an and are as at be been but by can could do does for from had has have if in into is it its may must ' +
    'not of on or our shall should so than that the their them then there these they this to was we were what ' +
    'when which who will with would you your i my me he she his her also any each only both more most other ' +
    'some such no nor too very just now up out about over under after before between per via within'
  ).split(' '),
);

const ABBREVIATION = /\b(?:e\.g|i\.e|etc|vs|no|para|paras|sch|reg|ltd|inc|approx)\.$/i;

export interface Sentence {
  text: string;
  start: number;
}

/** Splits on line breaks and on sentence-ending punctuation, leaving decimals and abbreviations alone. */
export function sentences(text: string): Sentence[] {
  const out: Sentence[] = [];
  let start = 0;
  const push = (end: number) => {
    const raw = text.slice(start, end);
    const trimmed = raw.trim();
    if (trimmed) out.push({ text: trimmed, start: start + raw.indexOf(trimmed[0]) });
    start = end;
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '\n') {
      push(i + 1);
      continue;
    }
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    const next = /^\s+(\S)/.exec(text.slice(i + 1, i + 6));
    if (!next || !/[A-Z£\d"'([]/.test(next[1])) continue;
    if (ch === '.' && ABBREVIATION.test(text.slice(Math.max(0, i - 6), i + 1))) continue;
    push(i + 1);
  }
  push(text.length);
  return out;
}

/** Crude stemmer: enough for "registered", "registering" and "registers" to meet. */
export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1);
  return w;
}

/** Content words of a text: lower-cased, stemmed, without stop words or bare numbers. */
export function words(text: string): string[] {
  const found = text.toLowerCase().replace(/['’]/g, '').match(/[a-z0-9]+/g) ?? [];
  return found.filter((w) => w.length > 1 && !STOP.has(w) && !/^\d+$/.test(w)).map(stem);
}

/** Flattens case, spacing, quotes and dashes so a quoted passage can be compared with its source. */
export function squash(text: string): string {
  return text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

export function overlap(a: Iterable<string>, b: Set<string>): number {
  let n = 0;
  for (const w of new Set(a)) if (b.has(w)) n += 1;
  return n;
}
