# Runbook: keeping Show Your Working right

**Owner:** whoever owns the quality of client replies. In this sample, Edward Mason. | **Frequency:** weekly, and on every tax change
**Last updated:** 2 December 2026 | **Last run:** never by anyone but its author

## Purpose

The tool is only as good as three things that go stale: the sources it reads, the watch list of figures that changed, and the test set. This runbook says how to keep each one current, how to run the evaluation, and what to do when a wrong reply gets past the check.

No second person has followed these steps yet. The first one who does should fix whatever they trip over.

## Prerequisites

- [ ] Write access to the repository.
- [ ] Access to the Vercel project, to read build logs and set environment variables.
- [ ] Node 22 if you want to run anything on your own machine.
- [ ] For procedures B and E: someone who can read an HMRC manual paragraph and say what it means. The tool cannot do that part.

## Procedures

### A. Every Monday: have the sources changed?

GOV.UK edits these pages without notice. The site was built from a copy taken on the build date shown in its footer.

#### Step 1: Ask the site to re-read its sources

```
Open /sources on the live site and press "Re-read the sources now".
```

The scheduled workflow `.github/workflows/sources.yml` does the same thing every Monday at 06:17 UTC and fails if anything changed. GitHub emails the repository owner when it fails. It needs the repository variable `PRODUCTION_URL` to be set.

**Expected result:** "All N sources still match the build."
**If it fails:** the page lists each source that changed, with the old and new dates. Go to step 2.

#### Step 2: Read what changed

```
Open each changed source on GOV.UK. Compare it with the copy at /sources/<ID>.
```

**Expected result:** you can say in one sentence what changed, or that the change was cosmetic.
**If it fails:** if you cannot tell what changed, ask an accountant. Do not rebuild until someone can.

#### Step 3: Update whatever leans on it

```
If a figure changed: follow procedure B.
If a rule changed: edit the reference replies in data/cases.json that cite the source (they are listed on the source's page).
```

#### Step 4: Rebuild

```
Push the change, or redeploy the latest commit from the Vercel dashboard.
```

**Expected result:** the footer shows today's date and step 1 passes.
**If it fails:** read the build log. Lines starting `[ingest] FAILED` name the source and the reason.

### B. A rate, threshold or deadline changes

This is the procedure that matters most. In 2026 the mileage rate, the dividend rates, the section 455 rate, the main pool writing down allowance, the EIS limits and the EMI limits all changed within a week of each other.

#### Step 1: Add the old figure to the watch list

```
Edit data/superseded.json. Add one entry:
  "was":      the old figure as people write it, for example "45p"
  "now":      the new figure, for example "55p"
  "since":    when it changed, written to follow the new figure in a sentence
  "what":     what the figure is, in a few words
  "context":  phrases, one of which must be in the reply's sentence for the entry to fire
  "topic":    optional phrases, one of which must be in the question or the sentence
  "sourceId": the source in data/sources.json that carries the new figure
```

**Expected result:** `npm test` passes. The test "every entry points at a source" checks the entry is well formed.
**If it fails:** `was` and `now` must each parse to exactly one figure. Write "92 days", not "92 days or so".

#### Step 2: Make the context tight enough

The same number can be current in one place and stale in another. £5,000 is the old Employment Allowance and the current secondary threshold. £30 million is the old EMI gross assets limit and the current EIS one.

```
Search data/cases.json and data/superseded.json for the old figure.
For each other use, check the new entry's context and topic would not fire on it.
```

**Expected result:** no reference reply raises a flag. The results page shows "Flags on replies that were right" unchanged.
**If it fails:** add a `topic`, or make the `context` phrase longer.

#### Step 3: Add a planted error for it

```
In data/cases.json, add a seed of type "stale-figure" to a case that uses the figure, or write a new case (procedure C).
```

**Expected result:** the results page shows the new seed as caught.

#### Step 4: Check the source carries the new figure

```
Open /sources/<sourceId> after the rebuild and find the new figure in the text.
```

**If it fails:** GOV.UK has not caught up. On 2 December 2026 the directors' loans guide still showed the old section 455 rate eight months after it changed. Point the entry at the HMRC manual paragraph instead, and add a `caveat` to the lagging page in data/sources.json.

### C. Add a case to the test set

#### Step 1: Write the question and the reference reply

```
Edit data/cases.json. Copy an existing case. Give it a new id.
Write the reply an accountant would send. Every figure in it should come from a page in data/sources.json.
List those pages under "sources".
```

Leave sums out of reference replies. A date or amount you worked out is not in any source and will be flagged.

#### Step 2: Plant the errors

```
Add seeds. Each has a "find" (text that occurs exactly once in the reply) and a "replace".
A "missed-risk" seed has an empty "replace". Every other kind replaces text.
```

**Expected result:** `npm test` passes. The tests check that each seed changes the reply in exactly one place.

#### Step 3: Get the reply read by an accountant

The tool traces figures. It cannot tell you the reply is right. Someone qualified has to.

### D. Run the model evaluation

#### Step 1: Check the model is on

```
Open the live site. The paragraph above the check form says whether the model is switched on.
```

