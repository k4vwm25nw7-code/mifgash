export type InvitePeekRow = {
  kind: 'parent' | 'child';
  student_name: string | null;
  inviter_name: string;
  expires_at: string;
  status: 'open' | 'expired' | 'used';
};

/** Maps peek_family_invite RPC result; null means unknown token (no row). */
export function invitePeekFromRpc(
  data: InvitePeekRow | null,
  error: { message: string } | null,
): InvitePeekRow | null {
  if (error) {
    if (/invite not found/i.test(error.message)) return null;
    throw new Error(error.message);
  }
  return data;
}