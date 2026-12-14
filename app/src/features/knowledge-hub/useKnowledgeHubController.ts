import React, {
  createElement as h,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { memoryExportApi, teamApi, type CapabilityRoutingState } from '@api';
import api from '@api/client';
import { triggerDownload } from '@lib/export/pdfHelpers';
import { radius, typography } from '@styles/tokens';
import { HUB_TOKENS, getHubDomainTone } from './knowledgeHubTokens';
import type { TeamMember } from './types';

const CAP_LABELS: Record<string, string> = {
  grants: 'sending any grant application',
  finance: 'recording a financial change',
  donors: 'sending a donor communication',
  programs: 'publishing a program update',
};

export function formatRoutingRules(routing: CapabilityRoutingState | null, team: TeamMember[]) {
  if (!Array.isArray(routing?.routes) || routing.routes.length === 0) return [];
  const posById = new Map((routing.positions ?? []).map((p) => [p.id, p.title]));
  const seatLabel = (posId: string | null) => {
    const a = posId
      ? (routing.assignments ?? []).find((x) => x.position_id === posId && x.status === 'active')
      : null;
    const m = a
      ? team.find(
          (t) =>
            (a.team_member_id && t.id === a.team_member_id) ||
            (a.profile_id && t.profile_id === a.profile_id),
        )
      : null;
    return m?.full_name ?? m?.profiles?.full_name ?? (posId ? posById.get(posId) : null) ?? null;
  };
  return routing.routes
    .filter((r) => r.status === 'active' && (r.approver_position_id || r.owner_position_id))
    .map((r) => {
      const cap = CAP_LABELS[r.capability_key] ?? `handling ${r.capability_key}`;
      const app = seatLabel(r.approver_position_id);
      const who = app ?? seatLabel(r.owner_position_id) ?? 'the assigned seat';
      return {
        key: r.capability_key,
        text: `"Before ${cap}, route to ${who}${app ? ' for final sign-off' : ''}."`,
      };
    });
}

export type KnowledgeHubTabId =
  'everything' | 'knowledge' | 'audit' | 'memories' | 'documents' | 'files' | 'queue' | 'activity';
export type KnowledgeHubRenderedTabId =
  'everything' | 'knowledge' | 'audit' | 'memories' | 'documents';
export type KnowledgeHubWorkspaceFilter = 'grants' | 'finances' | 'donors' | 'programs' | 'unfiled';

export const HUB_SECTIONS: ReadonlyArray<{
  key: KnowledgeHubRenderedTabId;
  label: string;
  alias?: string;
}> = [
  { key: 'everything', label: 'Everything' },
  { key: 'knowledge', label: 'The story you share', alias: 'Body of Knowledge' },
  { key: 'memories', label: 'What Phil remembers', alias: 'Memories' },
  { key: 'documents', label: 'Documents', alias: 'Files' },
  { key: 'audit', label: 'Who did what', alias: 'Audit log' },
];
export const WORKSPACE_FILTERS: ReadonlyArray<{ key: KnowledgeHubWorkspaceFilter; label: string }> =
  [
    { key: 'grants', label: 'Grants' },
    { key: 'finances', label: 'Finances' },
    { key: 'donors', label: 'Donors' },
    { key: 'programs', label: 'Programs' },
    { key: 'unfiled', label: 'Unfiled' },
  ];

export function stepHubTab(key: string, activeTab: KnowledgeHubRenderedTabId) {
  const d =
    key === 'ArrowDown' || key === 'ArrowRight'
      ? 1
      : key === 'ArrowUp' || key === 'ArrowLeft'
        ? -1
        : 0;
  const idx = HUB_SECTIONS.findIndex((s) => s.key === activeTab);
  return d
    ? (HUB_SECTIONS[(idx + d + HUB_SECTIONS.length) % HUB_SECTIONS.length]?.key ?? null)
    : null;
}

export function normalizeHubTab(tab: KnowledgeHubTabId | undefined): KnowledgeHubRenderedTabId {
  if (tab === 'everything') return 'everything';
  if (tab === 'documents' || tab === 'files') return 'documents';
  if (tab === 'memories') return 'memories';
  if (tab === 'audit' || tab === 'queue' || tab === 'activity') return 'audit';
  return 'knowledge';
}

export interface KnowledgeHubController {
  activeTab: KnowledgeHubRenderedTabId;
  setActiveTab: (tab: KnowledgeHubRenderedTabId) => void;
  workspaceFilter: KnowledgeHubWorkspaceFilter | null;
  setWorkspaceFilter: (ws: KnowledgeHubWorkspaceFilter | null) => void;
  toggleWorkspaceFilter: (ws: KnowledgeHubWorkspaceFilter) => void;
  auditInitialFilter: 'all' | 'pending';
  currentUserId: string | null;
  team: TeamMember[];
  currentMember: TeamMember | null;
  canManage: boolean;
  identityLoading: boolean;
  identityError: string | null;
  reloadIdentity: () => Promise<void>;
  exporting: boolean;
  exportError: string | null;
  handleExportBundle: () => Promise<void>;
}

export function useKnowledgeHubController({
  isOpen,
  nonprofitId,
  initialTab,
  team,
}: {
  isOpen: boolean;
  nonprofitId: string | undefined;
  initialTab?: KnowledgeHubTabId;
  team?: TeamMember[];
}): KnowledgeHubController {
  const [activeTab, setActiveTab] = useState<KnowledgeHubRenderedTabId>(() =>
    normalizeHubTab(initialTab),
  );
  const [workspaceFilter, setWorkspaceFilter] = useState<KnowledgeHubWorkspaceFilter | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [selfLoadedTeam, setSelfLoadedTeam] = useState<TeamMember[]>([]);
  const [identityLoading, setIdentityLoading] = useState(true);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const identitySeq = useRef(0);
  const exportSeq = useRef(0);
  const hostTeam = useRef(team);
  hostTeam.current = team;
  const hasHostTeam = team !== undefined;

  useEffect(() => {
    if (isOpen) {
      setActiveTab(normalizeHubTab(initialTab));
      setWorkspaceFilter(null);
    }
  }, [isOpen, initialTab]);

  const toggleWorkspaceFilter = useCallback((ws: KnowledgeHubWorkspaceFilter) => {
    setWorkspaceFilter((prev) => (prev === ws ? null : ws));
  }, []);

  const reloadIdentity = useCallback(async () => {
    if (!isOpen || !nonprofitId) return;
    const seq = ++identitySeq.current;
    setIdentityLoading(true);
    setIdentityError(null);
    setCurrentUserId(null);
    setSelfLoadedTeam([]);
    try {
      const [auth, membership] = await Promise.all([
        api.supabase?.auth.getUser(),
        hasHostTeam
          ? Promise.resolve({ data: hostTeam.current ?? [], error: null })
          : teamApi.list(nonprofitId),
      ]);
      if (identitySeq.current !== seq) return;
      if (!auth?.data.user?.id || auth.error || membership.error)
        throw new Error('Workspace membership unavailable');
      setCurrentUserId(auth.data.user.id);
      setSelfLoadedTeam(Array.isArray(membership.data) ? (membership.data as TeamMember[]) : []);
    } catch {
      if (identitySeq.current === seq)
        setIdentityError('Could not load your workspace membership. Try again.');
    } finally {
      if (identitySeq.current === seq) setIdentityLoading(false);
    }
  }, [isOpen, nonprofitId, hasHostTeam]);

  useEffect(() => {
    void reloadIdentity();
    return () => {
      identitySeq.current += 1;
    };
  }, [reloadIdentity]);

  useEffect(
    () => () => {
      exportSeq.current += 1;
    },
    [isOpen, nonprofitId],
  );

  const effectiveTeam = team ?? selfLoadedTeam;
  const currentMember = useMemo(
    () => effectiveTeam.find((member) => member.profile_id === currentUserId) || null,
    [effectiveTeam, currentUserId],
  );
  const canManage = Boolean(
    currentUserId &&
    !identityLoading &&
    !identityError &&
    ['owner', 'admin', 'executive_director'].includes(currentMember?.role || ''),
  );

  const handleExportBundle = useCallback(async () => {
    if (!isOpen || !nonprofitId || exporting) return;
    const seq = ++exportSeq.current;
    setExporting(true);
    setExportError(null);
    try {
      const result = await memoryExportApi.exportMemoryBundle({ nonprofitId, scope: 'full' });
      if (exportSeq.current !== seq) return;
      if (result.error || !result.data)
        throw result.error ?? new Error('Memory export unavailable');
      triggerDownload(
        JSON.stringify(result.data, null, 2),
        `phil-memory-${nonprofitId}.jsonld`,
        'application/ld+json',
      );
    } catch {
      if (exportSeq.current === seq) setExportError('Could not export your memory. Try again.');
    } finally {
      if (exportSeq.current === seq) setExporting(false);
    }
  }, [isOpen, nonprofitId, exporting]);

  return {
    activeTab,
    setActiveTab,
    workspaceFilter,
    setWorkspaceFilter,
    toggleWorkspaceFilter,
    auditInitialFilter: initialTab === 'queue' ? 'pending' : 'all',
    currentUserId,
    team: effectiveTeam,
    currentMember,
    canManage,
    identityLoading,
    identityError,
    reloadIdentity,
    exporting,
    exportError,
    handleExportBundle,
  };
}
export function useIsNarrowViewport(threshold = 480): boolean {
  const [narrow, setNarrow] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < threshold,
  );
  useEffect(() => {
    const onResize = () => setNarrow(window.innerWidth < threshold);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [threshold]);
  return narrow;
}

export const hubNavBtnStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  padding: '0.45rem 0.7rem',
  borderRadius: radius.md,
  border: 'none',
  fontFamily: typography.family,
  cursor: 'pointer',
};

