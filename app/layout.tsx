import type { Metadata } from 'next';
import Link from 'next/link';
import '@fontsource-variable/literata/wght.css';
import '@fontsource-variable/literata/wght-italic.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import './globals.css';
import { corpus, liveSources } from '@/lib/corpus';
import { AUTHOR, formatDate } from '@/lib/format';

export const metadata: Metadata = {
  title: { default: 'Show Your Working', template: '%s | Show Your Working' },
  description: "A check for replies to clients' tax questions: every figure traced to a sentence in HMRC's manuals, or handed to a colleague.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <header className="masthead">
          <div className="wrap">
            <Link href="/" className="wordmark">
              <span>Show Your Working</span>
            </Link>
            <nav aria-label="Main">
              <Link href="/#check">Check a reply</Link>
              <Link href="/cases">Test set</Link>
              <Link href="/results">Results</Link>
              <Link href="/sources">Sources</Link>
              <Link href="/drill">Drill</Link>
              <Link href="/about">How it works</Link>
            </nav>
          </div>
        </header>
        {corpus.mode === 'fixture' && (
          <div className="notice" role="status">
            <div className="wrap">
              This copy is running on a handful of invented test passages, not on GOV.UK text. Figures will mostly show as not found.
            </div>
          </div>
        )}
        <main>
          <div className="wrap">{children}</div>
        </main>
        <footer className="colophon">
          <div className="wrap">
            <p>
              A work sample by {AUTHOR}, made for an application to Novabook. It is not a Novabook product and is not connected with HMRC. It is not
              tax advice.
            </p>
            <p>
              {liveSources().length} sources read from GOV.UK on {formatDate(corpus.generatedAt)}. Contains public sector information licensed under
              the{' '}
              <a href="https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/" rel="noreferrer">
                Open Government Licence v3.0
              </a>
              .
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
