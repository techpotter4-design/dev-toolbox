'use strict';
(() => {
  const SUPABASE_URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const TABLE = 'cheat_sheets';
  const TOOL_ID = 'a46c1b4d-7f32-4e95-9d4b-6e82a1c5f903';
  const PRICE = 100;
  const DAYS = 7;
  const $ = (id) => document.getElementById(id);
  const state = { client:null, user:null, rows:[], filter:'all', category:'', busy:false, expiresAt:null, balance:null };
  let toastTimer;
  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const notify = (message) => { const el=$('toast'); el.textContent=message; el.classList.add('show'); clearTimeout(toastTimer); toastTimer=setTimeout(()=>el.classList.remove('show'),3200); };
  const dateLabel = (value) => new Intl.DateTimeFormat(undefined,{dateStyle:'medium'}).format(new Date(value));
  const setConnection = (ok,message) => { $('connectionText').textContent=message; document.querySelector('.status-dot').classList.toggle('online',ok); };

  async function walletState(){
    const [wallet,unlocks]=await Promise.all([state.client.rpc('wallet_get_my_balance'),state.client.rpc('wallet_list_my_active_unlocks')]);
    if(wallet.error) throw wallet.error; if(unlocks.error) throw unlocks.error;
    state.balance=Number(wallet.data?.balance_available);
    if(!Number.isFinite(state.balance)) throw new Error('Wallet returned an invalid balance.');
    const active=(unlocks.data||[]).find(row=>row.tool_id===TOOL_ID&&row.expires_at&&Date.parse(row.expires_at)>Date.now());
    state.expiresAt=active?.expires_at||null;
    return !!active;
  }
  function showGate(message){
    $('libraryContent').classList.add('hidden'); $('accessGate').classList.remove('hidden');
    $('gateMessage').textContent=message||'Unlock the private developer reference library to continue.';
    $('gateBalance').textContent=state.balance===null?'Wallet balance unavailable':`Wallet balance: ${state.balance} coins`;
    $('unlockAccess').textContent=state.balance>=PRICE?'Unlock for 100 coins':'Get coins to unlock';
    $('unlockAccess').disabled=false;
  }
  function showLibrary(){ $('accessGate').classList.add('hidden'); $('libraryContent').classList.remove('hidden'); }
  function filteredRows(){
    const q=$('searchInput').value.trim().toLowerCase(),lang=$('languageFilter').value,sort=$('sortSelect').value;
    let rows=state.rows.filter(r=>state.filter!=='favorites'||r.is_favorite);
    if(state.category) rows=rows.filter(r=>r.category===state.category);
    if(lang) rows=rows.filter(r=>r.language===lang);
    if(q) rows=rows.filter(r=>[r.title,r.category,r.language,r.content,...(r.tags||[])].join(' ').toLowerCase().includes(q));
    rows.sort((a,b)=>sort==='title'?a.title.localeCompare(b.title):sort==='created'?new Date(b.created_at)-new Date(a.created_at):new Date(b.updated_at)-new Date(a.updated_at));
    return rows;
  }
  function render(){
    const rows=filteredRows(),grid=$('sheetGrid');
    $('allCount').textContent=state.rows.length; $('favCount').textContent=state.rows.filter(r=>r.is_favorite).length; $('resultCount').textContent=rows.length;
    const categories=[...new Set(state.rows.map(r=>r.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
    $('categoryNav').innerHTML=categories.length?categories.map(c=>`<button class="nav-item ${state.category===c?'active':''}" data-category="${escapeHtml(c)}"><span>⌁</span>${escapeHtml(c)}</button>`).join(''):'<span class="side-hint">Your categories appear here.</span>';
    grid.innerHTML=rows.map(r=>`<article class="sheet-card" data-open="${r.id}"><div class="card-top"><span class="pill">${escapeHtml(r.language)}</span><button class="star ${r.is_favorite?'on':''}" data-star="${r.id}" title="Toggle favorite" aria-label="Toggle favorite">${r.is_favorite?'★':'☆'}</button></div><h3>${escapeHtml(r.title)}</h3><div class="preview">${escapeHtml(r.content.slice(0,260))}</div><div class="tag-list">${(r.tags||[]).slice(0,3).map(t=>`<span class="tag">${escapeHtml(t)}</span>`).join('')}</div><div class="card-bottom"><span>${escapeHtml(r.category)}</span><span>Updated ${dateLabel(r.updated_at)}</span></div></article>`).join('');
    const empty=$('emptyState'); empty.classList.toggle('hidden',rows.length!==0); grid.classList.toggle('hidden',rows.length===0);
    if(!state.rows.length){$('emptyTitle').textContent='Build your reference library';$('emptyText').textContent='Save commands, syntax patterns, configuration notes and troubleshooting steps in one searchable place.';$('emptyCreate').textContent='Create your first cheat sheet';}
    else{$('emptyTitle').textContent='No matching references';$('emptyText').textContent='Try a different search term or clear the selected filters.';$('emptyCreate').textContent='Create a cheat sheet';}
  }
  async function load(){
    if(!state.user) throw new Error('Sign in to your DevToolsBox account first.');
    const {data,error}=await state.client.from(TABLE).select('id,title,category,language,content,tags,is_favorite,created_at,updated_at').order('updated_at',{ascending:false}).limit(500);
    if(error) throw error; state.rows=data||[]; render();
  }
  async function refreshAccess(){
    const active=await walletState();
    if(!active){state.rows=[];showGate('This feature requires 100 coins for 7 days of access.');return false;}
    await load(); showLibrary();
    $('gateBalance').textContent='';
    return true;
  }
  async function unlock(){
    if(state.busy)return; state.busy=true; $('unlockAccess').disabled=true; $('unlockAccess').textContent='Unlocking…';
    try{
      const {data,error}=await state.client.rpc('wallet_unlock_tool',{p_tool_id:TOOL_ID});
      if(error)throw error;
      if(!data?.success){if(data?.insufficient_coins)throw new Error(`Insufficient coins. Required: ${data.required}; available: ${data.balance}.`);throw new Error(data?.message||'Unlock was not approved.');}
      await refreshAccess();
      notify(data.already_unlocked?'Cheat Sheets access is already active.':'Cheat Sheets unlocked for 7 days.');
    }catch(e){notify(e.message||'Could not unlock Cheat Sheets.');try{await walletState();}catch(_){}showGate(e.message);}
    finally{state.busy=false;if(!$('accessGate').classList.contains('hidden')){$('unlockAccess').disabled=false;$('unlockAccess').textContent=state.balance>=PRICE?'Unlock for 100 coins':'Get coins to unlock';}}
  }
  function openEditor(row=null){
    $('sheetForm').reset(); $('sheetId').value=row?.id||''; $('dialogTitle').textContent=row?'Edit cheat sheet':'New cheat sheet';
    $('titleInput').value=row?.title||''; $('categoryInput').value=row?.category||'General'; $('languageInput').value=row?.language||'General'; $('tagsInput').value=(row?.tags||[]).join(', '); $('contentInput').value=row?.content||''; $('favoriteInput').checked=!!row?.is_favorite;
    $('deleteSheet').classList.toggle('hidden',!row); $('sheetDialog').showModal(); $('titleInput').focus();
  }
  async function save(event){
    event.preventDefault(); if(state.busy)return; if(!state.user)return notify('Sign in is required.');
    const title=$('titleInput').value.trim(),content=$('contentInput').value.trim(); if(!title||!content)return notify('Title and content are required.');
    const payload={user_id:state.user.id,title,category:$('categoryInput').value.trim()||'General',language:$('languageInput').value,tags:$('tagsInput').value.split(',').map(t=>t.trim()).filter(Boolean).slice(0,20),content,is_favorite:$('favoriteInput').checked};
    state.busy=true; $('saveSheet').disabled=true; $('saveSheet').textContent='Saving…';
    try{const id=$('sheetId').value;const query=id?state.client.from(TABLE).update(payload).eq('id',id).eq('user_id',state.user.id):state.client.from(TABLE).insert(payload);const {error}=await query;if(error)throw error;$('sheetDialog').close();await load();notify(id?'Cheat sheet updated.':'Cheat sheet saved to your account.');}
    catch(e){notify(e.message||'Could not save this cheat sheet.');}
    finally{state.busy=false;$('saveSheet').disabled=false;$('saveSheet').textContent='Save reference';}
  }
  async function toggleFavorite(id){const row=state.rows.find(x=>x.id===id);if(!row)return;const {error}=await state.client.from(TABLE).update({is_favorite:!row.is_favorite}).eq('id',id).eq('user_id',state.user.id);if(error)return notify(error.message);await load();}
  async function removeCurrent(){const id=$('sheetId').value;if(!id||!confirm('Delete this cheat sheet permanently?'))return;const {error}=await state.client.from(TABLE).delete().eq('id',id).eq('user_id',state.user.id);if(error)return notify(error.message);$('sheetDialog').close();await load();notify('Cheat sheet deleted.');}
  function wire(){
    $('unlockAccess').addEventListener('click',unlock);
    $('newSheet').addEventListener('click',()=>openEditor());$('emptyCreate').addEventListener('click',()=>openEditor());$('closeDialog').addEventListener('click',()=>$('sheetDialog').close());$('cancelDialog').addEventListener('click',()=>$('sheetDialog').close());$('sheetForm').addEventListener('submit',save);$('deleteSheet').addEventListener('click',removeCurrent);
    ['searchInput','languageFilter','sortSelect'].forEach(id=>$(id).addEventListener(id==='searchInput'?'input':'change',render));
    document.querySelectorAll('[data-filter]').forEach(btn=>btn.addEventListener('click',()=>{state.filter=btn.dataset.filter;state.category='';document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===btn));render();}));
    $('categoryNav').addEventListener('click',e=>{const btn=e.target.closest('[data-category]');if(!btn)return;state.category=btn.dataset.category;state.filter='all';document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x.dataset.filter==='all'));render();});
    $('sheetGrid').addEventListener('click',e=>{const star=e.target.closest('[data-star]');if(star){e.stopPropagation();toggleFavorite(star.dataset.star);return;}const card=e.target.closest('[data-open]');if(card)openEditor(state.rows.find(r=>r.id===card.dataset.open));});
    document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();$('searchInput').focus();}});
  }
  async function init(){
    wire();
    try{
      if(!window.supabase?.createClient)throw new Error('Supabase client library did not load.');
      state.client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'sb-xrkqcvhjbpwlimchkodo-auth-token'}});
      const {data:{user},error}=await state.client.auth.getUser();if(error||!user)throw new Error('Please sign in to DevToolsBox first, then reopen Cheat Sheets.');
      state.user=user;await refreshAccess();setConnection(true,state.expiresAt?'Access active':'Unlock required');
      state.client.auth.onAuthStateChange((_event,session)=>{
        if(!session?.user){state.user=null;state.rows=[];showGate('Sign in to your DevToolsBox account to continue.');setConnection(false,'Sign in required');}
        else if(session.user.id!==state.user?.id){state.user=session.user;refreshAccess().catch(e=>{showGate(e.message);notify(e.message);});}
      });
    }catch(e){setConnection(false,'Access check unavailable');showGate(e.message);notify(e.message);}
  }
  document.addEventListener('DOMContentLoaded',init);
})();
