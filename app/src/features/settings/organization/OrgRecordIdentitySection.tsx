import { useEffect, useState, type ComponentProps } from 'react';
import { AlertTriangle, Calendar } from 'lucide-react';
import {
  ICNPO_OPTIONS,
  LEGAL_FORM_OPTIONS,
  TAX_STATUS_OPTIONS,
  formatInceptionDisplay,
  isTaxStatusMistakenForLegalForm,
  type InceptionPrecision,
} from '@lib/orgRecord/wikidataOrgModel';
import { SettingsField, SettingsGroup, SETTINGS_THEME as T, SETTINGS_TYPE as TY } from '../shell';
import {
  ChipList,
  ORG_GRID,
  ProvChip,
  orgBtn,
  orgS,
  orgSel,
  type SelOpt,
} from './orgRecordUiPrimitives';
import {
  buildIdentityFactWrites,
  extractIdentitySnapshot,
  type IdentityDraft,
  type UseOrgRecordAssertionsResult,
} from './useOrgRecordAssertions';

const opt = (value: string, label: string): SelOpt => ({ value, label });
const SELS: Array<[string, string, keyof IdentityDraft, readonly SelOpt[], string?]> = [
  [
    'org-legal-form',
    'Corporate legal form (P1454)',
    'legalForm',
    LEGAL_FORM_OPTIONS.map((o) => opt(o.value, `${o.label} (${o.citation})`)),
    'Select corporate legal form',
  ],
  [
    'org-fed-tax-status',
    'Federal tax status (P13210)',
    'fedTax',
    TAX_STATUS_OPTIONS.filter((o) => o.jurisdiction === 'US'),
    'Select IRS exemption',
  ],
  [
    'org-ca-tax-status',
    'California state tax status',
    'caTax',
    [opt('', 'None recorded'), ...TAX_STATUS_OPTIONS.filter((o) => o.jurisdiction === 'US-CA')],
    'None recorded',
  ],
  [
    'org-inception-precision',
    'Inception precision (P571)',
    'incPrec',
    [opt('year', 'Year'), opt('month', 'Year and month'), opt('day', 'Exact date')],
  ],
];
const ICNPO_O = ICNPO_OPTIONS.map((s) => opt(s.code, `${s.code}. ${s.label} (${s.wikidataQid})`));
type IdentityAssertions = Pick<
  UseOrgRecordAssertionsResult,
  'rows' | 'factsByKey' | 'savingKey' | 'saveFact' | 'saveFactsBatch' | 'closeFact'
>;

