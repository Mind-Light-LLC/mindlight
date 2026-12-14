/**
 * The application a deep link named, plus the direct door (`onOpenGrant`) into the 7-stage
 * `GrantScreen` (`grants:<applicationId>[:<stage>]`) where `ExportPanel`,
 * `ApprovedSubmissionGate`, and `AwardToBooksSection` live. Null means the link named no
 * application.
 */
import React, { createContext, useContext, useMemo } from 'react';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import type { GrantStage } from '../workspace-v2/grant/grantStageModel';
import type { GrantsCardLink } from './deepLinks';

export type OpenGrantWorkspaceFn = (applicationId: string, stage?: GrantStage | null) => void;

export interface GrantsOpenLink extends Pick<GrantsCardLink, 'applicationId' | 'stage'> {
  onOpenGrant: OpenGrantWorkspaceFn;
}

/** Canonical dashboard tab address for the 7-stage `GrantScreen`. */
export function buildGrantWorkspaceTabId(applicationId: string, stage?: GrantStage | null): string {
  const trimmed = applicationId.trim();
  if (!trimmed) return 'grants';
  return stage ? `grants:${trimmed}:${stage}` : `grants:${trimmed}`;
}

/** Dispatches a dashboard tab jump straight into the 7-stage `GrantScreen`. */
export function openGrantWorkspace(
  applicationId: string,
  stage?: GrantStage | null,
  label = 'Open grant workspace',
): string {
  const tabId = buildGrantWorkspaceTabId(applicationId, stage);
  dispatchDashboardTabNavigation(tabId, label);
  return tabId;
}

const defaultOpenGrant: OpenGrantWorkspaceFn = (applicationId, stage) => {
  if (!applicationId.trim()) return;
  openGrantWorkspace(applicationId, stage);
};

const NO_LINK: GrantsOpenLink = {
  applicationId: null,
  stage: null,
  onOpenGrant: defaultOpenGrant,
};

const GrantsOpenLinkContext = createContext<GrantsOpenLink>(NO_LINK);

interface ProviderProps {
  link: GrantsCardLink | null;
  onOpenGrant?: OpenGrantWorkspaceFn;
  children: React.ReactNode;
}

export function GrantsOpenLinkProvider({ link, onOpenGrant, children }: ProviderProps) {
  const applicationId = link?.applicationId ?? null;
  const stage = link?.stage ?? null;
  const value = useMemo<GrantsOpenLink>(
    () => ({
      applicationId,
      stage,
      onOpenGrant: onOpenGrant ?? defaultOpenGrant,
    }),
    [applicationId, onOpenGrant, stage],
  );
  return <GrantsOpenLinkContext.Provider value={value}>{children}</GrantsOpenLinkContext.Provider>;
}

/** The application the page was opened on, if any, plus the `GrantScreen` navigation door. */
export function useGrantsOpenLink(): GrantsOpenLink {
  return useContext(GrantsOpenLinkContext);
}
