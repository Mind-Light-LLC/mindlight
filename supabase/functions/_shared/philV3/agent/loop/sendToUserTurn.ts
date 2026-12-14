/**
 * In-loop `send_to_user` verification, channel routing, and turn-end fallback
 * synthesis for `runAwareTurn`.
 *
 * Every user-bound message (explicit `send_to_user` tool calls and turn-end
 * fallback synthesis alike) passes through `verifyTurn` (cite-or-strip) BEFORE
 * `planDelivery` routes it, so unverified citations or unstaged action claims
 * never reach a person.
 * No `any`, no em dashes.
 */

import type { PhilV3Block } from '../../blocks.io.ts';
import type { PhilV3Citation } from '../../citation.ts';
import type { TaskActionV1 } from '../../../lam/lamTaskActionTypes.ts';
import { DEFAULT_PREFS } from '../../../philNotify/notifyPolicy.ts';
import {
  buildBubbleSendMessages,
  buildDeliveryBeats,
  dedupeCitations,
  emptyDropStats,
  isDanglingChoicePrompt,
  isExplicitSendContinue,
  isMetaNarrationFiller,
  mergeDropStats,
  type PhilDeliveryBeat,
} from '../../../phil/deliveryBeats.ts';
import {
  parseSendToUserArgs,
  planDelivery,
  planFallbackSendToUser,
  type SendToUserMessage,
} from '../../sendToUser/mod.ts';
import type {
  RetrievedSource,
  SendToUserRouteContext,
  SendToUserTurnDelivery,
  SendToUserTurnMetadata,
} from '../types.ts';
import { verifyTurn, type VerifyTurnDropStats } from '../verifyTurn.ts';

export { isDanglingChoicePrompt, isExplicitSendContinue, isMetaNarrationFiller };

export interface VerifySendInput {
  retrieved: RetrievedSource[];
  stagedActions: TaskActionV1[];
  route?: SendToUserRouteContext;
  hasPriorDeliveries?: boolean;
}

export async function verifyTextForDelivery(
  rawText: string,
  ctx: VerifySendInput,
): Promise<{ text: string; citations: PhilV3Citation[]; dropped: VerifyTurnDropStats }> {
  if (!rawText.trim()) {
    return { text: '', citations: [], dropped: emptyDropStats() };
  }
  const verified = await verifyTurn({
    text: rawText,
    retrieved: ctx.retrieved,
    stagedActions: ctx.stagedActions,
    resolveCitation: ctx.route?.resolveCitation ?? (() => true),
    requireEvidence: ctx.route?.requireEvidence ?? false,
    preserveProse: ctx.route?.preserveProse ?? false,
  });
  return {
    text: verified.text.trim(),
    citations: verified.citations,
    dropped: verified.dropped,
  };
}

async function verifyBlocksForDelivery(
  blocks: readonly PhilV3Block[],
  ctx: VerifySendInput,
): Promise<{
  blocks: PhilV3Block[];
  citations: PhilV3Citation[];
  dropped: VerifyTurnDropStats;
}> {
  const surviving: PhilV3Block[] = [];
  const citations: PhilV3Citation[] = [];
  let dropped = emptyDropStats();
  for (const block of blocks) {
    if (block.kind === 'prose') {
      const v = await verifyTextForDelivery(block.markdown, ctx);
      dropped = mergeDropStats(dropped, v.dropped);
      citations.push(...v.citations);
      if (v.text) surviving.push({ ...block, markdown: v.text });
    } else if (block.kind === 'callout') {
      const v = await verifyTextForDelivery(block.body, ctx);
      dropped = mergeDropStats(dropped, v.dropped);
      citations.push(...v.citations);
      if (v.text) surviving.push({ ...block, body: v.text });
    } else if (block.kind === 'document') {
      const v = await verifyTextForDelivery(block.body, ctx);
      dropped = mergeDropStats(dropped, v.dropped);
      citations.push(...v.citations);
      if (v.text) surviving.push({ ...block, body: v.text });
    } else {
      surviving.push(block);
    }
  }
  return { blocks: surviving, citations, dropped };
}

export type SendToUserToolOutcome =
  | {
      ok: true;
      skipped?: false;
      delivery: SendToUserTurnDelivery;
      deliveries?: readonly SendToUserTurnDelivery[];
      endsTurn: boolean;
      payload: Record<string, unknown>;
    }
  | { ok: true; skipped: true; endsTurn: boolean; payload: Record<string, unknown> }
  | { ok: false; error: string; payload: Record<string, unknown> };

