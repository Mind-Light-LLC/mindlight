import React, { useMemo, useState } from 'react';
import type { Dispatch, KeyboardEvent, RefObject, SetStateAction } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ShieldCheck, X } from 'lucide-react';
import type { PhilApproverMention } from '../../types';
import styles from '../philComposer.module.css';

export function PhilApproverChipStrip({
  approvers,
  onRemove,
}: {
  approvers: readonly PhilApproverMention[];
  onRemove: (id: string) => void;
}) {
  if (approvers.length === 0) return null;
  return (
    <div className={styles.approverChipList} data-testid="phil-composer-approver-chips">
      {approvers.map((person) => (
        <span
          key={person.id}
          className={styles.approverChip}
          data-testid={`phil-composer-approver-chip-${person.id}`}
        >
          <ShieldCheck size={12} aria-hidden />
          <span>{person.name.split(' ')[0]} approves</span>
          <button
            type="button"
            className={styles.approverChipRemove}
            aria-label={`Remove ${person.name}`}
            onClick={() => onRemove(person.id)}
          >
            <X size={12} aria-hidden />
          </button>
        </span>
      ))}
    </div>
  );
}

export interface PhilApproverCandidate {
  id: string;
  name: string;
  role: string;
  initials: string;
  canApprove: boolean;
}

export const DEFAULT_APPROVER_CANDIDATES: readonly PhilApproverCandidate[] = [
  {
    id: 'marcus',
    name: 'Marcus Chen',
    role: 'Executive Director',
    initials: 'MC',
    canApprove: true,
  },
  {
    id: 'priya',
    name: 'Priya Nair',
    role: 'Finance Lead',
    initials: 'PN',
    canApprove: true,
  },
  {
    id: 'elena',
    name: 'Elena Vasquez',
    role: 'Programs Director',
    initials: 'EV',
    canApprove: true,
  },
  {
    id: 'devon',
    name: 'Devon Brooks',
    role: 'Board Treasurer',
    initials: 'DB',
    canApprove: true,
  },
  {
    id: 'samir',
    name: 'Samir Patel',
    role: 'Youth Coordinator',
    initials: 'SP',
    canApprove: false,
  },
];

function getAtMentionTrigger(text: string, selectionStart: number) {
  const before = text.slice(0, selectionStart);
  const match = /(^|\s)@([^\s]*)$/.exec(before);
  if (!match) return null;
  const query = match[2] ?? '';
  const index = before.length - query.length - 1;
  return { index, query };
}

export function usePhilApproverMentions(
  input: string,
  setInput: Dispatch<SetStateAction<string>>,
  textareaRef: RefObject<HTMLTextAreaElement | null>,
  candidates: readonly PhilApproverCandidate[] = DEFAULT_APPROVER_CANDIDATES,
) {
  const [atIndex, setAtIndex] = useState<number | null>(null);
  const [atQuery, setAtQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [approvers, setApprovers] = useState<PhilApproverMention[]>([]);

  const filteredCandidates = useMemo(() => {
    if (atIndex === null) return [];
    const q = atQuery.trim().toLowerCase();
    return candidates.filter(
      (person) =>
        !q || person.name.toLowerCase().includes(q) || person.role.toLowerCase().includes(q),
    );
  }, [atIndex, atQuery, candidates]);

  const isOpen = atIndex !== null && filteredCandidates.length > 0;

  const detectTrigger = (text: string, selectionStart: number) => {
    const trigger = getAtMentionTrigger(text, selectionStart);
    if (trigger) {
      setAtIndex(trigger.index);
      setAtQuery(trigger.query);
      setSelectedIdx(0);
    } else {
      setAtIndex(null);
    }
  };

  const selectApprover = (person: PhilApproverCandidate) => {
    if (!person.canApprove) return;
    setApprovers((prev) =>
      prev.some((existing) => existing.id === person.id)
        ? prev
        : [...prev, { id: person.id, name: person.name, role: person.role }],
    );
    if (atIndex !== null) {
      const caret = textareaRef.current?.selectionStart ?? input.length;
      const before = input.slice(0, atIndex);
      const after = input.slice(caret);
      setInput(`${before}${after}`.replace(/^\s+/, ''));
    }
    setAtIndex(null);
    setTimeout(() => {
      textareaRef.current?.focus();
    }, 0);
  };

  const removeApprover = (id: string) => {
    setApprovers((prev) => prev.filter((item) => item.id !== id));
    textareaRef.current?.focus();
  };

  const clearApprovers = () => {
    setApprovers([]);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    if (e.key === 'Backspace' && input === '' && approvers.length > 0) {
      setApprovers((prev) => prev.slice(0, -1));
      return true;
    }
    if (!isOpen) return false;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % filteredCandidates.length);
      return true;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIdx((prev) => (prev - 1 + filteredCandidates.length) % filteredCandidates.length);
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      const picked = filteredCandidates[selectedIdx];
      if (picked && picked.canApprove) {
        e.preventDefault();
        selectApprover(picked);
        return true;
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      setAtIndex(null);
      return true;
    }
    return false;
  };

  return {
    isOpen,
    filteredCandidates,
    selectedIdx,
    setSelectedIdx,
    approvers,
    setApprovers,
    detectTrigger,
    selectApprover,
    removeApprover,
    clearApprovers,
    handleKeyDown,
  };
}

