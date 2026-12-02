'use client';

import { useState } from 'react';
import type { CheckResult } from '@/lib/types';
import { ResultView } from './result-view';

export interface Example {
  id: string;
  label: string;
  question: string;
  reply: string;
}

export function CheckForm({ examples, modelOn }: { examples: Example[]; modelOn: boolean }) {
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [checked, setChecked] = useState<{ question: string; reply: string; result: CheckResult } | null>(null);

  function load(id: string) {
    const example = examples.find((e) => e.id === id);
    if (!example) return;
    setQuestion(example.question);
    setReply(example.reply);
    setChecked(null);
    setError('');
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/check', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, reply }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? 'The check did not run.');
      setChecked({ question, reply, result: body as CheckResult });
    } catch (err) {
      setChecked(null);
      setError(err instanceof Error ? err.message : 'The check did not run.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <form className="check" onSubmit={submit}>
        <label>
          Start from an example
          <select defaultValue="" onChange={(e) => load(e.target.value)}>
            <option value="" disabled>
              Choose one, or write your own below
            </option>
            {examples.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          The client&rsquo;s question
          <textarea rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} required minLength={10} maxLength={2000} />
        </label>
        <label>
          The reply you would send
          <span className="hint">
            Invent the client. {modelOn ? 'The text is sent to the model provider to be read.' : 'The model is off, so nothing leaves this site.'} This
            app keeps no copy.
          </span>
          <textarea rows={9} value={reply} onChange={(e) => setReply(e.target.value)} required minLength={20} maxLength={6000} />
        </label>
        <div className="row">
          <button type="submit" disabled={busy}>
            {busy ? 'Checking' : 'Check this reply'}
          </button>
          {error && (
            <span className="error" role="alert">
              {error}
            </span>
          )}
        </div>
      </form>
      <div aria-live="polite">{checked && <ResultView question={checked.question} reply={checked.reply} result={checked.result} />}</div>
    </>
  );
}
