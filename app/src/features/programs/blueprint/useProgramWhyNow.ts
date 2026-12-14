/**
 * Build the Programs "Why now" strip from real workspace data only.
 *
 * Reads donations, grant applications, and the mission ledger via @api;
 * existing programs arrive as a prop (already loaded by useProgramsData, not
 * refetched). Every read is isolated so a single failure degrades to empty for
 * that fact and never blocks creation. Outputs real facts, up to three template
 * suggestions derived from the org's existing program categories, and an
 * org-scaled FinancialScale for the currency slider.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { campaignsApi, missionLedger } from '@api';
import { deriveFinancialScale } from '@features/creation-studio';
import type { FinancialScale, WhyNowFact, WhyNowSuggestion } from '@features/creation-studio';
import { PROGRAM_TEMPLATES } from '../templates';

export interface UseProgramWhyNowParams {
  nonprofitId?: string;
  programs: Array<Record<string, unknown>>;
}

export interface ProgramWhyNowResult {
  facts: WhyNowFact[];
  suggestions: WhyNowSuggestion[];
  scale: FinancialScale;
  loading: boolean;
}

interface FinancialReads {
  donationTotal: number;
  grantCount: number;
  grantAmounts: number[];
  pillarCount: number;
}

const EMPTY_READS: FinancialReads = {
  donationTotal: 0,
  grantCount: 0,
  grantAmounts: [],
  pillarCount: 0,
};

function toNumber(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

async function readDonationTotal(nonprofitId: string): Promise<number> {
  try {
    const { data, error } = await campaignsApi.fetchDonations(nonprofitId);
    if (error || !Array.isArray(data)) return 0;
    return data.reduce((sum, row) => sum + toNumber((row as Record<string, unknown>).amount), 0);
  } catch {
    return 0;
  }
}

async function readGrants(nonprofitId: string): Promise<{ count: number; amounts: number[] }> {
  try {
    const { data, error } = await campaignsApi.fetchGrantApplications(nonprofitId);
    if (error || !Array.isArray(data)) return { count: 0, amounts: [] };
    const amounts = data
      .map((row) => toNumber((row as Record<string, unknown>).amount_requested))
      .filter((n) => n > 0);
    return { count: data.length, amounts };
  } catch {
    return { count: 0, amounts: [] };
  }
}

async function readPillarCount(nonprofitId: string): Promise<number> {
  try {
    const { data, error } = await missionLedger.listPillars(nonprofitId);
    if (error || !Array.isArray(data)) return 0;
    return data.length;
  } catch {
    return 0;
  }
}

function maxProgramBudget(programs: Array<Record<string, unknown>>): number {
  return programs.reduce((max, program) => Math.max(max, toNumber(program.budget)), 0);
}

function buildFacts(
  programs: Array<Record<string, unknown>>,
  reads: FinancialReads,
  formatCurrency: (value: number) => string,
): WhyNowFact[] {
  const facts: WhyNowFact[] = [];
  if (programs.length > 0) {
    facts.push({
      id: 'programs',
      value: String(programs.length),
      label: programs.length === 1 ? 'program in your workspace' : 'programs in your workspace',
    });
  }
  if (reads.donationTotal > 0) {
    facts.push({
      id: 'raised',
      value: formatCurrency(reads.donationTotal),
      label: 'raised to date',
    });
  }
  if (reads.grantCount > 0) {
    facts.push({
      id: 'grants',
      value: String(reads.grantCount),
      label: reads.grantCount === 1 ? 'grant application' : 'grant applications',
    });
  }
  if (reads.pillarCount > 0) {
    facts.push({
      id: 'pillars',
      value: String(reads.pillarCount),
      label: reads.pillarCount === 1 ? 'mission pillar' : 'mission pillars',
    });
  }
  return facts;
}

function buildSuggestions(programs: Array<Record<string, unknown>>): WhyNowSuggestion[] {
  if (programs.length === 0) return [];
  const categories = new Set(
    programs
      .map((p) => (typeof p.category === 'string' ? p.category.trim().toLowerCase() : ''))
      .filter(Boolean),
  );
  const usedTemplateIds = new Set(
    programs
      .map((p) => {
        const wc = p.workspace_config;
        const fromTemplate =
          wc && typeof wc === 'object' && !Array.isArray(wc)
            ? (wc as Record<string, unknown>).created_from_template
            : undefined;
        return typeof fromTemplate === 'string' ? fromTemplate : '';
      })
      .filter(Boolean),
  );

  return PROGRAM_TEMPLATES.filter(
    (template) => categories.has(template.category) && !usedTemplateIds.has(template.id),
  )
    .slice(0, 3)
    .map((template) => ({ id: template.id, label: template.title, description: template.tagline }));
}

export function useProgramWhyNow({
  nonprofitId,
  programs,
}: UseProgramWhyNowParams): ProgramWhyNowResult {
  const [reads, setReads] = useState<FinancialReads>(EMPTY_READS);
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
      const [donationTotal, grants, pillarCount] = await Promise.all([
        readDonationTotal(nonprofitId),
        readGrants(nonprofitId),
        readPillarCount(nonprofitId),
      ]);
      if (!mounted.current) return;
      setReads({
        donationTotal,
        grantCount: grants.count,
        grantAmounts: grants.amounts,
        pillarCount,
      });
      setLoading(false);
    })();
  }, [nonprofitId]);

  const formatCurrency = useMemo(() => {
    const formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 0,
    });
    return (value: number): string => formatter.format(value);
  }, []);

  const scale = useMemo(
    () =>
      deriveFinancialScale({
        donationTotal: reads.donationTotal,
        maxProgramBudget: maxProgramBudget(programs),
        grantAmounts: reads.grantAmounts,
      }),
    [reads.donationTotal, reads.grantAmounts, programs],
  );

  const facts = useMemo(
    () => buildFacts(programs, reads, formatCurrency),
    [programs, reads, formatCurrency],
  );

  const suggestions = useMemo(() => buildSuggestions(programs), [programs]);

  return { facts, suggestions, scale, loading };
}
