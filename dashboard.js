/* Dashboard uses the same public Supabase configuration as index.js.
   Never place a Supabase service_role/secret key in browser code. */
(() => {
"use strict";
const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $ = s => document.querySelector(s);
const toast = message => { const el=$("#toast"); if(!el)return; el.textContent=message; el.classList.add("show"); setTimeout(()=>el.classList.remove("show"),2800); };
const initials = value => { const p=String(value||"U").trim().split(/[\\s@._-]+/).filter(Boolean); return (p.length>1?p[0][0]+p[1][0]:String(value||"U").slice(0,2)).toUpperCase(); };
const login = () => { if(!location.pathname.endsWith("/index.html")) location.replace("index.html"); };
async function init(){
$("#year").textContent=new Date().getFullYear();
$("#menuButton")?.addEventListener("click",()=>{const open=$("#sidebar").classList.toggle("open");$("#menuButton").setAttribute("aria-expanded",String(open));});
document.addEventListener("click",e=>{if(innerWidth<=760&&$("#sidebar").classList.contains("open")&&!$("#sidebar").contains(e.target)&&!$("#menuButton").contains(e.target)){$("#sidebar").classList.remove("open");$("#menuButton").setAttribute("aria-expanded","false");}});
$("#themeButton")?.addEventListener("click",()=>{document.body.classList.toggle("light");const light=document.body.classList.contains("light");try{localStorage.setItem("devtoolbox-theme",light?"light":"dark");}catch{}$("#themeButton").setAttribute("aria-label",light?"Switch to dark theme":"Switch to light theme");});
try{if(localStorage.getItem("devtoolbox-theme")==="light")document.body.classList.add("light");}catch{}
let filter="all";const cards=[...document.querySelectorAll(".tool-card")];
const apply=()=>{const q=($("#toolSearch").value||"").trim().toLowerCase();let count=0;cards.forEach(c=>{const ok=(filter==="all"||c.dataset.category===filter)&&(!q||(c.dataset.search+" "+c.textContent).toLowerCase().includes(q));c.hidden=!ok;if(ok)count++;});$("#emptySearch").hidden=count!==0;};
$("#toolSearch")?.addEventListener("input",apply);
document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{filter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));apply();}));
$("#accountShortcut")?.addEventListener("click",()=>$("#account").scrollIntoView({behavior:"smooth"}));
const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
const signOut=async()=>{const {error}=await client.auth.signOut();if(error){toast("Sign out failed. Please try again.");return;}login();};
$("#signOutButton")?.addEventListener("click",signOut);$("#accountSignOut")?.addEventListener("click",signOut);
const {data,error}=await client.auth.getUser();if(error||!data?.user){login();return;}
const user=data.user,email=user.email||"Authenticated user",meta=user.user_metadata||{},name=meta.username||meta.full_name||meta.name||email.split("@")[0],tag=initials(name);
$("#userEmail").textContent=email;$("#topUserLabel").textContent=name;$("#avatarInitials").textContent=tag;$("#accountInitials").textContent=tag;$("#accountName").textContent=name;$("#accountEmail").textContent=email;
client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session)login();});
}
document.addEventListener("DOMContentLoaded",()=>{if(!window.supabase?.createClient){toast("Supabase library did not load. Check your connection.");return;}init().catch(e=>{console.error(e);toast("Workspace initialization failed. Check the browser console.");});});
})();