/* tool-errors.js — DEV TOOLBOX / CODE ERRORS
 * Sections: 1 Utilities | 2 Backend integration | 3 Languages | 4 Local analysis engine
 *           5 Reports | 6 State, editor | 7 Rendering | 8 History | 9 Import/export
 *           10 Navigation, dialogs, notifications | 11 Init
 */
'use strict';
(function () {

  /* ================= 1. UTILITIES ================= */
  const $ = (id) => document.getElementById(id);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const tick = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)));
  const hashStr = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + ':' + s.length; };
  const fmtDate = (iso) => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }); };
  const S = (v, max) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, max || 500);
  const N = (v, d) => { const n = Number(v); return Number.isFinite(n) ? n : (d === undefined ? 0 : d); };
  const A = (v, max) => (Array.isArray(v) ? v.slice(0, max || 500) : []);

  /** Safe element builder: text is always inserted as text, never as HTML. */
  function h(tag, props, ...kids) {
    const e = document.createElement(tag);
    if (props) for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k === 'dataset') Object.assign(e.dataset, v);
      else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : String(v));
    }
    for (const kid of kids.flat()) { if (kid == null || kid === false) continue; e.append(typeof kid === 'object' ? kid : String(kid)); }
    return e;
  }
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    remove(k) { try { localStorage.removeItem(k); } catch (e) { /* storage unavailable */ } }
  };
  const KEYS = { tabs: 'te_tabs', history: 'te_history', settings: 'te_settings' };
  function download(name, text, mime) {
    const url = URL.createObjectURL(new Blob([text], { type: mime }));
    const a = h('a', { href: url, download: name }); document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const t = h('textarea', { style: 'position:fixed;opacity:0' }); t.value = text; document.body.append(t); t.select();
      let ok = false; try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } t.remove(); return ok;
    }
  }
  const safeName = (s) => String(s || 'report').replace(/[^\w.-]+/g, '_').slice(0, 60);

  /* ================= 2. BACKEND INTEGRATION (isolated) =================
   * The platform provides window.DevToolboxBackend later. Nothing here invents URLs, tables or payments.
   *   getWallet():      Promise<{ coins:number, accessStatus:'active'|'locked'|'expired', expiresAt:ISOString|null,
   *                               accountStatus:string, displayName:string }>
   *   unlockTool():     Promise<void>
   *   analyzeWithAI(p): Promise<{ summary, explanation, problems:[{title,severity,line,why,fix}], improvedCode, notes }>
   *                     p = { mode, language, fileName, code }  (called only after per-submission consent)
   * Dispatch window event "devtoolbox:backend-ready" after defining it to refresh the wallet. */
  const Backend = {
    hook() { return window.DevToolboxBackend || null; },
    has(fn) { const b = this.hook(); return !!(b && typeof b[fn] === 'function'); }
  };
  const AiService = {
    isConnected() { return Backend.has('analyzeWithAI'); },
    
async request(payload, ticket) {
  if (!ticket || ticket.used ||
      ticket.hash !== hashStr(payload.code)) {
    throw new Error(
      'Consent is missing, already used, or the code changed.'
    );
  }

  ticket.used = true;

  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(payload.code)
  );

  const sourceHash = Array.from(new Uint8Array(digest))
    .map(v => v.toString(16).padStart(2, '0'))
    .join('');

  const consent = {
    approved: true,
    scope: 'single_submission',
    version: 'code-explainer-cloud-v1',
    approved_at: new Date(ticket.grantedAt).toISOString(),
    source_sha256: sourceHash
  };

  const raw = await Backend.hook().analyzeWithAI(
    Object.freeze({ ...payload, consent })
  );

  return normalizeAi(raw);
}
    
  };
  
