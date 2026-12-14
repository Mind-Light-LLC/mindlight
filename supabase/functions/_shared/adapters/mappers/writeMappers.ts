/**
 * Canonical write payload -> the provider's request body, and the provider's
 * response -> a canonical external reference.
 *
 * The mirror image of `crmMappers.ts`, which maps provider records into our
 * canonical shape on the way IN. Kept pure and kept here, away from the
 * adapters, for one reason: this is the part that decides what actually lands in
 * a nonprofit's system of record, and it is the part that must be verifiable
 * without credentials. `connector-write-out.test.ts` asserts these bodies field
 * by field.
 *
 * Provider request shapes are as documented by each vendor:
 *   Salesforce REST sObject create (v59.0), Bloomerang v1, QuickBooks Online v3.
 * They have NOT been exercised against a live tenant from this repo. That is
 * what the dry-run default is for: the plan shows the caller the exact body
 * before anything is sent.
 */
import type {
  ConnectorWriteEnvelope,
  ConnectorWriteExternalRef,
} from '../../connectorWriteContract.ts';
import { requireQuickBooksRequestId } from '../quickbooks/requestId.ts';

export interface WriteMapperContext {
  /** QuickBooks company file id. Required for the QuickBooks path. */
  realmId?: string | null;
  /** Scoped QuickBooks request identity derived by governance. */
  requestId?: string | null;
  /** Salesforce instance origin, used only to build a human-followable record URL. */
  instanceUrl?: string | null;
}

const SALESFORCE_API_VERSION = 'v59.0';
/** Pinned so a body we tested is not silently reinterpreted by a newer minor version. */
const QUICKBOOKS_MINOR_VERSION = '65';

const str = (value: unknown): string | undefined => {
  if (value === null || value === undefined || value === '') return undefined;
  return String(value);
};

/** Drop undefined keys so a body carries only what the caller actually supplied. */
function compact(body: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(body).filter(([, value]) => value !== undefined));
}

// ─── Salesforce ─────────────────────────────────────────────────────────────

function salesforceEnvelope(
  operation: string,
  payload: Record<string, unknown>,
): ConnectorWriteEnvelope {
  const base = `/services/data/${SALESFORCE_API_VERSION}/sobjects`;

  if (operation === 'create_opportunity') {
    return {
      method: 'POST',
      path: `${base}/Opportunity`,
      body: compact({
        Name: payload.name,
        Amount: payload.amount,
        CloseDate: payload.close_date,
        StageName: payload.stage,
        AccountId: str(payload.account_external_id),
        CampaignId: str(payload.campaign_external_id),
        Description: str(payload.description),
      }),
    };
  }

  // create_constituent. Salesforce has no "constituent"; a person is a Contact
  // and an organization is an Account, and they take different name fields.
  if (payload.entity_type === 'organization') {
    return {
      method: 'POST',
      path: `${base}/Account`,
      body: compact({
        Name: payload.org_name,
        Phone: str(payload.phone),
        BillingStreet: str(payload.address_line1),
        BillingCity: str(payload.address_city),
        BillingState: str(payload.address_state),
        BillingPostalCode: str(payload.address_zip),
      }),
    };
  }

  return {
    method: 'POST',
    path: `${base}/Contact`,
    body: compact({
      FirstName: str(payload.first_name),
      LastName: payload.last_name,
      Email: str(payload.email),
      Phone: str(payload.phone),
      MailingStreet: str(payload.address_line1),
      MailingCity: str(payload.address_city),
      MailingState: str(payload.address_state),
      MailingPostalCode: str(payload.address_zip),
    }),
  };
}

// ─── Bloomerang ─────────────────────────────────────────────────────────────

function bloomerangEnvelope(
  operation: string,
  payload: Record<string, unknown>,
): ConnectorWriteEnvelope {
  if (operation === 'record_gift') {
    return {
      method: 'POST',
      path: '/v1/transaction',
      body: compact({
        AccountId: Number(payload.constituent_external_id) || payload.constituent_external_id,
        Date: payload.received_date,
        Amount: payload.amount,
        Method: str(payload.payment_method),
        Note: str(payload.note),
        // Bloomerang requires at least one designation and the designation
        // amounts must sum to Amount. One designation carrying the full amount
        // is the only split we can derive from a canonical gift.
        Designations: [
          compact({
            Amount: payload.amount,
            Type: 'Donation',
            CampaignId: str(payload.campaign_external_id),
            FundId: str(payload.fund_external_id),
            AppealId: str(payload.appeal_external_id),
          }),
        ],
      }),
    };
  }

  const isOrg = payload.entity_type === 'organization';
  return {
    method: 'POST',
    path: '/v1/constituent',
    body: compact({
      Type: isOrg ? 'Organization' : 'Individual',
      FullName: isOrg ? payload.org_name : undefined,
      FirstName: isOrg ? undefined : str(payload.first_name),
      LastName: isOrg ? undefined : payload.last_name,
      PrimaryEmail: payload.email ? { Type: 'Home', Value: payload.email } : undefined,
      PrimaryPhone: payload.phone ? { Type: 'Home', Number: payload.phone } : undefined,
      PrimaryAddress: payload.address_line1
        ? compact({
            Type: 'Home',
            Street: payload.address_line1,
            City: str(payload.address_city),
            State: str(payload.address_state),
            PostalCode: str(payload.address_zip),
          })
        : undefined,
    }),
  };
}

