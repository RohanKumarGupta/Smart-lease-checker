/* ════════════════════════════════════════════════════════════════
   LeaseReader — Complete Application Logic
   AI-Powered Rental Agreement Analyser for Bangalore Tenants
   ════════════════════════════════════════════════════════════════ */

/* ─────────── STATE ─────────── */
let extractedText = '';
let currentFile   = null;
let analysisResult = null;
let serverHasKey   = false;

/* ─────────── INIT ─────────── */
document.addEventListener('DOMContentLoaded', () => {
  initParticles();
  initDropZone();
  initNavScroll();
  initObserver();
  checkServer();
  loadSavedKey();

  if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc =
      'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  }

  // Show history button if there's history
  if (getHistory().length > 0) {
    document.getElementById('nav-history-btn').style.display = 'flex';
  }

  initVoiceSystem();
});

/* ═══════════════════════════════════════
   PARTICLES
   ═══════════════════════════════════════ */
function initParticles() {
  const c = document.getElementById('particles-canvas');
  const palette = [
    'rgba(124,58,237,0.45)',
    'rgba(6,182,212,0.35)',
    'rgba(236,72,153,0.3)',
    'rgba(167,139,250,0.35)',
    'rgba(103,232,249,0.3)',
    'rgba(245,158,11,0.25)'
  ];
  for (let i = 0; i < 24; i++) {
    const d = document.createElement('div');
    d.classList.add('particle');
    const sz = Math.random() * 5 + 2;
    d.style.cssText = `
      width:${sz}px;height:${sz}px;
      left:${Math.random()*100}%;
      background:${palette[~~(Math.random()*palette.length)]};
      box-shadow:0 0 ${sz*3}px ${palette[~~(Math.random()*palette.length)]};
      animation-duration:${Math.random()*22+14}s;
      animation-delay:${Math.random()*22}s;
      --drift:${(Math.random()-0.5)*140}px;
    `;
    c.appendChild(d);
  }
}

/* ═══════════════════════════════════════
   NAV SCROLL
   ═══════════════════════════════════════ */
function initNavScroll() {
  const nav = document.getElementById('nav');
  let t = false;
  window.addEventListener('scroll', () => {
    if (!t) {
      requestAnimationFrame(() => {
        nav.classList.toggle('scrolled', window.scrollY > 50);
        t = false;
      });
      t = true;
    }
  });

  document.getElementById('logo-link').addEventListener('click', (e) => {
    e.preventDefault();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

/* ═══════════════════════════════════════
   INTERSECTION OBSERVER
   ═══════════════════════════════════════ */
function initObserver() {
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('vis'); });
  }, { threshold: 0.08, rootMargin: '0px 0px -50px 0px' });
  document.querySelectorAll('.reveal').forEach(el => obs.observe(el));
}

function reobserve() {
  const obs = new IntersectionObserver((entries) => {
    entries.forEach(e => { if (e.isIntersecting) e.target.classList.add('vis'); });
  }, { threshold: 0.08, rootMargin: '0px 0px -50px 0px' });
  document.querySelectorAll('.reveal:not(.vis)').forEach(el => obs.observe(el));
}

/* ═══════════════════════════════════════
   SERVER HEALTH CHECK
   ═══════════════════════════════════════ */
async function checkServer() {
  const dot   = document.getElementById('status-dot');
  const label = document.getElementById('status-label');
  try {
    const r = await fetch('/api/health');
    const d = await r.json();
    dot.className   = 'status-dot online';
    label.textContent = 'Server Online';
    serverHasKey = d.apiKeyConfigured;
    /* If server has no valid env key, show the key input bar */
    if (!serverHasKey && !localStorage.getItem('lr_key')) {
      document.getElementById('key-bar').style.display = '';
    } else {
      document.getElementById('key-bar').style.display = 'none';
    }
  } catch {
    dot.className   = 'status-dot offline';
    label.textContent = 'Server Offline';
  }
}

/* ═══════════════════════════════════════
   API KEY MANAGEMENT
   ═══════════════════════════════════════ */
function loadSavedKey() {
  const saved = localStorage.getItem('lr_key');
  if (saved) {
    const inp = document.getElementById('key-input');
    if (inp) inp.value = saved;
  }
}

function saveKey() {
  const inp = document.getElementById('key-input');
  const k = inp ? inp.value.trim() : '';
  if (!k) { toast('Please paste a valid API key.', 'err'); return; }
  localStorage.setItem('lr_key', k);
  document.getElementById('key-bar').style.display = 'none';
  toast('API key saved! You can now analyse agreements.', 'ok');
}

function toggleKeyVis() {
  const inp = document.getElementById('key-input');
  const btn = document.getElementById('eye-btn');
  if (inp.type === 'password') { inp.type = 'text'; btn.textContent = '🙈'; }
  else { inp.type = 'password'; btn.textContent = '👁'; }
}

/* ═══════════════════════════════════════
   DROP ZONE
   ═══════════════════════════════════════ */
