import { useCallback, useEffect, useRef, type Dispatch } from 'react';
import { WORKSPACE_CARD_KEYS, workspaceGenesisApi } from '@api';
import type { GenesisSheetSummary, SheetColumn, SheetPreview } from './genesisTypes';
import type { GenesisAction } from './genesisReducer';

export interface UseGenesisProposalArgs {
  nonprofitId: string | null;
  dispatch: Dispatch<GenesisAction>;
}

export interface AskPhilInput {
  description: string;
  sheet: SheetPreview | null;
  columns: readonly SheetColumn[];
}

function buildSheetSummary(
  sheet: SheetPreview | null,
  columns: readonly SheetColumn[],
): GenesisSheetSummary | null {
  if (!sheet) return null;
  return {
    fileName: sheet.fileName,
    sheetName: sheet.sheetName,
    rowCount: sheet.rowCount,
    columns: columns.map((col) => ({
      header: col.header,
      type: col.type,
    })),
  };
}

export function useGenesisProposal({ nonprofitId, dispatch }: UseGenesisProposalArgs) {
  const nextIdRef = useRef(1);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const askPhil = useCallback(
    async ({ description, sheet, columns }: AskPhilInput) => {
      const trimmed = description.trim();
      if (!trimmed && !sheet) return;

      const requestId = nextIdRef.current;
      nextIdRef.current += 1;
      dispatch({ type: 'ASK_PHIL', requestId });

      const resolvedOrgId = nonprofitId?.trim() ?? '';
      if (!resolvedOrgId) {
        if (mountedRef.current) {
          dispatch({ type: 'PROPOSAL_FAILED', requestId, code: 'unauthorized' });
        }
        return;
      }

      const effectiveDescription =
        trimmed || `Organize a workspace around ${sheet?.fileName ?? 'this sheet'}.`;

      const outcome = await workspaceGenesisApi.propose({
        nonprofitId: resolvedOrgId,
        description: effectiveDescription,
        sheet: buildSheetSummary(sheet, columns),
        catalogKeys: WORKSPACE_CARD_KEYS.programs,
      });

      if (!mountedRef.current) return;

      if (outcome.ok === false) {
        dispatch({ type: 'PROPOSAL_FAILED', requestId, code: outcome.error });
        return;
      }

      if (outcome.proposal.kind === 'cannot_build') {
        dispatch({
          type: 'PROPOSAL_CANNOT_BUILD',
          requestId,
          reason: outcome.proposal.reason,
        });
        return;
      }

      dispatch({
        type: 'PROPOSAL_OK',
        requestId,
        proposal: outcome.proposal,
      });
    },
    [dispatch, nonprofitId],
  );

  const abort = useCallback(() => {
    nextIdRef.current += 1;
    dispatch({ type: 'ABORT' });
  }, [dispatch]);

  return { askPhil, abort };
}
