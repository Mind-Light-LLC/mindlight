/**
 * Text messaging program terms, rendered at /sms by `LegalPage`.
 *
 * WHY THIS PAGE EXISTS. US carriers approve an A2P 10DLC campaign (or a
 * toll-free number) only when the brand can show, at a public URL, the call to
 * action a person sees BEFORE they opt in. Twilio's review asked for exactly
 * that on 2026-09-27: "a publicly reachable link to where the opt-in call to
 * action is displayed". Until this page, nothing public told anyone to text the
 * number; consent lived in the field-worker enrollment checkbox a teammate
 * ticks on the worker's behalf, which carriers do not accept as the consumer's
 * own opt-in. This page is the consumer's own opt-in.
 *
 * The disclosures below are the set reviewers check, in this order: program
 * name, how to opt in (the keyword and the number), what you receive, message
 * frequency, "message and data rates may apply", STOP to cancel, HELP for help,
 * a link to the privacy policy and a link to the terms, and the sentence that
 * no mobile information is shared with third parties for marketing. Removing
 * any one of them is a campaign rejection (Twilio error 30909).
 *
 * TENSE. Every claim here is checked against `supabase/functions/sms-gateway`:
 *   - STOP / START are honoured by `lib/consentKeywords.ts` before anything
 *     else runs, and the confirmation copy below matches its replies.
 *   - A first message from an unknown phone reaches `phil`, which answers
 *     that it does not recognise the number (`lib/channelTurn.ts`) and sends
 *     nothing further. Nothing proactive is ever sent to a phone that has not
 *     texted first or been enrolled with consent recorded.
 *   - HELP is not a keyword the gateway short-circuits; it reaches Phil, who
 *     answers. The email address is the guaranteed help path. A carrier
 *     standard HELP reply is the remainder of ledger item T040.
 *
 * THE NUMBER. `SMS_PROGRAM_NUMBER` is the display form of the shared platform
 * number (`TWILIO_PHONE_NUMBER` in production), supplied by Dishant on
 * 2026-09-27. A phone number is not a secret: it is the thing the page exists
 * to publish. If it is ever emptied, the page falls back to naming the number
 * the way a person receives it from their organization.
 */

/** Display form of the platform texting number, e.g. "+1 (415) 555-0100". */
export const SMS_PROGRAM_NUMBER = '+1 (415) 340-8860';

const NUMBER_PHRASE =
  SMS_PROGRAM_NUMBER.length > 0
    ? SMS_PROGRAM_NUMBER
    : 'the Mind Light number your organization shares with you';

export const SMS_PROGRAM_TERMS = `
# Text Messages

Mind Light exchanges text messages with nonprofit staff and field workers so they can reach Phil, the workspace assistant, from a phone. This page is the program's terms. It says how you opt in, what you will receive, how to stop, and what we do with your number.

---

## 1. Who this is for

Text messaging is for people who belong to a nonprofit's Mind Light workspace or have verified their mobile number with Mind Light: staff who verify their phone number in Settings or at [mindlight.studio/verify-phone](/verify-phone), and field workers a program lead has enrolled by name and phone number. Mind Light does not text donors, members of the public, or anyone who has not opted in.

---

## 2. How you opt in

You opt in by texting us first.

- Text **START** to ${NUMBER_PHRASE}.
- Any first message you send to that number is also an opt-in, because you started the conversation.
- We reply once to confirm. If your phone is not yet linked to a workspace, we tell you so and send nothing further.

Where you will see this: your organization's administrator shares the number with you when they add you to a program or ask you to verify your phone, and this page is linked from the footer of every Mind Light page. Nobody is texted before they have texted us or been enrolled with their consent recorded.

---

## 3. What you will receive

- Answers to the questions you text Phil about your workspace.
- Prompts and confirmations for a program you are enrolled in, such as a stock count or a check-in.
- A confirmation when you opt in or opt out.

**Message frequency varies.** Most messages are replies to something you sent. The same terms apply if you message Phil on WhatsApp, or over Apple iMessage after completing one-time phone verification at [mindlight.studio/verify-phone](/verify-phone).

---

## 4. Cost

**Message and data rates may apply.** Mind Light does not charge for text messages. Your carrier's plan does what it always does.

---

## 5. How to stop

**Reply STOP to cancel.** You will receive one confirmation and then nothing further. Reply START to opt back in at any time.

---

## 6. Help

**Reply HELP for help**, or email hello@mindlight.studio. Your organization's administrator can also remove your number from a program at any time.

---

## 7. Your number and your privacy

We use your phone number to deliver these messages, to know which workspace you belong to, and to record your opt-in and opt-out. We do not sell it. **No mobile information will be shared with third parties or affiliates for marketing or promotional purposes.** Text messaging opt-in data and consent are never shared with anyone. Twilio delivers SMS messages and verification codes on our behalf, and Photon routes verified Apple iMessage threads with Phil; neither provider may use your number for its own purposes.

The full picture is in our [Privacy Policy](/privacy-policy). Use of Mind Light is governed by our [Terms of Service](/terms).

---

## 8. Carriers

Carriers are not liable for delayed or undelivered messages.

---

## 9. Contact us

Write to hello@mindlight.studio with any question about text messages.

Mind Light, PBC
mindlight.studio
`;