export function PhilApproverMentionMenu({
  candidates,
  selectedIdx,
  onHover,
  onSelect,
}: {
  candidates: readonly PhilApproverCandidate[];
  selectedIdx: number;
  onHover: (idx: number) => void;
  onSelect: (person: PhilApproverCandidate) => void;
}) {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      role="listbox"
      aria-label="Require approval from"
      data-testid="phil-approver-mention-menu"
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.98 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      style={{
        position: 'absolute',
        bottom: '100%',
        left: 0,
        width: '100%',
        maxWidth: '400px',
        marginBottom: '10px',
        background: 'var(--ml-color-bg-surface)',
        border: '1px solid var(--ml-color-border-subtle)',
        borderRadius: '16px',
        boxShadow: '0 18px 42px rgba(20, 18, 13, 0.12)',
        zIndex: 55,
        maxHeight: '280px',
        overflowY: 'auto',
        padding: '6px',
      }}
    >
      <div
        style={{
          padding: '6px 10px 4px',
          fontSize: '11px',
          fontWeight: 700,
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
          color: 'var(--ml-color-text-muted)',
        }}
      >
        Require approval from
      </div>
      {candidates.map((person, index) => {
        const isActive = index === selectedIdx;
        return (
          <div
            key={person.id}
            role="option"
            aria-selected={isActive}
            aria-disabled={!person.canApprove}
            data-testid={`phil-approver-option-${person.id}`}
            onMouseEnter={() => onHover(index)}
            onClick={() => onSelect(person)}
            style={{
              display: 'grid',
              gridTemplateColumns: '32px minmax(0, 1fr) auto',
              gap: '10px',
              alignItems: 'center',
              padding: '8px 10px',
              borderRadius: '10px',
              cursor: person.canApprove ? 'pointer' : 'not-allowed',
              opacity: person.canApprove ? 1 : 0.5,
              background: isActive
                ? 'var(--ml-color-accent-gold-soft, rgba(139, 108, 47, 0.12))'
                : 'transparent',
            }}
          >
            <span
              aria-hidden
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '50%',
                background: 'var(--ml-color-accent-gold-soft, rgba(139, 108, 47, 0.12))',
                color: 'var(--ml-color-accent-gold)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '12px',
              }}
            >
              {person.initials}
            </span>
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '14px',
                  fontWeight: 700,
                  color: 'var(--ml-color-text-primary)',
                }}
              >
                {person.name}
              </div>
              <div
                style={{
                  fontSize: '12px',
                  color: 'var(--ml-color-text-muted)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {person.role}
              </div>
            </div>
            <span
              style={{
                fontSize: '11px',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px',
                background: person.canApprove
                  ? 'color-mix(in srgb, var(--ml-color-accent-gold) 14%, transparent)'
                  : 'color-mix(in srgb, var(--ml-color-text-muted) 12%, transparent)',
                color: person.canApprove
                  ? 'var(--ml-color-accent-gold)'
                  : 'var(--ml-color-text-muted)',
              }}
            >
              {person.canApprove ? 'Approver' : "Can't approve"}
            </span>
          </div>
        );
      })}
    </motion.div>
  );
}
