import type { ModelOutput } from '../lib/types';
import { runCheck, summarise, verify } from '../lib/pipeline';
import { buildPrompt, outputSchema, SYSTEM_PROMPT } from '../lib/model';
import { checkFigures } from '../lib/check';

const QUESTION = 'I borrowed money from my company in June 2026. What is the section 455 rate?';
const REPLY = 'The rate is 35.75% because the loan was made after 6 April 2026.';

const output = (claims: ModelOutput['claims'], extra: Partial<ModelOutput> = {}): ModelOutput => ({
  claims,
  risks: [],
  colleague: { needed: false, reason: '' },
  model: 'test/model',
  ms: 1200,
  ...extra,
});

describe('verify', () => {
  test('accepts a quote that is really in the cited source', () => {
    const checked = verify(
      output([{ claim: 'The rate is 35.75%', verdict: 'supported', sourceId: 'CTM61505', quote: 'The rate is 35.75% for loans made from 6 April 2026.', why: 'Same figure.' }]),
    );
    expect(checked.claims[0].quoteFound).toBe(true);
  });

  test('rejects an invented quote, a missing source and a quote too short to mean anything', () => {
    const checked = verify(
      output([
        { claim: 'a', verdict: 'supported', sourceId: 'CTM61505', quote: 'The rate has always been 40% for every loan.', why: '' },
        { claim: 'b', verdict: 'contradicted', sourceId: 'CTM00000', quote: 'The rate is 35.75% for loans made from 6 April 2026.', why: '' },
        { claim: 'c', verdict: 'supported', sourceId: 'CTM61505', quote: 'rate', why: '' },
      ]),
    );
    expect(checked.claims.map((c) => c.quoteFound)).toEqual([false, false, false]);
  });

  test('leaves "not-in-sources" alone: it claims nothing that needs a quote', () => {
    const checked = verify(output([{ claim: 'x', verdict: 'not-in-sources', sourceId: null, quote: null, why: '' }]));
    expect(checked.claims[0].quoteFound).toBeUndefined();
  });
});

describe('summarise', () => {
  const figures = () => checkFigures(QUESTION, REPLY).figures;

  test('a verdict the model cannot back with a real quote needs a look', () => {
    const model = verify(output([{ claim: 'x', verdict: 'supported', sourceId: 'CTM61505', quote: 'words that are not in the source at all', why: '' }]));
    expect(summarise(figures(), model).overall).toBe('attention');
  });

  test('a real contradiction needs a look', () => {
    const model = verify(
      output([{ claim: 'x', verdict: 'contradicted', sourceId: 'CTM61505', quote: 'The rate is 35.75% for loans made from 6 April 2026.', why: 'Reply says 33.75%.' }]),
    );
    expect(summarise(figures(), model).headline).toContain('contradicted');
  });

  test('a colleague is asked for whenever the model says the answer turns on judgement', () => {
    const model = verify(output([], { colleague: { needed: true, reason: 'The answer depends on when the loan was made.' } }));
    expect(summarise(figures(), model).overall).toBe('colleague');
  });

  test('says there is nothing to check when the reply has no rule figures and no model reading', () => {
    expect(summarise([], null).overall).toBe('nothing-to-check');
  });
});

describe('runCheck', () => {
  test('runs the figure check alone when the model is off', async () => {
    const result = await runCheck(QUESTION, REPLY, { runner: null });
    expect(result.model).toBeNull();
    expect(result.modelNote).toContain('switched off');
    expect(result.overall).toBe('traced');
    expect(result.sources.CTM61505.url).toContain('ctm61505');
  });

  test('keeps the figure check when the model fails', async () => {
    const result = await runCheck(QUESTION, REPLY, { runner: async () => { throw new Error('model call failed with HTTP 500'); } });
    expect(result.model).toBeNull();
    expect(result.modelNote).toContain('HTTP 500');
    expect(result.figures.length).toBeGreaterThan(0);
  });

  test('checks every quote the model returns', async () => {
    const result = await runCheck(QUESTION, REPLY, {
      runner: async () => output([{ claim: 'x', verdict: 'supported', sourceId: 'CTM61505', quote: 'This sentence was made up.', why: '' }]),
    });
    expect(result.model?.claims[0].quoteFound).toBe(false);
    expect(result.overall).toBe('attention');
  });
});

describe('the prompt', () => {
  test('gives the model the question, the reply and dated sources, and nothing else', () => {
    const { hits } = checkFigures(QUESTION, REPLY);
    const prompt = buildPrompt(QUESTION, REPLY, hits);
    expect(prompt).toContain("CLIENT'S QUESTION");
    expect(prompt).toContain('[CTM61505]');
    expect(prompt).toContain('last changed 24 August 2026');
  });

  test('tells the model it is not the author and must quote', () => {
    expect(SYSTEM_PROMPT).toContain('You are not the author');
    expect(SYSTEM_PROMPT).toContain('character for character');
  });

  test('rejects model output that does not fit the schema', () => {
    expect(outputSchema.safeParse({ claims: [{ claim: 'x', verdict: 'maybe' }], risks: [], colleague: { needed: false, reason: '' } }).success).toBe(false);
  });
});
