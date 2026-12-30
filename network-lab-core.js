/* DEV TOOLBOX Network Lab — local engineering workbench engine.
   Records are stored on this device. No command is executed against a live network. */
(() => {
"use strict";
const root=document.getElementById("moduleRoot");if(!root)return;
const module=root.dataset.module||"topology";
const DB_KEY="devtoolbox_network_lab_records_v2";
const read=()=>{try{const x=JSON.parse(localStorage.getItem(DB_KEY)||"{}");return x&&typeof x==="object"?x:{}}catch(_){return{}}};
const db=read();db[module]=Array.isArray(db[module])?db[module]:[];
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const schema={
topology:{title:"Device register",desc:"Capture device roles, management addresses, interfaces and physical/logical relationships.",fields:[["Device name","name","Core-Router-01"],["Device role","role","Router, Switch, Firewall, AP, Server"],["Management IP","ip","192.168.10.1"],["Location","location","MDF / Rack 01"],["Interface","interface","Gi0/1"],["Connected to","peer","Distribution-SW-01"],["Status","status","Planned, Installed, Verified"],["Notes","notes","Uplink purpose, rack unit, power…"]],cols:["name","role","ip","location","interface","peer","status","notes"]},
vlan:{title:"VLAN register",desc:"Plan segmentation, addressing and switch port intent.",fields:[["VLAN ID","id","10"],["VLAN name","name","STAFF"],["Purpose","purpose","Staff workstations"],["Network / CIDR","network","192.168.10.0/24"],["Gateway","gateway","192.168.10.1"],["Port mode","mode","Access / Trunk"],["Tagged VLANs","tagged","10,20,30"],["Notes","notes","Switch and port assignment…"]],cols:["id","name","purpose","network","gateway","mode","tagged","notes"]},
routing:{title:"Route register",desc:"Record static routes, dynamic routing intent and WAN paths.",fields:[["Destination / CIDR","destination","10.20.0.0/16"],["Next hop","nextHop","192.168.1.254"],["Outgoing interface","iface","ether1"],["Route type","type","Static, Default, OSPF, BGP"],["Distance / metric","metric","1"],["Router / site","site","Branch 01"],["Failover path","backup","LTE backup"],["Notes","notes","Preference and reachability…"]],cols:["destination","nextHop","iface","type","metric","site","backup","notes"]},
firewall:{title:"Firewall policy register",desc:"Write rules with least-privilege scope and a reviewable business reason.",fields:[["Rule name","name","Allow staff DNS"],["Decision","action","Allow / Deny / Reject / Log"],["Source","source","192.168.10.0/24"],["Destination","destination","10.0.0.53"],["Protocol","protocol","TCP / UDP / ICMP"],["Port","port","53"],["Priority","priority","100"],["Business reason","reason","Required for internal name resolution"]],cols:["name","action","source","destination","protocol","port","priority","reason"]},
wireless:{title:"Wireless site survey",desc:"Plan AP placement, channel use, security and coverage notes.",fields:[["Access point","name","AP-Floor-01"],["Location","location","Reception"],["SSID","ssid","Staff-WiFi"],["Band","band","2.4 / 5 / 6 GHz"],["Channel","channel","36"],["Channel width","width","20 / 40 / 80 MHz"],["Security","security","WPA3 / WPA2-Enterprise"],["VLAN","vlan","20"],["Coverage notes","notes","Walls, interference, mounting height…"]],cols:["name","location","ssid","band","channel","width","security","vlan","notes"]},
services:{title:"Infrastructure services",desc:"Track DHCP scopes, reservations, DNS records and core service dependencies.",fields:[["Service name","name","DHCP - Staff"],["Service type","type","DHCP / DNS / NTP / RADIUS / Syslog"],["Scope / hostname","scope","192.168.10.0/24"],["Start / value","start","192.168.10.50"],["End / target","end","192.168.10.220"],["Gateway / TTL","gateway","192.168.10.1"],["DNS servers","dns","1.1.1.1, 8.8.8.8"],["Notes","notes","Lease duration, domain, MAC…"]],cols:["name","type","scope","start","end","gateway","dns","notes"]},
troubleshoot:{title:"Incident workbench",desc:"Capture symptoms, evidence, isolation steps and corrective actions.",fields:[["Incident title","title","Branch users cannot reach internet"],["Site / device","device","Branch router / Site A"],["OSI layer","layer","Physical / Data Link / Network / Transport / Application"],["Symptom","symptom","No link / No IP / DNS / Loss / Latency"],["Severity","severity","Low / Medium / High / Critical"],["Evidence collected","evidence","Link status, IP config, ping, traceroute…"],["Likely cause","cause","Document evidence-backed hypothesis"],["Resolution / next step","resolution","Corrective action and validation"]],cols:["title","device","layer","symptom","severity","evidence","cause","resolution"]},
subnet:{title:"Subnet plan",desc:"Calculate IPv4 network boundaries, usable addresses and capacity.",fields:[["Network / CIDR","cidr","192.168.10.0/24"],["Subnet name","name","Staff LAN"],["Purpose","purpose","Office users"],["Gateway","gateway","192.168.10.1"],["VLAN ID","vlan","10"],["DHCP range","range","192.168.10.50–192.168.10.220"],["Notes","notes","Reservations and exclusions…"]],cols:["cidr","name","purpose","gateway","vlan","range","notes"]},
commands:{title:"Command reference",desc:"Search verified diagnostic commands by platform and task.",fields:[],cols:[]}
};
const commands=[
["Cisco IOS / IOS XE","show ip interface brief","Interface state and assigned addresses","Interfaces"],
["Cisco IOS / IOS XE","show ip route","Routing table and selected paths","Routing"],
["Cisco IOS / IOS XE","show vlan brief","VLAN inventory","Switching"],
["Cisco IOS / IOS XE","show interfaces trunk","Trunk state and allowed VLANs","Switching"],
["Cisco IOS / IOS XE","show mac address-table","Learned MAC addresses","Switching"],
["Cisco IOS / IOS XE","show spanning-tree","Spanning Tree state","Switching"],
["MikroTik RouterOS","/interface print","Interface inventory and state","Interfaces"],
["MikroTik RouterOS","/ip address print","Configured IP addresses","Addressing"],
["MikroTik RouterOS","/ip route print detail","Route table details","Routing"],
["MikroTik RouterOS","/ip firewall filter print stats","Firewall rules and counters","Security"],
["MikroTik RouterOS","/ip dhcp-server lease print","DHCP leases","Services"],
["Linux","ip -br address","Concise interface and address view","Addressing"],
["Linux","ip route get 1.1.1.1","Kernel route selection for destination","Routing"],
["Linux","ss -tulpn","Listening TCP/UDP sockets","Services"],
["Linux","resolvectl status","Resolver and DNS configuration","Services"],
["Linux","ping -c 4 1.1.1.1","Basic reachability and packet loss","Diagnostics"],
["Windows","ipconfig /all","IP, DHCP, DNS and adapter details","Addressing"],
["Windows","route print","Windows routing table","Routing"],
["Windows","tracert 1.1.1.1","Path to a destination","Diagnostics"],
["Windows","nslookup example.com","DNS resolution test","Services"],
["Juniper Junos","show interfaces terse","Interface status and addressing","Interfaces"],
["Juniper Junos","show route","Routing table","Routing"],
["Juniper Junos","show vlans","VLAN configuration summary","Switching"]
];
const intIP=s=>{const p=s.split(".").map(Number);if(p.length!==4||p.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error("Enter a valid IPv4 address.");return p.reduce((a,n)=>(a*256+n)>>>0,0)};
const ip=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255].join(".");
function subnet(c){const m=String(c).trim().match(/^(\d{1,3}(?:\.\d{1,3}){3})\/(\d|[12]\d|3[0-2])$/);if(!m)throw Error("Use IPv4 CIDR, for example 192.168.10.0/24.");const raw=intIP(m[1]),bits=+m[2],mask=bits===0?0:(0xffffffff<<(32-bits))>>>0,net=(raw&mask)>>>0,bcast=(net|(~mask>>>0))>>>0,total=2**(32-bits),hosts=bits>=31?total:Math.max(0,total-2);return{network:ip(net),prefix:bits,mask:ip(mask),wildcard:ip((~mask)>>>0),first:bits>=31?ip(net):ip(net+1),last:bits>=31?ip(bcast):ip(bcast-1),broadcast:ip(bcast),total,hosts}}
function save(){try{localStorage.setItem(DB_KEY,JSON.stringify(db));}catch(e){notify("Storage is full. Export records and remove older entries.",true);return}renderTable();notify("Record saved on this device.");}
function notify(msg,bad=false){let n=document.getElementById("labToast");if(!n){n=document.createElement("div");n.id="labToast";n.className="lab-toast";document.body.append(n)}n.textContent=msg;n.dataset.bad=bad?"1":"0";n.classList.add("show");clearTimeout(n._t);n._t=setTimeout(()=>n.classList.remove("show"),2600)}
function input(f){return `<label class="lab-field"><span>${esc(f[0])}</span><input id="f_${esc(f[1])}" name="${esc(f[1])}" placeholder="${esc(f[2])}" autocomplete="off"></label>`}
function renderTable(){
 const target=document.getElementById("labRecords");if(!target)return;
 const list=db[module];const count=document.getElementById("labRecordCount");if(count)count.textContent=`${list.length} SAVED`;
 if(!list.length){target.innerHTML='<div class="lab-empty"><span class="lab-empty-icon">▤</span><strong>No records yet</strong><p>Your saved engineering entries will appear here.</p></div>';return}
 const cols=schema[module].cols;
 target.innerHTML=`<div class="lab-table-scroll"><table><thead><tr>${cols.map(k=>`<th>${esc(k.replace(/[A-Z]/g,x=>" "+x).toUpperCase())}</th>`).join("")}<th>MANAGE</th></tr></thead><tbody>${list.map((r,i)=>`<tr>${cols.map(k=>`<td>${esc(r[k]||"—")}</td>`).join("")}<td><button class="lab-delete" type="button" data-delete="${i}" aria-label="Delete record ${i+1}">Delete</button></td></tr>`).join("")}</tbody></table></div>`;
 target.querySelectorAll("[data-delete]").forEach(b=>b.addEventListener("click",()=>{if(!confirm("Delete this saved record?"))return;list.splice(Number(b.dataset.delete),1);save()}));
}
function download(name,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
function renderCommands(){
 const q=(document.getElementById("commandSearch")?.value||"").toLowerCase(),platform=document.getElementById("commandPlatform")?.value||"All";
 const rows=commands.filter(r=>(platform==="All"||r[0]===platform)&&r.join(" ").toLowerCase().includes(q));
 document.getElementById("labRecords").innerHTML=rows.length?`<div class="lab-command-list">${rows.map(r=>`<article class="lab-command"><div><span>${esc(r[0])} · ${esc(r[3])}</span><code>${esc(r[1])}</code><p>${esc(r[2])}</p></div><button type="button" data-copy="${esc(r[1])}">Copy</button></article>`).join("")}</div>`:'<div class="lab-empty">No matching commands. Try another keyword or platform.</div>';
 document.querySelectorAll("[data-copy]").forEach(b=>b.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);notify("Command copied.")}catch(_){notify("Clipboard access is unavailable in this browser.",true)}}));
}
function renderSubnet(){
 const val=document.getElementById("f_cidr")?.value||"";
 const box=document.getElementById("subnetResult");if(!box)return;
 if(!val){box.innerHTML="Enter an IPv4 CIDR block to calculate the address plan.";return}
 try{const x=subnet(val);box.innerHTML=`<div class="lab-result-grid">${Object.entries({"Network":`${x.network}/${x.prefix}`,"Subnet mask":x.mask,"Wildcard mask":x.wildcard,"Total addresses":x.total.toLocaleString(),"Usable hosts":x.hosts.toLocaleString(),"First usable":x.first,"Last usable":x.last,"Broadcast":x.broadcast}).map(([k,v])=>`<div><span>${k}</span><strong>${v}</strong></div>`).join("")}</div>`}catch(e){box.textContent=e.message}
}
function render(){
 const spec=schema[module];if(!spec){root.innerHTML="<p>Unknown Network Lab module.</p>";return}
 if(module==="commands"){
 root.innerHTML=`<div class="lab-module-head"><div><span class="lab-overline">FIELD REFERENCE</span><h2>Command library</h2><p>${esc(spec.desc)}</p></div><span class="lab-local">READ-ONLY REFERENCE</span></div><div class="lab-command-filters"><input id="commandSearch" placeholder="Search command, task or keyword"><select id="commandPlatform"><option>All</option>${[...new Set(commands.map(r=>r[0]))].map(x=>`<option>${esc(x)}</option>`).join("")}</select></div><div id="labRecords"></div><div class="lab-callout">Commands are references only. Confirm syntax against the exact device/software version. Review sensitive output before sharing it.</div>`;
 document.getElementById("commandSearch").addEventListener("input",renderCommands);document.getElementById("commandPlatform").addEventListener("change",renderCommands);renderCommands();return;
 }
 root.innerHTML=`<div class="lab-module-head"><div><span class="lab-overline">ENGINEERING REGISTER</span><h2>${esc(spec.title)}</h2><p>${esc(spec.desc)}</p></div><span class="lab-local">LOCAL SAVE</span></div>
 <form id="labForm" class="lab-form">${spec.fields.map(input).join("")}${module==="subnet"?'<div class="lab-subnet-output" id="subnetResult">Enter a CIDR block to calculate the subnet.</div>':""}<div class="lab-form-actions"><button class="lab-save" type="submit">Save record</button><button class="lab-clear" type="reset">Clear fields</button><button class="lab-export" type="button" id="labExport">Export JSON</button></div></form>
 <div class="lab-record-heading"><div><span class="lab-overline">PROJECT DATA</span><h3>Saved records</h3></div><span id="labRecordCount">0 SAVED</span></div><div id="labRecords"></div>
 <div class="lab-callout">Records stay in this browser on this device. Export a backup before clearing browser data. Nothing here changes a live router, switch or firewall.</div>`;
 const form=document.getElementById("labForm");
 if(module==="subnet")document.getElementById("f_cidr").addEventListener("input",renderSubnet);
 form.addEventListener("submit",e=>{e.preventDefault();const r={};spec.fields.forEach(f=>r[f[1]]=document.getElementById("f_"+f[1]).value.trim());const required=spec.fields.slice(0,2).map(f=>f[1]);if(required.some(k=>!r[k])){notify("Complete the first two fields before saving.",true);return}if(module==="subnet"){try{r.calculation=subnet(r.cidr)}catch(err){notify(err.message,true);return}}r.id=crypto.randomUUID?crypto.randomUUID():String(Date.now());r.createdAt=new Date().toISOString();db[module].unshift(r);save();form.reset();if(module==="subnet")renderSubnet()});
 document.getElementById("labExport").addEventListener("click",()=>download(`devtoolbox-network-${module}.json`,{module,exportedAt:new Date().toISOString(),records:db[module]}));
 form.querySelector('[type="reset"]').addEventListener("click",()=>setTimeout(()=>module==="subnet"&&renderSubnet(),0));
 renderTable();
}
render();
})();