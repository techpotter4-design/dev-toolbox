(()=>{"use strict";
const URL="https://xrkqcvhjbpwlimchkodo.supabase.co",KEY="sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
const db=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true}});
const $=id=>document.getElementById(id),esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let me,group,role="member";
function status(s){$("roomStatus").textContent=s}
async function init(){
 const auth=await db.auth.getUser();me=auth.data.user;if(!me){location.href="index.html";return}
 const id=new URLSearchParams(location.search).get("id");if(!id){status("No group was selected.");return}
 const [g,p]=await Promise.all([db.from("community_conversations").select("*").eq("id",id).eq("kind","group").single(),db.from("community_participants").select("role").eq("conversation_id",id).eq("user_id",me.id).maybeSingle()]);
 if(g.error)throw g.error;if(p.error)throw p.error;if(!p.data){status("You are not a member of this group.");return}
 group=g.data;role=p.data.role;$("groupTitle").textContent=group.title;$("groupDescription").textContent=group.description||"";$("groupMeta").textContent=(group.is_public?"PUBLIC":"PRIVATE")+" · "+(group.posting_mode==="admins"?"ADMIN POSTS":"MEMBERS CAN POST");
 const admin=["owner","admin"].includes(role);$("groupAdminTools").hidden=!admin;$("postForm").hidden=group.posting_mode==="admins"&&!admin;
 if(group.is_public)$("jsonFormatter").hidden=false;else $("jsonFormatter").hidden=true;
 await loadPosts();
}
async function loadPosts(){
 const {data,error}=await db.from("community_group_posts").select("id,body,media_path,media_name,created_at,author_id").eq("conversation_id",group.id).order("created_at",{ascending:false}).limit(100);
 if(error){status("Group posts are not available until the Community v3 SQL migration is installed.");return}
 $("groupPosts").innerHTML=(data||[]).map(p=>`<article class="c3-post" data-post="${p.id}"><p>${esc(p.body)}</p>${p.media_path?`<a href="${esc(p.media_path)}" target="_blank" rel="noopener">${esc(p.media_name||"Open attachment")}</a>`:""}<div class="c3-reactions">${["👍","❤️","😂","🔥","👏"].map(e=>`<button data-react="${e}">${e} <span data-count="${e}">0</span></button>`).join("")}</div></article>`).join("")||'<p class="c3-muted">No posts have been published yet.</p>';
}
$("postForm").addEventListener("submit",async e=>{e.preventDefault();const body=$("postBody").value.trim();const file=$("postFile").files[0];let media_path=null,media_name=null;
 if(file){if(file.type.startsWith("video/"))return alert("Video uploads are disabled in this group version.");const path=`groups/${group.id}/${me}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;const up=await db.storage.from("community-media").upload(path,file,{upsert:false});if(up.error)throw up.error;media_path=path;media_name=file.name}
 const {error}=await db.from("community_group_posts").insert({conversation_id:group.id,author_id:me,body,media_path,media_name});if(error)throw error;$("postBody").value="";$("postFile").value="";await loadPosts();});
$("groupAdminTools").addEventListener("click",async e=>{
 if(e.target.id==="editDescription"){const d=prompt("New group description",group.description||"");if(d===null)return;const r=await db.from("community_conversations").update({description:d}).eq("id",group.id);if(r.error)throw r.error;group.description=d;$("groupDescription").textContent=d}
 if(e.target.id==="inviteReset"){const code=crypto.randomUUID().replace(/-/g,"").slice(0,18);const r=await db.from("community_conversations").update({invite_code:code}).eq("id",group.id);if(r.error)throw r.error;const link=location.origin+"/community.html?invite="+code;await navigator.clipboard.writeText(link);alert("New invitation link copied.")}
 if(e.target.id==="schedulePost"){const body=prompt("Post text to schedule");if(!body)return;const when=prompt("Publish time (ISO date/time, e.g. 2027-01-01T09:00:00+03:00)");if(!when)return;const r=await db.from("community_scheduled_posts").insert({conversation_id:group.id,created_by:me.id,body,publish_at:when});if(r.error)throw r.error;alert("Scheduled. A server-side scheduler must be enabled to publish automatically.")}
 if(e.target.id==="approveMembers")alert("Member approval requests are managed after the v3 SQL migration is installed.");
});
$("groupPosts").addEventListener("click",async e=>{const b=e.target.closest("[data-react]");if(!b)return;const post=b.closest("[data-post]");const r=await db.from("community_group_post_reactions").upsert({post_id:post.dataset.post,user_id:me.id,emoji:b.dataset.react},{onConflict:"post_id,user_id,emoji"});if(r.error)throw r.error;});
$("formatJson").onclick=()=>{try{$("jsonOutput").textContent=JSON.stringify(JSON.parse($("jsonInput").value),null,2)}catch(e){$("jsonOutput").textContent="Invalid JSON: "+e.message}};
$("minifyJson").onclick=()=>{try{$("jsonOutput").textContent=JSON.stringify(JSON.parse($("jsonInput").value))}catch(e){$("jsonOutput").textContent="Invalid JSON: "+e.message}};
$("copyJson").onclick=async()=>{await navigator.clipboard.writeText($("jsonOutput").textContent);alert("Formatted JSON copied.")};
init().catch(e=>status(e.message||"Could not open group."));
})();
