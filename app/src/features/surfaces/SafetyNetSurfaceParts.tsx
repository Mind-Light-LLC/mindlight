/**
 * Trusted data-only safety-net surface components (`ProofStatusStrip` and
 * `ApprovalGateBanner`) rendered by `SurfaceRenderer` using `@styles/tokens`.
 *
 * Enforces PII redaction at render time so raw bank account numbers, routing
 * numbers, SSNs, or emails never reach the DOM even if present in `data`.
 */
import type { CSSProperties } from 'react';
import { Clock, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  ink,
  line,
  radius,
  semantic,
  surface,
  tint,
  typography,
  workspaceAccent,
} from '@styles/tokens';
import type { WorkspaceAccentName } from '@styles/palette';
import { resolveBinding, type SurfaceNodeV1 } from '@/lib/surfaceProtocol';

const EMAIL_PII_RE = /\S+@\S+\.\S+/;
const SSN_PII_RE = /\b\d{3}-\d{2}-\d{4}\b/;
const LABELED_BANK_PII_RE =
  /\b(?:routing|acct|account|aba|iban|ssn|ein|tax\s*id)\b[\s:#-]*[a-z0-9-]{3,}/i;
const RAW_BANK_DIGITS_RE = /\b\d{9,17}\b/;
const HEX_RECEIPT_RE = /^(?:sha256:)?([a-f0-9]{12,128})$/i;

const PROOF_STATUS_META = {
  verified: { label: 'Verified', color: semantic.success, Icon: ShieldCheck },
  expiring_soon: { label: 'Expiring soon', color: semantic.warningDeep, Icon: Clock },
  expired: { label: 'Expired', color: semantic.danger, Icon: ShieldAlert },
  pending_proof: { label: 'Pending proof', color: semantic.info, Icon: Clock },
} as const;

const DUAL_CONTROL_META = {
  awaiting_first_approver: {
    badge: 'Awaiting 1st approver',
    color: semantic.warningDeep,
    locked: false,
  },
  awaiting_second_approver: {
    badge: 'Awaiting 2nd approver',
    color: semantic.info,
    locked: false,
  },
  dual_approved: { badge: 'Dual-control approved', color: semantic.successDeep, locked: false },
  proof_locked: { badge: 'Proof-locked', color: semantic.danger, locked: true },
} as const;

const ROW_BETWEEN: CSSProperties = {
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.5rem',
};

function pillStyle(color: string, alpha: number): CSSProperties {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '0.3rem',
    padding: '0.18rem 0.55rem',
    borderRadius: radius.pill,
    fontSize: typography.xs,
    fontWeight: typography.bold,
    color,
    background: tint(color, alpha),
  };
}

function hasRawPii(text: string): boolean {
  return (
    EMAIL_PII_RE.test(text) ||
    SSN_PII_RE.test(text) ||
    LABELED_BANK_PII_RE.test(text) ||
    RAW_BANK_DIGITS_RE.test(text)
  );
}

/** Redacts raw bank identifiers, SSNs, or emails while preserving non-PII bands/dates. */
export function sanitizeProofFieldText(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return `${raw.toLocaleString()} band`;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  return hasRawPii(trimmed) ? 'Redacted PII' : trimmed;
}

/** Formats a verification receipt digest into compact hex without exposing raw PII. */
export function formatProofReceiptDigest(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const trimmed = raw.trim();
  const hexMatch = HEX_RECEIPT_RE.exec(trimmed);
  if (hexMatch) {
    const hex = hexMatch[1].toLowerCase();
    return hex.length > 16 ? `sha256:${hex.slice(0, 8)}...${hex.slice(-4)}` : `sha256:${hex}`;
  }
  if (hasRawPii(trimmed)) return 'Redacted PII';
  return trimmed.length > 24 ? `${trimmed.slice(0, 12)}...${trimmed.slice(-4)}` : trimmed;
}

