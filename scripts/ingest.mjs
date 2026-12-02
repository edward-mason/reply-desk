#!/usr/bin/env node
/**
 * Builds data/corpus.json from GOV.UK. Runs before `next dev` and `next build`.
 *
 * Every entry in data/sources.json is fetched and stored with the date GOV.UK
 * last changed it. The check reads nothing else, so a source that is missing
 * here is a source no figure can be traced to. Failures are listed in the
 * build log and shown on the Sources page; they are never papered over.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool, readSource } from '../lib/govuk.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCES = path.join(root, 'data/sources.json');
const FIXTURE = path.join(root, 'data/fixtures/corpus.sample.json');
const OUT = path.join(root, 'data/corpus.json');
const ON_VERCEL = Boolean(process.env.VERCEL) || Boolean(process.env.CI);

async function useFixture(reason) {
  const fixture = JSON.parse(await readFile(FIXTURE, 'utf8'));
  await writeFile(OUT, JSON.stringify({ ...fixture, generatedAt: new Date().toISOString(), mode: 'fixture' }, null, 1));
  console.log(`[ingest] ${reason}. Wrote the invented test corpus (${fixture.sources.length} sources), not GOV.UK text.`);
}

async function main() {
  const specs = JSON.parse(await readFile(SOURCES, 'utf8'));
  const seen = new Set();
  for (const s of specs) {
    if (seen.has(s.id)) throw new Error(`duplicate source id ${s.id}`);
    seen.add(s.id);
  }
  await mkdir(path.dirname(OUT), { recursive: true });

  if (process.env.CORPUS_OFFLINE === '1') return useFixture('CORPUS_OFFLINE=1');

  // One probe first, so a machine with no route to GOV.UK falls back in seconds.
  const probe = await readSource(specs[0]);
  const unreachable = !probe.ok && !/HTTP 4\d\d|redirect|withdrawn|part|short/.test(probe.error ?? '');
  if (unreachable && !ON_VERCEL) return useFixture(`GOV.UK unreachable (${probe.error})`);

  const sources = [probe, ...(await pool(specs.slice(1), readSource))];
  const failed = sources.filter((s) => !s.ok);
  await writeFile(OUT, JSON.stringify({ generatedAt: new Date().toISOString(), mode: 'live', sources }, null, 1));

  console.log(`[ingest] ${sources.length - failed.length}/${sources.length} sources fetched from GOV.UK`);
  for (const s of failed) console.log(`[ingest] FAILED ${s.id} ${s.path}${s.part ? `/${s.part}` : ''} :: ${s.error}`);
  if (failed.length > sources.length / 2) {
    console.error('[ingest] more than half of the sources failed; refusing to build on an empty corpus');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('[ingest] fatal:', err);
  process.exit(1);
});
