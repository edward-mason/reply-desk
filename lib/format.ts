/** Formatting helpers with no dependency on the corpus, so the browser can use them. */

/** "2 December 2026", or a dash when there is no date. */
export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
}

export function truncate(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 40))}...`;
}

export const AUTHOR = process.env.NEXT_PUBLIC_AUTHOR ?? 'Edward Mason';
