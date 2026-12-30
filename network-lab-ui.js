/* Small shared refinements for the existing Network Lab record engine. */
(() => {
"use strict";
function polish(){
 document.querySelectorAll("#exportRecord").forEach(button=>{
  if(button.textContent.trim()!=="Export records")button.textContent="Export records";
  button.setAttribute("aria-label","Export saved records");
 });
 document.querySelectorAll(".toolbar button").forEach(button=>{
  if(button.textContent.includes("↓"))button.textContent=button.textContent.replaceAll("↓","").trim();
 });
}
polish();
const target=document.getElementById("moduleRoot");
if(target)new MutationObserver(polish).observe(target,{childList:true,subtree:true});
})();