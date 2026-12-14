import { useCallback, useEffect, useState } from 'react';

import { dashboardApi, financialsApi, teamApi } from '@api';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import { useToast } from '@components/ui/Toast';

import { TOOLKIT_TABLE_BY_TYPE } from '../constants';
import type {
  ToolkitFormValues,
  ToolkitRecordItem,
  ToolkitType,
  VolunteerProfileRow,
} from '../types';

type ConfirmFn = ReturnType<typeof useConfirmDialog>;

export interface UseToolkitManagementModalParams {
  type: ToolkitType;
  nonprofitId: string;
  onRefresh: () => void;
}

export function useToolkitManagementModal({
  type,
  nonprofitId,
  onRefresh,
}: UseToolkitManagementModalParams) {
  const confirm: ConfirmFn = useConfirmDialog();
  // The receipt door (DR-007): the hook that does the write opens it itself.
  const toast = useToast();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState<ToolkitFormValues>({});
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<VolunteerProfileRow[]>([]);
  const [roster, setRoster] = useState<VolunteerProfileRow[]>([]);
  const [nearby, setNearby] = useState<VolunteerProfileRow[]>([]);
  const [loadingDiscovery, setLoadingDiscovery] = useState(false);

  const fetchVolunteerDiscovery = useCallback(async () => {
    setLoadingDiscovery(true);
    try {
      const { data: rosterData } = await financialsApi.queryVolunteerLogs((q) =>
        q
          .select('profile_id, profiles(*)')
          .eq('nonprofit_id', nonprofitId)
          .order('created_at', { ascending: false })
          .limit(10),
      );

      const rows =
        (rosterData as { profile_id: string; profiles: VolunteerProfileRow }[] | null) ?? [];
      const uniqueRoster = Array.from(
        new Map(rows.filter((r) => r.profiles).map((r) => [r.profile_id, r.profiles])).values(),
      ) as VolunteerProfileRow[];
      setRoster(uniqueRoster);

      const { data: nearbyData } = await dashboardApi.listProfiles({}, { limit: 10 });
      setNearby((nearbyData as VolunteerProfileRow[] | null | undefined) ?? []);
    } catch (e) {
      console.error('Discovery failed', e);
    } finally {
      setLoadingDiscovery(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    if (type === 'volunteers') {
      void fetchVolunteerDiscovery();
    }
  }, [type, fetchVolunteerDiscovery]);

  const handleSearchProfiles = async (query: string) => {
    setSearchQuery(query);
    if (query.length < 2) {
      setSearchResults([]);
      return;
    }
    const { data, error } = await dashboardApi.queryProfiles((q) =>
      q.select('id, full_name, email').ilike('full_name', `%${query}%`).limit(5),
    );

    if (!error) setSearchResults((data as VolunteerProfileRow[] | null | undefined) ?? []);
  };

  const handleSelectProfile = (profile: VolunteerProfileRow) => {
    setForm((prev) => ({
      ...prev,
      profile_id: profile.id,
      _volunteer_name: profile.full_name,
    }));
    setSearchQuery(profile.full_name ?? '');
    setSearchResults([]);
  };

  const resetEditState = () => {
    setIsEditing(false);
    setForm({});
    setEditingId(null);
    setSearchQuery('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const table = TOOLKIT_TABLE_BY_TYPE[type];

    const payload: ToolkitFormValues = { ...form };
    delete payload._volunteer_name;

    let result;
    if (isEditing && editingId) {
      result = await teamApi.updateRecord(table, editingId, payload);
    } else {
      result = await teamApi.createRecord(table, { ...payload, nonprofit_id: nonprofitId });
    }

    if (result.error) toast.error(result.error.message);
    else {
      toast.success(isEditing ? 'Updated' : 'Saved');
      resetEditState();
      onRefresh();
    }
    setSubmitting(false);
  };

  const handleEdit = (item: ToolkitRecordItem) => {
    setIsEditing(true);
    setEditingId(item.id);
    const { profiles, ...formData } = item;
    setForm(formData as ToolkitFormValues);
    if (type === 'volunteers' && profiles) {
      setSearchQuery(profiles.full_name ?? '');
      setForm((prev) => ({ ...prev, _volunteer_name: profiles.full_name }));
    }
  };

  const handleDelete = async (id: string) => {
    const confirmed = await confirm({
      title: 'Delete record?',
      message: 'Delete this record? This action cannot be undone.',
      confirmLabel: 'Delete',
      cancelLabel: 'Cancel',
      variant: 'danger',
    });

    if (!confirmed) return;

    const table = TOOLKIT_TABLE_BY_TYPE[type];
    const { error } = await teamApi.deleteRecord(table, id);
    if (error) toast.error(error.message);
    else onRefresh();
  };

  return {
    submitting,
    form,
    setForm,
    isEditing,
    setIsEditing,
    editingId,
    setEditingId,
    searchQuery,
    setSearchQuery,
    searchResults,
    roster,
    nearby,
    loadingDiscovery,
    handleSearchProfiles,
    handleSelectProfile,
    handleSubmit,
    handleEdit,
    handleDelete,
    resetEditState,
  };
}
