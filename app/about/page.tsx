import type { Metadata } from 'next';
import Link from 'next/link';
import { cases } from '@/lib/cases';
import { liveSources, superseded } from '@/lib/corpus';
import { AUTHOR } from '@/lib/format';
import { MODEL_ID } from '@/lib/model';

export const metadata: Metadata = { title: 'How it works' };

const REPO = process.env.NEXT_PUBLIC_REPO ?? 'https://github.com/edward-mason/reply-desk';

export default function About() {
  return (
    <>
      <h1>How it works, and how it was made</h1>
      <p className="lede">
        A reply goes in. The tool finds the figures, looks for each one in the sources, can ask a model to read the rest, and checks every quote
        the model gives. Nothing it produces is addressed to a client.
      </p>

      <h2>A check, step by step</h2>
      <ol className="steps">
        <li>
          <strong>Find the figures.</strong> Amounts, rates, time limits, calendar dates and head counts are picked out by pattern. Each is
          reduced to a standard form, so that £1m and £1,000,000 compare equal, as do nine months and 9 months.
        </li>
        <li>
          <strong>Find the sources.</strong> The question and the reply are searched against {liveSources().length} pages from HMRC&rsquo;s manuals
          and GOV.UK guidance. The search is plain keyword ranking, so anyone can see why a page was picked.
        </li>
        <li>
          <strong>Check the watch list.</strong> {superseded.length} figures that changed recently are kept on a list. If a reply uses the old one
          where the change applies, the check says so and gives the current one. This runs first, because a client can bring a stale number with
          them.
        </li>
        <li>
          <strong>Trace each figure.</strong> For every other figure the check looks for a source sentence that carries the same figure and shares
          words with the sentence in the reply. If it finds one it shows it. If not, the figure is marked not found.
        </li>
        <li>
          <strong>Ask a model to read the rest.</strong> When the model is switched on it gets the question, the reply and the retrieved passages.
          It gives a verdict on each statement, lists up to three risks the reply left out, and says whether a colleague should look. It may not
          rewrite the reply.
        </li>
        <li>
          <strong>Check the model.</strong> Every verdict must carry a quote. The quote is searched for, word for word, in the source the model
          names. A verdict whose quote cannot be found is shown as not relied on.
        </li>
        <li>
          <strong>Report.</strong> The result says that every figure was found, or that the reply needs a look. With the model on, it can also say: ask a
          colleague. It never says a reply is approved.
        </li>
      </ol>
      <p>
        The first four steps use no model and cost nothing to run. The model reading is configured for {MODEL_ID} through Vercel AI Gateway and is
        off unless a key is set.
      </p>

      <h2>What it will not do</h2>
      <ul>
        <li>
          <strong>Write to a client.</strong> As I read his posts, Stephen Wilks has written about a founder whose accountant answered him with a reply written entirely
          by AI, and has said that even when an AI answer is right you cannot see the steps behind it, so you cannot explain it to the client or to
          the tax office. So the accountant writes, and this shows the working.
        </li>
        <li>
          <strong>Decide.</strong> A figure found in a source is not a reply that is right. The check shows the sentence so that a person can read
          it.
        </li>
        <li>
          <strong>Know the client.</strong> It sees the question and the reply, not the client&rsquo;s file.
        </li>
        <li>
          <strong>Give tax advice.</strong> I am not a qualified accountant and neither is the tool.
        </li>
        <li>
          <strong>Read every number.</strong> Figures are picked out by pattern. A number written in a way the patterns do not cover, such as
          &ldquo;a quarter&rdquo; or &ldquo;half&rdquo;, is not checked, and nothing on the page says it was missed.
        </li>
      </ul>

      <h2>How it was made</h2>
      <p>
        I built this with Claude, Anthropic&rsquo;s AI model (Claude Fable 5.2, Max), in one session on 2 and 3 December 2026. I gave it these
        instructions, in this order.
      </p>
      <ol className="steps">
        <li>I pasted the job advert and asked what unsolicited work sample would be worth sending.</li>
        <li>
          I asked it to find a real problem by reading Novabook&rsquo;s site, reviews, job adverts and public filings, and to look at the role as a
          whole.
        </li>
        <li>
          I told it to build the result to a production standard, to tell me what it could not reach, to brief me on the primary documents so that
          I could explain every part, and to check that its sources were still live.
        </li>
      </ol>
      <p>
        The decisions along the way were mine: to host it on my own account, to hold back the model key until I understood what it would cost and
        do, to say plainly how it was made, and to put my name on it.
      </p>
      <p>
        Claude changed its own design partway through. Its first proposal drafted replies for clients. After reading what Stephen has written about
        AI in accounting, it switched to checking replies that accountants write. That is the version here.
      </p>
      <p>
        The {cases.length} reference replies were drafted by Claude from the sources they cite. No qualified accountant has signed them off.
        Finding where they are wrong is the first thing I would ask Novabook&rsquo;s team to do, and <Link href="/drill">the drill</Link> is a
        quick way to start.
      </p>

      <h2>The code and the sources</h2>
      <p>
        The code is at <a href={REPO}>{REPO.replace('https://', '')}</a>. It is TypeScript on Next.js, tested with Jest, and deployed on Vercel.
      </p>
      <p>
        Source text comes from GOV.UK and is Crown copyright, reused under the Open Government Licence v3.0. The test questions are invented.
        Novabook&rsquo;s own guides are linked from the cases they relate to and are not copied.
      </p>
      <p className="small quiet">{AUTHOR}, December 2026.</p>
    </>
  );
}
