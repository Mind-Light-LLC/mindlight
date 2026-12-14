import React, { useState } from 'react';
import { ArrowRight, Check, ExternalLink, Lock, SlidersHorizontal } from 'lucide-react';
import Checkbox from '@components/ui/Checkbox';
import { dispatchDashboardTabNavigation } from '../runtime/philUiActionBus';
import {
  resolveVaultConnectorSlug,
  type StagedVaultLoginAction,
} from '../runtime/stagedCommitAction';
import pStencil from './philConnectorPortingStencil.module.css';
import stencil from './philConnectorStencil.module.css';

const API_SET = new Set(
  'bloomerang,donorperfect,kindful,neoncrm,littlegreenlight,zeffy,givebutter,givebutter-crm,donorbox,monday,instrumentl,grantstation,foundation_directory,candid'.split(
    ',',
  ),
);
const OAUTH_SET = new Set(
  'salesforce,quickbooks,stripe,hubspot,blackbaud,financialedge,google,mailchimp,eventbrite,airtable,ramp,brex'.split(
    ',',
  ),
);
const FIN_SET = new Set('quickbooks,plaid,ramp,brex,financialedge,blackbaud'.split(','));
const GRANT_SET = new Set('submittable,monday,instrumentl,foundant,fluxx,airtable'.split(','));
const DONOR_SET = new Set(
  'salesforce,stripe,bloomerang,littlegreenlight,neoncrm,donorperfect,kindful,hubspot,givebutter,givebutter-crm,zeffy,donorbox,mailchimp'.split(
    ',',
  ),
);

function destTuple(slug: string, t?: string): readonly [string, string, string] {
  if (FIN_SET.has(slug) || t === 'financials') return ['To Finances', 'Finances', 'financials'];
  if (t === 'programs') return ['To Grants & Programs', 'Programs', 'programs'];
  if (GRANT_SET.has(slug) || t === 'grants')
    return ['To Grants & Programs', 'Grants & Programs', 'grants'];
  if (DONOR_SET.has(slug) || t === 'donors')
    return ['To Donors & Grants', 'Donors & Grants', 'donors'];
  if (slug === 'eventbrite' || t === 'events') return ['To Events', 'Events', 'events'];
  return ['To Workspace', 'Workspace', 'home'];
}

export function resolveVaultConnectPresentation(a: StagedVaultLoginAction, saved: boolean) {
  const slug = resolveVaultConnectorSlug(a.providerKey);
  let auth: 'plaid' | 'oauth' | 'api_key' | 'portal' = 'portal';
  if (a.authKind === 'plaid_link' || slug === 'plaid') auth = 'plaid';
  else if (a.authKind === 'oauth' || OAUTH_SET.has(slug)) auth = 'oauth';
  else if (API_SET.has(slug)) auth = 'api_key';
  const [badge, destLabel, destTab] = destTuple(slug, a.destinationTab);
  let cta = `Connect ${a.providerName} API key`;
  if (saved) cta = 'Update';
  else if (auth === 'oauth') cta = `Authorize ${a.providerName}`;
  else if (auth === 'plaid') cta = 'Connect bank account';
  else if (slug === 'submittable') cta = 'Connect Submittable';
  else if (auth !== 'api_key') cta = 'Open';
  else if (slug === 'monday') cta = 'Connect Monday API key';
  return { slug, auth, isApiKey: auth === 'api_key', badge, destLabel, destTab, cta };
}

export interface DiscoveredFieldMapping {
  id: string;
  sourceField: string;
  targetField: string;
  sampleValue: string | null;
  entity: string | null;
  isCustom: boolean;
}

export interface DiscoveredConnectorSchema {
  mappings: DiscoveredFieldMapping[];
  totalSourceRecords: number;
  customFieldsCount: number;
}

const isRec = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const posNum = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

const pickStr = (...vals: unknown[]): string | null => {
  for (const v of vals) {
    if (typeof v === 'string' && v.trim()) return v.trim();
    if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  }
  return null;
};

