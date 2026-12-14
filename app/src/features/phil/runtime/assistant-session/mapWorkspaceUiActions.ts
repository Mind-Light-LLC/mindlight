import type { PhilUiAction, PhilUiActionGate } from '../philEnvelope';

const MAX_DOCKED_WORKSPACE_ACTIONS = 3;
const MAX_ACTION_LABEL_CHARS = 120;

const WORKSPACE_ACTION_GATE: PhilUiActionGate = {
  activityKey: 'phil.workspace_action',
  availability: 'available',
  reasonCode: 'ok',
  reasonText: '',
  upgradePath: null,
  requestAccessHint: null,
};

const FILE_SCOPES = new Set(['grants', 'financials', 'donors', 'knowledge', 'general'] as const);
const CREATION_ENTITIES = new Set(['event', 'campaign', 'program', 'grant'] as const);
const EXPORT_KINDS = new Set([
  'org_record',
  'board_package',
  'grant_spend_csv',
  'loi_docx',
] as const);

const UPLOAD_OR_CLOUD_DRIVE_PROMPT_RE =
  /\b(?:(?:upload|uploading|attach|attaching|import|importing|drop|send|share|add)\b[^.?!]{0,48}\b(?:files?|documents?|docs?|pdfs?|csvs?|spreadsheets?|nofos?|letters?|awards?|records?)|(?:files?|documents?|docs?|pdfs?|csvs?|spreadsheets?)\b[^.?!]{0,36}\b(?:upload|attach|import)|(?:connect|connecting|link|linking|sync|syncing|integrate|integrating)\b[^.?!]{0,40}\b(?:google\s*drive|googledrive|outlook|one\s*drive|onedrive|share\s*point|sharepoint|microsoft\s*365|office\s*365)|\b(?:google\s*drive|googledrive|one\s*drive|onedrive|share\s*point|sharepoint)\b)/i;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function readActionGate(rawGate: unknown, fallbackActivityKey: string): PhilUiActionGate {
  if (!isPlainRecord(rawGate)) {
    return { ...WORKSPACE_ACTION_GATE, activityKey: fallbackActivityKey };
  }
  const availability = rawGate.availability === 'blocked' ? 'blocked' : 'available';
  return {
    activityKey:
      typeof rawGate.activityKey === 'string' && rawGate.activityKey.trim().length > 0
        ? rawGate.activityKey.trim()
        : fallbackActivityKey,
    availability,
    reasonCode: typeof rawGate.reasonCode === 'string' ? rawGate.reasonCode : 'ok',
    reasonText: typeof rawGate.reasonText === 'string' ? rawGate.reasonText : '',
    upgradePath: typeof rawGate.upgradePath === 'string' ? rawGate.upgradePath : null,
    requestAccessHint:
      typeof rawGate.requestAccessHint === 'string' ? rawGate.requestAccessHint : null,
  };
}

