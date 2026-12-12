(() => {
"use strict";
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $=s=>document.querySelector(s);let client;
function db(){if(!window.supabase?.createClient)throw Error("Authentication library did not load.");return client ||= window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}
function icons(){window.lucide?.createIcons({attrs:{"stroke-width":1.8}})}
function initials(v){const a=String(v||"Developer").trim().split(/\\s+/);return(a.length>1?a[0][0]+a[1][0]:a[0].slice(0,2)).toUpperCase()}
async function loadSession(){const {data:{session},error}=await db().auth.getSession();if(error)throw error;if(!session){location.replace("index.html");return}
const {data,error:e}=await db().auth.getUser();if(e||!data?.user){await db().auth.signOut();location.replace("index.html");return}
const u=data.user;const {data:p,error:pe}=await db().from("profiles").select("username,display_name").eq("id",u.id).maybeSingle();if(pe)console.warn(pe.message);
const name=p?.display_name||p?.username||u.user_metadata?.username||u.email?.split("@")[0]||"Developer";$("#topUsername").textContent=name;$("#avatarInitials").textContent=initials(name)}
async function logout(){const b=$("#logoutButton");b.disabled=true;b.textContent="Signing out…";try{const {error}=await db().auth.signOut();if(error)throw error;location.replace("index.html")}catch(e){console.error(e);b.disabled=false;b.textContent="Log out";alert("Could not sign out. Check your connection and retry.")}}
function setup(){$("#year").textContent=new Date().getFullYear();$("#logoutButton").addEventListener("click",logout);
$("#menuToggle").onclick=()=>document.body.classList.add("nav-open");$("#dockMenu").onclick=()=>document.body.classList.add("nav-open");$("#scrim").onclick=()=>document.body.classList.remove("nav-open");
$("#themeToggle").onclick=()=>{const light=document.body.classList.toggle("light");try{localStorage.setItem("devtoolbox-theme",light?"light":"dark")}catch{}};
try{if(localStorage.getItem("devtoolbox-theme")==="light")document.body.classList.add("light")}catch{}
$("#clearChat").onclick=()=>{$("#messages").replaceChildren();$("#welcomeCard").hidden=false};
document.querySelectorAll(".prompt-chip").forEach(b=>b.onclick=()=>{let n=$("#promptNotice");if(!n){n=document.createElement("p");n.id="promptNotice";n.className="prompt-notice";$("#welcomeCard").append(n)}n.textContent="Prompt example selected. Messaging will be enabled when the AI API is connected."})}
async function init(){icons();setup();try{await loadSession()}catch(e){console.error(e);alert("We could not verify your session. Please sign in again.");location.replace("index.html")}}
init();
})();