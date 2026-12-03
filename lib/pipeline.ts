import type { CheckResult, FigureFinding, Hit, ModelOutput, Overall, SourceMeta } from './types';
import { corpus, getSource } from './corpus';
import { checkFigures } from './check';
import { buildPrompt, gatewayRunner, modelEnabled, type ModelRunner } from './model';
import { squash } from './text';

/**
 * Holds the model to the firm's rule: nothing it says counts unless the words
 * it quotes are really in the source it names. A verdict whose quote cannot be
 * found is kept, marked, and treated as unverified.
 */
export function verify(output: ModelOutput): ModelOutput {
  const found = (sourceId: string | null, quote: string | null): boolean => {
    if (!sourceId || !quote || quote.trim().length < 8) return false;
    const source = getSource(sourceId);
    return Boolean(source?.ok) && squash(source!.text).includes(squash(quote));
  };
  return {
    ...output,
    claims: output.claims.map((c) => (c.verdict === 'not-in-sources' ? c : { ...c, quoteFound: found(c.sourceId, c.quote) })),
    risks: output.risks.map((r) => ({ ...r, quoteFound: found(r.sourceId, r.quote) })),
  };
}

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function summarise(figures: FigureFinding[], model: ModelOutput | null): { overall: Overall; headline: string } {
  const changed = figures.filter((f) => f.status === 'superseded').length;
  const unfound = figures.filter((f) => f.status === 'not-found').length;
  const contradicted = model?.claims.filter((c) => c.verdict === 'contradicted' && c.quoteFound).length ?? 0;
  const unverified = model?.claims.filter((c) => c.verdict !== 'not-in-sources' && !c.quoteFound).length ?? 0;
  const uncovered = model?.claims.filter((c) => c.verdict === 'not-in-sources').length ?? 0;

  if (model?.colleague.needed) {
    return { overall: 'colleague', headline: `Ask a colleague before sending. ${model.colleague.reason}` };
  }
  if (changed + unfound + contradicted + unverified > 0) {
    const parts = [
      changed && `${plural(changed, 'figure has', 'figures have')} changed recently`,
      unfound && `${plural(unfound, 'figure was', 'figures were')} not found in a source`,
      contradicted && `${plural(contradicted, 'statement is', 'statements are')} contradicted by a source`,
      unverified && `${plural(unverified, 'model verdict has', 'model verdicts have')} no quote that could be found`,
    ].filter(Boolean);
    return { overall: 'attention', headline: `Needs a look before sending. ${parts.map((p) => `${p}.`).join(' ')}` };
  }
  if (!figures.some((f) => f.status === 'traced') && !model) {
    return { overall: 'nothing-to-check', headline: 'No rule figures in this reply, so the figure check has nothing to say about it.' };
  }
  const elsewhere = figures.filter((f) => f.status === 'traced' && f.note).length;
  const caveat =
    (elsewhere ? ` ${plural(elsewhere, 'of them was', 'of them were')} found only under another subject.` : '') +
    (uncovered ? ` ${plural(uncovered, 'statement was', 'statements were')} not covered by the sources.` : '');
  return {
    overall: 'traced',
    headline: `Every figure was found in a source.${caveat} Read the sentences below before relying on that.`,
  };
}

/** Gathers the details of every source a result mentions. */
export function sourcesFor(figures: FigureFinding[], hits: Hit[], model: ModelOutput | null): Record<string, SourceMeta> {
  const ids = [
    ...hits.map((h) => h.sourceId),
    ...figures.map((f) => f.sourceId),
    ...(model?.claims.map((c) => c.sourceId) ?? []),
    ...(model?.risks.map((r) => r.sourceId) ?? []),
  ];
  const out: Record<string, SourceMeta> = {};
  for (const id of ids) {
    const s = id ? getSource(id) : undefined;
    if (s?.ok) out[s.id] = { id: s.id, kind: s.kind, title: s.title, url: s.url, updated: s.updated, caveat: s.caveat };
  }
  return out;
}

export interface RunOptions {
  /** Inject a runner in tests. Pass null to force the figure check alone. */
  runner?: ModelRunner | null;
}

export async function runCheck(question: string, reply: string, options: RunOptions = {}): Promise<CheckResult> {
  const { figures, hits, cited } = checkFigures(question, reply);
  const runner = options.runner === undefined ? (modelEnabled() ? gatewayRunner : null) : options.runner;

  let model: ModelOutput | null = null;
  let modelNote = 'The model is switched off. This is the figure check alone.';
  if (runner) {
    try {
      const prompt = buildPrompt(question, reply, hits, cited.filter((c) => c.known).map((c) => c.id));
      model = verify(await runner(prompt));
      modelNote = `Read by ${model.model} in ${(model.ms / 1000).toFixed(1)}s. Every quote was checked against the source text.`;
    } catch (err) {
      // The figure check does not depend on the model, so a model failure degrades the result rather than losing it.
      modelNote = `The model did not answer (${err instanceof Error ? err.message : 'unknown error'}). This is the figure check alone.`;
    }
  }

  return { ...summarise(figures, model), figures, hits, cited, model, modelNote, corpusDate: corpus.generatedAt, sources: sourcesFor(figures, hits, model) };
}
