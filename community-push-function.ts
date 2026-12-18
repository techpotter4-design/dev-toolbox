// Supabase Edge Function: community-push
// Deploy with verify_jwt=false because Supabase Database Webhooks call it.
// Protect it with COMMUNITY_WEBHOOK_SECRET in the x-community-webhook-secret header.
// Keep VAPID_PRIVATE_KEY and SUPABASE_SERVICE_ROLE_KEY in Supabase Function Secrets only.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-community-webhook-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' }
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const expectedSecret = Deno.env.get('COMMUNITY_WEBHOOK_SECRET');
  if (!expectedSecret || req.headers.get('x-community-webhook-secret') !== expectedSecret) {
    return json({ error: 'Unauthorized webhook' }, 401);
  }

  try {
    const payload = await req.json();
    const message = payload?.record ?? payload?.data?.record ?? payload;
    if (!message?.id || !message?.conversation_id || !message?.sender_id) {
      return json({ error: 'Webhook payload is missing the inserted message record' }, 400);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const vapidPublic = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivate = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT');
    if (!supabaseUrl || !serviceKey || !vapidPublic || !vapidPrivate || !vapidSubject) {
      console.error('Missing one or more required push secrets.');
      return json({ error: 'Push service is not configured' }, 500);
    }

    const supabase = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    // Re-read the inserted row and conversation from the database. Do not trust
    // title, body, recipient IDs or roles supplied in the webhook request.
    const { data: storedMessage, error: messageError } = await supabase
      .from('community_messages')
      .select('id,conversation_id,sender_id,deleted_at,expires_at')
      .eq('id', message.id)
      .maybeSingle();
    if (messageError) throw messageError;
    if (!storedMessage || storedMessage.deleted_at) return json({ skipped: 'Message no longer exists' });

    const { data: conversation, error: conversationError } = await supabase
      .from('community_conversations')
      .select('id,kind,title,is_public,private_access_until')
      .eq('id', storedMessage.conversation_id)
      .maybeSingle();
    if (conversationError) throw conversationError;
    if (!conversation) return json({ skipped: 'Conversation not found' });
    if (conversation.kind === 'group' && conversation.is_public === false &&
        conversation.private_access_until && new Date(conversation.private_access_until).getTime() <= Date.now()) {
      return json({ skipped: 'Private group access has expired' });
    }

    const { data: participants, error: participantsError } = await supabase
      .from('community_participants')
      .select('user_id,role')
      .eq('conversation_id', conversation.id);
    if (participantsError) throw participantsError;

    // Direct-message recipients are the other participant(s). For group messages,
    // only the owner and admins receive phone alerts; ordinary members do not.
    const recipients = (participants || []).filter((person) => {
      if (person.user_id === storedMessage.sender_id) return false;
      if (conversation.kind === 'group') return ['owner', 'admin'].includes(person.role);
      return true;
    }).map((person) => person.user_id);
    if (!recipients.length) return json({ sent: 0, skipped: 'No eligible recipients' });

    const { data: subscriptions, error: subscriptionsError } = await supabase
      .from('community_push_subscriptions')
      .select('user_id,endpoint,p256dh,auth')
      .in('user_id', recipients);
    if (subscriptionsError) throw subscriptionsError;
    if (!subscriptions?.length) return json({ sent: 0, skipped: 'No subscribed devices' });

    const { data: sender } = await supabase
      .from('community_profiles')
      .select('display_name,username')
      .eq('id', storedMessage.sender_id)
      .maybeSingle();
    const senderName = sender?.display_name || sender?.username || 'A member';
    const isGroup = conversation.kind === 'group';
    const title = isGroup ? (conversation.title || 'Your group') : senderName;
    // Deliberately no message preview: lock-screen notifications should not leak
    // private message contents. The conversation opens only after app authentication.
    const body = isGroup ? 'A member posted a new group message.' : 'You have a new message.';
    const targetUrl = `/community.html?conversation=${encodeURIComponent(conversation.id)}`;

    webpush.setVapidDetails(vapidSubject, vapidPublic, vapidPrivate);
    const outcomes = await Promise.allSettled(subscriptions.map((subscription) =>
      webpush.sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth }
      }, JSON.stringify({
        title,
        body,
        url: targetUrl,
        conversation_id: conversation.id,
        tag: `community-${conversation.id}`
      }))
    ));

    const expiredEndpoints: string[] = [];
    let sent = 0;
    let failed = 0;
    outcomes.forEach((outcome, index) => {
      if (outcome.status === 'fulfilled') sent += 1;
      else {
        failed += 1;
        const statusCode = (outcome.reason as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) expiredEndpoints.push(subscriptions[index].endpoint);
        console.error('Push delivery failed:', statusCode || 'unknown');
      }
    });

    if (expiredEndpoints.length) {
      const { error } = await supabase.from('community_push_subscriptions').delete().in('endpoint', expiredEndpoints);
      if (error) console.error('Could not clean expired subscriptions:', error.message);
    }

    return json({ sent, failed, expiredSubscriptionsRemoved: expiredEndpoints.length });
  } catch (error) {
    console.error('community-push error:', error);
    return json({ error: 'Push delivery failed. Check Edge Function logs.' }, 500);
  }
});