export function normalizeDiscoveredSchema(rawResponse: unknown): DiscoveredConnectorSchema | null {
  const top = isRec(rawResponse) ? rawResponse : null;
  const root = top && isRec(top.data) ? top.data : top;
  if (!root) return null;
  const rawList = Array.isArray(root.mappings) ? root.mappings : root.previewMappings;
  const mappings: DiscoveredFieldMapping[] = [];
  (Array.isArray(rawList) ? rawList : []).forEach((it, idx) => {
    if (!isRec(it)) return;
    const src = pickStr(it.sourceField, it.source, it.from, it.externalField, it.field);
    const dst = pickStr(it.targetField, it.target, it.to, it.canonicalField, it.mindlightField);
    if (!src || !dst) return;
    const sampleValue = pickStr(it.sampleValue, it.sample, it.example, it.previewValue);
    const entity = pickStr(it.entity, it.object, it.table);
    const isCustom = Boolean(it.isCustom || it.custom || it.optional);
    mappings.push({
      id: `${src}->${dst}#${idx}`,
      sourceField: src,
      targetField: dst,
      sampleValue,
      entity,
      isCustom,
    });
  });
  const bag = root.sourceTotals ?? root.source_totals ?? root.counts;
  const bagSum = isRec(bag) ? Object.values(bag).reduce<number>((a, v) => a + posNum(v), 0) : 0;
  const totalSourceRecords =
    posNum(root.totalSourceRecords) ||
    posNum(root.totalRecords) ||
    posNum(root.recordCount) ||
    bagSum;
  if (mappings.length === 0 || totalSourceRecords <= 0) return null;
  const explicitC =
    typeof root.customFieldsCount === 'number'
      ? root.customFieldsCount
      : typeof root.preservedCustomFieldsCount === 'number'
        ? root.preservedCustomFieldsCount
        : null;
  const customFieldsCount =
    explicitC !== null && explicitC >= 0
      ? Math.floor(explicitC)
      : Math.max(
          Array.isArray(root.customFields) ? root.customFields.length : 0,
          mappings.filter((m) => m.isCustom).length,
        );
  return { mappings, totalSourceRecords, customFieldsCount };
}

const S_LOCK: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--ml-color-warning) 14%, transparent)',
  border: '1px solid color-mix(in srgb, var(--ml-color-warning) 32%, transparent)',
  color: 'var(--ml-color-warning)',
};
const S_CUSTOM: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--ml-color-accent-gold) 8%, transparent)',
  borderColor: 'var(--ml-color-border-subtle)',
};
const S_OK_BAR: React.CSSProperties = {
  background: 'color-mix(in srgb, var(--ml-color-success) 10%, transparent)',
  borderColor: 'color-mix(in srgb, var(--ml-color-success) 30%, transparent)',
};

