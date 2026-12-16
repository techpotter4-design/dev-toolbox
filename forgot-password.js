(() => {
"use strict";
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const FUNCTION_URL=SUPABASE_URL+"/functions/v1/password-recovery";
const $=id=>document.getElementById(id);
const db=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:"implicit"}});
let challengeId="",recoveryToken="",recoverySession=false;
$("year").textContent=new Date().getFullYear();
function notice(message,type="error"){const box=$("notice");box.textContent=message;box.className="notice"+(type==="success"?" success":"");box.hidden=false}
function clearNotice(){$("notice").hidden=true;$("notice").textContent=""}
function busy(button,state,label){button.disabled=state;button.querySelector("span").textContent=state?"Please wait…":label}
function showStage(stage){
["phoneForm","otpForm","emailForm","emailSent","passwordForm"].forEach(id=>$(id).hidden=id!==stage);
const step=stage==="phoneForm"||stage==="otpForm"?1:stage==="emailForm"||stage==="emailSent"?2:3;
[1,2,3].forEach(n=>{$("progress"+n).classList.toggle("active",n===step);$("progress"+n).classList.toggle("done",n<step)});
$("panelTitle").textContent=step===1?(stage==="otpForm"?"Enter your code.":"Verify your WhatsApp."):step===2?(stage==="emailSent"?"Email verification sent.":"Verify your email."):"Create a new password.";
clearNotice()
}
async function callRecovery(payload){
const response=await fetch(FUNCTION_URL,{method:"POST",headers:{"Content-Type":"application/json","apikey":SUPABASE_KEY},body:JSON.stringify(payload)});
const data=await response.json().catch(()=>({}));
if(!response.ok)throw new Error(data.error||"The recovery request failed. Try again.");
return data
}
$("phoneForm").addEventListener("submit",async e=>{
e.preventDefault();const button=$("sendCode");busy(button,true,"Send verification code");
try{const data=await callRecovery({action:"send_whatsapp",phone:$("phone").value.trim()});challengeId=data.challenge_id||"";showStage("otpForm");notice(challengeId?"A verification code has been sent to your WhatsApp. It expires in five minutes.":"If this number is registered, a code will arrive shortly. Enter it to continue.", "success");$("otp").focus()}
catch(error){notice(error.message)}finally{busy(button,false,"Send verification code")}
});
$("otpForm").addEventListener("submit",async e=>{
e.preventDefault();if(!challengeId)return notice("The code is invalid or expired. Check the number and start again.");
const button=$("verifyCode");busy(button,true,"Verify WhatsApp");
try{const data=await callRecovery({action:"verify_whatsapp",challenge_id:challengeId,code:$("otp").value.trim()});recoveryToken=data.recovery_token;showStage("emailForm");notice("WhatsApp verified. Continue with the email address registered to this account.","success");$("email").focus()}
catch(error){notice(error.message)}finally{busy(button,false,"Verify WhatsApp")}
});
$("emailForm").addEventListener("submit",async e=>{
e.preventDefault();const button=$("sendEmail");busy(button,true,"Send email verification link");
try{const data=await callRecovery({action:"request_email",challenge_id:challengeId,recovery_token:recoveryToken,email:$("email").value.trim().toLowerCase()});recoveryToken="";challengeId="";showStage("emailSent");notice(data.message||"Check your inbox for the secure recovery link.","success")}
catch(error){notice(error.message)}finally{busy(button,false,"Send email verification link")}
});
$("passwordForm").addEventListener("submit",async e=>{
e.preventDefault();if(!recoverySession)return notice("Open the password recovery link sent to your registered email before changing your password.");
const password=$("newPassword").value,confirm=$("confirmPassword").value;
if(password.length<12||!/[A-Z]/.test(password)||!/[a-z]/.test(password)||!/\d/.test(password)||!/[^A-Za-z0-9]/.test(password))return notice("Use at least 12 characters with uppercase, lowercase, a number and a special character.");
if(password!==confirm)return notice("The passwords do not match.");
const button=$("savePassword");busy(button,true,"Update password");
try{const {error}=await db.auth.updateUser({password});if(error)throw error;recoverySession=false;await db.auth.signOut();notice("Your password has been updated. Sign in with your new password to access DEV TOOLBOX.","success");$("passwordForm").reset();setTimeout(()=>location.replace("/index.html?password-reset=success"),1800)}
catch(error){notice(error.message||"Password update failed.")}finally{busy(button,false,"Update password")}
});
$("restartPhone").addEventListener("click",()=>{challengeId="";recoveryToken="";$("otpForm").reset();showStage("phoneForm")});
$("startAgain").addEventListener("click",()=>{challengeId="";recoveryToken="";$("phoneForm").reset();$("otpForm").reset();$("emailForm").reset();showStage("phoneForm")});
db.auth.onAuthStateChange((event,session)=>{if(event==="PASSWORD_RECOVERY"&&session){recoverySession=true;showStage("passwordForm");notice("Email verification complete. Set your new password.","success")}});
(async()=>{const hash=new URLSearchParams(location.hash.slice(1));if(hash.get("type")==="recovery"){const {data}=await db.auth.getSession();if(data.session){recoverySession=true;showStage("passwordForm");notice("Email verification complete. Set your new password.","success")}}})();
})();