/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DONOR BRIEF GENERATOR — Structured pre-meeting donor intelligence briefs
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Features:
 *   - One-click brief generation per donor
 *   - Structured output: giving summary, descriptive giving score, talking points
 *   - Suggested ask amount (a stewardship suggestion, not a capacity claim)
 *   - Printable/exportable format
 *   - Uses Phil AI for talking point generation (with fallback)
 *   - Brief history tracking
 *
 * All donor scoring here is DESCRIPTIVE of past giving. Nothing on these
 * surfaces predicts future giving, screens wealth, or asserts verified net
 * worth. Labels stay consistent with the giving-summary engine
 * (@lib/algorithms/affinityScoring).
 */
import React, { useState, useMemo, useCallback } from 'react';
import { scoreDonor, calculateGivingVelocity } from '@lib/algorithms/affinityScoring';
import { intelligenceApi } from '@api';
import { useDataList, type DataListColumn } from '@components/ui/dataList';
import type { DonorBriefAggregate } from './donor-brief-generator/types';
import { generateLocalBrief } from './donor-brief-generator/helpers';
import { DonorSelector } from './donor-brief-generator/DonorSelector';
import { BriefDisplay } from './donor-brief-generator/BriefDisplay';

/** One donation row as aggregated here (mixed Stripe / Salesforce / manual sources). */
export interface DonorDonationRow {
  donor_email?: string | null;
  donor_name?: string | null;
  funder_name?: string | null;
  amount?: string | number | null;
  created_at?: string | null;
  campaign?: string | null;
  source?: string | null;
  salesforce_opportunity_id?: string | null;
  stripe_payment_intent_id?: string | null;
  [key: string]: unknown;
}

export interface DonorBriefGeneratorProps {
  /** Raw donation rows aggregated into donor records (dynamic shape, mixed sources). */
  donations?: DonorDonationRow[];
  /** Active nonprofit id; required to request a Phil v3 brief enhancement. */
  nonprofitId?: string;
}

/** The aggregate with its sets flattened, as the picker and the brief read it. */
type PickerDonor = Omit<DonorBriefAggregate, 'campaigns' | 'sources'> & {
  campaigns: string[];
  sources: string[];
  avgGift: number;
};

/**
 * The picker used to stop at a hard `.slice(0, 20)` whether or not a search
 * was typed, so the twenty-first donor by total given could not be briefed
 * from here without guessing a name. Twenty is now the page: search filters
 * through the list model and the pager walks the rest (D1.4c).
 */
const PICKER_PAGE_SIZE = 20;

/** A picker sorted by total given, not a table: no header, so no columns. */
const PICKER_COLUMNS: DataListColumn<PickerDonor>[] = [];

