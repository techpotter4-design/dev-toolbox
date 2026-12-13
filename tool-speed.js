(() => {
  "use strict";

  // Match the existing DEV TOOLBOX public client configuration. Never put a service-role key here.
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const TOOL_ID = "c5a14047-e912-40e4-9f5d-9d0ca365bb8f";
  const TOOL_PRICE = 100;
  const TOOL_DAYS = 7;
  const $ = (selector) => document.querySelector(selector);
  const state = { client: null, user: null, engine: null, running: false, finished: false, startedAt: 0, accessExpires: null };

  function toast(message) {
    const node = $("#toast"); node.textContent = message; node.classList.add("show");
    clearTimeout(toast.timer); toast.timer = setTimeout(() => node.classList.remove("show"), 3600);
  }
  function showError(message) { const node = $("#testError"); node.textContent = message; node.hidden = false; }
  function clearError() { const node = $("#testError"); node.textContent = ""; node.hidden = true; }
  function setAccess(title, description, buttonText, disabled = true) {
    $("#accessTitle").textContent = title; $("#accessDescription").textContent = description;
    $("#unlockButton").textContent = buttonText; $("#unlockButton").disabled = disabled;
  }
  function setState(label, phase, description, running = false) {
    $("#testState").innerHTML = `<i></i> ${label}`;
    $("#testState").classList.toggle("running", running);
    $("#ringLabel").textContent = phase;
    $("#phaseLabel").textContent = phase;
    $("#phaseDescription").textContent = description;
  }
  function format(value, digits = 1) {
    return Number.isFinite(value) && value >= 0 ? value.toFixed(digits) : "—";
  }
  function setMetric(id, value, digits = 1) { $(id).textContent = format(value, digits); }
  function speedMbps(bps) { return Number.isFinite(bps) && bps > 0 ? bps / 1e6 : null; }
  function updateResults(results) {
    if (!results) return;
    const download = speedMbps(results.getDownloadBandwidth?.());
    const upload = speedMbps(results.getUploadBandwidth?.());
    const latency = results.getUnloadedLatency?.();
    const jitter = results.getUnloadedJitter?.();
    const downLoaded = results.getDownLoadedLatency?.();
    const upLoaded = results.getUpLoadedLatency?.();
    if (download !== null) setMetric("#downloadValue", download, 2);
    if (upload !== null) setMetric("#uploadValue", upload, 2);
    if (Number.isFinite(latency)) setMetric("#latencyValue", latency, 1);
    if (Number.isFinite(jitter)) setMetric("#jitterValue", jitter, 1);
    if (Number.isFinite(downLoaded)) setMetric("#downLoadedValue", downLoaded, 1);
    if (Number.isFinite(upLoaded)) setMetric("#upLoadedValue", upLoaded, 1);
    // The large readout follows the active measurement phase, not a fabricated composite score.
    if (state.phase === "DOWNLOAD" && download !== null) {
      $("#primarySpeed").textContent = format(download, 2); $("#primaryUnit").textContent = "Mbps";
    } else if (state.phase === "UPLOAD" && upload !== null) {
      $("#primarySpeed").textContent = format(upload, 2); $("#primaryUnit").textContent = "Mbps";
    } else if (state.phase === "LATENCY" && Number.isFinite(latency)) {
      $("#primarySpeed").textContent = format(latency, 1); $("#primaryUnit").textContent = "ms";
    }
  }
  function phaseFromType(type) {
    const value = String(type || "").toLowerCase();
    if (value.includes("download")) return "DOWNLOAD";
    if (value.includes("upload")) return "UPLOAD";
    if (value.includes("latency")) return "LATENCY";
    return "MEASURING";
  }
  function updatePhase(type) {
    const phase = phaseFromType(type); state.phase = phase;
    const copy = {
      DOWNLOAD: "Measuring download throughput using progressively larger data transfers.",
      UPLOAD: "Measuring upload throughput. Keep this browser tab in the foreground.",
      LATENCY: "Sampling response time and variation against the measurement edge.",
      MEASURING: "Collecting network measurements."
    };
    setState("RUNNING", phase, copy[phase], true);
  }
  function showFinal(results) {
    state.running = false; state.finished = true;
    updateResults(results);
    const duration = results.getTotalDurationMs?.();
    $("#testDuration").textContent = Number.isFinite(duration) ? `Completed in ${(duration / 1000).toFixed(1)} seconds.` : "Measurement complete.";
    $("#primarySpeed").textContent = $("#downloadValue").textContent;
    $("#primaryUnit").textContent = "Mbps DL";
    $("#speedRing").style.background = "conic-gradient(var(--accent2) 360deg,#2a3326 0deg)";
    setState("COMPLETE", "RESULTS READY", "Your measurements are complete. Run again to compare a later sample.");
    $("#startButton").hidden = true; $("#restartButton").hidden = false;
  }
  async function runTest() {
    if (!state.user || state.running) return;
    clearError(); state.running = true; state.finished = false; state.startedAt = performance.now();
    $("#startButton").disabled = true; $("#restartButton").hidden = true;
    $("#primarySpeed").textContent = "…"; $("#speedRing").style.background = "conic-gradient(var(--accent2) 35deg,#2a3326 35deg 360deg)";
    setState("RUNNING", "INITIALIZING", "Connecting to Cloudflare’s measurement edge…", true);
    $("#testDuration").textContent = "Test in progress — avoid switching networks.";
    try {
      const module = await import("https://esm.sh/@cloudflare/speedtest@1.17.0");
      const SpeedTest = module.default;
      if (typeof SpeedTest !== "function") throw new Error("The measurement engine did not load correctly.");
      const engine = new SpeedTest({ autoStart: false, measureDownloadLoadedLatency: true, measureUploadLoadedLatency: true });
      state.engine = engine;
      engine.onRunningChange = (running) => {
        state.running = running;
        if (running) $("#startButton").disabled = true;
      };
      engine.onResultsChange = (change) => {
        updatePhase(change?.type);
        updateResults(engine.results);
      };
      engine.onError = (message, status) => {
        console.warn("Speed test measurement warning:", message, status);
        showError(`A measurement could not be completed${status ? ` (HTTP ${status})` : ""}. The final report may contain fewer samples. ${String(message || "")}`);
      };
      engine.onFinish = (results) => showFinal(results);
      engine.play();
    } catch (error) {
      console.error("Speed test failed:", error);
      state.running = false; state.engine = null;
      $("#startButton").disabled = false;
      setState("UNAVAILABLE", "TEST NOT STARTED", "The measurement engine could not start. Check your connection and try again.");
      showError(error?.message || "Could not load the speed-test engine. Please retry.");
      $("#testDuration").textContent = "No test was completed.";
    }
  }
  function showTestArea(expiresAt) {
    state.accessExpires = expiresAt || null;
    $("#accessPanel").hidden = true; $("#testLayout").hidden = false;
    $("#startButton").disabled = false;
    if (expiresAt) {
      const expiry = new Date(expiresAt);
      $("#testDuration").textContent = `Access active until ${expiry.toLocaleString()}.`;
    }
  }
  async function loadAccess() {
    const { data, error } = await state.client.rpc("wallet_list_my_active_unlocks");
    if (error) throw error;
    const active = (Array.isArray(data) ? data : []).find(item => item.tool_id === TOOL_ID && new Date(item.expires_at).getTime() > Date.now());
    if (active) {
      setAccess("Weekly access is active", `Your Speed Test entitlement is valid until ${new Date(active.expires_at).toLocaleString()}. Tests are unlimited during this access period; no coins are deducted per run.`, "ACCESS ACTIVE", true);
      showTestArea(active.expires_at); return;
    }
    const { data: wallet, error: walletError } = await state.client.rpc("wallet_get_my_balance");
    if (walletError) throw walletError;
    const balance = Number(wallet?.balance_available ?? 0);
    setAccess("Unlock network diagnostics", `A seven-day pass costs ${TOOL_PRICE} coins. Your available balance is ${balance.toLocaleString()} coins. The existing wallet charges the full weekly price once when you unlock.`, balance >= TOOL_PRICE ? "Unlock for 100 coins" : "Get coins ↗", false);
    $("#unlockButton").dataset.action = balance >= TOOL_PRICE ? "unlock" : "wallet";
    $("#unlockButton").dataset.balance = String(balance);
    $("#accessPanel").hidden = false; $("#testLayout").hidden = true;
  }
  async function unlock() {
    const button = $("#unlockButton"); if (button.disabled) return;
    button.disabled = true; button.textContent = "Processing…";
    try {
      const { data, error } = await state.client.rpc("wallet_unlock_tool", { p_tool_id: TOOL_ID });
      if (error) throw error;
      if (!data?.success && data?.insufficient_coins) {
        setAccess("Not enough coins", `You need ${Number(data.required ?? TOOL_PRICE)} coins. Current balance: ${Number(data.balance ?? 0)} coins.`, "Get coins ↗", false);
        button.dataset.action = "wallet";
        return;
      }
      if (!data?.success) throw new Error("The wallet did not confirm the unlock. No access has been granted.");
      toast(data.already_unlocked ? "Your weekly access is already active." : "Speed Test unlocked for seven days.");
      await loadAccess();
    } catch (error) {
      console.error("Tool unlock failed:", error);
      setAccess("Unlock could not be completed", error?.message || "Please retry after checking your wallet.", "Retry unlock", false);
      button.dataset.action = "unlock";
    }
  }
  function detectEnvironment() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    $("#connectionType").textContent = connection?.type || "Not exposed by browser";
    $("#effectiveType").textContent = connection?.effectiveType || "Not exposed by browser";
    $("#downlinkHint").textContent = Number.isFinite(connection?.downlink) ? `${connection.downlink} Mbps (estimate)` : "Not exposed by browser";
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? "Microsoft Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) && !/Chrome\//.test(ua) ? "Safari" : "Other browser";
    $("#browserName").textContent = browser;
    $("#platformName").textContent = navigator.userAgentData?.platform || navigator.platform || "Unknown";
  }
  async function init() {
    $("#year").textContent = String(new Date().getFullYear()); detectEnvironment();
    if (!window.supabase?.createClient) throw new Error("Supabase client library did not load.");
    state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    const { data, error } = await state.client.auth.getSession();
    if (error || !data?.session) { window.location.replace("index.html"); return; }
    state.user = data.session.user; $("#sessionLabel").textContent = "AUTHENTICATED";
    state.client.auth.onAuthStateChange((event, session) => { if (event === "SIGNED_OUT" || !session) window.location.replace("index.html"); });
    await loadAccess();
    $("#unlockButton").addEventListener("click", () => { if ($("#unlockButton").dataset.action === "wallet") window.location.href = "wallet.html"; else unlock(); });
    $("#startButton").addEventListener("click", runTest);
    $("#restartButton").addEventListener("click", () => { if (state.engine?.isRunning) state.engine.pause(); state.engine = null; ["#downloadValue","#uploadValue","#latencyValue","#jitterValue","#downLoadedValue","#upLoadedValue"].forEach(id => $(id).textContent = "—"); $("#primarySpeed").textContent = "—"; $("#speedRing").style.background = "conic-gradient(var(--accent2) 0deg,#2a3326 0deg 360deg)"; $("#startButton").hidden = false; $("#startButton").disabled = false; $("#restartButton").hidden = true; clearError(); state.phase = ""; state.finished = false; setState("READY", "READY", "Start a test to measure download, upload and connection responsiveness."); $("#testDuration").textContent = "A full test may take up to a minute."; });
  }
  document.addEventListener("DOMContentLoaded", () => init().catch(error => { console.error("Speed Test initialization failed:", error); $("#sessionLabel").textContent = "CONNECTION ERROR"; setAccess("Could not verify your account", error?.message || "Reload the page or sign in again.", "Unavailable", true); }));
})();
