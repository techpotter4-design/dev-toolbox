(() => {
  "use strict";

  // Existing DEV TOOLBOX configuration and wallet entitlement are intentionally preserved.
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const FUNCTION_NAME = "ai-coach-api";
  const TOOL_ID = "c5a14047-e912-40e4-9f5d-9d0ca365bb8f";
  const TOOL_PRICE = 100;
  const TOOL_DAYS = 7;
  const GAUGE_MAX_MBPS = 1000;
  const $ = selector => document.querySelector(selector);

  const state = {
    client: null, user: null, session: null, engine: null,
    running: false, finished: false, phase: "", lastResults: null
  };

  function toast(message) {
    const node = $("#toast");
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 3600);
  }

  function showError(message) {
    const node = $("#testError");
    node.textContent = message;
    node.hidden = false;
  }

  function clearError() {
    const node = $("#testError");
    node.textContent = "";
    node.hidden = true;
  }

  function setAccess(title, description, buttonText, disabled = true) {
    $("#accessTitle").textContent = title;
    $("#accessDescription").textContent = description;
    $("#unlockButton").textContent = buttonText;
    $("#unlockButton").disabled = disabled;
  }

  function setState(label, phase, description, running = false, progress = 0) {
    $("#testState").innerHTML = `<i></i> ${label}`;
    $("#testState").classList.toggle("running", running);
    $("#ringLabel").textContent = phase;
    $("#phaseLabel").textContent = phase;
    $("#phaseDescription").textContent = description;
    $("#progressBar").style.width = `${Math.max(0, Math.min(100, progress))}%`;
  }

  function numberOrNull(value) {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  function format(value, digits = 1) {
    return numberOrNull(value) === null ? "—" : value.toFixed(digits);
  }

  function setMetric(selector, value, digits = 1) {
    $(selector).textContent = format(value, digits);
  }

  function speedMbps(bitsPerSecond) {
    return Number.isFinite(bitsPerSecond) && bitsPerSecond > 0
      ? bitsPerSecond / 1e6
      : null;
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "—";
    if (seconds < 1) return "Under 1 sec";
    const rounded = Math.ceil(seconds);
    const days = Math.floor(rounded / 86400);
    const hours = Math.floor((rounded % 86400) / 3600);
    const minutes = Math.floor((rounded % 3600) / 60);
    const secs = rounded % 60;
    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    if (secs && parts.length < 2) parts.push(`${secs}s`);
    return parts.slice(0, 2).join(" ") || "0s";
  }

  // Decimal MB are used here: 1 MB = 1,000,000 bytes and 1 GB = 1,000 MB.
  // Mbps is megabits/s, therefore divide by 8 to obtain decimal MB/s.
  function transferSeconds(sizeMB, mbps) {
    if (!Number.isFinite(sizeMB) || sizeMB <= 0 || !Number.isFinite(mbps) || mbps <= 0) return null;
    return (sizeMB * 8) / mbps;
  }

  function updateGauge(downloadMbps) {
    if (!Number.isFinite(downloadMbps) || downloadMbps < 0) return;
    const degrees = Math.min(downloadMbps / GAUGE_MAX_MBPS, 1) * 360;
    $("#speedRing").style.background =
      `conic-gradient(var(--accent) ${degrees}deg,#254737 ${degrees}deg,#1a3528 360deg)`;
  }

  function updateTransferCalculations(download, upload) {
    $("#time100").textContent = formatDuration(transferSeconds(100, download));
    $("#time1000").textContent = formatDuration(transferSeconds(1000, download));
    $("#upload100").textContent = formatDuration(transferSeconds(100, upload));

    const ratio = download > 0 && upload > 0 ? download / upload : null;
    if (ratio === null) {
      $("#speedRatio").textContent = "—";
    } else {
      $("#speedRatio").textContent = ratio >= 1
        ? `${ratio.toFixed(2)} : 1`
        : `1 : ${(1 / ratio).toFixed(2)}`;
    }

    $("#downloadMB").textContent = download > 0 ? `${(download / 8).toFixed(2)} MB/s` : "— MB/s";
    $("#uploadMB").textContent = upload > 0 ? `${(upload / 8).toFixed(2)} MB/s` : "— MB/s";
    updateCustomCalculator(download, upload);
  }

  function updateCustomCalculator(download, upload) {
    const size = Number($("#transferSize").value);
    const validSize = Number.isFinite(size) && size > 0 && size <= 100000;
    $("#customDownloadEta").textContent = validSize
      ? formatDuration(transferSeconds(size, download))
      : "Enter 1–100,000 MB";
    $("#customUploadEta").textContent = validSize
      ? formatDuration(transferSeconds(size, upload))
      : "Enter 1–100,000 MB";
  }

  function formatDelta(value) {
    if (!Number.isFinite(value)) return "—";
    const prefix = value > 0 ? "+" : "";
    return `${prefix}${value.toFixed(1)} ms`;
  }

  function updateLatencyAnalysis(latency, downloadLoaded, uploadLoaded) {
    const downDelta = Number.isFinite(latency) && Number.isFinite(downloadLoaded)
      ? downloadLoaded - latency : null;
    const upDelta = Number.isFinite(latency) && Number.isFinite(uploadLoaded)
      ? uploadLoaded - latency : null;

    $("#downloadDelta").textContent = downDelta === null ? "—" : formatDelta(downDelta);
    $("#uploadDelta").textContent = upDelta === null ? "—" : formatDelta(upDelta);
    $("#downloadDeltaNote").textContent = downDelta === null
      ? "Not available from this test."
      : downDelta > 0 ? "Additional response delay while downloading." : "No added delay in this sample.";
    $("#uploadDeltaNote").textContent = upDelta === null
      ? "Not available from this test."
      : upDelta > 0 ? "Additional response delay while uploading." : "No added delay in this sample.";

    const increases = [downDelta, upDelta].filter(Number.isFinite).map(value => Math.max(0, value));
    if (!increases.length) {
      $("#bufferGrade").textContent = "Not measured";
      $("#bufferNote").textContent = "Loaded-latency samples were unavailable.";
      return;
    }

    const maxIncrease = Math.max(...increases);
    let grade, note;
    if (maxIncrease <= 10) {
      grade = "Low added delay";
      note = "The measured latency rose by 10 ms or less under load.";
    } else if (maxIncrease <= 30) {
      grade = "Modest added delay";
      note = "Some additional delay appeared while transferring data.";
    } else if (maxIncrease <= 60) {
      grade = "Elevated added delay";
      note = "Large transfers may make interactive tasks feel less responsive.";
    } else {
      grade = "High added delay";
      note = "The test observed a substantial response-time rise during load.";
    }
    $("#bufferGrade").textContent = grade;
    $("#bufferNote").textContent = `${note} This is a simple indication, not a formal bufferbloat grade.`;
  }

  function updateQuality(latency, jitter) {
    if (!Number.isFinite(latency) && !Number.isFinite(jitter)) {
      $("#qualityLabel").textContent = "NOT MEASURED";
      $("#qualityHeadline").textContent = "No latency sample";
      $("#qualityDescription").textContent = "The speed test did not return enough response-time data to describe responsiveness.";
      return;
    }

    const latencyText = Number.isFinite(latency)
      ? latency <= 30 ? "Fast response to the test edge" : latency <= 70 ? "Moderate response time" : "Higher response time"
      : "Latency sample unavailable";
    const jitterText = Number.isFinite(jitter)
      ? jitter <= 5 ? "steady variation" : jitter <= 20 ? "some variation" : "high variation"
      : "jitter sample unavailable";
    $("#qualityLabel").textContent = Number.isFinite(latency) && latency <= 30 ? "LOW LATENCY" :
      Number.isFinite(latency) && latency <= 70 ? "MODERATE LATENCY" : "CHECK LATENCY";
    $("#qualityHeadline").textContent = latencyText;
    $("#qualityDescription").textContent =
      `${Number.isFinite(latency) ? `Unloaded latency: ${latency.toFixed(1)} ms.` : ""} ` +
      `${Number.isFinite(jitter) ? `Jitter: ${jitter.toFixed(1)} ms (${jitterText}).` : jitterText}.`;
  }

  function updateResults(results) {
    if (!results) return;
    state.lastResults = results;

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

    updateTransferCalculations(download, upload);
    updateLatencyAnalysis(latency, downLoaded, upLoaded);
    updateQuality(latency, jitter);
    if (download !== null) updateGauge(download);

    if (state.phase === "DOWNLOAD" && download !== null) {
      $("#primarySpeed").textContent = format(download, 2);
      $("#primaryUnit").textContent = "Mbps";
    } else if (state.phase === "UPLOAD" && upload !== null) {
      $("#primarySpeed").textContent = format(upload, 2);
      $("#primaryUnit").textContent = "Mbps";
    } else if (state.phase === "LATENCY" && Number.isFinite(latency)) {
      $("#primarySpeed").textContent = format(latency, 1);
      $("#primaryUnit").textContent = "ms";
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
    const phase = phaseFromType(type);
    state.phase = phase;
    const progress = { DOWNLOAD: 30, UPLOAD: 60, LATENCY: 84, MEASURING: 15 }[phase] || 15;
    const copy = {
      DOWNLOAD: "Measuring download throughput using data transfers.",
      UPLOAD: "Measuring upload throughput. Keep this browser tab in the foreground.",
      LATENCY: "Sampling response time and variation against the measurement edge.",
      MEASURING: "Collecting network measurements."
    };
    setState("RUNNING", phase, copy[phase], true, progress);
  }

  function showFinal(results) {
    state.running = false;
    state.finished = true;
    updateResults(results);
    const duration = results.getTotalDurationMs?.();
    $("#testDuration").textContent = Number.isFinite(duration)
      ? `Completed in ${(duration / 1000).toFixed(1)} seconds.`
      : "Measurement complete.";
    $("#primarySpeed").textContent = $("#downloadValue").textContent;
    $("#primaryUnit").textContent = "Mbps DL";
    setState("COMPLETE", "RESULTS READY", "Measurements complete. Run another test whenever you want a fresh sample.", false, 100);
    $("#startButton").hidden = true;
    $("#restartButton").hidden = false;
  }

  async function runTest() {
    if (!state.user || state.running) return;
    clearError();
    state.running = true;
    state.finished = false;
    state.phase = "INITIALIZING";
    state.lastResults = null;

    $("#startButton").disabled = true;
    $("#restartButton").hidden = true;
    $("#primarySpeed").textContent = "…";
    $("#speedRing").style.background = "conic-gradient(var(--accent) 28deg,#254737 28deg,#1a3528 360deg)";
    setState("RUNNING", "INITIALIZING", "Connecting to Cloudflare’s measurement edge…", true, 8);
    $("#testDuration").textContent = "Test in progress — avoid switching networks.";

    try {
      const module = await import("https://esm.sh/@cloudflare/speedtest@1.17.0");
      const SpeedTest = module.default;
      if (typeof SpeedTest !== "function") throw new Error("The measurement engine did not load correctly.");

      const engine = new SpeedTest({
        autoStart: false,
        measureDownloadLoadedLatency: true,
        measureUploadLoadedLatency: true
      });
      state.engine = engine;

      engine.onRunningChange = running => {
        state.running = running;
        if (running) $("#startButton").disabled = true;
      };
      engine.onResultsChange = change => {
        updatePhase(change?.type);
        updateResults(engine.results);
      };
      engine.onError = (message, status) => {
        console.warn("Speed test measurement warning:", message, status);
        showError(`A measurement could not be completed${status ? ` (HTTP ${status})` : ""}. The final report may contain fewer samples. ${String(message || "")}`);
      };
      engine.onFinish = results => showFinal(results);
      engine.play();
    } catch (error) {
      console.error("Speed test failed:", error);
      state.running = false;
      state.engine = null;
      $("#startButton").disabled = false;
      setState("UNAVAILABLE", "TEST NOT STARTED", "The measurement engine could not start. Check your connection and try again.", false, 0);
      showError(error?.message || "Could not load the speed-test engine. Please retry.");
      $("#testDuration").textContent = "No test was completed.";
    }
  }

  function resetTest() {
    if (state.engine?.isRunning) state.engine.pause();
    state.engine = null;
    state.running = false;
    state.finished = false;
    state.phase = "";
    state.lastResults = null;

    ["#downloadValue", "#uploadValue", "#latencyValue", "#jitterValue",
      "#downLoadedValue", "#upLoadedValue"].forEach(selector => $(selector).textContent = "—");
    $("#downloadMB").textContent = "— MB/s";
    $("#uploadMB").textContent = "— MB/s";
    ["#time100", "#time1000", "#upload100", "#speedRatio",
      "#customDownloadEta", "#customUploadEta"].forEach(selector => $(selector).textContent = "—");
    $("#downloadDelta").textContent = "—";
    $("#uploadDelta").textContent = "—";
    $("#downloadDeltaNote").textContent = "Compared with unloaded latency.";
    $("#uploadDeltaNote").textContent = "Compared with unloaded latency.";
    $("#bufferGrade").textContent = "Not measured";
    $("#bufferNote").textContent = "A simple heuristic based on loaded versus unloaded latency.";
    $("#qualityLabel").textContent = "NOT TESTED";
    $("#qualityHeadline").textContent = "Waiting for results";
    $("#qualityDescription").textContent = "Your response and stability observations will appear here after a completed test.";
    $("#primarySpeed").textContent = "—";
    $("#primaryUnit").textContent = "Mbps";
    $("#speedRing").style.background = "conic-gradient(var(--accent) 0deg,#254737 0deg,#1a3528 360deg)";
    $("#startButton").hidden = false;
    $("#startButton").disabled = false;
    $("#restartButton").hidden = true;
    clearError();
    setState("READY", "READY", "Run a test to measure your real-world connection performance.", false, 0);
    $("#testDuration").textContent = "A full test may take up to a minute. Gauge scale: 0–1,000 Mbps.";
    updateCustomCalculator(null, null);
  }

  function showTestArea(expiresAt) {
    $("#accessPanel").hidden = true;
    $("#testLayout").hidden = false;
    $("#startButton").disabled = false;
    if (expiresAt) {
      $("#testDuration").textContent = `Access active until ${new Date(expiresAt).toLocaleString()}.`;
    }
  }

  async function loadAccess() {
    const { data, error } = await state.client.rpc("wallet_list_my_active_unlocks");
    if (error) throw error;

    const active = (Array.isArray(data) ? data : []).find(item =>
      item.tool_id === TOOL_ID && new Date(item.expires_at).getTime() > Date.now()
    );

    if (active) {
      setAccess(
        "Weekly access is active",
        `Your Speed Test entitlement is valid until ${new Date(active.expires_at).toLocaleString()}. Tests are unlimited during this access period; no coins are deducted per run.`,
        "ACCESS ACTIVE",
        true
      );
      showTestArea(active.expires_at);
      return;
    }

    const { data: wallet, error: walletError } = await state.client.rpc("wallet_get_my_balance");
    if (walletError) throw walletError;
    const balance = Number(wallet?.balance_available ?? 0);

    setAccess(
      "Unlock network diagnostics",
      `A seven-day pass costs ${TOOL_PRICE} coins. Your available balance is ${balance.toLocaleString()} coins. The existing wallet charges once when you unlock.`,
      balance >= TOOL_PRICE ? "Unlock for 100 coins" : "Get coins ↗",
      false
    );
    $("#unlockButton").dataset.action = balance >= TOOL_PRICE ? "unlock" : "wallet";
    $("#accessPanel").hidden = false;
    $("#testLayout").hidden = true;
  }

  async function unlock() {
    const button = $("#unlockButton");
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Processing…";

    try {
      const { data, error } = await state.client.rpc("wallet_unlock_tool", { p_tool_id: TOOL_ID });
      if (error) throw error;

      if (!data?.success && data?.insufficient_coins) {
        setAccess(
          "Not enough coins",
          `You need ${Number(data.required ?? TOOL_PRICE)} coins. Current balance: ${Number(data.balance ?? 0)} coins.`,
          "Get coins ↗",
          false
        );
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
    $("#downlinkHint").textContent = Number.isFinite(connection?.downlink)
      ? `${connection.downlink} Mbps (estimate)` : "Not exposed";
    const ua = navigator.userAgent;
    const browser = /Edg\//.test(ua) ? "Microsoft Edge"
      : /Chrome\//.test(ua) ? "Chrome"
      : /Firefox\//.test(ua) ? "Firefox"
      : /Safari\//.test(ua) && !/Chrome\//.test(ua) ? "Safari" : "Other browser";
    $("#browserName").textContent = browser;
    $("#platformName").textContent = navigator.userAgentData?.platform || navigator.platform || "Unknown";
  }

  function setupInstallHelp() {
    const button = $("#iosInstallButton");
    const isStandalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS && !isStandalone) {
      button.hidden = false;
      button.addEventListener("click", () => {
        toast("On iPhone or iPad: open Safari’s Share menu, then choose “Add to Home Screen”.");
      });
    }
  }

  async function init() {
    $("#year").textContent = String(new Date().getFullYear());
    detectEnvironment();
    setupInstallHelp();

    if (!window.supabase?.createClient) throw new Error("Supabase client library did not load.");
    state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    const { data, error } = await state.client.auth.getSession();
    if (error || !data?.session) {
      window.location.replace("index.html");
      return;
    }

    state.session = data.session;
    state.user = data.session.user;
    $("#sessionLabel").textContent = "AUTHENTICATED";

    state.client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        window.location.replace("index.html");
      } else {
        state.session = session;
        state.user = session.user;
      }
    });

    await loadAccess();
    $("#unlockButton").addEventListener("click", () => {
      if ($("#unlockButton").dataset.action === "wallet") window.location.href = "wallet.html";
      else unlock();
    });
    $("#startButton").addEventListener("click", runTest);
    $("#restartButton").addEventListener("click", resetTest);
    $("#transferSize").addEventListener("input", () => {
      const results = state.lastResults;
      const download = results ? speedMbps(results.getDownloadBandwidth?.()) : null;
      const upload = results ? speedMbps(results.getUploadBandwidth?.()) : null;
      updateCustomCalculator(download, upload);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    init().catch(error => {
      console.error("Speed Test initialization failed:", error);
      $("#sessionLabel").textContent = "CONNECTION ERROR";
      setAccess("Could not verify your account", error?.message || "Reload the page or sign in again.", "Unavailable", true);
    });
  });
})();