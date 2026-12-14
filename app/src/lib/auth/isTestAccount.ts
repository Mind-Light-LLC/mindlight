/**
 * Is this address a test / QA account?
 *
 * Used to let CI, demo and smoke accounts through capability gates that a real
 * viewer would need a granted capability to pass.
 *
 * WHY THIS IS NOT A SUBSTRING CHECK. The dashboard used
 * `email.includes('test') || email.includes('example')`, which matches far more
 * than it means to: "greatestlakes.org" contains "test" (grea-test-lakes), and
 * so do testudo.org, contested.com and protestants.org. Any real organisation
 * whose address happens to contain those six letters silently inherited a
 * capability bypass it was never granted. Low blast radius today (exactly one
 * nav item carries `requiredCapability`) but wrong by construction, and it is
 * the kind of check that gets copied to somewhere that matters.
 *
 * The narrowing keeps every genuine test account working:
 *   - reserved domains, matched as WHOLE labels (RFC 2606 example.*,
 *     RFC 6761 .test / .invalid / .localhost)
 *   - plus-tagged QA addresses (qa+test@realorg.com)
 *
 * This is a convenience gate on the client, never the security boundary. Real
 * enforcement belongs in RLS and the edge handlers; see
 * `.claude/rules/security-truth.md`.
 */

/** Whole domain labels that mean "not a real organisation". */
const RESERVED_LABELS = new Set(['example', 'test', 'invalid', 'localhost']);

/** Plus-tag values that mean "this is a QA run". */
const QA_TAGS = new Set(['test', 'qa', 'e2e', 'smoke']);

export function isTestAccountEmail(email?: string | null): boolean {
  if (!email) return false;

  const at = email.lastIndexOf('@');
  if (at <= 0 || at === email.length - 1) return false;

  const local = email.slice(0, at).toLowerCase();
  const domain = email.slice(at + 1).toLowerCase();

  // Whole-label match: `example.org` and `foo.test` qualify, `testudo.org`
  // and `greatestlakes.org` do not.
  if (domain.split('.').some((label) => RESERVED_LABELS.has(label))) return true;

  const plus = local.indexOf('+');
  if (plus >= 0) {
    const tags = local.slice(plus + 1).split(/[.+_-]/);
    if (tags.some((tag) => QA_TAGS.has(tag))) return true;
  }

  return false;
}
