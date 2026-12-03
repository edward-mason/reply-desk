# What this was built from, and how each thing was read

Checked on 2 and 3 December 2026. A design is only as sound as the reading behind it, so this page says what was read at first hand and what was not.

## Read at first hand

| Source | How it was used |
| --- | --- |
| Novabook's [Chief of Staff role page](https://novabook.com/careers/chief-of-staff) | The target of ten times the clients per team member, and the expectation that systems are redesigned when they break. Every statement about the company in this repository comes from this page or from novabook.com. |
| Novabook's founder guides at start.novabook.com | To choose the subjects of the 30 test questions. Nothing is copied from them. Some test cases link to the guide on the same subject. |
| Trustpilot reviews of Novabook | Read, not counted. The README's remark about what clients praise is my reading of them. |
| 49 pages of HMRC manuals and GOV.UK guidance | Fetched from GOV.UK's Content API when the site is built. The site's Sources page lists each one, with the date GOV.UK last changed it and the text the check reads. |

## Read at second hand

Stephen Wilks's posts on LinkedIn are shown only to signed-in users. I read them as fragments in search results. Three things in this repository rest on that reading:

- that Novabook uses AI for three jobs: finding risks that were missed, getting a starting point, and checking work for errors;
- that no AI answer is relied on until it has been checked against the HMRC manual or a colleague;
- that he does not want replies to clients written by AI.

If the posts say something different, the "Three jobs and one rule" table on the home page is wrong and should be changed.

## Not used

Third-party job boards carry older copies of Novabook's adverts, some of them expired, with headcounts and client numbers that differ from the role page. None of them is a source for anything here.

## What the check of GOV.UK turned up

On 2 December 2026 the GOV.UK guide to directors' loans gave 33.75% as the rate of tax on an overdrawn loan. HMRC's manual, CTM61505, gives 35.75% for loans made on or after 6 April 2026. The tool is told to prefer the manual on this point, and the Sources page can re-read all 49 sources and name any that have changed since the build.

The GOV.UK page on penalties for filing accounts late was last changed in February 2017 and is still in force. An old date is not, by itself, a warning.

## How to repeat the check

1. Open the role page and confirm the role is still advertised.
2. For any statement about the company, find it on novabook.com. If it is not there, leave it out.
3. On the site's Sources page, press "Re-read the sources now".
