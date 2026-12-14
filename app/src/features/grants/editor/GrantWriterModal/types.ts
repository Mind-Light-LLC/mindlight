import type { ReactNode } from 'react';

export interface GrantSectionDef {
  id: string;
  label: string;
  placeholder: string;
}

export interface GrantTemplateDef {
  id: string;
  name: string;
  icon: ReactNode;
  description: string;
  sections: GrantSectionDef[];
}

export interface GrantMetaState {
  funder_name: string;
  amount_requested: string;
  deadline: string;
  title: string;
}

export type ContentState = Record<string, string>;

export interface NonprofitRef {
  id: string;
  name: string;
}
