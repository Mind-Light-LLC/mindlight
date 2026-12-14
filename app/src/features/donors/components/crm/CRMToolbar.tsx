import React from 'react';
import { motion } from 'framer-motion';
import { Download, Upload, Cloud, Users } from 'lucide-react';
import { colors, typography, radius } from '@styles/tokens';
import { DONOR_WORKSPACE_TOKENS as T } from '../../donorWorkspaceTokens';
import {
  DONORS_ACCENT,
  DONORS_ACCENT_SOFT_BG,
  DONORS_ACCENT_SOFT_BORDER,
} from '../../donorsAccent';

/**
 * THEME NOTE. This toolbar previously painted its secondary text with
 * `--ml-color-text-secondary`, `--ml-color-text-faint` and
 * `--ml-color-text-disabled`. None of those three variables is defined anywhere
 * in the repo, so their light-arm literals (#666, #aaa, #bbb) won in every
 * scene and this row stayed a light-mode artifact on the evening ground. They
 * are now the real scene-flipped tokens from donorWorkspaceTokens, which is the
 * same fix the rest of the workspace already took.
 */

const CRMToolbar = ({
  donors,
  filteredDonors,
  sfConnected,
  syncing,
  handleSalesforceSync,
  onImportCSV,
  handleExport,
  groupHouseholds = false,
  onToggleGroupHouseholds,
}) => {
  const exportDisabled = filteredDonors.length === 0;

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '1rem',
      }}
    >
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: typography['3xl'],
            fontWeight: typography.bold,
            color: T.ink,
            letterSpacing: '-0.5px',
          }}
        >
          Donor Directory
        </h3>
        <p style={{ margin: '0.25rem 0 0 0', fontSize: typography.sm, color: T.muted }}>
          {filteredDonors.length} donors • $
          {donors.reduce((s, d) => s + d.totalGiven, 0).toLocaleString()} total contributed
        </p>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
        {/* View mode, not an action: households collapse into one row when on. */}
        {onToggleGroupHouseholds && (
          <button
            type="button"
            onClick={() => onToggleGroupHouseholds(!groupHouseholds)}
            aria-pressed={groupHouseholds}
            title="Show a couple as one row instead of two, so they are thanked once."
            style={{
              padding: '0.55rem 0.9rem',
              background: groupHouseholds ? T.accentSoft : 'transparent',
              border: `1px solid ${groupHouseholds ? DONORS_ACCENT_SOFT_BORDER : colors.overlay8}`,
              borderRadius: radius.base,
              color: groupHouseholds ? T.accent : T.muted,
              fontFamily: 'inherit',
              fontSize: typography.sm,
              fontWeight: typography.bold,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Users size={14} aria-hidden />
            Group households
          </button>
        )}

        {/* Salesforce Sync (neutral secondary action; the workspace accent is rose) */}
        {sfConnected && (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={handleSalesforceSync}
            disabled={syncing}
            style={{
              padding: '0.55rem 1rem',
              background: 'transparent',
              border: `1px solid ${colors.overlay8}`,
              borderRadius: radius.base,
              color: syncing ? T.faint : T.muted,
              fontSize: typography.sm,
              fontWeight: typography.bold,
              cursor: syncing ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Cloud size={14} />
            {syncing ? 'Syncing…' : 'Sync Salesforce'}
          </motion.button>
        )}

        {/* Import Donor List: primary CTA in the workspace's own rose accent
            (green stays reserved for financial/success semantics) */}
        <button
          onClick={onImportCSV}
          style={{
            padding: '0.7rem 1.4rem',
            background: DONORS_ACCENT_SOFT_BG,
            border: `1px solid ${DONORS_ACCENT_SOFT_BORDER}`,
            borderRadius: radius.lg,
            color: DONORS_ACCENT,
            fontSize: typography.md,
            fontWeight: typography.bold,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Upload size={18} />
          Import Donor List
        </button>

        {/* Export */}
        <button
          onClick={handleExport}
          disabled={exportDisabled}
          title={
            exportDisabled
              ? 'Export becomes available once donors are imported.'
              : 'Download donors as CSV'
          }
          style={{
            padding: '0.55rem 1rem',
            background: 'transparent',
            border: `1px solid ${colors.overlay8}`,
            borderRadius: radius.base,
            color: exportDisabled ? T.faint : T.muted,
            fontSize: typography.sm,
            fontWeight: typography.bold,
            cursor: exportDisabled ? 'not-allowed' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            opacity: exportDisabled ? 0.7 : 1,
          }}
        >
          <Download size={14} />
          Export
        </button>
      </div>
    </div>
  );
};

export default CRMToolbar;