function parseSingleWorkspaceAction(candidate: unknown): PhilUiAction | null {
  if (!isPlainRecord(candidate)) return null;
  const rawKind =
    typeof candidate.kind === 'string'
      ? candidate.kind.trim()
      : typeof candidate.type === 'string'
        ? candidate.type.trim()
        : '';
  const rawLabel = typeof candidate.label === 'string' ? candidate.label.trim() : '';
  if (!rawKind || rawLabel.length === 0 || rawLabel.length > MAX_ACTION_LABEL_CHARS) return null;

  if (rawKind === 'open_file_upload') {
    const rawScope = typeof candidate.scope === 'string' ? candidate.scope.trim() : '';
    const scope = FILE_SCOPES.has(rawScope as 'general')
      ? (rawScope as 'grants' | 'financials' | 'donors' | 'knowledge' | 'general')
      : undefined;
    const accept =
      typeof candidate.accept === 'string' && candidate.accept.trim().length > 0
        ? candidate.accept.trim()
        : undefined;
    return {
      type: 'open_file_upload',
      label: rawLabel,
      ...(scope ? { scope } : {}),
      ...(accept ? { accept } : {}),
      gate: readActionGate(candidate.gate, 'phil.upload'),
    };
  }

  if (rawKind === 'open_integration_connect') {
    const rawProvider =
      typeof candidate.provider === 'string'
        ? candidate.provider.trim()
        : typeof candidate.providerKey === 'string'
          ? candidate.providerKey.trim()
          : '';
    if (!rawProvider) return null;
    return {
      type: 'open_integration_connect',
      label: rawLabel,
      provider: rawProvider,
      gate: readActionGate(candidate.gate, 'integrations.connect'),
    };
  }

  if (rawKind === 'navigate_mode') {
    const modeKey =
      typeof candidate.modeKey === 'string'
        ? candidate.modeKey.trim()
        : typeof candidate.target === 'string'
          ? candidate.target.trim()
          : '';
    if (!modeKey) return null;
    return {
      type: 'navigate_mode',
      label: rawLabel,
      modeKey,
      gate: readActionGate(candidate.gate, 'dashboard_nav'),
    };
  }

  if (rawKind === 'open_creation_flow') {
    const rawEntity =
      typeof candidate.entityKind === 'string'
        ? candidate.entityKind.trim()
        : typeof candidate.entity === 'string'
          ? candidate.entity.trim()
          : '';
    if (!CREATION_ENTITIES.has(rawEntity as 'grant')) return null;
    const entityKind = rawEntity as 'event' | 'campaign' | 'program' | 'grant';
    const presentation = candidate.presentation === 'modal' ? 'modal' : 'full_screen';
    const prefill = isPlainRecord(candidate.prefill) ? candidate.prefill : {};
    return {
      type: 'open_creation_flow',
      label: rawLabel,
      entityKind,
      presentation,
      prefill,
      gate: readActionGate(candidate.gate, `open_creation_flow:${entityKind}`),
    };
  }

  if (rawKind === 'open_team_invite') {
    const prefill = isPlainRecord(candidate.prefill) ? candidate.prefill : {};
    return {
      type: 'open_team_invite',
      label: rawLabel,
      prefill,
      gate: readActionGate(candidate.gate, 'team.invite'),
    };
  }

  if (rawKind === 'stage_standing_task') {
    const prompt = typeof candidate.prompt === 'string' ? candidate.prompt.trim() : '';
    if (!prompt) return null;
    return {
      type: 'stage_standing_task',
      label: rawLabel,
      prompt,
      gate: readActionGate(candidate.gate, 'phil.standing_task'),
    };
  }

  if (rawKind === 'trigger_export') {
    const rawExportKind =
      typeof candidate.exportKind === 'string' ? candidate.exportKind.trim() : '';
    if (!EXPORT_KINDS.has(rawExportKind as 'org_record')) return null;
    const exportKind = rawExportKind as
      'org_record' | 'board_package' | 'grant_spend_csv' | 'loi_docx';
    return {
      type: 'trigger_export',
      label: rawLabel,
      exportKind,
      gate: readActionGate(candidate.gate, `export:${exportKind}`),
    };
  }

  if (rawKind === 'seed_followup') {
    const prompt =
      typeof candidate.prompt === 'string' && candidate.prompt.trim().length > 0
        ? candidate.prompt.trim()
        : rawLabel;
    const submit = typeof candidate.submit === 'boolean' ? candidate.submit : false;
    return {
      type: 'seed_followup',
      label: rawLabel,
      prompt,
      submit,
      gate: readActionGate(candidate.gate, 'phil.chat'),
    };
  }

  return null;
}

export function resolveWorkspaceUiActions(
  rawWorkspaceActions: unknown,
  status: string,
): PhilUiAction[] {
  if (status !== 'completed' || !Array.isArray(rawWorkspaceActions)) return [];
  const seen = new Set<string>();
  const out: PhilUiAction[] = [];

  for (const item of rawWorkspaceActions) {
    const parsed = parseSingleWorkspaceAction(item);
    if (!parsed) continue;
    const normalized = parsed.label.trim().toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(parsed);
    if (out.length >= MAX_DOCKED_WORKSPACE_ACTIONS) break;
  }

  return out;
}

export function resolveDocumentUploadSafetyNetActions(
  prompt: string,
  status: string,
): PhilUiAction[] {
  if (status !== 'completed') return [];
  if (!UPLOAD_OR_CLOUD_DRIVE_PROMPT_RE.test(prompt)) return [];
  return [
    {
      type: 'open_file_upload',
      label: 'Upload files here',
      scope: 'general',
      gate: { ...WORKSPACE_ACTION_GATE, activityKey: 'phil.upload' },
    },
    {
      type: 'open_integration_connect',
      label: 'Connect Google Drive',
      provider: 'googledrive',
      gate: { ...WORKSPACE_ACTION_GATE, activityKey: 'integrations.connect' },
    },
    {
      type: 'open_integration_connect',
      label: 'Connect Outlook or OneDrive',
      provider: 'sharepoint',
      gate: { ...WORKSPACE_ACTION_GATE, activityKey: 'integrations.connect' },
    },
  ];
}
