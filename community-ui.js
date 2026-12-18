(()=>{"use strict";
const $=id=>document.getElementById(id);
function setupPinGroups(){
  const groups=[...document.querySelectorAll("[data-pin-group]")];
  for(const group of groups){
    const name=group.dataset.pinGroup,hidden=$(name),digits=[...group.querySelectorAll(".pin-digit")];
    const sync=()=>{if(hidden)hidden.value=digits.map(x=>x.value).join("")};
    digits.forEach((input,i)=>{
      input.addEventListener("input",()=>{
        input.value=input.value.replace(/\D/g,"").slice(-1);
        sync();
        if(input.value&&digits[i+1])digits[i+1].focus();
      });
      input.addEventListener("keydown",e=>{
        if(e.key==="Backspace"&&!input.value&&digits[i-1]){
          digits[i-1].focus();digits[i-1].value="";sync();e.preventDefault();
        }
        if(e.key==="ArrowLeft"&&digits[i-1])digits[i-1].focus();
        if(e.key==="ArrowRight"&&digits[i+1])digits[i+1].focus();
        if(e.key==="Enter"){
          e.preventDefault();
          $("pinForm")?.requestSubmit();
        }
      });
      input.addEventListener("paste",e=>{
        const value=(e.clipboardData||window.clipboardData).getData("text").replace(/\D/g,"").slice(0,4);
        if(!value)return;
        e.preventDefault();
        digits.forEach((d,j)=>d.value=value[j]||"");
        sync();
        digits[Math.min(value.length,3)].focus();
      });
    });
  }
}
function setupPinUnlock(){
  const button=$("pinSubmit"),form=$("pinForm");
  if(!button||!form)return;
  button.type="button";
  button.addEventListener("click",e=>{
    e.preventDefault();
    const pin=$("pin"),confirmPin=$("pinConfirm");
    const digits=form.querySelector('[data-pin-group="pin"]');
    if(pin)pin.value=[...(digits?.querySelectorAll(".pin-digit")||[])].map(x=>x.value).join("");
    const confirmGroup=form.querySelector('[data-pin-group="pinConfirm"]');
    if(confirmPin&&confirmGroup)
      confirmPin.value=[...confirmGroup.querySelectorAll(".pin-digit")].map(x=>x.value).join("");
    form.requestSubmit();
  });
}
function setupMessageHandler(){
  const messages=$("messages");if(!messages)return;
  let original=null;
  try{
    Object.defineProperty(messages,"onclick",{
      configurable:true,
      get(){return original},
      set(fn){
        original=typeof fn==="function"?function(e){
          const bubble=e.target.closest(".message-bubble");
          const isControl=e.target.closest("[data-open-picker],[data-add-reaction],[data-toggle-reaction],.reaction-picker");
          if(bubble&&!isControl)return;
          return fn.call(messages,e);
        }:fn;
      }
    });
  }catch(_){}
  messages.addEventListener("contextmenu",e=>{
    const row=e.target.closest("[data-message-id]");if(!row||!original)return;
    e.preventDefault();original.call(messages,e);
  });
  let hold=null;
  messages.addEventListener("pointerdown",e=>{
    const row=e.target.closest("[data-message-id]");
    if(!row||e.target.closest("button,a,audio,video"))return;
    hold={x:e.clientX,y:e.clientY,row};
    hold.timer=setTimeout(()=>{
      if(!hold)return;
      const fake={target:hold.row,clientX:Math.min(innerWidth-220,Math.max(8,hold.x)),clientY:Math.min(innerHeight-80,Math.max(70,hold.y)),preventDefault(){}};
      if(original)original.call(messages,fake);
      hold=null;
    },520);
  },{passive:true});
  ["pointerup","pointercancel","pointermove"].forEach(type=>messages.addEventListener(type,e=>{
    if(!hold)return;
    if(type!=="pointerup"&&(Math.abs(e.clientX-hold.x)>12||Math.abs(e.clientY-hold.y)>12)){
      clearTimeout(hold.timer);hold=null;
    }
    if(type==="pointerup"){clearTimeout(hold.timer);hold=null}
  },{passive:true}));
  messages.addEventListener("click",e=>{
    const open=e.target.closest("[data-open-picker]");
    if(open){
      requestAnimationFrame(()=>{
        const picker=document.querySelector(`[data-picker="${CSS.escape(open.dataset.openPicker)}"]`);
        if(!picker||picker.hidden)return;
        const rect=open.getBoundingClientRect(),width=Math.min(224,innerWidth-16);
        picker.style.width="max-content";picker.style.maxWidth=width+"px";
        picker.style.left=Math.max(8,Math.min(rect.left,innerWidth-width-8))+"px";
        picker.style.top=Math.max(70,Math.min(rect.top-52,innerHeight-70))+"px";
      });
    }
  });
  document.addEventListener("click",e=>{
    if(e.target.closest(".reaction-tools"))return;
    document.querySelectorAll(".reaction-picker").forEach(p=>p.hidden=true);
    const menu=$("messageMenu");if(menu&&!e.target.closest("#messageMenu"))menu.hidden=true;
  });
}
function setupBottomNav(){
  document.querySelectorAll("[data-community-nav]").forEach(btn=>btn.addEventListener("click",()=>{
    const target=btn.dataset.communityNav;
    document.querySelectorAll(".community-nav-item").forEach(x=>x.classList.toggle("is-active",x===btn));
    if(target==="chats"){
      const back=$("backToList");if(back)back.click();
      document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-empty"));
      $("app")?.classList.remove("chat-open");
    }
    if(target==="groups")document.querySelector('[data-view="groups"]')?.click();
    if(target==="discover")document.querySelector('[data-view="discover"]')?.click();
  }));
}
document.addEventListener("DOMContentLoaded",()=>{
  setupPinGroups();
  setupPinUnlock();
  setupMessageHandler();
  setupBottomNav();
  const confirmInput=$("pinConfirm"),wrap=$("pinConfirmWrap");
  if(confirmInput&&wrap){
    const obs=new MutationObserver(()=>{wrap.hidden=confirmInput.hidden});
    obs.observe(confirmInput,{attributes:true,attributeFilter:["hidden"]});
    wrap.hidden=confirmInput.hidden;
  }
});
})();