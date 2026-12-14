import {
  citationIntegrity,
  projectSavedReport,
  type ReportMetadata,
  type ReportNode,
  type SavedReportRevision,
} from '@features/artifacts';
import { attributes, inlineRuns, reject, safeLink } from './inline';
import type { Letterhead } from '../reportStandards';
import type { ReportBlock, ReportContent, ReportParagraph, ReportTable } from './types';

const paragraph = (text: string, heading?: 1 | 2 | 3): ReportParagraph => ({
  type: 'paragraph',
  runs: text ? [{ text }] : [],
  ...(heading ? { heading } : {}),
});
function blocks(
  nodes: ReportNode[],
  meta: ReportMetadata,
  path: string,
  depth = 0,
  inCell = false,
): ReportBlock[] {
  return nodes.flatMap((node, index): ReportBlock[] => {
    const at = `${path}[${index}]`;
    if (node.marks?.length || node.text !== undefined)
      reject(at, 'Unexpected block text or marks.');
    if (node.type === 'paragraph' || node.type === 'heading') {
      attributes(node, node.type === 'heading' ? ['level', 'textAlign'] : ['textAlign'], at);
      const align = node.attrs?.textAlign;
      if (align != null && !['left', 'center', 'right'].includes(String(align)))
        reject(at, 'Unsupported text alignment.');
      const level = node.type === 'heading' ? node.attrs?.level : undefined;
      if (node.type === 'heading' && (typeof level !== 'number' || ![1, 2, 3].includes(level)))
        reject(at, 'Use heading levels 1 to 3.');
      return [
        {
          type: 'paragraph',
          runs: inlineRuns(node.content ?? [], meta, at),
          ...(level ? { heading: level as 1 | 2 | 3 } : {}),
          ...(align ? { align: align as 'left' | 'center' | 'right' } : {}),
          ...(depth ? { indent: depth } : {}),
        },
      ];
    }
    if (node.type === 'reportMetric') {
      return [{ type: 'paragraph', runs: inlineRuns([node], meta, at) }];
    }
    if (node.type === 'orderedList' || node.type === 'bulletList') {
      attributes(node, node.type === 'orderedList' ? ['start', 'type'] : [], at);
      if (node.attrs?.type != null) reject(at, 'Custom list numbering is unsupported.');
      const start = Number(node.attrs?.start ?? 1);
      if (!Number.isSafeInteger(start) || start < 1 || depth > 5)
        reject(at, 'Invalid list start or excessive nesting.');
      return (node.content ?? []).flatMap((item, itemIndex) => {
        const itemPath = `${at}.content[${itemIndex}]`;
        attributes(item, [], itemPath);
        if (
          item.type !== 'listItem' ||
          item.text ||
          item.marks?.length ||
          item.content?.[0]?.type !== 'paragraph'
        )
          reject(itemPath, 'A list item must begin with a paragraph.');
        const result = blocks(item.content ?? [], meta, `${itemPath}.content`, depth + 1, inCell);
        if (result.some((block) => block.type === 'table'))
          reject(itemPath, 'Tables inside lists are unsupported.');
        const first = result[0];
        if (first?.type === 'paragraph')
          first.list = {
            id: at,
            kind: node.type === 'orderedList' ? 'ordered' : 'bullet',
            level: depth,
            start,
            index: start + itemIndex,
          };
        return result;
      });
    }
    if (node.type === 'table') {
      if (inCell) reject(at, 'Nested tables are unsupported.');
      attributes(node, [], at);
      const rows: ReportTable['rows'] = (node.content ?? []).map((row, rowIndex) => {
        const rowPath = `${at}.content[${rowIndex}]`;
        attributes(row, [], rowPath);
        if (row.type !== 'tableRow' || row.text || row.marks?.length)
          reject(rowPath, 'Unsupported table row.');
        if (
          row.content?.some((c) => c.type === 'tableHeader') &&
          row.content.some((c) => c.type === 'tableCell')
        )
          reject(rowPath, 'Mixed header and data cells are unsupported. Use a full header row.');
        const cells = (row.content ?? []).map((cell, cellIndex) => {
          const cellPath = `${rowPath}.content[${cellIndex}]`;
          attributes(cell, ['colspan', 'rowspan', 'colwidth'], cellPath);
          if (!['tableCell', 'tableHeader'].includes(cell.type) || cell.text || cell.marks?.length)
            reject(cellPath, 'Unsupported table cell.');
          if (
            Number(cell.attrs?.colspan ?? 1) !== 1 ||
            Number(cell.attrs?.rowspan ?? 1) !== 1 ||
            cell.attrs?.colwidth != null
          )
            reject(cellPath, 'Merged or custom-width cells are unsupported.');
          const content = blocks(cell.content ?? [], meta, `${cellPath}.content`, 0, true);
          return {
            paragraphs: content.filter(
              (block): block is ReportParagraph => block.type === 'paragraph',
            ),
          };
        });
        return {
          header: Boolean(
            row.content?.length && row.content.every((c) => c.type === 'tableHeader'),
          ),
          cells,
        };
      });
      const count = rows[0]?.cells.length ?? 0;
      if (!count || count > 8 || rows.some((row) => row.cells.length !== count))
        reject(at, 'Use a rectangular table with 1 to 8 columns.');
      return [{ type: 'table', rows }];
    }
    return reject(at, `Unsupported block "${node.type}".`);
  });
}
/**
 * The letterhead lines a report prints when Settings > Report standards is
 * supplied: the address and EIN under the organization name, and the footer
 * sentences the standard asks for at the end. Absent a letterhead the
 * document prints as it always did, so every existing caller is unchanged.
 */