function initDropZone() {
  const zone  = document.getElementById('drop-zone');
  const input = document.getElementById('file-input');

  zone.addEventListener('click', () => input.click());

  ['dragenter','dragover'].forEach(ev =>
    zone.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.add('drag-over'); })
  );

  ['dragleave','drop'].forEach(ev =>
    zone.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); zone.classList.remove('drag-over'); })
  );

  zone.addEventListener('drop', (e) => {
    if (e.dataTransfer.files.length) handleFile(e.dataTransfer.files[0]);
  });

  input.addEventListener('change', (e) => {
    if (e.target.files.length) handleFile(e.target.files[0]);
  });
}

async function handleFile(file) {
  if (!file.name.toLowerCase().endsWith('.pdf')) {
    toast('Please upload a PDF file.', 'err');
    return;
  }
  if (file.size > 10 * 1024 * 1024) {
    toast('File too large. Maximum 10 MB.', 'err');
    return;
  }

  currentFile = file;
  document.getElementById('f-name').textContent = file.name;
  document.getElementById('f-meta').textContent = fmtSize(file.size) + ' · Parsing...';
  document.getElementById('file-bar').classList.add('show');

  try {
    extractedText = await parsePDF(file);
    document.getElementById('f-meta').textContent =
      fmtSize(file.size) + ' · ' + extractedText.length.toLocaleString() + ' characters';
    document.getElementById('paste-area').value = '';
    toast('PDF parsed! ' + extractedText.length.toLocaleString() + ' characters extracted.', 'ok');
  } catch (err) {
    console.error('PDF parse error:', err);
    toast('Could not parse PDF. Please paste text manually.', 'err');
    document.getElementById('file-bar').classList.remove('show');
    currentFile = null;
    extractedText = '';
  }
}

function removeFile() {
  currentFile = null;
  extractedText = '';
  document.getElementById('file-bar').classList.remove('show');
  document.getElementById('file-input').value = '';
}

function fmtSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b/1024).toFixed(1) + ' KB';
  return (b/1048576).toFixed(1) + ' MB';
}

/* ═══════════════════════════════════════
   PDF PARSING
   ═══════════════════════════════════════ */
async function parsePDF(file) {
  if (!window.pdfjsLib) throw new Error('PDF.js not loaded');
  const buf = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buf }).promise;
  let txt = '';
  for (let i = 1; i <= pdf.numPages; i++) {
    const pg   = await pdf.getPage(i);
    const tc   = await pg.getTextContent();
    txt += tc.items.map(it => it.str).join(' ') + '\n\n';
  }
  return txt.trim();
}

/* ═══════════════════════════════════════
   ANALYSIS
   ═══════════════════════════════════════ */
async function startAnalysis() {
  const text = extractedText || document.getElementById('paste-area').value.trim();

  if (!text) {
    toast('Upload a PDF or paste agreement text first.', 'err');
    return;
  }
  if (text.length < 80) {
    toast('Text seems too short. Provide the full agreement.', 'err');
    return;
  }

  showLoader(true);
  setStep('s1', 'done');
  setStep('s2', 'active');
  document.getElementById('loader-title').textContent = 'Sending to Gemini AI...';

  try {
    const clientKey = localStorage.getItem('lr_key') || '';
    const res = await fetch('/api/analyse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, apiKey: clientKey })
    });

    const body = await res.json();

    if (!res.ok) {
      if (body.needsKey) {
        showLoader(false);
        document.getElementById('key-bar').style.display = '';
        toast('Please enter a valid Gemini API key to continue.', 'err');
        return;
      }
      throw new Error(body.error || 'Server error');
    }

    setStep('s2', 'done');
    setStep('s3', 'active');
    document.getElementById('loader-title').textContent = 'Analysing clauses & risks...';
    await sleep(700);

    setStep('s3', 'done');
    setStep('s4', 'active');
    document.getElementById('loader-title').textContent = 'Building your report...';
    await sleep(500);

    if (body.parseError) {
      renderRaw(body.raw);
      toast('Couldn\'t parse structured data. Showing raw AI output.', 'info');
    } else {
      analysisResult = body.data;
      renderResults(body.data);
      saveToHistory(body.data);
    }

    setStep('s4', 'done');
    await sleep(350);
    showLoader(false);

    document.getElementById('hero').style.display = 'none';
    document.getElementById('results').classList.add('on');
    document.getElementById('nav-new-btn').style.display = 'flex';
    document.getElementById('nav-history-btn').style.display = 'flex';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(reobserve, 120);

  } catch (err) {
    console.error('Analysis error:', err);
    showLoader(false);
    if (err.message.includes('API key') || err.message.includes('Invalid')) {
      document.getElementById('key-bar').style.display = '';
      toast('Invalid API key. Please enter a valid one.', 'err');
    } else if (err.message.includes('rate') || err.message.includes('429') || err.message.includes('quota')) {
      toast('Rate limit hit. Wait a moment and retry.', 'err');
    } else {
      toast('Analysis failed: ' + err.message, 'err');
    }
  }
}

/* ═══════════════════════════════════════
   RENDER RESULTS
   ═══════════════════════════════════════ */
