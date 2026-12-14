import type { CardSize } from '@features/widgets';
import type {
  PackAudience,
  PackCard,
  PackField,
  PackFieldType,
  PackList,
  RecordSetKey,
} from './packModel';

export const field = (
  key: string,
  label: string,
  type: PackFieldType = 'text',
  audience: PackAudience = 'everyone',
  choices?: readonly string[],
): PackField =>
  choices ? { key, label, type, audience, choices } : { key, label, type, audience };

export const list = (
  key: string,
  title: string,
  suggestsRecordSet: RecordSetKey | null,
  fields: readonly PackField[],
): PackList => ({ key, title, suggestsRecordSet, fields });

export const size = (colSpan: number, rowSpan: number): CardSize => ({ colSpan, rowSpan });

export const readsList = (listKey: string): PackCard['reads'] => ({ kind: 'list', listKey });

export const readsRecord = (recordSet: RecordSetKey): PackCard['reads'] => ({
  kind: 'record',
  recordSet,
});
