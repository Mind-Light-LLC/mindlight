/**
 * send_to_user argument parsing: refusals first, then the accepted shapes.
 * No `any`.
 */

import { assert, assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { parseSendToUserArgs, SEND_TO_USER_TOOL } from './schema.ts';

function refused(raw: unknown, fragment: string): void {
  const result = parseSendToUserArgs(raw);
  assert(!result.ok, `expected a refusal for ${JSON.stringify(raw)}`);
  if (!result.ok) assert(result.error.includes(fragment), `${result.error} lacks ${fragment}`);
}

Deno.test('send_to_user | refuses a non-object and an unknown field', () => {
  refused(null, 'object');
  refused([], 'object');
  refused({ text: 'hi', urgency: 'high' }, 'unknown field: urgency');
});

Deno.test('send_to_user | refuses an empty message', () => {
  refused({}, 'text or at least one valid block');
  refused({ text: '   ', blocks: [{ kind: 'prose', markdown: '' }] }, 'text or at least one');
});

Deno.test('send_to_user | secure_input carries a vault request id and nothing else', () => {
  refused(
    {
      text: 'I need the password',
      expects: 'secure_input',
      secure_input: { vault_request_id: 'vr_1', label: 'password', value: 'hunter2' },
    },
    'only a vault request id, not value',
  );
  refused({ text: 'x', expects: 'secure_input' }, 'secure_input needs an object');
  refused(
    { text: 'x', expects: 'secure_input', secure_input: { vault_request_id: 'a b', label: 'p' } },
    'not a valid id',
  );
  refused(
    { text: 'x', expects: 'none', secure_input: { vault_request_id: 'vr_1', label: 'p' } },
    'only allowed when expects is secure_input',
  );
  const ok = parseSendToUserArgs({
    text: 'Please enter the QuickBooks admin password.',
    expects: 'secure_input',
    secure_input: { vault_request_id: 'vr_9f2', label: 'the QuickBooks admin password' },
  });
  assert(ok.ok);
  if (ok.ok) {
    assertEquals(ok.value.secureInput, {
      vaultRequestId: 'vr_9f2',
      label: 'the QuickBooks admin password',
    });
    assertEquals(ok.value.endsTurn, true);
  }
});

Deno.test('send_to_user | choice needs 2 to 4 distinct choices', () => {
  refused({ text: 'Which?', expects: 'choice', choices: ['A'] }, '2 to 4 distinct');
  refused({ text: 'Which?', expects: 'choice', choices: ['A', 'A'] }, '2 to 4 distinct');
  refused({ text: 'Which?', expects: 'choice', choices: ['1', '2', '3', '4', '5'] }, '2 to 4');
  refused({ text: 'Which?', choices: ['A', 'B'] }, 'only allowed when expects is choice');
  const ok = parseSendToUserArgs({ text: 'Which?', expects: 'choice', choices: ['A', 'B'] });
  assert(ok.ok);
  if (ok.ok) assertEquals(ok.value.choices, ['A', 'B']);
});

Deno.test('send_to_user | approval names the staged work item', () => {
  refused({ text: 'Approve?', expects: 'approval' }, 'work_item_id');
  const ok = parseSendToUserArgs({ text: 'Approve?', expects: 'approval', work_item_id: 'wi-42' });
  assert(ok.ok);
  if (ok.ok) assertEquals(ok.value.workItemId, 'wi-42');
});

Deno.test('send_to_user | unknown expects and channels are refused', () => {
  refused({ text: 'x', expects: 'reply' }, 'unknown expects');
  refused({ text: 'x', channels: ['sms', 'slack'] }, 'unknown channel: slack');
  refused({ text: 'x', ends_turn: 'yes' }, 'ends_turn must be a boolean');
});

Deno.test('send_to_user | channels always include the inbox first', () => {
  const ok = parseSendToUserArgs({ text: 'x', channels: ['email', 'email'] });
  assert(ok.ok);
  if (ok.ok) assertEquals(ok.value.channels, ['inbox', 'email']);
  const none = parseSendToUserArgs({ text: 'x' });
  assert(none.ok);
  if (none.ok) assertEquals(none.value.channels, null);
});

Deno.test('send_to_user | ends_turn is forced when a reply is expected', () => {
  const plain = parseSendToUserArgs({ text: 'FYI' });
  assert(plain.ok);
  if (plain.ok) assertEquals(plain.value.endsTurn, false);
  const forced = parseSendToUserArgs({
    text: 'Which?',
    expects: 'choice',
    choices: ['A', 'B'],
    ends_turn: false,
  });
  assert(forced.ok);
  if (forced.ok) assertEquals(forced.value.endsTurn, true);
});

Deno.test('send_to_user | blocks go through the existing block bounding pass', () => {
  const ok = parseSendToUserArgs({
    text: '',
    blocks: [
      { kind: 'prose', markdown: 'Kept' },
      { kind: 'nonsense' },
      { kind: 'metric', label: 'no value' },
    ],
  });
  assert(ok.ok);
  if (ok.ok) assertEquals(ok.value.blocks, [{ kind: 'prose', markdown: 'Kept' }]);
});

Deno.test('send_to_user | the tool schema is closed and supports text or messages', () => {
  assertEquals(SEND_TO_USER_TOOL.name, 'send_to_user');
  assertEquals(SEND_TO_USER_TOOL.inputSchema.additionalProperties, false);
  const props = SEND_TO_USER_TOOL.inputSchema.properties as Record<string, unknown>;
  assert('text' in props);
  assert('messages' in props);
});
