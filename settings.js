(() => {
"use strict";
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const $=id=>document.getElementById(id);
const db=window.supabase.createClient(URL,KEY);
function message(id,text,type="info"){const e=$(id);e.textContent=text;e.className=(id==="profileNotice"?"notice":"inline-notice")+" show "+type;}
function busy(button,on,label){button.disabled=on;if(on){button.dataset.label=button.textContent;button.textContent=label;}else button.textContent=button.dataset.label||label;}
function theme(light){document.body.classList.toggle("light",light);$("themeSwitch").checked=light;$("themeLabel").textContent=light?"Light mode":"Dark mode";$("themeToggle").setAttribute("aria-label",light?"Switch to dark theme":"Switch to light theme");try{localStorage.setItem("devtoolbox-theme",light?"light":"dark");}catch(_){}}
async function loadSubscriptionBadge(){
  const badge=$("subscriptionBadge");
  try{
    const {data,error}=await db.rpc("platform_get_my_subscription");
    if(error)throw error;
    const active=!!data?.is_subscribed;
    badge.hidden=!active;
    if(active&&data.expires_at){
      const expiry=new Date(data.expires_at);
      badge.title="Active subscriber · expires "+expiry.toLocaleDateString();
    }
  }catch(err){console.warn("Subscription status unavailable:",err);badge.hidden=true;}
}
async function loadShareBalance(){
  try{
    const {data,error}=await db.rpc("wallet_get_my_balance");
    if(error)throw error;
    $("shareBalance").textContent=Number(data?.balance_available||0).toLocaleString()+" coins";
  }catch(err){$("shareBalance").textContent="Unavailable";console.warn("Wallet balance unavailable:",err);}
}
async function start(){
let saved="dark";try{saved=localStorage.getItem("devtoolbox-theme")||"dark";}catch(_){}theme(saved==="light");$("year").textContent=new Date().getFullYear();
const {data,error}=await db.auth.getUser();const user=data?.user;if(error||!user){location.replace("index.html");return;}
$("accountEmail").value=user.email||"";
const {data:profile,error:loadError}=await db.from("profiles").select("id,username,display_name,whatsapp").eq("id",user.id).single();
if(loadError){console.error(loadError);message("profileNotice","Could not load your profile. Refresh the page and try again.","error");}
else{$("username").value=profile.username||"";$("displayName").value=profile.display_name||"";$("whatsapp").value=profile.whatsapp||"";}

loadSubscriptionBadge();
loadShareBalance();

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

const amountInput=$("shareAmount");
document.querySelectorAll(".amount-option").forEach(option=>{
  option.addEventListener("click",()=>{
    document.querySelectorAll(".amount-option").forEach(item=>{item.classList.remove("selected");item.setAttribute("aria-pressed","false");});
    option.classList.add("selected");option.setAttribute("aria-pressed","true");
    const choice=option.dataset.amount;
    if(choice==="custom"){amountInput.readOnly=false;amountInput.value="";amountInput.placeholder="Enter coin amount";amountInput.focus();}
    else{amountInput.readOnly=true;amountInput.value=choice;amountInput.placeholder="";}
  });
});

$("shareCoinsForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const button=$("sendCoins");
  const email=$("shareRecipientEmail").value.trim().toLowerCase();
  const amount=Number(amountInput.value);
  if(!email||!email.includes("@")){message("shareCoinsNotice","Enter the recipient’s registered email address.","error");return;}
  if(!Number.isSafeInteger(amount)||amount<1||amount>1000000){message("shareCoinsNotice","Enter a whole number from 1 to 1,000,000 coins.","error");return;}
  if(email===(user.email||"").toLowerCase()){message("shareCoinsNotice","You cannot send coins to your own account.","error");return;}
  busy(button,true,"Sending securely…");
  try{
    const {data,error}=await db.rpc("wallet_share_coins",{p_recipient_email:email,p_amount:amount});
    if(error)throw error;
    if(!data?.success)throw new Error("The transfer could not be confirmed.");
    message("shareCoinsNotice",amount.toLocaleString()+" coins sent successfully to "+email+". Transfer reference: "+data.transfer_id,"success");
    $("shareRecipientEmail").value="";
    amountInput.value="10";amountInput.readOnly=true;
    document.querySelectorAll(".amount-option").forEach(item=>{const selected=item.dataset.amount==="10";item.classList.toggle("selected",selected);item.setAttribute("aria-pressed",String(selected));});
    await loadShareBalance();
  }catch(err){
    message("shareCoinsNotice",err.message||"The transfer failed. Please try again.","error");
  }finally{busy(button,false,"Send coins ↗");}
});
}
document.addEventListener("DOMContentLoaded",()=>start().catch(err=>{console.error(err);message("profileNotice","Settings could not initialise. Refresh the page and try again.","error");}));
})();