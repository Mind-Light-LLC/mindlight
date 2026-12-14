/**
 * Dev-mode installer for the runtime contrast audit.
 *
 * OPT-IN, not always-on, and that is the whole design. An audit that runs on
 * every dev render would print a wall of findings for surfaces nobody is
 * working on, and a warning stream people scroll past is the failure mode
 * `.claude/rules/lint-discipline.md` already documents at length: "a count
 * nobody can act on is the same as no signal at all".
 *
 * Turn it on for the session you are actually auditing:
 *
 *     localStorage.mlContrastAudit = '1'      // sticky
 *     ?contrast-audit                          // one page load
 *
 * It re-runs on DOM mutations, debounced, which is what makes it useful against
 * generative UI: a Phil-composed surface or a view rendered from a descriptor
 * is measured the moment it appears, without anyone having written a test for
 * a component that did not exist.
 *
 * Enforces DR-001 in config/design/design-constitution.json.
 */

import { auditContrast, formatContrastAudit, type ContrastFinding } from './contrastAudit';

const STORAGE_KEY = 'mlContrastAudit';
const QUERY_FLAG = 'contrast-audit';
const DEBOUNCE_MS = 400;

function enabled(): boolean {
  try {
    if (new URLSearchParams(window.location.search).has(QUERY_FLAG)) return true;
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    // A blocked localStorage (private mode, embedded webview) must not break
    // the app for the sake of a dev tool.
    return false;
  }
}

/** Stable identity for a finding, so the same defect is not re-logged each tick. */
function key(f: ContrastFinding): string {
  return `${f.path}|${f.foreground}|${f.background}|${f.sample}`;
}

export function installContrastAudit(root: Element = document.body): () => void {
  if (!enabled()) return () => {};

  const reported = new Set<string>();
  let timer: number | undefined;

  const run = () => {
    const findings = auditContrast(root).filter((f) => !reported.has(key(f)));
    if (!findings.length) return;
    findings.forEach((f) => reported.add(key(f)));
    // `warn` rather than `error`: this is a real defect, and it is also a dev
    // tool that must not look like a crash in a stack trace.
    console.warn(
      `%c[design DR-001]%c ${formatContrastAudit(findings)}`,
      'color:#b8431a;font-weight:700',
      'color:inherit',
    );
    findings.forEach((f) => console.warn(f.element));
  };

  const schedule = () => {
    window.clearTimeout(timer);
    timer = window.setTimeout(run, DEBOUNCE_MS);
  };

  const observer = new MutationObserver(schedule);
  observer.observe(root, { childList: true, subtree: true, attributes: true });
  schedule();

  // eslint-disable-next-line no-console -- the one line telling a developer the
  // tool is on; without it a clean run is indistinguishable from a broken one.
  console.info('[design] contrast audit on. Clear with delete localStorage.mlContrastAudit');

  return () => {
    observer.disconnect();
    window.clearTimeout(timer);
  };
}
