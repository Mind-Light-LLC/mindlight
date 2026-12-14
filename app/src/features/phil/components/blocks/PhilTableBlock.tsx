import React from 'react';
import { Award, DollarSign, Heart, Layers, ShieldCheck } from 'lucide-react';
import type { PhilCitation, PhilTableBlock as PhilTableBlockData } from '@/types/philEnvelope';
import { PhilBlockCitations } from './PhilBlockCitations';
import { renderInlineText, renderText } from '../phil-chat-messages/renderText';
import {
  headerlessTableRowsToBulletMarkdown,
  isHeaderlessProseListTable,
} from '../../runtime/assistant-session/headerlessTableToProse';
import { inferColumnAlign } from '../phil-chat-messages/philMarkdownBlocks';
import { PhilMarkdownTable } from '../phil-chat-messages/philMarkdownRender';
import {
  pillarAccentStyleVars,
  readBlockPillarAccent,
  type PhilBlockPillarAccent,
} from './philBlockAccent';
import styles from './philPillarBlock.module.css';

export type PhilAccentedTableBlock = PhilTableBlockData & {
  accent?: PhilBlockPillarAccent;
  title?: string;
};

/**
 * Table block: renders a bounded `{ columns, rows }` grid as a SEMANTIC `<table>`
 * with `<th scope="col">` headers, so the structure is accessible (role `table`,
 * column headers). The Edge `boundTable` already normalized every row to the
 * column count; this defensively pads / truncates again so a cell is never
 * undefined. Any `block.citations` render below the grid as `PhilCitationPill`
 * rows.
 *
 * ONE TABLE LOOK. This draws through `PhilMarkdownTable`, the same component a
 * pipe table in prose uses, so a structured table and a markdown table can no
 * longer disagree (before 2026-10-19 the pipe table carried a hard-coded
 * light-mode hex while this one used tokens). Numeric columns right-align with
 * tabular figures by the same rule (`inferColumnAlign`).
 *
 * CELL CONTENT GOES THROUGH `renderInlineText`, the inline half of the one
 * markdown path. Cells are model output and the model writes markdown: before
 * cells were parsed, a production answer rendered its first column as the literal
 * `**California Community Foundation**`. A table is also where a link matters
 * most, because the live grant scan returns an application url per row. Inline
 * only, so a cell never grows a paragraph margin. Nothing is injected as HTML.
 */
export interface PhilTableBlockProps {
  block: PhilAccentedTableBlock;
  /** Citations channel: navigate to a citation's source tab (see `PhilBlockContext`). */
  onCitationActivate?: (citation: PhilCitation) => void;
  /** Hidden by default unless the user explicitly asked for sources. */
  showCitations?: boolean;
  'data-testid'?: string;
}

function TableDomainIcon({ accent }: { accent: PhilBlockPillarAccent }) {
  switch (accent) {
    case 'financials':
      return <DollarSign size={13} strokeWidth={2.2} aria-hidden />;
    case 'grants':
      return <Award size={13} strokeWidth={2.2} aria-hidden />;
    case 'donors':
      return <Heart size={13} strokeWidth={2.2} aria-hidden />;
    case 'programs':
      return <Layers size={13} strokeWidth={2.2} aria-hidden />;
    case 'compliance':
      return <ShieldCheck size={13} strokeWidth={2.2} aria-hidden />;
  }
}

const FALLBACK_TABLE_TITLE = 'Summary table';

const cellText = (row: readonly unknown[], c: number): string => {
  const value = row[c];
  return typeof value === 'string' ? value : '';
};

function cleanColumnTitle(column: string): string {
  return column.replace(/[*_`]+/g, '').trim();
}

export function resolvePhilTableTitle(
  block: Pick<PhilAccentedTableBlock, 'caption' | 'title'>,
  columns: readonly string[],
): string {
  const explicitCaption = typeof block.caption === 'string' ? block.caption.trim() : '';
  if (explicitCaption.length > 0) return explicitCaption;

  const explicitTitle = typeof block.title === 'string' ? block.title.trim() : '';
  if (explicitTitle.length > 0) return explicitTitle;

  const labels = columns.map(cleanColumnTitle).filter((label) => label.length >= 2);
  if (labels.length === 0) return FALLBACK_TABLE_TITLE;
  if (labels.length === 1) return `${labels[0]} summary`;
  const candidate =
    labels.length === 2 ? `${labels[0]} and ${labels[1]}` : `${labels[0]}, ${labels[1]}, and more`;
  return candidate.length <= 60 ? candidate : FALLBACK_TABLE_TITLE;
}

export function PhilTableBlock({
  block,
  onCitationActivate,
  showCitations = false,
  'data-testid': testId = 'phil-block-table',
}: PhilTableBlockProps) {
  const columns = Array.isArray(block.columns) ? block.columns : [];
  const rows = Array.isArray(block.rows) ? block.rows : [];
  const accent = readBlockPillarAccent(block);

  // Defense-in-depth for persisted or direct-rendered headerless tables (e.g.
  // auto-promoted prose bullet lists with `columns: ['', '']`): render them as
  // a clean bullet list instead of an untitled "Summary table".
  if (isHeaderlessProseListTable(columns, block.caption, block.title)) {
    const markdown = headerlessTableRowsToBulletMarkdown(
      rows.map((row) => columns.map((_, c) => cellText(row, c))),
    );
    if (!markdown) return null;
    return (
      <div data-testid="phil-block-prose" data-block-kind="prose">
        {renderText(markdown)}
        {showCitations ? (
          <PhilBlockCitations
            citations={block.citations}
            onCitationActivate={onCitationActivate}
            style={{ padding: '0 0.2rem 0.4rem' }}
          />
        ) : null}
      </div>
    );
  }

  const tableTitle = resolvePhilTableTitle(block, columns);
  const captionNode = accent ? (
    <>
      <span
        className={styles.tableCaptionIcon}
        data-testid="phil-table-domain-icon"
        data-pillar={accent}
        aria-hidden="true"
      >
        <TableDomainIcon accent={accent} />
      </span>
      {renderInlineText(tableTitle)}
    </>
  ) : (
    renderInlineText(tableTitle)
  );

  return (
    <div
      className={accent ? styles.tableAccented : undefined}
      style={accent ? pillarAccentStyleVars(accent) : undefined}
      data-testid={testId}
      data-block-kind="table"
      data-accent={accent}
    >
      <PhilMarkdownTable
        caption={captionNode}
        header={columns.map((col) => renderInlineText(col))}
        align={columns.map((_, c) => inferColumnAlign(rows.map((row) => cellText(row, c))))}
        rows={rows.map((row) => columns.map((_, c) => renderInlineText(cellText(row, c))))}
      />
      {showCitations ? (
        <PhilBlockCitations
          citations={block.citations}
          onCitationActivate={onCitationActivate}
          style={{ padding: '0 0.2rem 0.4rem' }}
        />
      ) : null}
    </div>
  );
}