function renderResults(d) {
  document.getElementById('raw-card').style.display = 'none';
  renderScore(d.riskScore);
  renderVerdict(d.overallVerdict);
  document.getElementById('summary-txt').innerHTML = esc(d.summary);
  renderKeyTerms(d.keyTerms);
  renderFlags(d.redFlags || []);
  renderClauses(d.clauseBreakdown || []);
  renderMissing(d.missingClauses || []);
  renderRights(d.tenantRights || []);
  setTimeout(init3D, 350);
}

/* Score ring */
function renderScore(score) {
  const circ = 2 * Math.PI * 85;
  const fill = (score / 100) * circ;
  const ring = document.getElementById('ring-fill');
  const num  = document.getElementById('ring-num');
  const pill = document.getElementById('sev-pill');

  let col, label, bg;
  if (score <= 40) {
    col = 'var(--risk-green)'; label = 'Low Risk';
    bg = 'var(--risk-green-bg)'; pill.style.color = 'var(--risk-green)';
    pill.style.border = '1px solid rgba(16,185,129,0.3)';
  } else if (score <= 70) {
    col = 'var(--risk-amber)'; label = 'Medium Risk';
    bg = 'var(--risk-amber-bg)'; pill.style.color = 'var(--risk-amber)';
    pill.style.border = '1px solid rgba(245,158,11,0.3)';
  } else {
    col = 'var(--risk-red)'; label = 'High Risk';
    bg = 'var(--risk-red-bg)'; pill.style.color = 'var(--risk-red)';
    pill.style.border = '1px solid rgba(239,68,68,0.3)';
  }

  ring.style.stroke = col;
  pill.style.background = bg;
  pill.textContent = label;
  num.style.color = col;
  animateNum(num, 0, score, 1600);
  setTimeout(() => ring.setAttribute('stroke-dasharray', fill + ' ' + circ), 200);
}

