import { createElement } from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhilTurnReceiptSection } from '../components/phil-chat-messages/PhilTurnReceiptSection';
import { readPhilTurnReceipt, receiptRecordTotal } from './philTurnReceipt';

describe('readPhilTurnReceipt', () => {
  it('returns null for an envelope meta that predates the receipt', () => {
    expect(readPhilTurnReceipt(null)).toBeNull();
    expect(readPhilTurnReceipt({ runId: 'r1', latencyMs: 12 })).toBeNull();
    expect(readPhilTurnReceipt(['not', 'an', 'object'])).toBeNull();
  });

  it('narrows the four receipt fields and drops malformed rows', () => {
    const receipt = readPhilTurnReceipt({
      toolsOffered: ['list_awarded_grants', '', 7, 'get_burn_summary'],
      toolsCalled: ['list_awarded_grants'],
      recordsConsulted: [
        { tool: 'list_awarded_grants', records: 3 },
        { tool: 'get_burn_summary', records: 1.7 },
        { tool: '', records: 4 },
        { tool: 'bad', records: 'many' },
        'not a row',
      ],
      handback: { skill: 'grant_review', reason: '  could not find that application ' },
    });
    expect(receipt).toEqual({
      toolsOffered: ['list_awarded_grants', 'get_burn_summary'],
      toolsCalled: ['list_awarded_grants'],
      recordsConsulted: [
        { tool: 'list_awarded_grants', records: 3 },
        { tool: 'get_burn_summary', records: 1 },
      ],
      handback: { skill: 'grant_review', reason: 'could not find that application' },
    });
    expect(receiptRecordTotal(receipt!)).toBe(4);
  });

  it('treats a present-but-empty receipt as a receipt (a turn that read nothing)', () => {
    const receipt = readPhilTurnReceipt({
      toolsOffered: [],
      toolsCalled: [],
      recordsConsulted: [],
    });
    expect(receipt).toEqual({
      toolsOffered: [],
      toolsCalled: [],
      recordsConsulted: [],
      handback: null,
    });
  });

  it('drops a handback missing either half rather than rendering a blank line', () => {
    expect(readPhilTurnReceipt({ handback: { skill: 'grant_review' } })).toBeNull();
    expect(readPhilTurnReceipt({ handback: { reason: 'x' } })).toBeNull();
  });

  it('reads the sub-agent that handled the turn, and nothing when none did', () => {
    const receipt = readPhilTurnReceipt({
      subAgent: { agent: 'grants', label: ' Phil Grants ', stop: 'final', toolsCalled: [] },
    });
    expect(receipt?.subAgent).toEqual({ label: 'Phil Grants', finished: true });
    expect(readPhilTurnReceipt({ toolsCalled: [] })).not.toHaveProperty('subAgent');
    expect(readPhilTurnReceipt({ subAgent: { agent: 'grants', stop: 'final' } })).toBeNull();
  });
});

describe('PhilTurnReceiptSection sub-agent line', () => {
  const base = { toolsOffered: [], toolsCalled: [], recordsConsulted: [], handback: null };

  it('says which agent handled the turn in plain words', () => {
    render(
      createElement(PhilTurnReceiptSection, {
        receipt: { ...base, subAgent: { label: 'Phil Grants', finished: true } },
      }),
    );
    expect(screen.getByTestId('phil-turn-receipt-subagent').textContent).toBe(
      'Phil Grants handled this',
    );
  });

  it('says so honestly when the agent could not finish', () => {
    render(
      createElement(PhilTurnReceiptSection, {
        receipt: { ...base, subAgent: { label: 'Phil Grants', finished: false } },
      }),
    );
    expect(screen.getByTestId('phil-turn-receipt-subagent').textContent).toBe(
      'Phil Grants could not finish this',
    );
  });

  it('renders no sub-agent line when no agent was involved', () => {
    render(createElement(PhilTurnReceiptSection, { receipt: base }));
    expect(screen.queryByTestId('phil-turn-receipt-subagent')).toBeNull();
  });
});
