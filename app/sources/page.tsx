import type { Metadata } from 'next';
import Link from 'next/link';
import { cases } from '@/lib/cases';
import { corpus, superseded } from '@/lib/corpus';
import { formatDate } from '@/lib/format';
import { TOPIC_LABEL, type Topic } from '@/lib/types';
import { DriftButton } from './drift-button';

export const metadata: Metadata = { title: 'Sources' };

export default function Sources() {
  const failed = corpus.sources.filter((s) => !s.ok);
  const topics = [...new Set(corpus.sources.map((s) => s.topic))] as Topic[];
  const usedBy = (id: string) => cases.filter((c) => c.sources.includes(id)).length;

  return (
    <>
      <h1>The sources, and when each last changed</h1>
      <p className="lede">
        The check reads these {corpus.sources.length} pages and nothing else. They were fetched from GOV.UK on {formatDate(corpus.generatedAt)},
        when this copy was built.
      </p>
      <p>
        Manual paragraphs are HMRC&rsquo;s own guidance to its staff. GOV.UK guidance is written for the public and is sometimes slower to change.
        Where the two disagree, the manual wins and the disagreement is noted on the page concerned.
      </p>

      {failed.length > 0 && (
        <div className="aside aside--warn">
          <p>
            <strong>
              {failed.length} {failed.length === 1 ? 'source' : 'sources'} could not be read in this build.
            </strong>{' '}
            No figure can be traced to them until that is fixed.
          </p>
          <ul>
            {failed.map((s) => (
              <li key={s.id}>
                {s.id} ({s.path}
                {s.part ? `/${s.part}` : ''}): {s.error}
              </li>
            ))}
          </ul>
        </div>
      )}

      <DriftButton />

      {topics.map((topic) => (
        <section className="group" key={topic}>
          <h2 style={{ marginTop: 0 }}>{TOPIC_LABEL[topic]}</h2>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Page</th>
                  <th>Kind</th>
                  <th>Last changed</th>
                  <th className="num">Cases</th>
                </tr>
              </thead>
              <tbody>
                {corpus.sources
                  .filter((s) => s.topic === topic)
                  .map((s) => (
                    <tr key={s.id}>
                      <td>
                        <Link href={`/sources/${s.id}`}>{s.id}</Link>
                      </td>
                      <td>
                        {s.ok ? s.title : <span className="error">Not read: {s.error}</span>}
                        <br />
                        <span className="small quiet">{s.use}</span>
                        {s.caveat && (
                          <>
                            <br />
                            <span className="small" style={{ color: 'var(--amber)' }}>
                              {s.caveat}
                            </span>
                          </>
                        )}
                      </td>
                      <td>{s.kind === 'hmrc-manual' ? 'HMRC manual' : 'GOV.UK guidance'}</td>
                      <td>{formatDate(s.updated)}</td>
                      <td className="num">{usedBy(s.id)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      <h2>The watch list</h2>
      <p>
        {superseded.length} figures that changed recently. When a reply uses the old one in the place where the change matters, the check says so
        and gives the new one. This list is kept by hand and is the part that needs an owner.
      </p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>What</th>
              <th>Was</th>
              <th>Now</th>
              <th>Since</th>
              <th>Source</th>
            </tr>
          </thead>
          <tbody>
            {superseded.map((s, i) => (
              <tr key={i}>
                <td>{s.what}</td>
                <td>{s.was}</td>
                <td>{s.now}</td>
                <td>{s.since}</td>
                <td>
                  <Link href={`/sources/${s.sourceId}`}>{s.sourceId}</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
