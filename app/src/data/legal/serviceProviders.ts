/**
 * The companies Mind Light sends personal data to, and why. One list for the
 * public pages that name them: the Trust page table renders it, and
 * `serviceProviders.test.ts` holds each name to a file that calls the company
 * and checks the AI Governance page against it. The Privacy Policy's Section 5
 * states the same set in its own words.
 *
 * RULE. A company is on this list because the code sends it data, not because
 * Mind Light has an account with it. Add one in the same change that wires it
 * up; take one off in the same change that stops calling it.
 *
 * Checked against the code on `release` (2026-11-23):
 *   - Amazon Web Services hosts the site (`infra/aws/lib/hostingStack.ts`), the
 *     iMessage gateway, and runs Mind Light's entire sovereign open-source AI
 *     pipeline inside Mind Light's own account (`phil-31b-gemma4-vllm-endpoint`
 *     running Google's open Gemma 4 31B plus Mind Light's LoRA adapters for chat,
 *     onboarding, JSON extraction, document/image vision, voice-memo transcription,
 *     and hourly answer quality scoring, alongside `phil-bge-m3-embed-endpoint`
 *     running open-source `BAAI/bge-m3` 1024-dim embeddings).
 *   - Anthropic, OpenRouter, Exa, Together AI, xAI, and Voyage AI are retired
 *     from active runtime paths (`MINDLIGHT_SOVEREIGN_AI_ONLY` fails closed before
 *     opening a socket to any non-AWS AI subprocessor).
 *   - Google receives only address autocomplete queries (`src/components/ui/google-places-input/helpers.ts`).
 *   - Resend sends sign-in email (`send-auth-email`, DNS in `dnsRecords.ts`).
 *   - Photon relays iMessage (`infra/aws/lambda/imessageGateway/photon.mjs`).
 */
export interface ServiceProvider {
  /** The company, as a reader would search for it. */
  name: string;
  /** What it does for Mind Light, in plain words. */
  purpose: string;
}

export const SERVICE_PROVIDERS: readonly ServiceProvider[] = [
  { name: 'Supabase', purpose: 'Database, authentication, file storage, and server functions' },
  {
    name: 'Amazon Web Services',
    purpose:
      "Website and application hosting, and all open-source AI models behind Phil's chat, document reading, voice-memo transcription, search embeddings, and quality scoring, hosted in Mind Light's own account",
  },
  {
    name: 'Google',
    purpose: 'Address suggestions as you type a place',
  },
  { name: 'Resend', purpose: 'Sign-in and account email' },
  { name: 'Twilio', purpose: 'Text messages and phone verification codes' },
  { name: 'Photon', purpose: 'Relaying your messages when you text Phil over iMessage' },
  { name: 'Stripe', purpose: 'Payment and donation processing' },
  {
    name: 'Plaid',
    purpose: 'Bank connection and transaction data, when a nonprofit links a bank account',
  },
  {
    name: 'Intuit (QuickBooks)',
    purpose: 'Accounting data sync, when a nonprofit connects QuickBooks',
  },
  { name: 'PostHog', purpose: 'Product analytics, only after you allow analytics cookies' },
  { name: 'Sentry', purpose: 'Error reporting' },
  { name: 'Mapbox', purpose: 'Maps and address lookup' },
];
