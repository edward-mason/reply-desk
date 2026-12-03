import { variants } from '../lib/cases';
import { checkFigures, citedIds } from '../lib/check';

const QUESTION = 'Our turnover is rising. When do we have to register for VAT?';
const status = (question: string, reply: string) => checkFigures(question, reply).figures.map((f) => [f.figure.raw, f.status]);

describe('the figure check, on the invented fixture corpus', () => {
  test('traces a figure to the sentence that carries it', () => {
    const { figures } = checkFigures(QUESTION, 'You must register once your taxable turnover for the last 12 months goes over £90,000.');
    const amount = figures.find((f) => f.figure.raw === '£90,000')!;
    expect(amount.status).toBe('traced');
    expect(amount.sourceId).toBe('GOV-VAT-REGISTER');
    expect(amount.evidence).toContain('£90,000');
  });

  test('flags a figure on the watch list and says what replaced it', () => {
    const { figures } = checkFigures(QUESTION, 'You must register once your taxable turnover goes over £85,000.');
    expect(figures[0].status).toBe('superseded');
    expect(figures[0].note).toContain('£90,000');
  });

  test('does not flag an old figure that is mentioned as history beside the new one', () => {
    expect(status(QUESTION, 'The registration threshold rose from £85,000 to £90,000.')).toEqual([
      ['£85,000', 'not-found'],
      ['£90,000', 'traced'],
    ]);
    // Neither is "superseded": the reply got the change right. £85,000 is simply absent from the fixture.
  });

  test('flags a deadline that no source carries', () => {
    expect(status(QUESTION, 'You must register within 90 days of the end of the month in which you went over the threshold.')).toEqual([
      ['90 days', 'not-found'],
    ]);
  });

  test("treats the client's own number as theirs, not as a rule", () => {
    const question = 'We took £84,000 last year. Do we need to register for VAT?';
    expect(status(question, 'At £84,000 you are under the threshold for now.')).toEqual([['£84,000', 'from-question']]);
  });

  test('the watch list still fires when the client supplied the stale figure', () => {
    const question = 'We work from home. Our old policy pays £4 a week. Is that still the tax-free amount?';
    expect(status(question, 'Yes, you can pay £4 a week towards household costs.')).toEqual([['£4', 'superseded']]);
  });

  test('cannot see a real figure attached to the wrong thing', () => {
    // 22 October is on the page, for PAYE Settlement Agreements. The reply uses it for Class 1A.
    const question = 'When is the Class 1A National Insurance on our P11D benefits due?';
    expect(status(question, 'Class 1A National Insurance is payable electronically by 22 October.')).toEqual([['22 October', 'traced']]);
    // This is the limit of the figure check, and the reason a model reading sits on top of it.
  });

  test("the figure's own unit is not counted as shared subject matter", () => {
    // The fixture has "12 months" in the VAT threshold sentence. A reply about something else
    // shares the word "months" with it and nothing more, so the figure is not traced there.
    const question = 'How long do we have to keep our payroll records?';
    expect(status(question, 'Keep them for 12 months.')).toEqual([['12 months', 'not-found']]);
  });

  test('a source that failed to ingest is never used', () => {
    const { hits } = checkFigures(QUESTION, 'A page that failed.');
    expect(hits.map((h) => h.sourceId)).not.toContain('GOV-BROKEN');
  });
});

describe('the subject rule', () => {
  test('whatever it flags when on is found with a note when off, and nothing else differs', () => {
    for (const v of variants()) {
      const off = checkFigures(v.question, v.reply).figures;
      const on = checkFigures(v.question, v.reply, { subjectRule: true }).figures;
      off.forEach((f, i) => {
        if (f.status === 'traced' && f.note) {
          expect(on[i].status).toBe('not-found');
          expect(on[i].sourceId).toBe(f.sourceId);
        } else {
          expect(on[i].status).toBe(f.status);
        }
      });
    }
  });
});

describe('citedIds', () => {
  test('finds manual paragraphs named in a reply and says whether each is in the corpus', () => {
    expect(citedIds('See EIM01476 and EIM99999 for the rule.')).toEqual([
      { id: 'EIM01476', known: true },
      { id: 'EIM99999', known: false },
    ]);
  });
});