async function buildBubbleDeliveries(
  parsedValue: SendToUserMessage,
  verifiedBlocks: {
    blocks: PhilV3Block[];
    citations: PhilV3Citation[];
    dropped: VerifyTurnDropStats;
  },
  ctx: VerifySendInput,
): Promise<SendToUserTurnDelivery[]> {
  if (!parsedValue.messages || parsedValue.messages.length < 2) return [];
  const kept: Array<{ text: string; citations: PhilV3Citation[]; dropped: VerifyTurnDropStats }> =
    [];
  for (const raw of parsedValue.messages) {
    const v = await verifyTextForDelivery(raw, ctx);
    if (v.text && !isMetaNarrationFiller(v.text)) kept.push(v);
  }
  if (kept.length < 2) return [];
  const msgs = buildBubbleSendMessages(
    parsedValue,
    kept.map((k) => k.text),
    verifiedBlocks.blocks,
  );
  const route = {
    prefs: ctx.route?.prefs ?? DEFAULT_PREFS,
    ...(ctx.route?.timezone ? { timezone: ctx.route.timezone } : {}),
    now: ctx.route?.now ?? new Date(),
    sentToday: ctx.route?.sentToday ?? 0,
  };
  return msgs.map((message, idx) => {
    const v = kept[idx]!;
    const isLast = idx === msgs.length - 1;
    return {
      source: 'explicit',
      message,
      plan: planDelivery({ message, ...route }),
      citations: isLast
        ? dedupeCitations([...v.citations, ...verifiedBlocks.citations])
        : v.citations,
      dropped: isLast ? mergeDropStats(v.dropped, verifiedBlocks.dropped) : v.dropped,
    };
  });
}

export async function executeSendToUserCall(
  rawArgs: unknown,
  ctx: VerifySendInput,
): Promise<SendToUserToolOutcome> {
  const parsed = parseSendToUserArgs(rawArgs);
  if (!parsed.ok) {
    return {
      ok: false,
      error: parsed.error,
      payload: {
        ok: false,
        error: parsed.error,
        note: `Invalid send_to_user call (${parsed.error}). Call send_to_user with valid arguments.`,
      },
    };
  }

  const verifiedBlocks = await verifyBlocksForDelivery(parsed.value.blocks, ctx);
  const bubbleDeliveries = await buildBubbleDeliveries(parsed.value, verifiedBlocks, ctx);
  if (bubbleDeliveries.length >= 2) {
    const primary = bubbleDeliveries[bubbleDeliveries.length - 1]!;
    return {
      ok: true,
      delivery: primary,
      deliveries: bubbleDeliveries,
      endsTurn: primary.message.endsTurn,
      payload: {
        ok: true,
        delivered: true,
        bubbles: bubbleDeliveries.length,
        channels: primary.plan.steps.map((step) => step.channel),
        expects: primary.message.expects,
        endsTurn: primary.message.endsTurn,
      },
    };
  }
  const verifiedText = await verifyTextForDelivery(parsed.value.text, ctx);
  const dropped = mergeDropStats(verifiedText.dropped, verifiedBlocks.dropped);
  const citations = dedupeCitations([...verifiedText.citations, ...verifiedBlocks.citations]);

  if (verifiedText.text.length === 0 && verifiedBlocks.blocks.length === 0) {
    return {
      ok: false,
      error: 'unverified_claims_stripped',
      payload: {
        ok: false,
        error: 'unverified_claims_stripped',
        note:
          'Every claim in send_to_user cited an unverified source or unstaged action and was ' +
          'stripped. Cite only records retrieved this turn or state plainly what is unavailable.',
      },
    };
  }

  const plainProseOnly =
    verifiedBlocks.blocks.length === 0 &&
    parsed.value.workItemId === null &&
    parsed.value.expects === 'none';
  if (plainProseOnly && isMetaNarrationFiller(verifiedText.text)) {
    if (ctx.hasPriorDeliveries) {
      return {
        ok: true,
        skipped: true,
        endsTurn: true,
        payload: {
          ok: true,
          delivered: false,
          skipped: 'meta_narration_filler',
          endsTurn: true,
        },
      };
    }
    return {
      ok: false,
      error: 'meta_narration_filler',
      payload: {
        ok: false,
        error: 'meta_narration_filler',
        note:
          'Do not send delivery meta-narration such as "(Message delivered)". ' +
          'Send the actual answer to the user.',
      },
    };
  }
  if (
    plainProseOnly &&
    (!parsed.value.choices || parsed.value.choices.length === 0) &&
    isDanglingChoicePrompt(verifiedText.text)
  ) {
    if (ctx.hasPriorDeliveries) {
      return {
        ok: true,
        skipped: true,
        endsTurn: true,
        payload: {
          ok: true,
          delivered: false,
          skipped: 'dangling_choice_prompt',
          endsTurn: true,
        },
      };
    }
    return {
      ok: false,
      error: 'dangling_choice_prompt',
      payload: {
        ok: false,
        error: 'dangling_choice_prompt',
        note:
          'Do not ask "Which would you prefer?" without listing concrete options or ' +
          'providing expects="choice" with choices.',
      },
    };
  }

  const message: SendToUserMessage = {
    ...parsed.value,
    text: verifiedText.text,
    blocks: verifiedBlocks.blocks,
  };
  const plan = planDelivery({
    message,
    prefs: ctx.route?.prefs ?? DEFAULT_PREFS,
    ...(ctx.route?.timezone ? { timezone: ctx.route.timezone } : {}),
    now: ctx.route?.now ?? new Date(),
    sentToday: ctx.route?.sentToday ?? 0,
  });
  const delivery: SendToUserTurnDelivery = {
    source: 'explicit',
    message,
    plan,
    citations,
    dropped,
  };
  return {
    ok: true,
    delivery,
    endsTurn: message.endsTurn,
    payload: {
      ok: true,
      delivered: true,
      channels: plan.steps.map((step) => step.channel),
      expects: message.expects,
      endsTurn: message.endsTurn,
    },
  };
}

