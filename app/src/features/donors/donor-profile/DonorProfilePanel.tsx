import React, { useMemo } from 'react';
import { motion, MotionConfig } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import { typography } from '@styles/tokens';
import ProfileIdentity from './ProfileIdentity';
import ProfileHeader from './ProfileHeader';
import DonorBriefGenerator, { type DonorDonationRow } from '../DonorBriefGenerator';
import { tideRise } from '../motion';
import { DONOR_WORKSPACE_TOKENS as T } from '../donorWorkspaceTokens';
import { DONORS_ACCENT } from '../donorsAccent';
import {
  ActivityTimeline,
  FollowUpList,
  LogInteractionForm,
  buildActivityEntries,
  donorKeyFor,
  donorLabelFor,
  useDonorActivity,
} from '../donor-activity';

interface DonorProfileRecord {
  id?: string;
  name?: string;
  email?: string;
  orgName?: string;
  sources?: string[];
  [key: string]: unknown;
}

interface DonorProfilePanelProps {
  donor: DonorProfileRecord;
  donations: unknown[];
  onBack: () => void;
  nonprofitId?: string;
}

/**
 * The person sheet (Board 28), hosted in a GlassSheet by the Directory.
 *
 * Holds everything that is a fact about this person in one reading order:
 *   1. Identity, contact details, giving stats, and What Phil knows (`ProfileIdentity`)
 *   2. Notes, calls, gifts, and tasks in a unified stream (`ActivityTimeline` + `LogInteractionForm`)
 *   3. Tasks / follow-ups for this person (`FollowUpList`, also surfaced on Home under Needs you)
 *   4. Pre-meeting Donor Brief (`DonorBriefGenerator`, moved here from the Outreach tab bar)
 */
const DonorProfilePanel = ({ donor, donations, onBack, nonprofitId }: DonorProfilePanelProps) => {
  const sources: string[] = Array.isArray(donor?.sources) ? donor.sources : [];
  const donorKey = useMemo(() => donorKeyFor(donor), [donor]);
  const donorLabel = useMemo(() => donorLabelFor(donor), [donor]);

  const activity = useDonorActivity(nonprofitId, donorKey, donorLabel);
  const { interactions, allTasks } = activity;

  const entries = useMemo(
    () =>
      buildActivityEntries({
        donorKey,
        donations,
        interactions,
        tasks: allTasks.filter((t) => t.donor_key === donorKey),
      }),
    [donorKey, donations, interactions, allTasks],
  );

  return (
    <MotionConfig reducedMotion="user">
      <motion.div
        variants={tideRise}
        initial="hidden"
        animate="show"
        style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <button
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '0.35rem 0',
              fontSize: typography.base,
              fontWeight: typography.bold,
              color: T.accent,
            }}
          >
            <ArrowLeft size={16} /> Back to donors
          </button>

          <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem' }}>
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 800,
                letterSpacing: '0.12em',
                color: DONORS_ACCENT,
                textTransform: 'uppercase',
              }}
            >
              THE PERSON
            </span>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: T.muted }}>
              brief, notes and tasks live here
            </span>
          </div>
        </div>

        <ProfileHeader name={donor?.name || ''} orgName={donor?.orgName} sources={sources} />

        <ProfileIdentity donor={donor} nonprofitId={nonprofitId} />

        <ActivityTimeline
          entries={entries}
          loading={activity.loading}
          action={
            <LogInteractionForm
              enabled={Boolean(nonprofitId && donorKey)}
              onSave={activity.logInteraction}
            />
          }
        />

        <FollowUpList
          followUps={activity.followUps}
          onComplete={activity.completeFollowUp}
          onAdd={activity.addFollowUp}
          enabled={Boolean(nonprofitId && donorKey)}
        />

        <DonorBriefGenerator
          donations={donations as DonorDonationRow[]}
          nonprofitId={nonprofitId}
        />

        {activity.error && (
          <p
            style={{ margin: 0, fontSize: '0.78rem', fontWeight: 700, color: T.danger }}
            role="alert"
          >
            {activity.error}
          </p>
        )}
      </motion.div>
    </MotionConfig>
  );
};

export default DonorProfilePanel;