// ─── QuickBooks ─────────────────────────────────────────────────────────────

function quickbooksEnvelope(
  payload: Record<string, unknown>,
  context: WriteMapperContext,
): ConnectorWriteEnvelope {
  const realmId = str(context.realmId)?.trim();
  if (!realmId) {
    throw new Error(
      'QuickBooks write-out needs the company file id (realm_id) on the connector. Reconnect QuickBooks.',
    );
  }
  const requestId = requireQuickBooksRequestId(context.requestId);

  return {
    method: 'POST',
    path: `/v3/company/${encodeURIComponent(realmId)}/bill?minorversion=${QUICKBOOKS_MINOR_VERSION}&requestid=${encodeURIComponent(requestId)}`,
    body: compact({
      VendorRef: { value: String(payload.vendor_external_id) },
      TxnDate: payload.txn_date,
      DueDate: str(payload.due_date),
      DocNumber: str(payload.doc_number),
      PrivateNote: str(payload.memo),
      CurrencyRef: payload.currency ? { value: payload.currency } : undefined,
      Line: (payload.lines as Array<Record<string, unknown>>).map((line) =>
        compact({
          DetailType: 'AccountBasedExpenseLineDetail',
          Amount: line.amount,
          Description: str(line.description),
          AccountBasedExpenseLineDetail: {
            AccountRef: { value: String(line.account_external_id) },
          },
        }),
      ),
    }),
  };
}

// ─── Entry points ───────────────────────────────────────────────────────────

/**
 * Build the request that would create this record in the provider.
 *
 * Throws for a provider/operation pair with no mapping. Callers reach this only
 * after `providerSupportsWrite` has passed, so a throw here means the registry
 * declares a capability this module does not implement, which is a bug worth
 * surfacing loudly rather than a caller error.
 */
export function buildWriteEnvelope(
  provider: string,
  operation: string,
  payload: Record<string, unknown>,
  context: WriteMapperContext = {},
): ConnectorWriteEnvelope {
  switch (provider) {
    case 'salesforce':
      return salesforceEnvelope(operation, payload);
    case 'bloomerang':
      return bloomerangEnvelope(operation, payload);
    case 'quickbooks':
      return quickbooksEnvelope(payload, context);
    default:
      throw new Error(`No write mapping is implemented for ${provider}.${operation}.`);
  }
}

/**
 * Pull the created record's id out of a provider response.
 *
 * A response we cannot read an id from is NOT treated as success by the caller:
 * `connectorWriteDispatch` turns a null externalId into a failed result, because
 * "we probably created something but cannot say what" is the worst state to
 * report as written.
 */
export function readExternalRef(
  provider: string,
  response: Record<string, unknown>,
  context: WriteMapperContext = {},
): ConnectorWriteExternalRef {
  switch (provider) {
    case 'salesforce': {
      const id = str(response?.id) ?? null;
      const instanceUrl = str(context.instanceUrl);
      return {
        externalId: id,
        externalUrl: id && instanceUrl ? `${instanceUrl.replace(/\/$/, '')}/${id}` : null,
        raw: response ?? null,
      };
    }
    case 'bloomerang': {
      const id = str(response?.Id) ?? null;
      return { externalId: id, externalUrl: null, raw: response ?? null };
    }
    case 'quickbooks': {
      const bill = response.Bill;
      const id =
        bill &&
        typeof bill === 'object' &&
        !Array.isArray(bill) &&
        'Id' in bill &&
        typeof bill.Id === 'string'
          ? bill.Id.trim() || null
          : null;
      return { externalId: id, externalUrl: null, raw: response ?? null };
    }
    default:
      return { externalId: null, externalUrl: null, raw: response ?? null };
  }
}
