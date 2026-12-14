/**
 * useComplianceContext — Fetches cross-platform data for the compliance copilot.
 *
 * Pulls from events, grants, campaigns, team, programs, outputs, strategy,
 * and board tables so users can select context to include in 990 narratives.
 */

import { useState, useEffect, useCallback } from 'react';
import { eventsApi, grantsApi, campaignsApi, teamApi, toolkitApi } from '@api';

const CATEGORIES = [
  { key: 'events', label: 'Events', emoji: '📅', color: '#8b5cf6' },
  { key: 'grants', label: 'Grants', emoji: '💰', color: '#10b981' },
  { key: 'campaigns', label: 'Campaigns', emoji: '🎯', color: '#f59e0b' },
  { key: 'team', label: 'Team', emoji: '👥', color: '#3b82f6' },
  { key: 'programs', label: 'Programs', emoji: '📋', color: '#ec4899' },
  { key: 'outputs', label: 'Outputs', emoji: '📊', color: '#14b8a6' },
  { key: 'strategy', label: 'Strategy', emoji: '🧭', color: '#6366f1' },
  { key: 'board', label: 'Board', emoji: '🏛️', color: '#d97706' },
];

// Normalize items from different sources into a uniform shape
const normalize = {
  events: (items) =>
    items.map((e) => ({
      id: e.id,
      title: e.title || e.name,
      subtitle: e.event_date ? new Date(e.event_date).toLocaleDateString() : '',
      detail: e.venue || '',
      raw: e,
    })),
  grants: (items) =>
    items.map((g) => ({
      id: g.id,
      title: g.funder_name || g.name || 'Grant',
      subtitle: g.amount_requested ? `$${Number(g.amount_requested).toLocaleString()}` : '',
      detail: g.status || '',
      raw: g,
    })),
  campaigns: (items) =>
    items.map((c) => ({
      id: c.id,
      title: c.name || 'Campaign',
      subtitle: c.goal ? `Goal: $${Number(c.goal).toLocaleString()}` : '',
      detail: c.status || '',
      raw: c,
    })),
  team: (items) =>
    items.map((t) => ({
      id: t.id,
      title: t.full_name || t.name || 'Team Member',
      subtitle: t.title || t.role || '',
      detail: '',
      raw: t,
    })),
  programs: (items) =>
    items.map((p) => ({
      id: p.id,
      title: p.name || 'Program',
      subtitle: p.status || '',
      detail: p.description ? p.description.substring(0, 80) : '',
      raw: p,
    })),
  outputs: (items) =>
    items.map((o) => ({
      id: o.id,
      title: o.metric || o.name || 'Output',
      subtitle: o.value ? String(o.value) : '',
      detail: o.description ? o.description.substring(0, 80) : '',
      raw: o,
    })),
  strategy: (items) =>
    items.map((s) => ({
      id: s.id,
      title: s.title || s.name || 'Strategy',
      subtitle: '',
      detail: s.description ? s.description.substring(0, 80) : '',
      raw: s,
    })),
  board: (items) =>
    items.map((b) => ({
      id: b.id,
      title: b.name || b.full_name || 'Board Member',
      subtitle: b.role || b.position || '',
      detail: b.term || '',
      raw: b,
    })),
};

export const useComplianceContext = (nonprofitId: string | undefined | null) => {
  const [contextData, setContextData] = useState({});
  const [selectedItems, setSelectedItems] = useState<Record<string, string[]>>({});
  const [loading, setLoading] = useState(true);

  // Fetch all data sources in parallel
  const fetchAll = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);

    try {
      const results = await Promise.allSettled([
        eventsApi.list(nonprofitId),
        grantsApi.list(nonprofitId),
        campaignsApi.list(nonprofitId),
        teamApi.list(nonprofitId),
        toolkitApi.fetch('nonprofit_programs', nonprofitId),
        toolkitApi.fetch('nonprofit_outputs', nonprofitId),
        toolkitApi.fetch('nonprofit_strategy', nonprofitId),
        toolkitApi.fetch('nonprofit_board', nonprofitId),
      ]);

      const keys = [
        'events',
        'grants',
        'campaigns',
        'team',
        'programs',
        'outputs',
        'strategy',
        'board',
      ];
      const data = {};

      keys.forEach((key, i) => {
        const result = results[i];
        const rawItems = result.status === 'fulfilled' ? result.value?.data || [] : [];
        data[key] = normalize[key](rawItems);
      });

      setContextData(data);
    } catch (err) {
      console.error('Failed to fetch compliance context:', err);
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  // Toggle item selection
  const toggleItem = useCallback((category, itemId) => {
    setSelectedItems((prev) => {
      const catSelected = prev[category] || [];
      const isSelected = catSelected.includes(itemId);
      return {
        ...prev,
        [category]: isSelected
          ? catSelected.filter((id) => id !== itemId)
          : [...catSelected, itemId],
      };
    });
  }, []);

  // Select all items in a category
  const selectAllInCategory = useCallback(
    (category) => {
      const items = contextData[category] || [];
      setSelectedItems((prev) => ({
        ...prev,
        [category]: items.map((item) => item.id),
      }));
    },
    [contextData],
  );

  // Clear all selections
  const clearAll = useCallback(() => {
    setSelectedItems({});
  }, []);

  // Get total selected count
  const totalSelected = Object.values(selectedItems).reduce((sum, ids) => sum + ids.length, 0);

  // Build a text summary of selected items for the AI prompt
  const buildContextSummary = useCallback(() => {
    const sections = [];

    Object.entries(selectedItems).forEach(([category, ids]) => {
      if (ids.length === 0) return;
      const items = (contextData[category] || []).filter((item) => ids.includes(item.id));
      if (items.length === 0) return;

      const categoryLabel = CATEGORIES.find((c) => c.key === category)?.label || category;
      const itemDescriptions = items.map((item) => {
        let desc = item.title;
        if (item.subtitle) desc += ` (${item.subtitle})`;
        if (item.detail) desc += ` — ${item.detail}`;
        return `  - ${desc}`;
      });

      sections.push(`${categoryLabel}:\n${itemDescriptions.join('\n')}`);
    });

    return sections.length > 0
      ? `\n\nORGANIZATION CONTEXT (selected by the user for inclusion):\n${sections.join('\n\n')}`
      : '';
  }, [selectedItems, contextData]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return {
    CATEGORIES,
    contextData,
    selectedItems,
    loading,
    totalSelected,
    toggleItem,
    selectAllInCategory,
    clearAll,
    buildContextSummary,
  };
};
