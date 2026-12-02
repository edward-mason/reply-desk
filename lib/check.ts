import type { Figure, FigureFinding, Hit, Superseded } from './types';
import { getSource, sourceSentences, superseded } from './corpus';
import { extractFigures, figureSet } from './figures';
import { retrieve } from './retrieve';
import { overlap, squash, words } from './text';

/**
 * The figure check. No model is involved.
 *
 * For every amount, rate, time limit, date and head count in the reply it
 * asks one question: can I point to a sentence in the corpus that carries the
 * same figure and is about the same thing? If yes, the figure is "traced" and
 * the sentence is shown. If not, the figure is flagged and a person looks.
 *
 * It cannot tell whether a condition has been applied to the right facts.
 * That is the model's job, and after the model, a colleague's.
 */

/** A source sentence counts as "about the same thing" when it shares this much with the reply. */
const MIN_SCORE = 2;
/** HMRC manual paragraph references, such as VATREG02200 or EIM21690. */
const MANUAL_ID = /\b[A-Z]{2,9}\d{4,6}[A-Z]?\b/g;

export interface Citation {
  id: string;
  /** False when the reply cites a paragraph that is not in the corpus. */
  known: boolean;
}

export function citedIds(reply: string): Citation[] {
  const ids = [...new Set(reply.match(MANUAL_ID) ?? [])];
  return ids.map((id) => ({ id, known: Boolean(getSource(id)?.ok) }));
}

const watchList = superseded.map((entry) => ({ entry, was: figureSet(entry.was), now: figureSet(entry.now) }));

/** Is this one of the figures that changed recently, used where the change matters? */
export function onWatchList(figure: Figure, question: string): Superseded | undefined {
  const sentence = squash(figure.sentence);
  const wider = `${sentence} ${squash(question)}`;
  const alsoThere = figureSet(figure.sentence);
  return watchList.find(
    ({ entry, was, now }) =>
      was.has(figure.norm) &&
      entry.context.some((phrase) => sentence.includes(phrase)) &&
      (!entry.topic || entry.topic.some((phrase) => wider.includes(phrase))) &&
      // "It rose from £85,000 to £90,000" mentions the old figure correctly.
      ![...now].some((current) => alsoThere.has(current)),
  )?.entry;
}

function trace(figure: Figure, question: string, candidates: string[]): FigureFinding {
  const replyWords = new Set(words(figure.sentence));
  const questionOnly = new Set(words(question).filter((w) => !replyWords.has(w)));

  let best: { sourceId: string; evidence: string; score: number } | null = null;
  let elsewhere: string | null = null;

  for (const sourceId of candidates) {
    const sents = sourceSentences(sourceId);
    for (let i = 0; i < sents.length; i += 1) {
      if (!sents[i].figures.has(figure.norm)) continue;
      elsewhere ??= sourceId;
      // A table row or a short sentence leans on its neighbours for meaning.
      const context = new Set([...(sents[i - 1]?.words ?? []), ...sents[i].words, ...(sents[i + 1]?.words ?? [])]);
      const shared = overlap(replyWords, context);
      const score = shared + 0.5 * overlap(questionOnly, context);
      if (shared >= 1 && score >= MIN_SCORE && (!best || score > best.score)) {
        best = { sourceId, evidence: sents[i].text, score };
      }
    }
  }

  if (best) return { figure, status: 'traced', sourceId: best.sourceId, evidence: best.evidence };
  return {
    figure,
    status: 'not-found',
    note: elsewhere
      ? `The figure appears in ${elsewhere}, but not in a sentence about the same thing.`
      : 'No source retrieved for this reply carries the figure.',
  };
}

export interface FigureCheck {
  figures: FigureFinding[];
  hits: Hit[];
  cited: Citation[];
}

export function checkFigures(question: string, reply: string): FigureCheck {
  const hits = retrieve(`${question} ${reply}`);
  const cited = citedIds(reply);
  // A paragraph the accountant names is always searched, whatever retrieval thought of it.
  const candidates = [...new Set([...cited.filter((c) => c.known).map((c) => c.id), ...hits.map((h) => h.sourceId)])];
  const clientFigures = figureSet(question);

  const figures = extractFigures(reply).map((figure): FigureFinding => {
    // The watch list runs first: a client can bring an out-of-date number with them.
    const old = onWatchList(figure, question);
    if (old) {
      return {
        figure,
        status: 'superseded',
        sourceId: old.sourceId,
        note: `${old.what}: ${old.now} ${old.since}. ${figure.raw} is the earlier figure.`,
      };
    }
    if (clientFigures.has(figure.norm)) {
      return { figure, status: 'from-question', note: "The client's own figure, repeated back." };
    }
    return trace(figure, question, candidates);
  });

  return { figures, hits, cited };
}
