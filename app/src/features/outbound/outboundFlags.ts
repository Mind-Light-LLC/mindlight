/**
 * Gates outbound-approval UI visibility only. NEVER an authorization input:
 * reads are bounded by RLS, and client-side writes do not exist at all (the
 * browser roles hold no write grant on public.outbound_messages).
 *
 * Default ON since 2026-09-14: the coordination loop's step 5 is a named
 * human approving on this surface (docs/product/COORDINATION_LOOP.md), and a
 * surface nobody can see cannot be the loop's proof. Only the literal '0'
 * hides it. Hiding it changes nothing about who may send: every transition is
 * re-authorized inside the outbound-approval Edge function.
 */
export function isOutboundApprovalEnabled(): boolean {
  return import.meta.env.VITE_OUTBOUND_APPROVAL !== '0';
}
