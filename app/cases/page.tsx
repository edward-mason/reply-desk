import type { Metadata } from 'next';
import Link from 'next/link';
import { cases } from '@/lib/cases';
import { modelRun, outcomes } from '@/lib/evaluate';
import { SEED_LABEL, TOPIC_LABEL, type Topic } from '@/lib/types';

export const metadata: Metadata = { title: 'Test set' };

const WORD = { caught: 'Caught', missed: 'Missed', clean: 'No flag', 'false-alarm': 'Flag raised', 'not-run': 'Not run' } as const;

export default function Cases() {
  const all = outcomes();
  const topics = [...new Set(cases.map((c) => c.topic))] as Topic[];

  return (
    <>
      <h1>The test set</h1>
      <p className="lede">
        Each question comes with a reference reply written from the sources it cites. Each planted error changes that reply in one place, so a wrong
        reply always differs from a right one by a single edit.
      </p>
      <p>
        The tags show what the figure check did with each reply{modelRun ? ', then what the model did' : ''}. The questions are mine, modelled on the
        subjects Novabook&rsquo;s own public guides cover. They are not real client messages.
      </p>

      {topics.map((topic) => (
        <section className="group" key={topic}>
          <h2 style={{ marginTop: 0 }}>{TOPIC_LABEL[topic]}</h2>
          {cases
            .filter((c) => c.topic === topic)
            .map((c) => (
              <div className="case" key={c.id}>
                <div>
                  <h3>{c.title}</h3>
                  <p className="small quiet">{c.question}</p>
                </div>
                <ul>
                  {all
                    .filter((o) => o.variant.caseId === c.id)
                    .map((o) => (
                      <li key={o.variant.id}>
                        <Link href={`/cases/${o.variant.id}`}>{o.variant.seed ? SEED_LABEL[o.variant.seed.type] : 'Reference reply'}</Link>
                        <span className={`tag tag--${o.figure}`}>{WORD[o.figure]}</span>
                        {modelRun && <span className={`tag tag--${o.model}`}>Model: {WORD[o.model].toLowerCase()}</span>}
                      </li>
                    ))}
                </ul>
              </div>
            ))}
        </section>
      ))}
    </>
  );
}
