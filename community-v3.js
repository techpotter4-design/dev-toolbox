/* DevToolbox Community v3 enhancements.
   Load AFTER community-v2.js and Supabase JS. Existing wallet and chat data are not rewritten. */
(()=>{"use strict";
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)];
const supabase=window.supabase;
if(!supabase?.createClient)return;
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const db=window.__DEVTOOLBOX_COMMUNITY_DB__||supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
let me=null,longPressTimer=null;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const toast=s=>{const el=$("#toast");if(el){el.textContent=s;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2400)}else alert(s)};
async function boot(){const {data,error}=await db.auth.getUser();if(error||!data.user)return;me=data.user.id;installLongPress();installNavigation();hideMessagePreviewsFromBell();await paintPremiumBadges();}
function installNavigation(){
 const nav=$("#bottomNav");if(!nav||nav.dataset.c3==="1")return;nav.dataset.c3="1";
 const extra=document.createElement("div");extra.className="c3-nav-extra";extra.innerHTML='<a href="terms.html">Terms</a><a href="referrals.html">Referrals</a><a href="share-coins.html">Share coins</a>';
 nav.insertAdjacentElement("afterend",extra);
}
function hideMessagePreviewsFromBell(){
 const b=$("#notificationsButton");if(!b||b.dataset.c3==="1")return;b.dataset.c3="1";
 // The bell only opens the notification screen. Message bodies remain in the chat inbox.
 b.addEventListener("click",e=>{e.preventDefault();e.stopImmediatePropagation();const screen=$("#screen-notifications");if(screen){$$(".screen").forEach(x=>x.classList.remove("active"));screen.classList.add("active");}},{capture:true});
}
function installLongPress(){
 const list=$("#conversationList");if(!list||list.dataset.c3==="1")return;list.dataset.c3="1";
 const open=(id)=>showMemberActions(id);
 list.addEventListener("pointerdown",e=>{const row=e.target.closest("[data-open-chat]");if(!row)return;const id=row.dataset.openChat;longPressTimer=setTimeout(()=>{row.dataset.c3Long="1";open(id)},550)});
 ["pointerup","pointercancel","pointerleave"].forEach(ev=>list.addEventListener(ev,()=>clearTimeout(longPressTimer)));
 list.addEventListener("click",async e=>{const row=e.target.closest("[data-open-chat]");if(row?.dataset.c3Long==="1"){e.preventDefault();e.stopImmediatePropagation();delete row.dataset.c3Long;}},true);
}
function actionSheet(title,items){
 let wrap=$("#c3ActionSheet");if(!wrap){wrap=document.createElement("div");wrap.id="c3ActionSheet";wrap.className="c3-action-sheet";wrap.hidden=true;wrap.innerHTML='<section class="c3-action-card"><h3></h3><div class="c3-action-items"></div><button data-c3-close>Cancel</button></section>';document.body.append(wrap);wrap.addEventListener("click",e=>{if(e.target===wrap||e.target.closest("[data-c3-close]"))wrap.hidden=true;});}
 wrap.querySelector("h3").textContent=title;const box=wrap.querySelector(".c3-action-items");box.innerHTML="";
 items.forEach(item=>{const b=document.createElement("button");b.textContent=item.label;if(item.danger)b.className="danger";b.onclick=async()=>{wrap.hidden=true;await item.run()};box.append(b)});wrap.hidden=false;
}
async function showMemberActions(conversationId){
 const {data:parts,error}=await db.from("community_participants").select("user_id").eq("conversation_id",conversationId);
 if(error)return toast(error.message);
 const other=(parts||[]).find(p=>p.user_id!==me)?.user_id;if(!other)return toast("Group conversations cannot be blocked from this menu.");
 actionSheet("Conversation options",[
  {label:"Delete conversation from my inbox",danger:true,run:async()=>{const r=await db.from("community_participants").delete().eq("conversation_id",conversationId).eq("user_id",me);if(r.error)throw r.error;document.querySelector(`[data-open-chat="${CSS.escape(conversationId)}"]`)?.remove();toast("Conversation removed from your inbox.")}},
  {label:"Block this member",danger:true,run:async()=>{const r=await db.from("community_chat_blocks").upsert({blocker_id:me,blocked_user_id:other});if(r.error)throw r.error;toast("Member blocked.")}}
 ]);
}
async function paintPremiumBadges(){
 // The badge is read from a server-maintained entitlement table, never inferred from a client-side balance.
 const {data,error}=await db.from("community_premium_badges").select("user_id,badge_code").limit(500);
 if(error)return;
 const ids=new Set((data||[]).map(x=>x.user_id));
 $$("[data-member-id]").forEach(card=>{const id=card.dataset.memberId;if(ids.has(id)&&!card.querySelector(".c3-premium")){const name=card.querySelector("b");if(name)name.insertAdjacentHTML("beforeend",' <span class="c3-premium" title="Verified DevToolbox premium member">PREMIUM</span>')}});
}
document.addEventListener("DOMContentLoaded",boot);
})();
