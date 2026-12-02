/**
 * Records one model reading of the whole evaluation set in data/model-run.json.
 *
 *   npm run eval -- --via https://your-deployment.vercel.app
 *       Reads through a deployment that already holds the model key. This is
 *       the production path, so it tests exactly what a visitor gets.
 *
 *   MODEL_ENABLED=1 AI_GATEWAY_API_KEY=... npm run eval
 *       Calls the model directly. Needs a live corpus (run `npm run ingest` first).
 *
 * The file it writes is the only place the model's score comes from. The
 * results page reads it and scores it with the rule in lib/evaluate.ts.
 */
import { createHash } from 'node:crypto';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { variants } from '../lib/cases';
import { MODEL_ID, SYSTEM_PROMPT } from '../lib/model';
import type { CheckResult, ModelOutput, ModelRun } from '../lib/types';

const OUT = path.join(process.cwd(), 'data/model-run.json');
const PAUSE_MS = 3500;

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

async function viaDeployment(base: string, question: string, reply: string): Promise<CheckResult> {
  for (let attempt = 1; ; attempt += 1) {
    const res = await fetch(`${base.replace(/\/$/, '')}/api/check`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, reply }),
    });
    if (res.status === 429 && attempt <= 5) {
      const wait = Number(res.headers.get('retry-after') ?? '30');
      console.log(`  rate limited, waiting ${wait}s`);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${base}`);
    return (await res.json()) as CheckResult;
  }
}

async function main() {
  const via = arg('via');
  const all = variants();
  const results: Record<string, ModelOutput> = {};
  let corpusDate = '';
  let model = MODEL_ID;

  console.log(`Reading ${all.length} replies ${via ? `through ${via}` : 'directly'}.`);
  for (const [i, v] of all.entries()) {
    const result = via
      ? await viaDeployment(via, v.question, v.reply)
      : await (await import('../lib/pipeline')).runCheck(v.question, v.reply);
    if (!result.model) {
      throw new Error(`No model reading for ${v.id}: ${result.modelNote} Nothing was written.`);
    }
    results[v.id] = result.model;
    corpusDate = result.corpusDate;
    model = result.model.model;
    console.log(`${String(i + 1).padStart(3)}/${all.length} ${v.id.padEnd(12)} ${result.overall.padEnd(10)} ${(result.model.ms / 1000).toFixed(1)}s`);
    if (via) await new Promise((r) => setTimeout(r, PAUSE_MS));
  }

  const run: ModelRun = {
    generatedAt: new Date().toISOString(),
    model,
    corpusDate,
    promptHash: createHash('sha256').update(SYSTEM_PROMPT).digest('hex').slice(0, 12),
    results,
  };
  await writeFile(OUT, `${JSON.stringify({ run }, null, 1)}\n`);
  console.log(`Wrote ${OUT}. Rebuild the app to see the scores.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