export function OrgRecordIdentitySection({
  nonprofit,
  editable,
  assertions,
}: {
  nonprofit?: Record<string, unknown> | null;
  editable: boolean;
  assertions: IdentityAssertions;
}) {
  const { rows, factsByKey, savingKey, saveFact, saveFactsBatch, closeFact } = assertions;
  const snap = extractIdentitySnapshot(nonprofit, factsByKey);
  const [draft, setDraft] = useState<IdentityDraft>(snap);
  const [incError, setIncError] = useState<string | null>(null);
  useEffect(() => {
    setDraft(snap);
    setIncError(null);
  }, [rows, snap.hqCode, snap.legacyLegal]); // eslint-disable-line react-hooks/exhaustive-deps -- Reset draft when loaded rows or baseline org change.

  const patch = <K extends keyof IdentityDraft>(k: K, v: IdentityDraft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));
  const busy = savingKey !== null;
  const normJur = draft.formationJur.trim().toUpperCase();
  const incPrev = draft.incDate.trim() ? formatInceptionDisplay(draft.incDate, draft.incPrec) : '';
  const saveLegal = async () => {
    const { writes, incError: err } = buildIdentityFactWrites(draft, snap, factsByKey);
    setIncError(err);
    if (err) return;
    if (!draft.caTax && factsByKey.get('identity.tax_status@US-CA'))
      await closeFact(
        { entityDomain: 'identity', fieldKey: 'identity.tax_status@US-CA' },
        'State tax status cleared',
      );
    if (writes.length) await saveFactsBatch(writes, 'Legal and tax status updated');
  };
  const applyIcnpo = (code: string, fromNtee?: string) => {
    const s = ICNPO_OPTIONS.find((x) => x.code === code);
    if (!s) return;
    patch('icnpoCode', code);
    const vs = {
      code: s.code,
      label: s.label,
      wikidataQid: s.wikidataQid,
      ...(fromNtee ? { fromNtee } : {}),
    };
    void saveFact(
      {
        entityDomain: 'identity',
        fieldKey: 'identity.icnpo_sector',
        valueScalar: s.code,
        valueStructured: vs,
      },
      fromNtee ? 'Aligned ICNPO from NTEE' : 'ICNPO sector saved',
    );
  };
  const alerts: Array<['alert' | 'status', string]> = [];
  if (isTaxStatusMistakenForLegalForm(snap.legacyLegal))
    alerts.push([
      'alert',
      `Legacy field stores a tax status ("${snap.legacyLegal}") as legal entity type. Corporate legal form and tax exemption status are recorded separately below.`,
    ]);
  if (normJur && snap.hqCode && normJur !== snap.hqCode)
    alerts.push([
      'status',
      `Formed in ${normJur} while headquartered in ${snap.hqCode}: foreign nonprofit registration may apply in ${snap.hqCode}.`,
    ]);
  const qUrl = snap.wikidataQid
    ? `https://www.wikidata.org/wiki/${encodeURIComponent(snap.wikidataQid)}`
    : '';
  const f1: ComponentProps<typeof SettingsField> = {
    id: 'org-formation-jurisdiction',
    label: 'Formation jurisdiction (P740)',
    value: draft.formationJur,
    onChange: (v) => patch('formationJur', v),
    placeholder: 'US-CA',
    hint: snap.hqCode ? `Headquarters (P159): ${snap.hqCode}` : 'ISO code such as US-CA or US-DE',
    readOnly: !editable,
  };
  const f2: ComponentProps<typeof SettingsField> = {
    id: 'org-inception-date',
    label: 'Inception date',
    value: draft.incDate,
    onChange: (v) => patch('incDate', v),
    placeholder:
      draft.incPrec === 'year' ? '1998' : draft.incPrec === 'month' ? '1998-05' : '1998-05-14',
    hint: incPrev ? `Displays as: ${incPrev}` : 'Match precision above',
    error: incError,
    readOnly: !editable,
    icon: <Calendar size={13} aria-hidden />,
  };
  const lAct = (
    <div className="flex gap-xs items-center">
      {qUrl && (
        <a
          href={qUrl}
          target="_blank"
          rel="noreferrer"
          style={{ ...orgS.chip(true), textDecoration: 'none' }}
        >
          Wikidata {snap.wikidataQid}
        </a>
      )}
      <ProvChip
        row={factsByKey.get('identity.legal_form') ?? factsByKey.get('identity.tax_status@US')}
      />
    </div>
  );
  const sAct = (
    <ProvChip
      row={factsByKey.get('identity.icnpo_sector') ?? factsByKey.get('identity.field_of_work')}
    />
  );
  const saveWork = (next: string[]) =>
    next.length
      ? saveFact(
          {
            entityDomain: 'identity',
            fieldKey: 'identity.field_of_work',
            valueScalar: next.join('; '),
            valueStructured: { items: next },
          },
          'Fields of work saved',
        )
      : closeFact(
          { entityDomain: 'identity', fieldKey: 'identity.field_of_work' },
          'Fields of work cleared',
        );

  return (
    <>
      <SettingsGroup
        title="Legal form & tax status"
        description="Corporate form (P1454), tax status (P13210), state (P740), inception (P571)."
        actions={lAct}
      >
        <div className="py-2">
          {alerts.map(([role, text]) => (
            <div key={role} role={role} style={orgS.ban} className="flex gap-2 p-2 mb-sm">
              <AlertTriangle
                size={15}
                style={{ color: T.warning, flexShrink: 0, marginTop: 2 }}
                aria-hidden
              />
              <span>{text}</span>
            </div>
          ))}
          <div className={ORG_GRID}>
            {SELS.map(([id, lbl, k, opts, ph]) =>
              orgSel(
                id,
                lbl,
                opts,
                (v) => patch(k, v as InceptionPrecision),
                draft[k],
                !editable || busy,
                ph,
              ),
            )}
            <SettingsField {...f1} />
            <SettingsField {...f2} />
          </div>
          {editable && orgBtn('Save legal & status facts', () => void saveLegal(), false, busy)}
        </div>
      </SettingsGroup>
      <SettingsGroup
        title="Sector & fields of work"
        description="International ICNPO sector (P452) and program fields of work (P101)."
        actions={sAct}
      >
        <div className="py-2">
          <div className="flex flex-wrap gap-2 items-end mb-2">
            <div className="flex-1" style={{ minWidth: 260 }}>
              {orgSel(
                'org-icnpo-sector',
                'Primary ICNPO sector (P452)',
                ICNPO_O,
                (v) => applyIcnpo(v),
                draft.icnpoCode,
                !editable || busy,
                'Select ICNPO group',
              )}
            </div>
            {snap.nteeSuggestion &&
              snap.nteeSuggestion.code !== draft.icnpoCode &&
              editable &&
              orgBtn(
                `Apply NTEE ${snap.nteeCode} match (${snap.nteeSuggestion.label})`,
                () => applyIcnpo(snap.nteeSuggestion!.code, snap.nteeCode),
                true,
                busy,
              )}
          </div>
          {snap.nteeSuggestion && (
            <p style={{ color: T.muted, ...TY.caption }} className="mt-0 mb-2">
              NTEE {snap.nteeCode} maps to Group {snap.nteeSuggestion.code}:{' '}
              {snap.nteeSuggestion.label}.
            </p>
          )}
          <ChipList
            id="org-field-of-work-input"
            lbl="Fields of work (P101)"
            items={snap.workItems}
            ph="Youth media literacy"
            ed={editable}
            busy={busy}
            onSave={saveWork}
          />
        </div>
      </SettingsGroup>
    </>
  );
}
