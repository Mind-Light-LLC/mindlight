import type {
  SharedWorkspaceSummary,
  StorePhilCheck,
  StoreReviewStatus,
} from './storeSharingTypes';

const NUMBER_WORDS: readonly string[] = [
  'Zero',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
];

const SHORT_UTC_DATE_FORMATTER = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function countWord(count: number): string {
  if (Number.isInteger(count) && count >= 0 && count < NUMBER_WORDS.length) {
    return NUMBER_WORDS[count];
  }
  return String(count);
}

/** Formats an ISO date string in UTC so YYYY-MM-DD never shifts to the prior day. */
export function formatShortUtcDate(isoDate: string | null | undefined): string {
  if (!isoDate) return '';
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return SHORT_UTC_DATE_FORMATTER.format(parsed);
}

export const STORE_SHARING_COPY = {
  panelTitle: 'Workspace Store',
  panelDescription:
    'Workspaces your staff can start from, and the ones your organization shares with other nonprofits. A shared workspace carries its mark, color, cards and list fields. Your records never leave your organization.',
  loadingLabel: 'Loading Workspace Store',
  switchStaffLabel: 'Let staff start from shared workspaces',
  switchStaffDescription:
    'Staff can browse the store when they make a new workspace. Anything they add starts with empty lists, ready for your own spreadsheets.',
  switchNeverListLabel: 'We work with sensitive clients: never list our workspaces publicly',
  switchNeverListDescription:
    'When this is on, nothing your organization makes can be listed in the store, and your name is hidden from workspaces you start from.',
  sensitiveCallout:
    'Domestic violence, health, immigration and legal aid organizations should turn this on. Even the name of a workspace can tell someone who you serve.',
  shareButton: 'Share a workspace',
  shareMenuLabel: 'Choose a workspace to share',
  shareMenuEmpty: 'Every workspace here is already shared.',
  privateModeBlockedReason: 'Turn off "never list publicly" to share a workspace.',
  emptyTitle: 'Nothing shared yet',
  emptyDescription:
    'Share a workspace to let other nonprofits start from its mark, color, cards and list fields. Your records stay with you.',
  loadErrorTitle: 'The Workspace Store could not load',
  loadErrorMessage: 'Nothing was changed.',
  loadErrorRetry: 'Try again',
  notConnectedSource: 'the Workspace Store',
  reviewTitle: 'What other nonprofits will see',
  stepperLabel: 'Review status',
  removedHeading: 'Removed before sharing',
  removedEmpty: 'Phil removed nothing from this pack.',
  blockersHeading: 'Fix before sharing',
  openWorkspaceButton: 'Open workspace',
  confirmNoClientInfo:
    'No client or personal information is in titles, descriptions, or field names',
  confirmTermsPrefix: 'I agree to the ',
  confirmTermsLinkText: 'Workspace Store sharing terms',
  submitButton: 'Submit for review',
  withdrawButton: 'Withdraw',
  viewReviewNotesButton: 'View review notes',
  reviewNotesEmpty: 'No notes yet. A reviewer will write here.',
  draftHint: 'Nothing is shared until you submit.',
  submittedHint: 'Withdrawing keeps it in your organization as a draft.',
  listedHint:
    'Withdrawing keeps it in your organization as a draft. Nonprofits that already added it keep their copy.',
  rowButtonManage: 'Manage',
  rowButtonContinue: 'Continue',
  rowButtonShowing: 'Showing review',
  toastSettingFailed: 'Could not save that setting. It is back to how it was.',
  delistTitle: 'Take workspaces out of the store?',
  delistConfirm: 'Turn on and delist',
  delistCancel: 'Keep listing',
} as const;

export function describeGroupTitle(orgName: string): string {
  return `Shared by ${orgName}`;
}

export function describeGroupDescription(count: number): string {
  if (count === 1) {
    return 'One workspace. It is reviewed by Mind Light before it is listed.';
  }
  return `${countWord(count)} workspaces. Each one is reviewed by Mind Light before it is listed.`;
}

