import { useMemo, useState } from 'react';
import { Megaphone, Plus, MailOpen, Users, Sparkles, MousePointerClick } from 'lucide-react';
import { slugifyOrgName } from '@lib/publicProfileRoutes';
import {
  classifyOrgRolloutRing,
  resolveOrgFeatureFlagsForRing,
  useOrgFeatureFlags,
} from '@features/feature-flags';
import { volunteerSignupUrl } from '@features/volunteer-public';
import { FONT } from './promote-subtab/constants';
import type { PromoteNonprofit } from './promote-subtab/types';
import { usePromoteStats } from './promote-subtab/usePromoteStats';
import { StatTile } from '@components/ui';
import SignupPageCard from './promote-subtab/SignupPageCard';
import SocialSharingCard from './promote-subtab/SocialSharingCard';
import CampaignsCard from './promote-subtab/CampaignsCard';
import PhoneQuestionnaireDispatchCard from './promote-subtab/PhoneQuestionnaireDispatchCard';
import { OpportunityCreateSheet } from './blueprint/OpportunityCreateSheet';

interface PromoteSubtabProps {
  nonprofit?: PromoteNonprofit;
}

/**
 * Recruitment: the address a nonprofit hands out, and what happened on it.
 *
 * T082 found this tab to be a facade. The address it printed had no route, the
 * QR, embed and preview buttons had no handlers, and the stat row implied a
 * measured funnel while counting unrelated events. The route now exists
 * (`@features/volunteer-public`), the three buttons open real panels, the
 * header action opens the same create sheet the rest of the workspace uses, and
 * every number is of this funnel. The one thing still missing is written down
 * rather than faked: a stranger cannot be captured without an account, because
 * `volunteer_signups.profile_id` is required, and fixing that is a red-tier
 * change. See `src/features/volunteer-public/README.md`.
 */
const PromoteSubtab = ({ nonprofit }: PromoteSubtabProps) => {
  const nonprofitId = nonprofit?.id;
  const { stats, campaigns, loading, error, refresh } = usePromoteStats(nonprofitId);
  const [createOpen, setCreateOpen] = useState(false);
  const flagState = useOrgFeatureFlags(nonprofitId);
  const phoneQuestionnaireEnabled = useMemo(() => {
    if (!nonprofitId || flagState.error) return false;
    const explicit = flagState.getOverride('forms.phone_questionnaire');
    if (typeof explicit === 'boolean') return explicit;
    const ringFlags = resolveOrgFeatureFlagsForRing([], classifyOrgRolloutRing(nonprofitId));
    return ringFlags['forms.phone_questionnaire'] === true;
  }, [flagState, nonprofitId]);

  // The route parameter, resolved by the SAME slugifier the public route uses
  // to resolve it back to an organization. The old inline expression here was a
  // near-copy that stripped characters differently, so even once a route
  // existed some organizations would not have resolved.
  const orgRef = useMemo(
    () => slugifyOrgName(nonprofit?.name) || nonprofitId || '',
    [nonprofit?.name, nonprofitId],
  );
  const origin = typeof window === 'undefined' ? undefined : window.location.origin;
  const signupUrl = useMemo(() => volunteerSignupUrl(orgRef, origin), [orgRef, origin]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', fontFamily: FONT }}>
      {/* Spin animation for loader */}
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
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
              fontSize: '1.15rem',
              fontWeight: '800',
              color: 'var(--ml-color-text-primary, #1a1a1a)',
              fontFamily: FONT,
              letterSpacing: '-0.01em',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <Megaphone size={20} color="var(--ml-accent-volunteers, #7c3aed)" />
            Recruit Volunteers
          </h3>
          <p
            style={{
              margin: 0,
              marginTop: '0.35rem',
              fontSize: '0.85rem',
              color: 'var(--ml-color-text-muted, #666)',
              fontFamily: FONT,
              lineHeight: '1.5',
            }}
          >
            Post a role, then share your volunteer page. Anyone can open it without an account.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          disabled={!nonprofitId}
          style={{
            padding: '0.6rem 1.2rem',
            background: 'var(--ml-accent-volunteers, #7c3aed)',
            color: '#fff',
            border: 'none',
            borderRadius: '10px',
            fontSize: '0.8rem',
            fontWeight: '700',
            cursor: nonprofitId ? 'pointer' : 'not-allowed',
            opacity: nonprofitId ? 1 : 0.5,
            fontFamily: FONT,
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            boxShadow: '0 2px 8px rgba(124,58,237,0.2)',
          }}
        >
          <Plus size={16} />
          New Opportunity
        </button>
      </div>

      {/* Recruitment stats. Every one of these is of the volunteer funnel. */}
      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <StatTile
          label="New volunteers (30 days)"
          value={stats.newVolunteers}
          icon={Users}
          accent="var(--ml-accent-volunteers, #7c3aed)"
          loading={loading}
        />
        <StatTile
          label="Volunteer page views (30 days)"
          value={stats.pageViews}
          icon={MousePointerClick}
          accent="var(--ml-color-info, #3b82f6)"
          loading={loading}
        />
        <StatTile
          label="Messages started (30 days)"
          value={stats.enquiries}
          icon={MailOpen}
          accent="var(--ml-color-success, #10b981)"
          loading={loading}
        />
        <StatTile
          label="Open opportunities"
          value={stats.activeOpportunities}
          icon={Sparkles}
          accent="var(--ml-accent-volunteers, #7c3aed)"
          loading={loading}
        />
      </div>

      <SignupPageCard
        signupUrl={signupUrl}
        orgRef={orgRef}
        orgName={nonprofit?.name}
        origin={origin}
      />

      <SocialSharingCard nonprofit={nonprofit} signupUrl={signupUrl} />

      <CampaignsCard loading={loading} campaigns={campaigns} error={error} />

      {phoneQuestionnaireEnabled && <PhoneQuestionnaireDispatchCard nonprofitId={nonprofitId} />}

      <OpportunityCreateSheet
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        nonprofitId={nonprofitId}
        onCreated={refresh}
      />
    </div>
  );
};

export default PromoteSubtab;
