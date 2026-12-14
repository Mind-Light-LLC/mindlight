/**
 * Expanded stencil model (`dossier-split`, wide) for the `verification` Compliance card.
 * Reads `useCompliancePageData()` and routes governed writes through `@api`.
 */
import { useMemo, useState } from 'react';
import { api, verificationSelfApi } from '@api';
import type {
  DossierSplitModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import { currentFacts } from '../data/compliancePageData';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import { openComplianceSidePortalDraft } from '../workbench/complianceSidePortalBridge';
import { verificationFace } from './verificationFace';

function resolveOrgName(nonprofit: Record<string, unknown> | null): string {
  const raw = nonprofit?.name;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : 'Your organization';
}

function normalizeEin(raw: string | null | undefined): string {
  if (!raw) return 'Unrecorded';
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 9) return `${digits.slice(0, 2)}-${digits.slice(2)}`;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : 'Unrecorded';
}

export function useVerificationExpandedModel(ctx: ExpandedStencilContext): DossierSplitModel {
  const data = useCompliancePageData();
  const face = verificationFace(data);
  const held = useMemo(() => currentFacts(data.orgFacts), [data.orgFacts]);
  const summaryOnly = ctx.visibility === 'summary';
  const initialKey = ctx.initialFilter?.item?.trim() || 'identity';
  const [selectedId, setSelectedId] = useState<string>(initialKey);
  const [localVerified, setLocalVerified] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (face.state !== 'ready') {
    return {
      listTitle: 'Verification steps',
      items: [],
      selectedId: null,
      detail: null,
      zeroLine: 'No organization is open.',
    };
  }

  const effectiveOrgVerified = data.orgVerified || localVerified;
  const orgName = resolveOrgName(data.nonprofit);
  const rawEin =
    held.get('identity.ein')?.value_scalar ??
    (typeof data.nonprofit?.ein === 'string' ? data.nonprofit.ein : null) ??
    data.bodies?.surface.einDigits ??
    null;
  const einDisplay = normalizeEin(rawEin);
  const hasValidEin = einDisplay !== 'Unrecorded';

  const items = face.steps.map((step) => {
    const done = step.key === 'organization' ? effectiveOrgVerified : step.state === 'done';
    const badge = done
      ? 'Done'
      : step.state === 'optional'
        ? 'Optional'
        : step.state === 'unknown'
          ? 'Unchecked'
          : 'Action needed';
    return {
      id: step.key,
      title: step.title,
      sub: summaryOnly ? (step.required ? 'Required step' : 'Optional step') : step.detail,
      badge,
    };
  });

  const activeId = items.some((item) => item.id === selectedId)
    ? selectedId
    : (items[0]?.id ?? null);
  const activeStep = face.steps.find((s) => s.key === activeId) ?? null;

  const detailActions: ExpandedAction[] = [];
  if (!summaryOnly && activeStep) {
    if (activeStep.key === 'identity' && !data.identity.emailVerified && data.identity.email) {
      detailActions.push({
        id: 'resend-email',
        label: busyAction === 'resend-email' ? 'Sending...' : 'Resend verification email',
        tone: 'primary',
        disabled: !data.canAct || busyAction !== null,
        confirm: {
          prompt: `Send a new verification email to ${data.identity.email}?`,
          confirmLabel: 'Send email',
        },
      });
    }
    if (activeStep.key === 'organization' && !effectiveOrgVerified) {
      detailActions.push({
        id: 'verify-org',
        label: busyAction === 'verify-org' ? 'Checking...' : 'Run IRS BMF check',
        tone: 'primary',
        disabled: !data.canAct || !hasValidEin || busyAction !== null,
        confirm: {
          prompt: `Run an IRS Business Master File check for ${orgName} (EIN ${einDisplay})?`,
          confirmLabel: 'Run check',
        },
      });
    }
    if (activeStep.key === 'listing') {
      detailActions.push({ id: 'open-go-live', label: 'Open Go live', tone: 'outline' });
    }
  }

  const onAction = async (event: ExpandedActionEvent) => {
    setActionError(null);
    if (event.actionId === 'open-go-live') {
      ctx.open('go-live');
      return;
    }
    if (event.actionId === 'draft-standing-letter') {
      openComplianceSidePortalDraft(
        {
          id: `funder-501c3-standing-${data.nonprofitId ?? 'org'}`,
          kind: 'stewardship_note',
          artifactKind: 'compliance-packet',
          bodyLabel: 'Funder 501(c)(3) Standing Letter',
          title: 'Funder 501(c)(3) Standing Letter',
          audienceLabel: 'Program Officer & Grants Review Committee',
          subject: `${orgName} (EIN ${einDisplay}): 501(c)(3) Tax-Exempt & Identity Standing`,
          fallbackBody: `Organization: ${orgName} (EIN ${einDisplay})\nStanding: ${effectiveOrgVerified ? 'Confirmed 501(c)(3)' : 'Pending IRS check'}`,
          prompt: `Draft a formal Funder 501(c)(3) Standing Letter for ${orgName} (EIN ${einDisplay}). State only verified facts.`,
          citations: [
            `IRS Business Master File: ${effectiveOrgVerified ? 'Confirmed' : 'Pending'}`,
          ],
          autoStream: true,
        },
        ctx.collapse,
      );
      return;
    }
    if (event.actionId === 'resend-email' && data.identity.email) {
      setBusyAction('resend-email');
      try {
        const redirectTo =
          typeof window !== 'undefined'
            ? window.location.href
            : 'https://mindlight.studio/dashboard';
        const { error } = await api.supabase.auth.resend({
          type: 'signup',
          email: data.identity.email,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) setActionError(error.message || 'Could not resend verification email.');
      } finally {
        setBusyAction(null);
      }
      return;
    }
    if (event.actionId === 'verify-org' && data.nonprofitId) {
      setBusyAction('verify-org');
      try {
        const res = await verificationSelfApi.verifyOrganization({ nonprofitId: data.nonprofitId });
        if (res.error) {
          setActionError(res.error.message || 'IRS Business Master File check could not complete.');
          return;
        }
        setLocalVerified(true);
        data.retry();
        ctx.onDataMutated?.(['verification', 'go-live']);
      } finally {
        setBusyAction(null);
      }
    }
  };

  const detailPairs = activeStep
    ? summaryOnly
      ? [
          { label: 'Requirement', value: activeStep.required ? 'Required' : 'Optional' },
          {
            label: 'Status',
            value:
              activeStep.key === 'organization' && effectiveOrgVerified ? 'Done' : activeStep.state,
          },
        ]
      : activeStep.key === 'identity'
        ? [
            { label: 'Email', value: data.identity.emailVerified ? 'Confirmed' : 'Unconfirmed' },
            { label: 'Phone', value: data.identity.phoneVerified ? 'Confirmed' : 'Unconfirmed' },
            { label: 'Contact email', value: data.identity.email ?? 'Not on file' },
          ]
        : activeStep.key === 'organization'
          ? [
              { label: 'EIN', value: einDisplay },
              {
                label: 'IRS BMF standing',
                value: effectiveOrgVerified ? 'Confirmed 501(c)(3)' : 'Pending check',
              },
              { label: 'Organization', value: orgName },
            ]
          : [
              {
                label: 'Map status',
                value:
                  data.reads.listing.state === 'failed'
                    ? 'Could not check'
                    : data.mapPresence?.is_published
                      ? 'Published'
                      : 'Not published',
              },
              { label: 'Requirement', value: 'Optional for public discovery' },
            ]
    : [];

  return {
    headline: face.line,
    statusPill: face.figure.value === face.figure.of ? 'Verified' : 'In progress',
    error: actionError ?? undefined,
    listTitle: 'Verification steps',
    items,
    selectedId: activeId,
    detail: activeStep
      ? {
          eyebrow: activeStep.required ? 'Required step' : 'Optional step',
          title: activeStep.title,
          subtitle: summaryOnly ? 'Summary view.' : activeStep.detail,
          pairs: detailPairs,
          actions: detailActions,
        }
      : null,
    headerActions: summaryOnly
      ? []
      : [{ id: 'draft-standing-letter', label: 'Draft standing letter', tone: 'outline' }],
    handlers: { onSelectItem: setSelectedId, onAction },
    zeroLine: 'No verification steps on record.',
  };
}
