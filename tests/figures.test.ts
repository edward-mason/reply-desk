import { extractFigures, figureSet } from '../lib/figures';
import { sentences, squash, stem, words } from '../lib/text';

const norms = (text: string) => extractFigures(text).map((f) => f.norm);

describe('extractFigures', () => {
  test('treats different spellings of the same amount as equal', () => {
    expect(norms('£1m')).toEqual(norms('£1 million'));
    expect(norms('£1,000,000')).toEqual(norms('£1 million'));
    expect(norms('£1.35 million')).toEqual(['gbp:1350000']);
    expect(norms('£250k')).toEqual(['gbp:250000']);
    expect(norms('£123.25 a week')).toEqual(['gbp:123.25']);
  });

  test('reads pence, percentages and both spellings of per cent', () => {
    expect(norms('55p a mile')).toEqual(['gbp:0.55']);
    expect(norms('25%')).toEqual(norms('25 per cent'));
    expect(norms('a rate of 33.75% applies')).toEqual(['pct:33.75']);
  });

  test('reads time limits written as words, digits or with a hyphen', () => {
    expect(norms('nine months')).toEqual(norms('9 months'));
    expect(norms('a 12-month period')).toEqual(['dur:12:month']);
    expect(norms('9 months and 1 day')).toEqual(['dur:9:month', 'dur:1:day']);
    expect(norms('within a month')).toEqual(norms('within one month'));
    expect(norms('at least 25 hours a week')).toEqual(['dur:25:hour']);
  });

  test('reads calendar dates without mistaking the year for a figure', () => {
    expect(norms('by 6 July 2027')).toEqual(['date:6-7']);
    expect(norms('from 6 April 2026 to 5 April 2027')).toEqual(['date:6-4', 'date:5-4']);
    expect(norms('In 2026 the employees were told')).toEqual([]);
  });

  test('reads head counts and mileage bands even when words sit between number and noun', () => {
    expect(norms('fewer than 250 full-time equivalent employees')).toEqual(['cnt:250:employees']);
    expect(norms('fewer than 500 or 250 employees')).toEqual(['cnt:500:employees', 'cnt:250:employees']);
    expect(norms('the first 10,000 business miles')).toEqual(['cnt:10000:miles']);
    expect(norms('£100 per 50 employees')).toEqual(['gbp:100', 'cnt:50:employees']);
  });

  test('does not read one figure twice', () => {
    expect(norms('£1.35 million or less')).toHaveLength(1);
    expect(norms('6 April')).toHaveLength(1);
  });

  test('records the sentence each figure sits in', () => {
    const [first, second] = extractFigures('The threshold is £90,000. You have 30 days to register.');
    expect(first.sentence).toBe('The threshold is £90,000.');
    expect(second.sentence).toBe('You have 30 days to register.');
  });

  test('figureSet gives the canonical forms for membership tests', () => {
    expect(figureSet('£6 a week or £26 a month')).toEqual(new Set(['gbp:6', 'gbp:26']));
  });
});

describe('text helpers', () => {
  test('sentences leave decimals and abbreviations alone', () => {
    expect(sentences('The rate is 33.75% e.g. for loans. It changed.').map((s) => s.text)).toEqual([
      'The rate is 33.75% e.g. for loans.',
      'It changed.',
    ]);
  });

  test('stem brings related word forms together', () => {
    expect(stem('registered')).toBe(stem('registering'));
    expect(stem('trading')).toBe(stem('trade'));
    expect(stem('companies')).toBe(stem('company'));
  });

  test('words drop stop words and bare numbers', () => {
    expect(words('You must register within 30 days of the end of the month')).toEqual(['register', 'day', 'end', 'month']);
  });

  test('squash flattens quotes, dashes, case and spacing', () => {
    expect(squash('The  “Longstop” date – six months')).toBe('the "longstop" date - six months');
  });
});
