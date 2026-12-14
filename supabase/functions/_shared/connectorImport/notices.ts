/**
 * What the person who asked for an import is told when it ends. Pure.
 *
 * Plain text, no markdown, no em dashes, and only facts the job holds: the
 * counts it wrote, or the reason it stopped. Titles fit the 140 character
 * check on `phil_notifications.title`; bodies fit its 1000 character check.
 */

import {
  CONNECTOR_NAMES,
  connectorDisplayName,
  countsPhrase,
  shortReason,
} from './statusSentence.ts';
import type { ImportConnector, ImportCounts } from './types.ts';

export interface NoticeText {
  title: string;
  body: string;
}

const OAUTH_PROVIDERS: ReadonlySet<string> = new Set([
  'salesforce',
  'quickbooks',
  'hubspot',
  'blackbaud',
  'financialedge',
  'financial_edge',
  'fenxt',
  'mailchimp',
  'plaid',
]);

function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
}

function providerLabel(provider: ImportConnector = 'kindful'): string {
  return CONNECTOR_NAMES[provider] ?? connectorDisplayName(provider);
}

function totalRecords(counts: ImportCounts): number {
  return (
    counts.donors +
    counts.gifts +
    (counts.grants ?? 0) +
    (counts.campaigns ?? 0) +
    (counts.accounts ?? 0) +
    (counts.transactions ?? 0)
  );
}

export function importDedupeKey(syncRunId: string | null, rootJobId: string): string {
  return syncRunId ? `import:${syncRunId}` : `import-job:${rootJobId}`;
}

export function finishedNotice(
  counts: ImportCounts,
  provider: ImportConnector = 'kindful',
): NoticeText {
  const name = providerLabel(provider);
  if (provider === 'monday') {
    const grants = plural(counts.grants ?? 0, 'grant', 'grants');
    const contacts = plural(counts.donors, 'contact', 'contacts');
    return {
      title: `Your Monday.com boards are in: ${grants} and ${contacts}.`,
      body: `I imported ${grants} and ${contacts} from Monday.com into your workspace.`,
    };
  }
  const accounts = counts.accounts ?? 0;
  const transactions = counts.transactions ?? 0;
  if (counts.donors === 0 && counts.gifts === 0 && (accounts > 0 || transactions > 0)) {
    const summary = countsPhrase(counts);
    return {
      title: `Your ${name} ledger is in: ${summary}.`,
      body: `I imported ${summary} from ${name} into your workspace.`,
    };
  }
  if (counts.donors === 0 && counts.gifts === 0 && (counts.grants ?? 0) > 0) {
    const grants = plural(counts.grants ?? 0, 'grant', 'grants');
    return {
      title: `Your ${name} grants are in: ${grants}.`,
      body: `I imported ${grants} from ${name} into your workspace.`,
    };
  }
  const donors = plural(counts.donors, 'donor', 'donors');
  const gifts = plural(counts.gifts, 'gift', 'gifts');
  return {
    title: `Your donors are in: ${donors} and ${gifts} from ${name}.`,
    body: `I imported ${countsPhrase(counts)} from ${name}. They are in your donor list now.`,
  };
}

export function missingKeyNotice(provider: ImportConnector = 'kindful'): NoticeText {
  const name = providerLabel(provider);
  if (OAUTH_PROVIDERS.has(provider)) {
    return {
      title: `Your ${name} connection needs to be reconnected.`,
      body:
        `I could not import your ${name} records because no valid OAuth token is saved for this workspace. ` +
        `Reconnect ${name} under Integrations, then ask me to import again.`,
    };
  }
  return {
    title: `Your ${name} connection needs an API key.`,
    body:
      `I could not import your donors because no ${name} API key is saved for this workspace. ` +
      `Add your ${name} API token under Integrations, then ask me to import again.`,
  };
}

export function inactiveConnectionNotice(
  reason: string,
  provider: ImportConnector = 'kindful',
): NoticeText {
  const name = providerLabel(provider);
  return {
    title: `Your ${name} connection is not active.`,
    body: `I could not import your donors: ${shortReason(reason)}. Reconnect ${name} under Integrations, then ask me to import again.`,
  };
}

export function failedNotice(
  reason: string,
  counts: ImportCounts,
  provider: ImportConnector = 'kindful',
): NoticeText {
  const name = providerLabel(provider);
  const partial =
    totalRecords(counts) > 0
      ? ` Before it stopped I had imported ${countsPhrase(counts)}, and those records are saved.`
      : '';
  return {
    title: `Your ${name} import did not finish.`,
    body: `It stopped: ${shortReason(reason)}.${partial} Ask me to run it again when you are ready.`,
  };
}

export function truncatedNotice(
  counts: ImportCounts,
  provider: ImportConnector = 'kindful',
): NoticeText {
  const name = providerLabel(provider);
  const imported =
    totalRecords(counts) > 0
      ? ` I imported ${countsPhrase(counts)} first, and those records are saved.`
      : '';
  return {
    title: `Your ${name} import did not finish.`,
    body:
      'It reached the page ceiling without seeing the end of your data, so the sync is incomplete.' +
      imported +
      ` Contact support if your ${name} account has more data than this covers.`,
  };
}