function normalizeAi(raw) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Unexpected AI response.');
  }

  const a = raw.analysis || raw;

  const severity = value => {
    const v = String(value || '').toLowerCase();
    if (['critical', 'high', 'error'].includes(v)) return 'error';
    if (['medium', 'warning'].includes(v)) return 'warning';
    return 'info';
  };

  const notes = [
    a.confidence ? 'Confidence: ' + a.confidence : '',
    a.complexity ? 'Complexity: ' + a.complexity : '',
    ...A(a.limitations, 20).map(x => 'Limitation: ' + S(x, 500)),
    ...A(a.improvements, 20).map(x =>
      'Improvement: ' + S(x && x.suggestion, 500)
    )
  ].filter(Boolean).join('\n');

  return {
    summary: S(a.overview || a.summary, 5000),
    explanation: S(
      a.beginner_explanation || a.explanation, 20000
    ),
    improvedCode: S(a.improvedCode, 30000),
    notes: S(notes || a.notes, 5000),

    problems: A(a.diagnostics || a.problems, 100).map(p => ({
      title: S(p && p.title, 200),
      severity: severity(p && p.severity),
      line: p && p.line != null ? N(p.line, 0) || null : null,
      why: S(p && (p.detail || p.why), 1500),
      fix: S(p && (p.fix || p.suggestion), 1500)
    })),

    mode: S(raw.mode, 20),
    generatedAt: S(raw.generatedAt, 40) ||
      new Date().toISOString()
  };
}
  


  /* ================= 3. LANGUAGES ================= */
  const LANGUAGES = {
    javascript: { label: 'JavaScript', ext: ['js', 'mjs', 'cjs', 'jsx'], local: true, hints: [/\b(const|let|var)\s+\w+\s*=/, /=>/, /\bfunction\s*\w*\s*\(/, /\bconsole\.\w+\(/, /\bdocument\./, /\brequire\(|\bimport\s.+from\s/] },
    typescript: { label: 'TypeScript', ext: ['ts', 'tsx'], local: false, hints: [/:\s*(string|number|boolean|any|void)\b/, /\binterface\s+\w+\s*\{/, /\btype\s+\w+\s*=/, /<\w+>\(/] },
    python: { label: 'Python', ext: ['py'], local: false, hints: [/^\s*def\s+\w+\(.*\)\s*:/m, /^\s*(elif|except)\b/m, /^\s*import\s+\w+\s*$/m, /\bprint\(/] },
    html: { label: 'HTML', ext: ['html', 'htm'], local: false, hints: [/<!doctype html/i, /<\/?(div|span|html|body|head)\b/i] },
    css: { label: 'CSS', ext: ['css'], local: false, hints: [/[.#]?[\w-]+\s*\{[^}]*:[^}]*;/, /@media\b/] },
    json: { label: 'JSON', ext: ['json'], local: false, hints: [] },
    java: { label: 'Java', ext: ['java'], local: false, hints: [/\bpublic\s+(static\s+)?(class|void)\b/, /System\.out\.print/] },
    php: { label: 'PHP', ext: ['php'], local: false, hints: [/<\?php/, /\$\w+\s*=/] },
    cpp: { label: 'C / C++', ext: ['c', 'cpp', 'h'], local: false, hints: [/#include\s*</, /\bstd::/, /\bint\s+main\s*\(/] },
    text: { label: 'Plain text', ext: ['txt'], local: false, hints: [] }
  };
  function detectLanguage(code, fileName) {
    const m = /\.([a-z0-9]+)$/i.exec(fileName || '');
    if (m) { const ext = m[1].toLowerCase(); for (const [k, v] of Object.entries(LANGUAGES)) if (v.ext.includes(ext)) return k; }
    const t = code.trim(); if (!t) return null;
    if (/^[\[{]/.test(t)) { try { JSON.parse(t); return 'json'; } catch (e) { /* not JSON */ } }
    let best = null, bestScore = 0;
    for (const [k, v] of Object.entries(LANGUAGES)) { const s = v.hints.reduce((n, re) => n + (re.test(code) ? 1 : 0), 0); if (s > bestScore) { best = k; bestScore = s; } }
    return bestScore ? best : null;
  }

  /* ================= 4. LOCAL ANALYSIS ENGINE (JavaScript) =================
   * Pattern based. It is NOT a compiler. Every finding carries a confidence label:
   * confirmed = the pattern is literally present, likely = strong signs, possible = a guess to verify. */
  const KEYWORDS = new Set('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new of return super switch this throw try typeof var void while with yield await async static get set null true false undefined NaN Infinity arguments from as'.split(' '));
  const GLOBALS = new Set(('window document console Math JSON Date Object Array String Number Boolean Symbol BigInt Map Set WeakMap WeakSet Promise Proxy Reflect RegExp Error TypeError RangeError SyntaxError EvalError URIError parseInt parseFloat isNaN isFinite encodeURIComponent decodeURIComponent encodeURI decodeURI setTimeout clearTimeout setInterval clearInterval requestAnimationFrame cancelAnimationFrame fetch XMLHttpRequest FormData Headers Request Response URL URLSearchParams AbortController Blob File FileReader localStorage sessionStorage navigator location history screen alert confirm prompt performance crypto indexedDB Intl globalThis self module exports require process Buffer queueMicrotask structuredClone atob btoa Event CustomEvent HTMLElement Element Node NodeList MutationObserver IntersectionObserver ResizeObserver WebSocket Worker Image Audio Notification getComputedStyle matchMedia Uint8Array Int8Array Uint16Array Int16Array Uint32Array Int32Array Float32Array Float64Array ArrayBuffer DataView TextEncoder TextDecoder define').split(' '));
  const WEB_APIS = ['fetch', 'XMLHttpRequest', 'localStorage', 'sessionStorage', 'document', 'window', 'navigator', 'WebSocket', 'indexedDB', 'FileReader', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'Promise'];

  /** Replace strings, comments and regex literals with spaces. Line numbers are preserved. */
  function maskCode(src) {
    let out = '', i = 0, line = 1, prev = '', prevWord = '', word = '', inWord = false;
    const n = src.length, issues = [], tpl = [];
    const blank = (c) => (c === '\n' ? '\n' : ' ');
    const regexOk = () => prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev) || ['return', 'typeof', 'case', 'in', 'of', 'void', 'delete', 'throw', 'else', 'do'].includes(prevWord);
    const scanTpl = () => {
      while (i < n) {
        const ch = src[i];
        if (ch === '\\') { out += ' ' + blank(src[i + 1] || ' '); if (src[i + 1] === '\n') line++; i += 2; continue; }
        if (ch === '`') { out += '`'; i++; return 'end'; }
        if (ch === '$' && src[i + 1] === '{') { out += '${'; i += 2; tpl.push(0); return 'expr'; }
        if (ch === '\n') line++;
        out += blank(ch); i++;
      }
      return 'eof';
    };
    while (i < n) {
      const c = src[i], d = src[i + 1];
      if (c === '\n') { line++; out += c; i++; inWord = false; continue; }
      if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { out += ' '; i++; } continue; }
      if (c === '/' && d === '*') {
        const s = line; out += '  '; i += 2; let closed = false;
        while (i < n) { if (src[i] === '*' && src[i + 1] === '/') { out += '  '; i += 2; closed = true; break; } if (src[i] === '\n') line++; out += blank(src[i]); i++; }
        if (!closed) issues.push({ line: s, msg: 'Unterminated block comment' }); continue;
      }
      if (c === '"' || c === "'") {
        const s = line; out += c; i++; let closed = false;
        while (i < n) {
          const ch = src[i];
          if (ch === '\\') { out += ' ' + blank(src[i + 1] || ' '); if (src[i + 1] === '\n') line++; i += 2; continue; }
          if (ch === c) { out += c; i++; closed = true; break; }
          if (ch === '\n') break;
          out += ' '; i++;
        }
        if (!closed) issues.push({ line: s, msg: 'Unterminated string literal' });
        prev = c; prevWord = ''; inWord = false; continue;
      }
      if (c === '`') {
        const s = line; out += '`'; i++;
        if (scanTpl() === 'eof') issues.push({ line: s, msg: 'Unterminated template literal' });
        prev = '`'; prevWord = ''; inWord = false; continue;
      }
      if (c === '/' && regexOk()) {
        let j = i + 1, cls = false, ok = false;
        while (j < n && src[j] !== '\n') {
          const ch = src[j];
          if (ch === '\\') { j += 2; continue; }
          if (ch === '[') cls = true; else if (ch === ']') cls = false; else if (ch === '/' && !cls) { ok = true; break; }
          j++;
        }
        if (ok && j > i + 1) {
          out += '/' + ' '.repeat(j - i - 1) + '/'; i = j + 1;
          while (i < n && /[a-z]/i.test(src[i])) { out += ' '; i++; }
          prev = 'x'; prevWord = ''; inWord = false; continue;
        }
      }
      if (c === '{' && tpl.length) tpl[tpl.length - 1]++;
      if (c === '}' && tpl.length) {
        if (tpl[tpl.length - 1] === 0) {
          tpl.pop(); out += '}'; i++;
          const s = line; if (scanTpl() === 'eof') issues.push({ line: s, msg: 'Unterminated template literal' });
          continue;
        }
        tpl[tpl.length - 1]--;
      }
      out += c; i++;
      if (/\s/.test(c)) { if (inWord) { prevWord = word; inWord = false; } continue; }
      if (/[\w$]/.test(c)) { if (!inWord) { word = ''; inWord = true; } word += c; prev = c; }
      else { inWord = false; prevWord = ''; prev = c; }
    }
    return { clean: out, issues };
  }

  function buildPairs(clean) {
    const pair = new Map(), st = [];
    for (let i = 0; i < clean.length; i++) {
      const c = clean[i];
      if ('([{'.includes(c)) st.push(i);
      else if (')]}'.includes(c)) {
        const j = st.pop();
        if (j !== undefined && '([{'.indexOf(clean[j]) === ')]}'.indexOf(c)) { pair.set(j, i); pair.set(i, j); }
        else if (j !== undefined) st.push(j);
      }
    }
    return pair;
  }
  const rxEsc = (s) => s.replace(/[$]/g, '\\$');
  const identsIn = (text) => (text.match(/[A-Za-z_$][\w$]*/g) || []).filter((x) => !KEYWORDS.has(x));

  function scanDeclarations(clean, pairs, lineOf) {
    const decls = [], re = /\b(const|let|var)\b(?=\s*[\w$\[{])/g; let m;
    while ((m = re.exec(clean))) {
      const kind = m[1]; let i = re.lastIndex, depth = 0, segStart = i, end = clean.length; const segs = [];
      for (; i < clean.length; i++) {
        const c = clean[i];
        if ('([{'.includes(c)) depth++;
        else if (')]}'.includes(c)) { if (depth === 0) { end = i; break; } depth--; }
        else if (depth === 0 && c === ';') { end = i; break; }
        else if (depth === 0 && c === ',') { segs.push([segStart, i]); segStart = i + 1; }
        else if (depth === 0 && c === '\n') {
          const last = clean.slice(segStart, i).trimEnd().slice(-1);
          if (!last || !/[,=+\-*\/&|?:(\[{<>]/.test(last)) { end = i; break; }
        }
      }
      segs.push([segStart, end]);
      for (const [a, b] of segs) {
        const t = clean.slice(a, b), body = t.trim(); if (!body) continue;
        const idx = a + (t.length - t.trimStart().length);
        if (/^[\[{]/.test(body)) {
          const close = pairs.get(idx), inner = close !== undefined ? clean.slice(idx + 1, close) : '';
          inner.split(',').map((p) => p.trim().replace(/^\.\.\./, '')).filter(Boolean).forEach((p) => {
            const parts = p.split(':'); const nm = (parts.length > 1 ? parts[1] : parts[0]).trim().replace(/\s*=.*$/, '');
            const mm = /^([A-Za-z_$][\w$]*)/.exec(nm); if (mm) decls.push({ name: mm[1], kind, idx: null, line: lineOf(idx), hasInit: true, destructured: true });
          });
        } else {
          const mm = /^([A-Za-z_$][\w$]*)/.exec(body);
          if (mm) decls.push({ name: mm[1], kind, idx, line: lineOf(idx), hasInit: /^[\w$]+\s*=(?!=)/.test(body), loopVar: /^[\w$]+\s+(of|in)\b/.test(body) });
        }
      }
    }
    return decls;
  }

  function scanFunctions(clean, pairs, lineOf) {
    const fns = [], seen = new Set(); let m, re;
    const push = (o) => {
      if (o.open != null) { if (seen.has(o.open)) return; seen.add(o.open); o.close = pairs.get(o.open); }
      o.line = lineOf(o.idx);
      if (o.close != null) { o.endLine = lineOf(o.close); o.body = clean.slice(o.open + 1, o.close); } else { o.endLine = o.line; o.body = ''; }
      fns.push(o);
    };
    re = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(async\s+)?(?:function\s*(\*)?\s*[\w$]*\s*\(([^)]*)\)\s*(\{)|\(([^)]*)\)\s*=>\s*(\{)?|([A-Za-z_$][\w$]*)\s*=>\s*(\{)?)/g;
    while ((m = re.exec(clean))) {
      const hasBrace = m[5] || m[7] || m[9];
      push({ name: m[1], kind: m[4] !== undefined ? 'function' : 'arrow', async: !!m[2], gen: !!m[3], params: m[4] !== undefined ? m[4] : (m[6] !== undefined ? m[6] : m[8] || ''),
        idx: m.index, open: hasBrace ? m.index + m[0].length - 1 : null, expr: !hasBrace });
    }
    re = /\b(async\s+)?function\s*(\*)?\s*([A-Za-z_$][\w$]*)?\s*\(([^)]*)\)\s*\{/g;
    while ((m = re.exec(clean))) push({ name: m[3] || '(anonymous)', kind: 'function', async: !!m[1], gen: !!m[2], params: m[4], idx: m.index, open: m.index + m[0].length - 1 });
    re = /(^|\n)[ \t]*(?:static\s+)?(async\s+)?(?:get\s+|set\s+)?([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*\{/g;
    while ((m = re.exec(clean))) {
      if (KEYWORDS.has(m[3])) continue;
      push({ name: m[3], kind: 'method', async: !!m[2], params: m[4], idx: m.index + m[1].length, open: m.index + m[0].length - 1 });
    }
    fns.sort((a, b) => a.idx - b.idx);
    return fns;
  }
  const complexityOf = (text) => 1 + (text.match(/\b(?:if|for|while|case|catch)\b|&&|\|\||\?\?|\?(?![.?])/g) || []).length;
  function topLevelHas(body, re) {
    let depth = 0, buf = '';
    for (const c of body) { if (c === '{') { depth++; buf += ' '; } else if (c === '}') { depth--; buf += ' '; } else buf += depth === 0 ? c : (c === '\n' ? '\n' : ' '); }
    return re.test(buf);
  }

  const LINE_RULES = [
    { rule: 'var-decl', sev: 'info', cat: 'style', conf: 'confirmed', re: /\bvar\s+[\w$]/, title: 'Uses "var" instead of let or const',
      why: 'var is function-scoped and hoisted, so a variable can be read before it is set or leak out of a block. let and const behave more predictably.',
      fix: 'Use const for values that never change and let for values that do.', after: (l) => l.replace(/\bvar\b/, 'let') },
    { rule: 'loose-eq', sev: 'info', cat: 'logic', conf: 'confirmed', re: /(^|[^=!<>])(==|!=)(?!=)/, skip: /(==|!=)\s*null\b/, title: 'Loose equality (== or !=)',
      why: 'Loose equality converts types before comparing, so values like 0 and "" or 1 and "1" can match when you did not intend them to.',
      fix: 'Use === and !== unless you deliberately want type conversion.', after: (l) => l.replace(/([^=!<>])==(?!=)/g, '$1===').replace(/!=(?!=)/g, '!==') },
    { rule: 'eval', sev: 'error', cat: 'security', conf: 'confirmed', re: /\beval\s*\(/, title: 'Use of eval()',
      why: 'eval runs any text as code. If any part of that text comes from a user, a URL or the network, an attacker can run their own code in your page.',
      fix: 'Avoid eval. Use JSON.parse for data, or call the function directly.' },
    { rule: 'new-function', sev: 'error', cat: 'security', conf: 'confirmed', re: /\bnew\s+Function\s*\(/, title: 'Code built with new Function()',
      why: 'new Function compiles text into code at runtime, which carries the same injection risk as eval.', fix: 'Replace it with a normal function or a lookup table of allowed functions.' },
    { rule: 'document-write', sev: 'warning', cat: 'security', conf: 'confirmed', re: /\bdocument\.write(ln)?\s*\(/, title: 'Use of document.write()',
      why: 'document.write can wipe the whole page after it loads, blocks parsing, and is a common injection point.', fix: 'Create elements with document.createElement and add them with append().' },
    { rule: 'timer-string', sev: 'warning', cat: 'security', conf: 'likely', test: (o) => /\bset(Timeout|Interval)\s*\(\s*(['"`])/.test(o), title: 'Timer given a string instead of a function',
      why: 'A string passed to setTimeout or setInterval is executed like eval.', fix: 'Pass a function instead, for example setTimeout(() => run(), 100).' },
    { rule: 'innerhtml', sev: 'warning', cat: 'security', conf: 'possible', re: /\.(innerHTML|outerHTML)\s*\+?=(?!=)/, title: 'Assigning HTML with innerHTML (possible XSS)',
      why: 'If the HTML includes text from a user, a URL or an API, an attacker can inject a script. It is safe only when the value is fully trusted or escaped.',
      fix: 'Use textContent for plain text, or build elements with createElement. If you must use HTML, sanitize it first.', after: (l) => l.replace(/\.innerHTML/, '.textContent') },
    { rule: 'insert-html', sev: 'warning', cat: 'security', conf: 'possible', re: /\.insertAdjacentHTML\s*\(/, title: 'insertAdjacentHTML with possibly untrusted HTML',
      why: 'Like innerHTML, this parses HTML and runs any scripts or handlers inside it.', fix: 'Use insertAdjacentText or createElement, or sanitize the HTML first.' },
    { rule: 'nan-compare', sev: 'error', cat: 'logic', conf: 'confirmed', re: /[=!]==?\s*NaN\b|\bNaN\s*[=!]==?/, title: 'Comparison with NaN',
      why: 'NaN is never equal to anything, including itself, so this comparison always gives the same result.', fix: 'Use Number.isNaN(value).' },
    { rule: 'parseint-radix', sev: 'info', cat: 'common', conf: 'confirmed', re: /\bparseInt\s*\(\s*[^(),]+\)/, title: 'parseInt without a radix',
      why: 'Without a radix, older engines may read strings starting with 0 as octal. Passing 10 makes the intent clear.', fix: 'Call parseInt(value, 10).', after: (l) => l.replace(/parseInt\(\s*([^(),]+)\)/, 'parseInt($1, 10)') },
    { rule: 'console-log', sev: 'info', cat: 'style', conf: 'confirmed', re: /\bconsole\.(log|debug)\s*\(/, title: 'Debug logging left in the code',
      why: 'Leftover logs add noise, can leak data in the browser console and cost a little time in hot paths.', fix: 'Remove it before release, or route it through a logger you can turn off.' },
    { rule: 'debugger', sev: 'warning', cat: 'common', conf: 'confirmed', re: /\bdebugger\b/, title: 'debugger statement', why: 'It pauses execution whenever developer tools are open.', fix: 'Remove it before shipping.' },
    { rule: 'assign-in-cond', sev: 'warning', cat: 'logic', conf: 'possible', re: /\b(?:if|while)\s*\([^()]*[^=!<>+\-*\/%&|^\s]\s*=(?![=>])[^()]*\)/, title: 'Assignment inside a condition',
      why: 'A single = assigns a value. In an if or while it is often a typo for ===. It can be intentional, so check it.', fix: 'Use === to compare. If the assignment is deliberate, move it to its own line.' },
    { rule: 'foreach-async', sev: 'warning', cat: 'logic', conf: 'possible', re: /\.forEach\s*\(\s*async\b/, title: 'async callback inside forEach',
      why: 'forEach does not wait for async callbacks, so the code after it runs before the work finishes.', fix: 'Use a for...of loop with await, or Promise.all with map().' },
    { rule: 'throw-string', sev: 'info', cat: 'error-handling', conf: 'confirmed', re: /\bthrow\s+['"`]/, title: 'Throwing a string instead of an Error',
      why: 'Strings carry no stack trace, which makes problems harder to trace.', fix: 'Throw new Error("message") instead.' },
    { rule: 'dom-chain', sev: 'warning', cat: 'dom', conf: 'possible', test: (o) => /document\.(getElementById|querySelector)\([^)]*\)\.[A-Za-z]/.test(o), title: 'DOM lookup used without a null check',
      why: 'If no element matches, the lookup returns null and the next property access throws a TypeError.', fix: 'Store the result, check it is not null, then use it.' },
    { rule: 'secret', sev: 'warning', cat: 'security', conf: 'possible', test: (o) => /(api[_-]?key|secret|passw(or)?d|token)\w*\s*[:=]\s*['"][^'"\s]{6,}['"]/i.test(o), title: 'Possible hardcoded secret',
      why: 'Anything in front-end code can be read by every visitor. A secret committed to code can also leak through version control.', fix: 'Keep secrets on a server and load them from environment configuration. Rotate this value if it is real.' },
    { rule: 'weak-random', sev: 'warning', cat: 'security', conf: 'possible', test: (o) => /Math\.random\(\)/.test(o) && /token|secret|passw|session|key/i.test(o), title: 'Math.random used for something security related',
      why: 'Math.random is predictable and must not be used for tokens, keys or passwords.', fix: 'Use crypto.getRandomValues() instead.' },
    { rule: 'http-url', sev: 'info', cat: 'security', conf: 'possible', test: (o) => /['"`]http:\/\/(?!localhost|127\.0\.0\.1)/.test(o), title: 'Unencrypted http:// URL',
      why: 'Data sent over http can be read or changed on the way.', fix: 'Use https:// where the service supports it.', after: (l) => l.replace('http://', 'https://') },
    { rule: 'todo', sev: 'info', cat: 'style', conf: 'confirmed', comments: true, test: (o) => /(\/\/|\/\*)\s*(TODO|FIXME|HACK)\b/.test(o), title: 'TODO or FIXME note', why: 'Unfinished work is easy to forget.', fix: 'Finish it or track it in your issue list.' },
    { rule: 'json-clone', sev: 'info', cat: 'performance', conf: 'possible', re: /JSON\.parse\(\s*JSON\.stringify\(/, title: 'Deep copy with JSON.parse(JSON.stringify())',
      why: 'It is slow for large data and drops dates, undefined values and functions.', fix: 'Use structuredClone(value).', after: (l) => l.replace(/JSON\.parse\(\s*JSON\.stringify\(([^()]*)\)\s*\)/, 'structuredClone($1)') }
  ];

  async function analyzeJavaScript(code, stage) {
    const found = [], seen = new Set(), lines = code.split('\n');
    const add = (o) => {
      const key = o.rule + ':' + (o.line || 0) + ':' + (o.key || '');
      if (seen.has(key)) return; seen.add(key);
      found.push({ id: 'f' + found.length, rule: o.rule, severity: o.sev, category: o.cat, confidence: o.conf, line: o.line || null, title: o.title, why: o.why, fix: o.fix,
        before: o.line ? (lines[o.line - 1] || '').trim().slice(0, 300) : '', after: S(o.after, 300) });
    };
    await stage('Masking strings, comments and regex literals', 8);
    const { clean, issues } = maskCode(code), cl = clean.split('\n');
    const starts = []; let acc = 0; for (const l of cl) { starts.push(acc); acc += l.length + 1; }
    const lineOf = (idx) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (starts[m] <= idx) lo = m; else hi = m - 1; } return lo + 1; };
    const pairs = buildPairs(clean);
    const afterLine = (fn, line) => { try { const a = fn((lines[line - 1] || '').trim()); return a && a !== (lines[line - 1] || '').trim() ? a : ''; } catch (e) { return ''; } };

    await stage('Checking brackets, braces and parentheses', 20);
    issues.forEach((it) => add({ rule: 'syntax-lit', sev: 'error', cat: 'syntax', conf: 'likely', line: it.line, key: it.msg, title: it.msg,
      why: 'The rest of the file may be read as part of this string or comment, which hides real code and can break the program.', fix: 'Close the string, comment or template literal.' }));
    (function () {
      const st = [], names = { '(': 'parenthesis', '[': 'square bracket', '{': 'brace' }, opener = { ')': '(', ']': '[', '}': '{' }; let line = 1, count = 0;
      for (const c of clean) {
        if (c === '\n') { line++; continue; }
        if ('([{'.includes(c)) st.push({ c, line });
        else if (')]}'.includes(c)) {
          const t = st.pop();
          if (!t) { if (count++ < 8) add({ rule: 'unbalanced', sev: 'error', cat: 'syntax', conf: 'likely', line, key: 'c' + c + line, title: 'Extra closing ' + names[opener[c]] + ' "' + c + '"', why: 'A closing bracket with nothing to close is a syntax error and stops the script from running.', fix: 'Remove it, or add the missing opening bracket above.' }); }
          else if (t.c !== opener[c]) { if (count++ < 8) add({ rule: 'unbalanced', sev: 'error', cat: 'syntax', conf: 'likely', line, key: 'm' + line + c, title: '"' + c + '" does not match "' + t.c + '" opened on line ' + t.line, why: 'Brackets must close in the reverse order they were opened. A mismatch is a syntax error.', fix: 'Check which bracket was left open or closed too early.' }); }
        }
      }
      st.forEach((t) => { if (count++ < 8) add({ rule: 'unbalanced', sev: 'error', cat: 'syntax', conf: 'likely', line: t.line, key: 'o' + t.line + t.c, title: 'Unclosed ' + names[t.c] + ' "' + t.c + '"', why: 'An opening bracket without a closing partner is a syntax error and stops the script from running.', fix: 'Add the matching closing bracket.' }); });
    })();

    await stage('Reading functions, variables and imports', 38);
    const decls = scanDeclarations(clean, pairs, lineOf), fns = scanFunctions(clean, pairs, lineOf);
    const declared = new Set(); decls.forEach((d) => declared.add(d.name));
    fns.forEach((f) => { if (f.name !== '(anonymous)') declared.add(f.name); identsIn(f.params || '').forEach((p) => declared.add(p)); });
    let mm;
    const addAll = (re, group) => { while ((mm = re.exec(clean))) identsIn(mm[group]).forEach((x) => declared.add(x)); };
    addAll(/\bclass\s+([A-Za-z_$][\w$]*)/g, 1); addAll(/\bcatch\s*\(\s*([^)]*)\)/g, 1); addAll(/\(([^()]*)\)\s*=>/g, 1); addAll(/(?<![\w$.)])([A-Za-z_$][\w$]*)\s*=>/g, 1);
    const importRe = /\bimport\s+([^;'"`]+?)\s+from\b/g;
    while ((mm = importRe.exec(clean))) { const toks = mm[1].match(/[A-Za-z_$][\w$]*/g) || []; toks.forEach((t, k) => { if (t !== 'as' && toks[k + 1] !== 'as') declared.add(t); }); }
    const defs = {}; decls.forEach((d) => { defs[d.name] = (defs[d.name] || 0) + 1; }); fns.forEach((f) => { if (f.name !== '(anonymous)' && f.kind !== 'method') defs[f.name] = (defs[f.name] || 0) + 1; });
    const occCache = {};
    const occ = (name) => {
      if (occCache[name]) return occCache[name];
      const re = new RegExp('(?<![\\w$])' + rxEsc(name) + '(?![\\w$])', 'g'), out = []; let m;
      while ((m = re.exec(clean))) { const p = m.index; if (clean[p - 1] === '.' && clean.slice(p - 3, p) !== '...') continue; out.push(p); }
      return (occCache[name] = out);
    };

    await stage('Applying rules', 55);
    // --- per-line rules
    const tryRanges = []; { const re = /\btry\s*\{/g; let m; while ((m = re.exec(clean))) { const o = m.index + m[0].length - 1, c = pairs.get(o); if (c != null) tryRanges.push([o, c]); } }
    const inTry = (idx) => tryRanges.some(([a, b]) => idx > a && idx < b);
    cl.forEach((c, i) => {
      const o = lines[i] || '', ln = i + 1, isComment = /^\s*(\/\/|\*|\/\*)/.test(o);
      if (!c.trim() && !/(TODO|FIXME|HACK)/.test(o)) return;
      for (const r of LINE_RULES) {
        if (isComment && !r.comments) continue;
        const hit = r.test ? r.test(o) : (r.re.test(c) && !(r.skip && r.skip.test(c)));
        if (hit) add({ rule: r.rule, sev: r.sev, cat: r.cat, conf: r.conf, line: ln, title: r.title, why: r.why, fix: r.fix, after: r.after ? afterLine(r.after, ln) : '' });
      }
      let m = /\bfetch\s*\(/.exec(c);
      if (m) { const idx = starts[i] + m.index; if (!inTry(idx) && !/\.catch\s*\(/.test(clean.slice(idx, idx + 700))) add({ rule: 'fetch-no-catch', sev: 'warning', cat: 'error-handling', conf: 'possible', line: ln, title: 'Network request without visible error handling', why: 'Requests fail on bad connections and server errors. Without a catch or try/catch the failure goes unnoticed and the user sees nothing.', fix: 'Wrap it in try/catch (with await) or add .catch(), and check response.ok.' }); }
      m = /\bJSON\.parse\s*\(/.exec(c);
      if (m) { const idx = starts[i] + m.index; if (!inTry(idx) && !/\.catch\s*\(/.test(clean.slice(idx, idx + 500))) add({ rule: 'json-parse', sev: 'info', cat: 'error-handling', conf: 'possible', line: ln, title: 'JSON.parse outside try/catch', why: 'JSON.parse throws on invalid input, which stops the surrounding code.', fix: 'Wrap it in try/catch and handle the bad-input case.' }); }
    });
    const emptyCatch = /\bcatch\s*(?:\([^)]*\))?\s*\{\s*\}/g; let em;
    while ((em = emptyCatch.exec(clean))) add({ rule: 'empty-catch', sev: 'warning', cat: 'error-handling', conf: 'confirmed', line: lineOf(em.index), title: 'Empty catch block', why: 'Errors are swallowed silently, so failures are invisible and very hard to debug.', fix: 'Log the error, show a message, or handle it. If ignoring is deliberate, say why in a comment.' });
    if (/\bsetInterval\s*\(/.test(clean) && !/\bclearInterval\b/.test(clean)) { const k = clean.search(/\bsetInterval\s*\(/); add({ rule: 'interval-leak', sev: 'info', cat: 'performance', conf: 'possible', line: lineOf(k), title: 'setInterval with no clearInterval in this file', why: 'A timer that is never cleared keeps running and can leak memory or repeat work.', fix: 'Store the timer id and call clearInterval when it is no longer needed.' }); }

    // --- loops
    const loops = [], lre = /\b(for|while)\s*(?:await\s*)?\(/g; let lm;
    while ((lm = lre.exec(clean))) {
      const open = lm.index + lm[0].length - 1, close = pairs.get(open); if (close == null) continue;
      let k = close + 1; while (k < clean.length && /\s/.test(clean[k])) k++;
      if (clean[k] === ';') continue; // do...while tail
      let bs = k, be; if (clean[k] === '{') be = pairs.get(k); else { be = clean.indexOf(';', k); }
      if (be == null || be < 0) be = clean.length - 1;
      loops.push({ kind: lm[1], idx: lm.index, line: lineOf(lm.index), header: clean.slice(open + 1, close), bs, be, body: clean.slice(bs + 1, be) });
    }
    let maxLoopDepth = 0;
    loops.forEach((l) => {
      const depth = loops.filter((o) => o !== l && o.bs <= l.idx && l.idx <= o.be).length + 1; l.depth = depth; maxLoopDepth = Math.max(maxLoopDepth, depth);
      const hdr = l.header.trim(), bodyHasExit = /\b(break|return|throw)\b/.test(l.body);
      if ((l.kind === 'for' && /^;\s*;$/.test(hdr.replace(/\s/g, ''))) || (l.kind === 'while' && /^(true|1)$/.test(hdr))) {
        if (!bodyHasExit) add({ rule: 'infinite-loop', sev: 'warning', cat: 'logic', conf: /\bawait\b/.test(l.body) ? 'possible' : 'likely', line: l.line, title: 'Possible infinite loop', why: 'The loop condition is always true and the body has no break, return or throw. The page or process can freeze.', fix: 'Add a way out (break or return) or a real condition that eventually becomes false.' });
      } else if (l.kind === 'while' && !/[(=]|\+\+|--/.test(hdr.replace(/[!=]==?|[<>]=?/g, '')) && !bodyHasExit && !/\bawait\b/.test(l.body)) {
        const ids = identsIn(hdr);
        const changed = ids.some((n) => new RegExp('(?<![\\w$.])' + rxEsc(n) + '\\s*(\\+\\+|--|[-+*/%&|^]?=(?!=)|\\.(push|pop|shift|unshift|splice|next|read|delete|add|clear)\\b)|(\\+\\+|--)\\s*' + rxEsc(n) + '(?![\\w$])|(?<![\\w$.])' + rxEsc(n) + '\\s*\\(').test(l.body));
        if (ids.length && !changed) add({ rule: 'infinite-loop', sev: 'warning', cat: 'logic', conf: 'possible', line: l.line, key: 'w', title: 'Possible infinite loop: condition never changes', why: 'Nothing in the loop body appears to change ' + ids.slice(0, 3).join(', ') + ', so the condition may stay true forever.', fix: 'Make sure the loop body updates the values used in the condition.' });
      }
      if (l.kind === 'for') {
        const parts = l.header.split(';');
        if (parts.length === 3) {
          const [init, cond, step] = parts.map((p) => p.trim());
          if (/<=\s*[\w$.\[\]]+\.length\b(?!\s*-)/.test(cond)) add({ rule: 'off-by-one', sev: 'warning', cat: 'logic', conf: 'possible', line: l.line, key: 'len', title: 'Possible off-by-one error: <= length', why: 'Array indexes run from 0 to length - 1. Looping up to and including length reads one item past the end, which is undefined.', fix: 'Use < instead of <= when comparing with length.', after: afterLine((t) => t.replace(/<=(\s*[\w$.\[\]]+\.length)/, '<$1'), l.line) });
          if (/=\s*[\w$.]+\.length\s*$/.test(init) && /--/.test(step)) add({ rule: 'off-by-one', sev: 'warning', cat: 'logic', conf: 'possible', line: l.line, key: 'rev', title: 'Possible off-by-one error: counting down from length', why: 'The last valid index is length - 1. Starting at length reads past the end first.', fix: 'Start at array.length - 1.' });
          const sv = /([A-Za-z_$][\w$]*)\s*(\+\+|--)|(\+\+|--)\s*([A-Za-z_$][\w$]*)/.exec(step);
          if (sv) { const v = sv[1] || sv[4], dir = sv[2] || sv[3], cm = new RegExp('(?<![\\w$.])' + rxEsc(v) + '\\s*(<=?|>=?)').exec(cond);
            if (cm && ((cm[1][0] === '<' && dir === '--') || (cm[1][0] === '>' && dir === '++'))) add({ rule: 'loop-direction', sev: 'error', cat: 'logic', conf: 'likely', line: l.line, title: 'Loop counter moves the wrong way', why: v + ' changes in the opposite direction to the loop condition, so the condition never becomes false.', fix: 'Use ' + v + (cm[1][0] === '<' ? '++' : '--') + ' or flip the comparison.' }); }
        }
      }
      const inBody = (re, o) => { const m = re.exec(l.body); if (m) add({ ...o, line: lineOf(l.bs + 1 + m.index), key: 'L' + l.line }); };
      inBody(/\.innerHTML\s*\+=/, { rule: 'loop-innerhtml', sev: 'warning', cat: 'performance', conf: 'likely', title: 'innerHTML += inside a loop', why: 'Each pass re-parses and rebuilds all the existing HTML, which gets slower as the list grows.', fix: 'Build the string or a DocumentFragment first, then insert it once after the loop.' });
      inBody(/document\.(getElementById|querySelector(All)?|getElementsBy\w+)\s*\(/, { rule: 'loop-dom', sev: 'info', cat: 'performance', conf: 'possible', title: 'DOM lookup inside a loop', why: 'Looking the same element up on every pass repeats work.', fix: 'Look it up once before the loop and reuse the variable.' });
      inBody(/\.addEventListener\s*\(/, { rule: 'loop-listener', sev: 'info', cat: 'performance', conf: 'possible', title: 'Event listener added inside a loop', why: 'Many separate listeners cost memory and can be added twice by accident.', fix: 'Consider one listener on a parent element (event delegation).' });
      if (!/for\s*await/.test(lm[0] || '')) inBody(/\bawait\b/, { rule: 'loop-await', sev: 'info', cat: 'performance', conf: 'possible', title: 'await inside a loop', why: 'Each await waits for the previous one. If the calls are independent they could run together.', fix: 'Collect the promises and use Promise.all when order does not matter.' });
      inBody(/\.(indexOf|includes|find|findIndex|filter|some)\s*\(/, { rule: 'loop-search', sev: 'info', cat: 'performance', conf: 'possible', title: 'Array search inside a loop', why: 'Searching an array on every pass can turn linear work into quadratic work (O(n²)) on big data.', fix: 'Build a Set or Map once and look values up in it.' });
      if (l.depth >= 3) add({ rule: 'deep-loops', sev: 'warning', cat: 'performance', conf: 'possible', line: l.line, title: 'Loops nested three or more levels deep', why: 'Running time can grow with the cube of the data size when all loops walk large collections.', fix: 'Look for a lookup table, early exit, or a way to split the work into steps.' });
    });

    // --- unreachable code
    cl.forEach((c, i) => {
      if (!/^\s*(return|throw|break|continue)\b/.test(c) || !c.trim().endsWith(';')) return;
      if ((c.match(/\(/g) || []).length !== (c.match(/\)/g) || []).length || (c.match(/\{/g) || []).length !== (c.match(/\}/g) || []).length) return;
      let p = i - 1; while (p >= 0 && !cl[p].trim()) p--;
      if (p >= 0 && (/\)\s*$/.test(cl[p].trim()) || /\belse\s*$/.test(cl[p].trim()))) return;
      let j = i + 1; while (j < cl.length && !cl[j].trim()) j++;
      if (j < cl.length && !/^\s*[})\]]/.test(cl[j]) && !/^\s*(case\b|default\b|else\b)/.test(cl[j]))
        add({ rule: 'unreachable', sev: 'warning', cat: 'logic', conf: 'likely', line: j + 1, title: 'Unreachable code after ' + c.trim().split(/\W/)[0], why: 'Code after return, throw, break or continue in the same block never runs.', fix: 'Remove it, or move it before the ' + c.trim().split(/\W/)[0] + ' statement.' });
    });

    await stage('Checking variables and functions', 72);
    // --- unused / const reassign
    decls.forEach((d) => {
      if (d.name.startsWith('_') || d.destructured && false) return;
      const uses = occ(d.name).length - (defs[d.name] || 0);
      if (uses <= 0 && !d.loopVar && (defs[d.name] || 0) <= 1) add({ rule: 'unused-var', sev: 'info', cat: 'unused', conf: 'possible', line: d.line, key: d.name, title: 'Variable "' + d.name + '" looks unused', why: 'It is declared but never read in this file. It may be dead code, or used from elsewhere (another script or an inline HTML handler).', fix: 'Remove it if it is not needed.' });
      if (d.kind === 'const' && d.idx != null && (defs[d.name] || 0) === 1) {
        for (const p of occ(d.name)) {
          if (p === d.idx) continue;
          if (/^\s*(=(?!=)|\+=|-=|\*=|\/=|%=|\+\+|--)/.test(clean.slice(p + d.name.length, p + d.name.length + 4)) || /(\+\+|--)\s*$/.test(clean.slice(Math.max(0, p - 4), p))) {
            add({ rule: 'const-reassign', sev: 'error', cat: 'logic', conf: 'likely', line: lineOf(p), key: d.name, title: 'Reassigning const "' + d.name + '"', why: 'A const binding cannot be reassigned. This throws a TypeError at runtime.', fix: 'Declare it with let if the value must change.' }); break;
          }
        }
      }
    });
    fns.forEach((f) => {
      if (f.name === '(anonymous)' || f.kind === 'method') return;
      if (occ(f.name).length - (defs[f.name] || 0) <= 0 && (defs[f.name] || 0) <= 1) add({ rule: 'unused-fn', sev: 'info', cat: 'unused', conf: 'possible', line: f.line, key: f.name, title: 'Function "' + f.name + '" is never called in this file', why: 'It may be dead code, or called from another file or an inline HTML attribute such as onclick.', fix: 'Remove it if unused, or export it if other files use it.' });
      if (f.expr || f.gen || !f.body) return;
      const valueRet = /\breturn\s*[^\s;}]/.test(f.body), anyRet = /\breturn\b/.test(f.body);
      if (!anyRet && /^(get|calc|calculate|compute|find|build|create|make|parse|format|to[A-Z]|is[A-Z]|has[A-Z]|can[A-Z]|should[A-Z]|validate|check|count|sum)/.test(f.name))
        add({ rule: 'missing-return', sev: 'warning', cat: 'logic', conf: 'possible', line: f.line, key: f.name, title: 'Function "' + f.name + '" never returns a value', why: 'The name suggests it produces a result, but it has no return statement, so callers receive undefined.', fix: 'Return the computed value at the end of the function.' });
      else if (valueRet && !topLevelHas(f.body, /\b(return|throw)\b/) && !/\bswitch\b/.test(f.body))
        add({ rule: 'missing-return', sev: 'info', cat: 'logic', conf: 'possible', line: f.line, key: f.name + 'p', title: 'Function "' + f.name + '" may not return a value on every path', why: 'It returns a value in some branches but can also finish without returning, giving undefined.', fix: 'Add a final return, or return a default value.' });
      if (f.async && /\bawait\b/.test(f.body) && !/\btry\b/.test(f.body)) add({ rule: 'async-no-try', sev: 'info', cat: 'error-handling', conf: 'possible', line: f.line, key: f.name, title: 'async function "' + f.name + '" awaits without try/catch', why: 'If an awaited call rejects, the error travels to the caller. If no caller handles it, it becomes an unhandled promise rejection.', fix: 'Wrap awaited calls in try/catch or make sure every caller handles the rejection.' });
    });

    // --- undeclared variables
    const classRanges = []; { const re = /\bclass\b[^{;]*\{/g; let m; while ((m = re.exec(clean))) { const o = m.index + m[0].length - 1, c = pairs.get(o); if (c != null) classRanges.push([o, c]); } }
    const inClassBody = (idx) => classRanges.some(([a, b]) => { if (idx <= a || idx >= b) return false; let d = 0; for (let k = a + 1; k < idx; k++) { if (clean[k] === '{') d++; else if (clean[k] === '}') d--; } return d === 0; });
    const implicit = new Set();
    const implRe = /(?:^|[;{}\n])\s*(?:for\s*\(\s*)?([A-Za-z_$][\w$]*)\s*(=(?!=|>)|\+=|-=|\*=|\/=|\+\+|--)/g; let im;
    while ((im = implRe.exec(clean))) {
      const name = im[1], idx = im.index + im[0].indexOf(name);
      if (declared.has(name) || GLOBALS.has(name) || KEYWORDS.has(name) || implicit.has(name) || inClassBody(idx)) continue;
      implicit.add(name); const ln = lineOf(idx);
      add({ rule: 'implicit-global', sev: 'warning', cat: 'undefined', conf: 'likely', line: ln, key: name, title: 'Assignment to undeclared variable "' + name + '"',
        why: 'Without let, const or var this creates an accidental global variable. In strict mode and modules it throws a ReferenceError.', fix: 'Declare it first with let or const.', after: afterLine((t) => 'let ' + t, ln) });
    }
    const undef = new Map(), idRe = /(?<![\w$])[A-Za-z_$][\w$]*/g; let idm;
    while ((idm = idRe.exec(clean))) {
      const name = idm[0], p = idm.index;
      if (KEYWORDS.has(name) || GLOBALS.has(name) || declared.has(name) || implicit.has(name) || undef.has(name)) continue;
      if (clean[p - 1] === '.' && clean.slice(p - 3, p) !== '...') continue;
      if (/^\s*:/.test(clean.slice(p + name.length, p + name.length + 3)) || /\b(typeof|function|class|get|set|static|async)\s+$/.test(clean.slice(Math.max(0, p - 12), p))) continue;
      undef.set(name, lineOf(p));
    }
    [...undef.entries()].slice(0, 6).forEach(([name, ln]) => add({ rule: 'undefined-var', sev: 'warning', cat: 'undefined', conf: 'possible', line: ln, key: name, title: '"' + name + '" is not declared in this file',
      why: 'It may be a typo, or defined in another script (for example a library or a global from an earlier file). This check only sees one file.', fix: 'Check the spelling, import it, or declare it before use.' }));

    await stage('Measuring complexity and structure', 88);
    const braceDepth = []; { let d = 0, maxD = 0; cl.forEach((l, i) => { braceDepth[i] = d; for (const c of l) { if (c === '{') { d++; maxD = Math.max(maxD, d); } else if (c === '}') d--; } }); braceDepth.max = maxD; }
    if (braceDepth.max >= 7) { const at = braceDepth.findIndex((d) => d >= 6); add({ rule: 'deep-nesting', sev: 'info', cat: 'style', conf: 'confirmed', line: at + 1, title: 'Deeply nested code (' + braceDepth.max + ' levels)', why: 'Deep nesting is hard to read and to test.', fix: 'Use early returns and split the inner part into smaller functions.' }); }
    const fnInfo = fns.filter((f) => f.name !== '(anonymous)' || f.body).map((f) => ({
      name: f.name, kind: f.kind, line: f.line, endLine: f.endLine, params: identsIn(f.params || '').join(', '), async: !!f.async,
      returns: f.expr ? 'yes' : !f.body ? 'unclear' : /\breturn\s*[^\s;}]/.test(f.body) ? 'yes' : 'no', complexity: f.body ? complexityOf(f.body) : 1,
      calls: fns.filter((o) => o !== f && o.name !== '(anonymous)' && o.name !== f.name && f.body && new RegExp('(?<![\\w$.])' + rxEsc(o.name) + '\\s*\\(').test(f.body)).map((o) => o.name).filter((v, i, a) => a.indexOf(v) === i).slice(0, 8)
    }));
    const varInfo = decls.slice(0, 60).map((d) => ({ name: d.name, kind: d.kind, line: d.line, scope: lines.length && braceDepthAt(d.line) === 0 ? 'top level' : 'inside a block or function', uses: Math.max(0, occ(d.name).length - (defs[d.name] || 0)) }));
    function braceDepthAt(line) { return braceDepth[line - 1] || 0; }
    const loc = cl.filter((l) => l.trim()).length, cx = complexityOf(clean);
    const apis = WEB_APIS.filter((a) => new RegExp('(?<![\\w$.])' + a + '\\b').test(clean));
    const deps = [];
    (code.match(/^\s*(import\s.+|.*\brequire\s*\(.+)$/gm) || []).slice(0, 20).forEach((l) => deps.push('Module: ' + l.trim().slice(0, 120)));
    if (apis.length) deps.push('Browser or runtime APIs used: ' + apis.join(', '));
    const external = [...undef.keys()].slice(0, 8); if (external.length) deps.push('Names not defined in this file (possibly external): ' + external.join(', '));

    // top-level execution flow
    const flow = []; { let d = 0;
      for (let i = 0; i < cl.length && flow.length < 30; i++) {
        const t = cl[i].trim(), o = (lines[i] || '').trim();
        if (d === 0 && t) {
          let text = null; const fnHere = fns.find((f) => f.line === i + 1 && f.name !== '(anonymous)');
          if (/^import\b/.test(t)) text = 'Imports: ' + o.slice(0, 70);
          else if (fnHere) text = 'Defines ' + (fnHere.kind === 'method' ? 'method ' : 'function ') + fnHere.name + '(). It runs only when called.';
          else if (/^(export\s+)?class\b/.test(t)) text = 'Defines a class: ' + o.slice(0, 60);
          else if (/^(const|let|var)\b/.test(t)) { const names = decls.filter((x) => x.line === i + 1).map((x) => x.name); text = 'Creates ' + (names.length ? names.join(', ') : 'a variable') + '.'; }
          else if (/^(if|for|while|do|switch|try)\b/.test(t)) text = 'Runs a ' + t.match(/^\w+/)[0] + ' block.';
          else if (!/^[}\])]/.test(t)) text = (/addEventListener/.test(t) ? 'Registers an event listener: ' : 'Runs: ') + o.slice(0, 70);
          if (text) flow.push({ line: i + 1, text });
        }
        for (const c of cl[i]) { if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--; }
      } }
    await stage('Building report', 96);
    return { findings: found, flow, functions: fnInfo, variables: varInfo, dependencies: deps, maxLoopDepth,
      metrics: { complexity: cx, maxNesting: braceDepth.max, loc, functions: fnInfo.length, variables: decls.length, loopDepth: maxLoopDepth,
        topFunctions: fnInfo.slice().sort((a, b) => b.complexity - a.complexity).slice(0, 3).map((f) => ({ name: f.name, line: f.line, complexity: f.complexity })) },
      features: { dom: /\bdocument\./.test(clean), net: /\bfetch\s*\(|XMLHttpRequest/.test(clean), storage: /\b(localStorage|sessionStorage|indexedDB)\b/.test(clean),
        timers: /\bset(Timeout|Interval)\b/.test(clean), asyncs: /\b(async|await)\b/.test(clean), classes: /\bclass\s+\w/.test(clean), tries: (clean.match(/\btry\s*\{/g) || []).length,
        loops: loops.length, ifs: (clean.match(/\bif\s*\(/g) || []).length, listeners: (clean.match(/addEventListener\s*\(/g) || []).length },
      consoleCalls: cl.map((c, i) => (/\bconsole\.\w+\s*\(/.test(c) ? 'Line ' + (i + 1) + ': ' + (lines[i] || '').trim().slice(0, 100) : null)).filter(Boolean).slice(0, 40) };
  }

  /* ================= 5. REPORTS ================= */
  const LIMITATIONS = [
    'Local analysis uses pattern matching. It is not a compiler, type checker or full parser, and it never runs your code.',
    'Findings labelled "possible" or "likely" are guesses. Confirm each one before changing code.',
    'It sees one file at a time, so names defined in other files can be reported as undeclared and shared functions as unused.',
    'It can miss real bugs, including logic errors, wrong data, race conditions and problems that only appear at runtime.',
    'Unusual syntax, minified code, JSX and TypeScript may be misread. Local analysis supports JavaScript only.',
    'The quality score is a rough indicator based on these findings. It does not measure correctness, tests or design.'
  ];
  const scoreBand = (s) => (s == null ? 'none' : s >= 85 ? 'good' : s >= 60 ? 'ok' : 'poor');
  const scoreLabel = (s) => (s == null ? 'Not scored' : s >= 90 ? 'Excellent' : s >= 75 ? 'Good' : s >= 55 ? 'Needs work' : 'Poor');
  const cxLabel = (c) => (c <= 10 ? 'Low' : c <= 20 ? 'Moderate' : c <= 50 ? 'High' : 'Very high');
  function countFindings(f) {
    return { errors: f.filter((x) => x.severity === 'error').length, warnings: f.filter((x) => x.severity === 'warning').length, suggestions: f.filter((x) => x.severity === 'info').length,
      security: f.filter((x) => x.category === 'security').length, performance: f.filter((x) => x.category === 'performance').length, possible: f.filter((x) => x.confidence === 'possible').length };
  }
  function computeScore(findings) {
    const pts = { error: 14, warning: 6, info: 1.5 }, mult = { confirmed: 1, likely: 0.75, possible: 0.4 }, byRule = {};
    findings.forEach((f) => { byRule[f.rule] = Math.min(15, (byRule[f.rule] || 0) + pts[f.severity] * mult[f.confidence]); });
    return clamp(Math.round(100 - Object.values(byRule).reduce((a, b) => a + b, 0)), 0, 100);
  }
  const statusOf = (c, score) => (score == null ? 'ai-only' : c.errors ? 'errors' : c.warnings ? 'warnings' : 'clean');
  const statusLabel = (s) => ({ errors: 'Has errors', warnings: 'Warnings only', clean: 'Clean', 'ai-only': 'AI only' }[s] || s);
  const modeLabel = (m) => ({ local: 'Local analysis (in your browser)', 'local+ai': 'Local analysis + cloud AI', ai: 'Cloud AI only' }[m] || m);

  function buildSummary(r) {
    if (r.score == null) return 'This report contains a cloud AI analysis only. Local checks were not run for ' + r.languageLabel + '.';
    const c = r.counts;
    return r.fileName + ': quality score ' + r.score + ' out of 100 (' + scoreLabel(r.score) + '). Found ' + c.errors + ' error' + (c.errors === 1 ? '' : 's') + ', ' + c.warnings + ' warning' + (c.warnings === 1 ? '' : 's') + ' and ' +
      c.suggestions + ' suggestion' + (c.suggestions === 1 ? '' : 's') + ', including ' + c.security + ' security and ' + c.performance + ' performance concern' + (c.performance === 1 ? '' : 's') + '. ' +
      (r.findings.length ? c.possible + ' of ' + r.findings.length + ' findings are only possible issues that need your confirmation. ' : 'No issues were detected by the local checks, which does not prove the code is correct. ') +
      'Estimated complexity is ' + r.metrics.complexity + ' (' + cxLabel(r.metrics.complexity).toLowerCase() + ').';
  }
  function buildExplanation(res) {
    const f = res.features, fnNames = res.functions.filter((x) => x.name !== '(anonymous)').slice(0, 6).map((x) => x.name);
    const bits = []; if (f.dom) bits.push('works with the page (DOM)'); if (f.net) bits.push('makes network requests'); if (f.storage) bits.push('uses browser storage'); if (f.timers) bits.push('uses timers'); if (f.asyncs) bits.push('uses async code'); if (f.listeners) bits.push('listens for events');
    const purpose = 'Structure: ' + res.metrics.loc + ' lines of code defining ' + res.functions.length + ' function' + (res.functions.length === 1 ? '' : 's') + (fnNames.length ? ' (' + fnNames.join(', ') + ')' : '') + (bits.length ? '. The code ' + bits.join(', ') : '') +
      '. Local analysis cannot work out what the program is meant to achieve, so this describes structure only. Use AI explanation for a description of intent.';
    const beginner = [];
    beginner.push('Variables are named boxes that hold values. This code creates ' + res.metrics.variables + ' of them.');
    beginner.push('Functions are reusable sets of steps that run only when called. This code defines ' + res.functions.length + '.');
    if (f.ifs) beginner.push('if statements let the code choose between paths. There are ' + f.ifs + '.');
    if (f.loops) beginner.push('Loops repeat steps. There ' + (f.loops === 1 ? 'is 1 loop' : 'are ' + f.loops + ' loops') + '. A loop that never ends freezes the page.');
    if (f.tries) beginner.push('try/catch (' + f.tries + ') lets the program recover from errors instead of stopping.');
    if (f.dom) beginner.push('The code reads or changes the web page through the DOM.');
    if (f.net) beginner.push('The code asks another server for data. These requests can fail, so they need error handling.');
    if (f.asyncs) beginner.push('async and await let the code wait for slow work, such as a network call, without freezing the page.');
    return { purpose, beginner, flow: res.flow, functions: res.functions.slice(0, 40), variables: res.variables, dependencies: res.dependencies };
  }
  function buildReport(tab, code, res, ai) {
    const findings = res ? res.findings.sort((a, b) => ({ error: 0, warning: 1, info: 2 }[a.severity] - { error: 0, warning: 1, info: 2 }[b.severity]) || (a.line || 0) - (b.line || 0)) : [];
    const counts = countFindings(findings), score = res ? computeScore(findings) : null, lang = LANGUAGES[tab.language] || LANGUAGES.text;
    const r = { id: uid(), version: 1, createdAt: new Date().toISOString(), fileName: S(tab.name, 80) || 'untitled', language: tab.language, languageLabel: lang.label,
      mode: res ? 'local' : 'ai', status: statusOf(counts, score), score, lines: code.split('\n').length, chars: code.length, codeHash: hashStr(code), code: code.slice(0, 200000),
      counts, findings, metrics: res ? res.metrics : { complexity: 0, maxNesting: 0, loc: 0, functions: 0, variables: 0, loopDepth: 0, topFunctions: [] },
      explanation: res ? buildExplanation(res) : { purpose: '', beginner: [], flow: [], functions: [], variables: [], dependencies: [] }, limitations: LIMITATIONS.slice(), ai: ai || null, saved: false, consoleCalls: res ? res.consoleCalls : [] };
    r.summary = buildSummary(r); return r;
  }
  function normalizeReport(raw) {
    if (!raw || typeof raw !== 'object' || (!Array.isArray(raw.findings) && !raw.ai)) throw new Error('This file does not look like a CODE ERRORS report.');
    const sevs = ['error', 'warning', 'info'], confs = ['confirmed', 'likely', 'possible'];
    const findings = A(raw.findings, 1000).map((f, i) => ({ id: 'f' + i, rule: S(f && f.rule, 40), severity: sevs.includes(f && f.severity) ? f.severity : 'info', category: S(f && f.category, 30) || 'common',
      confidence: confs.includes(f && f.confidence) ? f.confidence : 'possible', line: f && f.line != null ? N(f.line, 0) || null : null, title: S(f && f.title, 200), why: S(f && f.why, 1000), fix: S(f && f.fix, 1000), before: S(f && f.before, 400), after: S(f && f.after, 400) }));
    const counts = countFindings(findings), score = raw.score == null ? null : clamp(Math.round(N(raw.score, 0)), 0, 100), m = raw.metrics || {}, ex = raw.explanation || {};
    const code = S(raw.code, 200000), lang = LANGUAGES[raw.language] ? raw.language : 'text';
    const r = { id: uid(), version: 1, createdAt: isNaN(new Date(raw.createdAt)) ? new Date().toISOString() : new Date(raw.createdAt).toISOString(), fileName: S(raw.fileName, 80) || 'imported', language: lang, languageLabel: LANGUAGES[lang].label,
      mode: ['local', 'local+ai', 'ai'].includes(raw.mode) ? raw.mode : (score == null ? 'ai' : 'local'), status: statusOf(counts, score), score, lines: N(raw.lines, 0), chars: N(raw.chars, 0), codeHash: S(raw.codeHash, 30), code, counts, findings,
      metrics: { complexity: N(m.complexity, 0), maxNesting: N(m.maxNesting, 0), loc: N(m.loc, 0), functions: N(m.functions, 0), variables: N(m.variables, 0), loopDepth: N(m.loopDepth, 0),
        topFunctions: A(m.topFunctions, 5).map((t) => ({ name: S(t && t.name, 60), line: N(t && t.line, 0), complexity: N(t && t.complexity, 0) })) },
      explanation: { purpose: S(ex.purpose, 2000), beginner: A(ex.beginner, 30).map((x) => S(x, 400)), flow: A(ex.flow, 60).map((x) => ({ line: N(x && x.line, 0), text: S(x && x.text, 300) })),
        functions: A(ex.functions, 60).map((x) => ({ name: S(x && x.name, 60), kind: S(x && x.kind, 20), line: N(x && x.line, 0), endLine: N(x && x.endLine, 0), params: S(x && x.params, 200), async: !!(x && x.async), returns: S(x && x.returns, 10), complexity: N(x && x.complexity, 1), calls: A(x && x.calls, 10).map((c) => S(c, 60)) })),
        variables: A(ex.variables, 100).map((x) => ({ name: S(x && x.name, 60), kind: S(x && x.kind, 10), line: N(x && x.line, 0), scope: S(x && x.scope, 40), uses: N(x && x.uses, 0) })), dependencies: A(ex.dependencies, 40).map((x) => S(x, 300)) },
      limitations: LIMITATIONS.slice(), ai: raw.ai && typeof raw.ai === 'object' ? { ...normalizeAi(raw.ai), mode: S(raw.ai.mode, 20) } : null, saved: false, consoleCalls: A(raw.consoleCalls, 40).map((x) => S(x, 160)) };
    r.summary = buildSummary(r); return r;
  }
  function reportToMarkdown(r) {
    const L = ['# Code analysis report: ' + r.fileName, '', '- Date: ' + fmtDate(r.createdAt), '- Language: ' + r.languageLabel, '- Analysis: ' + modeLabel(r.mode), '- Score: ' + (r.score == null ? 'not scored' : r.score + '/100'), '', '## Summary', '', r.summary, '', '## Findings', ''];
    if (!r.findings.length) L.push('No findings.', '');
    r.findings.forEach((f) => { L.push('### [' + f.severity.toUpperCase() + '] ' + f.title + (f.line ? ' (line ' + f.line + ')' : ''), '', 'Category: ' + f.category + ', confidence: ' + f.confidence, '', 'Why it matters: ' + f.why, '', 'Suggested fix: ' + f.fix, ''); if (f.before) L.push('Before: `' + f.before.replace(/`/g, "'") + '`'); if (f.after) L.push('After: `' + f.after.replace(/`/g, "'") + '`'); L.push(''); });
    if (r.ai) { L.push('## Cloud AI analysis', '', r.ai.summary, '', r.ai.explanation, ''); r.ai.problems.forEach((p) => L.push('- ' + p.title + (p.line ? ' (line ' + p.line + ')' : '') + ': ' + p.fix)); L.push(''); }
    L.push('## Limitations', '', ...r.limitations.map((x) => '- ' + x), ''); return L.join('\n');
  }

  /* ================= 6. STATE AND EDITOR ================= */
  const SAMPLE = [
    '// Sample: shopping cart helpers (contains deliberate issues)', 'var API_KEY = "demo_key_1234567890";', 'var items = [{ name: "Pen", price: 2 }, { name: "Book", price: 12 }];', '',
    'function getTotal(list) {', '  total = 0;', '  for (var i = 0; i <= list.length; i++) {', '    total += list[i].price;', '  }', '}', '',
    'function showName(name) {', '  if (name == "admin") {', '    document.getElementById("greeting").innerHTML = "Hello " + name;', '  }', '  return name;', '  console.log("never runs");', '}', '',
    'function load(url) {', '  var unused = 42;', '  fetch(url).then(function (res) { return res.json(); });', '  try {', '    JSON.parse(localStorage.getItem("cart"));', '  } catch (e) {}', '}', '',
    'function wait() {', '  var ready = false;', '  while (!ready) {', '    console.log("waiting");', '  }', '}', '', 'eval("getTotal(items)");', ''].join('\n');
  const SHORTCUTS = [['Ctrl/Cmd + Enter', 'Analyze code'], ['Alt + L', 'Local analysis'], ['Alt + I', 'AI explanation (asks for consent)'], ['Alt + N', 'New editor tab'], ['Alt + W', 'Close editor tab'],
    ['Ctrl/Cmd + B', 'Collapse or expand sidebar'], ['Alt + /', 'Show shortcuts'], ['Tab', 'Insert two spaces in the editor'], ['Esc, then Tab', 'Leave the editor with the keyboard']];
  const state = { tabs: [], activeId: null, report: null, history: [], settings: { autodetect: true, storeCode: true, fontSize: 14, collapsed: false }, wallet: normalizeWallet(null), busy: false,
    term: { logs: [], problems: [], console: [] }, termTab: 'logs', notifs: [], unread: 0, pendingAi: null, escapeNext: false };
  state.wallet.accessStatus = 'unknown'; state.wallet.coins = null; state.wallet.accountStatus = 'Not connected'; state.wallet.displayName = 'Guest';
  const activeTab = () => state.tabs.find((t) => t.id === state.activeId) || state.tabs[0];
  const newTab = (name, code, language) => ({ id: uid(), name: name || 'untitled.js', code: code || '', language: language || 'javascript', autoLang: !language });
  let saveTimer = 0;
  const saveTabsSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set(KEYS.tabs, { tabs: state.tabs, activeId: state.activeId }), 500); };

  const HL = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|`(?:\\.|[^`\\])*`)|(\b\d+(?:\.\d+)?\b)|\b(const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|class|extends|import|export|from|try|catch|finally|throw|async|await|typeof|instanceof|in|of|null|undefined|true|false|this)\b|([A-Za-z_$][\w$]*)(?=\()/g;
  function highlight(code) {
    if (code.length > 120000) return esc(code);
    let out = '', last = 0, m; HL.lastIndex = 0;
    while ((m = HL.exec(code))) {
      out += esc(code.slice(last, m.index)); const cls = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'n' : m[4] ? 'k' : 'f';
      out += '<span class="tk-' + cls + '">' + esc(m[0]) + '</span>'; last = m.index + m[0].length;
      if (m[0].length === 0) HL.lastIndex++;
    }
    return out + esc(code.slice(last));
  }
  let gutterLines = 0;
  function refreshEditor() {
    const ta = $('code-input'), tab = activeTab(), code = ta.value, n = code.split('\n').length;
    if (n !== gutterLines) { $('gutter').textContent = Array.from({ length: n }, (_, i) => i + 1).join('\n'); gutterLines = n; }
    const hl = $('code-highlight'); hl.innerHTML = ['javascript', 'typescript'].includes(tab.language) ? highlight(code) + '\n ' : esc(code) + '\n ';
    $('status-size').textContent = n + ' line' + (n === 1 ? '' : 's') + ', ' + code.length + ' characters';
    const l = LANGUAGES[tab.language] || LANGUAGES.text; $('status-lang').textContent = l.label + (l.local ? '' : ' (local analysis unavailable)');
    $('gutter').scrollTop = ta.scrollTop; hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
  }
  function updatePos() { const ta = $('code-input'), pre = ta.value.slice(0, ta.selectionStart).split('\n'); $('status-pos').textContent = 'Ln ' + pre.length + ', Col ' + (pre[pre.length - 1].length + 1); }
  function populateLanguages() {
    const sel = $('language-select'); sel.replaceChildren(...Object.entries(LANGUAGES).map(([k, v]) => h('option', { value: k }, v.label + (v.local ? '' : ' (AI only)'))));
    const f = $('history-filter-lang'); Object.entries(LANGUAGES).forEach(([k, v]) => f.append(h('option', { value: k }, v.label)));
  }
  function loadTabIntoEditor() {
    const tab = activeTab(), ta = $('code-input'); ta.value = tab.code; $('file-name').value = tab.name; $('language-select').value = tab.language;
    const d = detectLanguage(tab.code, tab.name); $('detected-lang').textContent = 'Detected: ' + (d ? LANGUAGES[d].label : '—'); gutterLines = 0; refreshEditor(); updatePos(); renderTabs();
  }
  function renderTabs() {
    $('editor-tabs').replaceChildren(...state.tabs.map((t) => h('div', { class: 'etab-wrap' + (t.id === state.activeId ? ' active' : '') },
      h('button', { class: 'etab', type: 'button', role: 'tab', 'aria-selected': String(t.id === state.activeId), title: t.name, onclick: () => switchTab(t.id) }, t.name),
      h('button', { class: 'etab-close', type: 'button', 'aria-label': 'Close ' + t.name, onclick: () => closeTab(t.id) }, '×'))));
  }
  function switchTab(id) { state.activeId = id; loadTabIntoEditor(); saveTabsSoon(); }
  function addTab(name, code, language, focus) { const t = newTab(name, code, language); state.tabs.push(t); switchTab(t.id); if (focus !== false) showView('workspace'); return t; }
  async function closeTab(id) {
    const t = state.tabs.find((x) => x.id === id); if (!t) return;
    if (t.code.trim() && !(await askConfirm('Close "' + t.name + '"? Its unsaved code will be lost.', 'Close tab'))) return;
    state.tabs = state.tabs.filter((x) => x.id !== id); if (!state.tabs.length) state.tabs.push(newTab());
    if (state.activeId === id) state.activeId = state.tabs[0].id; loadTabIntoEditor(); saveTabsSoon();
  }
  function onEditorInput() {
    const tab = activeTab(), ta = $('code-input'); tab.code = ta.value;
    const d = detectLanguage(tab.code, tab.name); $('detected-lang').textContent = 'Detected: ' + (d ? LANGUAGES[d].label : '—');
    if (state.settings.autodetect && tab.autoLang && d && d !== tab.language) { tab.language = d; $('language-select').value = d; }
    refreshEditor(); updatePos(); saveTabsSoon();
  }
  function insertText(ta, text) {
    ta.focus(); let ok = false; try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; }
    if (!ok) { ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
  }
  function onEditorKey(e) {
    const ta = e.target;
    if (e.key === 'Escape') { state.escapeNext = true; return; }
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) { if (state.escapeNext) { state.escapeNext = false; return; } e.preventDefault(); insertText(ta, '  '); return; }
    state.escapeNext = false;
    if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      const pos = ta.selectionStart, before = ta.value.slice(0, pos), lineStart = before.lastIndexOf('\n') + 1, indent = /^[ \t]*/.exec(before.slice(lineStart))[0];
      e.preventDefault(); insertText(ta, '\n' + indent + (/[{(\[]\s*$/.test(before) ? '  ' : ''));
    }
  }
  function loadSample() {
    const tab = activeTab();
    if (tab.code.trim()) addTab('sample-cart.js', SAMPLE, 'javascript'); else { tab.code = SAMPLE; tab.name = 'sample-cart.js'; tab.language = 'javascript'; tab.autoLang = false; loadTabIntoEditor(); saveTabsSoon(); showView('workspace'); }
    log('info', 'Sample code loaded. It contains deliberate problems for testing.');
  }
  async function handleUpload(file) {
    if (!file) return; if (file.size > 1048576) { notify('err', 'That file is larger than 1 MB. Choose a smaller file.'); return; }
    try { const text = await file.text(); const d = detectLanguage(text, file.name); addTab(file.name.slice(0, 80), text, d || 'text'); notify('ok', 'Loaded ' + file.name + '.'); log('ok', 'Loaded file ' + file.name + ' (' + text.length + ' characters). Nothing was uploaded.'); }
    catch (e) { notify('err', 'Could not read that file.'); }
  }
  function jumpToLine(n) {
    showView('workspace'); const ta = $('code-input'), lines = ta.value.split('\n');
    if (state.report && hashStr(ta.value) !== state.report.codeHash) notify('warn', 'The editor changed since this analysis, so the line may not match.');
    if (!n || n < 1 || n > lines.length) { notify('warn', 'That line does not exist in the editor.'); return; }
    let start = 0; for (let i = 0; i < n - 1; i++) start += lines[i].length + 1;
    ta.focus(); ta.setSelectionRange(start, start + lines[n - 1].length); const lh = parseFloat(getComputedStyle(ta).lineHeight) || 20; ta.scrollTop = Math.max(0, (n - 3) * lh); refreshEditor(); updatePos();
  }

  /* ---- terminal ---- */
  function log(type, msg, panel) {
    const t = state.term[panel || 'logs']; t.push({ type, msg, time: new Date().toLocaleTimeString([], { hour12: false }) }); if (t.length > 300) t.shift(); renderTerminal();
  }
  function renderTerminal() {
    const body = $('terminal-body'), items = state.term[state.termTab];
    body.replaceChildren(...(items.length ? items.map((x) => h('div', { class: 'tline t-' + x.type }, h('time', null, x.time), h('span', null, x.msg))) : [h('div', { class: 'tline t-info' }, 'Nothing here yet.')]));
    body.scrollTop = body.scrollHeight; $('problems-count').textContent = String(state.term.problems.length);
    $$('#term-tabs .tab').forEach((b) => { const on = b.dataset.term === state.termTab; b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on)); });
  }

  /* ---- analysis control ---- */
  function setBusy(b, indeterminate) {
    state.busy = b; ['btn-analyze', 'btn-local', 'btn-ai'].forEach((id) => { $(id).disabled = b; });
    $('progress').hidden = !b; $('progress').classList.toggle('indeterminate', !!indeterminate); if (!b) setProgress('', 0);
  }
  function setProgress(label, pct) { $('progress-label').textContent = label; $('progress-bar').style.width = pct + '%'; }
  const stage = async (label, pct) => { setProgress(label, pct); log('info', label + '...'); await tick(); };
  async function persistReport(r) {
    const copy = state.settings.storeCode ? r : { ...r, code: '' };
    try { await HistoryStore.upsert(copy); } catch (e) { notify('warn', 'Report could not be saved to local history: ' + e.message); }
    state.history = await HistoryStore.list(); updateHistoryCount();
  }
  function fillTerminalFromReport(r) {
    state.term.problems = r.findings.map((f) => ({ type: f.severity === 'error' ? 'err' : f.severity === 'warning' ? 'warn' : 'info', msg: '[' + f.severity + (f.confidence === 'possible' ? ', possible' : '') + '] ' + (f.line ? 'line ' + f.line + ': ' : '') + f.title, time: new Date().toLocaleTimeString([], { hour12: false }) }));
    state.term.console = [{ type: 'info', msg: 'Static view: your code is never executed. These are console calls found in the source.', time: '' }].concat((r.consoleCalls || []).map((c) => ({ type: 'info', msg: c, time: '' })));
    renderTerminal();
  }
  async function runLocal(navigate) {
    if (state.busy) return; const tab = activeTab(), code = tab.code.replace(/\r\n?/g, '\n');
    if (!code.trim()) { notify('warn', 'The editor is empty. Add or load some code first.'); return; }
    if (!(LANGUAGES[tab.language] || {}).local) { notify('warn', 'Local analysis supports JavaScript only. ' + (LANGUAGES[tab.language] || LANGUAGES.text).label + ' code can be reviewed with AI explanation.'); log('warn', 'Local analysis skipped: unsupported language.'); return; }
    setBusy(true); log('cmd', '$ local-analysis ' + tab.name + '  (runs in your browser, nothing is sent)'); const t0 = performance.now();
    try {
      const res = await analyzeJavaScript(code, stage), r = buildReport(tab, code, res); await persistReport(r); renderReport(r); fillTerminalFromReport(r);
      log('ok', 'Done in ' + Math.round(performance.now() - t0) + ' ms. Score ' + r.score + ', ' + r.findings.length + ' finding(s).'); notify('ok', 'Analysis complete: score ' + r.score + '/100.');
      if (navigate) { showView('analyze'); $('quick-result').hidden = true; } else showQuickResult(r);
    } catch (e) { log('err', 'Analysis failed: ' + e.message); notify('err', 'Analysis failed: ' + e.message); } finally { setBusy(false); }
  }
  function showQuickResult(r) {
    const q = $('quick-result'); q.hidden = false;
    q.replaceChildren(h('span', null, 'Score'), h('strong', null, String(r.score)), h('span', { class: 'pill sev-error' }, r.counts.errors + ' errors'), h('span', { class: 'pill sev-warning' }, r.counts.warnings + ' warnings'),
      h('span', { class: 'pill sev-info' }, r.counts.suggestions + ' suggestions'), h('span', { class: 'tag tag-local' }, 'Local only'), h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => showView('analyze') }, 'View full report'));
  }
  function clearAnalysis() {
    state.report = null; $('results-content').hidden = true; $('results-empty').hidden = false; $('quick-result').hidden = true; state.term.problems = []; state.term.console = []; renderTerminal();
    log('info', 'Analysis cleared. Saved history was not changed.'); notify('info', 'Analysis cleared.');
  }

  /* ---- AI flow (consent per submission) ---- */
  function startAi() {
    if (state.busy) return; const tab = activeTab(), code = tab.code.replace(/\r\n?/g, '\n');
    if (!code.trim()) { notify('warn', 'The editor is empty. Add or load some code first.'); return; }
    if (!AiService.isConnected()) { notify('warn', 'AI analysis is not connected yet. The platform backend must provide it. Local analysis still works.'); log('warn', 'AI analysis unavailable: backend not connected. Nothing was sent.'); return; }
    if (['locked', 'expired'].includes(state.wallet.accessStatus)) { notify('warn', 'Unlock the tool to use AI analysis.'); openUnlock(); return; }
    const snap = { fileName: tab.name, language: tab.language, languageLabel: (LANGUAGES[tab.language] || LANGUAGES.text).label, code, mode: $('ai-mode').value, lines: code.split('\n').length, chars: code.length, hash: hashStr(code) };
    state.pendingAi = snap; $('ai-consent-check').checked = false; $('ai-consent-send').disabled = true;
    $('ai-consent-details').replaceChildren(...[['File', snap.fileName], ['Language', snap.languageLabel], ['Size', snap.lines + ' lines, ' + snap.chars + ' characters'], ['Review type', $('ai-mode').selectedOptions[0].textContent]].flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
    $('ai-preview').textContent = code.slice(0, 600) + (code.length > 600 ? '\n…' : ''); $('modal-ai').showModal();
  }
  async function sendAi() {
    const snap = state.pendingAi; if (!snap || !$('ai-consent-check').checked) return;
    const ticket = { used: false, hash: snap.hash, grantedAt: Date.now() }; state.pendingAi = null; $('modal-ai').close();
    setBusy(true, true); setProgress('Waiting for the AI service', 0); log('cmd', '$ ai-analysis ' + snap.fileName + '  (code sent with your consent for this submission)');
    try {
      const ai = await AiService.request({ mode: snap.mode, language: snap.language, fileName: snap.fileName, code: snap.code }, ticket); ai.mode = snap.mode;
      let r = state.report && state.report.codeHash === snap.hash ? state.report : null;
      if (!r) { const tab = { name: snap.fileName, language: snap.language }; r = (LANGUAGES[snap.language] || {}).local ? buildReport(tab, snap.code, await analyzeJavaScript(snap.code, async () => {})) : buildReport(tab, snap.code, null); }
      r.ai = ai; r.mode = r.score == null ? 'ai' : 'local+ai'; await persistReport(r); renderReport(r); fillTerminalFromReport(r); log('ok', 'AI response received.'); notify('ok', 'AI analysis received.'); showView('analyze');
    } catch (e) { log('err', 'AI analysis failed: ' + e.message); notify('err', 'AI analysis failed: ' + e.message); } finally { setBusy(false); }
  }

  /* ================= 7. RENDERING ================= */
  const SEV_LABEL = { error: 'Error', warning: 'Warning', info: 'Suggestion' };
  const CONF_LABEL = { confirmed: 'Confirmed pattern', likely: 'Likely issue', possible: 'Possible issue' };
  const CONF_HELP = { confirmed: 'The pattern is literally in the code.', likely: 'Strong signs of a problem.', possible: 'A guess. Verify before changing code.' };
  function renderReport(r) {
    state.report = r; $('results-empty').hidden = true; $('results-content').hidden = false;
    $('rep-title').textContent = r.fileName; $('rep-meta').textContent = fmtDate(r.createdAt) + ', ' + r.languageLabel + ', ' + r.lines + ' lines'; $('rep-mode').textContent = modeLabel(r.mode);
    $('rep-mode').className = 'tag ' + (r.mode === 'local' ? 'tag-local' : 'tag-ai'); updateSaveButton();
    const sc = r.score == null ? 0 : r.score; $('score-card').dataset.band = scoreBand(r.score); $('score-value').textContent = r.score == null ? '—' : String(r.score); $('score-label').textContent = scoreLabel(r.score);
    $('score-ring').style.strokeDashoffset = String(326.7 * (1 - sc / 100));
    $('c-errors').textContent = r.counts.errors; $('c-warnings').textContent = r.counts.warnings; $('c-suggestions').textContent = r.counts.suggestions; $('c-security').textContent = r.counts.security; $('c-perf').textContent = r.counts.performance;
    $('c-complexity').textContent = r.metrics.complexity; $('c-complexity-label').textContent = r.score == null ? '' : cxLabel(r.metrics.complexity) + ', nesting ' + r.metrics.maxNesting;
    $('summary-text').textContent = r.summary; const tot = Math.max(1, r.counts.errors + r.counts.warnings + r.counts.suggestions);
    $('severity-bars').replaceChildren(...[['errors', 'var(--err)'], ['warnings', 'var(--warn)'], ['suggestions', 'var(--accent)']].map(([k, c]) => h('span', { style: 'width:' + (r.counts[k] / tot * 100) + '%;background:' + c, title: r.counts[k] + ' ' + k })));
    $('finding-filter').value = 'all'; renderFindings(); renderExplanation(r); renderAi(r); $('limitations-list').replaceChildren(...r.limitations.map((x) => h('li', null, x)));
    renderDashboard();
  }
  function renderFindings() {
    const r = state.report; if (!r) return; const f = $('finding-filter').value;
    const list = r.findings.filter((x) => f === 'all' || x.severity === f || x.category === f);
    $('findings-empty').hidden = list.length > 0; $('findings-list').hidden = !list.length;
    $('findings-list').replaceChildren(...list.map((x) => h('details', { class: 'finding sev-' + x.severity },
      h('summary', null, h('span', { class: 'pill sev-' + x.severity }, SEV_LABEL[x.severity]), h('span', null, x.title), x.line ? h('span', { class: 'pill' }, 'Line ' + x.line) : null, h('span', { class: 'pill conf-' + x.confidence, title: CONF_HELP[x.confidence] }, CONF_LABEL[x.confidence])),
      h('div', { class: 'f-body' }, h('h3', null, 'Category'), h('p', null, x.category), h('h3', null, 'Why it matters'), h('p', null, x.why), h('h3', null, 'Suggested fix'), h('p', null, x.fix),
        x.before ? [h('h3', null, 'Your code'), h('pre', { class: 'code before' }, x.before)] : null, x.after ? [h('h3', null, 'Improved example'), h('pre', { class: 'code after' }, x.after)] : null,
        x.line ? h('button', { class: 'btn btn-ghost btn-sm', type: 'button', onclick: () => jumpToLine(x.line) }, 'Go to line ' + x.line) : null))));
  }
  function renderExplanation(r) {
    const ex = r.explanation, box = $('explanation'), sec = (title, kids, open) => h('details', open ? { open: true } : null, h('summary', null, title), h('div', { class: 'sec-body' }, kids));
    if (r.score == null) { box.replaceChildren(h('p', { class: 'muted' }, 'No local explanation was created for this language. See the cloud AI analysis below.')); return; }
    const probs = r.findings.slice(0, 12);
    box.replaceChildren(
      sec('What the code does', h('p', null, ex.purpose), true),
      sec('Beginner-friendly explanation', h('ul', null, ex.beginner.map((x) => h('li', null, x)))),
      sec('Execution flow (top level, in order)', ex.flow.length ? h('ol', null, ex.flow.map((s) => h('li', null, 'Line ' + s.line + ': ' + s.text))) : h('p', { class: 'muted' }, 'No top-level statements were found.')),
      sec('Functions (' + ex.functions.length + ')', ex.functions.length ? ex.functions.map((f) => h('div', { class: 'fn-card' }, h('strong', null, f.name + '(' + f.params + ')'),
        h('div', { class: 'muted small' }, 'Lines ' + f.line + ' to ' + f.endLine + ', ' + f.kind + (f.async ? ', async' : '') + ', returns a value: ' + f.returns + ', complexity ' + f.complexity + (f.calls.length ? ', calls ' + f.calls.join(', ') : '')))) : h('p', { class: 'muted' }, 'No functions found.')),
      sec('Variables (' + ex.variables.length + ')', ex.variables.length ? h('ul', null, ex.variables.map((v) => h('li', null, v.kind + ' ' + v.name + ', line ' + v.line + ', ' + v.scope + ', used ' + v.uses + ' time' + (v.uses === 1 ? '' : 's')))) : h('p', { class: 'muted' }, 'No variables found.')),
      sec('Dependencies', ex.dependencies.length ? h('ul', null, ex.dependencies.map((d) => h('li', null, d))) : h('p', { class: 'muted' }, 'No imports or browser APIs detected.')),
      sec('Identified problems and why they matter', probs.length ? h('ul', null, probs.map((f) => h('li', null, h('strong', null, f.title + (f.line ? ' (line ' + f.line + ')' : '') + ': '), f.why))) : h('p', { class: 'muted' }, 'No problems were detected by the local checks.')),
      sec('Suggested corrections and improved examples', probs.length ? probs.map((f) => h('div', { class: 'fn-card' }, h('strong', null, f.title), h('p', null, f.fix), f.after ? [h('pre', { class: 'code before' }, f.before), h('pre', { class: 'code after' }, f.after)] : null)) : h('p', { class: 'muted' }, 'Nothing to correct.')),
      sec('Complexity analysis', h('ul', null, h('li', null, 'Cyclomatic complexity estimate: ' + r.metrics.complexity + ' (' + cxLabel(r.metrics.complexity) + '). It counts decision points such as if, loops, case, catch, && and ||.'),
        h('li', null, 'Deepest block nesting: ' + r.metrics.maxNesting + '. Deepest loop nesting: ' + r.metrics.loopDepth + (r.metrics.loopDepth >= 2 ? ', so worst-case time could grow like O(n^' + r.metrics.loopDepth + ') if every loop walks the same large collection.' : '. Single loops usually grow linearly with the data.')),
        h('li', null, 'Lines of code: ' + r.metrics.loc + '. Most complex functions: ' + (r.metrics.topFunctions.map((t) => t.name + ' (' + t.complexity + ')').join(', ') || 'none') + '.'),
        h('li', null, 'These figures are estimates from text patterns, not measured run time.'))));
  }
  function renderAi(r) {
    $('ai-card').hidden = !r.ai; if (!r.ai) return; const a = r.ai, box = $('ai-result');
    box.replaceChildren(h('p', null, h('strong', null, 'Review type: '), a.mode || 'explain'), a.summary ? h('p', null, a.summary) : null, a.explanation ? h('p', { style: 'white-space:pre-wrap' }, a.explanation) : null,
      a.problems.length ? h('div', { class: 'findings' }, a.problems.map((p) => h('details', { class: 'finding sev-' + p.severity }, h('summary', null, h('span', { class: 'pill sev-' + p.severity }, SEV_LABEL[p.severity]), h('span', null, p.title), p.line ? h('span', { class: 'pill' }, 'Line ' + p.line) : null),
        h('div', { class: 'f-body' }, p.why ? [h('h3', null, 'Why it matters'), h('p', null, p.why)] : null, p.fix ? [h('h3', null, 'Suggested fix'), h('p', null, p.fix)] : null)))) : null,
      a.improvedCode ? [h('h3', null, 'Improved code'), h('pre', { class: 'code after' }, a.improvedCode)] : null, a.notes ? h('p', { class: 'muted small' }, a.notes) : null);
  }
  function updateSaveButton() { const r = state.report; if (!r) return; $('btn-save-report').querySelector('span').textContent = r.saved ? 'Unsave report' : 'Save report'; }
  function renderDashboard() {
    const last = state.history[0]; $('dash-total').textContent = state.history.length; $('dash-saved').textContent = state.history.filter((x) => x.saved).length;
    $('dash-score').textContent = last && last.score != null ? last.score : '—'; $('dash-issues').textContent = last ? last.findings.length : '—';
    renderReportList($('dash-recent'), state.history.slice(0, 3)); $('dash-recent-empty').hidden = state.history.length > 0;
  }
  function renderWallet() {
    const w = state.wallet, connected = w.accessStatus !== 'unknown', coins = w.coins == null ? '—' : String(w.coins);
    const status = { active: 'Active', locked: 'Locked', expired: 'Expired', unknown: 'Not connected' }[w.accessStatus], exp = w.expiresAt && !isNaN(new Date(w.expiresAt)) ? fmtDate(w.expiresAt) : '—';
    $('wallet-balance').textContent = coins; $('access-status').textContent = status; $('access-dot').className = 'status-dot ' + (w.accessStatus === 'active' ? 'ok' : w.accessStatus === 'unknown' ? '' : 'off');
    $('profile-name').textContent = w.displayName; $('profile-state').textContent = connected ? w.accountStatus : 'Account not connected'; $('account-status').textContent = w.accountStatus;
    $('sb-access-status').textContent = status; $('sb-access-expiry').textContent = 'Expires: ' + exp; $('dash-coins').textContent = coins; $('dash-access').textContent = status; $('dash-expiry').textContent = exp; $('dash-account').textContent = w.accountStatus;
    $('unlock-coins').textContent = coins; $('unlock-status').textContent = status; $('unlock-expiry').textContent = exp; $('unlock-account').textContent = w.accountStatus;
    $('unlock-note').textContent = Backend.has('unlockTool') ? 'Unlocking uses your wallet through the DEV TOOLBOX platform.' : 'Wallet and unlock are provided by the DEV TOOLBOX backend, which is not connected on this page yet.';
  }
  async function refreshWallet() {
    if (!Backend.has('getWallet')) { renderWallet(); return; }
    try { state.wallet = normalizeWallet(await Backend.hook().getWallet()); renderWallet(); log('ok', 'Wallet and access status updated.'); } catch (e) { notify('warn', 'Could not load wallet details.'); log('warn', 'Wallet request failed: ' + e.message); }
  }
  function openUnlock() { renderWallet(); $('modal-unlock').showModal(); }
  async function doUnlock() {
    if (!Backend.has('unlockTool')) { notify('warn', 'Unlock is not connected yet. Please try again once the platform backend is available.'); return; }
    try { await Backend.hook().unlockTool(); await refreshWallet(); notify('ok', 'Tool access updated.'); $('modal-unlock').close(); } catch (e) { notify('err', 'Unlock failed: ' + (e && e.message ? e.message : 'unknown error')); }
  }

  /* ================= 8. HISTORY (storage adapter, swap for Supabase later) ================= */
 const HistoryStore = {
    async list() { return A(store.get(KEYS.history, []), 100).map((r) => { try { return normalizeReportKeepId(r); } catch (e) { return null; } }).filter(Boolean); },
    async upsert(rep) {
      const all = await this.list(), i = all.findIndex((r) => r.id === rep.id); if (i >= 0) all[i] = rep; else all.unshift(rep); if (all.length > 100) all.length = 100;
      if (!store.set(KEYS.history, all)) throw new Error('browser storage is full or unavailable'); return rep;
    },
    async remove(id) { store.set(KEYS.history, (await this.list()).filter((r) => r.id !== id)); },
    async clear() { store.remove(KEYS.history); }
  };
  function normalizeReportKeepId(raw) { const r = normalizeReport(raw); r.id = S(raw.id, 40) || r.id; r.saved = !!raw.saved; return r; }
  const updateHistoryCount = () => { const n = state.history.length; $('history-count').hidden = !n; $('history-count').textContent = String(n); };
  function reportItem(r) {
    const act = (label, a) => h('button', { class: 'btn btn-ghost btn-sm', type: 'button', dataset: { act: a, id: r.id } }, label);
    return h('article', { class: 'report-item' }, h('div', { class: 'r-score ' + scoreBand(r.score) }, r.score == null ? '—' : String(r.score)),
      h('div', { class: 'r-main' }, h('strong', { title: r.fileName }, r.fileName), h('div', { class: 'r-meta' }, h('span', null, fmtDate(r.createdAt)), h('span', null, r.languageLabel), h('span', { class: 'pill' }, statusLabel(r.status)),
        h('span', null, r.counts.errors + ' errors, ' + r.counts.warnings + ' warnings'), r.saved ? h('span', { class: 'pill' }, 'Saved') : null)),
      h('div', { class: 'r-actions' }, act('View', 'view'), act('Export', 'export'), act(r.saved ? 'Unsave' : 'Save', 'save'), act('Delete', 'delete')));
  }
  const renderReportList = (box, list) => box.replaceChildren(...list.map(reportItem));
  function renderHistory() {
    const q = $('history-search').value.trim().toLowerCase(), st = $('history-filter-status').value, lg = $('history-filter-lang').value, sort = $('history-sort').value;
    let list = state.history.filter((r) => (!q || (r.fileName + ' ' + r.languageLabel).toLowerCase().includes(q)) && (st === 'all' || r.status === st) && (lg === 'all' || r.language === lg));
    list = list.slice().sort((a, b) => sort === 'old' ? new Date(a.createdAt) - new Date(b.createdAt) : sort === 'score' ? (a.score == null ? 101 : a.score) - (b.score == null ? 101 : b.score) : new Date(b.createdAt) - new Date(a.createdAt));
    renderReportList($('history-list'), list); $('history-empty').hidden = list.length > 0; $('history-empty').textContent = state.history.length ? 'No reports match your search or filters.' : 'No reports yet. Run an analysis to see it here.';
  }
  function renderSaved() { const list = state.history.filter((r) => r.saved); renderReportList($('reports-list'), list); $('reports-empty').hidden = list.length > 0; }
  async function toggleSaved(r) {
    r.saved = !r.saved; const inHist = state.history.find((x) => x.id === r.id);
    if (inHist) { inHist.saved = r.saved; await persistReport(state.settings.storeCode ? inHist : { ...inHist, code: '' }); } else await persistReport(r);
    if (state.report && state.report.id === r.id) { state.report.saved = r.saved; updateSaveButton(); }
    renderHistory(); renderSaved(); renderDashboard(); notify('ok', r.saved ? 'Report saved.' : 'Report removed from saved.');
  }
  async function onReportAction(e) {
    const b = e.target.closest('button[data-act]'); if (!b) return; const r = state.history.find((x) => x.id === b.dataset.id); if (!r) return;
    if (b.dataset.act === 'view') { renderReport(r); showView('analyze'); }
    else if (b.dataset.act === 'export') exportJson(r);
    else if (b.dataset.act === 'save') await toggleSaved(r);
    else if (b.dataset.act === 'delete') {
      if (!(await askConfirm('Delete the report for "' + r.fileName + '"? This cannot be undone.', 'Delete'))) return;
      await HistoryStore.remove(r.id); state.history = await HistoryStore.list(); updateHistoryCount(); renderHistory(); renderSaved(); renderDashboard(); notify('ok', 'Report deleted.');
    }
   }
  


  /* ================= 9. IMPORT / EXPORT ================= */
  function exportJson(r) { download('code-errors-' + safeName(r.fileName) + '.json', JSON.stringify({ format: 'devtoolbox-code-errors-report', version: 1, exportedAt: new Date().toISOString(), report: r }, null, 2), 'application/json'); notify('ok', 'Report exported as JSON.'); }
  asyn function importFile(file) {
    if (!file) return; if (file.size > 5242880) { notify('err', 'That file is larger than 5 MB.'); return; }
    try {
      const data = JSON.parse(await file.text()), r = normalizeReport(data && data.format ? data.report : data); await persistReport(r); renderReport(r); renderHistory(); showView('analyze'); notify('ok', 'Imported report for ' + r.fileName + '.'); log('ok', 'Imported report ' + file.name + '.');
    } catch (e) { notify('err', 'Import failed: ' + (e instanceof SyntaxError ? 'the file is not valid JSON.' : e.message)); }
  }
  function summaryText(r) { return r.summary + (r.findings.length ? '\n\nTop findings:\n' + r.findings.slice(0, 5).map((f) => '- [' + f.severity + '] ' + (f.line ? 'line ' + f.line + ': ' : '') + f.title).join('\n') : ''); }
  function printReport() { const r = state.report; if (!r) return; showView('analyze'); $$('#view-analyze details').forEach((d) => { d.open = true; }); setTimeout(() => window.print(), 150); }

  /* ================= 10. NAVIGATION, DIALOGS, NOTIFICATIONS ================= */
  const VIEWS = ['dashboard', 'workspace', 'analyze', 'history', 'reports', 'docs', 'settings', 'help'];
  function showView(name, fromHash) {
    if (!VIEWS.includes(name)) name = 'dashboard';
    VIEWS.forEach((v) => { const el = $('view-' + v), on = v === name; el.hidden = !on; el.classList.toggle('active', on); });
    $$('[data-view]').forEach((b) => { const on = b.dataset.view === name; b.classList.toggle('active', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    document.title = $('view-' + name).dataset.title + ' | CODE ERRORS'; closeDrawer(); closePopovers();
    if (name === 'history') renderHistory(); if (name === 'reports') renderSaved(); if (name === 'dashboard') renderDashboard(); if (name === 'workspace') refreshEditor();
    $('main').scrollTop = 0; if (!fromHash && location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
  }
  const isMobile = () => window.matchMedia('(max-width: 860px)').matches;
  function openDrawer() { $('app-shell').classList.add('drawer-open'); $('sidebar-backdrop').hidden = false; $('btn-menu').setAttribute('aria-expanded', 'true'); }
  function closeDrawer() { $('app-shell').classList.remove('drawer-open'); $('sidebar-backdrop').hidden = true; $('btn-menu').setAttribute('aria-expanded', 'false'); }
  function setCollapsed(c) { state.settings.collapsed = c; $('app-shell').classList.toggle('collapsed', c); $('btn-collapse').setAttribute('aria-pressed', String(c)); $('btn-collapse').setAttribute('aria-label', c ? 'Expand sidebar' : 'Collapse sidebar'); saveSettings(); }
  const POPS = [['btn-notifications', 'notif-panel'], ['btn-settings-menu', 'settings-menu'], ['btn-profile', 'profile-menu']];
  function closePopovers(except) { POPS.forEach(([b, p]) => { if (p !== except) { $(p).hidden = true; $(b).setAttribute('aria-expanded', 'false'); } }); }
  function togglePopover(btn, panel) {
    const open = $(panel).hidden; closePopovers(panel); $(panel).hidden = !open; $(btn).setAttribute('aria-expanded', String(open));
    if (open && panel === 'notif-panel') { state.unread = 0; updateBadge(); }
  }
  function updateBadge() { $('notif-badge').hidden = !state.unread; $('notif-badge').textContent = String(state.unread); }
  function notify(kind, msg) {
    const k = ['ok', 'warn', 'err'].includes(kind) ? kind : 'info', t = h('div', { class: 'toast ' + k, role: 'status' }, msg); $('toasts').append(t); setTimeout(() => t.remove(), 4500);
    state.notifs.unshift({ kind: k, msg, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) }); if (state.notifs.length > 30) state.notifs.pop();
    if ($('notif-panel').hidden) state.unread++; updateBadge(); renderNotifs();
  }
  function renderNotifs() { $('notif-list').replaceChildren(...state.notifs.map((n) => h('li', { class: 'n-' + n.kind }, n.msg, h('time', null, n.time)))); $('notif-empty').hidden = state.notifs.length > 0; }
  function askConfirm(text, okLabel) {
    return new Promise((resolve) => {
      const d = $('modal-confirm'), ok = $('confirm-ok'), cancel = $('confirm-cancel'); $('confirm-text').textContent = text; ok.textContent = okLabel || 'Confirm';
      const done = (v) => { ok.onclick = cancel.onclick = null; d.onclose = null; if (d.open) d.close(); resolve(v); };
      ok.onclick = () => done(true); cancel.onclick = () => done(false); d.onclose = () => done(false); d.showModal();
    });
  }
  function renderShortcuts() { ['shortcut-list', 'help-shortcuts'].forEach((id) => $(id).replaceChildren(...SHORTCUTS.flatMap(([k, d]) => [h('dt', null, h('kbd', null, k)), h('dd', null, d)]))); }
  function saveSettings() { store.set(KEYS.settings, state.settings); }
  function applySettings() {
    const s = state.settings; $('set-autodetect').checked = s.autodetect; $('set-store-code').checked = s.storeCode; $('set-font').value = String(s.fontSize);
    document.documentElement.style.setProperty('--editor-fs', s.fontSize + 'px'); $('app-shell').classList.toggle('collapsed', !!s.collapsed); $('btn-collapse').setAttribute('aria-pressed', String(!!s.collapsed));
  }
  function onShortcut(e) {
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key === 'Enter') { e.preventDefault(); runLocal(true); }
    else if (e.altKey && e.code === 'KeyL') { e.preventDefault(); showView('workspace'); runLocal(false); }
    else if (e.altKey && e.code === 'KeyI') { e.preventDefault(); startAi(); }
    else if (e.altKey && e.code === 'KeyN') { e.preventDefault(); addTab('untitled-' + (state.tabs.length + 1) + '.js', '', 'javascript'); }
    else if (e.altKey && e.code === 'KeyW') { e.preventDefault(); closeTab(state.activeId); }
    else if (mod && e.code === 'KeyB') { e.preventDefault(); if (isMobile()) { $('app-shell').classList.contains('drawer-open') ? closeDrawer() : openDrawer(); } else setCollapsed(!state.settings.collapsed); }
    else if (e.altKey && e.key === '/') { e.preventDefault(); $('modal-shortcuts').showModal(); }
    else if (e.key === 'Escape') { closePopovers(); closeDrawer(); }
  }

  /* ================= 11. INIT ================= */
  async function init() {
    state.settings = { ...state.settings, ...store.get(KEYS.settings, {}) };
    const saved = store.get(KEYS.tabs, null);
    state.tabs = saved && Array.isArray(saved.tabs) && saved.tabs.length ? saved.tabs.slice(0, 20).map((t) => ({ id: S(t.id, 20) || uid(), name: S(t.name, 80) || 'untitled.js', code: S(t.code, 500000), language: LANGUAGES[t.language] ? t.language : 'javascript', autoLang: t.autoLang !== false })) : [newTab()];
    state.activeId = (saved && state.tabs.some((t) => t.id === saved.activeId)) ? saved.activeId : state.tabs[0].id;
    populateLanguages(); applySettings(); renderShortcuts(); loadTabIntoEditor(); renderTerminal(); renderNotifs(); renderWallet();
    state.history = await HistoryStore.list(); updateHistoryCount(); renderDashboard();

    // navigation
    $$('[data-view]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.view)));
    window.addEventListener('hashchange', () => showView(location.hash.slice(1), true));
    $('btn-menu').addEventListener('click', openDrawer); $('bn-menu').addEventListener('click', openDrawer); $('btn-close-drawer').addEventListener('click', closeDrawer); $('sidebar-backdrop').addEventListener('click', closeDrawer);
    $('btn-collapse').addEventListener('click', () => setCollapsed(!state.settings.collapsed));
    window.matchMedia('(max-width: 860px)').addEventListener('change', closeDrawer);
    POPS.forEach(([b, p]) => $(b).addEventListener('click', (e) => { e.stopPropagation(); togglePopover(b, p); }));
    document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) closePopovers(); });
    $('btn-notif-clear').addEventListener('click', () => { state.notifs = []; state.unread = 0; updateBadge(); renderNotifs(); });
    $('menu-open-settings').addEventListener('click', () => showView('settings')); $('menu-docs').addEventListener('click', () => showView('docs'));
    $('menu-shortcuts').addEventListener('click', () => { closePopovers(); $('modal-shortcuts').showModal(); }); $('menu-profile-help').addEventListener('click', () => showView('help'));
    $('menu-profile-unlock').addEventListener('click', () => { closePopovers(); openUnlock(); });
    ['btn-unlock', 'dash-unlock', 'access-chip', 'wallet-chip'].forEach((id) => $(id).addEventListener('click', openUnlock)); $('unlock-confirm').addEventListener('click', doUnlock);
    $('help-open-docs').addEventListener('click', () => showView('docs')); $('help-open-shortcuts').addEventListener('click', () => $('modal-shortcuts').showModal());
    $$('dialog [data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));

    // dashboard
    $('dash-open-workspace').addEventListener('click', () => showView('workspace')); $('dash-load-sample').addEventListener('click', loadSample); $('dash-import').addEventListener('click', () => $('import-input').click());
    $('dash-view-history').addEventListener('click', () => showView('history')); $('results-go-workspace').addEventListener('click', () => showView('workspace'));

    // editor
    const ta = $('code-input'); ta.addEventListener('input', onEditorInput); ta.addEventListener('keydown', onEditorKey); ['keyup', 'click', 'select', 'focus'].forEach((ev) => ta.addEventListener(ev, updatePos));
    ta.addEventListener('scroll', () => { $('gutter').scrollTop = ta.scrollTop; $('code-highlight').scrollTop = ta.scrollTop; $('code-highlight').scrollLeft = ta.scrollLeft; });
    $('file-name').addEventListener('input', (e) => { const t = activeTab(); t.name = e.target.value.trim() || 'untitled'; const d = detectLanguage('', t.name); if (state.settings.autodetect && d) { t.language = d; t.autoLang = true; $('language-select').value = d; } renderTabs(); refreshEditor(); saveTabsSoon(); });
    $('language-select').addEventListener('change', (e) => { const t = activeTab(); t.language = e.target.value; t.autoLang = false; refreshEditor(); saveTabsSoon(); });
    $('btn-new-tab').addEventListener('click', () => addTab('untitled-' + (state.tabs.length + 1) + '.js', '', 'javascript'));
    $('btn-upload').addEventListener('click', () => $('file-input').click()); $('file-input').addEventListener('change', (e) => { handleUpload(e.target.files[0]); e.target.value = ''; });
    $('btn-copy').addEventListener('click', async () => { const t = activeTab(); if (!t.code) { notify('warn', 'There is no code to copy.'); return; } notify((await copyText(t.code)) ? 'ok' : 'err', (await Promise.resolve(true)) && 'Code copied to the clipboard.'); });
    $('btn-sample').addEventListener('click', loadSample);
    $('btn-clear').addEventListener('click', async () => { if (!activeTab().code) return; if (!(await askConfirm('Clear the editor? The code in this tab will be removed.', 'Clear'))) return; ta.focus(); ta.select(); if (!document.execCommand || !document.execCommand('delete')) { ta.value = ''; ta.dispatchEvent(new Event('input')); } });

    // analysis
    $('btn-analyze').addEventListener('click', () => runLocal(true)); $('btn-local').addEventListener('click', () => runLocal(false)); $('btn-ai').addEventListener('click', startAi); $('btn-clear-analysis').addEventListener('click', clearAnalysis);
    $('ai-consent-check').addEventListener('change', (e) => { $('ai-consent-send').disabled = !e.target.checked; }); $('ai-consent-send').addEventListener('click', sendAi);
    $('ai-consent-cancel').addEventListener('click', () => $('modal-ai').close()); $('modal-ai').addEventListener('close', () => { state.pendingAi = null; $('ai-consent-check').checked = false; });
    $('term-tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (b) { state.termTab = b.dataset.term; renderTerminal(); } });
    $('btn-term-clear').addEventListener('click', () => { state.term[state.termTab] = []; renderTerminal(); });
    $('btn-term-toggle').addEventListener('click', () => { const c = $('terminal').classList.toggle('collapsed'); $('btn-term-toggle').setAttribute('aria-expanded', String(!c)); $('btn-term-toggle').setAttribute('aria-label', c ? 'Expand terminal' : 'Collapse terminal'); });

    // results and reports
    $('finding-filter').addEventListener('change', renderFindings); $('btn-save-report').addEventListener('click', () => state.report && toggleSaved(state.report));
    $('btn-copy-summary').addEventListener('click', async () => { if (state.report) notify((await copyText(summaryText(state.report))) ? 'ok' : 'err', 'Summary copied to the clipboard.'); });
    $('btn-export').addEventListener('click', () => state.report && exportJson(state.report));
    $('btn-download').addEventListener('click', () => { if (!state.report) return; download('code-errors-' + safeName(state.report.fileName) + '.md', reportToMarkdown(state.report), 'text/markdown'); notify('ok', 'Report downloaded.'); });
    $('btn-print').addEventListener('click', printReport); $('btn-import').addEventListener('click', () => $('import-input').click());
    $('import-input').addEventListener('change', (e) => { importFile(e.target.files[0]); e.target.value = ''; });

    // history
    ['history-search', 'history-filter-status', 'history-filter-lang', 'history-sort'].forEach((id) => $(id).addEventListener('input', renderHistory));
    $('history-import').addEventListener('click', () => $('import-input').click());
    $('history-clear').addEventListener('click', async () => { if (!state.history.length) return; if (!(await askConfirm('Delete all ' + state.history.length + ' reports, including saved ones? This cannot be undone.', 'Delete all'))) return; await HistoryStore.clear(); state.history = []; updateHistoryCount(); renderHistory(); renderSaved(); renderDashboard(); notify('ok', 'All reports deleted.'); });
    ['history-list', 'reports-list', 'dash-recent'].forEach((id) => $(id).addEventListener('click', onReportAction));

    // settings
    $('set-autodetect').addEventListener('change', (e) => { state.settings.autodetect = e.target.checked; saveSettings(); });
    $('set-store-code').addEventListener('change', (e) => { state.settings.storeCode = e.target.checked; saveSettings(); });
    $('set-font').addEventListener('change', (e) => { state.settings.fontSize = N(e.target.value, 14); applySettings(); saveSettings(); refreshEditor(); });
    $('btn-clear-data').addEventListener('click', async () => { if (!(await askConfirm('Delete all tabs, reports and settings stored in this browser?', 'Delete data'))) return; Object.values(KEYS).forEach((k) => store.remove(k)); location.reload(); });

    document.addEventListener('keydown', onShortcut);
    window.addEventListener('devtoolbox:backend-ready', refreshWallet);
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); else window.addEventListener('load', () => window.lucide && window.lucide.createIcons());
    log('info', 'CODE ERRORS ready. Local analysis runs in your browser and sends nothing.');
    if (!Backend.hook()) log('warn', 'Platform backend not connected: wallet and AI analysis are inactive. Local analysis is available.'); else refreshWallet();
    showView(location.hash.slice(1) || 'dashboard', true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
