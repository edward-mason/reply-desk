# Show Your Working

A check for replies to clients' tax questions.

An accountant writes the reply. This picks out the figures in it. It looks for each one in HMRC's manuals and GOV.UK guidance and shows the sentence it found. What it cannot find, it hands to a person. It never writes to a client.

This is a work sample by Edward Mason for a Chief of Staff application at Novabook. It is not a Novabook product and it is not tax advice.

## Why it works this way

The Trustpilot reviews of Novabook that I read praise quick answers and name the accountant who gave them. The job this sample was made for is to raise clients per team member tenfold. Those two facts pull against each other. The obvious fix is to let a model write the replies, and as I read Stephen Wilks's posts on LinkedIn, that is what he warns against. In the same posts Novabook uses AI for three jobs (finding risks, getting a starting point, checking work for errors), and no AI answer is relied on until it has been checked against the HMRC manual or a colleague.

I could read those posts only as fragments in search results, because LinkedIn shows them to signed-in users. The design rests on that reading, and `docs/sources-audit.md` says so.

So the tool checks a reply and shows what it checked against. It does not write one.

| The job | What the tool does |
| --- | --- |
| Checking our work for errors | Traces each figure in a reply to a source sentence. Flags figures that changed recently. With the model on, reads every statement against the sources and must quote the words it relies on. |
| Finding risks we might have missed | With the model on, lists up to three things in the sources that bear on the question and that the reply leaves out. |
| Getting a starting point | Shows the paragraphs retrieved for the question, with the date GOV.UK last changed each one. |
| The rule | A figure counts as checked only when the same figure is in a source sentence about the same thing. A model verdict counts only when its quote is found, word for word, in the source it names. |

## What is in here

```
app/                 Next.js pages and the two API routes
  api/check          POST a question and a reply, get the check back
  api/drift          re-reads every source and lists the ones that changed since the build
lib/
  figures.ts         finds amounts, rates, time limits, dates and head counts
  retrieve.ts        BM25 search over the corpus
  check.ts           the figure check: watch list, client figures, tracing
  model.ts           the prompt, the schema and the call to Vercel AI Gateway
  pipeline.ts        runs a check and holds the model to its quotes
  cases.ts           the test set and its planted errors
  evaluate.ts        scores the check against the test set
  govuk.mjs          reads one page from the GOV.UK Content API
data/
  sources.json       the pages the check may rely on
  superseded.json    the watch list: figures that changed recently
  cases.json         30 questions, 30 reference replies, 63 planted errors
  model-run.json     the recorded model reading (empty until it is run)
scripts/
  ingest.mjs         builds data/corpus.json from GOV.UK before every build
  eval.ts            records a model reading of the whole test set
tests/               Jest tests, run on an invented fixture corpus
docs/design.md       the design note
RUNBOOK.md           how to keep it right after the day it ships
```

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm test
npm run typecheck
npm run build
```

`dev` and `build` first read every page in `data/sources.json` from GOV.UK. On a machine with no route to GOV.UK the script falls back to a handful of invented passages and the site says so in a banner. On Vercel and in CI there is no fallback: a missing source is listed in the build log and on the Sources page.

| Variable | What it does |
| --- | --- |
| `MODEL_ENABLED` | `1` switches the model reading on. Anything else leaves it off. |
| `AI_GATEWAY_API_KEY` | Vercel AI Gateway key. The model stays off unless this and `MODEL_ENABLED=1` are both set. |
| `MODEL_ID` | Any model on the gateway. Defaults to `anthropic/claude-sonnet-5.5`. |
| `CORPUS_OFFLINE` | `1` skips GOV.UK and uses the invented fixture corpus. |
| `NEXT_PUBLIC_AUTHOR` | Name shown in the footer. |

With no key, the site runs the figure check alone. That part uses no model and costs nothing.

## How a check runs

1. **Find the figures.** Patterns pick out amounts, rates, time limits, calendar dates and head counts, and reduce each to a standard form.
2. **Find the sources.** The question and reply are searched against the corpus with BM25.
3. **Check the watch list.** A figure that changed recently, used where the change applies, is flagged with the current figure. This runs first because a client can bring a stale number with them.
4. **Trace each figure.** The check looks for a source sentence with the same figure that shares words with the sentence in the reply.
5. **Ask a model to read the rest**, if it is switched on. It gives a verdict on each statement, lists risks the reply left out and says whether a colleague should look.
6. **Check the model.** Every verdict needs a quote, and the quote must be found word for word in the source the model names.
7. **Report** that every figure was found, or that the reply needs a look. With the model on, the report can also be to ask a colleague.

## The test set

`data/cases.json` holds 30 client questions on VAT, payroll, Corporation Tax, SEIS and EIS, EMI, Companies House and dividends. Each has a reference reply written from the sources it cites, and between one and four seeds. A seed swaps one piece of text for another, so every wrong reply differs from a right one by a single edit. There are five kinds: an out-of-date figure, a wrong figure, a wrong deadline, a wrong condition and a risk left out.

The questions are invented, modelled on the subjects Novabook's public guides cover. The reference replies were drafted by Claude from the cited sources. No qualified accountant has signed them off.

## Evaluation

The figure check is deterministic, so its score is worked out at build time from the sources that build read. Nothing on the results page is typed in.

The same numbers are served as data, so one build can be compared with the next without reading a page:

```bash
curl https://your-deployment.vercel.app/api/scorecard        # the results page
curl https://your-deployment.vercel.app/api/cases/ct-03-s1   # one test reply and what the check made of it
```

On 2 December 2026, on the 49 sources read that day, the figure check alone caught 37 of the 63 planted errors and flagged none of the 30 reference replies. `docs/design.md` says what changed between the first live build and that one, and which rule was tried and left off.

The model's score comes from a recorded run:

```bash
npm run eval -- --via https://your-deployment.vercel.app
```

That writes `data/model-run.json`. The scoring rule in `lib/evaluate.ts` was fixed before any run: a catch counts only when the model contradicts the planted text and its quote is found in the source.

## What it does not do

- It does not write to clients or rewrite replies.
- It does not know the client. It sees the question and the reply, not the file.
- A figure found in a source is not a reply that is right. A real number attached to the wrong condition passes the figure check. The results page lists every case where that happened.
- The watch list is kept by hand. See `RUNBOOK.md`.

## How it was made

Edward built this with Claude, Anthropic's AI model (Claude Fable 5.2, Max), in one session on 2 and 3 December 2026, from these instructions:

1. Here is the job advert. What unsolicited work sample would be worth sending?
2. Find a real problem by reading Novabook's site, reviews, job adverts and public filings, and look at the role as a whole.
3. Build it to a production standard. Say what you cannot reach. Brief me on the primary documents so I can explain every part. Check your sources are still live.

Edward decided where it is hosted, held back the model key until he understood what it would cost and do, chose to say plainly how it was made, and put his name on it. Claude changed the design partway through: its first proposal drafted replies for clients, and after reading what Stephen has written about AI in accounting it switched to checking replies that accountants write.

## Licence

The code is released under the MIT licence. Source text is Crown copyright and is reused under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).
