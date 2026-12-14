import React from 'react';

/**
 * The assistant turn's speaker attribution, for assistive technology only.
 *
 * Until 2026-11-12 this was a visible row above every reply: a gold orb in a
 * gutter, the name "Phil", and a "Thinking · 6s" timer while streaming. The
 * founder removed it. The sheet is already Phil's (its title says so), the orb
 * repeated the one on the composer, and the timer said "thinking" beside the
 * reply's own thinking line and the header's status, so one turn announced it
 * twice. The reply now starts with its working line or its prose.
 *
 * The name stays for screen readers. The orb was always `aria-hidden`, so the
 * visible name was the only thing that told a screen reader who was speaking;
 * dropping it outright would take that attribution away again. `sr-only` is the
 * global utility in src/styles/design-system.css, absolutely positioned, so it
 * adds no row to the turn.
 */
export function PhilAssistantMessageHeader() {
  return <span className="sr-only">Phil</span>;
}
