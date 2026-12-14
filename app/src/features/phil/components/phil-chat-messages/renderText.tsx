import React from 'react';
import { stripCitationMarkers } from '../../citations/stripCitationMarkers';
import { normalizePhilAssistantMarkdown } from './normalizePhilAssistantMarkdown';
import { parseBlocks } from './philMarkdownBlocks';
import { parseInline } from './philMarkdownInline';
import { dropRawHtml } from './philMarkdownRawHtml';
import { stableStreamingPrefix } from './philMarkdownStreaming';
import { philMarkdownClassNames, renderBlocks, renderInlineNodes } from './philMarkdownRender';

/**
 * The one markdown path for everything Phil writes: chat answers, prose,
 * callout and document blocks, table cells, and Phil's replies in team chat.
 *
 * Replaced 2026-10-19 (tracker UI2): the old version regex-rewrote markdown into
 * a `<br/>`-joined HTML string, sanitized and injected it (no paragraphs or real
 * lists, "2 * 3 * 4" in italics, links routed by substring). Now the
 * text is parsed into a typed tree (`philMarkdownBlocks`, `philMarkdownInline`)
 * and drawn as real elements (`philMarkdownRender`). No HTML string exists on
 * the path, so nothing the model writes can become markup; raw tags a model
 * types are dropped and their words kept (`philMarkdownRawHtml`).
 *
 * Citation id markers (`[program:<uuid>]`) are stripped here, on every path, not
 * only while streaming; the Edge re-presents the evidence as pills (UI4).
 */

const asText = (text: unknown): string => (typeof text === 'string' ? text : String(text ?? ''));

/** Block markdown -> a `.prose` container of paragraphs, lists, tables and so on. */
export function renderText(text: unknown): React.ReactNode {
  if (!text) return null;
  const blocks = parseBlocks(
    normalizePhilAssistantMarkdown(dropRawHtml(stripCitationMarkers(asText(text)))),
  );
  if (blocks.length === 0) return null;
  return <div className={philMarkdownClassNames.prose}>{renderBlocks(blocks)}</div>;
}

/**
 * Inline-only markdown for places that hold one line: a table cell, a column
 * header, a caption. Bold, links and code render; nothing becomes a paragraph.
 */
export function renderInlineText(text: unknown): React.ReactNode {
  if (!text) return null;
  const prepared = dropRawHtml(stripCitationMarkers(asText(text))).trim();
  if (!prepared) return null;
  return <>{renderInlineNodes(parseInline(prepared))}</>;
}

/**
 * `renderText` for a row that is still arriving: draws only the blocks that are
 * whole and holds back the unfinished tail (see `stableStreamingPrefix`), so raw
 * `**` and half tables never flash before they resolve (UI10).
 */
export function renderStreamingText(text: unknown): React.ReactNode {
  if (!text) return null;
  return renderText(stableStreamingPrefix(stripCitationMarkers(asText(text))));
}
