import { Node, type Extensions } from '@tiptap/core';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { Plugin } from '@tiptap/pm/state';
import StarterKit from '@tiptap/starter-kit';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { CitationMark } from '../citations/CitationMark';
import { CitationTrust } from '../citations/CitationTrust';
import type { ReportMetricSnapshot, ReportSnapshot } from '../reporting/types';

export function metricText(metric: ReportMetricSnapshot): string {
  let value = metric.state === 'not-applicable' ? 'Not applicable' : 'Not recorded';
  if (metric.value !== null) {
    value =
      metric.unit === 'money' && metric.currency
        ? new Intl.NumberFormat('en-US', { style: 'currency', currency: metric.currency }).format(
            metric.value,
          )
        : `${metric.value.toLocaleString('en-US')} ${metric.unit === 'money' ? '(currency not recorded)' : metric.unit}`;
  }
  const role = metric.role === 'target' ? ' (target)' : '';
  return `${metric.label}${role}: ${value}${['complete', 'missing', 'not-applicable'].includes(metric.state) ? '' : ` (${metric.state})`}`;
}
function references(doc: ProseMirrorNode): string {
  const ids: string[] = [];
  doc.descendants((node) => {
    if (node.type.name === 'reportMetric') ids.push(String(node.attrs.metricId));
  });
  return JSON.stringify(ids.sort());
}
export function createReportExtensions(getDoc: () => ReportSnapshot): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      code: false,
      codeBlock: false,
      blockquote: false,
      horizontalRule: false,
      trailingNode: false,
      link: {
        openOnClick: false,
        autolink: false,
        linkOnPaste: false,
        HTMLAttributes: { target: null, rel: null, class: null },
      },
    }),
    Table.configure({ resizable: false, allowTableNodeSelection: false }),
    TableRow,
    TableCell,
    TableHeader,
    CitationMark,
    CitationTrust,
    Node.create({
      name: 'reportMetric',
      group: 'block',
      atom: true,
      selectable: false,
      draggable: false,
      addAttributes: () => ({ metricId: { default: null } }),
      parseHTML: () => [{ tag: 'div[data-report-metric]' }],
      renderHTML({ node }) {
        const id = node.attrs.metricId as string;
        const metric = getDoc().attrs.reporting.metrics.find((m) => m.id === id);
        return [
          'div',
          { 'data-report-metric': id, contenteditable: 'false', class: 'report-metric' },
          metric ? metricText(metric) : 'Recorded figure is unavailable.',
        ];
      },
      addProseMirrorPlugins: () => [
        new Plugin({
          filterTransaction: (transaction, state) =>
            !transaction.docChanged || references(transaction.doc) === references(state.doc),
        }),
      ],
    }),
  ];
}
