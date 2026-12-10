/* Dev Toolbox authentication. Add Supabase URL and public anon/publishable key.
   Username login requires a secure Supabase RPC: lookup_login_email(input_username).
   Never expose a service_role key in browser code. */
const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
const SUPABASE_ANON_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const DASHBOARD_URL="dashboard.html";
const $=s=>document.querySelector(s);
let sb=null,phoneWidget=null;
const loginForm=$("#loginForm"),signupForm=$("#signupForm"),message=$("#authMessage");
function say(text,type=""){message.textContent=text;message.className="message "+type;message.hidden=false}
function clear(){message.hidden=true;message.textContent=""}
function client(){
 if(!window.supabase?.createClient)throw Error("Supabase library did not load. Check your connection.");
 if(SUPABASE_URL.startsWith("YOUR_")||SUPABASE_ANON_KEY.startsWith("YOUR_"))throw Error("Add your Supabase project URL and public key in app.js first.");
 if(!sb){const storage={getItem:k=>localStorage.getItem(k)??sessionStorage.getItem(k),setItem:(k,v)=>{$("#rememberMe").checked?(localStorage.setItem(k,v),sessionStorage.removeItem(k)):(sessionStorage.setItem(k,v),localStorage.removeItem(k))},removeItem:k=>{localStorage.removeItem(k);sessionStorage.removeItem(k)}};
 sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}})}
 return sb
}
function mode(which){
 const login=which==="login";clear();loginForm.hidden=!login;signupForm.hidden=login;
 $("#loginTab").classList.toggle("active",login);$("#signupTab").classList.toggle("active",!login);
 $("#headingTitle").textContent=login?"Welcome back!":"Create your account";
 $("#headingText").textContent=login?"Sign in to access your developer tools and workspace.":"Join Dev Toolbox and start building your developer skills.";
 $("#switchLine").innerHTML=login?'New to Dev Toolbox? <button id="switchSignup" type="button">Create an account</button>':'Already have an account? <button id="switchLogin" type="button">Sign in</button>';
 $("#switchSignup")?.addEventListener("click",()=>mode("signup"));$("#switchLogin")?.addEventListener("click",()=>mode("login"));
}
$("#loginTab").onclick=()=>mode("login");$("#signupTab").onclick=()=>mode("signup");$("#switchSignup").onclick=()=>mode("signup");
document.querySelectorAll("[data-password]").forEach(b=>b.onclick=()=>{const i=document.getElementById(b.dataset.password);i.type=i.type==="password"?"text":"password";b.textContent=i.type==="password"?"Show":"Hide"});
$("#themeToggle").onclick=()=>{const light=document.body.classList.toggle("light");localStorage.setItem("devtoolbox-theme",light?"light":"dark")};
if(localStorage.getItem("devtoolbox-theme")==="light")document.body.classList.add("light");
if(window.intlTelInput)phoneWidget=window.intlTelInput($("#whatsapp"),{initialCountry:"auto",separateDialCode:true,nationalMode:true,utilsScript:"https://cdn.jsdelivr.net/npm/intl-tel-input@25.3.1/build/js/utils.js"});
function phone(){if(phoneWidget){if(!phoneWidget.isValidNumber())throw Error("Enter a valid active WhatsApp number and check its country code.");return phoneWidget.getNumber()}const v=$("#whatsapp").value.trim();if(!/^\+[1-9]\d{7,14}$/.test(v))throw Error("Enter WhatsApp with its international country code.");return v}
function busy(b,on,label){b.disabled=on;b.textContent=on?"Please wait…":label}
loginForm.onsubmit=async e=>{e.preventDefault();clear();if(!loginForm.reportValidity())return;const b=$("#loginButton"),identity=$("#loginIdentity").value.trim(),password=$("#loginPassword").value;try{busy(b,true,"Sign in →");let email=identity.toLowerCase();if(!email.includes("@")){const {data,error}=await client().rpc("lookup_login_email",{input_username:identity});if(error)throw Error("Username login needs the lookup_login_email Supabase RPC. You can sign in with email meanwhile.");email=typeof data==="string"?data:data?.email;if(!email)throw Error("No account was found for that username.")}const {error}=await client().auth.signInWithPassword({email,password});if(error)throw error;location.assign(DASHBOARD_URL)}catch(err){say(err.message,"error")}finally{busy(b,false,"Sign in →")}};
signupForm.onsubmit=async e=>{e.preventDefault();clear();if(!signupForm.reportValidity())return;const username=$("#username").value.trim(),email=$("#signupEmail").value.trim().toLowerCase(),password=$("#signupPassword").value,confirm=$("#confirmPassword").value,b=$("#signupButton");if(!/^[a-zA-Z0-9_]{3,24}$/.test(username))return say("Username must be 3–24 characters and use letters, numbers or underscores.","error");if(password.length<8)return say("Use at least 8 characters for your password.","error");if(password!==confirm)return say("Your passwords do not match.","error");if(!$("#policyAgreement").checked)return say("Please accept the Terms, Privacy and Security policies.","error");try{const whatsapp=phone();busy(b,true,"Create account →");const {data,error}=await client().auth.signUp({email,password,options:{data:{username,whatsapp},emailRedirectTo:new URL(DASHBOARD_URL,location.href).href}});if(error)throw error;if(data.session){say("Account created. Opening dashboard…","success");location.assign(DASHBOARD_URL)}else{say("Account created. Check your email confirmation, then sign in.","success");mode("login")}}catch(err){say(err.message,"error")}finally{busy(b,false,"Create account →")}};
async function oauth(provider,b){clear();try{b.disabled=true;const {error}=await client().auth.signInWithOAuth({provider,options:{redirectTo:new URL(DASHBOARD_URL,location.href).href}});if(error)throw error}catch(err){say(err.message,"error");b.disabled=false}}
$("#googleButton").onclick=e=>oauth("google",e.currentTarget);$("#githubButton").onclick=e=>oauth("github",e.currentTarget);
$("#year").textContent=new Date().getFullYear();
(async()=>{try{if(SUPABASE_URL.startsWith("YOUR_")||SUPABASE_ANON_KEY.startsWith("YOUR_"))return;const {data:{session}}=await client().auth.getSession();if(session)location.replace(DASHBOARD_URL)}catch(e){console.warn(e)}})();
