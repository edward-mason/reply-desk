import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { cases } from '@/lib/cases';
import { corpus, getSource } from '@/lib/corpus';
import { formatDate } from '@/lib/format';
import { TOPIC_LABEL } from '@/lib/types';

export const dynamicParams = false;

export function generateStaticParams() {
  return corpus.sources.map((s) => ({ id: s.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: getSource(id)?.id ?? 'Source' };
}

export default async function SourcePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const source = getSource(id);
  if (!source) notFound();
  const used = cases.filter((c) => c.sources.includes(source.id));

  return (
    <>
      <p className="crumbs">
        <Link href="/sources">Sources</Link> / {TOPIC_LABEL[source.topic]}
      </p>
      <h1>{source.id}</h1>
      <p className="lede">{source.ok ? source.title : 'This source could not be read in this build.'}</p>

      <dl className="facts" style={{ marginTop: '1.4rem' }}>
        <dt>Kind</dt>
        <dd>{source.kind === 'hmrc-manual' ? 'HMRC manual' : 'GOV.UK guidance'}</dd>
        <dt>On GOV.UK</dt>
        <dd>
          <a href={source.url} rel="noreferrer">
            {source.url}
          </a>
        </dd>
        <dt>Last changed</dt>
        <dd>{formatDate(source.updated)}</dd>
        <dt>Read for this build</dt>
        <dd>{formatDate(corpus.generatedAt)}</dd>
        <dt>Why it is here</dt>
        <dd>{source.use}</dd>
        {!source.ok && (
          <>
            <dt>Error</dt>
            <dd className="error">{source.error}</dd>
          </>
        )}
      </dl>

      {source.caveat && (
        <div className="aside aside--warn">
          <p>{source.caveat}</p>
        </div>
      )}

      {used.length > 0 && (
        <>
          <h2>Cases written from this source</h2>
          <ul>
            {used.map((c) => (
              <li key={c.id}>
                <Link href={`/cases/${c.id}`}>{c.title}</Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {source.ok && (
        <>
          <h2>The text the check reads</h2>
          <p className="small quiet">
            As fetched from GOV.UK, with the formatting removed. Crown copyright, reused under the Open Government Licence v3.0. The page on GOV.UK is
            the authority; this is a copy taken on the date above.
          </p>
          <div className="source-text">{source.text}</div>
        </>
      )}
    </>
  );
}
