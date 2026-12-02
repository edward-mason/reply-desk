import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getCase, variants } from '@/lib/cases';
import { getSource } from '@/lib/corpus';
import { getOutcome } from '@/lib/evaluate';
import { formatDate } from '@/lib/format';
import { SEED_LABEL, TOPIC_LABEL } from '@/lib/types';
import { ResultView } from '../../result-view';

export const dynamicParams = false;

export function generateStaticParams() {
  return variants().map((v) => ({ id: v.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: getOutcome(id)?.variant.title ?? 'Case' };
}

const FIGURE_VERDICT = {
  caught: 'The figure check flagged the planted error.',
  missed: 'The figure check did not flag the planted error.',
  clean: 'The figure check raised no flag, which is right: this is the reference reply.',
  'false-alarm': 'The figure check raised a flag on the reference reply.',
} as const;

const MODEL_VERDICT = {
  caught: 'The model contradicted the planted text and its quote was found in the source.',
  missed: 'The model did not contradict the planted text.',
  clean: 'The model contradicted nothing, which is right.',
  'false-alarm': 'The model contradicted something in the reference reply.',
  'not-run': 'The model has not been run on this reply.',
} as const;

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const outcome = getOutcome(id);
  if (!outcome) notFound();
  const { variant, result, span } = outcome;
  const spec = getCase(variant.caseId)!;
  const siblings = variants().filter((v) => v.caseId === variant.caseId);
  const order = variants();
  const at = order.findIndex((v) => v.id === variant.id);

  return (
    <>
      <p className="crumbs">
        <Link href="/cases">Test set</Link> / {TOPIC_LABEL[variant.topic]}
      </p>
      <h1>{variant.title}</h1>
      <p className="lede">{variant.seed ? `${SEED_LABEL[variant.seed.type]}, planted on purpose.` : 'The reference reply, with nothing planted.'}</p>

      <p className="row small" style={{ marginTop: '1rem' }}>
        {siblings.map((s) =>
          s.id === variant.id ? (
            <strong key={s.id}>{s.seed ? SEED_LABEL[s.seed.type] : 'Reference reply'}</strong>
          ) : (
            <Link key={s.id} href={`/cases/${s.id}`}>
              {s.seed ? SEED_LABEL[s.seed.type] : 'Reference reply'}
            </Link>
          ),
        )}
      </p>

      <ResultView question={variant.question} reply={variant.reply} result={result} planted={span} />

      {variant.seed && (
        <>
          <h2>What was changed</h2>
          <div className="pair">
            <div>
              <p className="small quiet">The reference reply said</p>
              <blockquote>{variant.seed.find.trim()}</blockquote>
            </div>
            <div>
              <p className="small quiet">This copy says</p>
              <blockquote>{variant.seed.replace.trim() || 'Nothing. The sentence was removed.'}</blockquote>
            </div>
          </div>
          <p>{variant.seed.note}</p>
        </>
      )}

      <h2>How it scored</h2>
      <p>
        <span className={`tag tag--${outcome.figure}`}>Figure check</span> {FIGURE_VERDICT[outcome.figure]} {outcome.why}
      </p>
      <p>
        <span className={`tag tag--${outcome.model}`}>Model</span> {MODEL_VERDICT[outcome.model]}
      </p>
      {!outcome.retrieved && (
        <p className="error">Retrieval did not surface any of the sources this case was written from. That is a fault in the search step.</p>
      )}

      {spec.colleague && (
        <div className="aside">
          <p>
            <strong>A colleague should look anyway.</strong> {spec.colleague}
          </p>
        </div>
      )}

      <h2>Where the reference reply comes from</h2>
      <ul>
        {spec.sources.map((sourceId) => {
          const source = getSource(sourceId);
          return (
            <li key={sourceId}>
              <Link href={`/sources/${sourceId}`}>{sourceId}</Link>
              {source?.ok ? `: ${source.title}, last changed ${formatDate(source.updated)}` : ': not ingested in this build'}
            </li>
          );
        })}
      </ul>
      {spec.guide && (
        <p>
          Novabook&rsquo;s own guide on the subject:{' '}
          <a href={spec.guide.url} rel="noreferrer">
            {spec.guide.title}
          </a>
          .
        </p>
      )}

      <p className="row" style={{ marginTop: '2.5rem' }}>
        {at > 0 && <Link href={`/cases/${order[at - 1].id}`}>Previous reply</Link>}
        {at < order.length - 1 && <Link href={`/cases/${order[at + 1].id}`}>Next reply</Link>}
      </p>
    </>
  );
}
