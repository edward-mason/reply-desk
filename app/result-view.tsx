import type { CheckResult, FigureStatus, SourceMeta } from '@/lib/types';
import { formatDate, truncate } from '@/lib/format';

const STATUS: Record<FigureStatus, string> = {
  traced: 'Found in source',
  superseded: 'Changed figure',
  'from-question': "Client's own figure",
  'not-found': 'Not found',
};

const VERDICT = { supported: 'Supported', contradicted: 'Contradicted', 'not-in-sources': 'Not in the sources' } as const;

interface Segment {
  text: string;
  figure: number;
  planted: boolean;
}

/** Cuts the reply at every figure and at the edges of the planted text, so the two kinds of mark can overlap. */
function segment(reply: string, result: CheckResult, planted: [number, number] | null | undefined): Segment[] {
  const cuts = new Set([0, reply.length]);
  for (const f of result.figures) {
    cuts.add(f.figure.start);
    cuts.add(f.figure.end);
  }
  if (planted) {
    cuts.add(planted[0]);
    cuts.add(planted[1]);
  }
  const points = [...cuts].filter((p) => p >= 0 && p <= reply.length).sort((a, b) => a - b);
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [a, b] = [points[i], points[i + 1]];
    out.push({
      text: reply.slice(a, b),
      figure: result.figures.findIndex((f) => f.figure.start <= a && b <= f.figure.end),
      planted: Boolean(planted && planted[1] > planted[0] && a >= planted[0] && b <= planted[1]),
    });
  }
  return out;
}

function SourceRef({ id, sources }: { id?: string | null; sources: Record<string, SourceMeta> }) {
  const meta = id ? sources[id] : undefined;
  if (!id) return null;
  if (!meta) return <span>{id}</span>;
  return (
    <>
      <a href={meta.url} rel="noreferrer">
        {meta.id}
      </a>
      , last changed {formatDate(meta.updated)}
    </>
  );
}

export interface ResultViewProps {
  question: string;
  reply: string;
  result: CheckResult;
  /** Span of deliberately planted text, shown with a dashed outline. Equal ends mean text was removed there. */
  planted?: [number, number] | null;
}

export function ResultView({ question, reply, result, planted }: ResultViewProps) {
  const parts = segment(reply, result, planted);
  const removedAt = planted && planted[0] === planted[1] ? planted[0] : -1;
  const caveats = Object.values(result.sources).filter((s) => s.caveat);
  let offset = 0;

  return (
    <div className="script">
      <div className="sheet">
        <p className="from">The client asked</p>
        <p className="question">{question}</p>
        <p className="from" style={{ marginTop: '1.1rem' }}>
          The reply under check
        </p>
        <p className="reply">
          {parts.map((part, i) => {
            const at = offset;
            offset += part.text.length;
            const gap = at === removedAt ? <span className="gap">a sentence was removed here</span> : null;
            if (part.figure < 0) {
              return (
                <span key={i}>
                  {gap}
                  <span className={part.planted ? 'planted' : undefined}>{part.text}</span>
                </span>
              );
            }
            const finding = result.figures[part.figure];
            return (
              <span key={i}>
                {gap}
                <mark className={`fig fig--${finding.status}${part.planted ? ' planted' : ''}`} title={STATUS[finding.status]}>
                  {part.text}
                  <sup>{part.figure + 1}</sup>
                </mark>
              </span>
            );
          })}
          {removedAt === reply.length ? <span className="gap">a sentence was removed here</span> : null}
        </p>
      </div>

      <div className="working">
        <p className={`verdict verdict--${result.overall}`}>{result.headline}</p>

        {result.figures.length > 0 && (
          <ol className="notes">
            {result.figures.map((f, i) => (
              <li key={i}>
                <span className="n">{i + 1}</span>
                <div>
                  <p>
                    <strong>{f.figure.raw}</strong> <span className={`tag tag--${f.status}`}>{STATUS[f.status]}</span>
                  </p>
                  {f.status === 'traced' && (
                    <>
                      <p className="small quiet">
                        <SourceRef id={f.sourceId} sources={result.sources} />
                      </p>
                      <p className="evidence">{truncate(f.evidence ?? '', 300)}</p>
                      {f.note && <p className="small">{f.note}</p>}
                    </>
                  )}
                  {f.status !== 'traced' && <p className="small">{f.note}</p>}
                  {f.status === 'superseded' && (
                    <p className="small quiet">
                      Current figure: <SourceRef id={f.sourceId} sources={result.sources} />
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}

        {result.cited.some((c) => !c.known) && (
          <div className="aside aside--warn">
            <p>
              The reply cites {result.cited.filter((c) => !c.known).map((c) => c.id).join(', ')}, which is not in the corpus. Check the
              paragraph exists and says what the reply says it does.
            </p>
          </div>
        )}

        {result.model ? (
          <>
            <h3>What the model read</h3>
            <p className="small quiet">{result.modelNote}</p>
            <ol className="notes">
              {result.model.claims.map((c, i) => (
                <li key={i}>
                  <span className="n">{String.fromCharCode(97 + (i % 26))}</span>
                  <div>
                    <p>
                      {c.claim}{' '}
                      <span className={`tag tag--${c.verdict !== 'not-in-sources' && !c.quoteFound ? 'not-found' : c.verdict}`}>
                        {c.verdict !== 'not-in-sources' && !c.quoteFound ? 'Quote not found, so not relied on' : VERDICT[c.verdict]}
                      </span>
                    </p>
                    {c.quote && c.quoteFound && <p className="evidence">{c.quote}</p>}
                    {c.quoteFound && (
                      <p className="small quiet">
                        <SourceRef id={c.sourceId} sources={result.sources} />
                      </p>
                    )}
                    {c.why && <p className="small">{c.why}</p>}
                  </div>
                </li>
              ))}
            </ol>
            {result.model.risks.length > 0 && (
              <>
                <h3>Risks the reply does not mention</h3>
                <ol className="notes">
                  {result.model.risks.map((r, i) => (
                    <li key={i}>
                      <span className="n">{i + 1}</span>
                      <div>
                        <p>{r.risk}</p>
                        {r.quote && r.quoteFound ? (
                          <>
                            <p className="evidence">{r.quote}</p>
                            <p className="small quiet">
                              <SourceRef id={r.sourceId} sources={result.sources} />
                            </p>
                          </>
                        ) : (
                          <p className="small quiet">The model gave no quote that could be found, so treat this as a prompt to look, not a finding.</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </>
            )}
          </>
        ) : (
          <p className="small quiet" style={{ marginTop: '1.2rem' }}>
            {result.modelNote}
          </p>
        )}

        {caveats.map((s) => (
          <div className="aside aside--warn" key={s.id}>
            <p className="small">
              <strong>{s.id}.</strong> {s.caveat}
            </p>
          </div>
        ))}

        {result.hits.length > 0 && (
          <>
            <h3>Sources read for this reply</h3>
            <ul className="small">
              {result.hits.map((h) => {
                const meta = result.sources[h.sourceId];
                return (
                  <li key={h.sourceId}>
                    <a href={`/sources/${h.sourceId}`}>{h.sourceId}</a>
                    {meta ? `: ${meta.title}, last changed ${formatDate(meta.updated)}` : ''}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