function animateNum(el, from, to, dur) {
  const range = to - from;
  const t0 = performance.now();
  (function tick(now) {
    const p = Math.min((now - t0) / dur, 1);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = Math.round(from + range * e);
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}

/* Verdict */
function renderVerdict(v) {
  const pill = document.getElementById('verdict-pill');
  const icon = document.getElementById('v-icon');
  const text = document.getElementById('v-text');
  pill.className = 'verdict-pill';
  text.textContent = v;
  if (v === 'Safe to sign')        { pill.classList.add('verdict-safe');    icon.textContent = '✅'; }
  else if (v === 'Sign with caution') { pill.classList.add('verdict-caution'); icon.textContent = '⚠️'; }
  else                              { pill.classList.add('verdict-danger');  icon.textContent = '🚫'; }
}

/* Key Terms */
function renderKeyTerms(kt) {
  const sec  = document.getElementById('key-terms-sec');
  const grid = document.getElementById('terms-grid');
  grid.innerHTML = '';

  if (!kt) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';

  const labels = {
    rentAmount: '💰 Monthly Rent',
    deposit: '🏦 Security Deposit',
    lockInPeriod: '🔒 Lock-in Period',
    noticePeriod: '📢 Notice Period',
    agreementDuration: '📅 Duration',
    maintenanceCharges: '🔧 Maintenance'
  };

  for (const [k, lbl] of Object.entries(labels)) {
    const val = kt[k];
    const card = document.createElement('div');
    card.className = 'glass term-card';
    card.innerHTML = `
      <div class="term-label">${lbl}</div>
      <div class="term-value ${val ? '' : 'empty'}">${val ? esc(val) : 'Not specified'}</div>
    `;
    grid.appendChild(card);
  }
}

/* Red flags */
function renderFlags(flags) {
  const sec  = document.getElementById('flags-sec');
  const grid = document.getElementById('flags-grid');
  grid.innerHTML = '';
  if (!flags.length) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';

  const ord = { high: 0, medium: 1, low: 2 };
  flags.sort((a, b) => (ord[a.severity] ?? 2) - (ord[b.severity] ?? 2));

  flags.forEach((f, i) => {
    const c = document.createElement('div');
    c.id = 'flag-item-' + i;
    c.className = 'glass flag-card sev-' + f.severity;
    c.innerHTML = `
      <div class="flag-head">
        <span class="flag-sev">${esc(f.severity)}</span>
        <span class="flag-title">${esc(f.title)}</span>
      </div>
      <div class="flag-detail">${esc(f.detail)}</div>
    `;
    grid.appendChild(c);
  });
}

/* Clause breakdown */
function renderClauses(clauses) {
  const sec  = document.getElementById('clauses-sec');
  const list = document.getElementById('clauses-list');
  list.innerHTML = '';
  if (!clauses.length) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';

  clauses.forEach(cl => {
    const item = document.createElement('div');
    item.className = 'glass clause-item';
    item.innerHTML = `
      <div class="clause-head" onclick="toggleAcc(this.parentElement)">
        <span class="clause-status ${cl.status}"></span>
        <span class="clause-text">${esc(cl.clause)}</span>
        <span class="clause-tag ${cl.status}">${cl.status}</span>
        <span class="clause-chevron">▼</span>
      </div>
      <div class="clause-body">
        <div class="clause-content">${esc(cl.explanation)}</div>
      </div>
    `;
    list.appendChild(item);
  });
}

/* Missing clauses */
function renderMissing(items) {
  const sec  = document.getElementById('missing-sec');
  const list = document.getElementById('missing-list');
  list.innerHTML = '';
  if (!items.length) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';

  items.forEach(m => {
    const item = document.createElement('div');
    item.className = 'glass missing-item';
    item.innerHTML = `
      <div class="missing-head" onclick="toggleAcc(this.parentElement)">
        <div class="missing-icon">!</div>
        <span class="missing-text">${esc(m)}</span>
        <span class="missing-chevron">▼</span>
      </div>
      <div class="missing-body">
        <div class="missing-content">
          This clause is typically expected in a standard Bangalore rental agreement. Its absence may leave you unprotected. Consider requesting your landlord to add this before signing.
        </div>
      </div>
    `;
    list.appendChild(item);
  });
}

/* Tenant rights */
function renderRights(rights) {
  const sec  = document.getElementById('rights-sec');
  const grid = document.getElementById('rights-grid');
  grid.innerHTML = '';
  if (!rights.length) { sec.style.display = 'none'; return; }
  sec.style.display = 'block';

  const icons = ['⚖','🏠','🛡','📋','💰','🔑','📞','🏗','⏰','📜','🧾','🏢'];
  rights.forEach((r, i) => {
    const card = document.createElement('div');
    card.className = 'glass right-card';
    card.innerHTML = `
      <div class="right-icon">${icons[i % icons.length]}</div>
      <div class="right-text">${esc(r)}</div>
    `;
    grid.appendChild(card);
  });
}

/* Raw fallback */
function renderRaw(raw) {
  document.getElementById('raw-card').style.display = 'block';
  document.getElementById('raw-text').textContent = raw;
  ['flags-sec','clauses-sec','missing-sec','rights-sec','key-terms-sec'].forEach(id =>
    document.getElementById(id).style.display = 'none'
  );
  document.getElementById('ring-num').textContent = '—';
  const pill = document.getElementById('sev-pill');
  pill.textContent = 'Parse Error';
  pill.style.background = 'rgba(124,58,237,0.12)';
  pill.style.color = 'var(--primary-light)';
  pill.style.border = '1px solid rgba(124,58,237,0.25)';

  const vp = document.getElementById('verdict-pill');
  vp.className = 'verdict-pill verdict-caution';
  document.getElementById('v-icon').textContent = '📜';
  document.getElementById('v-text').textContent = 'Raw Response';
  document.getElementById('summary-txt').textContent =
    'The AI response couldn\'t be parsed into structured data. See the raw output below.';
}

/* ═══════════════════════════════════════
   3D TILT
   ═══════════════════════════════════════ */
function init3D() {
  document.querySelectorAll('.flag-card, .score-card, .verdict-card').forEach(card => {
    card.addEventListener('mousemove', (e) => {
      const r = card.getBoundingClientRect();
      const rx = ((e.clientY - r.top - r.height/2) / (r.height/2)) * -8;
      const ry = ((e.clientX - r.left - r.width/2)  / (r.width/2))  *  8;
      card.style.transform = `perspective(1000px) rotateX(${rx}deg) rotateY(${ry}deg) scale3d(1.02,1.02,1.02)`;
    });
    card.addEventListener('mouseleave', () => {
      card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) scale3d(1,1,1)';
    });
  });
}

/* ═══════════════════════════════════════
   ACCORDION
   ═══════════════════════════════════════ */
function toggleAcc(item) {
  const open = item.classList.contains('open');
  item.parentElement.querySelectorAll('.open').forEach(el => el.classList.remove('open'));
  if (!open) item.classList.add('open');
}

/* ═══════════════════════════════════════
   CLEAR HISTORY
   ═══════════════════════════════════════ */
function clearHistory() {
  localStorage.removeItem('lr_history');
  document.getElementById('nav-history-btn').style.display = 'none';
  toast('History cleared.', 'ok');
}

/* ═══════════════════════════════════════
   HISTORY
   ═══════════════════════════════════════ */
function getHistory() {
  try { return JSON.parse(localStorage.getItem('lr_history') || '[]'); }
  catch { return []; }
}

function saveToHistory(data) {
  const h = getHistory();
  h.unshift({
    id: Date.now(),
    date: new Date().toLocaleString(),
    score: data.riskScore,
    verdict: data.overallVerdict,
    summary: data.summary,
    fileName: currentFile ? currentFile.name : 'Pasted text',
    data
  });
  if (h.length > 20) h.length = 20;
  localStorage.setItem('lr_history', JSON.stringify(h));
  document.getElementById('nav-history-btn').style.display = 'flex';
}

function showHistoryView() {
  const h = getHistory();
  if (!h.length) { toast('No analysis history yet.', 'info'); return; }

  analysisResult = null;
  document.getElementById('hero').style.display = 'none';

  const res = document.getElementById('results');
  res.classList.add('on');

  const container = res.querySelector('.container');
  container.innerHTML = `
    <div class="results-head reveal vis">
      <h2 class="grad">Analysis History</h2>
      <p>${h.length} previous ${h.length === 1 ? 'analysis' : 'analyses'}</p>
    </div>
    <div class="history-section reveal vis">
      <div class="history-list" id="hist-list"></div>
    </div>
    <div class="again-section reveal vis">
      <button class="btn-cta" onclick="resetApp()"><span>✚</span> New Analysis</button>
    </div>
  `;

  const list = document.getElementById('hist-list');
  h.forEach(item => {
    const el = document.createElement('div');
    el.className = 'glass history-item';

    let scoreBg, scoreCol;
    if (item.score <= 40) { scoreBg = 'var(--risk-green-bg)'; scoreCol = 'var(--risk-green)'; }
    else if (item.score <= 70) { scoreBg = 'var(--risk-amber-bg)'; scoreCol = 'var(--risk-amber)'; }
    else { scoreBg = 'var(--risk-red-bg)'; scoreCol = 'var(--risk-red)'; }

    let verdictCls = 'verdict-safe';
    if (item.verdict === 'Sign with caution') verdictCls = 'verdict-caution';
    else if (item.verdict === 'Do not sign') verdictCls = 'verdict-danger';

    el.innerHTML = `
      <div class="history-score" style="background:${scoreBg};color:${scoreCol};">${item.score}</div>
      <div class="history-info">
        <div class="history-name">${esc(item.fileName)}</div>
        <div class="history-date">${esc(item.date)}</div>
      </div>
      <span class="history-verdict ${verdictCls}" style="font-size:0.7rem;">${esc(item.verdict)}</span>
      <button class="history-del" onclick="event.stopPropagation();deleteHistoryItem(${item.id})" title="Delete">🗑</button>
    `;

    el.addEventListener('click', () => loadHistoryItem(item));
    list.appendChild(el);
  });

  document.getElementById('nav-new-btn').style.display = 'flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function loadHistoryItem(item) {
  resetResultsHTML();
  analysisResult = item.data;
  renderResults(item.data);

  document.getElementById('hero').style.display = 'none';
  document.getElementById('results').classList.add('on');
  document.getElementById('nav-new-btn').style.display = 'flex';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  setTimeout(reobserve, 120);
}

function deleteHistoryItem(id) {
  let h = getHistory().filter(i => i.id !== id);
  localStorage.setItem('lr_history', JSON.stringify(h));
  showHistoryView();
  toast('Analysis deleted.', 'ok');
}

/* ═══════════════════════════════════════
   LOADER
   ═══════════════════════════════════════ */
function showLoader(on) {
  const o = document.getElementById('loader');
  if (on) {
    o.classList.add('on');
    ['s1','s2','s3','s4'].forEach(id => {
      const el = document.getElementById(id);
      el.className = 'step';
      el.querySelector('.step-dot').textContent = id.replace('s','');
    });
    setStep('s1', 'active');
  } else {
    o.classList.remove('on');
  }
}

function setStep(id, state) {
  const el = document.getElementById(id);
  el.className = 'step ' + state;
  if (state === 'done') el.querySelector('.step-dot').textContent = '✓';
}

/* ═══════════════════════════════════════
   COPY / SHARE
   ═══════════════════════════════════════ */
function copyReport() {
  if (!analysisResult) { toast('No analysis to copy.', 'err'); return; }
  const r = analysisResult;
  let t = '🏠 LEASEREADER ANALYSIS REPORT\n═══════════════════════════════\n\n';
  t += '📊 Risk Score: ' + r.riskScore + '/100\n';
  t += '⚖ Verdict: ' + r.overallVerdict + '\n\n';
  t += '📝 Summary:\n' + r.summary + '\n\n';

  if (r.redFlags?.length) {
    t += '🚩 Red Flags:\n';
    r.redFlags.forEach(f => t += '  • [' + f.severity.toUpperCase() + '] ' + f.title + ': ' + f.detail + '\n');
    t += '\n';
  }
  if (r.missingClauses?.length) {
    t += '📋 Missing Clauses:\n';
    r.missingClauses.forEach(c => t += '  • ' + c + '\n');
    t += '\n';
  }
  if (r.tenantRights?.length) {
    t += '⚖ Tenant Rights:\n';
    r.tenantRights.forEach(r => t += '  • ' + r + '\n');
    t += '\n';
  }
  t += '⚠ Not legal advice. For reference only.\nGenerated by LeaseReader';

  navigator.clipboard.writeText(t).then(
    () => toast('Report copied!', 'ok'),
    () => toast('Copy failed.', 'err')
  );
}

function shareReport() {
  if (navigator.share && analysisResult) {
    navigator.share({
      title: 'LeaseReader Analysis',
      text: 'Risk: ' + analysisResult.riskScore + '/100 | ' + analysisResult.overallVerdict + ' | ' + analysisResult.summary
    }).catch(() => copyReport());
  } else {
    copyReport();
  }
}

/* ═══════════════════════════════════════
   RESET
   ═══════════════════════════════════════ */
function resetApp() {
  extractedText = '';
  currentFile = null;
  analysisResult = null;

  resetResultsHTML();

  document.getElementById('results').classList.remove('on');
  document.getElementById('hero').style.display = '';
  document.getElementById('nav-new-btn').style.display = 'none';
  document.getElementById('file-bar').classList.remove('show');
  document.getElementById('file-input').value = '';
  document.getElementById('paste-area').value = '';
  document.getElementById('ring-fill').setAttribute('stroke-dasharray', '0 534');

  document.querySelectorAll('.reveal.vis').forEach(el => el.classList.remove('vis'));

  if (getHistory().length > 0) {
    document.getElementById('nav-history-btn').style.display = 'flex';
  }

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* Restore the results section inner HTML to original template */
function resetResultsHTML() {
  const res = document.getElementById('results');
  const container = res.querySelector('.container');
  container.innerHTML = `
    <div class="results-head reveal">
      <h2 class="grad">Analysis Report</h2>
      <p>Here's what we found in your rental agreement</p>
    </div>
    <div class="top-row reveal d1">
      <div class="glass score-card" id="score-card">
        <div class="ring-wrap">
          <svg class="ring-svg" viewBox="0 0 200 200">
            <circle class="ring-bg" cx="100" cy="100" r="85"></circle>
            <circle class="ring-fill" id="ring-fill" cx="100" cy="100" r="85" stroke-dasharray="0 534" stroke="var(--risk-green)"></circle>
          </svg>
          <div class="ring-center">
            <div class="ring-num" id="ring-num">0</div>
            <div class="ring-label">Risk Score</div>
          </div>
        </div>
        <span class="severity-pill" id="sev-pill">Calculating...</span>
      </div>
      <div class="glass verdict-card" id="verdict-card">
        <div class="verdict-pill" id="verdict-pill">
          <span id="v-icon">⏳</span>
          <span id="v-text">Analysing...</span>
        </div>
        <div class="summary-txt" id="summary-txt">Loading summary...</div>
        <div class="action-bar">
          <button class="btn-action" onclick="copyReport()">📋 Copy Summary</button>
          <button class="btn-action" onclick="shareReport()">🔗 Share Report</button>
          <button class="btn-action" onclick="window.print()">🖨 Print</button>
        </div>
      </div>
    </div>
    <div class="key-terms reveal d2" id="key-terms-sec">
      <h3 class="sec-title">
        <span class="sec-icon" style="background:rgba(124,58,237,0.1);color:var(--primary);">📊</span>
        <span class="grad">Key Terms At a Glance</span>
      </h3>
      <div class="terms-grid" id="terms-grid"></div>
    </div>
    <div class="flags-section reveal d2" id="flags-sec">
      <h3 class="sec-title">
        <span class="sec-icon" style="background:var(--risk-red-bg);color:var(--risk-red);">🚩</span>
        <span class="grad-warm">Red Flags</span>
      </h3>
      <div class="flags-grid" id="flags-grid"></div>
    </div>
    <div class="clauses-section reveal d2" id="clauses-sec">
      <h3 class="sec-title">
        <span class="sec-icon" style="background:rgba(6,182,212,0.1);color:var(--secondary);">📑</span>
        <span class="grad">Clause-by-Clause Breakdown</span>
      </h3>
      <div class="clauses-list" id="clauses-list"></div>
    </div>
    <div class="missing-section reveal d2" id="missing-sec">
      <h3 class="sec-title">
        <span class="sec-icon" style="background:var(--risk-amber-bg);color:var(--risk-amber);">📝</span>
        <span class="grad">Missing Clauses</span>
      </h3>
      <div class="missing-list" id="missing-list"></div>
    </div>
    <div class="rights-section reveal d3" id="rights-sec">
      <h3 class="sec-title">
        <span class="sec-icon" style="background:rgba(6,182,212,0.1);color:var(--secondary);">⚖</span>
        <span class="grad-fresh">Your Tenant Rights</span>
      </h3>
      <div class="rights-grid" id="rights-grid"></div>
    </div>
    <div class="glass raw-card" id="raw-card" style="display:none;">
      <h3 class="sec-title">
        <span class="sec-icon" style="background:rgba(124,58,237,0.1);color:var(--primary);">📜</span>
        <span class="grad">Raw AI Response</span>
      </h3>
      <p style="color:var(--text-dim);font-size:0.85rem;margin-bottom:14px;">We couldn't parse the structured response. Here's the raw output:</p>
      <pre id="raw-text"></pre>
    </div>
    <div class="again-section reveal">
      <button class="btn-cta" onclick="resetApp()"><span>🔄</span> Analyse Another Agreement</button>
    </div>
  `;
}

/* ═══════════════════════════════════════
   TOAST
   ═══════════════════════════════════════ */
function toast(msg, type = 'info') {
  const c = document.getElementById('toasts');
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  const icons = { err: '❌', ok: '✅', info: 'ℹ️' };
  t.innerHTML = `<span>${icons[type] || 'ℹ️'}</span><span>${esc(msg)}</span>`;
  c.appendChild(t);
  setTimeout(() => {
    t.classList.add('out');
    setTimeout(() => t.remove(), 300);
  }, 4200);
}

/* ═══════════════════════════════════════
   UTILS
   ═══════════════════════════════════════ */
function esc(s) {
  const d = document.createElement('div');
  d.textContent = s;
  return d.innerHTML;
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

/* ═══════════════════════════════════════
   VOICE WALKTHROUGH SYSTEM
   ═══════════════════════════════════════ */
let voiceSynthesis = window.speechSynthesis;
let availableVoices = [];
let isSpeaking = false;
let currentUtterance = null;
let voiceSettings = { speed: 0.92, lang: 'en-IN', voiceURI: '' };
let currentHighlightTarget = null;
let wordCount = 0;
let currentWordIndex = 0;

function initVoiceSystem() {
  if (!('speechSynthesis' in window)) return;
  
  // Load saved settings
  try {
    const saved = JSON.parse(localStorage.getItem('lr_voice_prefs'));
    if (saved) voiceSettings = { ...voiceSettings, ...saved };
  } catch (e) {}

  document.getElementById('voiceSpeed').value = voiceSettings.speed;
  document.getElementById('speedVal').textContent = voiceSettings.speed;
  document.getElementById('voiceLang').value = voiceSettings.lang;
  
  updateVoiceLangUI();

  // Load voices
  availableVoices = voiceSynthesis.getVoices();
  if (availableVoices.length > 0) populateVoiceList();
  voiceSynthesis.onvoiceschanged = () => {
    availableVoices = voiceSynthesis.getVoices();
    populateVoiceList();
  };
}

function updateVoiceLangUI() {
  const lang = document.getElementById('voiceLang').value;
  const note = document.getElementById('voiceNote');
  if (lang === 'kn-IN' || lang === 'hi-IN') {
    note.style.display = 'block';
  } else {
    note.style.display = 'none';
  }
}

function populateVoiceList() {
  const select = document.getElementById('voiceSelect');
  const lang = document.getElementById('voiceLang').value;
  select.innerHTML = '';
  
  let filtered = availableVoices.filter(v => v.lang.startsWith(lang.split('-')[0]));
  if (filtered.length === 0) filtered = availableVoices; // fallback

  filtered.forEach(v => {
    const opt = document.createElement('option');
    opt.value = v.voiceURI;
    opt.textContent = `${v.name} (${v.lang})`;
    select.appendChild(opt);
  });

  if (voiceSettings.voiceURI && filtered.some(v => v.voiceURI === voiceSettings.voiceURI)) {
    select.value = voiceSettings.voiceURI;
  } else if (filtered.length > 0) {
    select.value = filtered[0].voiceURI;
    voiceSettings.voiceURI = filtered[0].voiceURI;
  }
}

function updateVoiceSpeed() {
  const val = parseFloat(document.getElementById('voiceSpeed').value);
  document.getElementById('speedVal').textContent = val;
  voiceSettings.speed = val;
  saveVoiceSettings();
}

function updateVoiceLang() {
  voiceSettings.lang = document.getElementById('voiceLang').value;
  updateVoiceLangUI();
  populateVoiceList();
  voiceSettings.voiceURI = document.getElementById('voiceSelect').value;
  saveVoiceSettings();
}

function updateVoiceSelection() {
  voiceSettings.voiceURI = document.getElementById('voiceSelect').value;
  saveVoiceSettings();
}

function saveVoiceSettings() {
  localStorage.setItem('lr_voice_prefs', JSON.stringify(voiceSettings));
}

function toggleVoiceSettings() {
  const panel = document.getElementById('voiceSettings');
  panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
}

function toggleVoiceWalkthrough() {
  if (!('speechSynthesis' in window)) {
    toast('Voice not supported on this browser', 'err');
    return;
  }
  
  if (isSpeaking) {
    stopVoiceWalkthrough();
  } else {
    startVoiceWalkthrough();
  }
}

function stopVoiceWalkthrough() {
  voiceSynthesis.cancel();
  isSpeaking = false;
  
  const btn = document.getElementById('voiceBtn');
  btn.classList.remove('speaking');
  btn.innerHTML = '🔊 Listen to analysis';
  
  document.getElementById('voiceProgress').style.width = '0%';
  document.getElementById('voiceProgress').style.opacity = '1';
  
  clearVoiceHighlight();
}

function clearVoiceHighlight() {
  if (currentHighlightTarget) {
    currentHighlightTarget.classList.remove('voice-highlight');
    currentHighlightTarget = null;
  }
}

function setVoiceHighlight(elementId) {
  clearVoiceHighlight();
  const el = document.getElementById(elementId);
  if (el) {
    el.classList.add('voice-highlight');
    currentHighlightTarget = el;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function buildVoiceScript() {
  if (!analysisResult) return [];
  
  const parts = [];
  
  // a. "LeaseReader analysis complete."
  parts.push({ text: "LeaseReader analysis complete.", target: "score-card" });
  
  // b. Risk score
  parts.push({ text: `Your rental agreement has a risk score of ${analysisResult.riskScore} out of 100.`, target: "score-card" });
  
  // c. Verdict
  parts.push({ text: `Verdict: ${analysisResult.overallVerdict}.`, target: "verdict-card" });
  
  // d. Summary
  if (analysisResult.summary) {
    // split into sentences for better pacing
    const sentences = analysisResult.summary.split(/(?<=[.?!])\s+/);
    // read up to 2 sentences
    const sumText = sentences.slice(0, 2).join(' ');
    parts.push({ text: sumText, target: "summary-txt" });
  }
  
  // e. Red flags
  if (analysisResult.redFlags && analysisResult.redFlags.length > 0) {
    parts.push({ text: `We found ${analysisResult.redFlags.length} red flags. Here are the main ones:`, target: "flags-sec" });
    analysisResult.redFlags.forEach((flag, i) => {
      parts.push({ text: `${flag.title}. ${flag.detail}`, target: `flag-item-${i}` });
    });
  }
  
  // f. Missing clauses
  if (analysisResult.missingClauses && analysisResult.missingClauses.length > 0) {
    parts.push({ text: "The following clauses are missing from your agreement:", target: "missing-sec" });
    const missingText = analysisResult.missingClauses.map(m => typeof m === 'string' ? m : (m.clause || m.title)).join(". ");
    parts.push({ text: missingText, target: "missing-list" });
  }
  
  // g. Closing
  parts.push({ text: "Review the full report on screen for details. This is not legal advice. Always consult a qualified lawyer before signing.", target: "results" });
  
  return parts;
}

async function startVoiceWalkthrough() {
  if (!analysisResult) return;
  
  const scriptParts = buildVoiceScript();
  if (scriptParts.length === 0) return;
  
  isSpeaking = true;
  const btn = document.getElementById('voiceBtn');
  btn.classList.add('speaking');
  
  const targetLang = voiceSettings.lang === 'kn-IN' ? 'Kannada' : 
                     (voiceSettings.lang === 'hi-IN' ? 'Hindi' : null);

  if (targetLang) {
    btn.innerHTML = '⏳ Translating...';
    try {
      const textsToTranslate = scriptParts.map(p => p.text);
      const userKey = localStorage.getItem('lr_api_key') || '';
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: textsToTranslate, targetLang, userKey })
      });
      
      if (!isSpeaking) return;
      
      if (res.ok) {
        const data = await res.json();
        if (data.translatedTexts && data.translatedTexts.length === scriptParts.length) {
          data.translatedTexts.forEach((t, i) => scriptParts[i].text = t);
        }
      } else {
        toast('Translation failed, reading in English', 'err');
      }
    } catch(e) {
      console.error('Translation failed', e);
      if (!isSpeaking) return;
      toast('Translation failed, reading in English', 'err');
    }
  }

  if (!isSpeaking) return;
  btn.innerHTML = '⏹ Stop listening';
  
  const prog = document.getElementById('voiceProgress');
  prog.style.width = '0%';
  prog.style.opacity = '1';
  
  const fullText = scriptParts.map(p => p.text).join(' ');
  wordCount = fullText.split(/\s+/).length;
  currentWordIndex = 0;
  
  let partIndex = 0;
  
  function speakNextPart() {
    if (!isSpeaking) return;
    
    if (partIndex >= scriptParts.length) {
      // Done
      prog.style.width = '100%';
      setTimeout(() => {
        prog.style.opacity = '0';
        stopVoiceWalkthrough();
      }, 500);
      return;
    }
    
    const part = scriptParts[partIndex];
    setVoiceHighlight(part.target);
    
    currentUtterance = new SpeechSynthesisUtterance(part.text);
    currentUtterance.lang = voiceSettings.lang;
    currentUtterance.rate = voiceSettings.speed;
    currentUtterance.pitch = 1.05;
    
    const selectedVoice = availableVoices.find(v => v.voiceURI === voiceSettings.voiceURI);
    if (selectedVoice) currentUtterance.voice = selectedVoice;
    
    currentUtterance.onboundary = (e) => {
      if (e.name === 'word') {
        currentWordIndex++;
        let pct = (currentWordIndex / wordCount) * 100;
        if (pct > 100) pct = 100;
        prog.style.width = `${pct}%`;
      }
    };
    
    currentUtterance.onend = () => {
      partIndex++;
      speakNextPart();
    };
    
    currentUtterance.onerror = (e) => {
      if (e.error !== 'canceled') {
        console.error('Speech error:', e);
        toast('Voice playback error', 'err');
        stopVoiceWalkthrough();
      }
    };
    
    voiceSynthesis.speak(currentUtterance);
  }
  
  voiceSynthesis.cancel();
  setTimeout(speakNextPart, 50);
}
