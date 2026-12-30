/* DEV TOOLBOX install UI. Only promote installation while the app is not installed. */
(() => {
"use strict";
const isStandalone=()=>window.matchMedia("(display-mode: standalone)").matches||window.matchMedia("(display-mode: fullscreen)").matches||navigator.standalone===true;
const button=document.querySelector("[data-install-app]");
if("serviceWorker"in navigator&&/^https?:$/.test(location.protocol)&&location.hostname!=="localhost"){
 window.addEventListener("load",()=>navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch(e=>console.warn("Service worker registration failed",e)));
}
if(!button||isStandalone()){if(button)button.hidden=true;return}
let deferredPrompt=null,dialog=null;
const isiOS=/iPad|iPhone|iPod/.test(navigator.userAgent)&&!window.MSStream;
const safari=isiOS&&/Safari/i.test(navigator.userAgent)&&!/CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent);
function closeDialog(){dialog?.remove();dialog=null}
function showManualHelp(){
 if(dialog)return;
 dialog=document.createElement("div");dialog.className="install-dialog-backdrop";
 dialog.innerHTML=`<section class="install-dialog" role="dialog" aria-modal="true" aria-labelledby="installDialogTitle">
  <button class="install-close" type="button" aria-label="Close">×</button>
  <img src="/devtoolbox-logo.png" alt="DEV TOOLBOX" class="install-dialog-logo">
  <div class="eyebrow">KEEP YOUR WORKSPACE CLOSE</div><h2 id="installDialogTitle">Add DEV TOOLBOX to your Home Screen</h2>
  <p>Open DEV TOOLBOX like an app, without searching for the website each time.</p>
  <div class="install-steps"><b>1. Tap the Share button</b><span>Use the Share icon in Safari's browser toolbar.</span><b>2. Choose Add to Home Screen</b><span>Confirm the name, then tap Add.</span></div>
  <button class="install-confirm" type="button">Done</button>
 </section>`;
 document.body.appendChild(dialog);dialog.querySelectorAll(".install-close,.install-confirm").forEach(x=>x.addEventListener("click",closeDialog));dialog.addEventListener("click",e=>{if(e.target===dialog)closeDialog()});
}
button.addEventListener("click",async()=>{
 if(deferredPrompt){
  button.disabled=true;
  try{deferredPrompt.prompt();const choice=await deferredPrompt.userChoice;if(choice?.outcome==="accepted"){button.hidden=true;button.remove()}deferredPrompt=null}
  catch(e){console.warn("Install prompt could not open",e)}
  finally{button.disabled=false}
 }else if(safari){showManualHelp()}
});
window.addEventListener("beforeinstallprompt",event=>{
 if(isStandalone())return;
 event.preventDefault();deferredPrompt=event;button.hidden=false;button.textContent="Install app";
});
window.addEventListener("appinstalled",()=>{deferredPrompt=null;button.hidden=true;closeDialog()});
if(safari&&!isStandalone()){button.hidden=false;button.textContent="Add to Home Screen"}
else button.hidden=true;
const style=document.createElement("style");
style.textContent=`.install-dialog-backdrop{position:fixed;inset:0;z-index:100000;background:#020a06d9;display:grid;place-items:center;padding:18px}.install-dialog{position:relative;width:min(100%,410px);padding:25px;border:1px solid #2a6b46;border-radius:21px;background:linear-gradient(145deg,#123522,#081d12);color:#effff4;box-shadow:0 28px 90px #0009;font:13px Manrope,system-ui,sans-serif}.install-dialog-logo{width:62px;height:62px;object-fit:contain;border-radius:15px;background:#f6fff8;padding:4px;margin-bottom:16px}.install-dialog h2{font-size:23px;line-height:1.2;letter-spacing:-.6px;margin:8px 0}.install-dialog p,.install-steps span{color:#a8c8b3;line-height:1.65}.install-steps{display:grid;gap:7px;margin:17px 0;padding:14px;border:1px solid #28583c;border-radius:12px;background:#092416}.install-steps b{color:#a8edc1}.install-close{position:absolute;right:14px;top:11px;border:0;background:transparent;color:#c8e8d4;font-size:25px}.install-confirm{width:100%;padding:12px;border:0;border-radius:10px;background:linear-gradient(100deg,#087b4a,#43c982);color:#04180e;font-weight:800}`;
document.head.appendChild(style);
})();