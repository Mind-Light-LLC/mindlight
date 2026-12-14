/**
 * The connector write bridge: every declared connector write operation becomes a
 * Phil write capability, STAGED for approval and executed only through the
 * existing connector write path.
 *
 * WHY. `PROVIDER_DEFINITIONS[slug].writeOperations` already declares what each
 * provider can push out (today: Salesforce create_constituent and
 * create_opportunity, QuickBooks create_bill, Bloomerang create_constituent and
 * record_gift), and `connectorWriteDispatch.ts` is the one place such a write
 * leaves the system, planned by `connectorWriteGovernance.ts`. Phil had no verb
 * for any of it. This module derives `<operation>_in_<slug>` from the registry,
 * so declaring a write operation on a provider is the whole change.
 *
 * STAGE, NEVER EXECUTE IN-TURN. Every capability here is `access: 'write'`, so
 * `createActionTools` offers it as a `commits_on_approve` tool whose `stage()`
 * builds a TaskAction and writes nothing. The handler below is the approval
 * executor: it runs only after a human approves, and all it does is hand the
 * staged arguments to `dispatchConnectorWrite` with `confirm: true`. Governance
 * re-derives everything there: the connector row (never the model's), the
 * provider's support for the operation, payload validation, the idempotency key,
 * and the exact envelope. There is no second write path.
 *
 * WHERE IT RUNS TODAY, stated in tense. The surface registry declares these
 * `executor: 'world_model'`, which `workItemBridge.ts` records as not yet
 * executable from the client, the same state as the Discovery Map toggles.
 * Approving one records the decision; the authenticated edge endpoint that would
 * invoke this handler after approval does not exist yet. Nothing here pretends
 * otherwise.
 *
 * No `any`. No em dashes.
 */

import { PROVIDER_DEFINITIONS, type ProviderDefinition } from '../../connectorRegistry.ts';
import { dispatchConnectorWrite } from '../../connectorWriteDispatch.ts';
import {
  CONNECTOR_WRITE_OPERATIONS,
  type ConnectorWriteRequest,
  type ConnectorWriteResult,
} from '../../connectorWriteContract.ts';
import type {
  Capability,
  CapabilityDomain,
  CapabilityHandler,
  CapabilityInputSchema,
  CapabilityContext,
} from './types.ts';

/** Human names for the provider slugs that can write today, for tool copy only. */
const PROVIDER_LABEL: Readonly<Record<string, string>> = {
  salesforce: 'Salesforce',
  quickbooks: 'QuickBooks',
  bloomerang: 'Bloomerang',
};

/** The staged key that makes a retried approval the same provider operation. */
export const OPERATION_KEY_ARG = 'operation_key';

interface OperationShape {
  domain: CapabilityDomain;
  /** The workspace surface the write belongs to (money or personal data). */
  surface: string;
  what: string;
  input: CapabilityInputSchema;
}

const str = (description: string) => ({ type: 'string' as const, description });
const DATE = 'A date as YYYY-MM-DD, taken from what the user said.';

/**
 * The canonical payload each operation takes, mirroring `validateWritePayload`
 * in connectorWriteGovernance.ts. A fact about the canonical write contract,
 * not about any one provider.
 */
