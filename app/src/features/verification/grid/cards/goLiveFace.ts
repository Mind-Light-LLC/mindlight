/**
 * Pure Go live (`go-live`) readiness summary and `ChecklistModel` builder for
 * `GO_LIVE_CARD`. Preserves `goLiveSummary` for unit callers and computes the
 * 2-gate checklist (`map-publishing`, `donations`) with `summary` privacy.
 */
import type { ChecklistModel, StencilView } from '@features/widgets';
import type { CompliancePageData } from '../data/compliancePageData';

export interface GoLiveSummary {
  headline: string;
  pill: string;
  ok: boolean;
  isError: boolean;
  rows: readonly (readonly [string, string])[];
  detail: string;
}

export type GoLiveInput = Pick<
  CompliancePageData,
  'nonprofitId' | 'identity' | 'orgVerified' | 'mapPresence' | 'reads' | 'nonprofit'
>;

export function goLiveSummary(
  data: Pick<
    CompliancePageData,
    'identity' | 'orgVerified' | 'mapPresence' | 'reads' | 'nonprofit'
  >,
): GoLiveSummary {
  const identityDone = data.identity.emailVerified && data.identity.phoneVerified;
  const unlocked = identityDone && data.orgVerified;
  if (!unlocked) {
    const remaining = (identityDone ? 0 : 1) + (data.orgVerified ? 0 : 1);
    return {
      headline: 'Locked until verified',
      pill: `${remaining} of 2 steps left`,
      ok: false,
      isError: false,
      rows: [
        ['Map publishing', 'Locked'],
        ['Donations', 'Locked'],
      ],
      detail: 'Complete identity and 501(c)(3) verification to unlock publishing and donations.',
    };
  }
  const donationsOn =
    data.nonprofit?.allow_donations === true && data.nonprofit?.charges_enabled === true;
  if (data.reads.listing.state === 'loading') {
    return {
      headline: 'Checking listing',
      pill: 'Checking map',
      ok: false,
      isError: false,
      rows: [
        ['Map publishing', 'Checking'],
        ['Donations', donationsOn ? 'On' : 'Off'],
      ],
      detail: 'Checking your public map listing. Open Go live to review your gates.',
    };
  }
  if (data.reads.listing.state === 'failed') {
    return {
      headline: 'Listing check failed',
      pill: 'Listing unchecked',
      ok: false,
      isError: true,
      rows: [
        ['Map publishing', 'Unchecked'],
        ['Donations', donationsOn ? 'On' : 'Off'],
      ],
      detail:
        data.reads.listing.error ??
        'Could not check the public map listing right now. Open Go live to inspect your gates.',
    };
  }
  const published = data.mapPresence?.is_published === true;
  const liveCount = (published ? 1 : 0) + (donationsOn ? 1 : 0);
  return {
    headline: `${liveCount} of 2 gates live`,
    pill: liveCount === 2 ? 'Live' : 'Unlocked',
    ok: liveCount === 2,
    isError: false,
    rows: [
      ['Map publishing', published ? 'On' : 'Off'],
      ['Donations', donationsOn ? 'On' : 'Off'],
    ],
    detail:
      liveCount === 2
        ? 'Public map listing and donations are both active.'
        : 'Verification is complete. Open Go live to switch publishing or donations on.',
  };
}

export function goLiveChecklistModel(
  data: GoLiveInput,
  view: Pick<StencilView, 'visibility'>,
): ChecklistModel {
  if (!data.nonprofitId) {
    return { done: 0, total: 0, items: [], zeroLine: 'No organization is open.' };
  }
  const summary = goLiveSummary(data);
  const identityDone = data.identity.emailVerified && data.identity.phoneVerified;
  const unlocked = identityDone && data.orgVerified;
  const published = data.mapPresence?.is_published === true;
  const donationsOn =
    data.nonprofit?.allow_donations === true && data.nonprofit?.charges_enabled === true;
  const listingState = data.reads.listing.state;
  const done = !unlocked
    ? 0
    : listingState === 'ready'
      ? (published ? 1 : 0) + (donationsOn ? 1 : 0)
      : donationsOn
        ? 1
        : 0;

  if (view.visibility === 'summary') {
    return {
      done,
      total: 2,
      items: [],
      zeroLine: 'No go-live gates on record.',
    };
  }

  const donationItem: ChecklistModel['items'][number] = !unlocked
    ? {
        id: 'donations',
        title: 'Donations',
        detail: 'Complete identity and 501(c)(3) verification first.',
        state: 'blocked',
        status: { label: 'Locked', tone: 'quiet' },
      }
    : {
        id: 'donations',
        title: 'Donations',
        detail: donationsOn
          ? 'Online donations are active.'
          : listingState === 'ready'
            ? 'Verification is complete. Switch online donations on.'
            : 'Ready to turn on when you open Go live.',
        state: donationsOn ? 'done' : 'todo',
        status: { label: donationsOn ? 'On' : 'Off', tone: donationsOn ? 'ok' : 'quiet' },
      };

  const mapItem: ChecklistModel['items'][number] = !unlocked
    ? {
        id: 'map-publishing',
        title: 'Map publishing',
        detail: summary.detail,
        state: 'blocked',
        status: { label: 'Locked until verified', tone: 'warn' },
      }
    : listingState === 'loading'
      ? {
          id: 'map-publishing',
          title: 'Map publishing',
          detail: summary.detail,
          state: 'todo',
          status: { label: 'Checking listing', tone: 'quiet' },
        }
      : listingState === 'failed'
        ? {
            id: 'map-publishing',
            title: 'Map publishing',
            detail: summary.detail,
            state: 'blocked',
            status: { label: 'Listing check failed', tone: 'danger' },
          }
        : {
            id: 'map-publishing',
            title: 'Map publishing',
            detail: published
              ? 'Public map listing is active.'
              : 'Verification is complete. Switch public map listing on.',
            state: published ? 'done' : 'todo',
            status: { label: published ? 'On' : 'Off', tone: published ? 'ok' : 'quiet' },
          };

  return {
    done,
    total: 2,
    items: [mapItem, donationItem],
    zeroLine: 'No go-live gates on record.',
    action: { label: 'Review go-live gates' },
  };
}
