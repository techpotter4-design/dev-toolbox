
/* DEV TOOLBOX — Code Errors Supabase adapter */
(() => {
  'use strict';

  const URL = 'https://xrkqcvhjbpwlimchkodo.supabase.co';
  const KEY = 'sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2';
  const TOOL_ID = '7c5c3e91-18f6-4c24-9ef7-2d37b2b7c401';
  const TABLE = 'code_explainer_history';

  if (!window.supabase?.createClient) {
    console.error('Supabase SDK did not load.');
    return;
  }

  const db = window.supabase.createClient(URL, KEY);

  function check(error, fallback) {
    if (error) throw new Error(error.message || fallback);
  }

  async function user() {
    const { data, error } = await db.auth.getSession();
    check(error, 'Session check failed.');
    return data.session?.user || null;
  }

  async function getWallet() {
    const u = await user();

    if (!u) return {
      coins: null,
      accessStatus: 'locked',
      expiresAt: null,
      accountStatus: 'Not signed in',
      displayName: 'Guest'
    };

    const [wallet, unlocks] = await Promise.all([
      db.rpc('wallet_get_my_balance'),
      db.rpc('wallet_list_my_active_unlocks')
    ]);

    check(wallet.error, 'Wallet request failed.');
    check(unlocks.error, 'Access check failed.');

    const active = (unlocks.data || []).find(x =>
      x.tool_id === TOOL_ID &&
      Date.parse(x.expires_at) > Date.now()
    );

    return {
      coins: Number(wallet.data?.balance_available ?? 0),
      accessStatus: active ? 'active' : 'locked',
      expiresAt: active?.expires_at || null,
      accountStatus: 'Signed in',
      displayName: String(
        u.user_metadata?.display_name ||
        u.user_metadata?.full_name ||
        u.email || 'Account'
      ).slice(0, 60)
    };
  }

  async function unlockTool() {
    if (!await user()) {
      throw new Error('Sign in before unlocking this tool.');
    }

    const { data, error } = await db.rpc(
      'wallet_unlock_tool',
      { p_tool_id: TOOL_ID }
    );

    check(error, 'Unlock request failed.');

    if (!data?.success) {
      if (data?.insufficient_coins) {
        throw new Error(
          `Not enough coins. Required: ${data.required}. Available: ${data.balance}.`
        );
      }
      throw new Error('The tool could not be unlocked.');
    }

    return data;
  }

  async function analyzeWithAI(payload) {
    const consent = payload?.consent;

    if (
      consent?.approved !== true ||
      consent?.scope !== 'single_submission' ||
      consent?.version !== 'code-explainer-cloud-v1'
    ) {
      throw new Error('Explicit consent is required.');
    }

    const { data, error } = await db.functions.invoke(
      'code-explainer',
      {
        body: {
          source_code: payload.code,
          language: payload.language,
          file_name: payload.fileName,
          console_output: '',
          consent
        }
      }
    );

    check(error, 'AI request failed.');

    if (!data?.success || !data.analysis) {
      throw new Error(
        data?.message || data?.error || 'AI returned no analysis.'
      );
    }

    return data.analysis;
  }

  function reportKey(report) {
    const key = String(report?.id || '')
      .replace(/[^A-Za-z0-9_-]/g, '_')
      .slice(0, 40);

    if (!key) throw new Error('Report ID is missing.');
    return key;
  }

  function safeReport(report) {
    const copy = JSON.parse(JSON.stringify(report));

    // Never upload the original submitted source.
    delete copy.code;

    if (Array.isArray(copy.findings)) {
      copy.findings = copy.findings.map(item => {
        const finding = { ...item };
        delete finding.before;
        delete finding.after;
        return finding;
      });
    }

    return copy;
  }

  async function historyList() {
    if (!await user()) return [];

    const { data, error } = await db
      .from(TABLE)
      .select('report_key,file_name,language,analysis,created_at')
      .order('created_at', { ascending: false })
      .limit(100);

    check(error, 'Cloud history could not load.');

    return (data || []).map(row => ({
      ...(row.analysis || {}),
      id: row.report_key,
      fileName: row.file_name,
      language: row.language,
      createdAt: row.created_at
    }));
  }

  async function historyUpsert(report) {
    const u = await user();
    if (!u) return false;

    const row = {
      user_id: u.id,
      report_key: reportKey(report),
      file_name: String(report.fileName || 'untitled').slice(0, 180),
      language: String(report.language || 'plaintext').slice(0, 40),
      analysis: safeReport(report)
    };

    const { error } = await db
      .from(TABLE)
      .upsert(row, { onConflict: 'user_id,report_key' });

    check(error, 'Cloud report could not be saved.');
    return true;
  }

  async function historyRemove(id) {
    if (!await user()) return false;

    const key = String(id || '')
      .replace(/[^A-Za-z0-9_-]/g, '_')
      .slice(0, 40);

    const { error } = await db
      .from(TABLE)
      .delete()
      .eq('report_key', key);

    check(error, 'Cloud report could not be deleted.');
    return true;
  }

  async function historyClear() {
    if (!await user()) return false;

    const { error } = await db
      .from(TABLE)
      .delete()
      .not('report_key', 'is', null);

    check(error, 'Cloud history could not be cleared.');
    return true;
  }

  window.DevToolboxBackend = {
    getWallet,
    unlockTool,
    analyzeWithAI,
    historyList,
    historyUpsert,
    historyRemove,
    historyClear
  };

  window.dispatchEvent(new Event('devtoolbox:backend-ready'));
})();

            
