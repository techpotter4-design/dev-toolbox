/* DEVTOOLBOX OAuth login with persistent Supabase sessions */
(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const USER_HOME="/dashboard.html",ADMIN_HOME="/admin.html";
const $=id=>document.getElementById(id);
let sb=null,routing=false;
function client(){
 if(sb)return sb;
 if(!window.supabase?.createClient)throw new Error("Authentication could not load. Check your connection and refresh.");
 sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:"pkce",storage:window.localStorage}});
 return sb;
}
function message(text){$("notice").textContent=text;$("notice").hidden=false;}
function clearMessage(){$("notice").textContent="";$("notice").hidden=true;}
function mode(signin){
 $("signinTab").classList.toggle("active",signin);$("signupTab").classList.toggle("active",!signin);
 $("signinTab").setAttribute("aria-selected",String(signin));$("signupTab").setAttribute("aria-selected",String(!signin));
 $("title").textContent=signin?"Welcome back.":"Start building.";
 $("subtitle").textContent=signin?"Pick up where you left off. Your workspace is waiting.":"Create your DEVTOOLBOX account securely with Google or GitHub.";
 clearMessage();
}
async function destination(user){
 const {data,error}=await client().rpc("payment_is_admin",{p_user_id:user.id});
 if(error)throw new Error("Signed in, but account access could not be verified. "+error.message);
 return data===true?ADMIN_HOME:USER_HOME;
}
async function route(user){
 if(!user||routing)return;routing=true;
 try{const target=await destination(user);if(location.pathname!==target)location.replace(target);}
 catch(e){routing=false;message(e.message||"We could not open your workspace. Please try again.");}
}
async function oauth(provider){
 clearMessage();const buttons=[$("googleBtn"),$("githubBtn")];buttons.forEach(b=>b.disabled=true);
 try{const {error}=await client().auth.signInWithOAuth({provider,options:{redirectTo:new URL("/",location.origin).href}});
 if(error)throw error;
 }catch(e){message(e.message||provider+" sign-in could not start.");buttons.forEach(b=>b.disabled=false);}
}
$("signinTab").addEventListener("click",()=>mode(true));
$("signupTab").addEventListener("click",()=>mode(false));
$("googleBtn").addEventListener("click",()=>oauth("google"));
$("githubBtn").addEventListener("click",()=>oauth("github"));
$("year").textContent=new Date().getFullYear();
(async()=>{
 try{
  const {data:{session},error}=await client().auth.getSession();if(error)throw error;
  if(session?.user){const {data,error:userError}=await client().auth.getUser();if(userError)throw userError;if(data.user)await route(data.user);}
 }catch(e){console.error("Session restore:",e);message(e.message||"Could not restore your saved session. Please sign in again.");}
})();
client().auth.onAuthStateChange((event,session)=>{
 if(session?.user&&["SIGNED_IN","TOKEN_REFRESHED","INITIAL_SESSION"].includes(event))Promise.resolve().then(()=>route(session.user));
 if(event==="SIGNED_OUT")routing=false;
});
if("serviceWorker"in navigator&&location.protocol==="https:")addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(e=>console.warn("Service worker:",e)));
})();