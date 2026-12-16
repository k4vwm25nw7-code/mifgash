-- Supabase grants execute on new public functions to anon explicitly, so
-- revoke from public (0065) left anon able to call the block helpers.
-- They refuse to act without auth.uid(), but anon should not be able to call them.

revoke all on function public.block_relation(uuid) from public, anon;
revoke all on function public.users_who_blocked_me() from public, anon;
revoke all on function public.hidden_review_ids(uuid) from public, anon;
revoke all on function public.block_review_author(uuid) from public, anon;
revoke all on function public.block_booking_counterparty(uuid) from public, anon;

grant execute on function public.block_relation(uuid) to authenticated;
grant execute on function public.users_who_blocked_me() to authenticated;
grant execute on function public.hidden_review_ids(uuid) to authenticated;
grant execute on function public.block_review_author(uuid) to authenticated;
grant execute on function public.block_booking_counterparty(uuid) to authenticated;
