import React from 'react';
import type { PhilAlign, PhilBlock, PhilVerifierLabel } from './philMarkdownBlocks';
import type { PhilInline } from './philMarkdownInline';
import {
  dispatchPhilNavigate,
  friendlyDashboardLinkLabel,
  resolvePhilLink,
} from './philMarkdownLinks';
import styles from './philMarkdown.module.css';

/**
 * Phil's markdown tree -> React elements. Every model string lands as a React
 * text child, so React escapes it; there is no `dangerouslySetInnerHTML` and no
 * HTML string anywhere on this path. Styling is the class list in
 * `philMarkdown.module.css`, which reads only `--ml-*` tokens, so both scenes
 * follow the theme without a hard-coded hex.
 */

const plainText = (nodes: PhilInline[]): string =>
  nodes
    .map((node) => {
      if (node.kind === 'text' || node.kind === 'code') return node.text;
      if (node.kind === 'break') return ' ';
      return plainText(node.children);
    })
    .join('');

function renderLink(node: Extract<PhilInline, { kind: 'link' }>, key: string): React.ReactNode {
  const target = resolvePhilLink(node.href);
  const children = renderInlineNodes(node.children, key);
  const rawLabel = plainText(node.children);
  const friendlyLabel = friendlyDashboardLinkLabel(
    node.href,
    target.kind === 'internal' ? target.target : undefined,
    rawLabel,
  );
  if (target.kind === 'internal') {
    // The label is the link's visible text, passed as data to the event; it is
    // never interpolated into markup, so it needs no escaping step at all.
    const label = friendlyLabel ?? rawLabel;
    return (
      <button
        key={key}
        type="button"
        className={styles.link}
        data-mode-key={target.target}
        onClick={() => dispatchPhilNavigate(target.target, label)}
      >
        {friendlyLabel ?? children}
      </button>
    );
  }
  if (target.kind === 'external') {
    return (
      <a
        key={key}
        className={styles.link}
        href={target.href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {children}
      </a>
    );
  }
  return <React.Fragment key={key}>{friendlyLabel ?? children}</React.Fragment>;
}

export function renderInlineNodes(nodes: PhilInline[], keyPrefix = 'i'): React.ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    switch (node.kind) {
      case 'text':
        return <React.Fragment key={key}>{node.text}</React.Fragment>;
      case 'break':
        return <br key={key} />;
      case 'code':
        return (
          <code key={key} className={styles.inlineCode}>
            {node.text}
          </code>
        );
      case 'strong':
        return <strong key={key}>{renderInlineNodes(node.children, key)}</strong>;
      case 'em':
        return <em key={key}>{renderInlineNodes(node.children, key)}</em>;
      case 'del':
        return <del key={key}>{renderInlineNodes(node.children, key)}</del>;
      case 'link':
        return renderLink(node, key);
      default:
        return null;
    }
  });
}

/** "Evidence gap" / "Proposal" / "General guidance" as a quiet chip, not prose. */
function VerifierChip({ label }: { label: PhilVerifierLabel }) {
  return (
    <span className={styles.verifierChip} data-verifier-label={label}>
      {label}
    </span>
  );
}

const alignClass = (align: PhilAlign): string | undefined =>
  align === 'right' ? styles.num : align === 'center' ? styles.center : undefined;

/** One table look for pipe tables and the structured table block alike. */
export function PhilMarkdownTable({
  header,
  align,
  rows,
  caption,
}: {
  header: React.ReactNode[];
  align: PhilAlign[];
  rows: React.ReactNode[][];
  caption?: React.ReactNode;
}) {
  return (
    <div className={styles.tableScroll}>
      <table className={styles.table}>
        {caption ? <caption>{caption}</caption> : null}
        <thead>
          <tr>
            {header.map((cell, c) => (
              <th key={c} scope="col" className={alignClass(align[c] ?? null)}>
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => (
                <td key={c} className={alignClass(align[c] ?? null)}>
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function renderBlock(block: PhilBlock, key: string): React.ReactNode {
  switch (block.kind) {
    case 'paragraph':
      return (
        <p key={key}>
          {block.command ? <span className={styles.command}>{block.command}</span> : null}
          {block.label ? <VerifierChip label={block.label} /> : null}
          {renderInlineNodes(block.content, key)}
        </p>
      );
    case 'heading':
      return block.level === 3 ? (
        <h3 key={key}>{renderInlineNodes(block.content, key)}</h3>
      ) : (
        <h4 key={key}>{renderInlineNodes(block.content, key)}</h4>
      );
    case 'list': {
      const items = block.items.map((item, i) => (
        <li key={`${key}-${i}`}>
          {item.label ? <VerifierChip label={item.label} /> : null}
          {renderInlineNodes(item.content, `${key}-${i}`)}
          {item.children.map((child, c) => renderBlock(child, `${key}-${i}-${c}`))}
        </li>
      ));
      return block.ordered ? (
        <ol key={key} start={block.start === 1 ? undefined : block.start}>
          {items}
        </ol>
      ) : (
        <ul key={key}>{items}</ul>
      );
    }
    case 'table':
      return (
        <PhilMarkdownTable
          key={key}
          align={block.align}
          header={block.header.map((cell, c) => renderInlineNodes(cell, `${key}-h${c}`))}
          rows={block.rows.map((row, r) =>
            row.map((cell, c) => renderInlineNodes(cell, `${key}-${r}-${c}`)),
          )}
        />
      );
    case 'quote':
      return (
        <blockquote key={key}>
          {block.children.map((child, c) => renderBlock(child, `${key}-${c}`))}
        </blockquote>
      );
    case 'code':
      return (
        <pre key={key} className={styles.codeBlock} data-lang={block.lang || undefined}>
          <code>{block.text}</code>
        </pre>
      );
    default:
      return null;
  }
}

export function renderBlocks(blocks: PhilBlock[]): React.ReactNode[] {
  return blocks.map((block, index) => renderBlock(block, `b${index}`));
}

export const philMarkdownClassNames = styles;
