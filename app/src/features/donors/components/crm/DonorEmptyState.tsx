import React from 'react';
import { motion } from 'framer-motion';
import { Upload, Users, Cloud, FileSpreadsheet } from 'lucide-react';
import { colors, typography, radius } from '@styles/tokens';
import { DONORS_ACCENT } from '../../donorsAccent';

interface DonorEmptyStateProps {
  onImportCSV: () => void;
  onConnectIntegrations?: () => void;
}

/**
 * Full empty state card shown when a nonprofit has zero donors.
 * Replaces the empty table + filter pills + search bar combination,
 * which otherwise looks broken on first run.
 *
 * ── Why this copy is worded the way it is ────────────────────────────────
 * This card used to promise that we would "auto-enrich each donor with giving
 * history, segmentation, and AI-generated briefs". None of those three was
 * automatic and one of them was not enrichment at all:
 *
 *   - giving history is READ OUT of their file, not added to it;
 *   - segments are built by the fundraiser in the segment builder;
 *   - a donor brief is generated one donor at a time, on click.
 *
 * All three surfaces exist and work. The lie was the word "auto", and a
 * first-run promise that resolves to nothing is the most expensive kind: the
 * fundraiser only finds out after they have handed us their donor file.
 *
 * So the copy below names only what the import itself does, and every clause
 * of it is backed by code in `overview/components/donor-importer`:
 *
 *   - one record per person, joined across every email column in the file
 *     (`contactResolver.ts`, and the `crm_contacts` lookup-then-update in
 *     finance-orchestrator, which matches on `alternate_emails` too)
 *   - the columns beyond name and amount survive the trip
 *     (`mappingFields.ts`, contact side and gift side)
 *
 * Deliberately NOT claimed here: that re-importing the same file updates its
 * GIFTS rather than duplicating them. The keys are content-derived and correct
 * (`importKey.ts`), but the conflict target only resolves if
 * `idx_donations_source_external_unique` (20260820200024) is live, and
 * migrations are applied by hand after a land. The person-level claim above
 * does not depend on it, because contact matching is a lookup-then-update and
 * needs no index to be correct. Add the gift sentence when someone has proven
 * that index by object on prod, not before.
 *
 * Segments and briefs are named as what they are: things that are there once
 * the donors are. If you change this copy, change it against those files.
 */
const DonorEmptyState: React.FC<DonorEmptyStateProps> = ({
  onImportCSV,
  onConnectIntegrations,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      style={{
        background: 'var(--ml-color-surface-card, #fff)',
        borderRadius: radius['4xl'],
        border: `1px solid ${colors.overlay6}`,
        padding: '4rem 2rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: '1.5rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Decorative soft background */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background:
            'radial-gradient(circle at 50% 0%, rgba(219,39,119,0.07) 0%, transparent 60%)',
          pointerEvents: 'none',
        }}
      />

      <div
        style={{
          width: '72px',
          height: '72px',
          borderRadius: '22px',
          background: 'linear-gradient(135deg, rgba(219,39,119,0.12), rgba(219,39,119,0.04))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1,
        }}
      >
        <Users size={32} color={DONORS_ACCENT} />
      </div>

      <div style={{ zIndex: 1, maxWidth: '520px' }}>
        <h3
          style={{
            margin: 0,
            fontSize: '1.35rem',
            fontWeight: typography.bold,
            color: 'var(--ml-color-text-primary, #1a1a1a)',
            letterSpacing: '-0.3px',
          }}
        >
          Import your donors to get started
        </h3>
        <p
          style={{
            margin: '0.6rem 0 0 0',
            fontSize: '0.92rem',
            color: 'var(--ml-color-text-muted, #666)',
            lineHeight: 1.6,
          }}
        >
          Upload a CSV export from the tools you use today, or sync a connected Salesforce. We build
          one record per person, join them across every email address in the file, and keep a second
          import of the same export from creating a second copy of anyone.
        </p>
        <p
          style={{
            margin: '0.5rem 0 0 0',
            fontSize: '0.85rem',
            color: 'var(--ml-color-text-muted, #666)',
            lineHeight: 1.6,
          }}
        >
          Once they are in, segments and donor briefs are yours to build on top of them.
        </p>
      </div>

      <div
        style={{
          display: 'flex',
          gap: '0.6rem',
          flexWrap: 'wrap',
          justifyContent: 'center',
          zIndex: 1,
          marginTop: '0.5rem',
        }}
      >
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onImportCSV}
          style={{
            padding: '0.75rem 1.4rem',
            background: DONORS_ACCENT,
            color: '#fff',
            border: 'none',
            borderRadius: radius.lg,
            fontSize: typography.md,
            fontWeight: typography.extrabold,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            boxShadow: '0 8px 20px rgba(219,39,119,0.25)',
          }}
        >
          <Upload size={16} />
          Import Donor List
        </motion.button>
        {onConnectIntegrations && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onConnectIntegrations}
            style={{
              padding: '0.75rem 1.4rem',
              background: 'var(--ml-color-surface-card, #fff)',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              border: `1px solid ${colors.overlay8}`,
              borderRadius: radius.lg,
              fontSize: typography.md,
              fontWeight: typography.bold,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <Cloud size={16} />
            Connect a Data Source
          </motion.button>
        )}
      </div>

      <div
        style={{
          marginTop: '1rem',
          padding: '1rem 1.25rem',
          background: colors.overlay2,
          border: `1px dashed ${colors.overlay8}`,
          borderRadius: radius.xl,
          maxWidth: '560px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '0.75rem',
          zIndex: 1,
        }}
      >
        <FileSpreadsheet
          size={18}
          color={colors.textTertiary}
          style={{ marginTop: '2px', flexShrink: 0 }}
        />
        <div
          style={{
            textAlign: 'left',
            fontSize: '0.78rem',
            color: 'var(--ml-color-text-muted, #666)',
            lineHeight: 1.55,
          }}
        >
          <strong style={{ color: 'var(--ml-color-text-primary, #1a1a1a)' }}>CSV tip:</strong> Send
          the whole export rather than a trimmed one. Mailing address, phone, constituent ID, fund,
          appeal and tribute all come through, and the mapping step matches your headers for you so
          you can correct anything it read wrong. The one column we need is{' '}
          <code style={{ fontFamily: 'inherit', color: 'var(--ml-color-text-primary, #1a1a1a)' }}>
            amount
          </code>
          .
        </div>
      </div>
    </motion.div>
  );
};

export default DonorEmptyState;