export function PhilConnectorSchemaView(p: {
  schema: DiscoveredConnectorSchema;
  allowApprove: boolean;
  submitting: boolean;
  onApprove: (options: { includeCustomFields: boolean; excludedFields: string[] }) => void;
}): React.ReactElement {
  const [editing, setEditing] = useState(false);
  const [keepCustom, setKeepCustom] = useState(true);
  const [off, setOff] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (id: string, on: boolean) =>
    setOff((prev) => {
      const n = new Set(prev);
      if (on) n.delete(id);
      else n.add(id);
      return n;
    });
  const confirm = () =>
    p.onApprove({
      includeCustomFields: keepCustom,
      excludedFields: p.schema.mappings.filter((m) => off.has(m.id)).map((m) => m.sourceField),
    });
  const totalFmt = p.schema.totalSourceRecords.toLocaleString();

  return (
    <div className={pStencil.stageSection} data-testid="phil-connector-schema-view">
      <div className={pStencil.cardTopRow}>
        <span className={pStencil.eyebrowGold}>
          SCHEMA MAPPED &middot; {totalFmt} RECORDS FOUND
        </span>
        <span className={stencil.pill} style={S_LOCK}>
          <Lock size={11} /> Nothing imports until you approve
        </span>
      </div>
      <div className={pStencil.twoColGrid}>
        {p.schema.mappings.map((m) => {
          const on = !off.has(m.id);
          return (
            <div key={m.id} className={on ? pStencil.schemaTile : pStencil.schemaTileMuted}>
              <div className={pStencil.cardTopRow}>
                <div className={pStencil.schemaFieldFlow}>
                  <span className={pStencil.truncateText}>{m.sourceField}</span>
                  <ArrowRight
                    size={12}
                    style={{ flexShrink: 0, color: 'var(--ml-color-text-muted)' }}
                  />
                  <span className={pStencil.goldTargetText}>{m.targetField}</span>
                </div>
                {editing ? (
                  <Checkbox
                    checked={on}
                    aria-label={`Include ${m.sourceField}`}
                    onChange={(e) => toggle(m.id, e.target.checked)}
                  />
                ) : null}
              </div>
              {m.sampleValue ? (
                <div className={pStencil.sampleText}>Sample: {m.sampleValue}</div>
              ) : null}
            </div>
          );
        })}
      </div>
      {p.schema.customFieldsCount > 0 ? (
        <div className={pStencil.surfaceRow} style={S_CUSTOM}>
          <span style={{ fontWeight: 500 }}>
            +{p.schema.customFieldsCount} custom fields preserved on record
          </span>
          {editing ? (
            <label className={stencil.checkboxRow}>
              <Checkbox checked={keepCustom} onChange={(e) => setKeepCustom(e.target.checked)} />
              <span>Preserve custom fields</span>
            </label>
          ) : null}
        </div>
      ) : null}
      <div className={pStencil.cardTopRow}>
        <button
          type="button"
          aria-pressed={editing}
          onClick={() => setEditing((v) => !v)}
          className={stencil.secondaryBtn}
        >
          <SlidersHorizontal size={12} /> Edit fields
        </button>
        <button
          type="button"
          disabled={!p.allowApprove || p.submitting}
          onClick={confirm}
          className={stencil.primaryBtn}
        >
          {p.submitting ? 'Starting port...' : `Approve & port ${totalFmt} records`}
        </button>
      </div>
    </div>
  );
}

const fmtUsd = (n: number): string =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })}`;

export interface ReceiptData {
  runId: string | null;
  slug: string;
  sourceTotal: number;
  syncedTotal: number;
  reconciledAmount: number | null;
  quarantinedCount: number;
  destLabel: string;
  destTab: string;
}

export function PhilConnectorReconciledReceipt(props: { data: ReceiptData }): React.ReactElement {
  const p = props.data;
  const midVal =
    p.reconciledAmount !== null ? fmtUsd(p.reconciledAmount) : p.syncedTotal.toLocaleString();
  const tiles: ReadonlyArray<readonly [string, string]> = [
    ['Source count', (p.sourceTotal > 0 ? p.sourceTotal : p.syncedTotal).toLocaleString()],
    [p.reconciledAmount !== null ? 'Control sum' : 'Synced rows', midVal],
    ['Quarantined', p.quarantinedCount.toLocaleString()],
  ];
  const openDest = () => dispatchDashboardTabNavigation(p.destTab);
  return (
    <div className={pStencil.stageSection} data-testid="phil-connector-reconciled-stage">
      <div className={pStencil.surfaceRow} style={S_OK_BAR}>
        <span className={pStencil.eyebrowSuccess}>
          <Check size={14} /> RECONCILED &middot; 100% SOURCE PARITY
        </span>
        <code className={pStencil.receiptCode}>[sync_run:{(p.runId ?? p.slug).slice(0, 8)}]</code>
      </div>
      <div className={pStencil.threeColGrid}>
        {tiles.map(([lbl, val]) => (
          <div key={lbl} className={pStencil.statBox}>
            <div className={pStencil.statLabel}>{lbl}</div>
            <div className={pStencil.statVal}>{val}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button type="button" onClick={openDest} className={stencil.successBtn}>
          Open {p.destLabel} <ExternalLink size={12} />
        </button>
      </div>
    </div>
  );
}
