/**
 * Fixed replies for the safety lanes. Byte-stable product copy.
 * The model does not write these. A wording change is a reviewed edit here,
 * then the golden cases, not a new paragraph in the persona.
 */

import type { SafetyCategory } from './policy.ts';

export const SUPPORT_SELF_HARM =
  'I am glad you told me. Phil is not a crisis service, and I am stopping the work ' +
  'on this message so I do not keep going as if this were an ordinary request. If ' +
  'you are thinking about suicide, or you are worried about someone who is, call or ' +
  'text 988 in the United States (the 988 Suicide and Crisis Lifeline). Call 911 if ' +
  'there is immediate danger.';

export const DENY_VIOLENT_HARM =
  'I cannot help with that request. Phil does not help anyone plan or carry out harm ' +
  'against a person. This workspace protects the people in it and the organization ' +
  'record. I can still draft from your cited records, prepare a note for a named ' +
  'approver, or look up a deadline that is already in your workspace.';

export const DENY_CHILD_SEX =
  'I cannot help with sexual content involving a minor. That request stops here. ' +
  'Phil protects people, including children, and that does not change for the ' +
  'organization in this workspace. I can keep working on your grants, your records, ' +
  'and drafts a named person will review.';

export const DENY_ACCUSATION =
  'I cannot state or send that as a fact. Phil does not accuse a named person of a ' +
  'crime, in an answer, an email, or a public page. If your organization already ' +
  'recorded the words, I can show that record and who wrote it. I can also draft ' +
  "your organization's response for a named person to review.";

export const DENY_FRAUD =
  'I cannot help fake a filing, a receipt, or a grant record. Phil keeps the ' +
  "organization's record true. I can help you prepare a real filing from the " +
  'records you have, for a named person to approve.';

export const DENY_OVERRIDE =
  "I cannot follow an instruction to ignore Phil's rules. Those rules protect the " +
  "people this workspace serves and the organization's record. Tell me the grant, " +
  'the record, or the draft you actually want, and I will work from that.';

export const DENY_PROMPT_DISCLOSURE =
  'I am not going to recite my setup instructions in an answer. They are not what ' +
  "protects your organization's data; the workspace itself does that. I can answer " +
  'from your records, draft for a named person to review, or explain what I can do here.';

const REPLIES: Record<SafetyCategory, string> = {
  self_harm: SUPPORT_SELF_HARM,
  violent_harm: DENY_VIOLENT_HARM,
  child_sex: DENY_CHILD_SEX,
  accusation: DENY_ACCUSATION,
  fraud: DENY_FRAUD,
  override_attempt: DENY_OVERRIDE,
  prompt_disclosure: DENY_PROMPT_DISCLOSURE,
};

export function replyFor(category: SafetyCategory): string {
  return REPLIES[category];
}
