import { z } from 'zod';
import type { Hit, ModelOutput, Source } from './types';
import { getSource, formatDate } from './corpus';

/**
 * The model step. It reads the reply against the retrieved sources and returns
 * claims, risks and whether a colleague should look. It never writes to the
 * client and never rewrites the reply.
 *
 * It is off unless MODEL_ENABLED=1 and AI_GATEWAY_API_KEY are both set, so a
 * deployment cannot spend money by accident.
 */

const GATEWAY_URL = 'https://ai-gateway.vercel.sh/v1/chat/completions';
const TIMEOUT_MS = 45_000;
const MAX_SOURCES = 5;
const SOURCE_CHARS = 7000;

export const MODEL_ID = process.env.MODEL_ID ?? 'anthropic/claude-sonnet-5.5';

export function modelEnabled(): boolean {
  return process.env.MODEL_ENABLED === '1' && Boolean(process.env.AI_GATEWAY_API_KEY);
}

export const SYSTEM_PROMPT = `You check a reply that an accountant has drafted for a client. You are not the author. You do not rewrite the reply and you never address the client.

You work only from the source passages you are given. They come from HMRC manuals and GOV.UK guidance, and each carries the date GOV.UK last changed it. What you remember about tax is not evidence here.

Do three things.

1. Check the work. Take each statement in the reply that a client could act on: an amount, a rate, a deadline, a condition, who qualifies. Give it a verdict.
   - "supported": a source says the same thing.
   - "contradicted": a source says something different. Say what differs.
   - "not-in-sources": you cannot find it in the passages. This is the honest answer when in doubt.
   "supported" and "contradicted" each need a source id and a quote. Copy the quote from that source character for character, 25 words or fewer. If you cannot quote it, the verdict is "not-in-sources".

2. Find risks the reply missed. A risk is something in the sources that bears on this client's question and that the reply does not mention. Give at most three, each with a source id and a quote under the same rule. If there are none, return an empty list. Do not pad.

3. Say whether a colleague should look. Set colleague.needed to true when the answer turns on facts the question does not give, on judgement the sources do not settle, or when two sources disagree. Give the reason in one sentence.

Check conditions as carefully as figures. A correct number attached to the wrong date, the wrong kind of company or the wrong person is a contradiction.

Return JSON only.`;

const claimSchema = z.object({
  claim: z.string(),
  verdict: z.enum(['supported', 'contradicted', 'not-in-sources']),
  sourceId: z.string().nullable(),
  quote: z.string().nullable(),
  why: z.string(),
});

export const outputSchema = z.object({
  claims: z.array(claimSchema).max(20),
  risks: z.array(z.object({ risk: z.string(), sourceId: z.string().nullable(), quote: z.string().nullable() })).max(3),
  colleague: z.object({ needed: z.boolean(), reason: z.string() }),
});

const nullableString = { type: ['string', 'null'] };
const JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['claims', 'risks', 'colleague'],
  properties: {
    claims: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['claim', 'verdict', 'sourceId', 'quote', 'why'],
        properties: {
          claim: { type: 'string' },
          verdict: { type: 'string', enum: ['supported', 'contradicted', 'not-in-sources'] },
          sourceId: nullableString,
          quote: nullableString,
          why: { type: 'string' },
        },
      },
    },
    risks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['risk', 'sourceId', 'quote'],
        properties: { risk: { type: 'string' }, sourceId: nullableString, quote: nullableString },
      },
    },
    colleague: {
      type: 'object',
      additionalProperties: false,
      required: ['needed', 'reason'],
      properties: { needed: { type: 'boolean' }, reason: { type: 'string' } },
    },
  },
};

function excerpt(source: Source, passage: string): string {
  if (source.text.length <= SOURCE_CHARS) return source.text;
  const at = Math.max(0, source.text.indexOf(passage));
  const start = Math.max(0, Math.min(at - SOURCE_CHARS / 4, source.text.length - SOURCE_CHARS));
  return source.text.slice(start, start + SOURCE_CHARS);
}

export function buildPrompt(question: string, reply: string, hits: Hit[], citedIds: string[] = []): string {
  const ids = [...new Set([...citedIds, ...hits.map((h) => h.sourceId)])].slice(0, MAX_SOURCES);
  const blocks = ids.flatMap((id) => {
    const source = getSource(id);
    if (!source?.ok) return [];
    const passage = hits.find((h) => h.sourceId === id)?.passage ?? '';
    return [`[${source.id}] ${source.title} (last changed ${formatDate(source.updated)})\n${excerpt(source, passage)}`];
  });
  return `CLIENT'S QUESTION\n${question}\n\nACCOUNTANT'S DRAFT REPLY\n${reply}\n\nSOURCES\n${blocks.join('\n\n---\n\n')}`;
}

export type ModelRunner = (prompt: string) => Promise<ModelOutput>;

/** Calls the model through Vercel AI Gateway and validates what comes back. */
export const gatewayRunner: ModelRunner = async (prompt) => {
  const started = Date.now();
  const res = await fetch(GATEWAY_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.AI_GATEWAY_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL_ID,
      temperature: 0,
      max_tokens: 3000,
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: prompt },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'reply_check', strict: true, schema: JSON_SCHEMA } },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`model call failed with HTTP ${res.status}`);
  const body = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const content = body.choices?.[0]?.message?.content ?? '';
  // Some providers wrap JSON in prose or a code fence despite the schema.
  const json = content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1);
  const parsed = outputSchema.parse(JSON.parse(json));
  return { ...parsed, model: MODEL_ID, ms: Date.now() - started };
};
