/**
 * Reads one page from the GOV.UK Content API and reduces it to plain text.
 *
 * Plain JavaScript on purpose: the build script (scripts/ingest.mjs) runs
 * before anything is compiled, and the change check (app/api/drift) reuses the
 * same code so that both always hash a page the same way.
 *
 * Source text is Crown copyright, reused under the Open Government Licence v3.0.
 */
import { createHash } from 'node:crypto';

const API = 'https://www.gov.uk/api/content';
const SITE = 'https://www.gov.uk';
const TIMEOUT_MS = 20_000;
const UA = 'show-your-working/0.1 (work sample; reads public GOV.UK content)';

const ENTITIES = {
  amp: '&', nbsp: ' ', pound: '£', quot: '"', apos: "'", lt: '<', gt: '>',
  rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', ndash: '-', mdash: '-',
  hellip: '...', frac12: '1/2', times: 'x', euro: 'EUR',
};

export function decodeEntities(s) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z0-9]+);/gi, (m, name) => ENTITIES[name.toLowerCase()] ?? ' ');
}

function cellText(html) {
  return html.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

/**
 * A table becomes one line per row, and every cell carries its column heading:
 * "Time after the deadline: 1 to 3 months | Penalty: £375". A cell on its own
 * line says nothing about what the number is, so a reader could not trace it.
 */
function tableToLines(table) {
  const rows = [...table.matchAll(/<tr\b[^>]*>(.*?)<\/tr>/gi)]
    .map((row) =>
      [...row[1].matchAll(/<(t[dh])\b[^>]*>(.*?)<\/\1>/gi)].map((cell) => ({ head: cell[1].toLowerCase() === 'th', text: cellText(cell[2]) })),
    )
    .filter((cells) => cells.length);
  if (!rows.length) return '';
  const headed = rows.length > 1 && rows[0].every((cell) => cell.head);
  const headings = headed ? rows[0].map((cell) => cell.text) : [];
  return (headed ? rows.slice(1) : rows)
    .map((cells) =>
      cells
        .map((cell, i) => (headings[i] && cell.text && cells.length === headings.length ? `${headings[i]}: ${cell.text}` : cell.text))
        .filter(Boolean)
        .join(' | '),
    )
    .join('\n');
}

/** HTML to plain text: one line per block element, one line per table row. */
export function htmlToText(html) {
  const flat = String(html ?? '')
    .replace(/<(script|style|svg|nav|form)\b[\s\S]*?<\/\1>/gi, ' ')
    // A line break in HTML source is only a space. Lines are made from the tags, below.
    .replace(/\s+/g, ' ');
  const text = flat
    .replace(/<table\b[^>]*>(.*?)<\/table>/gi, (_, inner) => `\n${tableToLines(inner)}\n`)
    .replace(/<\/(p|li|h[1-6]|tr|div|ul|ol|blockquote|dd|dt|section)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text)
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/** GOV.UK serves a body either as an HTML string or as a list of renderings. */
function htmlOf(body) {
  if (typeof body === 'string') return body;
  if (Array.isArray(body)) {
    const html = body.find((b) => b && b.content_type === 'text/html');
    return (html ?? body[0])?.content ?? '';
  }
  return '';
}

/** The title and text of a content item, or of one part of a multi-part guide. */
export function bodyOf(item, part) {
  const d = item.details ?? {};
  if (Array.isArray(d.parts) && d.parts.length) {
    // With no part named, the first part is the one GOV.UK serves at the base path.
    const wanted = part ? d.parts.find((p) => p.slug === part) : d.parts[0];
    if (!wanted) throw new Error(`guide has no part "${part}" (parts: ${d.parts.map((p) => p.slug).join(', ')})`);
    return { title: `${item.title}: ${wanted.title}`, text: htmlToText(htmlOf(wanted.body)) };
  }
  const html = htmlOf(d.body) || htmlOf(d.introductory_paragraph) || htmlOf(d.introduction);
  return { title: item.title, text: htmlToText(html) };
}

export function hashText(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

async function getJson(url) {
  let lastError;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS), cache: 'no-store' });
      if (res.status === 404 || res.status === 410) throw Object.assign(new Error(`HTTP ${res.status}`), { fatal: true });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (err) {
      lastError = err;
      if (err.fatal) break;
      await new Promise((r) => setTimeout(r, 400 * attempt));
    }
  }
  throw lastError;
}

/** Fetches one source. Never throws: a failure comes back as { ok: false, error }. */
export async function readSource(spec) {
  const url = SITE + spec.path + (spec.part ? `/${spec.part}` : '');
  const base = { ...spec, url, title: spec.id, updated: null, text: '', hash: '', ok: false };
  try {
    const item = await getJson(API + spec.path);
    if (item.schema_name === 'redirect' || item.document_type === 'redirect') throw new Error('page now redirects elsewhere');
    if (item.document_type === 'gone' || item.withdrawn_notice?.explanation) throw new Error('page withdrawn');
    const { title, text } = bodyOf(item, spec.part);
    if (text.length < 80) throw new Error(`body too short (${text.length} characters)`);
    return { ...base, title, updated: item.public_updated_at ?? item.updated_at ?? null, text, hash: hashText(text), ok: true };
  } catch (err) {
    return { ...base, error: err?.message ?? String(err) };
  }
}

/** Runs a worker over items, a few at a time, keeping the order. */
export async function pool(items, worker, concurrency = 6) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (next < items.length) {
        const i = next;
        next += 1;
        out[i] = await worker(items[i]);
      }
    }),
  );
  return out;
}