export function describeWorkspaceRow(summary: SharedWorkspaceSummary): string {
  const shapes = `${pluralize(summary.cardCount, 'card')}, ${pluralize(summary.listCount, 'list')}.`;

  switch (summary.status) {
    case 'listed': {
      const usedBy = pluralize(summary.usedByCount ?? 0, 'nonprofit');
      const updated = formatShortUtcDate(summary.lastUpdatedAt);
      const updatedPart = updated ? ` Last updated ${updated}.` : '';
      return `Used by ${usedBy}.${updatedPart} ${shapes}`;
    }
    case 'in_review': {
      const submitted = formatShortUtcDate(summary.submittedAt);
      const submittedPart = submitted
        ? `Submitted ${submitted} by your team.`
        : 'Submitted by your team.';
      return `${submittedPart} Review usually takes 3 business days. ${shapes}`;
    }
    case 'submitted': {
      const submitted = formatShortUtcDate(summary.submittedAt);
      const submittedPart = submitted
        ? `Submitted ${submitted} by your team.`
        : 'Submitted by your team.';
      return `${submittedPart} Waiting for a reviewer. ${shapes}`;
    }
    case 'draft': {
      if (summary.blockerCount > 0) {
        return `Not submitted. Phil found ${pluralize(summary.blockerCount, 'thing')} to fix before it can be shared.`;
      }
      return `Not submitted. Ready to review. ${shapes}`;
    }
    default: {
      const unhandled: never = summary.status;
      void unhandled;
      return '';
    }
  }
}

export function describeReviewSub(packName: string): string {
  return `${packName}, as it will appear in the Workspace Store once it is listed.`;
}

export function describePreviewSub(
  accentLabel: string,
  cardCount: number,
  listCount: number,
): string {
  return `${accentLabel}. ${pluralize(cardCount, 'card')}, ${pluralize(listCount, 'list')}.`;
}

export function describePreviewFootnote(listName: string): string {
  return `Charts show shape only. Each nonprofit that adds this workspace starts with an empty ${listName} list and imports its own spreadsheet.`;
}

export function describeProvenance(check: StorePhilCheck): string {
  const checkedDate = formatShortUtcDate(check.checkedAt);
  const head = `Phil checked ${pluralize(check.cards, 'card')}, ${pluralize(check.filters, 'filter')} and ${pluralize(check.fields, 'field')} on ${checkedDate}.`;
  if (check.confirmedBy) {
    return `${head} ${check.confirmedBy} confirmed.`;
  }
  return `${head} Not confirmed yet.`;
}

export function describeDraftBlockersHint(blockerCount: number): string {
  return `Fix ${pluralize(blockerCount, 'thing')} first.`;
}

export function describeConfirmedAt(confirmedAt: string | null): string | null {
  if (!confirmedAt) return null;
  const formatted = formatShortUtcDate(confirmedAt);
  return formatted ? `Confirmed ${formatted}` : null;
}

export function describeSubmitSuccess(name: string): string {
  return `${name} submitted. Review usually takes 3 business days.`;
}

export function describeSubmitError(name: string): string {
  return `Could not submit ${name}. Nothing was shared.`;
}

export function describeWithdrawSuccess(name: string): string {
  return `${name} withdrawn. It is a draft again.`;
}

export function describeWithdrawError(name: string, statusLabel: string): string {
  return `Could not withdraw ${name}. It is still ${statusLabel.toLowerCase()}.`;
}

export function describeDelistMessage(names: readonly string[]): string {
  const list =
    names.length <= 1
      ? (names[0] ?? 'These workspaces')
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return `${list} will stop being listed. Nonprofits that already added them keep their copy.`;
}

export function describeRowActionLabel(
  summary: Pick<SharedWorkspaceSummary, 'name' | 'status'>,
  selected: boolean,
): { visible: string; ariaLabel: string } {
  if (selected) {
    return {
      visible: STORE_SHARING_COPY.rowButtonShowing,
      ariaLabel: `${STORE_SHARING_COPY.rowButtonShowing} for ${summary.name}`,
    };
  }
  const verb =
    summary.status === 'draft'
      ? STORE_SHARING_COPY.rowButtonContinue
      : STORE_SHARING_COPY.rowButtonManage;
  return {
    visible: verb,
    ariaLabel: `${verb} ${summary.name}`,
  };
}

export function describeStatusLabel(status: StoreReviewStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'submitted':
      return 'Submitted';
    case 'in_review':
      return 'In review';
    case 'listed':
      return 'Listed';
    default: {
      const unhandled: never = status;
      void unhandled;
      return '';
    }
  }
}
