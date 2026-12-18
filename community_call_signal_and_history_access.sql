-- Require the paid pass for new outgoing offers and allow either call participant
-- to create the single history row after the offer signal exists.

drop policy if exists "Caller creates community call history" on public.community_call_history;
create policy "Participants create verified community call history"
on public.community_call_history for insert to authenticated
with check (
  (caller_id = (select auth.uid()) or recipient_id = (select auth.uid()))
  and private.is_community_member(conversation_id)
  and exists (
    select 1 from public.community_call_signals s
    where s.call_id = community_call_history.call_id
      and s.conversation_id = community_call_history.conversation_id
      and s.signal_type = 'offer'
      and s.sender_id = community_call_history.caller_id
      and s.recipient_id = community_call_history.recipient_id
  )
);

drop policy if exists "Members send call signals to conversation peers" on public.community_call_signals;
create policy "Members send call signals to conversation peers"
on public.community_call_signals for insert to authenticated
with check (
  sender_id = (select auth.uid())
  and recipient_id <> (select auth.uid())
  and private.is_community_member(conversation_id)
  and exists (
    select 1 from public.community_participants p
    where p.conversation_id = community_call_signals.conversation_id
      and p.user_id = community_call_signals.recipient_id
  )
  and (
    (
      signal_type = 'offer'
      and coalesce((public.wallet_get_community_call_pass()->>'active')::boolean,false)
    )
    or
    (
      signal_type <> 'offer'
      and exists (
        select 1 from public.community_call_signals offer
        where offer.call_id = community_call_signals.call_id
          and offer.conversation_id = community_call_signals.conversation_id
          and offer.signal_type = 'offer'
          and offer.sender_id = community_call_signals.recipient_id
          and offer.recipient_id = community_call_signals.sender_id
      )
    )
  )
);
