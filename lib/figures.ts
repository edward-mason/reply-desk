import type { Figure, FigureKind } from './types';
import { sentences } from './text';

/**
 * Finds the checkable quantities in a piece of text: amounts of money, rates,
 * time limits, calendar dates and head counts. Each gets a canonical form so
 * that "£1m", "£1 million" and "£1,000,000" compare equal, as do "25%" and
 * "25 per cent", or "nine months" and "9 months".
 *
 * This is deliberately dumb. It does not understand the sentence; it only
 * makes sure no number leaves the building without someone having seen it in
 * a source.
 */

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const SCALE: Record<string, number> = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9, billion: 1e9 };

const plain = (n: number) => String(Math.round(n * 100) / 100);
const toNumber = (s: string) => NUMBER_WORDS[s.toLowerCase()] ?? Number(s.replace(/,/g, ''));

interface Pattern {
  kind: FigureKind;
  re: RegExp;
  norm: (m: RegExpExecArray) => string | null;
}

// Order matters: each match is blanked out before the next pattern runs, so
// "£1.35 million" is not read again as a bare number, nor "6 April" as "6".
const PATTERNS: Pattern[] = [
  {
    kind: 'money',
    re: /£\s?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(million|billion|thousand|bn|m|k)\b)?/gi,
    norm: (m) => `gbp:${plain(Number(m[1].replace(/,/g, '') + (m[2] ?? '')) * (m[3] ? SCALE[m[3].toLowerCase()] : 1))}`,
  },
  {
    kind: 'money',
    re: /\b(\d+(?:\.\d+)?)p\b/g,
    norm: (m) => `gbp:${plain(Number(m[1]) / 100)}`,
  },
  {
    kind: 'percent',
    re: /(\d+(?:\.\d+)?)\s?(?:%|per\s?cent\b|percent\b)/gi,
    norm: (m) => `pct:${plain(Number(m[1]))}`,
  },
  {
    kind: 'date',
    re: new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s(${MONTHS.join('|')})\\b`, 'gi'),
    norm: (m) => `date:${Number(m[1])}-${MONTHS.indexOf(m[2].toLowerCase()) + 1}`,
  },
  {
    kind: 'duration',
    re: /\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s-](?:(?:calendar|working|business|consecutive|full)\s)?(hour|day|week|month|year)s?\b/gi,
    norm: (m) => `dur:${plain(toNumber(m[1]))}:${m[2].toLowerCase()}`,
  },
  {
    // "within a month" is a time limit too.
    kind: 'duration',
    re: /(?<=\bwithin\s)an?\s(hour|day|week|month|year)\b/gi,
    norm: (m) => `dur:1:${m[1].toLowerCase()}`,
  },
  {
    // A head count or mileage band: the number may sit a few words before its noun
    // ("fewer than 250 full-time equivalent employees", "500 or 250 employees").
    kind: 'count',
    re: /\b(?!(?:19|20)\d\d\b)(\d{1,3}(?:,\d{3})+|\d+)(?=(?:\s+[\w,-]+){0,3}?\s+(employees|miles)\b)/gi,
    norm: (m) => `cnt:${plain(toNumber(m[1]))}:${m[2].toLowerCase()}`,
  },
];

export function extractFigures(text: string): Figure[] {
  const sents = sentences(text);
  const sentenceAt = (index: number) => {
    let found = sents[0]?.text ?? '';
    for (const s of sents) {
      if (s.start > index) break;
      found = s.text;
    }
    return found;
  };

  const out: Figure[] = [];
  let work = text;
  for (const pattern of PATTERNS) {
    pattern.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    const spans: Array<[number, number]> = [];
    while ((m = pattern.re.exec(work)) !== null) {
      const norm = pattern.norm(m);
      if (norm === null) continue;
      out.push({ raw: m[0].trim(), norm, kind: pattern.kind, start: m.index, end: m.index + m[0].length, sentence: sentenceAt(m.index) });
      spans.push([m.index, m.index + m[0].length]);
    }
    for (const [a, b] of spans) work = work.slice(0, a) + ' '.repeat(b - a) + work.slice(b);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** The canonical forms present in a text, for quick membership tests. */
export function figureSet(text: string): Set<string> {
  return new Set(extractFigures(text).map((f) => f.norm));
}
