/**
 * Hook resolving the active custom workspace's blueprint pack into a starter plan,
 * list-card modules, and Phil bar placeholder.
 */
import { useMemo } from 'react';
import type { CardModule } from '../cardModule';
import type { V8ViewActionHandler } from '../viewFaceModel';
import type {
  BlueprintModelMapper,
  WorkspaceBlueprint,
  WorkspacePackStarterPlan,
} from './blueprintTypes';
import { findWorkspaceBlueprint } from './blueprints';
import { createListCardModule } from './createListCardModule';
import { packToPlan } from './packToPlan';
import { stripToStructure } from './stripToStructure';

const EMPTY_MODULES: readonly CardModule[] = [];

export interface ActiveWorkspaceRef {
  readonly id?: string | null;
  readonly label?: string | null;
}

export interface UseWorkspacePackPlanOptions {
  readonly blueprint?: WorkspaceBlueprint | null;
  readonly modelForCard?: BlueprintModelMapper;
  readonly onAction?: V8ViewActionHandler;
}

export interface WorkspacePackPlanResult {
  readonly blueprint: WorkspaceBlueprint | null;
  readonly plan: WorkspacePackStarterPlan | null;
  readonly modules: readonly CardModule[];
  readonly placeholder: string | null;
}

export function useWorkspacePackPlan(
  workspace: ActiveWorkspaceRef | null | undefined,
  options?: UseWorkspacePackPlanOptions,
): WorkspacePackPlanResult {
  const overrideBlueprint = options?.blueprint;
  const modelForCard = options?.modelForCard;
  const onAction = options?.onAction;
  const wsId = workspace?.id ?? null;
  const wsLabel = workspace?.label ?? null;

  return useMemo<WorkspacePackPlanResult>(() => {
    const blueprint =
      overrideBlueprint !== undefined
        ? overrideBlueprint
        : wsId || wsLabel
          ? findWorkspaceBlueprint({ id: wsId, name: wsLabel })
          : null;

    if (!blueprint) {
      return {
        blueprint: null,
        plan: null,
        modules: EMPTY_MODULES,
        placeholder: null,
      };
    }

    const effectiveBlueprint = modelForCard ? blueprint : stripToStructure(blueprint);
    const plan = packToPlan(effectiveBlueprint);
    const modules = effectiveBlueprint.cards.map((card) =>
      createListCardModule({
        card,
        blueprint: effectiveBlueprint,
        model: modelForCard?.(card, effectiveBlueprint),
        onAction,
      }),
    );
    const placeholder = effectiveBlueprint.workspace.phil_placeholder?.trim() || null;

    return { blueprint: effectiveBlueprint, plan, modules, placeholder };
  }, [modelForCard, onAction, overrideBlueprint, wsId, wsLabel]);
}
