/**
 * Expanded stencil model (`media-gallery`, wide) for the `go-live` Compliance card.
 * Reads `useCompliancePageData()` and routes governed publication/donation writes through `@api`.
 */
import { useState } from 'react';
import { financialsApi, publicMapApi, updateNonprofit } from '@api';
import type {
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
  MediaGalleryModel,
} from '@features/widgets';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import { openComplianceSidePortalDraft } from '../workbench/complianceSidePortalBridge';
import { goLiveSummary } from './goLiveFace';

function resolveOrgName(nonprofit: Record<string, unknown> | null): string {
  const raw = nonprofit?.name;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : 'Your organization';
}

export function useGoLiveExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useCompliancePageData();
  const summaryOnly = ctx.visibility === 'summary';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (!data.nonprofitId) {
    return { items: [], zeroLine: 'No organization is open.' };
  }
  if (data.reads.listing.state === 'loading') {
    return { loading: true, items: [], zeroLine: 'Checking go-live gates.' };
  }
  if (data.reads.listing.state === 'failed') {
    return {
      error: data.reads.listing.error ?? 'Could not check the public map listing.',
      items: [],
      zeroLine: 'Go-live gates unavailable.',
    };
  }

  const summary = goLiveSummary(data);
  const orgName = resolveOrgName(data.nonprofit);
  const identityDone = data.identity.emailVerified && data.identity.phoneVerified;
  const unlocked = identityDone && data.orgVerified;
  const published = data.mapPresence?.is_published === true;
  const chargesEnabled = data.nonprofit?.charges_enabled === true;
  const donationsOn = data.nonprofit?.allow_donations === true && chargesEnabled;
  const stripeAccountId =
    typeof data.nonprofit?.stripe_account_id === 'string' ? data.nonprofit.stripe_account_id : null;

  const onAction = async (event: ExpandedActionEvent) => {
    setActionError(null);
    if (event.actionId === 'stream-summary') {
      openComplianceSidePortalDraft(
        {
          id: `golive-readiness-summary-${data.nonprofitId ?? 'org'}`,
          kind: 'donor_brief',
          artifactKind: 'compliance-packet',
          bodyLabel: 'Go-Live Readiness Summary',
          title: 'Go-Live Readiness Summary',
          audienceLabel: 'Leadership & Development Operations',
          subject: `${orgName}: Public Profile & Donation Go-Live Readiness`,
          fallbackBody: `Go-Live Readiness Summary for ${orgName}\nStanding: ${summary.headline}`,
          prompt: `Draft a Go-Live Readiness Summary for ${orgName}. Gate standing: ${summary.headline}. State only verified facts.`,
          citations: [`Go-Live Gate Standing: ${summary.headline}`],
          autoStream: true,
        },
        ctx.collapse,
      );
      return;
    }
    if (!data.nonprofitId || !data.canAct || !unlocked) return;
    if (event.actionId === 'toggle-map') {
      setBusyId('toggle-map');
      try {
        const { error } = await publicMapApi.setMapPresencePublished(data.nonprofitId, !published);
        if (error) {
          setActionError(error.message || 'Could not update public map listing.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['go-live', 'verification']);
      } finally {
        setBusyId(null);
      }
      return;
    }
    if (event.actionId === 'toggle-donations') {
      setBusyId('toggle-donations');
      try {
        const { error } = await updateNonprofit(data.nonprofitId, {
          allow_donations: !donationsOn,
        });
        if (error) {
          setActionError(error.message || 'Could not update online donations setting.');
          return;
        }
        data.retry();
        ctx.onDataMutated?.(['go-live']);
      } finally {
        setBusyId(null);
      }
      return;
    }
    if (event.actionId === 'connect-stripe') {
      setBusyId('connect-stripe');
      try {
        const origin =
          typeof window !== 'undefined' ? window.location.origin : 'https://mindlight.studio';
        const { error } = await financialsApi.createStripeConnectAccount({
          nonprofit_id: data.nonprofitId,
          return_url: `${origin}/dashboard?tab=verification`,
          refresh_url: `${origin}/dashboard?tab=verification`,
        });
        if (error) setActionError(error.message || 'Could not start Stripe Connect setup.');
      } finally {
        setBusyId(null);
      }
    }
  };

  const mapAction: ExpandedAction = !unlocked
    ? { id: 'open-verification', label: 'Locked until verified', tone: 'quiet', disabled: true }
    : {
        id: 'toggle-map',
        label:
          busyId === 'toggle-map' ? 'Updating...' : published ? 'Unpublish map' : 'Publish on map',
        tone: published ? 'outline' : 'primary',
        disabled: !data.canAct || busyId !== null,
        confirm: {
          prompt: published
            ? `Remove ${orgName} from the public nonprofit map?`
            : `Publish ${orgName} on the public nonprofit map?`,
          confirmLabel: published ? 'Unpublish' : 'Publish',
        },
      };

  const donationAction: ExpandedAction = !unlocked
    ? { id: 'donations-locked', label: 'Locked until verified', tone: 'quiet', disabled: true }
    : !chargesEnabled
      ? {
          id: 'connect-stripe',
          label:
            busyId === 'connect-stripe'
              ? 'Starting...'
              : stripeAccountId
                ? 'Finish Stripe setup'
                : 'Connect Stripe',
          tone: 'primary',
          disabled: !data.canAct || busyId !== null,
          confirm: {
            prompt: `Start Stripe Connect onboarding for ${orgName} to accept online donations?`,
            confirmLabel: 'Start Stripe setup',
          },
        }
      : {
          id: 'toggle-donations',
          label:
            busyId === 'toggle-donations'
              ? 'Updating...'
              : donationsOn
                ? 'Pause donations'
                : 'Turn on donations',
          tone: donationsOn ? 'outline' : 'primary',
          disabled: !data.canAct || busyId !== null,
          confirm: {
            prompt: donationsOn
              ? `Pause online donations for ${orgName}?`
              : `Turn on online donations for ${orgName}?`,
            confirmLabel: donationsOn ? 'Pause donations' : 'Turn on donations',
          },
        };

  return {
    headline: summary.headline,
    statusPill: summary.pill,
    error: actionError ?? undefined,
    headerActions: summaryOnly
      ? []
      : [{ id: 'stream-summary', label: 'Draft readiness summary', tone: 'outline' }],
    items: [
      {
        id: 'map-publishing',
        eyebrow: 'Public directory',
        title: 'Map publishing',
        meta: summaryOnly
          ? 'Public visibility gate'
          : published
            ? 'Visible on the public Mind Light nonprofit map.'
            : unlocked
              ? 'Verification complete. Ready to publish.'
              : 'Complete identity and 501(c)(3) verification first.',
        metric: !unlocked ? 'Locked' : published ? 'Live' : 'Off',
        action: summaryOnly
          ? { id: 'map-status', label: published ? 'Live' : 'Off', tone: 'quiet', disabled: true }
          : mapAction,
      },
      {
        id: 'donations',
        eyebrow: 'Online giving',
        title: 'Donations',
        meta: summaryOnly
          ? 'Donation processing gate'
          : donationsOn
            ? 'Accepting online donations through Stripe Connect.'
            : chargesEnabled
              ? 'Stripe Connect is ready. Switch donations on.'
              : 'Connect Stripe to enable online giving.',
        metric: !unlocked ? 'Locked' : donationsOn ? 'Live' : 'Off',
        action: summaryOnly
          ? {
              id: 'donations-status',
              label: donationsOn ? 'Live' : 'Off',
              tone: 'quiet',
              disabled: true,
            }
          : donationAction,
      },
    ],
    handlers: { onAction },
    zeroLine: 'No go-live gates on record.',
  };
}
