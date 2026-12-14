import { clearinghouseApi, stakeholderWorkspacesApi, type BilateralArtifactKind } from '@api';
import type {
  CardActionExecutionContext,
  CardActionExecutionResult,
  CardActionFieldSpec,
} from './cardActionTypes';
import {
  buildBilateralSnapshotUndo,
  isWave1PreviewScope,
  requireWave1TargetNonprofit,
  unwrapWave1Api,
} from './wave1PersistenceHelpers';

export type NonprofitPlanTuple = readonly [rowTitle: string, metric: string, note: string];

export interface NonprofitLiveRunner {
  readonly runLive?: (
    v: Readonly<Record<string, string>>,
    ctx: CardActionExecutionContext,
    scopeId: string,
    nonprofitId: string,
  ) => Promise<Partial<CardActionExecutionResult> | void>;
}

export function parseNonprofitField(spec: string): CardActionFieldSpec {
  const first = spec.charAt(0);
  const kind = first === '#' ? 'number' : first === '?' ? 'select' : 'text';
  const body = kind === 'text' ? spec : spec.substring(1);
  const [key = '', label = '', rawDefault = ''] = body.split('~');
  if (kind !== 'select') return { key, label, kind, defaultValue: rawDefault };
  const options = rawDefault.split(';').map((item) => {
    const [value = item, optLabel = value] = item.split('|');
    return { value, label: optLabel };
  });
  return { key, label, kind: 'select', defaultValue: options[0]?.value ?? '', options };
}

export const resolveNonprofitValues = (
  ctx: CardActionExecutionContext,
  fields: readonly CardActionFieldSpec[],
): Record<string, string> =>
  Object.fromEntries(fields.map((f) => [f.key, ctx.formValues[f.key]?.trim() || f.defaultValue]));

export async function freezeNonprofitArtifactWithUndo(params: {
  issuerNonprofitId: string;
  artifactKind: BilateralArtifactKind;
  title: string;
  canonicalDocumentAst: Record<string, unknown>;
}): Promise<Partial<CardActionExecutionResult>> {
  const snap = unwrapWave1Api(await clearinghouseApi.freezeBilateralArtifactSnapshot(params));
  const undo = buildBilateralSnapshotUndo(snap?.id, 'nonprofit');
  return undo ? { undo } : {};
}

export async function executeNonprofitLiveEffects(
  v: Readonly<Record<string, string>>,
  ctx: CardActionExecutionContext,
  [rowTitle, metric]: NonprofitPlanTuple,
  prov: string,
  opts?: NonprofitLiveRunner,
): Promise<Partial<CardActionExecutionResult>> {
  if (isWave1PreviewScope(ctx)) return {};
  const scopeId = ctx.workspaceScopeId!.trim();
  const npId = requireWave1TargetNonprofit(
    ctx,
    'Select an active nonprofit workspace before committing this record.',
  );
  const rawExtra = opts?.runLive ? await opts.runLive(v, ctx, scopeId, npId) : undefined;
  const extra: Partial<CardActionExecutionResult> = rawExtra ? rawExtra : {};
  if (ctx.card.key === 'custom-workspaces') return extra;

  const list = await stakeholderWorkspacesApi.listCustomWorkspaces(scopeId);
  if (!list[0]) return extra;
  const inserted = await stakeholderWorkspacesApi.insertStoreRow({
    workspaceId: list[0].id,
    workspaceScopeId: scopeId,
    rowData: { card: ctx.card.key, title: rowTitle, metric },
    sourceOrigin: 'manual',
    provenanceRef: prov,
  });
  return { ...extra, ...(inserted?.id ? { createdStoreRowId: inserted.id } : {}) };
}
