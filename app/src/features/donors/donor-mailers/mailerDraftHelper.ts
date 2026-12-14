/**
 * Phil drafting and Side Workspace payload builders for audience Mailers.
 * Produces merge-field templates grounded in the selected audience and streams
 * live revisions via Phil with deterministic fallback when offline or abstained.
 */
import { intelligenceApi } from '@api';
import { fetchPhilChatNdjsonStream } from '@api/domains/intelligence/philChatNdjsonStream';
import type { SidePortalLiveDraftPayload } from '../donor-attention/donorSidePortalBridge';
import type { MailerDonor } from './mailerModel';
import { audienceLabelOf, type MailerAudience } from './useMailerData';

const MAILER_TURN_TIMEOUT_MS = 6_000;
const MAILER_STREAM_IDLE_TIMEOUT_MS = 10_000;

export interface GroundedMailerTemplate {
  subject: string;
  body: string;
  citations: string[];
  prompt: string;
}

function formatTotal(amount: number): string {
  return `$${Math.round(amount || 0).toLocaleString('en-US')}`;
}

export function buildGroundedMailerTemplate(
  audience: MailerAudience,
  recipients: MailerDonor[],
): GroundedMailerTemplate {
  const label = audienceLabelOf(audience);
  const count = recipients.length;
  const combinedTotal = recipients.reduce(
    (sum, d) => sum + Math.max(0, Number(d.totalGiven ?? 0)),
    0,
  );

  const citations: string[] = [
    `Selected audience "${label}": ${count} reachable ${count === 1 ? 'donor' : 'donors'} with email on file`,
  ];
  if (combinedTotal > 0) {
    citations.push(
      `Recorded lifetime giving across selected audience: ${formatTotal(combinedTotal)}`,
    );
  }

  const prompt = `Draft a short, warm donor outreach email for our "${label}" audience (${count} reachable donors) using merge fields {{first_name}}, {{lifetime_total}}, and {{last_gift_date}}. Keep the tone personal and grounded strictly in recorded support, with no fabricated program claims.`;

  if (audience.type === 'bucket' && audience.bucket === 'newDonors') {
    return {
      subject: 'Welcome and thank you, {{first_name}}',
      body: [
        'Dear {{first_name}},',
        '',
        'Thank you so much for your gift on {{last_gift_date}}, and welcome to our community. Your support goes straight to the heart of our work, and we wanted to reach out with a personal thank-you and no ask attached.',
        '',
        'With gratitude,',
      ].join('\n'),
      citations,
      prompt,
    };
  }

  if (audience.type === 'bucket' && audience.bucket === 'lapsing') {
    return {
      subject: 'Thinking of you, {{first_name}}',
      body: [
        'Dear {{first_name}},',
        '',
        'We were thinking of you today and wanted to thank you again for your {{lifetime_total}} in support, including {{last_gift_date}}. There is no ask in this message. We simply wanted to reconnect and share our gratitude for having you with us.',
        '',
        'Warmly,',
      ].join('\n'),
      citations,
      prompt,
    };
  }

  if (audience.type === 'bucket' && audience.bucket === 'thankYous') {
    return {
      subject: 'Thank you, {{first_name}}',
      body: [
        'Dear {{first_name}},',
        '',
        'Thank you wholeheartedly for your recent gift on {{last_gift_date}}, bringing your support to {{lifetime_total}}. Your generosity keeps this work steady for the people we serve.',
        '',
        'With gratitude,',
      ].join('\n'),
      citations,
      prompt,
    };
  }

  return {
    subject: 'Thank you for standing with us, {{first_name}}',
    body: [
      'Dear {{first_name}},',
      '',
      'Thank you for your {{lifetime_total}} in recorded support, most recently on {{last_gift_date}}. Every step forward in our work is possible because supporters like you stay connected to the mission.',
      '',
      'With gratitude,',
    ].join('\n'),
    citations,
    prompt,
  };
}

