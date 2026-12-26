/* DEVTOOLBOX passwordless email OTP + Google/GitHub OAuth */
(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const USER_HOME="/dashboard.html",ADMIN_HOME="/admin.html";
const $=id=>document.getElementById(id);
let sb=null,routing=false,otpSent=false,installPrompt=null;
function client(){
 if(sb)return sb;
 if(!window.supabase?.createClient)throw new Error("Authentication could not load. Check your connection and refresh.");
 sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:"pkce",storage:window.localStorage}});
 return sb;
}
function message(text){$("notice").textContent=text;$("notice").hidden=false;}
function clearMessage(){$("notice").textContent="";$("notice").hidden=true;}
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
function showEmail(){
 clearMessage();$("authOptions").hidden=true;$("emailForm").hidden=false;$("emailInput").focus();
}
function hideEmail(){
 clearMessage();$("emailForm").hidden=true;$("authOptions").hidden=false;otpSent=false;
 $("otpArea").hidden=true;$("emailSubmit").innerHTML='Send verification code <span>→</span>';
 $("emailInput").value="";$("otpInput").value="";
}
async function sendCode(email){
 const {error}=await client().auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:location.origin+"/"}});
 if(error)throw error;
 otpSent=true;$("otpArea").hidden=false;$("emailInput").readOnly=true;
 $("emailSubmit").innerHTML='Verify and sign in <span>→</span>';
 $("otpInput").focus();message("A six-digit sign-in code has been sent to "+email+".");
}
async function verifyCode(email,token){
 const {data,error}=await client().auth.verifyOtp({email,token,type:"email"});
 if(error)throw error;
 if(data?.user)await route(data.user);
}
$("emailBtn").addEventListener("click",showEmail);
$("emailBack").addEventListener("click",hideEmail);
$("googleBtn").addEventListener("click",()=>oauth("google"));
$("githubBtn").addEventListener("click",()=>oauth("github"));
$("emailForm").addEventListener("submit",async e=>{
 e.preventDefault();clearMessage();
 const email=$("emailInput").value.trim();
 try{
  if(!otpSent){
   if(!$("emailInput").checkValidity())throw new Error("Enter a valid email address.");
   $("emailSubmit").disabled=true;await sendCode(email);
  }else{
   const token=$("otpInput").value.trim();
   if(!/^\d{6}$/.test(token))throw new Error("Enter the six-digit code from your email.");
   $("emailSubmit").disabled=true;await verifyCode(email,token);
  }
 }catch(err){message(err.message||"Email sign-in failed.");}
 finally{$("emailSubmit").disabled=false;}
});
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
window.addEventListener("beforeinstallprompt",e=>{
 e.preventDefault();installPrompt=e;$("installBtn").hidden=false;
});
$("installBtn").addEventListener("click",async()=>{
 if(!installPrompt){$("installHint")?.removeAttribute("hidden");return;}
 installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$("installBtn").hidden=true;
});
window.addEventListener("appinstalled",()=>{$("installBtn").hidden=true;});
if("serviceWorker"in navigator&&location.protocol==="https:")addEventListener("load",()=>navigator.serviceWorker.register("/sw.js").catch(e=>console.warn("Service worker:",e)));
})();
