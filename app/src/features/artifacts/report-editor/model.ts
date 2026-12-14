import { getSchema, type JSONContent } from '@tiptap/core';
import { validateSavedReport } from '../reporting/validateReport';
import type { ReportNode, SavedReportRevision } from '../reporting/types';
import { createReportExtensions } from './extensions';
import { ReportEditorSaveError, type ReportSaveRequest } from './types';

export const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`)
      .join(',')}}`;
  return JSON.stringify(value);
}
export const equal = (a: unknown, b: unknown): boolean => canonical(a) === canonical(b);
const defaults: Record<string, Record<string, unknown>> = {
  orderedList: { start: 1, type: null },
  tableCell: { colspan: 1, rowspan: 1, colwidth: null, align: null },
  tableHeader: { colspan: 1, rowspan: 1, colwidth: null, align: null },
  link: { target: null, rel: null, class: null, title: null },
  citation: { h: null, v: null },
};
function attributes(type: string, attrs: JSONContent['attrs']) {
  const entries = Object.entries(attrs ?? {}).filter(
    ([key, value]) =>
      !Object.prototype.hasOwnProperty.call(defaults[type] ?? {}, key) ||
      defaults[type][key] !== value,
  );
  return entries.length ? Object.fromEntries(entries) : undefined;
}
export function normalizeEditorBody(nodes: JSONContent[]): ReportNode[] {
  const normalized = nodes.map((node) => {
    const result: ReportNode = { type: node.type ?? '' };
    if (node.text !== undefined) result.text = node.text;
    const attrs = attributes(result.type, node.attrs);
    if (attrs) result.attrs = attrs;
    if (result.type === 'heading') result.attrs = { level: 1, ...result.attrs };
    if (node.content?.length) result.content = normalizeEditorBody(node.content);
    if (node.marks?.length)
      result.marks = node.marks
        .map((mark) => {
          const markAttrs = attributes(mark.type, mark.attrs);
          return { type: mark.type, ...(markAttrs ? { attrs: markAttrs } : {}) };
        })
        .sort((a, b) => a.type.localeCompare(b.type));
    return result;
  });
  return normalized.reduce<ReportNode[]>((result, node) => {
    const previous = result[result.length - 1];
    if (
      node.type === 'text' &&
      previous?.type === 'text' &&
      equal(node.marks, previous.marks) &&
      equal(node.attrs, previous.attrs)
    )
      previous.text = (previous.text ?? '') + (node.text ?? '');
    else result.push(node);
    return result;
  }, []);
}
export function unsupportedPaste(html: string): boolean {
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  const tags = new Set(
    'P BR B STRONG I EM U S STRIKE A SPAN DIV UL OL LI H1 H2 H3 TABLE THEAD TBODY TFOOT TR TD TH'.split(
      ' ',
    ),
  );
  if ([...root.querySelectorAll('*')].some((element) => !tags.has(element.tagName))) return true;
  if (
    root.querySelector(
      'table table, [data-report-metric], [width], [align], a[target], a[rel], a[class], a[title]',
    )
  )
    return true;
  if (
    [...root.querySelectorAll('[style]')].some((element) =>
      /(?:width|height|color|font-family|font-size|text-align)\s*:/i.test(
        element.getAttribute('style') ?? '',
      ),
    )
  )
    return true;
  for (const table of root.querySelectorAll('table')) {
    const rows = [...table.querySelectorAll('tr')];
    const width = rows[0]?.children.length ?? 0;
    if (
      width < 1 ||
      width > 8 ||
      rows.some(
        (row) =>
          row.children.length !== width ||
          new Set([...row.children].map((cell) => cell.tagName)).size !== 1,
      )
    )
      return true;
    if (
      [...table.querySelectorAll('td, th')].some(
        (cell) =>
          Number(cell.getAttribute('colspan') ?? 1) !== 1 ||
          Number(cell.getAttribute('rowspan') ?? 1) !== 1,
      )
    )
      return true;
  }
  return false;
}
function layoutIssue(nodes: ReportNode[], lists = 0, tables = 0): string | null {
  for (const node of nodes) {
    const listDepth = lists + Number(['orderedList', 'bulletList'].includes(node.type));
    const tableDepth = tables + Number(node.type === 'table');
    if (listDepth > 5) return 'Unsupported list: use at most five nested levels.';
    if (node.type === 'heading' && ![1, 2, 3].some((level) => node.attrs?.level === level))
      return 'Unsupported heading level.';
    if (node.type === 'orderedList' && Object.keys(node.attrs ?? {}).some((key) => key !== 'start'))
      return 'Unsupported list numbering style.';
    if (['tableCell', 'tableHeader'].includes(node.type) && Object.keys(node.attrs ?? {}).length)
      return 'Unsupported table: merged, aligned or custom-width cells need a simple rectangular table.';
    if (node.type === 'table') {
      const width = node.content?.[0]?.content?.length ?? 0;
      if (
        tableDepth > 1 ||
        width < 1 ||
        width > 8 ||
        node.content?.some(
          (row) =>
            row.content?.length !== width ||
            new Set(row.content?.map((cell) => cell.type)).size !== 1,
        )
      )
        return 'Unsupported table: use 1 to 8 columns, uniform rows and no nested tables.';
    }
    for (const mark of node.marks ?? []) {
      if (
        mark.type === 'link' &&
        (typeof mark.attrs?.href !== 'string' ||
          !/^(https?:\/\/|mailto:)[^\s]+$/i.test(mark.attrs.href) ||
          Object.keys(mark.attrs).some((key) => key !== 'href'))
      )
        return 'Unsupported link: use an http, https or email address without custom attributes.';
    }
    const issue = layoutIssue(node.content ?? [], listDepth, tableDepth);
    if (issue) return issue;
  }
  return null;
}

