import sources from '../data/sources.json';
import watchList from '../data/superseded.json';
import { applySeed, cases, seedSpan, variants } from '../lib/cases';
import { extractFigures } from '../lib/figures';
import { outcomes, scorecard } from '../lib/evaluate';
import { reset, take } from '../lib/ratelimit';

const sourceIds = new Set(sources.map((s) => s.id));

describe('the evaluation set', () => {
  test('case and source ids are unique', () => {
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    expect(sourceIds.size).toBe(sources.length);
  });

  test('every case cites sources that are in the corpus list', () => {
    for (const c of cases) for (const id of c.sources) expect([c.id, id, sourceIds.has(id)]).toEqual([c.id, id, true]);
  });

  test('every seed changes the reference reply in exactly one place', () => {
    for (const c of cases) {
      for (const seed of c.seeds) {
        const seeded = applySeed(c.reply, seed);
        expect(seeded).not.toBe(c.reply);
        const [start, end] = seedSpan(c.reply, seed);
        expect(seeded.slice(start, end)).toBe(seed.replace);
        expect(seeded.slice(0, start) + seed.find + seeded.slice(end)).toBe(c.reply);
      }
    }
  });

  test('a "risk left out" seed deletes text and every other seed replaces it', () => {
    for (const c of cases) for (const seed of c.seeds) expect([c.id, seed.id, seed.replace === '']).toEqual([c.id, seed.id, seed.type === 'missed-risk']);
  });

  test('every seed explains itself', () => {
    for (const c of cases) for (const seed of c.seeds) expect(seed.note.length).toBeGreaterThan(20);
  });

  test('there is one reference reply per case and one variant per seed', () => {
    const seeds = cases.reduce((n, c) => n + c.seeds.length, 0);
    expect(variants()).toHaveLength(cases.length + seeds);
  });
});

describe('the watch list', () => {
  test('every entry points at a source in the corpus list and parses to figures', () => {
    for (const entry of watchList) {
      expect([entry.was, sourceIds.has(entry.sourceId)]).toEqual([entry.was, true]);
      expect([entry.was, extractFigures(entry.was).length]).toEqual([entry.was, 1]);
      expect([entry.now, extractFigures(entry.now).length]).toEqual([entry.now, 1]);
    }
  });
});

describe('scoring', () => {
  test('scores every variant and adds up', () => {
    const card = scorecard();
    expect(outcomes()).toHaveLength(variants().length);
    expect(card.byType.reduce((n, t) => n + t.total, 0)).toBe(card.seeded.total);
    expect(card.seeded.model).toBeNull();
  });
});

describe('rate limit', () => {
  beforeEach(reset);

  test('allows up to the limit, then refuses until the window ends', () => {
    expect(take('a', 2, 1000, 0).ok).toBe(true);
    expect(take('a', 2, 1000, 10).ok).toBe(true);
    const refused = take('a', 2, 1000, 20);
    expect(refused.ok).toBe(false);
    expect(refused.retryAfterSeconds).toBe(1);
    expect(take('a', 2, 1000, 1001).ok).toBe(true);
  });

  test('counts each caller separately', () => {
    expect(take('a', 1, 1000, 0).ok).toBe(true);
    expect(take('b', 1, 1000, 0).ok).toBe(true);
  });
});
