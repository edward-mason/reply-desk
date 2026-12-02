import type { Metadata } from 'next';
import { getCase, seedSpan, variants } from '@/lib/cases';
import { SEED_LABEL } from '@/lib/types';
import { Drill, type DrillItem } from './drill-client';

export const metadata: Metadata = { title: 'Drill' };

export default function DrillPage() {
  const items: DrillItem[] = variants().map((v) => ({
    id: v.id,
    title: v.title,
    question: v.question,
    reply: v.reply,
    planted: v.seed ? { span: seedSpan(getCase(v.caseId)!.reply, v.seed), kind: SEED_LABEL[v.seed.type], note: v.seed.note } : null,
  }));
  const planted = items.filter((i) => i.planted).length;

  return (
    <>
      <h1>Would you send it?</h1>
      <p className="lede">
        The same replies the tool is scored on, one at a time, with the marking hidden. {items.length - planted} are right. {planted} have one
        planted error.
      </p>
      <p>
        I built the test set to measure the tool. It turned out to be a fair ten-minute exercise for a person as well: a first-week drill for a
        graduate, or a screening task for an accountant you are thinking of hiring. Most of the planted errors are figures that were right last
        year.
      </p>
      <Drill items={items} />
    </>
  );
}
