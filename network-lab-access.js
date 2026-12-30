/* DEV TOOLBOX Network Lab — entitlement and startup controller.
   Access is granted only by the Supabase wallet RPC. Browser storage is a UX cache, never authority. */
(() => {
"use strict";
const CFG={url:"https://xrkqcvhjbpwlimchkodo.supabase.co",key:"sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2",toolId:"3c5990c9-7a3b-45a8-8cfe-1073a94694d8",price:100};
const $=id=>document.getElementById(id);
const boot=$("nlBoot"),app=$("nlApp"),gate=$("nlGate"),errorBox=$("nlAccessError");
if(!boot||!app||!gate||!errorBox)return;
const KEY="dt_network_lab_pass_v3";
let supabase=null,userId=null,expiry=0,checking=false,expiryTimer=0,cache=null,failedStage="startup";
const hide=()=>{boot.hidden=true;app.hidden=true;gate.hidden=true;errorBox.hidden=true};
function state(which){hide();({boot,app,gate,error:errorBox}[which]).hidden=false}
function error(title,detail){$("nlErrorTitle").textContent=title;$("nlErrorDetail").textContent=detail;state("error")}
function friendly(e){
 const m=String(e?.message||e||"");
 if(/fetch|network|offline|timeout|load/i.test(m))return "We couldn't reach the wallet service. Check your connection and try again.";
 if(/jwt|token|session|auth/i.test(m))return "Your sign-in session could not be validated. Sign in again, then reopen Network Lab.";
 return "The access service returned an error. Use the diagnostic details below when reporting this issue.";
}
function diagnostic(e){
 const code=e?.code?String(e.code):"No error code";
 const message=e?.message?String(e.message):String(e||"Unknown error");
 const hint=e?.hint?String(e.hint).slice(0,180):"";
 return `Stage: ${failedStage} · Code: ${code} · ${message.slice(0,260)}${hint?" · Hint: "+hint:""}`;
}
function readPass(){
 let v=cache;try{v=JSON.parse(localStorage.getItem(KEY)||"null")||cache}catch(_){}
 if(v&&v.userId===userId&&v.toolId===CFG.toolId&&Number(v.expiry)>Date.now()+2000)return v;
 clearPass();return null;
}
function clearPass(){cache=null;try{localStorage.removeItem(KEY)}catch(_){}}
function storePass(value){
 const stamp=new Date(value).getTime();
 if(!Number.isFinite(stamp)||stamp<=Date.now())throw Error("The wallet returned an invalid access expiry.");
 expiry=stamp;cache={userId,toolId:CFG.toolId,expiry};
 try{localStorage.setItem(KEY,JSON.stringify(cache))}catch(_){}
}
function showWorkspace(){
 state("app");
 const readable=new Date(expiry).toLocaleString([],{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
 const top=$("topExpiry"),side=$("sideExpiry");
 if(top)top.textContent=readable;if(side)side.textContent="Valid until "+readable;
 clearTimeout(expiryTimer);
 expiryTimer=setTimeout(onExpiry,Math.max(0,expiry-Date.now()+250));
}
function showPaywall(balance=0){
 $("nlGateTitle").textContent="Unlock Network Lab";
 $("nlGateDetail").textContent=`One pass opens all nine engineering modules for seven days. Available balance: ${Number(balance||0).toLocaleString()} coins.`;
 const action=$("nlGateAction"),wallet=$("nlGateWallet");
 action.dataset.mode=Number(balance)>=CFG.price?"unlock":"wallet";
 action.disabled=false;action.textContent=Number(balance)>=CFG.price?"Unlock all modules · 100 coins":"Open coin wallet";
 wallet.hidden=Number(balance)>=CFG.price;state("gate");
}
function loadSdk(){
 if(window.supabase?.createClient)return Promise.resolve();
 return new Promise((resolve,reject)=>{
  const urls=["https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2","https://unpkg.com/@supabase/supabase-js@2"];
  let index=0,settled=false;
  const next=()=>{
   if(window.supabase?.createClient){settled=true;resolve();return}
   if(index>=urls.length){if(!settled){settled=true;reject(Error("Supabase library could not load."))}return}
   const script=document.createElement("script");script.src=urls[index++];script.async=true;
   const timer=setTimeout(()=>{script.remove();next()},7000);
   script.onload=()=>{clearTimeout(timer);if(window.supabase?.createClient){settled=true;resolve()}else next()};
   script.onerror=()=>{clearTimeout(timer);script.remove();next()};
   document.head.appendChild(script);
  };next();
 });
}
async function verify(){
 if(checking||!supabase)return;checking=true;
 try{
  failedStage="checking existing Network Lab pass";
  const {data,error:rpcError}=await supabase.rpc("wallet_list_my_active_unlocks");
  if(rpcError)throw rpcError;
  const active=(Array.isArray(data)?data:[]).find(x=>x.tool_id===CFG.toolId&&new Date(x.expires_at).getTime()>Date.now());
  if(active){storePass(active.expires_at);showWorkspace();return}
  clearPass();expiry=0;
  failedStage="reading wallet balance";
  const {data:wallet,error:balanceError}=await supabase.rpc("wallet_get_my_balance");
  if(balanceError)throw balanceError;
  showPaywall(wallet?.balance_available??0);
 }catch(e){console.error("[Network Lab] access verification failed",failedStage,e);error("Access check unavailable",friendly(e));$("nlErrorDetail").textContent+=`\n\nDiagnostic: ${diagnostic(e)}`}
 finally{checking=false}
}
async function onExpiry(){
 if(Date.now()<expiry)return;
 clearPass();expiry=0;state("boot");await verify();
}
async function start(){
 try{
  failedStage="loading Supabase client";
  await loadSdk();
  failedStage="restoring sign-in session";
  supabase=window.supabase.createClient(CFG.url,CFG.key,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:"pkce"}});
  const {data,error:authError}=await supabase.auth.getSession();if(authError)throw authError;
  if(!data?.session?.user){location.replace("index.html");return}
  failedStage="validating signed-in user";
  const {data:verified,error:userError}=await supabase.auth.getUser();if(userError)throw userError;
  if(!verified?.user){location.replace("index.html");return}
  userId=verified.user.id;
  supabase.auth.onAuthStateChange((event,session)=>{
   if(event==="SIGNED_OUT"||!session){clearPass();location.replace("index.html")}
  });
  const cached=readPass();
  if(cached){expiry=Number(cached.expiry);showWorkspace();return}
  await verify();
 }catch(e){console.error("[Network Lab] startup failed",e);error("Network Lab couldn't open",friendly(e))}
}
$("nlGateAction")?.addEventListener("click",async()=>{
 const button=$("nlGateAction");
 if(button.dataset.mode==="wallet"){location.href="wallet.html";return}
 button.disabled=true;button.textContent="Confirming access…";
 try{
  failedStage="unlocking Network Lab";
  const {data,error:rpcError}=await supabase.rpc("wallet_unlock_tool",{p_tool_id:CFG.toolId});
  if(rpcError)throw rpcError;
  if(data?.insufficient_coins){showPaywall(data.balance??0);$("nlGateDetail").textContent=`You need ${Number(data.required??CFG.price).toLocaleString()} coins. Your balance is ${Number(data.balance??0).toLocaleString()} coins.`;return}
  if(!data?.success||!data?.expires_at)throw Error("The wallet did not confirm the unlock.");
  storePass(data.expires_at);showWorkspace();
 }catch(e){console.error("[Network Lab] unlock failed",failedStage,e);button.disabled=false;button.textContent="Try again";$("nlGateDetail").textContent=friendly(e)+" "+diagnostic(e)}
});
$("nlRetry")?.addEventListener("click",()=>{state("boot");if(supabase)verify();else start()});
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"&&expiry&&Date.now()>=expiry)onExpiry()});
window.addEventListener("focus",()=>{if(expiry&&Date.now()>=expiry)onExpiry()});
window.addEventListener("storage",e=>{
 if(e.key!==KEY||!e.newValue||!userId)return;
 try{const v=JSON.parse(e.newValue);if(v.userId===userId&&v.toolId===CFG.toolId&&Number(v.expiry)>Date.now()){cache=v;expiry=Number(v.expiry);showWorkspace()}}catch(_){}
});
const startupTimer=setTimeout(()=>{if(!boot.hidden)error("Still having trouble opening Network Lab","The access service is taking longer than expected. Check your connection and tap Try again.")},18000);
start().finally(()=>clearTimeout(startupTimer));
})();
