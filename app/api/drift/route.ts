import { NextResponse } from 'next/server';
import { corpus, liveSources } from '@/lib/corpus';
import { pool, readSource } from '@/lib/govuk.mjs';
import { take } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 60;
export const dynamic = 'force-dynamic';

/**
 * Re-reads every source from GOV.UK and reports which ones no longer match
 * the text this build was made from. A changed source means any reference
 * reply or watch-list entry that leans on it needs reading again.
 */
export async function GET(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const limit = take(`drift:${ip}`, 2, 60_000);
  if (!limit.ok) {
    return NextResponse.json({ error: `This re-reads every source, so it is limited. Try again in ${limit.retryAfterSeconds} seconds.` }, { status: 429 });
  }

  const held = liveSources();
  const fresh = await pool(held, readSource, 8);
  const changed = [];
  const unreachable = [];
  for (let i = 0; i < held.length; i += 1) {
    if (!fresh[i].ok) unreachable.push({ id: held[i].id, error: fresh[i].error ?? 'unknown error' });
    else if (fresh[i].hash !== held[i].hash) changed.push({ id: held[i].id, title: held[i].title, was: held[i].updated, now: fresh[i].updated });
  }

  return NextResponse.json(
    { checkedAt: new Date().toISOString(), builtAt: corpus.generatedAt, read: held.length, changed, unreachable },
    { headers: { 'cache-control': 'no-store' } },
  );
}
