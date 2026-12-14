/* DevToolsBox Code Errors — Supabase adapter
 * Browser-safe publishable key only. Never place a service_role/secret key here.
 */
(() => {
  'use strict';
  const SUPABASE_URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const TOOL_ID = '7c5c3e91-18f6-4c24-9ef7-2d37b2b7c401';
  const HISTORY_TABLE = 'code_explainer_history';
  const CONSENT_VERSION = 'code-explainer-cloud-v1';
  let client = null;

  function ready() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      throw new Error('Supabase SDK did not load. Check the network connection and CDN script.');
    }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
    return client;
  }
  function fail(error, fallback) {
    if (error) throw new Error(error.message || fallback);
  }
  async function currentUser(required = false) {
    const { data, error } = await ready().auth.getUser();
    fail(error, 'Could not verify the signed-in account.');
    if (required && !data.user) throw new Error('Sign in to your DevToolsBox account first.');
    return data.user || null;
  }
  async function getWallet() {
    const user = await currentUser(false);
    if (!user) return { coins: null, accessStatus: 'unknown', expiresAt: null, displayName: 'Guest', accountStatus: 'Not signed in' };
    const db = ready();
    const [wallet, unlocks] = await Promise.all([
      db.rpc('wallet_get_my_balance'),
      db.rpc('wallet_list_my_active_unlocks')
    ]);
    fail(wallet.error, 'Wallet balance could not be loaded.');
    fail(unlocks.error, 'Tool access could not be checked.');
    const balance = Number(wallet.data?.balance_available);
    if (!Number.isFinite(balance) || balance < 0) throw new Error('The wallet returned an invalid balance.');
    const active = (unlocks.data || []).find(row => row.tool_id === TOOL_ID && row.expires_at && Date.parse(row.expires_at) > Date.now());
    return {
      coins: balance,
      accessStatus: active ? 'active' : 'locked',
      expiresAt: active?.expires_at || null,
      displayName: String(user.user_metadata?.display_name || user.user_metadata?.full_name || user.email || 'Account').slice(0, 60),
      accountStatus: 'Signed in'
    };
  }
  async function unlockTool() {
    await currentUser(true);
    const { data, error } = await ready().rpc('wallet_unlock_tool', { p_tool_id: TOOL_ID });
    fail(error, 'Wallet unlock request failed.');
    if (!data?.success) {
      if (data?.insufficient_coins) throw new Error(`Insufficient coins. Required: ${data.required}; available: ${data.balance}.`);
      throw new Error(data?.message || 'The platform did not approve this unlock.');
    }
    return data;
  }
  async function analyzeWithAI(payload) {
    const user = await currentUser(true);
    const consent = payload?.consent;
    if (!payload?.code || typeof payload.code !== 'string') throw new Error('There is no source code to submit.');
    if (!consent || consent.approved !== true || consent.scope !== 'single_submission' || consent.version !== CONSENT_VERSION || !consent.source_sha256 || !consent.approved_at) {
      throw new Error('Valid one-submission consent is required before cloud analysis.');
    }
    const { data, error } = await ready().functions.invoke('code-explainer', {
      body: { source_code: payload.code, language: payload.language || 'javascript', file_name: payload.fileName || 'untitled', console_output: '', consent }
    });
    if (error) {
      let detail = error.message || 'AI request failed.';
      try { const body = await error.context?.json(); if (body?.message || body?.error) detail = body.message || body.error; } catch (_) {}
      throw new Error(detail);
    }
    if (!data?.success || !data.analysis) throw new Error(data?.message || data?.error || 'AI returned no analysis.');
    return data.analysis;
  }
  function safeReport(report) {
    const copy = JSON.parse(JSON.stringify(report));
    delete copy.code; delete copy.source; delete copy.sourceCode;
    if (Array.isArray(copy.findings)) copy.findings = copy.findings.map(({ before, after, ...item }) => item);
    return copy;
  }
  function keyOf(id) {
    const key = String(id || '').replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 80);
    if (!key) throw new Error('Report identifier is missing.');
    return key;
  }
  async function historyList() {
    await currentUser(true);
    const { data, error } = await ready().from(HISTORY_TABLE)
      .select('report_key,file_name,language,analysis,created_at')
      .order('created_at', { ascending: false }).limit(100);
    fail(error, 'Cloud history could not be loaded.');
    return (data || []).map(row => ({ ...(row.analysis || {}), id: row.report_key, fileName: row.file_name, language: row.language, createdAt: row.created_at }));
  }
  async function historyUpsert(report) {
    const user = await currentUser(true);
    const row = { user_id: user.id, report_key: keyOf(report.id), file_name: String(report.fileName || 'untitled').slice(0, 180), language: String(report.language || 'plaintext').slice(0, 40), analysis: safeReport(report) };
    const { error } = await ready().from(HISTORY_TABLE).upsert(row, { onConflict: 'user_id,report_key' });
    fail(error, 'Cloud report could not be saved.');
    return true;
  }
  async function historyRemove(id) {
    await currentUser(true);
    const { error } = await ready().from(HISTORY_TABLE).delete().eq('report_key', keyOf(id));
    fail(error, 'Cloud report could not be deleted.');
    return true;
  }
  async function historyClear() {
    await currentUser(true);
    const { error } = await ready().from(HISTORY_TABLE).delete().not('report_key', 'is', null);
    fail(error, 'Cloud history could not be cleared.');
    return true;
  }
  async function getSessionStatus() {
    const { data, error } = await ready().auth.getSession();
    fail(error, 'Session check failed.');
    return { signedIn: !!data.session?.user, email: data.session?.user?.email || null };
  }

  window.DevToolboxBackend = { getWallet, unlockTool, analyzeWithAI, historyList, historyUpsert, historyRemove, historyClear, getSessionStatus };
  window.dispatchEvent(new CustomEvent('devtoolbox:backend-ready'));
  ready().auth.onAuthStateChange(() => window.dispatchEvent(new CustomEvent('devtoolbox:auth-changed')));
})();
