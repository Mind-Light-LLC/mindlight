import type { ProgramCaseFieldV1 } from '@lib/programCaseV1';
import type { ProgramInfo } from '../hooks/useBeneficiaries';

export interface IntakePersonDraftPatch {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  city?: string;
  state?: string;
}

export interface IntakeNoteDraftResult {
  personPatch: IntakePersonDraftPatch;
  fieldValues: Record<string, string | boolean>;
  matchedLabels: string[];
}

const CONFIDENTIAL_SIGNAL_RE =
  /\b(crisis|helpline|hotline|shelter|domestic|survivor|legal_aid|legal|safety|confidential|dv|advocacy)\b/i;

/**
 * Defaults `restricted` on when a program's category or name signals crisis,
 * legal advocacy, shelter, or survivor support. Staff can always toggle it.
 */
export function isConfidentialProgramDefault(program: ProgramInfo | undefined): boolean {
  if (!program) return false;
  const hay = [program.name, typeof program.category === 'string' ? program.category : '']
    .filter(Boolean)
    .join(' ');
  return CONFIDENTIAL_SIGNAL_RE.test(hay);
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE_RE = /(?:\+?1[-.\s]?)?(?:\(\d{3}\)|\d{3})[-.\s]?\d{3}[-.\s]?\d{4}/;
const CITY_STATE_RE = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?),\s*([A-Z]{2})\b/;
const NAME_PREFIX_RE =
  /(?:caller|client|name|survivor|participant|person)\s*:\s*([A-Z][a-z'-]+)(?:\s+([A-Z][a-z'-]+))?/i;
const LEADING_NAME_RE = /^\s*([A-Z][a-z'-]+)\s+([A-Z][a-z'-]+)(?=[,|;\n]|\s+\d)/;
const ISO_DATE_RE = /\b(\d{4}-\d{2}-\d{2})\b/;

/**
 * Deterministic prefill from pasted call or walk-in notes. Never persists on
 * its own: the caller shows a provenance banner and staff explicitly confirms.
 */
export function draftIntakeFromNotes(
  rawNotes: string,
  fields: ProgramCaseFieldV1[],
): IntakeNoteDraftResult {
  const text = rawNotes.trim();
  const personPatch: IntakePersonDraftPatch = {};
  const fieldValues: Record<string, string | boolean> = {};
  const matchedLabels: string[] = [];

  if (!text) return { personPatch, fieldValues, matchedLabels };

  const nameMatch = NAME_PREFIX_RE.exec(text) ?? LEADING_NAME_RE.exec(text);
  if (nameMatch) {
    personPatch.first_name = nameMatch[1];
    if (nameMatch[2]) personPatch.last_name = nameMatch[2];
    matchedLabels.push('Name');
  }

  const emailMatch = EMAIL_RE.exec(text);
  if (emailMatch) {
    personPatch.email = emailMatch[0];
    matchedLabels.push('Email');
  }

  const phoneMatch = PHONE_RE.exec(text);
  if (phoneMatch) {
    personPatch.phone = phoneMatch[0].trim();
    matchedLabels.push('Phone');
  }

  const cityStateMatch = CITY_STATE_RE.exec(text);
  if (cityStateMatch) {
    personPatch.city = cityStateMatch[1].trim();
    personPatch.state = cityStateMatch[2].toUpperCase();
    matchedLabels.push('City/State');
  }

  const lower = text.toLowerCase();
  for (const field of fields) {
    if (field.kind === 'select' && field.options?.length) {
      const hit = field.options.find((opt) => lower.includes(opt.toLowerCase()));
      if (hit) {
        fieldValues[field.id] = hit;
        matchedLabels.push(field.label);
      }
    } else if (field.kind === 'date') {
      const d = ISO_DATE_RE.exec(text);
      if (d) {
        fieldValues[field.id] = d[1];
        matchedLabels.push(field.label);
      }
    }
  }

  return { personPatch, fieldValues, matchedLabels };
}
