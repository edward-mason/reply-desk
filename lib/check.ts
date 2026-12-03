import { TOPIC_LABEL, type Figure, type FigureFinding, type Hit, type Superseded, type Topic } from './types';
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

/** Where a reply's figures may be looked for, and which subjects the reply is about. */
interface Scope {
  candidates: string[];
  subjects: Set<Topic>;
  /** True when the subject rule is on: a match under another subject is then a flag, not a note. */
  enforce: boolean;
}

function trace(figure: Figure, question: string, scope: Scope): FigureFinding {
  // The words inside the figure itself prove nothing. "Six months" in a VAT reply and "12 months"
  // on a page about R&D both say "months", and that does not make them about the same thing.
  const own = new Set(words(figure.raw));
  const replyWords = new Set(words(figure.sentence).filter((w) => !own.has(w)));
  const questionOnly = new Set(words(question).filter((w) => !replyWords.has(w) && !own.has(w)));

  type Found = { sourceId: string; evidence: string; score: number };
  let best: Found | null = null;
  let offSubject: Found | null = null;
  let elsewhere: string | null = null;

  for (const sourceId of scope.candidates) {
    const topic = getSource(sourceId)?.topic;
    const onSubject = topic !== undefined && scope.subjects.has(topic);
    const sents = sourceSentences(sourceId);
    for (let i = 0; i < sents.length; i += 1) {
      if (!sents[i].figures.has(figure.norm)) continue;
      elsewhere ??= sourceId;
      // A table row or a short sentence leans on its neighbours for meaning.
      const context = new Set([...(sents[i - 1]?.words ?? []), ...sents[i].words, ...(sents[i + 1]?.words ?? [])]);
      const shared = overlap(replyWords, context);
      const score = shared + 0.5 * overlap(questionOnly, context);
      if (shared < 1 || score < MIN_SCORE) continue;
      const found = { sourceId, evidence: sents[i].text, score };
      if (onSubject) {
        if (!best || score > best.score) best = found;
      } else if (!offSubject || score > offSubject.score) offSubject = found;
    }
  }

  if (best) return { figure, status: 'traced', sourceId: best.sourceId, evidence: best.evidence };
  if (offSubject) {
    const where = `${offSubject.sourceId}, which is filed under ${TOPIC_LABEL[getSource(offSubject.sourceId)!.topic]}`;
    const found = { figure, sourceId: offSubject.sourceId, evidence: offSubject.evidence };
    if (scope.enforce) {
      return { ...found, status: 'not-found', note: `The only match is in ${where}. That is not what this reply is about, so check it is the same rule.` };
    }
    // With the rule off the figure still counts as found, and the reader is told where.
    return { ...found, status: 'traced', note: `Found only in ${where}. That is not what this reply looks to be about, so check it is the same rule.` };
  }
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

/**
 * The subject rule. A reply is taken to be about the subjects of its three best-matching
 * passages, plus the subject of any paragraph it cites. A match under one of those subjects
 * is always preferred. A figure found only under some other subject is a different matter:
 * a late-filing penalty for a P11D is not a late-filing penalty for accounts, even though
 * both pages say "penalty", "late" and "month".
 *
 * As a flag, the rule is off. On its first trial it caught one more planted error and
 * flagged one reference reply, and the test for switching it on, set beforehand, was that
 * it flag none. With the rule off, such a figure still counts as found, and a note beside
 * it says where. The results page reports what the rule would do on every build.
 */
const SUBJECT_PASSAGES = 3;
export const SUBJECT_RULE_DEFAULT = false;

export function checkFigures(question: string, reply: string, options: { subjectRule?: boolean } = {}): FigureCheck {
  const hits = retrieve(`${question} ${reply}`);
  const cited = citedIds(reply);
  const known = cited.filter((c) => c.known).map((c) => c.id);
  // A paragraph the accountant names is always searched, whatever retrieval thought of it.
  const candidates = [...new Set([...known, ...hits.map((h) => h.sourceId)])];
  const subjects = new Set([...known, ...hits.slice(0, SUBJECT_PASSAGES).map((h) => h.sourceId)].map((id) => getSource(id)!.topic));
  const scope: Scope = { candidates, subjects, enforce: options.subjectRule ?? SUBJECT_RULE_DEFAULT };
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
    return trace(figure, question, scope);
  });

  return { figures, hits, cited };
}
