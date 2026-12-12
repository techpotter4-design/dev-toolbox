(() => {
"use strict";
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
let supabaseClient,user;
const $=s=>document.querySelector(s);
function db(){if(!window.supabase?.createClient)throw Error("Authentication library unavailable");return supabaseClient ||= window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}})}
function icons(){window.lucide?.createIcons({attrs:{"stroke-width":1.8}})}
function initials(s){let a=String(s||"Developer").trim().split(/\s+/);return (a.length>1?a[0][0]+a[1][0]:a[0].slice(0,2)).toUpperCase()}
function notice(t){let n=$("#notice");if(!n){n=document.createElement("div");n.id="notice";n.className="notice";$(".welcome-row").after(n)}n.textContent=t}
async function load(){
const {data:{session},error}=await db().auth.getSession();if(error)throw error;if(!session){location.replace("index.html");return}
const {data,error:e}=await db().auth.getUser();if(e||!data?.user){await db().auth.signOut();location.replace("index.html");return}user=data.user;
const {data:p,error:pe}=await db().from("profiles").select("username,display_name,referral_code").eq("id",user.id).maybeSingle();if(pe)throw pe;
const name=p?.display_name||p?.username||user.user_metadata?.username||user.email?.split("@")[0]||"Developer";
$("#welcomeName").textContent=name;$("#topUsername").textContent=name;$("#avatarInitials").textContent=initials(name);$("#referralCode").textContent=p?.referral_code||"CODE UNAVAILABLE";
const now=new Date();$("#todayDate").textContent=new Intl.DateTimeFormat(undefined,{weekday:"short",day:"2-digit",month:"short"}).format(now).toUpperCase();$("#year").textContent=now.getFullYear();
}
async function logout(){const b=$("#logoutButton");b.disabled=true;b.textContent="Signing out…";const {error}=await db().auth.signOut();if(error){b.disabled=false;b.textContent="Log out";notice("Could not end your session. Check your connection and retry.");return}location.replace("index.html")}
function setup(){
$("#menuToggle").onclick=()=>document.body.classList.add("nav-open");$("#dockMenu").onclick=()=>document.body.classList.add("nav-open");$("#scrim").onclick=()=>document.body.classList.remove("nav-open");
$("#logoutButton").onclick=logout;$("#profileButton").onclick=()=>document.body.classList.toggle("nav-open");
$("#themeToggle").onclick=()=>{let light=document.body.classList.toggle("light");try{localStorage.setItem("devtoolbox-theme",light?"light":"dark")}catch{}};
try{if(localStorage.getItem("devtoolbox-theme")==="light")document.body.classList.add("light")}catch{}
$("#copyReferral").onclick=async()=>{let code=$("#referralCode").textContent;if(!code||code==="CODE UNAVAILABLE")return;try{await navigator.clipboard.writeText(code);$("#copyReferral").innerHTML='<i data-lucide="check"></i>';icons()}catch{notice("Clipboard unavailable. Select and copy the referral code manually.")}};
document.querySelectorAll(".side-link[href^='#']").forEach(a=>a.addEventListener("click",()=>document.body.classList.remove("nav-open")));
}
async function init(){icons();setup();try{await load()}catch(e){console.error(e);notice("We could not load your workspace profile. Refresh or sign in again.")}}
init();
})();