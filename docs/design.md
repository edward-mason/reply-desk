# Design note

**Question.** Can a small tool hold a firm to the rule "no AI answer is relied on until it has been checked against the HMRC manual or a colleague", and can it be shown, with numbers, where that tool stops being enough?

**Status.** Built, 2 and 3 December 2026. Edward approved the direction in conversation and asked for it to be built, so the section-by-section sign-off a design note would normally go through was skipped.

## Why this, for this role

The advert asks for someone who will raise clients per team member tenfold, learn the tax rules by doing the work, build things themselves with AI tools, exercise judgement on edge cases, and spot what will break. As I read Stephen Wilks's hiring post, his advice to applicants says the same in fewer words: get your hands dirty across accounting, engineering and hiring; be willing to learn the rules; be comfortable with things breaking.

Two public facts pull against each other. The Trustpilot reviews I read praise Novabook for quick answers from a named accountant. The role exists to multiply the number of clients each team member serves. Something has to give. As I read Stephen's posts, he has said what must not: he does not want AI writing answers to clients, because a right answer cannot be explained if nobody saw the steps behind it. I read those posts as fragments in search results, and `docs/sources-audit.md` says what rests on them.

That leaves checking. A reply written by a person and checked in seconds against the manual keeps the speed and the name on the reply.

## Options considered

Scored 1 to 5. "Fit" is fit to the role as advertised. "Evidence" is how much of the problem can be shown from public material. "Provable" is whether the result can be measured without Novabook's data.

| Option | Fit | Evidence | Provable | Why it lost or won |
| --- | --- | --- | --- | --- |
| Draft replies to client questions | 3 | 4 | 3 | The first idea. Dropped after reading Stephen's posts: it is the thing he warns against. |
| **Check replies an accountant has written** | 5 | 4 | 5 | Maps onto his three jobs and one rule. Errors can be planted and counted. |
| Chase clients for missing transaction answers | 3 | 2 | 2 | Novabook's product already asks these questions inside the transaction. |
| Companies House deadline monitor | 3 | 3 | 4 | Dull. Shows no judgement and no tax learning. |
| Tracker for switching from a previous accountant | 4 | 3 | 1 | A real bottleneck, but it cannot be tested from outside. |
| Capacity model or process redesign | 1 | 1 | 1 | The advert says it does not want strategy. |

## Method

Two layers, because they fail differently.

**The figure check** uses no model. It picks out every amount, rate, time limit, date and head count in the reply and looks for a source sentence that carries the same figure and shares words with the reply's sentence. A hand-kept watch list catches figures that changed recently. It costs nothing to run, and an accountant can see why it said what it said. It is blind to a real number attached to the wrong condition.

**The model reading** is given the question, the reply and the retrieved passages. It must give a verdict on each statement with a quote copied from the source. The quote is then searched for in the source text. A verdict without a findable quote is shown as not relied on. This is the rule applied to the model itself.

Search is BM25 over a corpus chosen by hand. With a few dozen pages and an exact vocabulary, keyword ranking is good enough, and a reviewer can see why a page was picked. Embeddings would be the next step at a few thousand pages, not before.

## Data

- **Sources.** 49 pages from HMRC's internal manuals and GOV.UK guidance, read through the GOV.UK Content API at build time. Open Government Licence v3.0.
- **Test set.** 30 invented client questions across seven subjects, each with a reference reply, and 63 planted errors of five kinds.
- **Watch list.** 25 figures that changed between April 2020 and April 2026.

No client data is used anywhere.

## How it is measured

For each planted error: did a flag land on the planted text? For each reference reply: was a flag raised that should not have been? The figure check's score is computed at build time. The model's score comes from one recorded run, scored by a rule written before the run.

Watch the count of planted errors that pass with every figure marked "found in source". Each one is false assurance, and the catch rate hides it.

### What the first three live builds changed

The first build that read the real sources caught 38 of the 63 planted errors and raised a flag on one of the 30 reference replies. I made three changes after reading that result. The test set is small and I have now adjusted the check against it, so the figures below describe these 30 questions and predict nothing about anyone else's.

1. **A fault in reading tables.** The one false flag was on the reply about late filing penalties. GOV.UK lays out its tables with a line break between cells, and the converter treated a line break in the HTML source as a line break in the text. Each cell landed on its own line, so "£375" sat alone with nothing to say what it measured. The converter now writes one line per row with every cell under its column heading. Result: 37 of 63, and no flag on any reference reply. The count fell by one because the earlier build had caught one planted error for the wrong reason. It flagged the whole sentence, planted figure included, only because it could not read the table.
2. **A figure's own unit is not evidence.** A VAT reply's "twelve months" was found on the R&D notification page, which also counts in months. The words inside the figure no longer count towards "about the same thing". I decided beforehand to keep this only if no reference reply gained a flag. None did. It also caught nothing new: 37 of 63 again. It stays because the rule is right. It did not move the score.
3. **A subject rule, tried and left off.** A £100 accounts penalty was found on the page about late P11Ds. A rule that flags a figure found only under a different subject would stop that. The test, again set first, was that it flag no reference reply. In the trial it caught one more planted error and flagged one reply that was right. It is off as a flag. A figure found only under another subject still counts as found, and a note beside it says where. The results page reports on every build what the rule would do.

   Then I read the one reference reply the rule had flagged, and the flag was fair. The reply gives the Annual Investment Allowance as £1 million. GOV.UK's page says the same, but it writes "AIA" throughout and shares too few words with the reply, so the only sentence the check accepted was about Social Investment Tax Relief. The reply was right and the evidence shown for it was wrong. I have kept the rule off because that was the test I set, and I would rather report this than move the test after seeing the result. The next change is to expand an abbreviation that a page defines, and then to run the trial again.

The first fault a real run found was in the plumbing. The second was a right figure passed on the wrong evidence, and no count on the results page would have shown it.

## The process, before and after

What the process looks like today is inferred from public material, not observed.

| Step | Today (inferred) | With the check |
| --- | --- | --- |
| Client asks a question | Accountant reads it | Same |
| Find the rule | From memory, a search, or a colleague | The retrieved paragraphs are on screen, dated |
| Write the reply | Accountant writes it | Same |
| Check the reply | Reread it; ask a colleague if unsure; sometimes run it through AI | Every figure traced or flagged in seconds; the colleague is asked only about what the tool could not back |
| Send | Accountant sends | Same |
| After a Budget | Each person updates their own memory | One person updates the watch list once |

The waste the check removes is the colleague's time spent confirming figures that a page already confirms, and the rework when a stale figure reaches a client. How large either is at Novabook is not known from outside. Measuring it is the first week's job: run the check silently over a month of sent replies and count the flags.

## Risks

- **False assurance.** A green mark is read as "right". The interface never says approved, and shows the sentence so that it gets read.
- **The watch list rots.** It is kept by hand. The runbook gives it an owner and a trigger.
- **Sources disagree.** Found on the first day: GOV.UK's directors' loans guide and CTM61505 gave different section 455 rates. The manual is preferred and the lagging page carries a caveat.
- **A small test set.** Thirty questions find holes. They do not support a percentage.
- **The reference replies are unreviewed.** They were drafted by a model from the cited sources. An accountant has to read them.

## Not in scope

Drafting replies. Client data and integrations. Advice on what a client should do. Any claim about how Novabook's team works today beyond what it has published.