export function KnowledgeHubRail(p: {
  activeTab: KnowledgeHubRenderedTabId;
  setActiveTab: (tab: KnowledgeHubRenderedTabId) => void;
  workspaceFilter?: KnowledgeHubWorkspaceFilter | null;
  toggleWorkspaceFilter?: (ws: KnowledgeHubWorkspaceFilter) => void;
  memoriesCount: number;
  isNarrow: boolean;
}): React.ReactElement {
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const next = stepHubTab(e.key, p.activeTab);
    if (!next) return;
    e.preventDefault();
    p.setActiveTab(next);
    document.getElementById(`hub-tab-${next}`)?.focus();
  };
  const setParentLayout = (el: HTMLElement | null) => {
    const parent = el?.parentElement;
    if (!parent) return;
    parent.style.display = 'flex';
    parent.style.flexDirection = 'column';
    parent.style.gap = '1rem';
  };
  const tablistStyle: React.CSSProperties = {
    display: 'flex',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: '0.45rem',
    padding: '0.35rem',
    borderRadius: radius.xl,
    background: HUB_TOKENS.bgSurface,
    border: `1px solid ${HUB_TOKENS.borderSubtle}`,
  };
  const tabButtons = HUB_SECTIONS.map((s) => {
    const active = p.activeTab === s.key;
    const tone = getHubDomainTone(s.key);
    const style: React.CSSProperties = {
      ...hubNavBtnStyle,
      gap: '0.45rem',
      padding: '0.5rem 0.85rem',
      borderRadius: radius.lg,
      background: active ? HUB_TOKENS.card : 'transparent',
      border: active ? `1.5px solid ${tone.border}` : '1.5px solid transparent',
      boxShadow: active ? '0 2px 8px rgba(0, 0, 0, 0.06)' : 'none',
      color: active ? HUB_TOKENS.ink : HUB_TOKENS.muted,
      fontSize: typography.sm,
      fontWeight: active ? typography.bold : typography.semibold,
    };
    const dot = h('span', {
      'aria-hidden': 'true',
      style: {
        width: 8,
        height: 8,
        borderRadius: '50%',
        background: tone.accent,
        opacity: active ? 1 : 0.7,
        flexShrink: 0,
      },
    });
    const alias = s.alias ? h('span', { style: { fontSize: 0 } }, ` (${s.alias})`) : null;
    const count =
      s.key === 'memories' && p.memoriesCount > 0
        ? h(
            'span',
            {
              style: {
                padding: '0.1rem 0.45rem',
                borderRadius: radius.pill,
                background: tone.bg,
                color: tone.color,
                fontSize: typography.xs,
                fontWeight: typography.bold,
              },
            },
            `${p.memoriesCount} saved`,
          )
        : null;
    return h(
      'button',
      {
        key: s.key,
        id: `hub-tab-${s.key}`,
        role: 'tab',
        type: 'button',
        'aria-selected': active,
        'aria-controls': `hub-panel-${s.key}`,
        tabIndex: active ? 0 : -1,
        onClick: () => p.setActiveTab(s.key),
        style,
      },
      h(
        'span',
        { style: { display: 'inline-flex', alignItems: 'center', gap: '0.45rem' } },
        dot,
        s.label,
        alias,
      ),
      count,
    );
  });
  const tablist = h(
    'div',
    {
      role: 'tablist',
      'aria-label': 'Organizational knowledge sections',
      'aria-orientation': 'horizontal',
      onKeyDown,
      style: tablistStyle,
    },
    tabButtons,
  );
  return h(
    'nav',
    {
      ref: setParentLayout,
      'aria-label': 'Memory and files navigation',
      style: { width: '100%' },
    },
    tablist,
  );
}
