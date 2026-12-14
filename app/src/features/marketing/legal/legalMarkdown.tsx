import React from 'react';
import { Link } from 'react-router';

/**
 * The small markdown subset our legal documents use: headings, rules, lists,
 * bold, and links. The previous renderer handled bold only, so a link in the
 * Platform Disclaimers rendered as literal `[Data Sources page](/our-data)`.
 */

export interface LegalMarkdownStyles {
  h2: React.CSSProperties;
  h3: React.CSSProperties;
  paragraph: React.CSSProperties;
  list: React.CSSProperties;
  listItem: React.CSSProperties;
  bold: React.CSSProperties;
  link: React.CSSProperties;
  divider: React.CSSProperties;
}

const LINK_PATTERN = /\[([^\]]+)\]\(([^)]+)\)/g;
const BOLD_PATTERN = /\*\*([^*]+)\*\*/g;

const renderLink = (
  label: string,
  href: string,
  key: string,
  styles: LegalMarkdownStyles,
): React.ReactNode => {
  if (href.startsWith('/')) {
    return (
      <Link key={key} to={href} style={styles.link}>
        {label}
      </Link>
    );
  }
  return (
    <a key={key} href={href} style={styles.link} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
};

/** Split one line into bold spans, links, and plain text. */
export const parseInline = (text: string, styles: LegalMarkdownStyles): React.ReactNode[] => {
  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  // Interleave both patterns by walking whichever match comes next.
  const matches: { start: number; end: number; node: React.ReactNode }[] = [];

  for (const m of text.matchAll(LINK_PATTERN)) {
    matches.push({
      start: m.index ?? 0,
      end: (m.index ?? 0) + m[0].length,
      node: renderLink(m[1], m[2], `l${key++}`, styles),
    });
  }
  for (const m of text.matchAll(BOLD_PATTERN)) {
    const start = m.index ?? 0;
    // Skip bold that sits inside an already-claimed link range.
    if (matches.some((x) => start >= x.start && start < x.end)) continue;
    matches.push({
      start,
      end: start + m[0].length,
      node: (
        <strong key={`b${key++}`} style={styles.bold}>
          {m[1]}
        </strong>
      ),
    });
  }

  matches.sort((a, b) => a.start - b.start);

  for (const match of matches) {
    if (match.start < cursor) continue;
    if (match.start > cursor) nodes.push(text.slice(cursor, match.start));
    nodes.push(match.node);
    cursor = match.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));

  return nodes.length > 0 ? nodes : [text];
};

/** Render a legal document's markdown into styled elements. */
export const renderLegalMarkdown = (
  content: string,
  styles: LegalMarkdownStyles,
): React.ReactNode[] => {
  const elements: React.ReactNode[] = [];
  let listBuffer: React.ReactNode[] = [];

  const flushList = () => {
    if (listBuffer.length === 0) return;
    elements.push(
      <ul key={`list-${elements.length}`} style={styles.list}>
        {listBuffer.map((item, i) => (
          <li key={i} style={styles.listItem}>
            {item}
          </li>
        ))}
      </ul>,
    );
    listBuffer = [];
  };

  content
    .trim()
    .split('\n')
    .forEach((line, index) => {
      const trimmed = line.trim();

      // The page renders the document title itself.
      if (trimmed.startsWith('# ') && index < 3) return;

      if (trimmed === '---') {
        flushList();
        elements.push(<hr key={index} style={styles.divider} />);
        return;
      }

      if (trimmed.startsWith('## ')) {
        flushList();
        elements.push(
          <h2 key={index} style={styles.h2}>
            {parseInline(trimmed.slice(3), styles)}
          </h2>,
        );
        return;
      }

      if (trimmed.startsWith('### ')) {
        flushList();
        elements.push(
          <h3 key={index} style={styles.h3}>
            {parseInline(trimmed.slice(4), styles)}
          </h3>,
        );
        return;
      }

      if (trimmed.startsWith('- ')) {
        listBuffer.push(parseInline(trimmed.slice(2), styles));
        return;
      }

      if (trimmed === '') {
        flushList();
        return;
      }

      flushList();
      elements.push(
        <p key={index} style={styles.paragraph}>
          {parseInline(trimmed, styles)}
        </p>,
      );
    });

  flushList();
  return elements;
};
