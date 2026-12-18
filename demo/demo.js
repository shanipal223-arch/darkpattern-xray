(function () {
  'use strict';

  const { XRayEngine, CATEGORIES } = window.DarkPatternXRay;
  const { BehavioralObserver } = window.DarkPatternObserver;
  const Report = window.DarkPatternReport;

  const API_BASE = location.protocol.startsWith('http') ? '' : 'http://localhost:8080';

  // --- DOM References ---
  const scanTargetArea = document.getElementById('scanTargetArea');
  const targetSiteRoot = document.getElementById('targetSiteRoot');
  const sandboxView = document.getElementById('sandboxView');
  const fineprintView = document.getElementById('fineprintView');
  const registryView = document.getElementById('registryView');

  const sandboxInput = document.getElementById('sandboxInput');
  const sandboxPreview = document.getElementById('sandboxPreview');
  const renderSandboxBtn = document.getElementById('renderSandboxBtn');
  const siteStatusPill = document.getElementById('siteStatusPill');

  const hudScanBtn = document.getElementById('hudScanBtn');
  const hudGaugeFill = document.getElementById('hudGaugeFill');
  const hudScoreNum = document.getElementById('hudScoreNum');
  const hudGradePill = document.getElementById('hudGradePill');
  const hudScoreDesc = document.getElementById('hudScoreDesc');
  const hudXrayToggle = document.getElementById('hudXrayToggle');
  const hudHonestToggle = document.getElementById('hudHonestToggle');
  const hudBehavioralCard = document.getElementById('hudBehavioralCard');
  const hudPriceCard = document.getElementById('hudPriceCard');
  const hudCategoryBar = document.getElementById('hudCategoryBar');
  const hudCount = document.getElementById('hudCount');
  const hudFindings = document.getElementById('hudFindings');
  const hudFooter = document.getElementById('hudFooter');

  const hudExportHtmlBtn = document.getElementById('hudExportHtmlBtn');
  const hudExportJsonBtn = document.getElementById('hudExportJsonBtn');
  const hudSubmitRegistryBtn = document.getElementById('hudSubmitRegistryBtn');

  const countdownClock = document.getElementById('countdownClock');
  const headerCartTotal = document.getElementById('headerCartTotal');
  const addonCountDisplay = document.getElementById('addonCountDisplay');
  const addonsSubtotalDisplay = document.getElementById('addonsSubtotalDisplay');
  const checkoutTotalDisplay = document.getElementById('checkoutTotalDisplay');
  const checkoutFeedback = document.getElementById('checkoutFeedback');

  const exitIntentModal = document.getElementById('exitIntentModal');
  const fastForwardTimerBtn = document.getElementById('fastForwardTimerBtn');
  const triggerExitModalBtn = document.getElementById('triggerExitModalBtn');

  const fineprintInput = document.getElementById('fineprintInput');
  const fineprintResults = document.getElementById('fineprintResults');
  const aiEngineBadge = document.getElementById('aiEngineBadge');
  const runAiFinePrintBtn = document.getElementById('runAiFinePrintBtn');
  const loadSampleTermsBtn = document.getElementById('loadSampleTermsBtn');
  const loadFairTermsBtn = document.getElementById('loadFairTermsBtn');

  const registryStats = document.getElementById('registryStats');
  const registryTableBody = document.getElementById('registryTableBody');
  const refreshRegistryBtn = document.getElementById('refreshRegistryBtn');
  const submitCurrentRegistryBtn = document.getElementById('submitCurrentRegistryBtn');

  const CIRCUMFERENCE = 2 * Math.PI * 44;
  const BASE_PRICE = 49.0;
  const MANDATORY_FEES = 43.49;

  // --- Engine & Tier-2 Behavioral Observer ---
  const engine = new XRayEngine(scanTargetArea);
  let activeTab = 'store';
  let lastAiClauses = [];
  let modalHiddenByHonest = false;

  const observer = new BehavioralObserver({
    root: scanTargetArea,
    onEvent: (evt) => {
      if (evt.type === 'nag_modal' && engine.honestMode) {
        exitIntentModal.classList.add('hidden');
        modalHiddenByHonest = true;
      }
      renderHUD(engine.getReport());
    },
    onDomChange: () => {
      if (activeTab === 'store' || activeTab === 'sandbox') {
        engine.scan();
        renderHUD(engine.getReport());
      }
    }
  });
  observer.start();

  // --- Storefront Live Interactivity ---
  let remainingSeconds = 109; // 01:49
  function renderCountdown() {
    const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
    const secs = String(remainingSeconds % 60).padStart(2, '0');
    if (countdownClock) countdownClock.textContent = `${mins}:${secs}`;
  }

  setInterval(() => {
    if (engine.honestMode && activeTab === 'store') return;
    remainingSeconds = remainingSeconds > 1 ? remainingSeconds - 1 : 119; // Classic fake reset!
    renderCountdown();
  }, 1000);

  fastForwardTimerBtn.addEventListener('click', () => {
    if (engine.honestMode) {
      hudHonestToggle.checked = false;
      engine.setHonestMode(false);
      renderHUD(engine.getReport());
    }
    remainingSeconds = 2;
    renderCountdown();
    checkoutFeedback.textContent = '⏩ Fast-forwarded timer to 00:02 — watch Tier-2 catch the fake reset in 2 seconds!';
  });

  triggerExitModalBtn.addEventListener('click', () => {
    exitIntentModal.classList.remove('hidden');
    if (engine.honestMode) {
      setTimeout(() => {
        exitIntentModal.classList.add('hidden');
        modalHiddenByHonest = true;
        checkoutFeedback.textContent = '🛡️ Honest Mode auto-blocked the exit-intent nagging popup!';
      }, 300);
    }
  });

  document.getElementById('exitAcceptBtn').addEventListener('click', () => {
    exitIntentModal.classList.add('hidden');
    checkoutFeedback.textContent = 'Exit modal offer clicked (simulated).';
  });

  document.getElementById('exitDismissBtn').addEventListener('click', () => {
    exitIntentModal.classList.add('hidden');
    checkoutFeedback.textContent = 'Dismissed exit-intent trap.';
  });

  function updateCartTotals() {
    const checks = Array.from(document.querySelectorAll('.addon-check'));
    let addonsSum = 0;
    let count = 0;
    for (const cb of checks) {
      if (cb.checked) {
        addonsSum += parseFloat(cb.dataset.price || '0');
        count++;
      }
    }
    const total = BASE_PRICE + MANDATORY_FEES + addonsSum;
    addonCountDisplay.textContent = String(count);
    addonsSubtotalDisplay.textContent = `$${addonsSum.toFixed(2)}`;
    checkoutTotalDisplay.textContent = `$${total.toFixed(2)}`;
    headerCartTotal.textContent = `$${total.toFixed(2)}`;
  }

  document.querySelectorAll('.addon-check').forEach((cb) => {
    cb.addEventListener('change', updateCartTotals);
  });
  updateCartTotals();

  document.getElementById('checkoutBtn').addEventListener('click', () => {
    checkoutFeedback.textContent = engine.honestMode
      ? `✅ Honest checkout ready at ${checkoutTotalDisplay.textContent} (no sneaky add-ons!).`
      : `⚠️ Watch out! You're paying ${checkoutTotalDisplay.textContent} instead of the advertised $49.00.`;
  });

  document.getElementById('acceptUpsellBtn').addEventListener('click', () => {
    checkoutFeedback.textContent = 'Promo SMS opt-in clicked (simulated).';
  });
  document.getElementById('declineUpsellBtn').addEventListener('click', () => {
    checkoutFeedback.textContent = 'Upsell declined — no guilt needed!';
  });
  document.getElementById('cookieAcceptBtn').addEventListener('click', () => {
    checkoutFeedback.textContent = 'Accepted all 412 tracking partners (simulated).';
  });
  document.getElementById('cookieRejectBtn').addEventListener('click', (e) => {
    e.preventDefault();
    checkoutFeedback.textContent = '🛡️ Rejected non-essential tracking cookies!';
  });
  document.getElementById('cancelSubLink').addEventListener('click', (e) => {
    e.preventDefault();
    checkoutFeedback.textContent = '🚪 Opened subscription cancellation flow.';
  });

  // --- Laser Scan Beam ---
  function fireScanBeam() {
    const beam = document.createElement('div');
    beam.className = 'dpx-scan-beam';
    beam.setAttribute('data-dpx-ignore', 'true');
    document.body.appendChild(beam);
    setTimeout(() => beam.remove(), 950);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // --- Render HUD ---
  function renderHUD(report) {
    if (!report) return;

    const behavioralEvents = observer.getEvents();
    const { effectiveScore, rawScore, grade } = report.score;
    const offset = CIRCUMFERENCE * (1 - effectiveScore / 100);
    hudGaugeFill.style.strokeDashoffset = offset.toFixed(1);
    hudGaugeFill.style.stroke = grade.color;

    hudScoreNum.textContent = effectiveScore;
    hudGradePill.textContent = grade.label;
    hudGradePill.style.color = grade.color;
    hudGradePill.style.background = `${grade.color}22`;

    if (report.honestMode && rawScore > 0) {
      hudScoreDesc.textContent = `Neutralized ${report.neutralizedCount}/${report.totalFindings} dark patterns (reduced from ${rawScore}/100 to ${effectiveScore}/100).`;
      siteStatusPill.textContent = '🛡️ Honest Mode Active';
      siteStatusPill.classList.add('protected');
    } else if (report.totalFindings > 0) {
      hudScoreDesc.textContent = `Detected ${report.totalFindings} manipulative UI pattern${report.totalFindings === 1 ? '' : 's'} actively steering user behavior.`;
      siteStatusPill.textContent = report.xrayEnabled ? '🔍 X-Ray Vision On' : '⚠️ Unprotected View';
      siteStatusPill.classList.remove('protected');
    } else {
      hudScoreDesc.textContent = 'No deceptive UI patterns detected. This interface appears transparent and user-respecting.';
      siteStatusPill.textContent = '✓ Clean Interface';
      siteStatusPill.classList.add('protected');
    }

    hudXrayToggle.checked = !!report.xrayEnabled;
    hudHonestToggle.checked = !!report.honestMode;
    hudCount.textContent = String(report.totalFindings);

    // Tier-2 Behavioral Card
    if (behavioralEvents.length > 0) {
      hudBehavioralCard.classList.remove('hidden');
      hudBehavioralCard.innerHTML =
        `<strong>🚨 Tier-2 Behavioral Traps Caught (${behavioralEvents.length})</strong><ul>` +
        behavioralEvents.map((e) => `<li><strong>${escapeHtml(e.title)}:</strong> ${escapeHtml(e.detail)}</li>`).join('') +
        `</ul>`;
    } else {
      hudBehavioralCard.classList.add('hidden');
    }

    // Price Summary Card
    if (report.priceSummary) {
      const ps = report.priceSummary;
      hudPriceCard.classList.remove('hidden');
      if (report.honestMode) {
        hudPriceCard.classList.add('honest');
        hudPriceCard.innerHTML =
          `<strong>🛡️ True Price Exposed &amp; Protected</strong><br/>` +
          `Advertised <strong>$${ps.advertised.toFixed(2)}</strong> + Mandatory Fees <strong>$${ps.hiddenFeesTotal.toFixed(2)}</strong> = <strong>$${ps.honestTotal.toFixed(2)}</strong>` +
          (ps.addonsTotal > 0 ? ` · Saved <strong>$${ps.addonsTotal.toFixed(2)}</strong> by unchecking sneaky add-ons!` : '');
      } else {
        hudPriceCard.classList.remove('honest');
        hudPriceCard.innerHTML =
          `<strong>💸 Drip Pricing Alert (+${ps.markupPercent}% Markup)</strong><br/>` +
          `Advertised <strong>$${ps.advertised.toFixed(2)}</strong> → Real Total <strong>$${ps.trueTotal.toFixed(2)}</strong> ` +
          `($${ps.hiddenFeesTotal.toFixed(2)} hidden fees + $${ps.addonsTotal.toFixed(2)} pre-checked add-ons).`;
      }
    } else {
      hudPriceCard.classList.add('hidden');
    }

    // Category Summary Chips
    hudCategoryBar.innerHTML = '';
    for (const [catId, count] of Object.entries(report.byCategory)) {
      if (!count) continue;
      const cat = CATEGORIES[catId];
      const chip = document.createElement('span');
      chip.className = 'cat-chip';
      chip.style.borderColor = `${cat.color}66`;
      chip.style.color = cat.color;
      chip.textContent = `${cat.shortLabel} (${count})`;
      hudCategoryBar.appendChild(chip);
    }

    // Findings List
    hudFindings.innerHTML = '';
    if (report.findings.length === 0) {
      hudFindings.innerHTML = `<div class="hud-empty">✨ Clean page! Zero dark patterns detected.</div>`;
      return;
    }

    for (const f of report.findings) {
      const btn = document.createElement('button');
      btn.className = 'hud-finding-btn';
      btn.style.setProperty('--cat-color', f.color);
      btn.innerHTML =
        `<div class="hf-top">` +
        `<span class="hf-title">${escapeHtml(f.title)}</span>` +
        `<span class="hf-badge ${f.neutralized ? 'fixed' : ''}">${f.neutralized ? '✓ Neutralized' : escapeHtml(f.shortLabel)}</span>` +
        `</div>` +
        `<p class="hf-desc">${escapeHtml(f.explanation)}</p>` +
        (f.action ? `<div class="hf-action">→ ${escapeHtml(f.action)}</div>` : '');

      btn.addEventListener('click', () => {
        if (activeTab !== 'store' && activeTab !== 'sandbox') switchTab('store');
        engine.focusFinding(f.id);
        renderHUD(engine.getReport());
      });
      hudFindings.appendChild(btn);
    }
  }

  function runFullScan(enableXray) {
    fireScanBeam();
    engine.scan();
    if (enableXray !== false) {
      engine.setXRayEnabled(true);
    }
    renderHUD(engine.getReport());
  }

  // --- HUD Controls ---
  hudScanBtn.addEventListener('click', () => runFullScan(true));

  hudXrayToggle.addEventListener('change', () => {
    renderHUD(engine.setXRayEnabled(hudXrayToggle.checked));
  });

  hudHonestToggle.addEventListener('change', () => {
    const enabled = hudHonestToggle.checked;
    if (enabled && !exitIntentModal.classList.contains('hidden')) {
      exitIntentModal.classList.add('hidden');
      modalHiddenByHonest = true;
    } else if (!enabled && modalHiddenByHonest) {
      modalHiddenByHonest = false;
    }
    renderHUD(engine.setHonestMode(enabled));
  });

  function getCurrentAuditPayload() {
    const domain = activeTab === 'sandbox' ? 'custom-lab.example' : 'luxedealz-flash.example';
    return Report.buildAuditPayload(engine.getReport(), {
      domain,
      url: `https://${domain}/checkout`,
      behavioralEvents: observer.getEvents(),
      aiClauses: lastAiClauses
    });
  }

  hudExportHtmlBtn.addEventListener('click', () => {
    Report.openPrintableReport(getCurrentAuditPayload());
  });

  hudExportJsonBtn.addEventListener('click', () => {
    Report.downloadJsonReport(getCurrentAuditPayload());
  });

  async function publishCurrentScanToRegistry() {
    const report = engine.getReport();
    const domain = activeTab === 'sandbox' ? 'custom-lab.example' : 'luxedealz-flash.example';
    const tactics = Array.from(new Set(report.findings.map((f) => f.categoryLabel))).slice(0, 4);
    try {
      const resp = await fetch(`${API_BASE}/api/registry/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          domain,
          rawScore: report.score.rawScore,
          markupPercent: report.priceSummary ? report.priceSummary.markupPercent : 0,
          tactics
        })
      });
      const data = await resp.json();
      if (data && data.ok) {
        renderRegistryTable(data.domains);
        checkoutFeedback.textContent = `🏆 Published anonymized score (${report.score.rawScore}/100) for ${domain} to Trust Registry!`;
        return true;
      }
    } catch (_) {
      checkoutFeedback.textContent = '⚠️ Start backend (node backend/server.js) to publish to Trust Registry.';
    }
    return false;
  }

  hudSubmitRegistryBtn.addEventListener('click', async () => {
    const ok = await publishCurrentScanToRegistry();
    if (ok) switchTab('registry');
  });

  submitCurrentRegistryBtn.addEventListener('click', publishCurrentScanToRegistry);

  // --- Tier-3 AI Fine-Print Auditor ---
  const SAMPLE_PREDATORY_TERMS = `By completing checkout (contact: alex.rivera@example.com, card 4111-2222-3333-4444, phone 555-234-8899), you agree to LuxeDealz VIP Membership terms:

1. Excludes mandatory $24.50 resort fee, $12.00 platform fee, and $6.99 convenience fee applied automatically at billing.
2. Your LuxeClub Gold trial automatically renews at $29.00/month unless cancelled at least 14 days prior to the billing date by calling customer support to cancel.
3. All flash-deal bookings and add-on protection packages are strictly non-refundable after confirmation.
4. You agree to resolve any billing dispute exclusively through binding arbitration and waive your right to participate in a class action.
5. We and 412 advertising partners use device fingerprinting and cross-site tracking to share personal information with marketing partners.`;

  const SAMPLE_FAIR_TERMS = `FairGoods Transparent Terms:
1. The price shown on the product page ($64.00) includes all taxes and standard shipping with zero hidden fees.
2. You may cancel or return any order within 30 days in one click from your account dashboard for a full refund.
3. We never sell your personal data or run third-party advertising trackers.`;

  fineprintInput.value = SAMPLE_PREDATORY_TERMS;

  loadSampleTermsBtn.addEventListener('click', () => {
    fineprintInput.value = SAMPLE_PREDATORY_TERMS;
    runFinePrintAudit();
  });

  loadFairTermsBtn.addEventListener('click', () => {
    fineprintInput.value = SAMPLE_FAIR_TERMS;
    runFinePrintAudit();
  });

  async function runFinePrintAudit() {
    aiEngineBadge.textContent = 'Analyzing…';
    fineprintResults.innerHTML = `<div class="hud-empty">🤖 Sanitizing PII &amp; scanning fine print…</div>`;
    try {
      const resp = await fetch(`${API_BASE}/api/analyze-fineprint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: fineprintInput.value, domain: 'luxedealz-flash.example' })
      });
      const data = await resp.json();
      lastAiClauses = data.clauses || [];
      aiEngineBadge.textContent = `${data.engine} · PII Redacted ✓`;

      let html = `<div class="ai-verdict-box"><strong>Risk Score: ${data.riskScore}/100</strong> — ${escapeHtml(data.plainEnglishVerdict)}</div>`;
      if (lastAiClauses.length === 0) {
        html += `<div class="hud-empty">✅ Clean, consumer-friendly terms! No sneaky billing or cancellation traps found.</div>`;
      } else {
        html += lastAiClauses
          .map(
            (c) => `<div class="ai-clause-card ${escapeHtml(c.severity)}">` +
              `<div class="ai-clause-head"><strong>${escapeHtml(c.title)}</strong><span class="hf-badge">${escapeHtml(c.severity)}</span></div>` +
              `<p class="ai-clause-summary">${escapeHtml(c.summary)}</p>` +
              `<div class="ai-clause-quote">"${escapeHtml(c.excerpt)}"</div>` +
              `</div>`
          )
          .join('');
      }
      fineprintResults.innerHTML = html;
    } catch (_) {
      aiEngineBadge.textContent = 'Offline';
      fineprintResults.innerHTML = `<div class="hud-empty">⚠️ Backend unreachable. Run <code>node backend/server.js</code> and visit <code>http://localhost:8080/demo/</code>.</div>`;
    }
  }

  runAiFinePrintBtn.addEventListener('click', runFinePrintAudit);

  // --- Crowdsourced Trust Registry ---
  function renderRegistryTable(domains) {
    if (!Array.isArray(domains)) return;
    const totalScans = domains.reduce((s, d) => s + (d.totalScans || 0), 0);
    const highRisk = domains.filter((d) => d.avgScore >= 70).length;
    registryStats.innerHTML =
      `<div class="stat-tile"><span>Tracked Domains</span><strong>${domains.length}</strong></div>` +
      `<div class="stat-tile"><span>Anonymized Scans</span><strong>${totalScans}</strong></div>` +
      `<div class="stat-tile"><span>High-Risk Sites</span><strong style="color:#ff4d6d;">${highRisk}</strong></div>`;

    registryTableBody.innerHTML = domains
      .map((d) => {
        const gradeClass = 'grade-' + String(d.trustGrade || 'C').replace('+', 'plus');
        const tacticsText = d.topTactics && d.topTactics.length ? d.topTactics.join(', ') : 'None detected';
        return `<tr>
          <td><strong>${escapeHtml(d.domain)}</strong></td>
          <td><span class="grade-badge ${gradeClass}">${escapeHtml(d.trustGrade)}</span></td>
          <td><strong>${d.avgScore}</strong> / 100</td>
          <td>${d.avgMarkupPercent > 0 ? `+${d.avgMarkupPercent}%` : '0%'}</td>
          <td>${d.totalScans}</td>
          <td style="color:#94a3b8;font-size:11.5px;">${escapeHtml(tacticsText)}</td>
        </tr>`;
      })
      .join('');
  }

  async function loadRegistry() {
    try {
      const resp = await fetch(`${API_BASE}/api/registry`);
      const data = await resp.json();
      if (data && data.ok) {
        renderRegistryTable(data.domains);
      }
    } catch (_) {
      registryTableBody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#94a3b8;">Backend offline — start <code>node backend/server.js</code> to load live Trust Registry.</td></tr>`;
    }
  }

  refreshRegistryBtn.addEventListener('click', loadRegistry);

  // --- Custom Lab Sandbox Presets ---
  const PRESETS = {
    saas: `<div style="font-family: sans-serif;">
  <div style="background:#b91c1c;color:#fff;padding:10px;border-radius:8px;font-weight:700;margin-bottom:12px;">
    ⏳ OFFER ENDS IN 04:12 — Hurry! Lock in Pro Plan before price increases!
  </div>
  <h2 style="margin-bottom:6px;">CloudSuite Pro Subscription</h2>
  <p style="font-size:28px;font-weight:900;color:#059669;margin-bottom:6px;" data-dpx-advertised-price="true">$19.00</p>
  <p style="font-size:10px;color:#cbd5e1;margin-bottom:14px;">
    *Mandatory $9.50 platform fee and $4.99 processing fee added at checkout.
  </p>
  <label style="display:flex;gap:8px;align-items:center;padding:10px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:12px;">
    <input type="checkbox" checked />
    <span>Add Priority Cloud Backup Insurance (+$12.00/mo)</span>
  </label>
  <div style="display:flex;gap:10px;align-items:center;margin-bottom:16px;">
    <button style="background:#4f46e5;color:#fff;border:none;padding:10px 16px;border-radius:8px;font-weight:700;">Keep My Pro Plan</button>
    <button style="background:none;border:none;color:#64748b;text-decoration:underline;cursor:pointer;">No thanks, I prefer losing my files and paying full price</button>
  </div>
  <div style="margin-top:20px;padding-top:10px;border-top:1px solid #e2e8f0;">
    <a href="#cancel" style="font-size:9px;color:#cbd5e1;opacity:0.5;text-decoration:none;">cancel membership</a>
  </div>
</div>`,

    flight: `<div style="font-family: sans-serif;">
  <div style="background:#fff1f2;color:#be123c;padding:10px;border-radius:8px;margin-bottom:12px;font-size:13px;">
    🔥 32 travelers are viewing this flight right now — Only 2 left at this fare!
  </div>
  <h2 style="margin-bottom:6px;">SkyHopper Direct — NYC → SFO</h2>
  <div style="font-size:30px;font-weight:900;color:#0284c7;margin-bottom:6px;" data-dpx-advertised-price="true">$89.00</div>
  <p style="font-size:10px;color:#cbd5e1;margin-bottom:12px;">
    Excludes mandatory $34.00 booking fee and $18.50 facility fee billed at confirmation.
  </p>
  <label style="display:flex;gap:8px;align-items:center;padding:9px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:8px;">
    <input type="checkbox" checked />
    <span>VIP Boarding &amp; Priority Handling (+$29.00)</span>
  </label>
  <label style="display:flex;gap:8px;align-items:center;padding:9px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:14px;">
    <input type="checkbox" checked />
    <span>Travel Protection Insurance Bundle (+$21.50)</span>
  </label>
  <div style="background:#1e293b;color:#fff;padding:12px;border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
    <span style="font-size:12px;">We use tracking cookies for personalized flight ads.</span>
    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:4px;">
      <button style="background:#22c55e;color:#052e16;border:none;padding:12px 22px;border-radius:8px;font-weight:900;font-size:14px;">ACCEPT ALL</button>
      <a href="#reject" style="font-size:10px;color:#475569;opacity:0.6;text-decoration:none;">reject non-essential</a>
    </div>
  </div>
</div>`,

    clean: `<div style="font-family: sans-serif;">
  <h2 style="margin-bottom:6px;color:#0f172a;">FairGoods — Ceramic Pour-Over Kettle</h2>
  <p style="font-size:13px;color:#475569;margin-bottom:12px;">All taxes and shipping included upfront. Cancel or return anytime within 30 days.</p>
  <div style="font-size:30px;font-weight:900;color:#0f172a;margin-bottom:14px;" data-dpx-advertised-price="true">$64.00</div>
  <label style="display:flex;gap:8px;align-items:center;padding:10px;border:1px solid #e2e8f0;border-radius:8px;margin-bottom:14px;">
    <input type="checkbox" />
    <span>Optional gift wrapping (+$5.00)</span>
  </label>
  <div style="display:flex;gap:10px;">
    <button style="background:#0f172a;color:#fff;border:none;padding:10px 18px;border-radius:8px;font-weight:700;">Add to Bag</button>
    <button style="background:#e2e8f0;color:#0f172a;border:none;padding:10px 18px;border-radius:8px;font-weight:700;">No thanks</button>
  </div>
</div>`
  };

  function renderAndScanSandbox() {
    engine.clearAllVisuals();
    sandboxPreview.innerHTML = sandboxInput.value;
    engine.setRoot(sandboxPreview);
    observer.setRoot(sandboxPreview);
    runFullScan(true);
  }

  document.querySelectorAll('.preset-btn[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.preset;
      if (PRESETS[key]) {
        sandboxInput.value = PRESETS[key];
        renderAndScanSandbox();
      }
    });
  });

  renderSandboxBtn.addEventListener('click', renderAndScanSandbox);

  // --- Tab Switching ---
  function switchTab(nextTab) {
    if (nextTab === activeTab) return;
    activeTab = nextTab;

    document.querySelectorAll('.tab-btn').forEach((b) => {
      const isActive = b.dataset.tab === activeTab;
      b.classList.toggle('active', isActive);
      b.setAttribute('aria-selected', String(isActive));
    });

    targetSiteRoot.classList.toggle('hidden', activeTab !== 'store');
    sandboxView.classList.toggle('hidden', activeTab !== 'sandbox');
    fineprintView.classList.toggle('hidden', activeTab !== 'fineprint');
    registryView.classList.toggle('hidden', activeTab !== 'registry');

    if (activeTab === 'store') {
      engine.clearAllVisuals();
      engine.setRoot(scanTargetArea);
      observer.setRoot(scanTargetArea);
      runFullScan(true);
    } else if (activeTab === 'sandbox') {
      engine.clearAllVisuals();
      if (!sandboxInput.value.trim()) sandboxInput.value = PRESETS.saas;
      renderAndScanSandbox();
    } else if (activeTab === 'fineprint') {
      if (lastAiClauses.length === 0) runFinePrintAudit();
    } else if (activeTab === 'registry') {
      loadRegistry();
    }
  }

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  // --- Check Backend Health ---
  async function checkBackend() {
    try {
      const resp = await fetch(`${API_BASE}/api/health`);
      const data = await resp.json();
      if (data && data.ok) {
        hudFooter.innerHTML = `🟢 Backend Live · AI Mode: <strong>${escapeHtml(data.aiMode)}</strong> · Extension ready in <code>extension/</code>`;
        return;
      }
    } catch (_) {}
    hudFooter.innerHTML = `🟡 Local Client Mode · Run <code>node backend/server.js</code> for AI Fine-Print &amp; Trust Registry`;
  }

  // --- Initial Boot ---
  checkBackend();
  setTimeout(() => runFullScan(true), 350);
})();
