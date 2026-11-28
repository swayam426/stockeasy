/**
 * Google-style "starts with" matching for type-ahead lists.
 *
 * Plain substring search made "as" match JASMI, CHAMUNDI DIE CAST and
 * anything with "as" buried in an address. Here a query token only matches
 * where a WORD BEGINS, and results are ranked:
 *
 *   0  the name itself starts with what you typed      (as → ASIAN PAINTS)
 *   1  a later word in the name starts with it         (pa → ASIAN PAINTS)
 *   2  only the extra details match (GST, phone…)
 *
 * Multi-word queries need every word to match somewhere ("asian pa").
 * Returns null for no match, otherwise a score (lower is better).
 */

const words = (s) => String(s || '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);

export function matchScore(query, name, details = '') {
  const tokens = words(query);
  if (!tokens.length) return 0;

  const nameWords = words(name);
  const detailWords = words(details);
  const nameStr = String(name || '').toLowerCase();
  const q = tokens.join(' ');

  let score = 0;
  for (const t of tokens) {
    if (nameWords.some(w => w.startsWith(t))) continue;
    if (detailWords.some(w => w.startsWith(t))) { score = Math.max(score, 2); continue; }
    return null;
  }

  if (score === 0) {
    // Whole query is a prefix of the name → best; otherwise a later word.
    const joined = nameWords.join(' ');
    score = joined.startsWith(q) || nameStr.startsWith(q) ? 0 : 1;
  }
  return score;
}

/** Splits a name into [typed-part, rest] for highlighting, when it's a prefix. */
export function splitPrefix(name, query) {
  const n = String(name || '');
  const q = String(query || '').trim();
  if (q && n.toLowerCase().startsWith(q.toLowerCase())) {
    return [n.slice(0, q.length), n.slice(q.length)];
  }
  return ['', n];
}
