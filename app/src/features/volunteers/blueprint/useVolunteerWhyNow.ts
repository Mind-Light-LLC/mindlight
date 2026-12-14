/**
 * Build the volunteer-opportunity "Why now" strip from real workspace data only.
 *
 * Existing opportunities arrive as a prop (already loaded by the subtab, never
 * refetched). People and logged hours are read once, each isolated so a single
 * failure degrades that fact to absent rather than blocking creation. No
 * placeholders: when the org has nothing yet, `facts` is empty and the strip
 * renders nothing at all.
 *
 * Suggestions are the org's own past postings, not a template library we do not
 * have. Clicking one seeds the composer from that record with its dates
 * cleared, which is what "we run this again" actually means.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import api from '@api/client';
import type { WhyNowFact, WhyNowSuggestion } from '@features/creation-studio';

export interface UseVolunteerWhyNowParams {
  nonprofitId?: string;
  opportunities: Array<Record<string, unknown>>;
}

export interface VolunteerWhyNowResult {
  facts: WhyNowFact[];
  suggestions: WhyNowSuggestion[];
  loading: boolean;
}

interface RosterReads {
  peopleCount: number;
  hoursLogged: number;
}

const EMPTY_READS: RosterReads = { peopleCount: 0, hoursLogged: 0 };

function toNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

async function readPeople(nonprofitId: string): Promise<RosterReads> {
  try {
    const { data, error } = await api.supabase
      .from('volunteer_people')
      .select('total_hours')
      .eq('nonprofit_id', nonprofitId);
    if (error || !Array.isArray(data)) return EMPTY_READS;
    return {
      peopleCount: data.length,
      hoursLogged: data.reduce(
        (sum, row) => sum + toNumber((row as Record<string, unknown>).total_hours),
        0,
      ),
    };
  } catch {
    return EMPTY_READS;
  }
}

async function readLoggedHours(nonprofitId: string): Promise<number> {
  try {
    const { data, error } = await api.supabase
      .from('volunteer_hours')
      .select('hours')
      .eq('nonprofit_id', nonprofitId);
    if (error || !Array.isArray(data)) return 0;
    return data.reduce((sum, row) => sum + toNumber((row as Record<string, unknown>).hours), 0);
  } catch {
    return 0;
  }
}

/** Spots still unfilled across the org's active postings. */
function openSpots(opportunities: Array<Record<string, unknown>>): number {
  return opportunities.reduce((sum, opportunity) => {
    if (opportunity.status !== 'active') return sum;
    const needed = toNumber(opportunity.volunteers_needed);
    const filled = toNumber(opportunity.volunteers_filled);
    return sum + Math.max(0, needed - filled);
  }, 0);
}

function buildFacts(
  opportunities: Array<Record<string, unknown>>,
  reads: RosterReads,
): WhyNowFact[] {
  const facts: WhyNowFact[] = [];
  if (opportunities.length > 0) {
    facts.push({
      id: 'opportunities',
      value: String(opportunities.length),
      label: opportunities.length === 1 ? 'opportunity posted' : 'opportunities posted',
    });
  }
  const open = openSpots(opportunities);
  if (open > 0) {
    facts.push({
      id: 'open-spots',
      value: String(open),
      label: open === 1 ? 'spot still open' : 'spots still open',
    });
  }
  if (reads.peopleCount > 0) {
    facts.push({
      id: 'people',
      value: String(reads.peopleCount),
      label: reads.peopleCount === 1 ? 'volunteer on your roster' : 'volunteers on your roster',
    });
  }
  if (reads.hoursLogged > 0) {
    facts.push({
      id: 'hours',
      value: Math.round(reads.hoursLogged).toLocaleString(),
      label: 'hours logged',
    });
  }
  return facts;
}

/** The three most recent distinct postings, offered as "run it again" chips. */
function buildSuggestions(opportunities: Array<Record<string, unknown>>): WhyNowSuggestion[] {
  const seen = new Set<string>();
  const out: WhyNowSuggestion[] = [];
  for (const opportunity of opportunities) {
    const id = typeof opportunity.id === 'string' ? opportunity.id : '';
    const title = typeof opportunity.title === 'string' ? opportunity.title.trim() : '';
    if (id === '' || title === '' || seen.has(title.toLowerCase())) continue;
    seen.add(title.toLowerCase());
    out.push({ id, label: title, description: 'Start from this posting' });
    if (out.length === 3) break;
  }
  return out;
}

export function useVolunteerWhyNow({
  nonprofitId,
  opportunities,
}: UseVolunteerWhyNowParams): VolunteerWhyNowResult {
  const [reads, setReads] = useState<RosterReads>(EMPTY_READS);
  const [loading, setLoading] = useState<boolean>(Boolean(nonprofitId));
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!nonprofitId) {
      setReads(EMPTY_READS);
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      const [people, logged] = await Promise.all([
        readPeople(nonprofitId),
        readLoggedHours(nonprofitId),
      ]);
      if (!mounted.current) return;
      setReads({
        peopleCount: people.peopleCount,
        hoursLogged: people.hoursLogged + logged,
      });
      setLoading(false);
    })();
  }, [nonprofitId]);

  const facts = useMemo(() => buildFacts(opportunities, reads), [opportunities, reads]);
  const suggestions = useMemo(() => buildSuggestions(opportunities), [opportunities]);

  return { facts, suggestions, loading };
}
