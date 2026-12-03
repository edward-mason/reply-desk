import Link from 'next/link';
import { getVariant } from '@/lib/cases';
import { getOutcome, modelRun, scorecard } from '@/lib/evaluate';
import { modelEnabled } from '@/lib/model';
import { CheckForm, type Example } from './check-form';
import { ResultView } from './result-view';

const EXAMPLES: Array<[id: string, label: string]> = [
  ['ct-03-s1', "A director's loan, quoted at last year's rate"],
  ['pay-04-s1', 'Mileage, at the rate from before April 2026'],
  ['emi-03-s1', "An EMI deadline that repeats the client's out-of-date figure"],
  ['pay-05-s2', 'A P11D reply with a real date on the wrong payment'],
  ['vat-01', 'A VAT registration reply with nothing wrong in it'],
];

export default function Home() {
  const card = scorecard();
  const shown = getOutcome('ct-03-s1');
  const examples: Example[] = EXAMPLES.flatMap(([id, label]) => {
    const v = getVariant(id);
    return v ? [{ id, label, question: v.question, reply: v.reply }] : [];
  });

  return (
    <>
      <h1>Every figure in a client reply should point at a sentence in the manual.</h1>
      <p className="lede">
        Show Your Working reads a reply an accountant has drafted for a client and picks out the amounts, rates, deadlines and head counts in it. It
        looks for each one in HMRC&rsquo;s manuals and GOV.UK guidance and shows the sentence it found. What it cannot find, it hands to a person.
      </p>

      {shown && (
        <>
          <h2>One reply, marked</h2>
          <p>
            A director borrowed from her company in June 2026. The reply below quotes 33.75% as the tax rate on the loan. That was right for loans
            made up to 5 April 2026. GOV.UK&rsquo;s own guide to directors&rsquo; loans still said 33.75% when it was read on 2 December 2026.
            HMRC&rsquo;s manual says 35.75%.
          </p>
          <ResultView question={shown.variant.question} reply={shown.variant.reply} result={shown.result} planted={shown.span} />
          <p className="small quiet">
            The dashed underline marks the text that was changed to plant the error. <Link href="/cases/ct-03-s1">See this case in full</Link>.
          </p>
        </>
      )}

      <h2 id="check">Check a reply of your own</h2>
      <p>
        Paste a client&rsquo;s question and the reply you would send. {modelEnabled() ? 'The figure check runs first, then a model reads the reply against the same sources.' : 'The model is switched off on this copy, so you will see the figure check alone.'}
      </p>
      <CheckForm examples={examples} modelOn={modelEnabled()} />

      <h2>Three jobs and one rule</h2>
      <p>
        As I read Stephen Wilks&rsquo;s posts on LinkedIn, Novabook uses AI for three jobs, with one rule over all of them: no AI answer is relied on until it
        has been checked against the HMRC manual or a colleague. I took that as the specification.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>The job</th>
              <th>What this does</th>
              <th>What stays with a person</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">Checking our work for errors</th>
              <td>
                Finds each figure in the reply and looks for it in a source sentence about the same thing. Flags figures that changed recently. With
                the model on, reads every statement against the sources and must quote the words it relies on.
              </td>
              <td>Reading the sentence beside each figure and deciding what to do about each flag.</td>
            </tr>
            <tr>
              <th scope="row">Finding risks we might have missed</th>
              <td>With the model on, lists up to three things in the sources that bear on the question and that the reply leaves out.</td>
              <td>Deciding whether the client needs to hear them.</td>
            </tr>
            <tr>
              <th scope="row">Getting a starting point</th>
              <td>Shows the paragraphs it retrieved for the question, with the date GOV.UK last changed each one.</td>
              <td>Writing the reply. This never writes to a client.</td>
            </tr>
            <tr>
              <th scope="row">The rule</th>
              <td>
                A figure counts as checked only when the same figure is in a source sentence about the same thing. A model verdict counts only when
                its quote is found, word for word, in the source it names.
              </td>
              <td>Everything else. Anything the tool cannot back is marked for a colleague.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>What it has been tested on</h2>
      <p>
        {card.cases} client questions with a reference reply each, and {card.seeded.total} copies of those replies with one planted error: an
        out-of-date figure, a wrong deadline, a wrong condition or a risk left out. The figure check alone catches {card.seeded.figure} of the{' '}
        {card.seeded.total}, and raises a flag on {card.reference.figureAlarms} of the {card.reference.total} replies that have nothing wrong with
        them. {modelRun ? `With the model reading added, ${card.seeded.either} are caught.` : 'The model reading has not been run yet.'}
      </p>
      <p>
        The misses matter more than the score. <Link href="/results">The results page lists every one, with the reason</Link>.
      </p>
    </>
  );
}
