(() => {
  "use strict";

  // DevToolsBox Speed Test. Existing Supabase wallet entitlement is preserved.
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const TOOL_ID = "c5a14047-e912-40e4-9f5d-9d0ca365bb8f";
  const TOOL_PRICE = 100;
  const TOOL_DAYS = 7;
  const $ = selector => document.querySelector(selector);

  const state = {
    client: null, user: null, engine: null, running: false,
    finished: false, phase: "", lastResults: null,
    warningMessages: new Set(), finishTimer: null
  };

  // Keep technical details in the developer console, never in customer-facing UI.
  function logTechnical(label, detail) {
    console.warn(`[DevToolsBox Speed Test] ${label}`, detail || "");
  }

  function toast(message) {
    const node = $("#toast");
    if (!node) return;
    node.textContent = message;
    node.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => node.classList.remove("show"), 3600);
  }

  function showError(message) {
    const node = $("#testError");
    if (!node) return;
    node.textContent = message;
    node.hidden = false;
  }

  function clearError() {
    const node = $("#testError");
    if (!node) return;
    node.textContent = "";
    node.hidden = true;
    state.warningMessages.clear();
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

  function safeNumber(value) {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }

  function format(value, digits = 1) {
    return safeNumber(value) === null ? "—" : value.toFixed(digits);
  }

  function setMetric(selector, value, digits = 1) {
    const node = $(selector);
    if (node) node.textContent = format(value, digits);
  }

  function speedMbps(bitsPerSecond) {
    return Number.isFinite(bitsPerSecond) && bitsPerSecond > 0
      ? bitsPerSecond / 1e6 : null;
  }

  function formatDuration(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "—";
    if (seconds < 1) return "Under 1 sec";
    const rounded = Math.ceil(seconds);
    const hours = Math.floor(rounded / 3600);
    const minutes = Math.floor((rounded % 3600) / 60);
    const secs = rounded % 60;
    const parts = [];
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    if (secs && parts.length < 2) parts.push(`${secs}s`);
    return parts.slice(0, 2).join(" ") || "0s";
  }

  // Decimal MB: 1 GB = 1,000 MB. Mbps is converted to MB/s by dividing by 8.
  function transferSeconds(sizeMB, mbps) {
    if (!Number.isFinite(sizeMB) || sizeMB <= 0 ||
        !Number.isFinite(mbps) || mbps <= 0) return null;
    return (sizeMB * 8) / mbps;
  }

  function updateGauge(downloadMbps) {
    if (!Number.isFinite(downloadMbps) || downloadMbps < 0) return;
    const degrees = Math.min(downloadMbps / 1000, 1) * 360;
    $("#speedRing").style.background =
      `conic-gradient(var(--accent) ${degrees}deg,#254737 ${degrees}deg,#1a3528 360deg)`;
  }

  function updateCustomCalculator(download, upload) {
    const input = $("#transferSize");
    if (!input) return;
    const size = Number(input.value);
    const valid = Number.isFinite(size) && size >= 1 && size <= 100000;
    $("#customDownloadEta").textContent = valid
      ? formatDuration(transferSeconds(size, download)) : "Enter 1–100,000 MB";
    $("#customUploadEta").textContent = valid
      ? formatDuration(transferSeconds(size, upload)) : "Enter 1–100,000 MB";
  }

  function updateTransferCalculations(download, upload) {
    $("#time100").textContent = formatDuration(transferSeconds(100, download));
    $("#time1000").textContent = formatDuration(transferSeconds(1000, download));
    $("#upload100").textContent = formatDuration(transferSeconds(100, upload));

    const ratio = download > 0 && upload > 0 ? download / upload : null;
    $("#speedRatio").textContent = ratio === null ? "—" :
      ratio >= 1 ? `${ratio.toFixed(2)} : 1` : `1 : ${(1 / ratio).toFixed(2)}`;
    $("#downloadMB").textContent = download > 0 ? `${(download / 8).toFixed(2)} MB/s` : "— MB/s";
    $("#uploadMB").textContent = upload > 0 ? `${(upload / 8).toFixed(2)} MB/s` : "— MB/s";
    updateCustomCalculator(download, upload);
  }

  function updateLatencyAnalysis(latency, downLoaded, upLoaded) {
    const downDelta = Number.isFinite(latency) && Number.isFinite(downLoaded)
      ? downLoaded - latency : null;
    const upDelta = Number.isFinite(latency) && Number.isFinite(upLoaded)
      ? upLoaded - latency : null;

    $("#downloadDelta").textContent = downDelta === null ? "—" :
      `${downDelta > 0 ? "+" : ""}${downDelta.toFixed(1)} ms`;
    $("#uploadDelta").textContent = upDelta === null ? "—" :
      `${upDelta > 0 ? "+" : ""}${upDelta.toFixed(1)} ms`;
    $("#downloadDeltaNote").textContent = downDelta === null
      ? "This check could not be completed." : "Extra response time while downloading.";
    $("#uploadDeltaNote").textContent = upDelta === null
      ? "Not measured in this test." : "Extra response time while uploading.";

    const values = [downDelta, upDelta].filter(Number.isFinite).map(v => Math.max(0, v));
    if (!values.length) {
      $("#bufferGrade").textContent = "Not available";
      $("#bufferNote").textContent = "We couldn't complete the response-time checks during data transfer.";
      return;
    }
    const max = Math.max(...values);
    const grade = max <= 10 ? "Low added delay" : max <= 30
      ? "Some added delay" : max <= 60 ? "More added delay" : "High added delay";
    $("#bufferGrade").textContent = grade;
    $("#bufferNote").textContent =
      "This is a simple guide based on the measurements we received, not a formal network rating.";
  }

  function updateQuality(latency, jitter) {
    if (!Number.isFinite(latency) && !Number.isFinite(jitter)) {
      $("#qualityLabel").textContent = "NOT AVAILABLE";
      $("#qualityHeadline").textContent = "Response time not measured";
      $("#qualityDescription").textContent =
        "We couldn't collect enough response-time information during this test.";
      return;
    }
    const headline = Number.isFinite(latency)
      ? latency <= 30 ? "Quick response time" : latency <= 70
        ? "Average response time" : "Slow response time"
      : "Response-time check incomplete";
    $("#qualityLabel").textContent = Number.isFinite(latency) && latency <= 30
      ? "GOOD RESPONSE" : Number.isFinite(latency) && latency <= 70
        ? "AVERAGE RESPONSE" : "CHECK RESPONSE";
    $("#qualityHeadline").textContent = headline;
    const details = [];
    if (Number.isFinite(latency)) details.push(`Response time: ${latency.toFixed(1)} ms.`);
    if (Number.isFinite(jitter)) details.push(`Connection variation: ${jitter.toFixed(1)} ms.`);
    $("#qualityDescription").textContent = details.join(" ") ||
      "Some response-time information is missing.";
  }

  function readResults(results) {
    if (!results) return null;
    const read = method => {
      try {
        const value = results[method]?.();
        return Number.isFinite(value) && value >= 0 ? value : null;
      } catch (error) {
        logTechnical(`Could not read ${method}`, error);
        return null;
      }
    };
    return {
      download: speedMbps(read("getDownloadBandwidth")),
      upload: speedMbps(read("getUploadBandwidth")),
      latency: read("getUnloadedLatency"),
      jitter: read("getUnloadedJitter"),
      downLoaded: read("getDownLoadedLatency"),
      upLoaded: read("getUpLoadedLatency")
    };
  }

  function updateResults(results) {
    if (!results) return;
    state.lastResults = results;
    const data = readResults(results);
    if (!data) return;

    if (data.download !== null) setMetric("#downloadValue", data.download, 2);
    if (data.upload !== null) setMetric("#uploadValue", data.upload, 2);
    if (data.latency !== null) setMetric("#latencyValue", data.latency, 1);
    if (data.jitter !== null) setMetric("#jitterValue", data.jitter, 1);
    if (data.downLoaded !== null) setMetric("#downLoadedValue", data.downLoaded, 1);
    if (data.upLoaded !== null) setMetric("#upLoadedValue", data.upLoaded, 1);

    updateTransferCalculations(data.download, data.upload);
    updateLatencyAnalysis(data.latency, data.downLoaded, data.upLoaded);
    updateQuality(data.latency, data.jitter);
    if (data.download !== null) updateGauge(data.download);

    if (state.phase === "DOWNLOAD" && data.download !== null) {
      $("#primarySpeed").textContent = format(data.download, 2);
      $("#primaryUnit").textContent = "Mbps";
    } else if (state.phase === "UPLOAD" && data.upload !== null) {
      $("#primarySpeed").textContent = format(data.upload, 2);
      $("#primaryUnit").textContent = "Mbps";
    } else if (state.phase === "LATENCY" && data.latency !== null) {
      $("#primarySpeed").textContent = format(data.latency, 1);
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
    const progress = { DOWNLOAD: 30, UPLOAD: 60, LATENCY: 84, MEASURING: 15 }[phase];
    const copy = {
      DOWNLOAD: "Checking how quickly you can receive data.",
      UPLOAD: "Checking how quickly you can send data.",
      LATENCY: "Checking how quickly your connection responds.",
      MEASURING: "Checking your internet connection."
    };
    setState("RUNNING", phase, copy[phase], true, progress);
  }

  function addFriendlyWarning(kind) {
    const messages = {
      loaded: "Some response-time checks could not finish. Your other results are still available.",
      partial: "We got some results, but not all. You can still view the results we received.",
      connection: "Your connection was interrupted. Check your internet and try again.",
      server: "We couldn't reach the test service. Please try again shortly.",
      timeout: "This is taking longer than expected. Please try the test again."
    };
    const message = messages[kind] || messages.partial;
    if (state.warningMessages.has(message)) return;
    state.warningMessages.add(message);
    showError(message);
  }

  function classifyMeasurementProblem(message, status) {
    const text = String(message || "").toLowerCase();
    if (/loaded.?latency|during=upload|during=download/.test(text)) return "loaded";
    if (/timeout|timed out|abort/.test(text)) return "timeout";
    if (/network|connection|failed to fetch|load failed/.test(text)) return "connection";
    if (status >= 500 || /server|service unavailable/.test(text)) return "server";
    return "partial";
  }

  function showFinal(results) {
    state.running = false;
    state.finished = true;
    updateResults(results);
    const finalData = readResults(results);
    if (!finalData || finalData.download === null || finalData.upload === null || finalData.latency === null) {
      addFriendlyWarning("partial");
    }
    const duration = results?.getTotalDurationMs?.();
    $("#testDuration").textContent = Number.isFinite(duration)
      ? `Test finished in ${(duration / 1000).toFixed(1)} seconds.` : "Test finished.";
    $("#primarySpeed").textContent = $("#downloadValue").textContent;
    $("#primaryUnit").textContent = "Mbps DL";
    setState("COMPLETE", "RESULTS READY",
      state.warningMessages.size
        ? "Some checks were unavailable, but the results we collected are shown below."
        : "Your results are ready. You can run another test whenever you like.",
      false, 100);
    $("#startButton").hidden = true;
    $("#restartButton").hidden = false;
    if (state.warningMessages.size) addFriendlyWarning("partial");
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
    $("#speedRing").style.background =
      "conic-gradient(var(--accent) 28deg,#254737 28deg,#1a3528 360deg)";
    setState("RUNNING", "STARTING", "Getting the speed test ready…", true, 8);
    $("#testDuration").textContent = "Test in progress. Please keep this page open.";

    try {
      const module = await import("https://esm.sh/@cloudflare/speedtest@1.18.0");
      const SpeedTest = module.default;
      if (typeof SpeedTest !== "function") throw new Error("engine-unavailable");

      const engine = new SpeedTest({
        autoStart: false,
        // Use Cloudflare's current target-based configuration.
        measurementTargets: ["https://speed.cloudflare.com"],
        // A 60-second ceiling prevents a test from hanging indefinitely.
        abortTestDuration: 60000,
        // Skip both optional loaded-latency checks. The reported failure
        // came from Cloudflare's extra loaded-latency request, not the
        // core download, upload, or idle-latency measurements.
        measureDownloadLoadedLatency: false,
        measureUploadLoadedLatency: false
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
        // Keep the original detail for troubleshooting only.
        logTechnical("Measurement warning", { message, status });
        addFriendlyWarning(classifyMeasurementProblem(message, status));
      };
      engine.onFinish = results => showFinal(results);
      engine.play();
    } catch (error) {
      logTechnical("Test could not start", error);
      state.running = false;
      state.engine = null;
      $("#startButton").disabled = false;
      setState("NOT READY", "TEST NOT STARTED",
        "We couldn't start the speed test. Check your internet connection and try again.",
        false, 0);
      showError("The speed test couldn't start. Please check your connection and try again.");
      $("#testDuration").textContent = "No test was completed.";
    }
  }

  function resetTest() {
    if (state.engine?.isRunning) {
      try { state.engine.pause(); } catch (error) { logTechnical("Could not stop previous test", error); }
    }
    state.engine = null;
    state.running = false;
    state.finished = false;
    state.phase = "";
    state.lastResults = null;
    state.warningMessages.clear();

    ["#downloadValue", "#uploadValue", "#latencyValue", "#jitterValue",
      "#downLoadedValue", "#upLoadedValue"].forEach(s => $(s).textContent = "—");
    $("#downloadMB").textContent = "— MB/s";
    $("#uploadMB").textContent = "— MB/s";
    ["#time100", "#time1000", "#upload100", "#speedRatio",
      "#customDownloadEta", "#customUploadEta"].forEach(s => $(s).textContent = "—");
    $("#downloadDelta").textContent = "—";
    $("#uploadDelta").textContent = "—";
    $("#downloadDeltaNote").textContent = "Compared with normal response time.";
    $("#uploadDeltaNote").textContent = "Not measured in this test.";
    $("#bufferGrade").textContent = "Not measured";
    $("#bufferNote").textContent = "This compares response time during a transfer with normal response time.";
    $("#qualityLabel").textContent = "NOT TESTED";
    $("#qualityHeadline").textContent = "Waiting for results";
    $("#qualityDescription").textContent = "Your connection observations will appear here after a test.";
    $("#primarySpeed").textContent = "—";
    $("#primaryUnit").textContent = "Mbps";
    $("#speedRing").style.background =
      "conic-gradient(var(--accent) 0deg,#254737 0deg,#1a3528 360deg)";
    $("#startButton").hidden = false;
    $("#startButton").disabled = false;
    $("#restartButton").hidden = true;
    clearError();
    setState("READY", "READY", "Run a test to check your internet connection.", false, 0);
    $("#testDuration").textContent = "A full test may take up to a minute. Gauge scale: 0–1,000 Mbps.";
    updateCustomCalculator(null, null);
  }

  function showTestArea(expiresAt) {
    $("#accessPanel").hidden = true;
    $("#testLayout").hidden = false;
    $("#startButton").disabled = false;
    if (expiresAt) {
      $("#testDuration").textContent =
        `Your access is active until ${new Date(expiresAt).toLocaleString()}.`;
    }
  }

  async function loadAccess() {
    const { data, error } = await state.client.rpc("wallet_list_my_active_unlocks");
    if (error) throw error;
    const active = (Array.isArray(data) ? data : []).find(item =>
      item.tool_id === TOOL_ID && new Date(item.expires_at).getTime() > Date.now()
    );

    if (active) {
      setAccess("Your weekly access is active",
        `You can use the Speed Test until ${new Date(active.expires_at).toLocaleString()}.`,
        "ACCESS ACTIVE", true);
      showTestArea(active.expires_at);
      return;
    }

    const { data: wallet, error: walletError } =
      await state.client.rpc("wallet_get_my_balance");
    if (walletError) throw walletError;
    const balance = Number(wallet?.balance_available ?? 0);
    setAccess("Unlock the Speed Test",
      `A seven-day pass costs ${TOOL_PRICE} coins. Your available balance is ${balance.toLocaleString()} coins.`,
      balance >= TOOL_PRICE ? "Unlock for 100 coins" : "Get coins ↗", false);
    $("#unlockButton").dataset.action = balance >= TOOL_PRICE ? "unlock" : "wallet";
    $("#accessPanel").hidden = false;
    $("#testLayout").hidden = true;
  }

  async function unlock() {
    const button = $("#unlockButton");
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Please wait…";
    try {
      const { data, error } = await state.client.rpc("wallet_unlock_tool", {
        p_tool_id: TOOL_ID
      });
      if (error) throw error;
      if (!data?.success && data?.insufficient_coins) {
        setAccess("You need more coins",
          `You need ${Number(data.required ?? TOOL_PRICE)} coins. Your current balance is ${Number(data.balance ?? 0)} coins.`,
          "Get coins ↗", false);
        button.dataset.action = "wallet";
        return;
      }
      if (!data?.success) throw new Error("Unlock was not confirmed.");
      toast(data.already_unlocked ? "Your weekly access is already active." :
        "Speed Test unlocked for seven days.");
      await loadAccess();
    } catch (error) {
      logTechnical("Wallet unlock failed", error);
      setAccess("We couldn't complete the unlock",
        "Please check your coin balance and try again. If the problem continues, contact support.",
        "Try again", false);
      button.dataset.action = "unlock";
    }
  }

  function detectEnvironment() {
    const connection = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    $("#connectionType").textContent = connection?.type || "Not available";
    $("#effectiveType").textContent = connection?.effectiveType || "Not available";
    $("#downlinkHint").textContent = Number.isFinite(connection?.downlink)
      ? `${connection.downlink} Mbps (estimate)` : "Not available";
    const ua = navigator.userAgent;
    $("#browserName").textContent = /Edg\//.test(ua) ? "Microsoft Edge" :
      /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" :
      /Safari\//.test(ua) && !/Chrome\//.test(ua) ? "Safari" : "Other browser";
    $("#platformName").textContent =
      navigator.userAgentData?.platform || navigator.platform || "Not available";
  }

  function setupInstallHelp() {
    const button = $("#iosInstallButton");
    const standalone = window.matchMedia("(display-mode: standalone)").matches ||
      navigator.standalone === true;
    const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (button && isIOS && !standalone) {
      button.hidden = false;
      button.addEventListener("click", () =>
        toast("Open Safari's Share menu, then choose 'Add to Home Screen'."));
    }
  }

  // Prevent common keyboard and touch gestures that trigger a page refresh.
  // Browser menus and hardware controls are outside a webpage's control.
  function preventPageRefreshGestures() {
    document.addEventListener("keydown", event => {
      const key = String(event.key || "").toLowerCase();
      const refreshKey = key === "f5" ||
        ((event.ctrlKey || event.metaKey) && key === "r");
      if (refreshKey) {
        event.preventDefault();
        event.stopPropagation();
        toast("Use the Run Test Again button to repeat the speed test.");
      }
    }, true);

    let startY = 0;
    document.addEventListener("touchstart", event => {
      if (event.touches?.length === 1) startY = event.touches[0].clientY;
    }, { passive: true });
    document.addEventListener("touchmove", event => {
      if (event.touches?.length !== 1) return;
      const target = event.target;
      const scrollable = target?.closest?.(
        "input, textarea, select, [contenteditable='true'], .scrollable, [data-allow-scroll]"
      );
      if (window.scrollY <= 0 && event.touches[0].clientY > startY && !scrollable) {
        event.preventDefault();
      }
    }, { passive: false });
    document.addEventListener("contextmenu", event => {
      // Leave normal context menus available; do not interfere with browser controls.
    });
  }

  async function init() {
    $("#year").textContent = String(new Date().getFullYear());
    detectEnvironment();
    setupInstallHelp();
    preventPageRefreshGestures();

    if (!window.supabase?.createClient) throw new Error("Supabase client unavailable");
    state.client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    const { data, error } = await state.client.auth.getSession();
    if (error || !data?.session) {
      window.location.replace("index.html");
      return;
    }
    state.user = data.session.user;
    $("#sessionLabel").textContent = "SIGNED IN";

    state.client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" || !session) {
        window.location.replace("index.html");
      } else {
        state.user = session.user;
      }
    });

    await loadAccess();
    $("#unlockButton").addEventListener("click", () => {
      if ($("#unlockButton").dataset.action === "wallet") {
        window.location.href = "wallet.html";
      } else unlock();
    });
    $("#startButton").addEventListener("click", runTest);
    $("#restartButton").addEventListener("click", resetTest);
    $("#transferSize").addEventListener("input", () => {
      const data = state.lastResults ? readResults(state.lastResults) : null;
      updateCustomCalculator(data?.download ?? null, data?.upload ?? null);
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    init().catch(error => {
      logTechnical("Page setup failed", error);
      const label = $("#sessionLabel");
      if (label) label.textContent = "NOT READY";
      setAccess("We couldn't open the Speed Test",
        "Please check your internet connection and sign in again. If this continues, contact support.",
        "Unavailable", true);
    });
  });
})();
