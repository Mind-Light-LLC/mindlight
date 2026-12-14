/**
 * useRescaffoldWorkspace: the repair door for a bare grant.
 *
 * Two real populations have an application with ZERO grant_application_sections
 * rows: grants created by the old thin intake path before the single-path
 * unification landed, and grants whose scaffold step failed mid-intake (the
 * intake warns and continues). Their NOFO was parsed and the extract still sits
 * on the linked opportunity as `solicitation_parsed`, so the repair is a
 * client-side re-derive and re-insert: read the stored parse, derive seeds with
 * the SAME `buildWorkspaceFromExtract` the live intake uses, then call the SAME
 * idempotent `grantsApi.scaffoldWorkspace` + `syncNofoTimelineMilestones`.
 * No re-upload, no new LLM call.
 */
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { grantsApi } from '@api';
import {
  buildWorkspaceFromExtract,
  type NofoExtract,
} from '../../intake/buildWorkspaceFromExtract';
import { sectionQueryKey } from '../../hooks/useGrantSections';
import { syncNofoTimelineMilestones } from './syncNofoTimelineMilestones';

export type RescaffoldReason =
  'scaffolded' | 'already_scaffolded' | 'no_parsed_nofo' | 'no_sections_in_nofo' | 'error';

export interface RescaffoldResult {
  scaffolded: boolean;
  sectionCount: number;
  reason: RescaffoldReason;
}

export const solicitationParsedQueryKey = (applicationId: string) =>
  ['grants', 'solicitation-parsed', applicationId] as const;

export interface UseRescaffoldWorkspaceResult {
  /** True while the stored-parse probe is in flight. */
  checking: boolean;
  /** True when the stored parse exists AND derives at least one section. */
  canRescaffold: boolean;
  /** True while a rebuild is running. */
  busy: boolean;
  /** The last rebuild's honest outcome, null until one runs. */
  result: RescaffoldResult | null;
  rescaffold: () => Promise<RescaffoldResult>;
}

export function useRescaffoldWorkspace(params: {
  applicationId: string;
  nonprofitId: string | null | undefined;
  /** Pass true only when the caller knows the workspace is bare (zero sections). */
  enabled: boolean;
}): UseRescaffoldWorkspaceResult {
  const { applicationId, nonprofitId, enabled } = params;
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RescaffoldResult | null>(null);

  const probe = useQuery({
    queryKey: solicitationParsedQueryKey(applicationId),
    enabled: enabled && Boolean(applicationId),
    staleTime: 1000 * 60 * 5,
    queryFn: async (): Promise<Record<string, unknown> | null> => {
      const { data } = await grantsApi.readSolicitationParsed(applicationId);
      return data;
    },
  });

  const extract = (probe.data ?? null) as NofoExtract | null;
  const derivedSections = extract ? buildWorkspaceFromExtract(extract).sections.length : 0;
  const canRescaffold = Boolean(nonprofitId) && derivedSections > 0;

  const finish = useCallback((r: RescaffoldResult): RescaffoldResult => {
    setResult(r);
    return r;
  }, []);

  const rescaffold = useCallback(async (): Promise<RescaffoldResult> => {
    if (!nonprofitId) {
      return finish({ scaffolded: false, sectionCount: 0, reason: 'error' });
    }
    setBusy(true);
    try {
      const { data: parsed } = await grantsApi.readSolicitationParsed(applicationId);
      if (!parsed) {
        return finish({ scaffolded: false, sectionCount: 0, reason: 'no_parsed_nofo' });
      }
      const { sections, milestones } = buildWorkspaceFromExtract(parsed as NofoExtract);
      if (sections.length === 0) {
        return finish({ scaffolded: false, sectionCount: 0, reason: 'no_sections_in_nofo' });
      }
      const { skipped } = await grantsApi.scaffoldWorkspace({
        applicationId,
        nonprofitId,
        sections,
        milestones,
      });
      if (!skipped) {
        await syncNofoTimelineMilestones({ applicationId, nonprofitId, milestones });
      }
      // Bust the sections cache either way: on `skipped` a peer already
      // scaffolded, and the refetch is what flips the launcher open.
      await queryClient.invalidateQueries({ queryKey: sectionQueryKey(applicationId) });
      return finish(
        skipped
          ? { scaffolded: false, sectionCount: 0, reason: 'already_scaffolded' }
          : { scaffolded: true, sectionCount: sections.length, reason: 'scaffolded' },
      );
    } catch {
      return finish({ scaffolded: false, sectionCount: 0, reason: 'error' });
    } finally {
      setBusy(false);
    }
  }, [applicationId, nonprofitId, queryClient, finish]);

  return {
    checking: enabled && probe.isLoading,
    canRescaffold,
    busy,
    result,
    rescaffold,
  };
}