function preparedDraftForValidation(revision: SavedReportRevision): SavedReportRevision | null {
  if (revision.version !== 0 || revision.checkpointId !== 'unsaved' || revision.savedAt !== '')
    return null;
  const review = revision.doc?.attrs?.reporting?.review;
  if (
    !review ||
    review.status !== 'draft' ||
    review.reviewerId !== null ||
    review.reviewedAt !== null ||
    review.reviewedRevision !== null ||
    review.reviewedArtifactId !== null ||
    review.reviewedCheckpointId !== null
  )
    return null;
  return {
    ...revision,
    checkpointId: 'prepared',
    version: 1,
    savedAt: '1970-01-01T00:00:00.000Z',
  };
}

export function editorLoadingIssue(revision: SavedReportRevision): string | null {
  const validation = validateSavedReport(preparedDraftForValidation(revision) ?? revision);
  if (!validation.value) return validation.issues.join(' ');
  if (
    revision.doc.attrs.reporting.metrics.some(
      (metric) => metric.currency && !/^[A-Z]{3}$/.test(metric.currency),
    )
  )
    return 'Unsupported currency code. Correct the recorded currency before editing this report.';
  const body = normalizeEditorBody(revision.doc.content);
  const issue = layoutIssue(body);
  if (issue) return issue;
  try {
    const content = body.length ? body : [{ type: 'paragraph' }];
    const parsed = getSchema(createReportExtensions(() => revision.doc)).nodeFromJSON({
      type: 'doc',
      content,
    });
    parsed.check();
    if (!equal(content, normalizeEditorBody(parsed.toJSON().content ?? [])))
      return 'Unsupported report attributes or content. Keep the saved report and simplify its format before editing.';
  } catch {
    return 'Unsupported report content. Keep the saved report and simplify its format before editing.';
  }
  return null;
}
export function checkedAcknowledgement(
  input: ReportSaveRequest,
  saved: SavedReportRevision,
): SavedReportRevision {
  const issue = editorLoadingIssue(saved);
  if (issue)
    throw new ReportEditorSaveError(
      'retry',
      'The save response was invalid. Your edits are retained; retry this save.',
    );
  const review = saved.doc.attrs.reporting.review;
  const sameDoc = copy(saved.doc);
  sameDoc.attrs.reporting.review = copy(input.doc.attrs.reporting.review);
  if (
    saved.artifactId !== input.revision.artifactId ||
    saved.nonprofitId !== input.revision.nonprofitId ||
    saved.checkpointId !== input.requestId ||
    saved.version !== input.revision.version + 1 ||
    !equal(sameDoc, input.doc) ||
    (input.action === 'review'
      ? review.status !== 'reviewed'
      : !equal(review, input.doc.attrs.reporting.review))
  )
    throw new ReportEditorSaveError(
      'retry',
      'The save response did not confirm this draft. Your edits are retained; retry this save.',
    );
  return copy(saved);
}
export function reportError(error: unknown): ReportEditorSaveError {
  if (error instanceof ReportEditorSaveError) return error;
  const details = error && typeof error === 'object' ? error : null;
  const code = details && 'code' in details ? details.code : undefined;
  const message = details && 'message' in details ? details.message : undefined;
  const supported = [
    'conflict',
    'forbidden',
    'unavailable',
    'invalid',
    'retry',
    'missing',
  ] as const;
  return new ReportEditorSaveError(
    supported.find((candidate) => candidate === code) ?? 'unavailable',
    typeof message === 'string' && message.trim()
      ? message
      : 'The report action failed. Your edits are retained.',
  );
}