function parseSubjectAndBody(
  rawText: string,
  defaultSubject: string,
): { subject: string; body: string } {
  const lines = rawText.trim().split('\n');
  const first = lines[0]?.trim() ?? '';
  if (/^subject:\s+/i.test(first)) {
    const parsedSubject = first.replace(/^subject:\s+/i, '').trim() || defaultSubject;
    const remaining = lines.slice(1).join('\n').trim();
    return {
      subject: parsedSubject,
      body: remaining || rawText.trim(),
    };
  }
  return { subject: defaultSubject, body: rawText.trim() };
}

function extractTextFromEnvelope(rawEnvelope: unknown): string {
  if (!rawEnvelope || typeof rawEnvelope !== 'object') return '';
  const env = rawEnvelope as { status?: unknown; message?: { text?: unknown } };
  if (env.status !== 'completed') return '';
  return typeof env.message?.text === 'string' ? env.message.text.trim() : '';
}

function withShortTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Mailer draft timed out')), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export async function draftMailerWithPhil(params: {
  nonprofitId?: string;
  audience: MailerAudience;
  recipients: MailerDonor[];
  currentSubject?: string;
  onDelta?: (partialBody: string) => void;
}): Promise<{ subject: string; body: string; citations: string[] }> {
  const { nonprofitId, audience, recipients, currentSubject, onDelta } = params;
  const fallback = buildGroundedMailerTemplate(audience, recipients);
  const effectiveDefaultSubject = (currentSubject || '').trim() || fallback.subject;

  if (!nonprofitId) {
    return {
      subject: effectiveDefaultSubject,
      body: fallback.body,
      citations: fallback.citations,
    };
  }

  let streamed = '';
  try {
    const streamEnv = await fetchPhilChatNdjsonStream(
      {
        nonprofitId,
        prompt: fallback.prompt,
        pageContext: 'donors',
      },
      {
        chunkIdleTimeoutMs: MAILER_STREAM_IDLE_TIMEOUT_MS,
        onModelDelta: (delta) => {
          streamed += delta;
          onDelta?.(streamed);
        },
        onProvisionalDelta: (delta, reset) => {
          const next = reset ? delta : streamed + delta;
          if (!streamed) onDelta?.(next);
        },
      },
    );
    const verifiedText = extractTextFromEnvelope(streamEnv);
    if (verifiedText) {
      const parsed = parseSubjectAndBody(verifiedText, effectiveDefaultSubject);
      return { ...parsed, citations: fallback.citations };
    }
  } catch {
    /* Fall back to text turn or grounded template */
  }

  if (typeof intelligenceApi?.philTextTurn === 'function') {
    try {
      const turn = await withShortTimeout(
        intelligenceApi.philTextTurn({ nonprofitId, prompt: fallback.prompt }),
        MAILER_TURN_TIMEOUT_MS,
      );
      const turnText = extractTextFromEnvelope(turn?.envelope);
      if (turnText) {
        const parsed = parseSubjectAndBody(turnText, effectiveDefaultSubject);
        return { ...parsed, citations: fallback.citations };
      }
    } catch {
      /* Fall back to deterministic grounded template */
    }
  }

  return {
    subject: effectiveDefaultSubject,
    body: fallback.body,
    citations: fallback.citations,
  };
}

export function buildMailerSidePortalPayload(params: {
  audience: MailerAudience;
  recipients: MailerDonor[];
  subject: string;
  body: string;
}): SidePortalLiveDraftPayload {
  const { audience, recipients, subject, body } = params;
  const label = audienceLabelOf(audience);
  const template = buildGroundedMailerTemplate(audience, recipients);
  const slug = label.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  return {
    id: `mailer-${slug}`,
    kind: 'segment_mailer',
    title: `Outreach mailer · ${label}`,
    audienceLabel: label,
    recipients: recipients.map((donor) => ({
      name: (donor.name || '').trim() || 'Friend',
      email: (donor.email || '').trim(),
      ...(donor.id != null ? { donorId: String(donor.id) } : {}),
    })),
    subject: subject.trim() || template.subject,
    initialBody: body,
    fallbackBody: template.body,
    prompt: template.prompt,
    citations: template.citations,
    autoStream: !body.trim(),
  };
}
