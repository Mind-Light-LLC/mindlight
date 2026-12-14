import React from 'react';
import { Ban, Info, Lightbulb, TriangleAlert } from 'lucide-react';
import type {
  PhilCalloutBlock as PhilCalloutBlockData,
  PhilCalloutPerson,
  PhilCitation,
} from '@/types/philEnvelope';
import { boundCalloutHandoffClient } from '../../runtime/assistant-session/boundActivityBlockClient';
import { renderText } from '../phil-chat-messages/renderText';
import { PhilBlockCitations } from './PhilBlockCitations';
import styles from './philCallout.module.css';

/**
 * Callout block: a tip / warning / info note, or a human-only (`block`) card.
 * `body` is markdown via the EXISTING `renderText` sanitizer (no second
 * markdown path). The tone is conveyed to assistive tech via `role` + an
 * `aria-label` prefix AND an icon, NOT by color alone (WCAG). Any
 * `block.citations` render below the note as `PhilCitationPill` rows.
 *
 * The `block` tone marks an act only a person may do ("Phil can't send
 * refunds"). Per decision #13 it names the people who hold approval rights for
 * the act (`who`) and where they do it (`where`), so the reader knows whom to
 * hand it to. It offers no way to do the act. Malformed `who` entries are
 * dropped here as well as at ingest; an unknown tone renders as `info`.
 */
export interface PhilCalloutBlockProps {
  block: PhilCalloutBlockData;
  /** Citations channel: navigate to a citation's source tab (see `PhilBlockContext`). */
  onCitationActivate?: (citation: PhilCitation) => void;
  showCitations?: boolean;
  'data-testid'?: string;
}

type Tone = PhilCalloutBlockData['tone'];

const TONE_META: Record<Tone, { label: string; role: 'note' | 'alert' }> = {
  tip: { label: 'Tip', role: 'note' },
  info: { label: 'Info', role: 'note' },
  warning: { label: 'Warning', role: 'alert' },
  block: { label: 'Only a person can do this', role: 'note' },
};

function ToneIcon({ tone }: { tone: Tone }) {
  if (tone === 'tip') return <Lightbulb size={14} aria-hidden />;
  if (tone === 'warning') return <TriangleAlert size={14} aria-hidden />;
  if (tone === 'block') return <Ban size={14} aria-hidden />;
  return <Info size={14} aria-hidden />;
}

function readTone(value: unknown): Tone {
  return value === 'tip' || value === 'warning' || value === 'info' || value === 'block'
    ? value
    : 'info';
}

/** The hand-off fields, re-bounded on a copy so a malformed block never reaches the DOM. */
interface Handoff {
  who: PhilCalloutPerson[];
  where?: string;
  reasonCode?: string;
}

function readHandoff(block: PhilCalloutBlockData): Handoff {
  const copy = { ...block } as PhilCalloutBlockData;
  boundCalloutHandoffClient(copy);
  return { who: copy.who ?? [], where: copy.where, reasonCode: copy.reasonCode };
}

function HumanOnlyHandoff({ who, where }: Handoff) {
  const place = where ? ` ${where}` : '';
  if (who.length === 0) {
    return (
      <div className={styles.handoff} data-testid="phil-block-callout-handoff">
        <span className={styles.handoffLabel}>
          {`Someone with approval rights can do this${place}.`}
        </span>
      </div>
    );
  }
  return (
    <div className={styles.handoff} data-testid="phil-block-callout-handoff">
      <span className={styles.handoffLabel}>{`Who can do this${place}`}</span>
      <ul className={styles.people} aria-label="People who can do this">
        {who.map((person, index) => (
          <li
            key={`${person.profileId ?? person.name}:${index}`}
            className={styles.person}
            data-profile-id={person.profileId}
            data-testid="phil-block-callout-person"
          >
            <span className={styles.personName}>{person.name}</span>
            {person.role ? <span className={styles.personRole}>{person.role}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PhilCalloutBlock({
  block,
  onCitationActivate,
  showCitations = true,
  'data-testid': testId = 'phil-block-callout',
}: PhilCalloutBlockProps) {
  const tone = readTone(block.tone);
  const meta = TONE_META[tone];
  const title = typeof block.title === 'string' && block.title.trim() ? block.title : undefined;
  const ariaLabel = title ? `${meta.label}: ${title}` : meta.label;
  // The human-only card leads with its own title ("Phil can't send refunds");
  // the other tones keep the "Tip: title" heading they always had.
  const heading = tone === 'block' ? (title ?? meta.label) : ariaLabel;
  const handoff = tone === 'block' ? readHandoff(block) : null;

  return (
    <div
      role={meta.role}
      aria-label={ariaLabel}
      data-testid={testId}
      data-block-kind="callout"
      data-callout-tone={tone}
      data-reason-code={handoff?.reasonCode}
      className={styles.callout}
    >
      <span className={styles.icon}>
        <ToneIcon tone={tone} />
      </span>
      <div className={styles.content}>
        <span className={styles.heading} data-testid="phil-block-callout-heading">
          {heading}
        </span>
        <div>{renderText(block.body)}</div>
        {handoff ? <HumanOnlyHandoff who={handoff.who} where={handoff.where} /> : null}
        {showCitations ? (
          <PhilBlockCitations citations={block.citations} onCitationActivate={onCitationActivate} />
        ) : null}
      </div>
    </div>
  );
}
