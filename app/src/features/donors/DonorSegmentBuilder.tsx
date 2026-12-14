/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DONOR SEGMENTATION ENGINE — Dynamic multi-attribute segment builder
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Features:
 *   ✓ Multi-filter: amount range, frequency, recency, source, affinity tier
 *   ✓ Live segment count updates as filters change
 *   ✓ Save/name segments for later use
 *   ✓ Export segment to CSV
 *   ✓ Preset segments (First-Time, Major Donors, Lapsed, Monthly Givers)
 */
import React, { useState, useMemo, useCallback } from 'react';
import { DEFAULT_FILTERS } from './donor-segment-builder/constants';
import {
  aggregateAndScoreDonors,
  donorMatchesFilters,
  exportDonorsToCSV,
} from './donor-segment-builder/helpers';
import FilterPanel from './donor-segment-builder/FilterPanel';
import ResultsPanel from './donor-segment-builder/ResultsPanel';
import SegmentActions from './donor-segment-builder/SegmentActions';
import { useDonorSegments } from './donor-segment-builder/useDonorSegments';
import { useFiscalYearStartMonth } from './donor-segment-builder/useFiscalYearStartMonth';
import { describeStoredSegment } from './donor-segment-chips/segmentMatch';
import { fiscalYearOf, formatFiscalYear } from '@lib/fiscalYear';

interface DonorSegmentBuilderProps {
  donations?: unknown[];
  /** Org whose saved segments load/persist. Absent = local-only, no network. */
  nonprofitId?: string;
}

// ─── MAIN COMPONENT ──────────────────────────────────────────────────────
const DonorSegmentBuilder = ({ donations = [], nonprofitId }: DonorSegmentBuilderProps) => {
  const [filters, setFilters] = useState({ ...DEFAULT_FILTERS });
  const {
    savedSegments,
    saveSegment: persistSegment,
    deleteSegment,
  } = useDonorSegments(nonprofitId);
  const [segmentName, setSegmentName] = useState('');
  const [expandedSection, setExpandedSection] = useState<string | null>(null);
  const fiscalYearStartMonth = useFiscalYearStartMonth(nonprofitId);

  // ── Group donations into donors + score them ────────────────────
  const scoredDonors = useMemo(() => aggregateAndScoreDonors(donations), [donations]);

  // ── Get all unique sources ─────────────────────────────────────
  const allSources = useMemo(() => {
    const s = new Set<string>();
    scoredDonors.forEach((d) => d.sources?.forEach((src) => s.add(src)));
    return [...s];
  }, [scoredDonors]);

  // ── Apply filters ──────────────────────────────────────────────
  const filteredDonors = useMemo(() => {
    return scoredDonors.filter((donor) =>
      donorMatchesFilters(donor, filters, { fiscalYearStartMonth }),
    );
  }, [scoredDonors, filters, fiscalYearStartMonth]);

  // Which fiscal year LYBUNT/SYBUNT were computed against. Shown next to the
  // count so an org on a non-calendar year can see at a glance that the default
  // is wrong for them, instead of trusting a silently mis-anchored list.
  const fiscalYearLabel = useMemo(
    () => formatFiscalYear(fiscalYearOf(new Date(), fiscalYearStartMonth), fiscalYearStartMonth),
    [fiscalYearStartMonth],
  );

  // ── Segment stats ──────────────────────────────────────────────
  const segmentStats = useMemo(
    () => ({
      count: filteredDonors.length,
      totalGiving: filteredDonors.reduce((s, d) => s + d.totalGiven, 0),
      avgScore:
        filteredDonors.length > 0
          ? Math.round(
              filteredDonors.reduce((s, d) => s + (d.affinity?.score || 0), 0) /
                filteredDonors.length,
            )
          : 0,
      pctOfTotal:
        scoredDonors.length > 0
          ? Math.round((filteredDonors.length / scoredDonors.length) * 100)
          : 0,
    }),
    [filteredDonors, scoredDonors],
  );

  // ── Actions ────────────────────────────────────────────────────
  const resetFilters = useCallback(() => {
    setFilters({ ...DEFAULT_FILTERS });
  }, []);

  const saveSegment = useCallback(() => {
    const label = segmentName.trim() || describeStoredSegment(filters);
    if (!label) return;
    persistSegment(label, { ...filters }, filteredDonors.length);
    setSegmentName('');
  }, [segmentName, filters, filteredDonors.length, persistSegment]);

  const exportCSV = useCallback(() => {
    exportDonorsToCSV(filteredDonors, segmentName);
  }, [filteredDonors, segmentName]);

  const isFiltered = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  const toggleArrayFilter = (key: string, value: string) => {
    setFilters((prev) => ({
      ...prev,
      [key]: prev[key].includes(value)
        ? prev[key].filter((v) => v !== value)
        : [...prev[key], value],
    }));
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Board 29: Left = Segments as sentences with live counts; Right = New segment */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'flex-start' }}>
        <SegmentActions
          scoredDonors={scoredDonors}
          fiscalYearStartMonth={fiscalYearStartMonth}
          setFilters={(next) => setFilters({ ...DEFAULT_FILTERS, ...next })}
          savedSegments={savedSegments}
          onDeleteSegment={deleteSegment}
        />

        <FilterPanel
          filters={filters}
          setFilters={setFilters}
          allSources={allSources}
          isFiltered={isFiltered}
          resetFilters={resetFilters}
          toggleArrayFilter={toggleArrayFilter}
          expandedSection={expandedSection}
          setExpandedSection={setExpandedSection}
          segmentName={segmentName}
          setSegmentName={setSegmentName}
          saveSegment={saveSegment}
          exportCSV={exportCSV}
          matchCount={segmentStats.count}
        />
      </div>

      {/* Matching donor list */}
      <ResultsPanel
        filteredDonors={filteredDonors}
        segmentStats={segmentStats}
        fiscalYearLabel={filters.givingRecency ? fiscalYearLabel : undefined}
      />
    </div>
  );
};

export default DonorSegmentBuilder;
