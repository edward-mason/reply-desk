'use client';

import { useState } from 'react';
import { formatDate } from '@/lib/format';

interface Drift {
  checkedAt: string;
  read: number;
  changed: Array<{ id: string; title: string; was: string | null; now: string | null }>;
  unreachable: Array<{ id: string; error: string }>;
}

export function DriftButton() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [drift, setDrift] = useState<Drift | null>(null);

  async function run() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/drift', { cache: 'no-store' });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'The sources could not be re-read.');
      setDrift(body as Drift);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'The sources could not be re-read.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="aside">
      <p>
        GOV.UK changes these pages without notice. This re-reads every source now and compares it with the text the build was made from.
      </p>
      <p className="row">
        <button type="button" className="plain" onClick={run} disabled={busy}>
          {busy ? 'Re-reading the sources' : 'Re-read the sources now'}
        </button>
        {error && (
          <span className="error" role="alert">
            {error}
          </span>
        )}
      </p>
      <div aria-live="polite">
        {drift && drift.changed.length === 0 && drift.unreachable.length === 0 && (
          <p>
            All {drift.read} sources still match the build.
          </p>
        )}
        {drift && drift.changed.length > 0 && (
          <>
            <p>
              <strong>
                {drift.changed.length} of {drift.read} sources have changed since the build.
              </strong>{' '}
              Any reference reply or watch-list entry that leans on them needs reading again.
            </p>
            <ul>
              {drift.changed.map((c) => (
                <li key={c.id}>
                  <a href={`/sources/${c.id}`}>{c.id}</a>: {c.title}. Was dated {formatDate(c.was)}, now {formatDate(c.now)}.
                </li>
              ))}
            </ul>
          </>
        )}
        {drift && drift.unreachable.length > 0 && (
          <p className="error">Could not re-read: {drift.unreachable.map((u) => `${u.id} (${u.error})`).join(', ')}.</p>
        )}
      </div>
    </div>
  );
}
