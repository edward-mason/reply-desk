import type { Metadata } from 'next';
import Link from 'next/link';
import { superseded } from '@/lib/corpus';
import { MISS_LABEL, modelRun, outcomes, scorecard, subjectRuleTrial, type MissKind, type Tally } from '@/lib/evaluate';
import { formatDate } from '@/lib/format';
import { SEED_LABEL } from '@/lib/types';

export const metadata: Metadata = { title: 'Results' };

function Share({ n, of }: { n: number; of: number }) {
  return (
    <>
      <span className="bar-track" aria-hidden="true">
        <span className="bar" style={{ width: `${of ? (100 * n) / of : 0}%` }} />
      </span>
      {n} of {of}
    </>
  );
}

function Row({ label, tally, total }: { label: string; tally: Tally; total?: boolean }) {
  return (
    <tr className={total ? 'total' : undefined}>
      <th scope="row">{label}</th>
      <td className="num">{tally.total}</td>
      <td>
        <Share n={tally.figure} of={tally.total} />
      </td>
      {tally.model !== null && (
        <td>
          <Share n={tally.model} of={tally.total} />
        </td>
      )}
      {tally.either !== null && (
        <td>
          <Share n={tally.either} of={tally.total} />
        </td>
      )}
    </tr>
  );
}

