export type PhilWorkBuilderKind =
  | 'text'
  | 'textarea'
  | 'number'
  | 'currency'
  | 'date'
  | 'select'
  | 'multi_select'
  | 'document_source'
  | 'computed_summary';

export type PhilWorkBuilderObjectType =
  | 'program'
  | 'event'
  | 'campaign'
  | 'marketing_campaign'
  | 'document_entry'
  | 'document_change'
  | 'financial_analysis';

export type PhilWorkBuilderFieldOption = {
  value: string;
  label: string;
};

export type PhilWorkBuilderField = {
  id: string;
  label: string;
  kind: PhilWorkBuilderKind;
  required?: boolean;
  recommended?: boolean;
  placeholder?: string;
  helpText?: string;
  rows?: number;
  options?: PhilWorkBuilderFieldOption[];
  extractableFromDocument?: boolean;
};

export type PhilWorkBuilderSection = {
  id: string;
  title: string;
  description?: string;
  fields: PhilWorkBuilderField[];
};

export type PhilWorkBuilderDefinition = {
  version: 2;
  objectType: PhilWorkBuilderObjectType;
  operation: 'create' | 'update' | 'analyze';
  title: string;
  intro: string;
  assistantAction: string;
  assistantAuditKey: string;
  modeKey: string;
  sections: PhilWorkBuilderSection[];
};

export type PhilWorkBuilderLaunch = {
  version: 2;
  objectType: PhilWorkBuilderObjectType;
  operation: 'create' | 'update' | 'analyze';
  title?: string;
  seedValues?: Record<string, unknown>;
  sourceMessageId?: string | null;
  /** Client-only: open the modal immediately when the turn is created (golden / detector path). */
  autoOpen?: boolean;
};

export type PhilWorkBuilderSuggestion = {
  fieldId: string;
  value: string;
  confidence: number;
  sourceSnippet?: string;
  accepted: boolean;
};

export type PhilWorkBuilderSubmitState = 'idle' | 'submitting' | 'submitted' | 'error';
