import React from 'react';
import { Link } from 'react-router';
import { landingLegalHref, type LandingLegalTab } from './scrollHelpers';

export interface LandingLegalMarkdownClasses {
  h2: string;
  h3: string;
  paragraph: string;
  list: string;
  listItem: string;
  bold: string;
  code: string;
  link: string;
  divider: string;
}

const LINK_PATTERN = /\[([^\]]+)\]\(([^)]+)\)/g;
const BOLD_PATTERN = /\*\*([^*]+)\*\*/g;
const CODE_PATTERN = /`([^`]+)`/g;

function resolveInPageTab(href: string): LandingLegalTab | null {
  const clean = href.split('#')[0].trim().toLowerCase();
  if (clean === '/privacy' || clean === '/privacy-policy') return 'privacy';
  if (clean === '/terms') return 'terms';
  if (clean === '/disclaimer' || clean === '/sms') return 'legal';
  return null;
}

function renderInlineLink(
  label: string,
  href: string,
  key: string,
  className: string,
  onSelectTab: (tab: LandingLegalTab) => void,
): React.ReactNode {
  const mappedTab = resolveInPageTab(href);
  if (mappedTab) {
    return (
      <Link
        key={key}
        to={landingLegalHref(mappedTab)}
        className={className}
        onClick={(e) => {
          e.preventDefault();
          onSelectTab(mappedTab);
        }}
      >
        {label}
      </Link>
    );
  }
  if (href.startsWith('/')) {
    return (
      <Link key={key} to={href} className={className}>
        {label}
      </Link>
    );
  }
  return (
    <a key={key} href={href} className={className} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}

export function parseLegalInline(
  text: string,
  classes: LandingLegalMarkdownClasses,
  onSelectTab: (tab: LandingLegalTab) => void,
): React.ReactNode[] {
  const matches: { start: number; end: number; node: React.ReactNode }[] = [];
  let key = 0;

  for (const m of text.matchAll(LINK_PATTERN)) {
    const start = m.index ?? 0;
    matches.push({
      start,
      end: start + m[0].length,
      node: renderInlineLink(m[1], m[2], `lnk-${key++}`, classes.link, onSelectTab),
    });
  }

  for (const m of text.matchAll(BOLD_PATTERN)) {
    const start = m.index ?? 0;
    if (matches.some((x) => start >= x.start && start < x.end)) continue;
    matches.push({
      start,
      end: start + m[0].length,
      node: (
        <strong key={`bld-${key++}`} className={classes.bold}>
          {m[1]}
        </strong>
      ),
    });
  }

  for (const m of text.matchAll(CODE_PATTERN)) {
    const start = m.index ?? 0;
    if (matches.some((x) => start >= x.start && start < x.end)) continue;
    matches.push({
      start,
      end: start + m[0].length,
      node: (
        <code key={`cod-${key++}`} className={classes.code}>
          {m[1]}
        </code>
      ),
    });
  }

  matches.sort((a, b) => a.start - b.start);

  const nodes: React.ReactNode[] = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    if (match.start > cursor) nodes.push(text.slice(cursor, match.start));
    nodes.push(match.node);
    cursor = match.end;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes.length > 0 ? nodes : [text];
}

export function renderLandingLegalMarkdown(
  content: string,
  classes: LandingLegalMarkdownClasses,
  onSelectTab: (tab: LandingLegalTab) => void,
): React.ReactNode[] {
  const elements: React.ReactNode[] = [];
  let listBuffer: React.ReactNode[] = [];

  const flushList = () => {
    if (listBuffer.length === 0) return;
    elements.push(
      <ul key={`ul-${elements.length}`} className={classes.list}>
        {listBuffer.map((item, idx) => (
          <li key={idx} className={classes.listItem}>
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
      if (trimmed.startsWith('# ') && index < 3) return;

      if (trimmed === '---') {
        flushList();
        elements.push(<hr key={`hr-${index}`} className={classes.divider} />);
        return;
      }

      if (trimmed.startsWith('## ')) {
        flushList();
        elements.push(
          <h2 key={`h2-${index}`} className={classes.h2}>
            {parseLegalInline(trimmed.slice(3), classes, onSelectTab)}
          </h2>,
        );
        return;
      }

      if (trimmed.startsWith('### ')) {
        flushList();
        elements.push(
          <h3 key={`h3-${index}`} className={classes.h3}>
            {parseLegalInline(trimmed.slice(4), classes, onSelectTab)}
          </h3>,
        );
        return;
      }

      if (trimmed.startsWith('- ')) {
        listBuffer.push(parseLegalInline(trimmed.slice(2), classes, onSelectTab));
        return;
      }

      if (trimmed === '') {
        flushList();
        return;
      }

      flushList();
      elements.push(
        <p key={`p-${index}`} className={classes.paragraph}>
          {parseLegalInline(trimmed, classes, onSelectTab)}
        </p>,
      );
    });

  flushList();
  return elements;
}
