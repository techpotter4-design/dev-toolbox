-- Chat V3: additive performance indexes only.
-- No dashboard, group, wallet, profile, or existing policy changes.
create index if not exists community_messages_conversation_created_v3_idx on public.community_messages(conversation_id,created_at);
create index if not exists community_attachments_message_v3_idx on public.community_attachments(message_id);
create index if not exists community_participants_user_conversation_v3_idx on public.community_participants(user_id,conversation_id);
create index if not exists community_message_reads_message_user_v3_idx on public.community_message_reads(message_id,user_id);
create index if not exists community_message_marks_user_message_v3_idx on public.community_message_marks(user_id,message_id);
-- Chat V3 intentionally does not query or display message reactions.
