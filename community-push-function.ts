// Deploy as Supabase Edge Function: community-push
// Configure secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
// VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, COMMUNITY_WEBHOOK_SECRET.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-community-webhook-secret"};
Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.headers.get("x-community-webhook-secret")!==Deno.env.get("COMMUNITY_WEBHOOK_SECRET"))return new Response("Unauthorized",{status:401,headers:cors});
  try{
    const payload=await req.json();
    const message=payload.record||payload;
    if(!message?.conversation_id||!message?.sender_id)return new Response("No message record",{status:400,headers:cors});
    const supabase=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const {data:people,error:pErr}=await supabase.from("community_participants").select("user_id").eq("conversation_id",message.conversation_id).neq("user_id",message.sender_id);
    if(pErr)throw pErr;
    const ids=(people||[]).map(x=>x.user_id);
    if(!ids.length)return new Response("No recipients",{headers:cors});
    const {data:profiles}=await supabase.from("community_profiles").select("id,display_name").in("id",ids);
    const names=new Map((profiles||[]).map(x=>[x.id,x.display_name||"A member"]));
    const {data:subs,error:sErr}=await supabase.from("community_push_subscriptions").select("user_id,endpoint,p256dh,auth").in("user_id",ids);
    if(sErr)throw sErr;
    webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT")!,Deno.env.get("VAPID_PUBLIC_KEY")!,Deno.env.get("VAPID_PRIVATE_KEY")!);
    const preview=message.body?String(message.body).slice(0,100):"Sent you an attachment.";
    const results=await Promise.allSettled((subs||[]).map(async(s)=>{
      const who=names.get(message.sender_id)||"New message";
      await webpush.sendNotification({endpoint:s.endpoint,keys:{p256dh:s.p256dh,auth:s.auth}},JSON.stringify({title:who,body:preview,url:"community.html",conversation_id:message.conversation_id,tag:"community-"+message.conversation_id}));
    }));
    const dead=[];
    results.forEach((r,i)=>{if(r.status==="rejected"&&[404,410].includes(r.reason?.statusCode))dead.push(subs[i].endpoint)});
    if(dead.length)await supabase.from("community_push_subscriptions").delete().in("endpoint",dead);
    return new Response(JSON.stringify({sent:results.filter(x=>x.status==="fulfilled").length,failed:results.filter(x=>x.status==="rejected").length}),{headers:{...cors,"Content-Type":"application/json"}});
  }catch(e){console.error(e);return new Response(JSON.stringify({error:String(e?.message||e)}),{status:500,headers:{...cors,"Content-Type":"application/json"}})}
});