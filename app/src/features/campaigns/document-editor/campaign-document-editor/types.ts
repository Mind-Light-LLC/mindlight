import type { Editor } from '@tiptap/react';

export interface CampaignDoc {
  id?: string;
  name?: string;
  [key: string]: unknown;
}

export interface NonprofitDoc {
  id?: string;
  name?: string;
  [key: string]: unknown;
}

export interface StatusPillProps {
  saveError: unknown;
  isSaving: boolean;
  lastSaved: Date | null;
}

export type EditorInstance = Editor | null;
