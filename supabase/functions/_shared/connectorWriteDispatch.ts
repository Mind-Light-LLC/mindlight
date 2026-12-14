/**
 * The ONE place a connector write leaves this system.
 *
 * Every write-out request goes: load the connector -> plan it (pure governance)
 * -> refuse, or return the plan, or hand the plan to the adapter. There is no
 * second path, so an adapter cannot be called with an unplanned payload and a
 * caller cannot skip the confirm.
 *
 * Nothing here catches errors on the adapter's behalf and turns them into
 * success. A provider call that throws, returns a non-2xx, or returns a body we
 * cannot read an id out of all come back `status: 'failed'` with the reason.
 * "Probably created, cannot say what" is the one outcome that must never be
 * reported as written, because the operator's next move (retry) doubles the
 * record if we are wrong.
 */
import {
  type ConnectorWriteCapableAdapter,
  type ConnectorWritePlan,
  type ConnectorWriteRequest,
  type ConnectorWriteResult,
} from './connectorWriteContract.ts';
import { planConnectorWrite } from './connectorWriteGovernance.ts';
import { getIntegrationConnector } from './connectorPlatform.ts';
import type { WriteMapperContext } from './adapters/mappers/writeMappers.ts';

/**
 * The provider-specific bits a mapper needs, read off the connector row that
 * OAuth wrote. Never off the request: a caller-supplied realm id would let one
 * workspace aim another company's books.
 */
function mapperContextFor(connector: Record<string, any> | null): WriteMapperContext {
  const metadata = connector?.account_metadata ?? {};
  return {
    realmId: metadata.realm_id ?? null,
    instanceUrl: metadata.instance_url ?? null,
  };
}

function resultFrom(
  plan: ConnectorWritePlan,
  status: ConnectorWriteResult['status'],
  extra: Partial<ConnectorWriteResult> = {},
): ConnectorWriteResult {
  return {
    provider: plan.provider,
    operation: plan.operation,
    mode: plan.mode,
    status,
    plan,
    externalId: null,
    externalUrl: null,
    error: null,
    ...extra,
  };
}

export async function dispatchConnectorWrite(
  supabase: any,
  adapter: unknown,
  request: ConnectorWriteRequest,
): Promise<ConnectorWriteResult> {
  const connector = await getIntegrationConnector(
    supabase,
    request.nonprofitId,
    request.provider,
  ).catch(() => null);

  const plan = await planConnectorWrite({
    nonprofitId: request.nonprofitId,
    provider: request.provider,
    operation: request.operation,
    payload: request.payload ?? {},
    connector,
    idempotencyKey: request.idempotencyKey ?? null,
    confirm: request.confirm === true,
    mapperContext: mapperContextFor(connector),
  });

  if (!plan.allowed) return resultFrom(plan, 'refused');

  // Allowed but unconfirmed: this is the default and it is the product. The
  // caller gets the exact body, the warnings, and the idempotency key, and
  // decides.
  if (plan.mode !== 'live') return resultFrom(plan, 'planned');

  const writer = adapter as Partial<ConnectorWriteCapableAdapter> | null;
  if (typeof writer?.writeRecord !== 'function') {
    return resultFrom(
      {
        ...plan,
        allowed: false,
        mode: 'dry_run',
        envelope: null,
        refusals: [
          ...plan.refusals,
          {
            code: 'write_not_implemented',
            message: `The ${plan.provider} adapter declares ${plan.operation} but does not implement writeRecord.`,
          },
        ],
      },
      'refused',
    );
  }

  try {
    const ref = await writer.writeRecord(plan, connector as Record<string, any>);
    if (!ref?.externalId) {
      return resultFrom(plan, 'failed', {
        error: `${plan.provider} accepted the request but returned no record id. Check ${plan.provider} before retrying: the record may exist.`,
      });
    }
    return resultFrom(plan, 'written', {
      externalId: ref.externalId,
      externalUrl: ref.externalUrl ?? null,
    });
  } catch (err) {
    return resultFrom(plan, 'failed', { error: (err as Error).message });
  }
}
