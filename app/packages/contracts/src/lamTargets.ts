/**
 * Canonical LAM target allowlists and pure argument validators shared across
 * the web application and Deno Edge functions.
 *
 * Covers modal targets, form_patch targets + args validation, and
 * fetch_context targets + args validation. Zero external dependencies. No any.
 */

/** Closed allowlist for open_modal TaskAction targets. */
export const LAM_OPEN_MODAL_TARGETS = new Set(['program_work_builder', 'domain_intake']);

export function isValidOpenModalTarget(target: string): boolean {
  return LAM_OPEN_MODAL_TARGETS.has(target.trim());
}

/** Closed allowlist for form_patch TaskAction targets. */
export const LAM_FORM_PATCH_TARGETS = new Set(['program_work_builder', 'domain_intake']);

export function isValidFormPatchTarget(target: string): boolean {
  return LAM_FORM_PATCH_TARGETS.has(target.trim());
}

const MAX_PATCH_KEYS = 80;

/** Args shapes per form_patch target; extra keys are rejected for predictable execution. */
export function validateFormPatchArgs(args: Record<string, unknown>): string | null {
  const extra = Object.keys(args).filter((k) => k !== 'patch');
  if (extra.length > 0) {
    return `form_patch only allows args.patch (unexpected: ${extra.join(', ')})`;
  }
  const patch = args.patch;
  if (patch == null) {
    return 'form_patch requires args.patch (object of field updates)';
  }
  if (typeof patch !== 'object' || Array.isArray(patch)) {
    return 'form_patch args.patch must be a non-array object';
  }
  const keys = Object.keys(patch as Record<string, unknown>);
  if (keys.length === 0) {
    return 'form_patch args.patch must contain at least one field';
  }
  if (keys.length > MAX_PATCH_KEYS) {
    return `form_patch args.patch exceeds ${MAX_PATCH_KEYS} keys`;
  }
  return null;
}

/** Closed allowlist for fetch_context TaskAction targets (read-only context slices). */
export const LAM_FETCH_CONTEXT_TARGETS = new Set(['conversation_summary', 'navigation_context']);

export function isValidFetchContextTarget(target: string): boolean {
  return LAM_FETCH_CONTEXT_TARGETS.has(target.trim());
}

const MAX_CONVERSATION_SUMMARY_CHARS = 24_000;

/** Optional args shapes per fetch_context target. */
export function validateFetchContextArgs(
  target: string,
  args: Record<string, unknown>,
): string | null {
  const t = target.trim();
  if (t === 'conversation_summary') {
    const keys = Object.keys(args);
    const bad = keys.filter((k) => k !== 'maxChars');
    if (bad.length > 0) {
      return `fetch_context conversation_summary only allows args.maxChars (unexpected: ${bad.join(', ')})`;
    }
    if (args.maxChars != null) {
      if (typeof args.maxChars !== 'number' || !Number.isFinite(args.maxChars)) {
        return 'fetch_context conversation_summary args.maxChars must be a finite number when set';
      }
      if (args.maxChars < 0 || args.maxChars > MAX_CONVERSATION_SUMMARY_CHARS) {
        return `fetch_context conversation_summary args.maxChars must be in [0, ${MAX_CONVERSATION_SUMMARY_CHARS}]`;
      }
    }
  }
  if (t === 'navigation_context') {
    if (Object.keys(args).length > 0) {
      return 'fetch_context navigation_context accepts no args (empty object only)';
    }
  }
  return null;
}
