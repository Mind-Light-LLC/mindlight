import React, { useEffect, useState } from 'react';
import { Plus, Sun, Moon, Sparkles, PanelRightOpen, Building2 } from 'lucide-react';
import { ToastProvider } from '@components/ui/Toast';
import { CampaignBlueprintSheet, CampaignCard } from '@features/campaigns';
import { DASHBOARD_TAB_ACCENTS } from '@features/phil';
import { typography } from '@styles/tokens';
import { CAMPAIGN_PREVIEW_ORG_FIXTURES } from './campaignBlueprintPreviewFixtures';

type Scene = 'morning' | 'evening';
type OrgKey = 'foodbank' | 'youth';

const noop = (): void => {};

function PreviewStudioRail({
  orgName,
  teamSizeLabel,
  orgKey,
  scene,
  accent,
  onSelectOrg,
  onToggleScene,
  onOpenSheet,
}: {
  orgName: string;
  teamSizeLabel: string;
  orgKey: OrgKey;
  scene: Scene;
  accent: string;
  onSelectOrg: (key: OrgKey) => void;
  onToggleScene: () => void;
  onOpenSheet: () => void;
}): JSX.Element {
  return (
    <aside
      style={{
        borderRight: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.08))',
        padding: '1.25rem 0.95rem',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: 'var(--ml-color-bg-elevated, rgba(255,253,248,0.75))',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        <div style={{ padding: '0.2rem 0.4rem' }}>
          <div
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--ml-color-text-muted, #64748b)',
            }}
          >
            Mind Light Studio
          </div>
          <div
            style={{
              marginTop: '0.25rem',
              fontSize: '0.95rem',
              fontWeight: 800,
              color: 'var(--ml-color-text-primary, #0f172a)',
            }}
          >
            {orgName}
          </div>
          <div style={{ fontSize: '0.73rem', color: 'var(--ml-color-text-muted, #64748b)' }}>
            {teamSizeLabel}
          </div>
        </div>
        <nav
          aria-label="Workspace tabs"
          style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}
        >
          {['Phil', 'Campaigns', 'Programs', 'Grants', 'Donors', 'Finance'].map((tab) => {
            const active = tab === 'Campaigns';
            return (
              <div
                key={tab}
                style={{
                  padding: '0.52rem 0.75rem',
                  borderRadius: '11px',
                  fontSize: '0.84rem',
                  fontWeight: active ? 700 : 500,
                  background: active
                    ? `color-mix(in srgb, ${accent} 12%, transparent)`
                    : 'transparent',
                  color: active ? accent : 'var(--ml-color-text-muted)',
                }}
              >
                {tab}
              </div>
            );
          })}
        </nav>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
          padding: '0.75rem',
          borderRadius: '16px',
          border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
          background: 'var(--ml-color-bg-app, #fff)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.68rem',
            fontWeight: 700,
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            color: 'var(--ml-color-text-muted, #64748b)',
          }}
        >
          <Building2 size={12} />
          Switch Nonprofit
        </div>
        {(['foodbank', 'youth'] as const).map((key) => {
          const active = orgKey === key;
          return (
            <button
              key={key}
              type="button"
              data-testid={`switch-org-${key}`}
              onClick={() => onSelectOrg(key)}
              style={{
                textAlign: 'left',
                padding: '0.45rem 0.6rem',
                borderRadius: '10px',
                border: active
                  ? `1.5px solid ${accent}`
                  : '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.1))',
                background: active
                  ? `color-mix(in srgb, ${accent} 10%, transparent)`
                  : 'transparent',
                color: 'var(--ml-color-text-primary, #0f172a)',
                fontSize: '0.76rem',
                fontWeight: active ? 700 : 500,
                cursor: 'pointer',
              }}
            >
              {CAMPAIGN_PREVIEW_ORG_FIXTURES[key].shortLabel}
            </button>
          );
        })}
        <div style={{ display: 'flex', gap: '0.35rem', marginTop: '0.2rem' }}>
          <button
            type="button"
            onClick={onToggleScene}
            style={{
              flex: 1,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.5rem',
              borderRadius: '9px',
              border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.12))',
              background: 'transparent',
              color: 'var(--ml-color-text-primary, #0f172a)',
              fontSize: '0.73rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {scene === 'morning' ? <Sun size={13} /> : <Moon size={13} />}
            {scene === 'morning' ? 'Morning' : 'Evening'}
          </button>
          <button
            type="button"
            onClick={onOpenSheet}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0.4rem 0.55rem',
              borderRadius: '9px',
              border: 'none',
              background: accent,
              color: '#fff',
              cursor: 'pointer',
            }}
            title="Open New Campaign side sheet"
          >
            <PanelRightOpen size={14} />
          </button>
        </div>
      </div>
    </aside>
  );
}

/**
 * Dev-only Apple/Tesla-grade studio route `/__previews/campaign-blueprint`
 * mounting the real production `CampaignBlueprintSheet` side drawer and
 * `CampaignCard` grid against in-memory fixtures (zero DB reads/writes).
 */