export default function Results() {
  const card = scorecard();
  const all = outcomes();
  const missed = all.filter((o) => o.variant.seed && o.figure === 'missed');
  const stillMissed = missed.filter((o) => o.model !== 'caught');
  const alarms = all.filter((o) => !o.variant.seed && o.figure === 'false-alarm');
  const changedThisYear = superseded.filter((s) => s.since.includes('2026')).length;
  const kinds: MissKind[] = ['no-figure', 'wrong-thing', 'client-figure'];
  const byKind = kinds.map((kind) => ({ kind, n: missed.filter((o) => o.miss === kind).length })).filter((k) => k.n > 0);
  const trial = subjectRuleTrial();
  const titleOf = (id: string) => all.find((o) => o.variant.id === id)?.variant.title ?? id;

  return (
    <>
      <h1>What it catches and what it misses</h1>
      <p className="lede">
        {card.cases} client questions, each with a reference reply. {card.seeded.total} copies of those replies, each with one planted error. When
        a wrong reply goes in, does a flag come out?
      </p>
      <p>
        Every number on this page is worked out from the sources this build read from GOV.UK. None is typed in.{' '}
        {modelRun
          ? `The model column comes from a recorded run by ${modelRun.model} on ${formatDate(modelRun.generatedAt)}.`
          : 'The model reading has not been run yet, so the table shows the figure check alone. The scoring rule for the model is already fixed in the code, so its result cannot be shaped after the fact.'}
      </p>

      <div className="table-scroll">
        <table>
          <caption>Planted errors caught, by kind of error</caption>
          <thead>
            <tr>
              <th>Kind of error</th>
              <th className="num">Planted</th>
              <th>Figure check</th>
              {modelRun && <th>Model reading</th>}
              {modelRun && <th>Either</th>}
            </tr>
          </thead>
          <tbody>
            {card.byType.map((t) => (
              <Row key={t.type} label={SEED_LABEL[t.type]} tally={t} />
            ))}
            <Row label="All planted errors" tally={card.seeded} total />
          </tbody>
        </table>
      </div>

      <h2>Flags on the reference replies</h2>
      <p>
        The figure check raised a flag on {card.reference.figureAlarms} of the {card.reference.total} reference replies.
        {modelRun ? ` The model contradicted something in ${card.reference.modelAlarms}.` : ''} A check that cries wolf gets switched off, so I
        watch this number as closely as the one above. The reference replies were written from the sources and no accountant has marked them, so
        &ldquo;no flag&rdquo; means the check agrees with my reading of the sources and nothing more.
      </p>
      {alarms.length > 0 && (
        <ul>
          {alarms.map((o) => (
            <li key={o.variant.id}>
              <Link href={`/cases/${o.variant.id}`}>{o.variant.title}</Link>. {o.why}
            </li>
          ))}
        </ul>
      )}
      <p>
        Retrieval found at least one of the sources each reply was written from in {card.retrieval.hit} of {card.retrieval.total} cases.
      </p>

      <h2>Where the figure check is blind</h2>
      <p>
        It missed {missed.length} planted errors, and there are only so many ways for that to happen. Each one says something about what a
        number can and cannot prove.
      </p>
      <dl className="facts">
        {byKind.map((k) => (
          <div key={k.kind} style={{ display: 'contents' }}>
            <dt>{MISS_LABEL[k.kind]}</dt>
            <dd>
              {k.n} of {missed.length}
            </dd>
          </div>
        ))}
      </dl>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Reply</th>
              <th>Kind of error</th>
              <th>Why it got through</th>
              {modelRun && <th>Model</th>}
            </tr>
          </thead>
          <tbody>
            {missed.map((o) => (
              <tr key={o.variant.id}>
                <td>
                  <Link href={`/cases/${o.variant.id}`}>{o.variant.title}</Link>
                </td>
                <td>{SEED_LABEL[o.variant.seed!.type]}</td>
                <td>{o.why}</td>
                {modelRun && (
                  <td>
                    <span className={`tag tag--${o.model}`}>{o.model === 'caught' ? 'Caught' : 'Missed'}</span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modelRun && (
        <p>
          After the model reading, {stillMissed.length} planted errors still got through. Those are the ones a colleague has to catch.
        </p>
      )}

      {trial.rule === 'on' && (
        <>
          <h2>A rule that is waiting</h2>
          <p>
            Some of those misses are figures found on a page about a different subject. A late-filing penalty for accounts was matched to the
            page on late P11Ds, because both say &ldquo;penalty&rdquo;, &ldquo;late&rdquo; and &ldquo;month&rdquo;. A subject rule would turn
            each of those into a flag. The rule is written, and it runs on every build without being switched on. Until it is, a figure found
            only under another subject still counts as found, and a note beside it says where.
          </p>
          <p>
            On this build the rule would catch {trial.newlyCaught.length} more planted {trial.newlyCaught.length === 1 ? 'error' : 'errors'}
            {trial.newlyMissed.length > 0 ? `, lose ${trial.newlyMissed.length} it catches now,` : ''} and put a flag on{' '}
            {trial.referenceFlags.length} of the {card.reference.total} reference replies
            {trial.referenceFlags.length > 0 && (
              <>
                {' '}
                (
                {trial.referenceFlags.map((id, i) => (
                  <span key={id}>
                    {i > 0 && ', '}
                    <Link href={`/cases/${id}`}>{titleOf(id)}</Link>
                  </span>
                ))}
                )
              </>
            )}
            . I set the test before the first trial: the rule goes live when it flags no reference reply, and not before.
          </p>
          {trial.referenceFlags.length === 1 && trial.referenceFlags[0] === 'ct-05' && (
            <p>
              Then I read the one flag, and it was fair. The reply gives the Annual Investment Allowance as £1 million. GOV.UK&rsquo;s page on
              the allowance says so too, but it calls the allowance &ldquo;AIA&rdquo; throughout and shares too few words with the reply to
              count. The only sentence the check accepted was about Social Investment Tax Relief. So the reference reply was right, the
              evidence shown for it was wrong, and the rule noticed. The rule stays off as a flag because that was the test, and I would
              rather report this than move the test after seeing the result. The next change is to teach the check that &ldquo;AIA&rdquo;
              on that page means the three words it stands for, and then to run the trial again.
            </p>
          )}
        </>
      )}

      <h2>What will break, and when</h2>
      <ol className="steps">
        <li>
          <strong>The next Budget.</strong> {changedThisYear} of the {superseded.length} figures on the watch list changed in 2026. The list is kept
          by hand. Whoever owns it has to update it the week a change takes effect, not the week a client complains.
        </li>
        <li>
          <strong>GOV.UK lagging the manual.</strong> On 2 December 2026 the directors&rsquo; loans guide still gave last year&rsquo;s section 455
          rate while the manual gave this year&rsquo;s. A check that trusted that page would pass a wrong reply. This one prefers the manual, and
          the <Link href="/sources">sources page</Link> can re-read every source and list the ones that have changed since the build.
        </li>
        <li>
          <strong>Real numbers on the wrong thing.</strong> Most of the misses above are figures that exist in the sources and are attached to the
          wrong condition. A figure check cannot see that. It is the job the model reading is there for, and the reason its quotes are checked.
        </li>
        <li>
          <strong>Sums.</strong> A reply that works out a date or a tax bill contains numbers no source holds. They are flagged, which is right,
          but a team will learn to ignore a flag that is always there. The reference replies avoid sums for that reason; real replies will not.
        </li>
        <li>
          <strong>The client&rsquo;s file.</strong> The check sees the question and the reply. It cannot tell that the year end in the reply is
          not this client&rsquo;s year end.
        </li>
        <li>
          <strong>The size of the set.</strong> {card.cases} questions are enough to find the holes and too few to trust a percentage. The first
          job with real data is to replace my questions with a few hundred of yours.
        </li>
      </ol>
    </>
  );
}