const pickerSearchText = (d: PickerDonor): string => `${d.name || ''} ${d.email || ''}`;

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────
const DonorBriefGenerator = ({ donations = [], nonprofitId }: DonorBriefGeneratorProps) => {
  const [selectedDonor, setSelectedDonor] = useState(null);
  const [briefData, setBriefData] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [aiEnhanced, setAiEnhanced] = useState(false);
  // AI enhancement failure, surfaced inline with a retry (was a silent catch).
  const [aiError, setAiError] = useState(false);
  const [copied, setCopied] = useState(false);

  // ── Aggregate donors ───────────────────────────────────────────
  const donors = useMemo<PickerDonor[]>(() => {
    const map: Record<string, DonorBriefAggregate> = {};
    donations.forEach((d) => {
      const key = d.donor_email || d.donor_name || d.funder_name || 'anonymous';
      if (!map[key]) {
        map[key] = {
          id: key,
          name: d.donor_name || d.funder_name || '',
          email: d.donor_email || '',
          totalGiven: 0,
          giftCount: 0,
          firstGift: d.created_at,
          lastGift: d.created_at,
          campaigns: new Set(),
          sources: new Set(),
          donations: [],
        };
      }
      const donor = map[key];
      donor.totalGiven += Number(d.amount ?? 0) || 0;
      donor.giftCount += 1;
      donor.donations.push(d);
      if (d.created_at && (!donor.firstGift || new Date(d.created_at) < new Date(donor.firstGift)))
        donor.firstGift = d.created_at;
      if (d.created_at && (!donor.lastGift || new Date(d.created_at) > new Date(donor.lastGift)))
        donor.lastGift = d.created_at;
      if (d.campaign) donor.campaigns.add(d.campaign);
      const source =
        d.source ||
        (d.salesforce_opportunity_id
          ? 'salesforce'
          : d.stripe_payment_intent_id
            ? 'stripe'
            : 'mindlight');
      donor.sources.add(source);
    });
    return Object.values(map)
      .map((d) => ({
        ...d,
        campaigns: [...d.campaigns],
        sources: [...d.sources],
        avgGift: d.giftCount > 0 ? d.totalGiven / d.giftCount : 0,
      }))
      .sort((a, b) => b.totalGiven - a.totalGiven);
  }, [donations]);

  // ── Filter donors as you type, through the list model ─────────
  const list = useDataList({
    rows: donors,
    columns: PICKER_COLUMNS,
    pageSize: PICKER_PAGE_SIZE,
    searchText: pickerSearchText,
  });

  // ── AI enhancement (non-blocking) via Phil v3 ──────────────────
  const enhanceBrief = useCallback(
    async (donor, affinity) => {
      if (!nonprofitId) return;
      setAiError(false);
      try {
        const { envelope } = await intelligenceApi.philV3TextTurn({
          nonprofitId,
          prompt: `Generate a concise donor meeting brief for ${donor.name || 'this donor'} who has given $${donor.totalGiven.toLocaleString()} across ${donor.giftCount} gifts. Their giving-summary score (a descriptive read of past giving, not a prediction) is ${affinity.score}/100 and their engagement stage is "${affinity.tierConfig?.label || affinity.tier}". Provide 2-3 additional talking points specific to building this relationship, and suggest a specific project or initiative to discuss. Be concise and actionable. Do not speculate about the donor's wealth or capacity.`,
        });

        // Surface the brief only when v3 completed with text. A blocked /
        // abstained / clarify turn leaves the local brief as-is, no crash.
        const aiInsight = envelope?.status === 'completed' ? envelope.message.text.trim() : '';
        if (aiInsight) {
          setBriefData((prev) => (prev ? { ...prev, aiInsight } : prev));
          setAiEnhanced(true);
        }
      } catch {
        // The local brief stays; the failure is stated inline with a retry.
        setAiError(true);
      }
    },
    [nonprofitId],
  );

  // ── Generate brief ─────────────────────────────────────────────
  const generateBrief = useCallback(
    async (donor) => {
      setSelectedDonor(donor);
      setGenerating(true);
      setBriefData(null);
      setAiEnhanced(false);
      setAiError(false);

      const affinity = scoreDonor(donor, donors);
      const velocity = calculateGivingVelocity(donor.donations || []);
      const localBrief = generateLocalBrief(donor, affinity);

      // Set local brief immediately
      setBriefData({
        donor,
        affinity,
        velocity,
        ...localBrief,
        generatedAt: new Date().toISOString(),
      });
      setGenerating(false);

      await enhanceBrief(donor, affinity);
    },
    [donors, enhanceBrief],
  );

  const retryEnhance = useCallback(() => {
    if (briefData) void enhanceBrief(briefData.donor, briefData.affinity);
  }, [briefData, enhanceBrief]);

  // ── Copy to clipboard ──────────────────────────────────────────
  const copyBrief = useCallback(() => {
    if (!briefData) return;
    const text = [
      `DONOR BRIEF: ${briefData.donor.name || briefData.donor.email}`,
      `Generated: ${new Date(briefData.generatedAt).toLocaleString()}`,
      '',
      `GIVING SUMMARY`,
      `Total Given: $${briefData.donor.totalGiven.toLocaleString()}`,
      `Gifts: ${briefData.donor.giftCount}`,
      `Avg Gift: $${briefData.donor.avgGift.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      `Giving Summary: ${briefData.affinity.score}/100 (${briefData.affinity.tierConfig?.label})`,
      `Engagement: ${briefData.affinity.riskConfig?.label}`,
      '',
      // `recommendedAsk` arrives fully rendered from helpers.ts, currency symbol
      // included, precisely so a donor with too little history prints "None."
      // instead of a "$0" that reads as a recommendation of zero.
      `SUGGESTED ASK: ${briefData.recommendedAsk}`,
      '',
      `MEETING OPENER:`,
      briefData.meetingOpener,
      '',
      `TALKING POINTS:`,
      ...briefData.talkingPoints.map((tp, i) => `${i + 1}. ${tp.text}`),
      '',
      `CLOSING:`,
      briefData.closingLine,
      briefData.aiInsight ? `\nAI INSIGHT:\n${briefData.aiInsight}` : '',
    ].join('\n');

    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [briefData]);

  // ── Print brief ────────────────────────────────────────────────
  const printBrief = useCallback(() => {
    window.print();
  }, []);

  return (
    // flex-wrap + basis floors collapse this to a single column on narrow
    // viewports (below the lg token breakpoint) instead of overflowing.
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.5rem' }}>
      {/* ── Left: Donor Selector ──────────────────────────────── */}
      <DonorSelector
        searchQuery={list.query}
        onSearchChange={list.setQuery}
        filteredDonors={list.rows}
        pager={list}
        selectedDonor={selectedDonor}
        onSelectDonor={generateBrief}
      />

      {/* ── Right: Brief Display ──────────────────────────────── */}
      <BriefDisplay
        generating={generating}
        briefData={briefData}
        aiEnhanced={aiEnhanced}
        aiError={aiError}
        onRetryEnhance={retryEnhance}
        copied={copied}
        onCopy={copyBrief}
        onPrint={printBrief}
      />

      <style>{`
        @media print {
          body * { visibility: hidden; }
          .donor-brief-printable, .donor-brief-printable * { visibility: visible; }
          .donor-brief-printable { position: absolute; left: 0; top: 0; }
        }
      `}</style>
    </div>
  );
};

export default DonorBriefGenerator;
