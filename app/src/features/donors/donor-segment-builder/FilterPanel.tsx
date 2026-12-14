import React from 'react';
import { Layers, Clock, DollarSign, Heart, RefreshCw, Download } from 'lucide-react';
import { TIERS } from '@lib/algorithms/affinityScoring';
import { colors } from '@styles/tokens';
import { GlassCard } from '@components/ui/glass';
import { DONORS_ACCENT } from '../donorsAccent';
import { DONOR_WORKSPACE_TOKENS as T, ON_ACCENT } from '../donorWorkspaceTokens';
import { describeStoredSegment } from '../donor-segment-chips/segmentMatch';
import FiscalYearSection from './FiscalYearSection';
import { FilterChip, RangeInput, SectionToggle } from './FilterControls';
import { TierIcon } from '../tierIcon';

interface FilterPanelProps {
  filters;
  setFilters;
  allSources: string[];
  isFiltered: boolean;
  resetFilters: () => void;
  toggleArrayFilter: (key: string, value: string) => void;
  expandedSection: string | null;
  setExpandedSection: (section: string | null) => void;
  segmentName: string;
  setSegmentName: (name: string) => void;
  saveSegment: () => void;
  exportCSV: () => void;
  matchCount: number;
}

const FilterPanel = ({
  filters,
  setFilters,
  allSources,
  isFiltered,
  resetFilters,
  toggleArrayFilter,
  expandedSection,
  setExpandedSection,
  segmentName,
  setSegmentName,
  saveSegment,
  exportCSV,
  matchCount,
}: FilterPanelProps) => {
  const sectionProps = { expandedSection, setExpandedSection };

  return (
    <GlassCard accent={DONORS_ACCENT} padding="1.25rem" style={{ flex: '1 1 320px' }}>
      <section
        aria-label="New segment"
        style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.72rem',
            color: T.muted,
          }}
        >
          <strong style={{ color: DONORS_ACCENT, letterSpacing: '0.1em' }}>NEW SEGMENT</strong>
          <span>say it, Phil writes the rule</span>
        </div>

        <p style={{ margin: 0, fontSize: '0.8rem', color: T.ink }}>
          Describe who you mean. Phil turns it into a rule and shows you who matches before anything
          is saved.
        </p>

        <label htmlFor="seg-ask" style={{ fontSize: '0.76rem', fontWeight: 700, color: T.ink }}>
          Who do you mean?
        </label>
        <input
          id="seg-ask"
          type="text"
          value={segmentName}
          onChange={(e) => setSegmentName(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && saveSegment()}
          placeholder="People who gave $1,000 or more, ever"
          style={{
            height: '2.3rem',
            padding: '0 0.7rem',
            borderRadius: '10px',
            border: `1px solid ${T.borderStrong}`,
            background: T.card,
            fontSize: '0.84rem',
            color: T.ink,
          }}
        />

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '0.65rem 0.8rem',
            borderRadius: '12px',
            background: T.inkWash,
          }}
        >
          <div style={{ flex: 1, fontSize: '0.75rem', color: T.muted }}>
            <strong style={{ display: 'block', fontSize: '0.85rem', color: T.ink }}>
              {matchCount} {matchCount === 1 ? 'person matches' : 'people match'}
            </strong>
            Rule: {describeStoredSegment(filters)}
          </div>
          {isFiltered && (
            <button
              type="button"
              onClick={resetFilters}
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: colors.error,
                fontSize: '0.75rem',
                fontWeight: 700,
              }}
            >
              Reset
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={saveSegment}
            style={{
              height: '2.2rem',
              padding: '0 1rem',
              borderRadius: '999px',
              border: 'none',
              background: DONORS_ACCENT,
              color: ON_ACCENT,
              fontSize: '0.78rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Save segment
          </button>
          <button
            type="button"
            onClick={exportCSV}
            style={{
              height: '2.2rem',
              padding: '0 0.85rem',
              borderRadius: '999px',
              border: `1px solid ${T.borderStrong}`,
              background: 'transparent',
              color: T.ink,
              fontSize: '0.78rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            <Download size={13} /> Export CSV
          </button>
        </div>

        <div style={{ marginTop: '0.2rem', borderTop: `1px solid ${T.borderSubtle}` }}>
          <SectionToggle id="amount" label="Giving Amount" icon={DollarSign} {...sectionProps} />
          {expandedSection === 'amount' && (
            <div style={{ padding: '0.6rem 0' }}>
              <RangeInput
                label="Total Giving Range ($)"
                value={filters.amountRange}
                onChange={(v) => setFilters((prev) => ({ ...prev, amountRange: v }))}
              />
            </div>
          )}

          <SectionToggle id="frequency" label="Gift Frequency" icon={RefreshCw} {...sectionProps} />
          {expandedSection === 'frequency' && (
            <div style={{ padding: '0.6rem 0' }}>
              <RangeInput
                label="Number of Gifts"
                value={filters.giftCountRange}
                onChange={(v) => setFilters((prev) => ({ ...prev, giftCountRange: v }))}
              />
            </div>
          )}

          <SectionToggle id="recency" label="Recency (Days)" icon={Clock} {...sectionProps} />
          {expandedSection === 'recency' && (
            <div style={{ padding: '0.6rem 0' }}>
              <RangeInput
                label="Days Since Last Gift"
                value={filters.recencyDays}
                onChange={(v) => setFilters((prev) => ({ ...prev, recencyDays: v }))}
              />
            </div>
          )}

          <FiscalYearSection
            filters={filters}
            setFilters={setFilters}
            expandedSection={expandedSection ?? ''}
            sectionProps={sectionProps}
          />

          <SectionToggle id="affinity" label="Affinity Tier" icon={Heart} {...sectionProps} />
          {expandedSection === 'affinity' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', padding: '0.6rem 0' }}>
              {Object.entries(TIERS).map(([key, tier]) => (
                <FilterChip
                  key={key}
                  label={
                    <>
                      <TierIcon name={tier.icon} size={13} color={tier.color} /> {tier.label}
                    </>
                  }
                  active={filters.affinityTiers.includes(key)}
                  color={tier.color}
                  onClick={() => toggleArrayFilter('affinityTiers', key)}
                  onRemove={() => toggleArrayFilter('affinityTiers', key)}
                />
              ))}
            </div>
          )}

          <SectionToggle id="source" label="Data Source" icon={Layers} {...sectionProps} />
          {expandedSection === 'source' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', padding: '0.6rem 0' }}>
              {allSources.map((source) => (
                <FilterChip
                  key={source}
                  label={source}
                  active={filters.sources.includes(source)}
                  onClick={() => toggleArrayFilter('sources', source)}
                  onRemove={() => toggleArrayFilter('sources', source)}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </GlassCard>
  );
};

export default FilterPanel;
