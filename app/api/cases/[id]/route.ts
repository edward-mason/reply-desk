import { NextResponse } from 'next/server';
import { variants } from '@/lib/cases';
import { getOutcome } from '@/lib/evaluate';

export const dynamic = 'force-static';
export const dynamicParams = false;

export function generateStaticParams() {
  return variants().map((v) => ({ id: v.id }));
}

/** One test reply and what the check made of it, as data. The page at /cases/[id] shows the same thing. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const o = getOutcome(id);
  if (!o) return NextResponse.json({ error: 'No such case.' }, { status: 404 });
  return NextResponse.json({
    id,
    title: o.variant.title,
    planted: o.variant.seed ? { type: o.variant.seed.type, note: o.variant.seed.note } : null,
    overall: o.result.overall,
    headline: o.result.headline,
    figureCheck: o.figure,
    model: o.model,
    figures: o.result.figures.map((f) => ({
      raw: f.figure.raw,
      status: f.status,
      source: f.sourceId ?? null,
      evidence: f.evidence ?? null,
      note: f.note ?? null,
      inPlantedText: Boolean(o.span && f.figure.start >= o.span[0] && f.figure.start < o.span[1]),
    })),
    passages: o.result.hits.map((h) => h.sourceId),
  });
}
