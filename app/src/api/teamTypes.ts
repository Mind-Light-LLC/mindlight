/**
 * Row shape for team invitations (nonprofit_invitations / team UI).
 * Kept in a `.ts` module so `export type` from `@api` resolves for app code.
 */
export interface TeamInvitation {
  id: string;
  nonprofit_id: string;
  email: string;
  role?: string;
  status: 'pending' | 'accepted' | 'declined' | 'expired' | 'revoked';
  created_at?: string;
  expires_at?: string;
  proposed_position?: string | null;
}
