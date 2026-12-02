import rawCases from '../data/cases.json';
import type { CaseSpec, Seed, Variant } from './types';

/**
 * The evaluation set. Each case is a client question and a reference reply
 * checked by hand against the sources it lists. Each seed plants one error in
 * that reply, so every wrong reply differs from a right one in exactly one place.
 */
export const cases = rawCases as unknown as CaseSpec[];

export function getCase(id: string): CaseSpec | undefined {
  return cases.find((c) => c.id === id);
}

/** Where the seed's text sits in the reference reply. It must occur exactly once. */
export function seedPosition(reply: string, seed: Seed): number {
  const at = reply.indexOf(seed.find);
  if (at < 0) throw new Error(`seed ${seed.id}: text to replace not found in the reply`);
  if (reply.indexOf(seed.find, at + 1) >= 0) throw new Error(`seed ${seed.id}: text to replace occurs more than once`);
  return at;
}

export function applySeed(reply: string, seed: Seed): string {
  const at = seedPosition(reply, seed);
  return reply.slice(0, at) + seed.replace + reply.slice(at + seed.find.length);
}

/** The span of the planted text in the seeded reply. Empty when the seed deletes. */
export function seedSpan(reply: string, seed: Seed): [number, number] {
  const at = seedPosition(reply, seed);
  return [at, at + seed.replace.length];
}

let cached: Variant[] | null = null;

/** Every reply under test: each reference reply, then each of its seeded versions. */
export function variants(): Variant[] {
  cached ??= cases.flatMap((c) => {
    const base = { caseId: c.id, topic: c.topic, title: c.title, question: c.question };
    return [
      { ...base, id: c.id, reply: c.reply, seed: null },
      ...c.seeds.map((seed) => ({ ...base, id: `${c.id}-${seed.id}`, reply: applySeed(c.reply, seed), seed })),
    ];
  });
  return cached;
}

export function getVariant(id: string): Variant | undefined {
  return variants().find((v) => v.id === id);
}
