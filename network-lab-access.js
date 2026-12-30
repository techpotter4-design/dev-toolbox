/* DEV TOOLBOX Network Lab entitlement: wallet RPC remains authoritative. */
(() => {
"use strict";
const CFG={url:"https://xrkqcvhjbpwlimchkodo.supabase.co",key:"sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2",toolId:"3c5990c9-7a3b-45a8-8cfe-1073a94694d8",price:100};
const app=document.getElementById("nlApp"),gate=document.getElementById("nlGate");if(!app||!gate)return;
const $=id=>document.getElementById(id),title=$("nlGateTitle"),detail=$("nlGateDetail"),action=$("nlGateAction"),wallet=$("nlGateWallet");
let client,checking=false,hasAccess=false;
const say=(h,d)=>{title.textContent=h;detail.textContent=d};
const friendly=e=>{const m=String(e?.message||"");if(/network|fetch|offline/i.test(m))return "We couldn't connect securely. Check your internet connection; your coins have not been changed.";if(/auth|session|token/i.test(m))return "Your sign-in session needs attention. Please sign in again.";return "We couldn't complete that request. Please try again in a moment."};
async function check(){
 if(checking)return hasAccess;checking=true;action.disabled=true;action.textContent="Checking access…";wallet.hidden=true;
 try{
  const {data:rows,error}=await client.rpc("wallet_list_my_active_unlocks");if(error)throw error;
  const item=(Array.isArray(rows)?rows:[]).find(x=>x.tool_id===CFG.toolId&&new Date(x.expires_at).getTime()>Date.now());
  if(item){hasAccess=true;gate.hidden=true;app.hidden=false;const expiry=$("nlExpiry");if(expiry)expiry.textContent=`ACTIVE UNTIL ${new Date(item.expires_at).toLocaleDateString()}`;return true}
  hasAccess=false;app.hidden=true;gate.hidden=false;
  const {data:bal,error:be}=await client.rpc("wallet_get_my_balance");if(be)throw be;
  const available=Number(bal?.balance_available??0);say("Unlock Network Lab",`One pass opens every Network Lab activity for seven days. Your available balance is ${available.toLocaleString()} coins.`);
  action.dataset.mode=available>=CFG.price?"unlock":"wallet";action.disabled=false;action.textContent=available>=CFG.price?"Unlock for 100 coins · 7 days":"Open coin wallet";wallet.hidden=available>=CFG.price;return false;
 }catch(e){hasAccess=false;app.hidden=true;gate.hidden=false;say("We couldn't verify your access",friendly(e));action.disabled=true;action.textContent="Access check unavailable";return false}
 finally{checking=false}
}
async function init(){
 if(!window.supabase?.createClient){say("Access service unavailable","The secure sign-in service could not load. Check your connection and try again.");return}
 client=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 const {data,error}=await client.auth.getUser();if(error||!data?.user){location.replace("index.html");return}
 client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session)location.replace("index.html")});
 action.addEventListener("click",async()=>{
  if(action.dataset.mode==="wallet"){location.href="wallet.html";return}
  action.disabled=true;action.textContent="Confirming your pass…";
  try{const {data,error}=await client.rpc("wallet_unlock_tool",{p_tool_id:CFG.toolId});if(error)throw error;
   if(data?.insufficient_coins){say("Your balance is a little short",`You need ${Number(data.required??CFG.price)} coins. Your current balance is ${Number(data.balance??0)} coins.`);action.dataset.mode="wallet";action.disabled=false;action.textContent="Open coin wallet";wallet.hidden=false;return}
   if(!data?.success)throw new Error("The wallet did not confirm the unlock.");say("Your pass is active","Your seven-day Network Lab access is ready.");await check();
  }catch(e){say("We couldn't unlock Network Lab",friendly(e));action.disabled=false;action.dataset.mode="unlock";action.textContent="Try again"}
 });
 await check();
 const refresh=()=>{if(document.visibilityState==="visible"&&navigator.onLine)check()};
 window.setInterval(refresh,60000);document.addEventListener("visibilitychange",refresh);window.addEventListener("online",refresh);
}
init().catch(e=>{console.error("Network Lab access initialisation:",e);say("Something went wrong","We couldn't finish checking your access. Please try again.");action.disabled=true});
})();