**If it is off:** set `MODEL_ENABLED=1` and `AI_GATEWAY_API_KEY` in the Vercel project and redeploy.

#### Step 2: Run it

```
GitHub > Actions > "Evaluate the model" > Run workflow > paste the live URL.
```

or, on your own machine:

```
npm run eval -- --via https://<live site>
```

**Expected result:** 93 lines, one per reply, then "Wrote data/model-run.json". Allow ten to twenty minutes. At the gateway's listed price for the default model on 2 December 2026 ($2 per million input tokens, $10 per million output), a full run should cost about $2 to $3. That is an estimate from the size of the prompt, not a measured figure.
**If it fails:** "No model reading" means the deployment has no key or the key's budget is spent. Nothing is written when a run fails partway, so a half-finished run cannot be mistaken for a whole one.

#### Step 3: Publish

```
The workflow commits data/model-run.json. The next deployment shows the model columns on /results.
```

Do not edit `data/model-run.json` by hand and do not change the scoring rule in `lib/evaluate.ts` after seeing a run. If the rule is wrong, change it, say so in the commit, and run again.

### E. A wrong reply got past the check

#### Step 1: Stop the reply

```
If it has not been sent, hold it. If it has, tell the client's accountant now. The correction to the client comes first; the tool comes second.
```

#### Step 2: Reproduce it

```
Paste the question and the reply into the check on the live site. Remove anything that identifies the client first.
```

**Expected result:** the same result the accountant saw.

#### Step 3: Find out which kind of miss it was

| What the check showed | What happened | Fix |
| --- | --- | --- |
| The wrong figure marked "Found in source" | The number is real and belongs to something else | Add a case with this error as a seed (procedure C). It is a model-reading job; check the model column catches it. |
| The wrong figure marked "Client's own figure" | The client supplied a stale number and the reply repeated it | Add the old figure to the watch list (procedure B). |
| No figure at all in the wrong sentence | A wrong condition with no number | Add a case. Only the model reading or a colleague can catch these. |
| The right source was not in "Sources read" | Retrieval missed it | Add the source to data/sources.json, or improve its `use` line, which is searched. |
| The source itself was out of date | GOV.UK lagging | Procedure B, step 4. |

#### Step 4: Add it to the test set

Every miss becomes a seed. That is how the set stops being 30 invented questions and becomes yours.

### F. Cap, rotate or switch off the model key

```
Switch off:  set MODEL_ENABLED=0 in Vercel and redeploy. The figure check carries on.
Cap:         the key has a spending budget set in Vercel AI Gateway. That budget is the real limit.
Rotate:      create a new key in Vercel AI Gateway, replace AI_GATEWAY_API_KEY, redeploy, delete the old key.
```

The limit in `lib/ratelimit.ts` slows one visitor down. It is held in memory, so it is not a spending control.

## Verification

- [ ] The footer shows a build date within the last week.
- [ ] /sources shows no source as "Not read".
- [ ] /results shows no flags on reference replies that you cannot explain.
- [ ] `npm test` passes.
- [ ] `/api/scorecard` shows `falseAlarms` empty, or every entry in it is one you have read and can explain.
- [ ] Compare `seeded.figure` in `/api/scorecard` with the last row of the History table. A fall you did not expect means a source changed under a reference reply.

## Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Banner says the site is running on invented test passages | The build could not reach GOV.UK and was not on Vercel or CI | Rebuild on Vercel. |
| A source shows "Not read: HTTP 404" | GOV.UK moved or withdrew the page | Find the new path and update data/sources.json. |
| A source shows "guide has no part ..." | GOV.UK renamed a part of a multi-part guide | The error lists the current part names. Update `part`. |
| Every figure shows "Not found" | The corpus is empty or the fixture | Check the build log for `[ingest]` lines. |
| A reference reply raises a flag after a rebuild | The source changed | Procedure A. |
| The check form says "Too many checks" | Rate limit | Wait the number of seconds shown. |

## Rollback

Every deployment is a commit. To undo a change, redeploy the previous deployment from the Vercel dashboard, or revert the commit and push. Data changes (`data/*.json`) are plain files in git and revert the same way.

## Escalation

| Situation | Contact | Method |
| --- | --- | --- |
| A wrong reply reached a client | The client's accountant, then the head of accounting | Whatever is fastest. Not a ticket. |
| A source changed and you cannot tell what it means | A qualified accountant | Send the two versions side by side. |
| The model key is spending faster than expected | Whoever holds the Vercel account | Switch off first (procedure F), ask after. |

## History

| Date | Run by | Notes |
| --- | --- | --- |
| 2 December 2026 | Edward Mason, with Claude | First build. Found GOV.UK's directors' loans guide showing 33.75% where CTM61505 shows 35.75% for loans from 6 April 2026. Added a caveat to the source and an entry to the watch list. |
| 2 December 2026 | Edward Mason, with Claude | First build on real sources: 38 of 63 planted errors caught, 1 of 30 reference replies flagged. The flag was a fault in how tables were read. Fixed; see `docs/design.md`. |
| 2 December 2026 | Edward Mason, with Claude | Third build: 37 of 63 caught, 0 of 30 reference replies flagged. Subject rule trialled and left off because it flagged one right reply. |