function letterheadHead(letterhead: Letterhead | null): ReportParagraph[] {
  if (!letterhead) return [];
  const lines = [
    [letterhead.addressLine, letterhead.ein ? `EIN ${letterhead.ein}` : null]
      .filter(Boolean)
      .join(' \u00b7 '),
    [letterhead.phone, letterhead.website].filter(Boolean).join(' \u00b7 '),
  ].filter(Boolean);
  return lines.map((line) => paragraph(line));
}

export function buildReportContent(
  revision: SavedReportRevision,
  letterhead: Letterhead | null = null,
): ReportContent {
  const projected = projectSavedReport(revision, 'pdf');
  if (!projected.value) throw new Error(`Invalid saved report: ${projected.issues.join(' ')}`);
  const { snapshot, notice, issues, revision: identity } = projected.value;
  const meta = snapshot.attrs.reporting;
  const notices = issues.map((issue) =>
    issue === 'Report fonts: fallback.' ? 'Typeface: Liberation Sans.' : issue,
  );
  const citations = citationIntegrity(snapshot);
  if (citations.stale)
    notices.push(`${citations.stale} citation(s) were edited and need source review.`);
  const body = blocks(snapshot.content, meta, 'content');
  const output: ReportBlock[] = [
    paragraph(letterhead?.displayName || meta.brand.theme.orgName, 2),
    ...letterheadHead(letterhead),
    paragraph(meta.title, 1),
    paragraph(notice),
    paragraph(`Reporting period: ${meta.scope.periodStart} to ${meta.scope.periodEnd}`),
    paragraph(`Prepared for: ${meta.scope.recipient || 'Not specified'}`),
    paragraph(
      `Prepared by: ${meta.scope.preparer || 'Not specified'}; requested reviewer: ${meta.scope.reviewer || 'Not specified'}`,
    ),
    ...notices.map((issue) => paragraph(issue)),
    ...body,
    paragraph('Sources and reporting basis', 2),
    ...meta.metrics.flatMap((metric) => [
      paragraph(
        `${metric.label}: ${metric.provenance.formula}${metric.provenance.asOf ? ` Inputs refreshed ${metric.provenance.asOf}.` : ''}`,
      ),
      ...metric.provenance.gaps.map((gap) =>
        paragraph(
          `${metric.label} (${gap.severity}): ${gap.statement}${gap.remedy ? ` ${gap.remedy}` : ''}`,
        ),
      ),
    ]),
    ...meta.sources.map((source, index) =>
      paragraph(
        `[${index + 1}] ${source.id}; record ${source.recordId}; ${source.dateField}; ${source.state}; captured ${source.observedAt}${source.evidenceRef ? `; evidence ${source.evidenceRef}` : ''}`,
      ),
    ),
    paragraph(
      `Template: ${meta.template.id}, version ${meta.template.version}; ${meta.template.issuer}. ${meta.template.framework}. Jurisdiction: ${meta.template.jurisdiction}. Effective: ${meta.template.effectiveDate}.`,
    ),
    {
      type: 'paragraph',
      runs: [
        { text: 'Template source', link: safeLink(meta.template.sourceUrl, 'template.sourceUrl') },
      ],
    },
    paragraph(meta.template.customization),
    paragraph(
      `Saved reference: ${identity.artifactId} / ${identity.checkpointId}; revision ${identity.version}; ${identity.savedAt}.`,
    ),
    paragraph('External edits are not covered by the review recorded in Mind Light.'),
  ];
  if (meta.review.status === 'reviewed')
    output.push(
      paragraph(
        `Review recorded by account ${meta.review.reviewerId} on ${meta.review.reviewedAt} for this saved revision.`,
      ),
    );
  // The footer sentences the standard chose. The tax-exempt line is already
  // null without an EIN, whatever the toggle says; nothing here re-decides it.
  for (const line of letterhead?.footerLines ?? []) output.push(paragraph(line));
  const standards = letterhead?.standards;
  return {
    revision: identity,
    theme: meta.brand.theme,
    title: meta.title,
    blocks: output,
    notices,
    page: standards?.pageSize ?? 'letter',
    draftMark: Boolean(standards?.footer.draftWatermark) && meta.review.status !== 'reviewed',
    pageNumbers: standards?.footer.pageNumbers ?? true,
  };
}
