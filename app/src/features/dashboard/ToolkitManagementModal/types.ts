import type { Dispatch, SetStateAction } from 'react';

export type ToolkitType =
  'social' | 'media' | 'strategy' | 'board' | 'grants' | 'outputs' | 'volunteers';

export type ToolkitFormValues = Record<string, unknown>;

export interface ToolkitRecordItem extends Record<string, unknown> {
  id: string;
  created_at?: string;
  goal_title?: string;
  platform?: string;
  title?: string;
  member_name?: string;
  funder_name?: string;
  metric_name?: string;
  amount_requested?: number;
  status?: string;
  profiles?: { full_name?: string };
}

export interface ToolkitManagementModalProps {
  type: ToolkitType;
  data: ToolkitRecordItem[];
  onClose: () => void;
  onRefresh: () => void;
  nonprofitId: string;
}

export type SetToolkitForm = Dispatch<SetStateAction<ToolkitFormValues>>;

export interface VolunteerProfileRow {
  id: string;
  full_name?: string;
  email?: string;
  avatar_url?: string;
  date_of_birth?: string;
  address?: string;
}

export interface ToolkitFieldsProps {
  form: ToolkitFormValues;
  setForm: SetToolkitForm;
}

export interface VolunteersFieldsProps extends ToolkitFieldsProps {
  searchQuery: string;
  searchResults: VolunteerProfileRow[];
  handleSearchProfiles: (query: string) => void | Promise<void>;
  handleSelectProfile: (profile: VolunteerProfileRow) => void;
  roster: VolunteerProfileRow[];
  nearby: VolunteerProfileRow[];
  loadingDiscovery: boolean;
}

export interface ToolkitModalFormFieldsProps extends ToolkitFieldsProps {
  type: ToolkitType;
  volunteers: Omit<VolunteersFieldsProps, keyof ToolkitFieldsProps>;
}
