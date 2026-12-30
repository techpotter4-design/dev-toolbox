/* Network Lab access: verify once, keep the active pass for this tab, re-check at expiry only. */
(() => {
"use strict";
const CFG={url:"https://xrkqcvhjbpwlimchkodo.supabase.co",key:"sb_publishable_0EA48XrrGnfPE1FhNw4vQ_wquyKdi2",toolId:"3c5990c9-7a3b-45a8-8cfe-1073a94694d8",price:100};
const $=id=>document.getElementById(id),app=$("nlApp"),boot=$("nlBoot"),gate=$("nlGate"),errorLayer=$("nlAccessError");
if(!app||!gate)return;
const CACHE_KEY="dt_network_lab_verified_pass_v2";
let client=null,userId=null,expiresAt=0,expiryTimer=null,checking=false,memoryCache=null;
const hideAll=()=>{boot.hidden=true;gate.hidden=true;errorLayer.hidden=true};
const showError=(heading,message)=>{hideAll();$("nlErrorTitle").textContent=heading;$("nlErrorDetail").textContent=message;errorLayer.hidden=false};
const friendlyError=e=>{
 const m=String(e?.message||"");
 if(/network|fetch|offline|timeout/i.test(m))return "We couldn't reach your wallet service. Check your connection and try again. If you were unlocking, retrying is safe because an active pass is not charged twice."
 if(/jwt|auth|session|token/i.test(m))return "Your sign-in session has expired. Sign in again to continue.";
 return "We couldn’t confirm your Network Lab pass. Please try again. The wallet remains the source of truth."
};
function clearCache(){
 memoryCache=null;
 try{localStorage.removeItem(CACHE_KEY)}catch(_){}
}
function readCache(){
 let v=memoryCache;
 try{v=JSON.parse(localStorage.getItem(CACHE_KEY)||"null")||memoryCache}catch(_){}
 if(v&&v.userId===userId&&v.toolId===CFG.toolId&&Number(v.expiresAt)>Date.now()+1500)return v;
 clearCache();return null;
}
function writeCache(expiry){
 expiresAt=new Date(expiry).getTime();
 if(!Number.isFinite(expiresAt)||expiresAt<=Date.now())throw new Error("The wallet returned an invalid access expiry.");
 memoryCache={userId,toolId:CFG.toolId,expiresAt};
 try{localStorage.setItem(CACHE_KEY,JSON.stringify(memoryCache))}catch(_){}
}
function displayAccess(){
 hideAll();app.hidden=false;
 const expiryText=new Date(expiresAt).toLocaleString([],{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
 const top=$("topExpiry"),side=$("sideExpiry");if(top)top.textContent=expiryText;if(side)side.textContent="Valid until "+expiryText;
 clearTimeout(expiryTimer);
 expiryTimer=window.setTimeout(handleExpiry,Math.max(0,expiresAt-Date.now()+300));
}
function showPaywall(balance){
 hideAll();app.hidden=true;gate.hidden=false;
 $("nlGateTitle").textContent="Unlock Network Lab";
 $("nlGateDetail").textContent="One pass gives you all nine engineering modules for seven days. Your available balance is "+Number(balance||0).toLocaleString()+" coins.";
 const action=$("nlGateAction"),wallet=$("nlGateWallet");
 action.dataset.mode=Number(balance)>=CFG.price?"unlock":"wallet";
 action.disabled=false;action.textContent=Number(balance)>=CFG.price?"Unlock all modules · 100 coins":"Open coin wallet";
 wallet.hidden=Number(balance)>=CFG.price;
}
function handleExpiry(){
 if(!expiresAt||Date.now()<expiresAt)return;
 clearCache();
 expiresAt=0;app.hidden=true;gate.hidden=true;errorLayer.hidden=true;boot.hidden=false;
 verifyServer();
}
async function verifyServer(){
 if(checking)return;checking=true;
 try{
  const {data:rows,error}=await client.rpc("wallet_list_my_active_unlocks");if(error)throw error;
  const active=(Array.isArray(rows)?rows:[]).find(x=>x.tool_id===CFG.toolId&&new Date(x.expires_at).getTime()>Date.now());
  if(active){writeCache(active.expires_at);displayAccess();return}
  clearCache();expiresAt=0;
  const {data:wallet,error:walletError}=await client.rpc("wallet_get_my_balance");if(walletError)throw walletError;
  showPaywall(wallet?.balance_available??0);
 }catch(e){console.error("Network Lab entitlement verification:",e);showError("We couldn't verify your pass",friendlyError(e))}
 finally{checking=false}
}
async function init(){
 if(!window.supabase?.createClient){showError("Wallet service unavailable","The secure wallet library did not load. Check your connection and try again.");return}
 client=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 const {data:sessionData,error:sessionError}=await client.auth.getSession();
 if(sessionError)throw sessionError;
 const session=sessionData?.session;
 if(!session?.user){location.replace("index.html");return}
 userId=session.user.id;
 client.auth.onAuthStateChange((event,nextSession)=>{
  if(event==="SIGNED_OUT"||!nextSession){clearCache();location.replace("index.html")}
 });
 const cached=readCache();
 if(cached){expiresAt=Number(cached.expiresAt);displayAccess();return}
 await verifyServer();
}
$("nlGateAction").addEventListener("click",async()=>{
 const action=$("nlGateAction");
 if(action.dataset.mode==="wallet"){location.href="wallet.html";return}
 action.disabled=true;action.textContent="Confirming your pass…";
 try{
  const {data,error}=await client.rpc("wallet_unlock_tool",{p_tool_id:CFG.toolId});if(error)throw error;
  if(data?.insufficient_coins){showPaywall(data.balance??0);$("nlGateDetail").textContent="You need "+Number(data.required??CFG.price).toLocaleString()+" coins. Your available balance is "+Number(data.balance??0).toLocaleString()+" coins.";return}
  if(!data?.success||!data?.expires_at)throw new Error("The wallet did not confirm your pass.");
  writeCache(data.expires_at);displayAccess();
 }catch(e){console.error("Network Lab unlock:",e);action.disabled=false;action.textContent="Try again";$("nlGateDetail").textContent=friendlyError(e)}
});
$("nlRetry").addEventListener("click",()=>{errorLayer.hidden=true;boot.hidden=false;if(client)verifyServer();else init().catch(e=>showError("We couldn't open Network Lab",friendlyError(e)))});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&expiresAt&&Date.now()>=expiresAt)handleExpiry()});
window.addEventListener("focus",()=>{if(expiresAt&&Date.now()>=expiresAt)handleExpiry()});
window.addEventListener("storage",event=>{
 if(event.key!==CACHE_KEY||!event.newValue||!userId)return;
 try{const shared=JSON.parse(event.newValue);if(shared.userId===userId&&shared.toolId===CFG.toolId&&Number(shared.expiresAt)>Date.now()){expiresAt=Number(shared.expiresAt);memoryCache=shared;displayAccess()}}catch(_){}
});
init().catch(e=>{console.error("Network Lab initialisation:",e);showError("We couldn't open Network Lab",friendlyError(e))});
})();