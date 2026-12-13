(() => {
  "use strict";
  const SUPABASE_URL = "https://xrkqcvhjbpwlimchkodo.supabase.co";
  const SUPABASE_KEY = "sb_publishable_0EA48XrrGnfPE1Fh4Nw4vQ_wquyKdi2";
  const FUNCTION_NAME = "bug-hunt-ai-review";
  const CONSENT_VERSION = "bughunt-cloud-review-v1";
  const MAX_AI_SOURCE = 100000;
  const $ = (selector, root = document) => root.querySelector(selector);

  const likelySecret = source => [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i,
    /\b(?:sk_live_|sk_test_|gh[pousr]_|xox[baprs]-)[A-Za-z0-9_-]{12,}/,
    /\b(?:api[_-]?key|secret|access[_-]?token|password)\s*[:=]\s*["'][^"']{8,}["']/i,
    /\bAIza[0-9A-Za-z_-]{30,}/
  ].some(pattern => pattern.test(source));

  const escapeText = value => String(value ?? "");
  const severityOrder = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

  function addStylesheet() {
    if ($('link[data-bughunt-ai-css]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "bughunt-ai.css";
    link.dataset.bughuntAiCss = "true";
    document.head.append(link);
  }

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function buildPanel() {
    const findings = $("#findingsList");
    if (!findings || $("#bughuntAiPanel")) return;
    const panel = make("section", "bh-ai-panel");
    panel.id = "bughuntAiPanel";
    const head = make("div", "bh-ai-head");
    const copy = make("div", "");
    copy.append(make("small", "bh-ai-kicker", "OPTIONAL / CLOUD SECOND OPINION"));
    copy.append(make("h3", "", "Ask AI to review the same code"));
    copy.append(make("p", "", "Your local scan remains the primary result. Cloud review is optional and requires a fresh approval for each submission."));
    head.append(copy);
    const action = make("button", "bh-ai-button", "Request AI second opinion ↗");
    action.type = "button";
    action.id = "bughuntAiOpen";
    action.disabled = true;
    head.append(action);
    panel.append(head);
    panel.append(make("p", "bh-ai-status", "Run a local inspection first. No source code is sent automatically."));
    const result = make("div", "bh-ai-results");
    result.id = "bughuntAiResults";
    panel.append(result);
    findings.insertAdjacentElement("afterend", panel);
    action.addEventListener("click", openConsent);
  }

  function hasCompletedScan() {
    const summary = $("#findingsSummary")?.textContent || "";
    return /finding\(s\).*lines/i.test(summary) && Boolean($("#sourceCode")?.value.trim());
  }

  function updateAvailability() {
    const button = $("#bughuntAiOpen");
    if (button) button.disabled = !hasCompletedScan();
  }

  function buildModal() {
    if ($("#bughuntAiModal")) return $("#bughuntAiModal");
    const overlay = make("div", "bh-ai-overlay");
    overlay.id = "bughuntAiModal";
    overlay.hidden = true;
    const dialog = make("section", "bh-ai-dialog");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "bhAiTitle");
    const top = make("div", "bh-ai-dialog-top");
    const heading = make("div", "");
    heading.append(make("small", "bh-ai-kicker", "EXPLICIT PER-SUBMISSION CONSENT"));
    const title = make("h2", "", "Review before sharing");
    title.id = "bhAiTitle";
    heading.append(title);
    const close = make("button", "bh-ai-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close consent dialog");
    top.append(heading, close);
    dialog.append(top);
    dialog.append(make("p", "bh-ai-explain", "If you continue, the exact source shown below and a limited set of local findings will be sent to DEV TOOLBOX's Supabase Edge Function, which forwards them to Gemini for review. You will remain in this dashboard."));
    const details = make("div", "bh-ai-details");
    details.append(make("b", "", "Data sent"));
    const list = make("ul", "");
    ["Selected source code and language", "Selected local findings for context", "Your authenticated request and one-time consent metadata"].forEach(t => list.append(make("li", "", t)));
    details.append(list);
    details.append(make("p", "", "Source code is not saved by this function. The AI provider processes the submitted code to generate the review."));
    dialog.append(details);
    dialog.append(make("label", "bh-ai-source-label", "Exact source code to be submitted"));
    const preview = make("textarea", "bh-ai-preview");
    preview.id = "bhAiSourcePreview";
    preview.readOnly = true;
    preview.spellcheck = false;
    dialog.append(preview);
    const warning = make("p", "bh-ai-warning");
    warning.id = "bhAiWarning";
    warning.hidden = true;
    dialog.append(warning);
    const consent = make("label", "bh-ai-consent");
    const check = document.createElement("input");
    check.type = "checkbox";
    check.id = "bhAiConsentCheck";
    const consentText = make("span", "", "I understand this selected source code will leave my device and I authorize this one-time AI review. I have checked it for credentials and private information.");
    consent.append(check, consentText);
    dialog.append(consent);
    const footer = make("div", "bh-ai-dialog-actions");
    const cancel = make("button", "bh-ai-cancel", "Cancel — keep local results");
    cancel.type = "button";
    const submit = make("button", "bh-ai-button", "Approve and send once ↗");
    submit.type = "button";
    submit.id = "bhAiSubmit";
    submit.disabled = true;
    footer.append(cancel, submit);
    dialog.append(footer);
    overlay.append(dialog);
    document.body.append(overlay);

    const closeModal = () => { overlay.hidden = true; check.checked = false; submit.disabled = true; };
    close.addEventListener("click", closeModal);
    cancel.addEventListener("click", closeModal);
    overlay.addEventListener("click", event => { if (event.target === overlay) closeModal(); });
    check.addEventListener("change", () => { submit.disabled = !check.checked; });
    submit.addEventListener("click", sendApprovedReview);
    return overlay;
  }

  function openConsent() {
    const source = $("#sourceCode")?.value || "";
    let language = $("#language")?.value || "javascript";
    if (language === "auto") {
      const summary = $("#findingsSummary")?.textContent || "";
      const detected = summary.match(/·\s*([A-Z]+)\s*·/);
      language = detected ? detected[1].toLowerCase() : "javascript";
    }
    if (!source.trim()) return setStatus("Add code and run a local inspection first.", true);
    if (source.length > MAX_AI_SOURCE) return setStatus(`Cloud review is limited to ${MAX_AI_SOURCE.toLocaleString()} characters. Local analysis is unaffected.`, true);
    const modal = buildModal();
    $("#bhAiSourcePreview").value = source;
    const warning = $("#bhAiWarning");
    if (likelySecret(source)) {
      warning.textContent = "Potential credentials were detected. Remove or replace them in your editor before requesting cloud review. The function will reject code that still matches its secret checks.";
      warning.hidden = false;
      $("#bhAiSubmit").disabled = true;
      $("#bhAiConsentCheck").disabled = true;
    } else {
      warning.hidden = true;
      $("#bhAiConsentCheck").disabled = false;
      $("#bhAiSubmit").disabled = !$("#bhAiConsentCheck").checked;
    }
    modal.dataset.language = language;
    modal.hidden = false;
    $("#bhAiConsentCheck").checked = false;
    $("#bhAiSubmit").disabled = true;
  }

  function setStatus(message, error = false) {
    const status = $("#bughuntAiPanel .bh-ai-status");
    if (status) {
      status.textContent = message;
      status.classList.toggle("is-error", error);
    }
  }

  async function sha256(text) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, "0")).join("");
  }

  function localFindings() {
    const cards = Array.from(document.querySelectorAll("#findingsList .finding"));
    return cards.slice(0, 80).map(card => {
      const pill = $(".pill", card)?.textContent?.toLowerCase() || "medium";
      const title = $(".finding-title", card)?.textContent || "";
      const loc = $(".finding-loc", card)?.textContent || "";
      const line = Number((loc.match(/LINE\s+(\d+)/i) || [])[1]) || null;
      const category = (loc.split("·")[1] || "general").trim().toLowerCase();
      const paragraphs = Array.from(card.querySelectorAll(".finding-body p"));
      return { severity: pill, title, category, line, description: paragraphs[0]?.textContent || "" };
    });
  }

  async function sendApprovedReview() {
    const modal = $("#bughuntAiModal");
    const source = $("#bhAiSourcePreview")?.value || "";
    const language = modal?.dataset.language || "javascript";
    const button = $("#bhAiSubmit");
    if (!$("#bhAiConsentCheck")?.checked || !source || button.disabled) return;
    if (likelySecret(source)) {
      $("#bhAiWarning").hidden = false;
      $("#bhAiWarning").textContent = "Potential credentials detected. Nothing was sent. Remove them and review the source again.";
      return;
    }
    button.disabled = true;
    button.textContent = "Sending approved review…";
    setStatus("Sending the approved source to the secure review endpoint…");
    try {
      if (!window.supabase?.createClient) throw new Error("Supabase client library is unavailable.");
      const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      const { data: sessionData, error: sessionError } = await client.auth.getSession();
      if (sessionError || !sessionData?.session) throw new Error("Your session has expired. Sign in again before requesting cloud review.");
      const approvedAt = new Date().toISOString();
      const consent = {
        approved: true,
        scope: "single_submission",
        version: CONSENT_VERSION,
        approved_at: approvedAt,
        source_sha256: await sha256(source)
      };
      const { data, error } = await client.functions.invoke(FUNCTION_NAME, {
        body: {
          source_code: source,
          language,
          local_findings: localFindings(),
          consent
        }
      });
      if (error) {
        const context = error.context;
        let detail = data?.message || data?.error;
        if (!detail && context?.json) {
          try { const parsed = await context.json(); detail = parsed.message || parsed.error; } catch { /* ignore non-JSON response */ }
        }
        throw new Error(detail || error.message || "Cloud review failed.");
      }
      if (!data?.success || !Array.isArray(data.findings)) throw new Error(data?.message || "The cloud review returned an invalid response.");
      modal.hidden = true;
      $("#bhAiConsentCheck").checked = false;
      renderCloudFindings(data.findings, data.model);
      setStatus(`Cloud review completed · ${data.findings.length} additional finding(s). Your local findings were preserved.`);
    } catch (error) {
      setStatus(`${error.message || "Cloud review failed."} Your local results remain available.`, true);
    } finally {
      button.textContent = "Approve and send once ↗";
      button.disabled = true;
    }
  }

  function renderCloudFindings(findings, model) {
    const host = $("#bughuntAiResults");
    host.replaceChildren();
    const heading = make("div", "bh-ai-result-heading");
    heading.append(make("b", "", "AI second-opinion findings"));
    heading.append(make("span", "", `${findings.length} finding(s) · ${escapeText(model || "Gemini")}`));
    host.append(heading);
    if (!findings.length) {
      host.append(make("p", "bh-ai-no-findings", "The AI review did not return additional findings. This does not prove the code is bug-free."));
      return;
    }
    findings.sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9));
    findings.forEach(item => {
      const article = make("article", "bh-ai-finding");
      const top = make("div", "bh-ai-finding-top");
      const severity = make("span", `bh-ai-pill ${item.severity || "medium"}`, String(item.severity || "medium").toUpperCase());
      const title = make("b", "", item.title || "Possible issue");
      const location = make("span", "", item.line ? `LINE ${item.line}` : "LINE UNCERTAIN");
      top.append(severity, title, location);
      article.append(top);
      article.append(make("p", "", item.description || "No description supplied."));
      if (item.evidence) article.append(make("p", "bh-ai-evidence", `Evidence: ${item.evidence}`));
      if (item.suggestion) article.append(make("p", "bh-ai-suggestion", `Suggested action: ${item.suggestion}`));
      article.append(make("small", "bh-ai-confidence", `AI confidence: ${item.confidence || "medium"} · Cloud AI suggestion — verify before changing code.`));
      host.append(article);
    });
  }

  function init() {
    addStylesheet();
    buildPanel();
    buildModal();
    updateAvailability();
    const summary = $("#findingsSummary");
    if (summary) new MutationObserver(updateAvailability).observe(summary, { childList: true, characterData: true, subtree: true });
    const scanButton = $("#scanButton");
    if (scanButton) scanButton.addEventListener("click", () => setTimeout(updateAvailability, 120));
    const source = $("#sourceCode");
    if (source) source.addEventListener("input", updateAvailability);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
