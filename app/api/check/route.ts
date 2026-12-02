import { NextResponse } from 'next/server';
import { z } from 'zod';
import { modelEnabled } from '@/lib/model';
import { runCheck } from '@/lib/pipeline';
import { take } from '@/lib/ratelimit';

export const runtime = 'nodejs';
export const maxDuration = 60;

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const bodySchema = z.object({
  question: z.string().trim().min(10).max(2000),
  reply: z.string().trim().min(20).max(6000),
});

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const paid = modelEnabled();

  // The figure check is free, so it gets a loose limit. A model reading costs money, so it gets a tight one.
  const perCaller = take(`check:${ip}`, paid ? 20 : 40, MINUTE);
  const everyone = paid ? take('check:all', 600, DAY) : { ok: true, retryAfterSeconds: 0 };
  if (!perCaller.ok || !everyone.ok) {
    const wait = Math.max(perCaller.retryAfterSeconds, everyone.retryAfterSeconds);
    return NextResponse.json({ error: `Too many checks just now. Try again in ${wait} seconds.` }, { status: 429, headers: { 'retry-after': String(wait) } });
  }

  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return NextResponse.json({ error: 'Send JSON with a question and a reply.' }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ error: 'The question needs at least 10 characters and the reply at least 20. Neither can be longer than a page.' }, { status: 400 });
  }

  const result = await runCheck(parsed.data.question, parsed.data.reply);
  return NextResponse.json(result, { headers: { 'cache-control': 'no-store' } });
}
