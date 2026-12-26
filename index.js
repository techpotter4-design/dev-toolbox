/* DEVTOOLBOX: Supabase email magic link + Google/GitHub OAuth + install handling. */
(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const USER_HOME="/dashboard.html",ADMIN_HOME="/admin.html";
const $=id=>document.getElementById(id);
let sb=null,routing=false,installPrompt=null;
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
 if(!user||routing)return;
 routing=true;
 try{const target=await destination(user);if(location.pathname!==target)location.replace(target);}
 catch(e){routing=false;message(e.message||"We could not open your workspace. Please try again.");}
}
async function oauth(provider){
 clearMessage();
 const buttons=[$("googleBtn"),$("githubBtn")];
 buttons.forEach(b=>b.disabled=true);
 try{
  const {error}=await client().auth.signInWithOAuth({provider,options:{redirectTo:new URL("/",location.origin).href}});
  if(error)throw error;
 }catch(e){message(e.message||provider+" sign-in could not start.");buttons.forEach(b=>b.disabled=false);}
}
function showEmail(){clearMessage();$("authOptions").hidden=true;$("emailForm").hidden=false;$("emailInput").focus();}
function hideEmail(){clearMessage();$("emailForm").hidden=true;$("authOptions").hidden=false;$("emailInput").value="";}
async function sendMagicLink(email){
 const {error}=await client().auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:new URL("/",location.origin).href}});
 if(error)throw error;
 $("emailSubmit").disabled=false;
 message("Check your inbox. Open the sign-in link on this device to continue to DevToolsBox.");
 $("emailSubmit").textContent="Send link again";
}
$("emailBtn").addEventListener("click",showEmail);
$("emailBack").addEventListener("click",hideEmail);
$("googleBtn").addEventListener("click",()=>oauth("google"));
$("githubBtn").addEventListener("click",()=>oauth("github"));
$("emailForm").addEventListener("submit",async e=>{
 e.preventDefault();clearMessage();
 const email=$("emailInput").value.trim();
 if(!$("emailInput").checkValidity()){message("Enter a valid email address.");return;}
 $("emailSubmit").disabled=true;
 try{await sendMagicLink(email);}
 catch(err){message(err.message||"We could not send the sign-in link.");}
 finally{$("emailSubmit").disabled=false;}
});
(async()=>{
 try{
  const {data:{session},error}=await client().auth.getSession();
  if(error)throw error;
  if(session?.user){const {data,error:userError}=await client().auth.getUser();if(userError)throw userError;if(data.user)await route(data.user);}
 }catch(e){console.error("Session restore:",e);message(e.message||"Could not restore your saved session. Please sign in again.");}
})();
client().auth.onAuthStateChange((event,session)=>{
 if(session?.user&&["SIGNED_IN","TOKEN_REFRESHED","INITIAL_SESSION"].includes(event))Promise.resolve().then(()=>route(session.user));
 if(event==="SIGNED_OUT")routing=false;
});

/* Install control: only reveal when a supported install route exists and the app is not running standalone. */
const standalone=()=>window.matchMedia("(display-mode: standalone)").matches||window.matchMedia("(display-mode: fullscreen)").matches||window.navigator.standalone===true;
const isIOS=()=>/iphone|ipad|ipod/i.test(navigator.userAgent)&&!window.MSStream;
const installBtn=$("installBtn"),installHint=$("installHint");
function hideInstall(){installBtn.hidden=true;installHint.hidden=true;}
function showInstall(){if(!standalone())installBtn.hidden=false;}
if(standalone()){localStorage.setItem("devtoolbox_pwa_installed","1");hideInstall();}
else if(localStorage.getItem("devtoolbox_pwa_installed")==="1")hideInstall();
else if(isIOS())showInstall();

window.addEventListener("beforeinstallprompt",event=>{
 if(standalone()||localStorage.getItem("devtoolbox_pwa_installed")==="1")return;
 event.preventDefault();installPrompt=event;showInstall();
});
installBtn.addEventListener("click",async()=>{
 if(standalone()){hideInstall();return;}
 if(installPrompt){
  try{
   installPrompt.prompt();
   const choice=await installPrompt.userChoice;
   if(choice?.outcome==="accepted"){localStorage.setItem("devtoolbox_pwa_installed","1");hideInstall();}
  }catch(e){message("Installation could not be started. Try your browser's install option.");}
  installPrompt=null;
  return;
 }
 if(isIOS()){
  installHint.innerHTML='To install, tap <strong>Share</strong> in Safari, then choose <strong>Add to Home Screen</strong>.';
 }else{
  installHint.innerHTML='Open the Chrome menu and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.';
 }
 installHint.hidden=false;
});
window.addEventListener("appinstalled",()=>{localStorage.setItem("devtoolbox_pwa_installed","1");installPrompt=null;hideInstall();});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&standalone())hideInstall();});

/* Keep the installed-app feel: stop overscroll/pull-to-refresh, without hijacking Chrome's own controls. */
if("serviceWorker"in navigator&&location.protocol==="https:"){
 addEventListener("load",()=>navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch(e=>console.warn("Service worker:",e)));
}
})();
let deferredInstallPrompt = null;

const installButton = document.getElementById("installAppBtn");

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;

  if (installButton) {
    installButton.style.display = "inline-flex";
  }
});

const installBtn = document.getElementById("installAppBtn");

let deferredPrompt = null;

// Check whether DevToolbox is already installed
function isAppInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

// Hide button when installed
function updateInstallButton() {
  if (!installBtn) return;

  if (isAppInstalled()) {
    installBtn.style.display = "none";
  }
}

updateInstallButton();

// Listen for Android Chrome installation availability
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();

  if (isAppInstalled()) return;

  deferredPrompt = event;
  installBtn.style.display = "inline-flex";
});

// Install button click
installBtn?.addEventListener("click", async () => {
  if (!deferredPrompt) return;

  deferredPrompt.prompt();

  const result = await deferredPrompt.userChoice;

  if (result.outcome === "accepted") {
    installBtn.style.display = "none";
  }

  deferredPrompt = null;
});

// Installation completed
window.addEventListener("appinstalled", () => {
  installBtn.style.display = "none";
  deferredPrompt = null;
});

// Detect changes in app display mode
window.matchMedia("(display-mode: standalone)")
  .addEventListener("change", updateInstallButton);
