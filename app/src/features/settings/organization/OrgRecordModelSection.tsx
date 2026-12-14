import { useState } from 'react';
import { Building2, ChevronDown, ChevronRight, Users } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_LABELS,
  normalizeSocialHandle,
  type SocialPlatform,
} from '@lib/orgRecord/wikidataOrgModel';
import {
  SettingsField,
  SettingsGroup,
  SettingsRow,
  SETTINGS_THEME as T,
  SETTINGS_TYPE as TY,
} from '../shell';
import { ChipList, ORG_GRID, ProvChip, orgBtn, orgS } from './orgRecordUiPrimitives';
import { OrgRecordIdentitySection } from './OrgRecordIdentitySection';
import { OrgRecordSeriesSection } from './OrgRecordSeriesSection';
import {
  useOrgRecordAssertions,
  type UseOrgRecordAssertionsResult,
} from './useOrgRecordAssertions';

type GroupP = { editable: boolean; assertions: UseOrgRecordAssertionsResult };

function OrgRecordGovernanceGroup({ editable, assertions }: GroupP) {
  const { governance: gov, savingKey, saveFact, closeFact } = assertions;
  const busy = savingKey !== null;
  const [role, setRole] = useState<'chief_executive' | 'chairperson' | null>(null);
  const [form, setForm] = useState({ name: '', start: '' });
  const [priorOpen, setPriorOpen] = useState(false);

  const submit = async () => {
    const clean = form.name.trim();
    if (!role || !clean) return;
    const start = form.start.trim() || undefined;
    if (
      await saveFact(
        {
          entityDomain: 'governance',
          fieldKey: `governance.${role}`,
          valueScalar: clean,
          valueStructured: { personName: clean, startDate: start },
          validFrom: start,
        },
        'Leadership transition recorded',
      )
    ) {
      setRole(null);
      setForm({ name: '', start: '' });
    }
  };
  const saveFounders = (f: string[]) =>
    f.length
      ? saveFact(
          {
            entityDomain: 'governance',
            fieldKey: 'governance.founders',
            valueScalar: f.join(', '),
            valueStructured: { founders: f },
          },
          'Founders saved',
        )
      : closeFact(
          { entityDomain: 'governance', fieldKey: 'governance.founders' },
          'Founders cleared',
        );

  return (
    <SettingsGroup
      title="Governance & leadership"
      description="Chief Executive (P169), Chairperson (P488), prior tenures, and founders (P112)."
    >
      {(['chief_executive', 'chairperson'] as const).map((k, idx) => {
        const ce = k === 'chief_executive';
        const cur = ce ? gov.currentChiefExecutive : gov.currentChairperson;
        return (
          <SettingsRow
            key={k}
            first={idx === 0}
            icon={ce ? <Users size={13} aria-hidden /> : <Building2 size={13} aria-hidden />}
            label={ce ? 'Chief executive (P169)' : 'Board chairperson (P488)'}
            description={
              cur ? `${cur.personName} (since ${cur.startDate ?? 'unknown'})` : 'Not recorded'
            }
            control={editable && orgBtn('Record transition', () => setRole(k), true)}
          />
        );
      })}
      {role && editable && (
        <div style={orgS.div} className="py-2">
          <div className={ORG_GRID}>
            <SettingsField
              id="org-transition-name"
              label={`New ${role === 'chief_executive' ? 'chief executive' : 'chairperson'}`}
              value={form.name}
              onChange={(v) => setForm((f) => ({ ...f, name: v }))}
              placeholder="Full name"
            />
            <SettingsField
              id="org-transition-start"
              label="Start date (P580)"
              value={form.start}
              onChange={(v) => setForm((f) => ({ ...f, start: v }))}
              placeholder="2025-05-01"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {orgBtn('Confirm transition', () => void submit(), false, busy || !form.name.trim())}
            {orgBtn('Cancel', () => setRole(null), true)}
          </div>
        </div>
      )}
      {gov.priorTenures.length > 0 && (
        <div style={orgS.div} className="py-2">
          <button
            type="button"
            aria-expanded={priorOpen}
            onClick={() => setPriorOpen((v) => !v)}
            style={{ ...TY.caption, color: T.muted }}
            className="bg-transparent border-0 p-0 inline-flex items-center gap-1 cursor-pointer"
          >
            {priorOpen ? (
              <ChevronDown size={14} aria-hidden />
            ) : (
              <ChevronRight size={14} aria-hidden />
            )}
            Prior tenures ({gov.priorTenures.length})
          </button>
          {priorOpen && (
            <ul style={{ color: T.muted, ...TY.caption }} className="mt-sm mb-0 pl-4">
              {gov.priorTenures.map((t) => (
                <li key={t.id}>
                  {t.personName} ({t.role === 'chief_executive' ? 'Chief Executive' : 'Chairperson'}
                  : {t.startDate ?? '?'} to {t.endDate ?? 'closed'})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div style={orgS.div} className="py-2">
        <ChipList
          id="org-founders-input"
          lbl="Founders (P112)"
          items={gov.founders}
          ph="Founder name"
          ed={editable}
          busy={busy}
          onSave={saveFounders}
        />
      </div>
    </SettingsGroup>
  );
}

function OrgRecordSocialsGroup({ editable, assertions }: GroupP) {
  const { factsByKey, savingKey, saveFact, closeFact } = assertions;
  const busy = savingKey !== null;
  const [draft, setDraft] = useState<Partial<Record<SocialPlatform, string>>>({});
  const [err, setErr] = useState<Partial<Record<SocialPlatform, string>>>({});
  const clear = (p: SocialPlatform) =>
    void closeFact(
      { entityDomain: 'identity', fieldKey: `identity.social.${p}` },
      `${SOCIAL_PLATFORM_LABELS[p]} cleared`,
    );
  const save = async (p: SocialPlatform) => {
    const key = `identity.social.${p}`;
    const row = factsByKey.get(key);
    const raw = (draft[p] ?? row?.value_scalar ?? '').trim();
    if (!raw) {
      if (row) clear(p);
      return;
    }
    const norm = normalizeSocialHandle(p, raw);
    if (!norm) {
      setErr((prev) => ({
        ...prev,
        [p]: `Enter a valid ${SOCIAL_PLATFORM_LABELS[p]} handle or profile URL.`,
      }));
      return;
    }
    setErr((prev) => ({ ...prev, [p]: undefined }));
    if (
      await saveFact(
        {
          entityDomain: 'identity',
          fieldKey: key,
          valueScalar: norm.identifier,
          valueStructured: norm,
        },
        `${SOCIAL_PLATFORM_LABELS[p]} saved`,
      )
    )
      setDraft((d) => ({ ...d, [p]: undefined }));
  };

  return (
    <SettingsGroup
      title="Official social accounts"
      description="Official channels normalized across all nine Wikidata social properties."
    >
      <div className="py-2">
        {SOCIAL_PLATFORMS.map((p, idx) => {
          const r = factsByKey.get(`identity.social.${p}`);
          const href =
            (typeof r?.value_structured?.url === 'string' && r.value_structured.url) ||
            (r?.value_scalar ? normalizeSocialHandle(p, r.value_scalar)?.url : '');
          const lbl = SOCIAL_PLATFORM_LABELS[p];
          const setVal = (v: string) => {
            setDraft((d) => ({ ...d, [p]: v }));
            setErr((e) => ({ ...e, [p]: undefined }));
          };
          return (
            <div
              key={p}
              style={idx ? orgS.div : undefined}
              className="py-2 flex flex-wrap gap-2 items-end justify-between"
            >
              <div className="flex-1" style={{ minWidth: 240 }}>
                <div className="flex items-center gap-2 mb-1">
                  <span style={orgS.lbl}>{lbl}</span>
                  <ProvChip row={r} />
                  {r && href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      style={{ ...TY.caption, color: T.goldInk }}
                    >
                      {r.value_scalar}
                    </a>
                  )}
                </div>
                {editable && (
                  <SettingsField
                    id={`org-social-${p}`}
                    label={`${lbl} handle or URL`}
                    value={draft[p] ?? r?.value_scalar ?? ''}
                    onChange={setVal}
                    placeholder="Handle or full URL"
                    error={err[p] ?? null}
                    disabled={busy}
                  />
                )}
              </div>
              {editable && (
                <div className="flex gap-xs">
                  {orgBtn('Save', () => void save(p), true, busy)}
                  {r && orgBtn('Clear', () => clear(p), true, busy)}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </SettingsGroup>
  );
}

export function OrgRecordModelSection({
  nonprofit,
  editable,
}: {
  nonprofit?: Record<string, unknown> | null;
  editable: boolean;
}) {
  const npId = typeof nonprofit?.id === 'string' ? nonprofit.id : null;
  const a = useOrgRecordAssertions(npId, true);
  if (a.loading)
    return (
      <SurfaceState state="loading" shape="rows" lines={4} label="Loading organizational record" />
    );
  if (a.error) return <SurfaceState state="error" message={a.error} retry={a.reload} />;
  return (
    <>
      <OrgRecordIdentitySection nonprofit={nonprofit} editable={editable} assertions={a} />
      <OrgRecordGovernanceGroup editable={editable} assertions={a} />
      <OrgRecordSeriesSection editable={editable} assertions={a} />
      <OrgRecordSocialsGroup editable={editable} assertions={a} />
    </>
  );
}
