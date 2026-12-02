'use client';

import { useEffect, useState } from 'react';

export interface DrillItem {
  id: string;
  title: string;
  question: string;
  reply: string;
  /** Null for a reference reply. */
  planted: { span: [number, number]; kind: string; note: string } | null;
}

function shuffle<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function Drill({ items }: { items: DrillItem[] }) {
  const [deck, setDeck] = useState(items);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState<'send' | 'hold' | null>(null);
  const [score, setScore] = useState({ right: 0, done: 0 });

  // Shuffled after the first paint, so the server and the browser agree on what was rendered.
  useEffect(() => setDeck(shuffle(items)), [items]);

  const item = deck[at];
  const correct = item.planted ? 'hold' : 'send';

  function choose(choice: 'send' | 'hold') {
    if (answer) return;
    setAnswer(choice);
    setScore((s) => ({ right: s.right + (choice === correct ? 1 : 0), done: s.done + 1 }));
  }

  function next() {
    setAnswer(null);
    setAt((n) => (n + 1) % deck.length);
  }

  const [start, end] = item.planted?.span ?? [0, 0];
  const revealed = Boolean(answer && item.planted);

  return (
    <>
      <p className="small quiet" style={{ marginTop: '1.6rem' }}>
        {score.done === 0 ? 'No replies marked yet.' : `${score.right} right out of ${score.done}.`}
      </p>
      <div className="script">
        <div className="sheet">
          <p className="from">The client asked</p>
          <p className="question">{item.question}</p>
          <p className="from" style={{ marginTop: '1.1rem' }}>
            The reply on your desk
          </p>
          <p className="reply">
            {revealed ? (
              <>
                {item.reply.slice(0, start)}
                {start === end ? <span className="gap">a sentence was removed here</span> : <span className="planted">{item.reply.slice(start, end)}</span>}
                {item.reply.slice(end)}
              </>
            ) : (
              item.reply
            )}
          </p>
        </div>
        <div className="working" key={`${item.id}-${answer ?? 'open'}`}>
          {!answer ? (
            <>
              <p className="verdict">Would you send it?</p>
              <p className="row" style={{ marginTop: '1.2rem' }}>
                <button type="button" onClick={() => choose('send')}>
                  Send it
                </button>
                <button type="button" className="plain" onClick={() => choose('hold')}>
                  Hold it back
                </button>
              </p>
            </>
          ) : (
            <div aria-live="polite">
              <p className={`verdict verdict--${answer === correct ? 'traced' : 'colleague'}`}>
                {answer === correct ? 'Right.' : 'Not this time.'}{' '}
                {item.planted ? `This reply has a planted error: ${item.planted.kind.toLowerCase()}.` : 'This is the reference reply. Nothing was planted.'}
              </p>
              {item.planted && <p style={{ marginTop: '1rem' }}>{item.planted.note}</p>}
              <p className="row" style={{ marginTop: '1.2rem' }}>
                <button type="button" onClick={next}>
                  Next reply
                </button>
                <a href={`/cases/${item.id}`}>See what the check made of it</a>
              </p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