export default function CampaignBlueprintPreviewPage(): JSX.Element {
  const params = new URLSearchParams(window.location.search);
  const initialScene: Scene = params.get('scene') === 'evening' ? 'evening' : 'morning';
  const initialOrg: OrgKey = params.get('org') === 'youth' ? 'youth' : 'foodbank';

  const [scene, setScene] = useState<Scene>(initialScene);
  const [orgKey, setOrgKey] = useState<OrgKey>(initialOrg);
  const [sheetOpen, setSheetOpen] = useState(true);
  const [createdByOrg, setCreatedByOrg] = useState<Record<OrgKey, Array<Record<string, unknown>>>>({
    foodbank: [],
    youth: [],
  });

  const fixture = CAMPAIGN_PREVIEW_ORG_FIXTURES[orgKey];
  const campaigns = [...createdByOrg[orgKey], ...fixture.existingCampaigns];
  const accent = DASHBOARD_TAB_ACCENTS.campaigns;

  useEffect(() => {
    const root = document.documentElement;
    const prev = root.getAttribute('data-ml-scene');
    root.setAttribute('data-ml-scene', scene);
    return () => {
      if (prev === null) root.removeAttribute('data-ml-scene');
      else root.setAttribute('data-ml-scene', prev);
    };
  }, [scene]);

  const handleSave = (formData: Record<string, unknown>): void => {
    const record: Record<string, unknown> = {
      id: `draft-${Date.now()}`,
      name: typeof formData.name === 'string' ? formData.name : 'New campaign',
      description:
        (typeof formData.impactStatement === 'string' && formData.impactStatement) ||
        (typeof formData.description === 'string' && formData.description) ||
        '',
      status: typeof formData.status === 'string' ? formData.status : 'planning',
      goal: typeof formData.goal === 'number' ? formData.goal : Number(formData.goal) || 10000,
      raised: 0,
      donorCount: 0,
      grantCount: 0,
      campaign_type: typeof formData.campaignType === 'string' ? formData.campaignType : 'program',
    };
    setCreatedByOrg((prev) => ({
      ...prev,
      [orgKey]: [record, ...prev[orgKey]],
    }));
  };

  return (
    <ToastProvider>
      <div
        data-ml-scene={scene}
        data-testid="campaign-blueprint-preview"
        style={{
          minHeight: '100vh',
          background: 'var(--ml-color-bg-app, #faf6ea)',
          color: 'var(--ml-color-text-primary, #0f172a)',
          fontFamily: typography.family,
          display: 'grid',
          gridTemplateColumns: '216px minmax(0, 1fr)',
        }}
      >
        <PreviewStudioRail
          orgName={fixture.understanding.orgName}
          teamSizeLabel={fixture.understanding.teamSizeLabel}
          orgKey={orgKey}
          scene={scene}
          accent={accent}
          onSelectOrg={setOrgKey}
          onToggleScene={() => setScene((prev) => (prev === 'morning' ? 'evening' : 'morning'))}
          onOpenSheet={() => setSheetOpen(true)}
        />

        {/* Real Campaigns Workspace Canvas behind the Side Sheet */}
        <main style={{ padding: '2rem 2.25rem', maxWidth: '1120px', width: '100%' }}>
          <header
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: '1rem',
              marginBottom: '1.5rem',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'Fraunces, Georgia, serif',
                  fontSize: '2rem',
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                }}
              >
                Campaigns
              </h1>
              <p
                style={{
                  margin: '0.35rem 0 0',
                  fontSize: '0.92rem',
                  color: 'var(--ml-color-text-muted, #64748b)',
                }}
              >
                Fundraising appeals, program goals, and multi-stage initiatives curated for{' '}
                {fixture.understanding.orgName}.
              </p>
            </div>
            <button
              type="button"
              data-testid="open-new-campaign-sheet"
              onClick={() => setSheetOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.62rem 1.1rem',
                borderRadius: '999px',
                border: 'none',
                background: accent,
                color: '#ffffff',
                fontSize: '0.86rem',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: `0 8px 20px color-mix(in srgb, ${accent} 26%, transparent)`,
              }}
            >
              <Plus size={16} />
              New campaign
            </button>
          </header>

          {/* Living Org Understanding Banner */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1rem',
              padding: '0.9rem 1.15rem',
              borderRadius: '18px',
              marginBottom: '1.5rem',
              background: 'var(--ml-color-bg-elevated, rgba(255,255,255,0.8))',
              border: '1px solid var(--ml-color-border-subtle, rgba(15,23,42,0.08))',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <Sparkles size={16} color={accent} />
              <span style={{ fontSize: '0.85rem', color: 'var(--ml-color-text-muted)' }}>
                <strong style={{ color: 'var(--ml-color-text-primary, #0f172a)' }}>
                  Org understanding active:
                </strong>{' '}
                {fixture.understanding.causeLabel} · {fixture.understanding.pastCampaigns.length}{' '}
                reusable past campaigns · {fixture.programOptions.length} programs.
              </span>
            </div>
          </div>

          {/* Real Production CampaignCard Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
              gap: '1.15rem',
            }}
          >
            {campaigns.map((camp) => (
              <CampaignCard
                key={String(camp.id)}
                campaign={camp}
                onEdit={noop}
                onViewGrants={noop}
                onDelete={noop}
                onArchive={noop}
                onOpenDocument={noop}
                userPermissions={{ canEditCampaigns: true }}
              />
            ))}
          </div>
        </main>

        {/* Real Production Right-Anchored CampaignBlueprintSheet */}
        <CampaignBlueprintSheet
          key={orgKey}
          open={sheetOpen}
          onClose={() => setSheetOpen(false)}
          campaigns={campaigns}
          teamMembers={fixture.teamMembers}
          programOptions={fixture.programOptions}
          orgUnderstanding={fixture.understanding}
          onSave={handleSave}
          accent={accent}
        />
      </div>
    </ToastProvider>
  );
}
