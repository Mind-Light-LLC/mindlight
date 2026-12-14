/**
 * Pure stencil model builders and routing-text sanitization for the Governance Memory
 * cards: Phil wants to save (`confirm`) and House rules (`rules`).
 */
import type { ActionsModel, FigureModel, StencilView } from '@features/widgets';
import type { MemoryEntry } from '../../../types';
import { countText, plural } from '../../memoryFaces';
import {
  CONFIRM_EMPTY_MESSAGE,
  HOUSE_RULES_EMPTY_MESSAGE,
  houseRulesFace,
} from './governanceModel';

function humanizeCapabilityKey(rawKey: string): string {
  return rawKey.trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').toLowerCase();
}

/** Replace raw snake_case or kebab-case capability keys in routing rule copy with plain words. */
export function sanitizeRoutingRuleText(text: string, capabilityKey?: string): string {
  let next = text;
  if (capabilityKey && /[_-]/.test(capabilityKey)) {
    const plain = humanizeCapabilityKey(capabilityKey);
    if (plain) {
      next = next.split(`handling ${capabilityKey}`).join(`handling ${plain}`);
    }
  }
  return next.replace(
    /\bhandling\s+([a-z0-9]+(?:[_-][a-z0-9]+)+)\b/gi,
    (_match, key: string) => `handling ${humanizeCapabilityKey(key)}`,
  );
}

export function confirmActionsModel(
  candidates: readonly MemoryEntry[],
  view: Pick<StencilView, 'visibility'>,
): ActionsModel {
  const total = candidates.length;
  if (total === 0 || view.visibility === 'summary') {
    return {
      total,
      unit: 'to confirm',
      items: [],
      zeroLine: CONFIRM_EMPTY_MESSAGE,
    };
  }
  return {
    total,
    unit: 'to confirm',
    items: candidates.map((entry) => ({
      id: entry.id,
      title: entry.content?.trim() ?? '',
    })),
    zeroLine: CONFIRM_EMPTY_MESSAGE,
  };
}

export function houseRulesFigureModel(
  workingRules: readonly MemoryEntry[],
  routingRules: ReadonlyArray<{ key: string; text: string }>,
  view: Pick<StencilView, 'visibility'>,
): FigureModel {
  const face = houseRulesFace(workingRules, routingRules);
  if (!face) {
    return {
      value: { display: '0', unit: 'rules on record', zero: true },
      line: HOUSE_RULES_EMPTY_MESSAGE,
    };
  }
  const unit = `${plural(face.total, 'rule', 'rules')} on record`;
  if (view.visibility === 'summary') {
    return {
      value: { display: countText(face.total), unit, zero: false },
      line: 'Totals only.',
    };
  }
  const firstRoutingKey = workingRules.length === 0 ? routingRules[0]?.key : undefined;
  return {
    value: { display: countText(face.total), unit, zero: false },
    line: sanitizeRoutingRuleText(face.firstRule, firstRoutingKey),
  };
}
