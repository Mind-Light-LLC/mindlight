/**
 * Example search prompts the map tour teaches, in a donor's own words.
 *
 * Every entry was verified against the LIVE semantic-search map route on
 * 2026-08-17 and returned real matches. Keep that property when editing: a
 * tour that teaches a prompt the directory cannot answer teaches the visitor
 * that search is broken. Verify a replacement with a live `action: 'map'`
 * call before shipping it (scripts/temp/semantic_probe.py shows the shape).
 *
 * The set is deliberately diverse in shape: a support need, a family need, an
 * education phrase, a population phrase. None is a nonprofit's name, because
 * the point being taught is that the map matches what organizations DO
 * (embedding similarity over their stated services), not what they are called.
 */
export type DiscoveryTourPrompt = {
  /** Dispatched verbatim into the real search input. */
  query: string;
};

export const DISCOVERY_TOUR_PROMPTS: readonly DiscoveryTourPrompt[] = [
  { query: 'assistance with domestic abuse' },
  { query: 'food for families in need' },
  { query: 'after-school tutoring' },
  { query: 'help for homeless veterans' },
];
