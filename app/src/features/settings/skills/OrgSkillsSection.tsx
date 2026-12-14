/**
 * @module features/settings/skills/OrgSkillsSection
 *
 * Section 2 of the Skills settings panel: the skills program surface.
 *   - The built-in DOCUMENT skills (the recipe wave): each row shows the /slug,
 *     the goal, the org data it may cite, and whether it declines without data.
 *   - The org's OWN skills (built via /skill-builder in chat): list with status
 *     pill, enable/disable toggle, and remove. Creation deliberately does NOT
 *     live here: it rides the audited approve-to-commit channel in chat, so
 *     this section only manages lifecycle.
 *
 * Every skill, built-in or org-built, runs the same governed pipeline
 * (route -> gather -> draft -> verify -> deliver); the pipeline strip states
 * it once instead of per row. Reads/updates go through `philOrgSkillsApi`
 * (RLS-gated); every call fails soft so Settings never hard-crashes on a
 * fetch error. No `any`.
 */
import React from 'react';
import { philOrgSkillsApi, type PhilOrgSkillStatus, type PhilOrgSkillSummary } from '@api';
import { PHIL_RECIPE_SLASH_SKILLS, refreshOrgSlashSkills } from '@features/phil';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { SettingsCtaButton } from '../components/settingsUi';
import { SettingsSection } from '../shell/SettingsSection';
import { SETTINGS_THEME as T } from '../shell/settingsTheme';

const GOLD = '#8b6c2f';
const GOLD_WASH = 'rgba(212, 175, 55, 0.18)';

/** The one pipeline every skill runs; stated once, above both lists. */
function PipelineStrip() {
  const steps = ['Route', 'Gather', 'Draft', 'Verify', 'Deliver'];
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.4rem',
        padding: '0.7rem 1.1rem',
        borderBottom: `1px solid ${T.borderSubtle}`,
        fontSize: '0.72rem',
        color: T.muted,
      }}
    >
      {steps.map((step, index) => (
        <React.Fragment key={step}>
          {index > 0 ? <span aria-hidden>{'→'}</span> : null}
          <span style={{ fontWeight: 700, color: T.ink }}>{step}</span>
        </React.Fragment>
      ))}
      <span style={{ marginLeft: '0.35rem' }}>
        Every skill runs this pipeline. Facts must cite your data in Verify or they are removed.
      </span>
    </div>
  );
}

/** The gold /slug chip, matching the composer token treatment. */
function SlugChip({ slug }: { slug: string }) {
  return (
    <code
      style={{
        fontSize: '0.72rem',
        fontWeight: 700,
        color: GOLD,
        background: GOLD_WASH,
        borderRadius: 4,
        padding: '0.1rem 0.35rem',
      }}
    >
      /{slug}
    </code>
  );
}

function BuiltInRows() {
  return (
    <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
      {PHIL_RECIPE_SLASH_SKILLS.map((skill) => (
        <li
          key={skill.id}
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.2rem',
            padding: '0.7rem 1.1rem',
            borderBottom: `1px solid ${T.borderSubtle}`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: T.ink }}>
              {skill.label}
            </span>
            <SlugChip slug={skill.id} />
          </div>
          <span style={{ fontSize: '0.76rem', lineHeight: 1.5, color: T.muted }}>
            {skill.goal}.
            {skill.sources.length > 0
              ? ` Cites only: ${skill.sources.join(', ')}.`
              : ' Reads no org data.'}
            {skill.requiresGrounding ? ' Declines when there is no cited data to build from.' : ''}
          </span>
        </li>
      ))}
    </ul>
  );
}

function statusPill(status: PhilOrgSkillStatus): { label: string; color: string } {
  if (status === 'active') return { label: 'Active', color: '#2f7d4f' };
  if (status === 'draft') return { label: 'Draft', color: GOLD };
  return { label: 'Disabled', color: T.muted };
}