export const CONNECTOR_WRITE_SHAPES: Readonly<Record<string, OperationShape>> = {
  create_constituent: {
    domain: 'donors',
    surface: 'donors',
    what: 'create a new constituent (a person or an organization)',
    input: {
      type: 'object',
      properties: {
        entity_type: {
          type: 'string',
          enum: ['person', 'organization'],
          description: 'person or organization. Defaults to person.',
        },
        first_name: str('First name, as the user gave it.'),
        last_name: str('Last name, as the user gave it. Required for a person.'),
        org_name: str('Organization name. Required for an organization.'),
        email: str('Email address, as the user gave it.'),
        phone: str('Phone number, as the user gave it.'),
      },
      required: [],
    },
  },
  record_gift: {
    domain: 'donors',
    surface: 'donors',
    what: 'record a gift against an existing constituent',
    input: {
      type: 'object',
      properties: {
        constituent_external_id: str(
          'The constituent id in the provider, read from a synced record. Never invented.',
        ),
        amount: {
          type: 'number',
          minimum: 0.01,
          maximum: 10000000,
          description: 'Gift amount in dollars.',
        },
        received_date: str(DATE),
        payment_method: str('How it was paid, as the user said it.'),
        note: str('A short note for the record.'),
      },
      required: ['constituent_external_id', 'amount', 'received_date'],
    },
  },
  create_opportunity: {
    domain: 'donors',
    surface: 'donors',
    what: 'create a fundraising opportunity',
    input: {
      type: 'object',
      properties: {
        name: str('Opportunity name, as the user gave it.'),
        amount: {
          type: 'number',
          minimum: 0.01,
          maximum: 10000000,
          description: 'Amount in dollars.',
        },
        close_date: str(DATE),
        stage: str('The pipeline stage, as the user named it.'),
        account_external_id: str('The account id in the provider, read from a synced record.'),
        description: str('A short description.'),
      },
      required: ['name', 'amount', 'close_date', 'stage'],
    },
  },
  create_bill: {
    domain: 'finance',
    surface: 'financials:spending',
    what: 'create a vendor bill',
    input: {
      type: 'object',
      properties: {
        vendor_external_id: str('The vendor id in the provider, read from a synced record.'),
        txn_date: str(DATE),
        due_date: str(DATE),
        lines: {
          type: 'array',
          items: { type: 'object' },
          description:
            'Bill lines, each { amount (dollars), account_external_id (the expense account id in the provider), description }.',
        },
        memo: str('A short memo.'),
      },
      required: ['vendor_external_id', 'txn_date', 'lines'],
    },
  },
};

