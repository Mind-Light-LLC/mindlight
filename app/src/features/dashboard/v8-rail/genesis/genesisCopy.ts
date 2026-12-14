import type { WidgetViewMark } from '@lib/widgetDescriptorV1';
import type {
  GenesisAudience,
  GenesisCardSource,
  GenesisColumnType,
  GenesisErrorCode,
} from './genesisTypes';

export const GENESIS_COLUMN_TYPE_LABELS: Readonly<Record<GenesisColumnType, string>> = {
  text: 'Text',
  long_text: 'Long text',
  number: 'Number',
  date: 'Date',
  phone: 'Phone',
  choice: 'Choice',
};

export const GENESIS_AUDIENCE_LABELS: Readonly<Record<GenesisAudience, string>> = {
  all_allowed: 'All allowed roles',
  staff_and_up: 'Staff & up',
  directors_and_up: 'Directors & up',
  leadership_only: 'Leadership only',
};

export const GENESIS_MARK_LABELS: Readonly<Record<WidgetViewMark, string>> = {
  gantt: 'Gantt',
  bars: 'Bars',
  rings: 'Donut',
  sankey: 'Sankey',
  funnel: 'Funnel',
  battery: 'Runway',
  area: 'Area',
  meters: 'Meters',
  table: 'Table',
};

export const GENESIS_COPY = {
  tabs: {
    describe: 'Describe it',
    store: 'Start from one',
  },
  description: {
    label: 'What do you want to keep track of?',
    placeholder:
      'For example, track families from referral to a signed lease, and the landlords we work with.',
  },
  mark: {
    philPick: "Phil's pick",
  },
  sheet: {
    sectionLabel: 'Bring the sheet you use today',
    attachButton: 'Attach a sheet',
    attachHelper: 'Excel or CSV, up to 5 MB. Phil reads the column names only.',
    reading: 'Reading your sheet.',
    errors: {
      too_large:
        'That file is too big to read here. Try a smaller sheet, or save the first tab as a CSV.',
      unreadable: 'Phil could not read that file. Use an Excel or CSV file.',
      unsupported: 'Phil could not read that file. Use an Excel or CSV file.',
      empty: 'The first row of that sheet has no column names.',
      too_many_columns: 'That sheet has more than 40 columns. Phil used the first 40.',
      too_many_rows: 'That sheet has more than 10,000 rows. Phil read the first 10,000.',
    },
  },
  columns: {
    head: 'Phil found these columns',
    colHeader: 'Column',
    typeHeader: 'Type',
    audienceHeader: 'Who can see',
  },
  starters: {
    registryLabel: 'Card',
    cannotShowSuffix: "Phil can't show this yet",
    cannotShowAction: 'Create a list',
    cannotShowDisabledTitle: 'Lists are not available yet.',
    needsHigherSeat: 'Needs a higher seat',
  },
  footer: {
    cancel: 'Cancel',
    create: 'Create workspace',
    askPhil: 'Ask Phil',
    askPhilAgain: 'Ask Phil again',
  },
  status: {
    proposing: 'Phil is reading your description.',
    cannotBuildTitle: "Phil can't build this yet",
    cannotBuildEdit: 'Edit your description',
    cannotBuildBlank: 'Start with a blank workspace',
    retry: 'Try again',
    createFailed: 'The workspace could not be created. Your changes are still here. Try again.',
  },
  errors: {
    widgets_off:
      'Describing a workspace is not turned on for your organization yet. You can still name one and create it.',
    quota_exhausted:
      'Your monthly Phil credit allowance is used up. You can still name a workspace and create it.',
    forbidden: 'Only an active member of this organization can create a workspace.',
    unauthorized: 'Sign in again to ask Phil.',
    invalid_request: 'Describe what you want to keep track of in a few words.',
    request_too_large:
      'That description or sheet summary is too large for Phil. Try a shorter description.',
    invalid_proposal: 'Phil could not shape that into a workspace. Try rephrasing it.',
    provider_unavailable: 'Phil is busy right now. Please try again in a moment.',
    unavailable: 'Phil is busy right now. Please try again in a moment.',
    usage_unavailable: 'Phil is busy right now. Please try again in a moment.',
  } satisfies Readonly<Record<GenesisErrorCode, string>>,
} as const;

export function markButtonLabel(iconLabel: string, colorLabel: string): string {
  return `Workspace mark: ${iconLabel} on ${colorLabel}`;
}

export function sheetChipDetail(rowCount: number, columnCount: number): string {
  const rows = rowCount === 1 ? '1 row' : `${rowCount} rows`;
  const cols = columnCount === 1 ? '1 column' : `${columnCount} columns`;
  return `${rows}, ${cols}`;
}

export function removeSheetLabel(fileName: string): string {
  return `Remove ${fileName}`;
}

export function columnsHeadDetail(sheetName: string): string {
  return `Read from ${sheetName}, nothing imported yet`;
}

export function columnsGroupLabel(fileName: string): string {
  return `Columns from ${fileName}`;
}

export function columnNameAria(originalHeader: string): string {
  return `Column name, ${originalHeader}`;
}

export function columnTypeAria(columnName: string): string {
  return `Type for ${columnName}`;
}

export function columnAudienceAria(columnName: string): string {
  return `Who can see ${columnName}`;
}

export function moreColumnsLabel(hiddenCount: number): string {
  return hiddenCount === 1 ? 'and 1 more column' : `and ${hiddenCount} more columns`;
}

export function moreChoicesLabel(hiddenCount: number): string {
  return `+${hiddenCount} more`;
}

export function starterCardsHead(name: string): string {
  return `Starter cards for ${name}`;
}

export function legacyStarterHead(name: string): string {
  return `Starter widgets for ${name}`;
}

export function starterCardsCount(ready: number, needList: number): string {
  if (needList <= 0) return `${ready} ready`;
  const verb = needList === 1 ? 'needs' : 'need';
  return `${ready} ready, ${needList} ${verb} a list`;
}

export function genesisSourceLabel(source: GenesisCardSource): string {
  if (source.kind === 'record') {
    if (source.count) {
      return `From ${source.fromLabel}, ${source.count.value} ${source.count.noun}`;
    }
    return `From ${source.fromLabel}`;
  }
  if (source.kind === 'new_list') {
    return `From a new ${source.listName} list`;
  }
  const rows = source.rowCount === 1 ? '1 row' : `${source.rowCount} rows`;
  return `From ${source.fileName}, ${rows}`;
}

export function cannotShowActionAria(topic: string): string {
  return `Create a list for ${topic}`;
}

export function provenanceSentence(sheetFileName: string | null, edited: boolean): string {
  if (edited) {
    return 'Proposed by Phil, then changed by you. Nothing is saved until you create it.';
  }
  if (sheetFileName) {
    return `Proposed by Phil from your words and ${sheetFileName}. Nothing is saved until you create it.`;
  }
  return 'Proposed by Phil from your words. Nothing is saved until you create it.';
}

export function proposedAnnouncement(name: string, cardCount: number): string {
  const noun = cardCount === 1 ? 'starter card' : 'starter cards';
  return `Phil proposed a workspace named ${name} with ${cardCount} ${noun}.`;
}

export function genesisErrorMessage(code: string | null): string {
  if (!code) return GENESIS_COPY.errors.unavailable;
  if (code === 'create_failed') return GENESIS_COPY.status.createFailed;
  if (code in GENESIS_COPY.errors) {
    return GENESIS_COPY.errors[code as GenesisErrorCode];
  }
  return GENESIS_COPY.errors.unavailable;
}
