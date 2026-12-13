(() => {
"use strict";
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $=id=>document.getElementById(id);
const db=window.supabase.createClient(URL,KEY);
function message(id,text,type="info"){const e=$(id);e.textContent=text;e.className=(id==="profileNotice"?"notice":"inline-notice")+" show "+type;}
function busy(button,on,label){button.disabled=on;if(on){button.dataset.label=button.textContent;button.textContent=label;}else button.textContent=button.dataset.label||label;}
function theme(light){document.body.classList.toggle("light",light);$("themeSwitch").checked=light;$("themeLabel").textContent=light?"Light mode":"Dark mode";$("themeToggle").setAttribute("aria-label",light?"Switch to dark theme":"Switch to light theme");try{localStorage.setItem("devtoolbox-theme",light?"light":"dark");}catch(_){}}
async function start(){
let saved="dark";try{saved=localStorage.getItem("devtoolbox-theme")||"dark";}catch(_){}theme(saved==="light");$("year").textContent=new Date().getFullYear();
const {data,error}=await db.auth.getUser();const user=data?.user;if(error||!user){location.replace("index.html");return;}
$("accountEmail").value=user.email||"";
const {data:profile,error:loadError}=await db.from("profiles").select("id,username,display_name,whatsapp").eq("id",user.id).single();
if(loadError){console.error(loadError);message("profileNotice","Could not load your profile. Refresh the page and try again.","error");}
else{$("username").value=profile.username||"";$("displayName").value=profile.display_name||"";$("whatsapp").value=profile.whatsapp||"";}

$("profileForm").addEventListener("submit",async e=>{
e.preventDefault();const button=$("saveProfile"),username=$("username").value.trim(),display_name=$("displayName").value.trim(),whatsapp=$("whatsapp").value.trim();
if(!/^[A-Za-z0-9_]{3,24}$/.test(username)){message("profileNotice","Username must be 3–24 characters and use only letters, numbers or underscores.","error");return;}
if(whatsapp&&!/^\+[1-9][0-9]{7,14}$/.test(whatsapp)){message("profileNotice","Enter WhatsApp in international format, e.g. +254712345678.","error");return;}
busy(button,true,"Saving…");
try{const {error}=await db.from("profiles").update({username,display_name:display_name||null,whatsapp:whatsapp||null}).eq("id",user.id);if(error)throw error;message("profileNotice","Profile changes saved successfully.","success");}
catch(err){message("profileNotice",err.code==="23505"?"That username is already in use. Choose another.":(err.message||"Could not save profile."),"error");}
finally{busy(button,false,"Save profile changes ↗");}
});

$("passwordForm").addEventListener("submit",async e=>{
e.preventDefault();const button=$("changePassword"),password=$("newPassword").value,confirm=$("confirmPassword").value;
if(password.length<12){message("passwordNotice","Use at least 12 characters.","error");return;}
if(password!==confirm){message("passwordNotice","The passwords do not match.","error");return;}
busy(button,true,"Updating…");const {error}=await db.auth.updateUser({password});busy(button,false,"Update password");
if(error)message("passwordNotice",error.message,"error");else{$("passwordForm").reset();message("passwordNotice","Password updated successfully.","success");}
});

$("emailForm").addEventListener("submit",async e=>{
e.preventDefault();const button=$("changeEmail"),email=$("newEmail").value.trim();
if(!email||email.toLowerCase()===(user.email||"").toLowerCase()){message("emailNotice","Enter a different email address.","error");return;}
busy(button,true,"Requesting…");const {error}=await db.auth.updateUser({email});busy(button,false,"Request email change");
if(error)message("emailNotice",error.message,"error");else{$("emailForm").reset();message("emailNotice","Email confirmation instructions have been requested. Your sign-in email changes after verification.","success");}
});

$("signOut").addEventListener("click",async()=>{const button=$("signOut");busy(button,true,"Signing out…");const {error}=await db.auth.signOut();if(error){busy(button,false,"Sign out ↗");message("profileNotice",error.message,"error");}else location.replace("index.html");});
$("themeSwitch").addEventListener("change",e=>theme(e.target.checked));
$("themeToggle").addEventListener("click",()=>theme(!document.body.classList.contains("light")));
}
document.addEventListener("DOMContentLoaded",()=>start().catch(err=>{console.error(err);message("profileNotice","Settings could not initialise. Refresh the page and try again.","error");}));
})();