export interface SendToUserTurnMetadataWithBeats extends SendToUserTurnMetadata {
  readonly beats?: readonly PhilDeliveryBeat[];
}

export async function finalizeSendToUserTurn(args: {
  enabled: boolean;
  rawText: string;
  deliveries: readonly SendToUserTurnDelivery[];
  ctx: VerifySendInput;
}): Promise<{ text: string; sendToUser?: SendToUserTurnMetadataWithBeats }> {
  if (!args.enabled) {
    return { text: args.rawText };
  }
  if (args.deliveries.length > 0) {
    const filtered =
      args.deliveries.length > 1
        ? args.deliveries.filter((d) => {
            const plain =
              d.message.blocks.length === 0 &&
              d.message.workItemId === null &&
              d.message.expects === 'none';
            if (!plain) return true;
            if (isMetaNarrationFiller(d.message.text)) return false;
            if (
              (!d.message.choices || d.message.choices.length === 0) &&
              isDanglingChoicePrompt(d.message.text)
            ) {
              return false;
            }
            return true;
          })
        : [...args.deliveries];
    const keptDeliveries = filtered.length > 0 ? filtered : [...args.deliveries];
    const primary = keptDeliveries[keptDeliveries.length - 1]!;
    const beats = buildDeliveryBeats(keptDeliveries);
    const joinedText = beats
      .map((beat) => beat.text.trim())
      .filter((part) => part.length > 0)
      .join('\n\n');
    const citations = dedupeCitations(keptDeliveries.flatMap((d) => d.citations));
    const dropped = keptDeliveries.reduce(
      (acc, d) => mergeDropStats(acc, d.dropped),
      emptyDropStats(),
    );
    return {
      text: joinedText,
      sendToUser: {
        ...primary,
        citations,
        dropped,
        deliveries: keptDeliveries,
        beats,
      },
    };
  }

  const verified = await verifyTextForDelivery(args.rawText, args.ctx);
  const planned = planFallbackSendToUser(verified.text, {
    prefs: args.ctx.route?.prefs,
    timezone: args.ctx.route?.timezone,
    now: args.ctx.route?.now,
    sentToday: args.ctx.route?.sentToday,
  });
  if (!planned) {
    return { text: '' };
  }
  const { message, plan } = planned;
  const fallbackDelivery: SendToUserTurnDelivery = {
    source: 'fallback',
    message,
    plan,
    citations: verified.citations,
    dropped: verified.dropped,
  };
  return {
    text: message.text,
    sendToUser: {
      ...fallbackDelivery,
      deliveries: [fallbackDelivery],
      beats: buildDeliveryBeats([fallbackDelivery]),
    },
  };
}