function OrgSkillRow({
  skill,
  canManage,
  busy,
  onToggle,
  onRemove,
}: {
  skill: PhilOrgSkillSummary;
  canManage: boolean;
  busy: boolean;
  onToggle: (skill: PhilOrgSkillSummary) => void;
  onRemove: (skill: PhilOrgSkillSummary) => void | Promise<void>;
}) {
  const pill = statusPill(skill.status);
  return (
    <li
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.25rem',
        padding: '0.7rem 1.1rem',
        borderBottom: `1px solid ${T.borderSubtle}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.82rem', fontWeight: 700, color: T.ink }}>{skill.title}</span>
        <SlugChip slug={skill.slug} />
        <span
          style={{
            fontSize: '0.66rem',
            fontWeight: 700,
            letterSpacing: '0.04em',
            textTransform: 'uppercase',
            color: pill.color,
          }}
        >
          {pill.label}
        </span>
        {canManage ? (
          <span style={{ marginLeft: 'auto', display: 'flex', gap: '0.4rem' }}>
            <SettingsCtaButton
              type="button"
              variant="secondary"
              size="compact"
              disabled={busy}
              onClick={() => onToggle(skill)}
            >
              {skill.status === 'active' ? 'Disable' : 'Enable'}
            </SettingsCtaButton>
            <SettingsCtaButton
              type="button"
              variant="destructive"
              size="compact"
              disabled={busy}
              onClick={() => void onRemove(skill)}
            >
              Remove
            </SettingsCtaButton>
          </span>
        ) : null}
      </div>
      <span style={{ fontSize: '0.76rem', lineHeight: 1.5, color: T.muted }}>
        {skill.description}
        {skill.status === 'active' ? ` Type /${skill.slug} in Phil's composer to run it.` : ''}
      </span>
    </li>
  );
}

export type OrgSkillsSectionProps = {
  nonprofitId?: string;
  canManage?: boolean;
};

export function OrgSkillsSection({ nonprofitId, canManage = true }: OrgSkillsSectionProps) {
  const confirm = useConfirmDialog();
  const [orgSkills, setOrgSkills] = React.useState<PhilOrgSkillSummary[]>([]);
  const [loaded, setLoaded] = React.useState(false);
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const reload = React.useCallback(async () => {
    if (!nonprofitId) {
      setLoaded(true);
      return;
    }
    try {
      const result = await philOrgSkillsApi.list(nonprofitId);
      if (!result.error) setOrgSkills(result.data);
    } catch {
      // Fail soft: the built-in list still renders.
    }
    setLoaded(true);
  }, [nonprofitId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const withRefresh = React.useCallback(
    async (skillId: string, run: () => Promise<{ ok: boolean }>) => {
      setBusyId(skillId);
      try {
        const outcome = await run();
        if (outcome.ok) {
          await reload();
          if (nonprofitId) void refreshOrgSlashSkills(nonprofitId);
        }
      } catch {
        // Fail soft; the row simply stays as it was.
      }
      setBusyId(null);
    },
    [reload, nonprofitId],
  );

  const toggle = React.useCallback(
    (skill: PhilOrgSkillSummary) => {
      const next: PhilOrgSkillStatus = skill.status === 'active' ? 'disabled' : 'active';
      void withRefresh(skill.id, () => philOrgSkillsApi.setStatus(skill.id, next));
    },
    [withRefresh],
  );

  const remove = React.useCallback(
    async (skill: PhilOrgSkillSummary) => {
      const confirmed = await confirm({
        title: 'Remove this skill?',
        message: `“/${skill.slug}” will be removed for your whole organization and disappear from Phil's composer. This cannot be undone.`,
        confirmLabel: 'Remove skill',
        cancelLabel: 'Keep skill',
        variant: 'danger',
      });
      if (!confirmed) return;
      void withRefresh(skill.id, () => philOrgSkillsApi.remove(skill.id));
    },
    [confirm, withRefresh],
  );

  return (
    <SettingsSection
      title="Document skills"
      description="Built-in document skills plus the ones your team builds in chat. Ask Phil to 'build me a skill' (or type /skill-builder) and approve the draft; it appears here and in the composer."
    >
      <PipelineStrip />
      <BuiltInRows />
      <div
        style={{
          padding: '0.7rem 1.1rem 0.35rem',
          fontSize: '0.62rem',
          fontWeight: 800,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: T.muted,
        }}
      >
        Built by your team
      </div>
      {orgSkills.length === 0 ? (
        <div style={{ padding: '0.4rem 1.1rem 1rem', fontSize: '0.78rem', color: T.muted }}>
          {loaded
            ? 'No custom skills yet. Describe one to Phil in chat and approve the draft to create it.'
            : 'Loading your custom skills…'}
        </div>
      ) : (
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {orgSkills.map((skill) => (
            <OrgSkillRow
              key={skill.id}
              skill={skill}
              canManage={canManage}
              busy={busyId === skill.id}
              onToggle={toggle}
              onRemove={remove}
            />
          ))}
        </ul>
      )}
    </SettingsSection>
  );
}