export function ProofStatusStripNode({
  node,
  data,
}: {
  readonly node: SurfaceNodeV1;
  readonly data: Record<string, unknown>;
}) {
  const p = node.props;
  const meta =
    PROOF_STATUS_META[String(p.status) as keyof typeof PROOF_STATUS_META] ??
    PROOF_STATUS_META.pending_proof;
  const StatusIcon = meta.Icon;
  const accent =
    workspaceAccent[
      (typeof p.accent === 'string' ? p.accent : 'verification') as WorkspaceAccentName
    ] ?? workspaceAccent.verification;
  const band = sanitizeProofFieldText(resolveBinding(data, String(p.band))) ?? 'Band not recorded';
  const goodThrough =
    typeof p.goodThrough === 'string'
      ? sanitizeProofFieldText(resolveBinding(data, p.goodThrough))
      : null;
  const receiptDigest =
    typeof p.receiptHash === 'string'
      ? formatProofReceiptDigest(resolveBinding(data, p.receiptHash))
      : null;

  return (
    <div
      data-testid="surface-proof-status-strip"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.45rem',
        padding: '0.75rem 0.9rem',
        borderRadius: radius.xl,
        border: `1px solid ${line.base}`,
        background: surface.raised,
        fontFamily: typography.family,
      }}
    >
      <div style={ROW_BETWEEN}>
        <span style={{ fontSize: typography.sm, fontWeight: typography.bold, color: ink[900] }}>
          {String(p.label)}
        </span>
        <span style={pillStyle(meta.color, 0.12)}>
          <StatusIcon size={12} aria-hidden="true" />
          {meta.label}
        </span>
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.75rem',
          fontSize: typography.sm,
          color: ink[600],
        }}
      >
        <span>
          Band: <strong style={{ color: accent }}>{band}</strong>
        </span>
        <span>Good through: {goodThrough ?? 'Not yet recorded'}</span>
        <span
          style={{ fontFamily: typography.familyMono, fontSize: typography.xs, color: ink[500] }}
        >
          Receipt: {receiptDigest ?? 'Pending receipt'}
        </span>
      </div>
    </div>
  );
}

export function ApprovalGateBannerNode({
  node,
  data,
  onAction,
}: {
  readonly node: SurfaceNodeV1;
  readonly data: Record<string, unknown>;
  readonly onAction?: (actionId: string) => void;
}) {
  const p = node.props;
  const meta =
    DUAL_CONTROL_META[String(p.dualControlState) as keyof typeof DUAL_CONTROL_META] ??
    DUAL_CONTROL_META.proof_locked;
  const rawDone =
    typeof p.approvalsCount === 'string' ? resolveBinding(data, p.approvalsCount) : undefined;
  const rawReq =
    typeof p.requiredCount === 'string' ? resolveBinding(data, p.requiredCount) : undefined;
  const approvals =
    typeof rawDone === 'number' && Number.isFinite(rawDone)
      ? Math.max(0, Math.trunc(rawDone))
      : null;
  const required =
    typeof rawReq === 'number' && Number.isFinite(rawReq) && rawReq > 0 ? Math.trunc(rawReq) : null;
  const actionId = typeof p.action === 'string' ? p.action : null;
  const actionLabel =
    typeof p.actionLabel === 'string' && p.actionLabel.trim()
      ? p.actionLabel.trim()
      : 'Review approval';

  return (
    <div
      role="region"
      aria-label={String(p.title)}
      data-testid="surface-approval-gate-banner"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
        padding: '0.8rem 0.95rem',
        borderRadius: radius.xl,
        border: `1px solid ${tint(meta.color, 0.3)}`,
        background: tint(meta.color, 0.06),
        fontFamily: typography.family,
      }}
    >
      <div style={ROW_BETWEEN}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Lock size={14} aria-hidden="true" style={{ color: meta.color }} />
          <span style={{ fontSize: typography.base, fontWeight: typography.bold, color: ink[900] }}>
            {String(p.title)}
          </span>
        </div>
        <span style={pillStyle(meta.color, 0.14)}>{meta.badge}</span>
      </div>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '0.75rem',
          fontSize: typography.sm,
          color: ink[700],
        }}
      >
        <span>
          Required approver: <strong>{String(p.requiredRole)}</strong>
        </span>
        {approvals !== null && required !== null ? (
          <span style={{ fontVariantNumeric: 'tabular-nums', color: ink[600] }}>
            {approvals} of {required} approvals recorded
          </span>
        ) : null}
      </div>
      {typeof p.note === 'string' ? (
        <p style={{ margin: 0, fontSize: typography.sm, color: ink[600] }}>{p.note}</p>
      ) : null}
      {actionId ? (
        <div>
          <button
            type="button"
            disabled={meta.locked}
            onClick={() => {
              if (!meta.locked) onAction?.(actionId);
            }}
            style={{
              minHeight: 36,
              padding: '0.42rem 0.75rem',
              borderRadius: radius.base,
              border: `1px solid ${line.base}`,
              background: meta.locked ? surface.sunk : surface.raised,
              color: meta.locked ? ink[400] : ink[900],
              fontFamily: typography.family,
              fontSize: typography.sm,
              fontWeight: typography.semibold,
              cursor: meta.locked ? 'not-allowed' : 'pointer',
            }}
          >
            {actionLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}
