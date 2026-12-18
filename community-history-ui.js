(()=>{"use strict";
document.addEventListener("DOMContentLoaded",()=>{
 document.querySelectorAll("[data-history-tab]").forEach(btn=>btn.addEventListener("click",()=>{
  const kind=btn.dataset.historyTab;
  document.querySelectorAll("[data-history-tab]").forEach(x=>x.classList.toggle("active",x===btn));
  const calls=document.getElementById("callHistoryList"),videos=document.getElementById("videoHistoryList");
  if(calls)calls.hidden=kind!=="calls";if(videos)videos.hidden=kind!=="videos";
 }));
 document.querySelectorAll('[data-community-nav="history"]').forEach(btn=>btn.addEventListener("click",()=>{
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active",v.id==="view-history"));
  document.getElementById("app")?.classList.remove("chat-open");
  document.querySelectorAll(".community-nav-item").forEach(x=>x.classList.toggle("is-active",x===btn));
 }));
});
})();