import { NextResponse } from 'next/server';
import { corpus, liveSources } from '@/lib/corpus';
import { modelRun, outcomes, scorecard, subjectRuleTrial } from '@/lib/evaluate';

export const dynamic = 'force-static';

/**
 * The results page as data: the same numbers, worked out from the same build.
 * It exists so that a script, or a person with curl, can compare one build with
 * the next without reading HTML.
 */
export function GET() {
  const all = outcomes();
  return NextResponse.json({
    corpus: { readAt: corpus.generatedAt, mode: corpus.mode, sources: liveSources().length },
    model: modelRun ? { id: modelRun.model, ranAt: modelRun.generatedAt } : null,
    ...scorecard(),
    subjectRuleTrial: subjectRuleTrial(),
    falseAlarms: all
      .filter((o) => !o.variant.seed && o.figure === 'false-alarm')
      .map((o) => ({
        id: o.variant.id,
        flagged: o.result.figures.filter((f) => f.status === 'superseded' || f.status === 'not-found').map((f) => `${f.figure.raw} (${f.status})`),
      })),
    missed: all
      .filter((o) => o.variant.seed && o.figure === 'missed')
      .map((o) => {
        const traced = o.result.figures.find((f) => o.span && f.figure.start >= o.span[0] && f.figure.start < o.span[1] && f.status === 'traced');
        return { id: o.variant.id, type: o.variant.seed!.type, miss: o.miss, in: traced?.sourceId, model: o.model };
      }),
  });
}