/** The capability name one provider write operation yields. */
export function connectorWriteCapabilityName(slug: string, operation: string): string {
  return `${operation}_in_${slug.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
}

/** What the handler needs, injectable so tests never reach a provider. */
export interface ConnectorWriteDeps {
  dispatch: (
    supabase: unknown,
    adapter: unknown,
    request: ConnectorWriteRequest,
  ) => Promise<ConnectorWriteResult>;
  adapterFor: (
    provider: string,
    nonprofitId: string,
    db: CapabilityContext['db'],
  ) => Promise<unknown>;
}

/** Loaded lazily: the factory pulls every adapter, which a read turn never needs. */
async function defaultAdapterFor(
  provider: string,
  nonprofitId: string,
  db: CapabilityContext['db'],
): Promise<unknown> {
  const { AdapterFactory } = await import('../../adapters/AdapterFactory.ts');
  type FactoryClient = Parameters<typeof AdapterFactory.getAdapter>[2];
  return AdapterFactory.getAdapter(provider, nonprofitId, db as unknown as FactoryClient);
}

export const DEFAULT_CONNECTOR_WRITE_DEPS: ConnectorWriteDeps = {
  dispatch: dispatchConnectorWrite,
  adapterFor: defaultAdapterFor,
};

/**
 * The approval executor for one provider write. Hands the staged arguments to
 * the connector write dispatch with `confirm: true`; governance decides the rest.
 */
export function createConnectorWriteHandler(
  provider: string,
  operation: string,
  deps: ConnectorWriteDeps = DEFAULT_CONNECTOR_WRITE_DEPS,
): CapabilityHandler {
  return async (args, ctx) => {
    const nonprofitId = ctx.nonprofitId;
    if (!nonprofitId) return { ok: false, error: 'No organization in context' };
    const { [OPERATION_KEY_ARG]: key, ...payload } = args;
    let result: ConnectorWriteResult;
    try {
      const adapter = await deps.adapterFor(provider, nonprofitId, ctx.db);
      result = await deps.dispatch(ctx.db, adapter, {
        nonprofitId,
        provider,
        operation,
        payload,
        idempotencyKey: typeof key === 'string' && key.trim() ? key.trim() : null,
        confirm: true,
      });
    } catch {
      return { ok: false, error: `The ${provider} ${operation} did not complete.` };
    }
    if (result.status !== 'written') {
      const reasons = result.plan.refusals.map((r) => r.message).join(' ');
      return {
        ok: false,
        error: (result.error || reasons || `Not written (${result.status}).`).slice(0, 400),
      };
    }
    return {
      ok: true,
      data: {
        provider,
        operation,
        status: result.status,
        externalId: result.externalId,
        externalUrl: result.externalUrl,
        summary: result.plan.summary,
        warnings: result.plan.warnings,
      },
      provenance: { source: `${provider} (${operation})`, asOf: new Date().toISOString() },
    };
  };
}

/** One write capability per (provider, declared write operation). */
export function buildConnectorWriteCapabilities(
  providers: Readonly<Record<string, ProviderDefinition>>,
  deps: ConnectorWriteDeps = DEFAULT_CONNECTOR_WRITE_DEPS,
): Capability[] {
  const out: Capability[] = [];
  for (const [slug, def] of Object.entries(providers)) {
    for (const operation of def.writeOperations ?? []) {
      const shape = CONNECTOR_WRITE_SHAPES[operation];
      if (!shape || !(CONNECTOR_WRITE_OPERATIONS as string[]).includes(operation)) continue;
      const label = PROVIDER_LABEL[slug] ?? slug;
      out.push({
        name: connectorWriteCapabilityName(slug, operation),
        description:
          `Use when the user asks you to ${shape.what} in ${label}. Stages the write for a ` +
          `person to approve; nothing is sent to ${label} until they do. Use only values the ` +
          'user gave or ids read from synced records, and never invent an id. If ' +
          `${label} is not connected the write is refused, so say so.`,
        access: 'write',
        scope: 'workspace',
        domain: shape.domain,
        input: shape.input,
        output: {
          type: 'object',
          description: `The ${label} record created, or the reason it was not.`,
          fields: {
            status: { type: 'string' },
            externalId: { type: ['string', 'null'] },
            summary: { type: 'string' },
          },
        },
        preconditions: { requiredEntities: [], requiresAuth: true },
        handler: createConnectorWriteHandler(slug, operation, deps),
        tags: ['integrations', 'connector', `connector:${slug}`, `connector-write:${operation}`],
      });
    }
  }
  return out;
}

export const CONNECTOR_WRITE_CAPABILITIES: readonly Capability[] = Object.freeze(
  buildConnectorWriteCapabilities(PROVIDER_DEFINITIONS),
);

export const CONNECTOR_WRITE_CAPABILITY_NAMES: readonly string[] = CONNECTOR_WRITE_CAPABILITIES.map(
  (c) => c.name,
);

/** The provider and operation behind a generated write capability, or null. */
export function connectorWriteTarget(name: string): { provider: string; operation: string } | null {
  const cap = CONNECTOR_WRITE_CAPABILITIES.find((c) => c.name === name);
  const provider = cap?.tags?.find((t) => t.startsWith('connector:'))?.slice('connector:'.length);
  const operation = cap?.tags
    ?.find((t) => t.startsWith('connector-write:'))
    ?.slice('connector-write:'.length);
  return provider && operation ? { provider, operation } : null;
}

/** The surface write each generated capability declares, for the platform registry. */
export function connectorSurfaceWrites(
  surface: string,
): { action: string; level: 'confirm'; executor: 'world_model' }[] {
  return CONNECTOR_WRITE_CAPABILITY_NAMES.filter((name) => {
    const target = connectorWriteTarget(name);
    return target !== null && CONNECTOR_WRITE_SHAPES[target.operation]?.surface === surface;
  }).map((action) => ({ action, level: 'confirm', executor: 'world_model' }));
}
