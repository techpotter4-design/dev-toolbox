(() => {
  "use strict";
  const SUPABASE_URL="https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const TOOL_ID="566f4f03-7403-4cb3-a24c-d5ac17f9801f";
  const TOOL_PRICE=100, TOOL_DAYS=7, $=s=>document.querySelector(s);
  const state={client:null,user:null,scan:null,findings:[],filter:"all",saving:false};
  const samples={
    javascript:`function getUser(userId) {\n  var query = "SELECT * FROM users WHERE id = '" + userId + "'";\n  const html = "<div>" + user.name + "</div>";\n  document.getElementById("profile").innerHTML = html;\n  if (userId == null) {\n    console.log("Missing user id");\n  }\n  return eval(query);\n}`,
    python:`import os\nimport pickle\n\ndef run_command(user_input):\n    data = pickle.loads(user_input)\n    result = os.system("echo " + user_input)\n    try:\n        return eval(user_input)\n    except:\n        print("failed")\n        return result`,
    html:`<form>\n  <input name="email">\n  <button>Send</button>\n</form>\n<a href="https://example.com" target="_blank">Open</a>\n<img src="avatar.png">`,
    sql:`SELECT * FROM accounts;\n-- user supplied filter\nSELECT * FROM users WHERE name = ' + input_name + ';`,
    typescript:`function findUser(id: any) {\n  const apiKey = "sk_live_example_secret";\n  if (id == null) {\n    console.log("missing");\n  }\n  return eval("users[" + id + "]");\n}`,
    css:`.card {\n  color: red !important;\n  color: blue !important;\n}`,
    json:`{\n  "name": "Example",\n  "enabled": true,\n}`
  };
  function toast(msg,bad=false){const n=$("#toast");n.textContent=msg;n.style.background=bad?"#ffd0d2":"#d2f5a7";n.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>n.classList.remove("show"),3200)}
  function setAccess(t,d,b,disabled=false){$("#accessTitle").textContent=t;$("#accessDescription").textContent=d;$("#unlockButton").textContent=b;$("#unlockButton").disabled=disabled}
  function editorStats(){const s=$("#sourceCode").value,n=s?s.split("\n").length:0;$("#codeStats").textContent=`${n} lines · ${s.length} characters`;$("#lineNumbers").textContent=Array.from({length:Math.max(n,1)},(_,i)=>i+1).join("\n")}
  function detect(code){if(/^\s*[\[{]/.test(code)){try{JSON.parse(code);return"json"}catch{}}if(/^\s*(def |import |from |class )/m.test(code))return"python";if(/<(?:!doctype|html|head|body|div|form|script)\b/i.test(code))return"html";if(/^\s*(?:SELECT|INSERT|UPDATE|CREATE|ALTER|DELETE)\b/im.test(code))return"sql";if(/^\s*[\w.#:[\]-]+\s*\{[^}]*:/m.test(code))return"css";if(/:\s*(?:string|number|boolean|any)\b/.test(code))return"typescript";return"javascript"}
  function inspect(source,requested){
    const code=source.replace(/\r\n?/g,"\n"),lines=code.split("\n"),lang=requested==="auto"?detect(code):requested,found=[];
    const add=(severity,category,title,line,description,fix)=>{
      const safeLine=Math.max(1,Math.min(lines.length,line||1));
      const key=category+":"+safeLine+":"+title;
      if(found.some(f=>f._key===key))return;
      found.push({severity,category,title,line:safeLine,description,fix,snippet:(lines[safeLine-1]||"").trim().slice(0,220),_key:key});
    };
    const rule=(re,severity,category,title,description,fix,ignore)=>lines.forEach((line,i)=>{
      re.lastIndex=0;
      if(re.test(line)&&!(ignore&&ignore(line,i)))add(severity,category,title,i+1,description,fix);
    });

    // Cross-language security and maintainability checks.
    rule(/(?:api[_-]?key|secret|access[_-]?token|password)\s*[:=]\s*["'][^"']{8,}["']/i,"critical","secrets","Possible hard-coded credential","A credential-like variable appears to contain a literal secret.","Move secrets to a server-side secret store or environment configuration. Rotate any real credential that was exposed.");
    rule(/\b(?:sk_live_|sk_test_|sb_secret_|service_role)\w*/i,"critical","secrets","Secret-like token in source","The source contains a pattern associated with private credentials.","Treat this value as compromised if genuine. Revoke or rotate it and keep privileged keys on trusted servers only.");
    rule(/\beval\s*\(/,"high","dynamic-execution","Dynamic code evaluation","Evaluating a string as code can turn untrusted input into executable logic.","Avoid eval. Use explicit parsing, safe data structures and allowlisted operations.");

    if(["javascript","typescript"].includes(lang)){
      rule(/\binnerHTML\s*=/,"high","dom-xss","HTML injection sink","Assigning content to innerHTML can create XSS if the value contains untrusted data.","Prefer textContent for plain text. If HTML is required, use a maintained sanitizer and strict content policy.");
      rule(/\bdocument\.write\s*\(/,"high","dom-xss","document.write usage","document.write can inject or replace document markup.","Build DOM nodes with createElement and textContent instead.");
      rule(/(^|[^=!])==(?!=)/,"low","correctness","Loose equality comparison","Loose equality performs type coercion and may produce surprising comparisons.","Use strict equality (===) where coercion is not intentional.",l=>l.includes("//"));
      rule(/\bvar\s+/,"low","maintainability","Legacy var declaration","var has function scope and can lead to accidental variable reuse.","Prefer const by default and let when reassignment is required.");
      rule(/\bconsole\.(?:log|debug|info)\s*\(/,"info","debug-output","Debug logging left in source","Debug output may expose internal values or clutter production logs. This is informational, not automatically a defect.","Remove unnecessary logs or use a controlled logger.");
      rule(/:\s*any\b|<any>/,"medium","typing","Unrestricted any type","The any type disables useful static checking at this boundary.","Use a precise type, unknown plus validation, or a narrow generic.");

      // Contextual correctness rules: these inspect surrounding syntax, not isolated keywords.
      const loopRe=/for\s*\(\s*(?:(?:let|const|var)\s+)?([A-Za-z_$][\w$]*)\s*=\s*[^;]*;\s*\1\s*<=\s*([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\.length\s*;/g;
      let match;
      while((match=loopRe.exec(code))!==null){
        const line=code.slice(0,match.index).split("\n").length;
        add("medium","array-bounds","Loop may access past the end of an array",line,"The loop uses <= with an array's length. Array indexes end at length - 1, so the final iteration can read an undefined element or write outside the array.","Use < array.length for a zero-based array loop, and add a test for the first and last elements.");
      }
      const conditionalRe=/(?:if|while)\s*\([^\n)]*(?<![=!<>])=(?!=|>)[^\n)]*\)/g;
      while((match=conditionalRe.exec(code))!==null){
        const line=code.slice(0,match.index).split("\n").length;
        add("high","assignment-condition","Assignment used inside a condition",line,"A single = assigns a value instead of comparing two values. The condition may therefore change program state and evaluate based on the assigned value.","If comparison is intended, use ===. If assignment is intentional, move it outside the condition and make that intent explicit.");
      }
      const averageRe=/return\s+[^;\n]+\/\s*([A-Za-z_$][\w$]*)\.length\s*;?/g;
      while((match=averageRe.exec(code))!==null){
        const arrayName=match[1],before=code.slice(Math.max(0,code.lastIndex-900),match.index);
        const functionStart=Math.max(before.lastIndexOf("function "),before.lastIndexOf("=>"));
        const context=before.slice(functionStart<0?0:functionStart);
        const hasEmptyGuard=new RegExp(`(?:${arrayName}\\.length\\s*===?\\s*0|!${arrayName}\\.length|${arrayName}\\.length\\s*<\\s*1)`).test(context);
        if(!hasEmptyGuard){
          const line=code.slice(0,match.index).split("\n").length;
          add("medium","division-by-zero","Average calculation has no empty-array guard",line,`The expression divides by ${arrayName}.length. If the array is empty, its length is zero and the result becomes NaN or Infinity instead of a meaningful average.`,"Handle an empty array before dividing, for example by returning 0, null, or a clearly documented error.");
        }
      }
      rule(/\.split\(\s*["']\s+["']\s*\)/,"medium","string-tokenization","Word splitting may miscount whitespace","Splitting on one literal space can count empty entries for empty strings and repeated spaces, tabs or newlines.","Trim the input, handle an empty string, then split on a whitespace pattern such as /\\s+/.");
      rule(/\.split\(\s*["'] ["']\s*\)/,"medium","string-tokenization","Word splitting may miscount whitespace","Splitting on one literal space can count empty entries for empty strings and repeated spaces, tabs or newlines.","Trim the input, return 0 for empty input, then split on /\\s+/.");
    }

    if(lang==="python"){
      rule(/^\s*except\s*:/,"medium","error-handling","Bare except clause","A bare except catches nearly every exception, including process-control signals.","Catch expected exception classes and handle unexpected failures separately.");
      rule(/\bexec\s*\(/,"high","dynamic-execution","Dynamic code execution","Executing dynamically constructed Python code can allow untrusted input to run.","Replace dynamic execution with explicit parsing and allowlisted operations.");
      rule(/\bpickle\.loads?\s*\(/,"high","unsafe-deserialization","Pickle deserialization","Untrusted pickle data can execute code during deserialization.","Never unpickle untrusted data. Use a safe format such as JSON with schema validation.");
      rule(/\bshell\s*=\s*True/,"high","command-injection","Shell execution enabled","Untrusted input passed to a shell command can create command-injection risk.","Avoid shell=True; pass an argument array and validate each argument.");
      rule(/^\s*print\s*\(/,"info","debug-output","Print statement in application code","Print output may expose sensitive values or create noisy production logs.","Use controlled structured logging and never log secrets.");
      rule(/==\s*None\b/,"low","correctness","None comparison style","Python None checks should use identity comparison.","Use `is None` or `is not None`.");
    }
    if(lang==="html"){
      rule(/target\s*=\s*["']_blank["']/i,"medium","link-security","New-tab link needs rel protection","A link opens a new tab; check that it includes rel=noopener noreferrer.","Add rel=\"noopener noreferrer\" to links using target=\"_blank\".",l=>/\brel\s*=\s*["'][^"']*noopener/i.test(l));
      rule(/<input\b(?![^>]*\btype\s*=)/i,"low","accessibility","Input without explicit type","An input without a type defaults to text.","Set an explicit input type and add an associated accessible label.");
      rule(/<img\b(?![^>]*\balt\s*=)/i,"medium","accessibility","Image without alt attribute","Images without alternative text can be inaccessible to screen-reader users.","Provide meaningful alt text, or alt=\"\" for decorative images.");
    }
    if(lang==="css")rule(/!important\b/g,"low","maintainability","Important override","Frequent !important declarations can make the cascade difficult to maintain.","Prefer clearer selector structure, component scope and design tokens.");
    if(lang==="sql"){
      rule(/\bSELECT\s+\*/i,"low","maintainability","SELECT * usage","Selecting every column increases coupling and may retrieve unnecessary data.","Select only the columns the operation needs.");
      rule(/\b(?:DROP|TRUNCATE)\s+TABLE\b/i,"high","destructive-sql","Destructive SQL statement","This statement can remove table data or structure if executed.","Verify the target, use an approved migration/review and confirm backups before execution.");
      rule(/(?:\+\s*(?:input|request|user)|\$\{(?:input|request|user)|%\s*\(\s*(?:input|user))/i,"high","sql-injection","Possible query string concatenation","The line appears to mix user-controlled values into a SQL statement.","Use parameterized queries and bind values separately; never concatenate untrusted input into SQL.");
    }
    if(lang==="json"){
      try{JSON.parse(code)}catch(e){const m=String(e.message).match(/position\s+(\d+)/i),pos=m?Number(m[1]):0,line=code.slice(0,pos).split("\n").length;add("high","syntax","Invalid JSON syntax",line,"The browser parser reports: "+String(e.message).slice(0,130),"Check commas, quotation marks, brackets and trailing commas.")}
    }
    if(!found.length)add("info","review","No matching patterns detected",1,"The current rule set did not detect any known patterns. This does not prove the code is bug-free.","Run the project's compiler, tests, dependency checks and a context-aware security review.");
    found.forEach(f=>delete f._key);
    const counts={critical:0,high:0,medium:0,low:0,info:0};found.forEach(f=>counts[f.severity]++);
    const score=Math.max(0,100-counts.critical*28-counts.high*16-counts.medium*8-counts.low*3);
    return{language:lang,findings:found,counts,score,lines:lines.length,characters:code.length};
  }
  function render(){const list=$("#findingsList"),rows=state.findings.filter(f=>state.filter==="all"||f.severity===state.filter||(state.filter==="low"&&f.severity==="info"));list.replaceChildren();if(!rows.length){const p=document.createElement("p");p.className="empty";p.textContent="No findings in this filter.";list.append(p);return}
    rows.forEach(f=>{const a=document.createElement("article");a.className="finding";const top=document.createElement("div");top.className="finding-top";const pill=document.createElement("span");pill.className="pill "+f.severity;pill.textContent=f.severity.toUpperCase();const title=document.createElement("b");title.className="finding-title";title.textContent=f.title;const loc=document.createElement("span");loc.className="finding-loc";loc.textContent=`LINE ${f.line} · ${f.category.toUpperCase()}`;top.append(pill,title,loc);const body=document.createElement("div");body.className="finding-body";for(const [label,text] of [["WHY IT WAS FLAGGED",f.description],["RECOMMENDED ACTION",f.fix]]){const p=document.createElement("p"),b=document.createElement("strong");b.textContent=label;p.append(b,document.createTextNode(text));body.append(p)}if(f.snippet){const c=document.createElement("code");c.className="finding-code";c.textContent=f.snippet;body.append(c)}a.append(top,body);list.append(a)});
  }
  function updateCounts(result){const c=result.counts,deg=result.score*3.6;$("#qualityScore").textContent=result.score;$("#scoreRing").style.background=`conic-gradient(var(--accent) ${deg}deg,#2a3944 ${deg}deg)`;$("#scoreLabel").textContent=result.score>=90?"Strong signal":result.score>=70?"Review recommended":result.score>=40?"Needs attention":"High-risk signals";$("#scoreDescription").textContent="Heuristic indicator based on detected patterns, not a formal security rating.";["critical","high","medium"].forEach(k=>$("#"+k+"Count").textContent=c[k]);$("#lowCount").textContent=c.low+c.info;$("#allCount").textContent=result.findings.length;["critical","high","medium"].forEach(k=>$("#"+k+"Filter").textContent=c[k]);$("#lowFilter").textContent=c.low+c.info;
  }
  function runScan(){const source=$("#sourceCode").value;if(!source.trim()){const e=$("#scanError");e.textContent="Add source code before running an inspection.";e.hidden=false;return}if(source.length>250000){const e=$("#scanError");e.textContent="The inspection limit is 250,000 characters. Split large files into smaller sections.";e.hidden=false;return}$("#scanError").hidden=true;$("#scanButton").disabled=true;$("#scanButton").textContent="Inspecting…";$("#engineStatus").textContent="● Inspecting source locally…";setTimeout(()=>{try{const r=inspect(source,$("#language").value);state.findings=r.findings;state.scan={...r,fileName:$("#fileName").value.trim()||"untitled"};updateCounts(r);render();$("#findingsSummary").textContent=`${r.findings.length} finding(s) · ${r.lines} lines · ${r.language.toUpperCase()} · ${r.characters} characters`;
      $("#saveReport").disabled=false;$("#exportReport").disabled=false;$("#engineStatus").textContent=`● Inspection complete · ${r.findings.length} finding(s)`;toast("Local inspection complete.")}catch(e){console.error(e);toast("Inspection failed. Check the source and retry.",true)}finally{$("#scanButton").disabled=false;$("#scanButton").textContent="Run inspection ↗"}},60)}
  function exportReport(){if(!state.scan)return;const s=state.scan,report={product:"DEV TOOLBOX / Bug Hunt",exported_at:new Date().toISOString(),file_name:s.fileName,language:s.language,summary:{score:s.score,counts:s.counts,lines:s.lines},findings:s.findings};const blob=new Blob([JSON.stringify(report,null,2)],{type:"application/json"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`bug-hunt-${Date.now()}.json`;document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url)}
  async function saveReport(){if(!state.scan||state.saving)return;state.saving=true;$("#saveReport").disabled=true;$("#saveReport").textContent="Saving…";try{const s=state.scan,stored=s.findings.map(({severity,category,title,line,description,fix})=>({severity,category,title,line,description,recommendation:fix}));const {error}=await state.client.rpc("bug_hunt_save_scan",{p_file_name:s.fileName,p_language:s.language,p_line_count:s.lines,p_findings:stored,p_summary:{score:s.score,counts:s.counts,total:s.findings.length}});if(error)throw error;toast("Report metadata saved to your private cloud history.");await loadHistory()}catch(e){console.error(e);toast("Could not save report: "+(e.message||"database unavailable"),true)}finally{state.saving=false;$("#saveReport").disabled=false;$("#saveReport").textContent="Save report ↗"}}
  async function loadHistory(){const host=$("#historyList");host.textContent="Loading saved inspections…";const {data,error}=await state.client.from("bug_hunt_scans").select("id,file_name,language,line_count,summary,created_at").order("created_at",{ascending:false}).limit(20);if(error)throw error;host.replaceChildren();if(!data.length){host.textContent="No saved inspections yet. Save a report to see it here.";return}data.forEach(row=>{const item=document.createElement("div");item.className="history-row";const info=document.createElement("div"),b=document.createElement("strong"),small=document.createElement("small");b.textContent=row.file_name;small.textContent=`${row.language.toUpperCase()} · ${row.line_count} lines · ${new Date(row.created_at).toLocaleString()}`;info.append(b,small);const stats=document.createElement("span");stats.className="history-stats";stats.textContent=`${row.summary?.total??0} FLAGS · SCORE ${row.summary?.score??"—"}`;const del=document.createElement("button");del.className="delete";del.textContent="Delete";del.addEventListener("click",()=>deleteHistory(row.id));item.append(info,stats,del);host.append(item)})}
  async function deleteHistory(id){if(!confirm("Delete this saved inspection report?"))return;const {error}=await state.client.from("bug_hunt_scans").delete().eq("id",id);if(error){toast(error.message,true);return}toast("Saved report deleted.");await loadHistory()}
  async function loadAccess(){const {data,error}=await state.client.rpc("wallet_list_my_active_unlocks");if(error)throw error;const active=(Array.isArray(data)?data:[]).find(x=>x.tool_id===TOOL_ID&&new Date(x.expires_at).getTime()>Date.now());if(active){const end=new Date(active.expires_at).getTime(),now=Date.now(),start=end-TOOL_DAYS*86400000,remaining=Math.max(0,Math.min(7,Math.ceil((end-now)/86400000)));$("#accessPanel").hidden=true;$("#workspace").hidden=false;$("#accessUntil").textContent=`ACCESS EXPIRES ${new Date(active.expires_at).toLocaleDateString()}`;$("#daysRemaining").textContent=`${remaining} DAY${remaining===1?"":"S"} LEFT`;$("#weekMeter").style.width=`${Math.max(0,Math.min(100,((end-now)/(end-start))*100))}%`;$("#billingText").textContent="100 coins were deducted once at unlock. The pass provides unlimited inspections for seven days; no coins are deducted per scan.";await loadHistory();return}
    const {data:wallet,error:walletError}=await state.client.rpc("wallet_get_my_balance");if(walletError)throw walletError;const balance=Number(wallet?.balance_available??0);setAccess("Unlock Bug Hunt",`A seven-day pass costs ${TOOL_PRICE} coins. Your available balance is ${balance.toLocaleString()} coins. The full weekly fee is charged once when you unlock.`,balance>=TOOL_PRICE?"Unlock for 100 coins":"Get coins ↗");$("#unlockButton").dataset.action=balance>=TOOL_PRICE?"unlock":"wallet";$("#accessPanel").hidden=false;$("#workspace").hidden=true;
  }
  async function unlock(){const btn=$("#unlockButton");if(btn.disabled)return;btn.disabled=true;btn.textContent="Processing wallet…";try{const {data,error}=await state.client.rpc("wallet_unlock_tool",{p_tool_id:TOOL_ID});if(error)throw error;if(!data?.success&&data?.insufficient_coins){setAccess("Insufficient coin balance",`This pass costs ${Number(data.required??TOOL_PRICE)} coins. Your available balance is ${Number(data.balance??0)} coins.`,"Get coins ↗");btn.dataset.action="wallet";return}if(!data?.success)throw new Error("Wallet did not confirm the unlock.");toast(data.already_unlocked?"Your Bug Hunt access is already active.":"100 coins deducted. Bug Hunt unlocked for seven days.");await loadAccess()}catch(e){console.error(e);setAccess("Unlock could not be completed",e.message||"Please retry.","Retry unlock");btn.dataset.action="unlock"}}
  async function init(){$("#year").textContent=new Date().getFullYear();editorStats();if(!window.supabase?.createClient)throw new Error("Supabase client library did not load.");state.client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});const {data,error}=await state.client.auth.getSession();if(error||!data?.session){location.replace("index.html");return}state.user=data.session.user;$("#sessionLabel").textContent="AUTHENTICATED";state.client.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"||!session)location.replace("index.html")});await loadAccess();$("#unlockButton").addEventListener("click",()=>{if($("#unlockButton").dataset.action==="wallet")location.href="wallet.html";else unlock()});$("#sourceCode").addEventListener("input",editorStats);$("#sourceCode").addEventListener("scroll",()=>{$("#lineNumbers").scrollTop=$("#sourceCode").scrollTop});$("#loadSample").addEventListener("click",()=>{const lang=$("#language").value==="auto"?"javascript":$("#language").value;$("#sourceCode").value=samples[lang]||samples.javascript;$("#fileName").value="sample."+({javascript:"js",typescript:"ts",python:"py",html:"html",css:"css",sql:"sql",json:"json"}[lang]||"txt");editorStats()});$("#clearCode").addEventListener("click",()=>{$("#sourceCode").value="";editorStats();$("#sourceCode").focus()});$("#scanButton").addEventListener("click",runScan);$("#exportReport").addEventListener("click",exportReport);$("#saveReport").addEventListener("click",saveReport);$("#refreshHistory").addEventListener("click",()=>loadHistory().catch(e=>toast(e.message,true)));document.querySelectorAll(".filter").forEach(b=>b.addEventListener("click",()=>{state.filter=b.dataset.filter;document.querySelectorAll(".filter").forEach(x=>x.classList.toggle("active",x===b));render()}))}
  document.addEventListener("DOMContentLoaded",()=>init().catch(e=>{console.error(e);$("#sessionLabel").textContent="CONNECTION ERROR";setAccess("Could not connect to DEV TOOLBOX",e.message||"Check your connection and reload.","Reload page");$("#unlockButton").addEventListener("click",()=>location.reload())}));
})();
