/* DEVTOOLBOX worker: cache public app shell only, never auth or user data. */
"use strict";
const CACHE="devtoolbox-shell-v3",OFFLINE="/offline.html";
const SHELL=["/","/index.html","/index.css","/index.js","/manifest.json","/favicon.svg","/icon-192.png","/icon-512.png",OFFLINE];
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const c=await caches.open(CACHE);
 await Promise.all(SHELL.map(async p=>{try{const r=await fetch(p,{cache:"reload"});if(r.ok)await c.put(p,r);}catch(_){}}));
 await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 const keys=await caches.keys();await Promise.all(keys.filter(k=>k.startsWith("devtoolbox-")&&k!==CACHE).map(k=>caches.delete(k)));await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
 const r=event.request;if(r.method!=="GET")return;const u=new URL(r.url);if(u.origin!==location.origin)return;
 if(/\/(?:auth|rest|storage|functions)\//.test(u.pathname))return;
 if(r.mode==="navigate"){event.respondWith((async()=>{try{return await fetch(r);}catch(_){return await caches.match(OFFLINE)||new Response("Offline. Reconnect to access DEVTOOLBOX.",{status:503});}})());return;}
 if(/\.(?:css|js|json|svg|png|webp|ico|woff2?)$/i.test(u.pathname))event.respondWith((async()=>{
  const old=await caches.match(r);try{const fresh=await fetch(r);if(fresh.ok&&fresh.type==="basic")(await caches.open(CACHE)).put(r,fresh.clone());return fresh;}catch(_){return old||Response.error();}
 })());
});
self.addEventListener("push",event=>{
 let d={};try{if(event.data)d=event.data.json();}catch(_){}
 event.waitUntil(self.registration.showNotification(d.title||"DEVTOOLBOX",{body:d.body||"You have a new Community notification.",icon:d.icon||"/icon-192.png",badge:d.badge||"/icon-192.png",tag:d.tag||"devtoolbox-notification",data:{url:d.url||"/community.html",conversation_id:d.conversation_id||null}}));
});
self.addEventListener("notificationclick",event=>{
 event.notification.close();const d=event.notification.data||{},target=new URL(d.url||"/community.html",self.location.origin);if(d.conversation_id)target.searchParams.set("conversation",d.conversation_id);
 event.waitUntil((async()=>{const wins=await clients.matchAll({type:"window",includeUncontrolled:true});for(const c of wins)if("focus"in c){await c.navigate(target.href);return c.focus();}return clients.openWindow(target.href);})());
});