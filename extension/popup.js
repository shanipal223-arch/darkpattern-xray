(function () {
  'use strict';

  const hostLabel = document.getElementById('hostLabel');
  const rescanBtn = document.getElementById('rescanBtn');
  const pauseBtn = document.getElementById('pauseBtn');
  const gaugeFill = document.getElementById('gaugeFill');
  const scoreValue = document.getElementById('scoreValue');
  const gradeLabel = document.getElementById('gradeLabel');
  const scoreMeta = document.getElementById('scoreMeta');
  const xrayToggle = document.getElementById('xrayToggle');
  const honestToggle = document.getElementById('honestToggle');
  const priceAlert = document.getElementById('priceAlert');
  const behavioralBox = document.getElementById('behavioralBox');
  const aiBox = document.getElementById('aiBox');
  const findingCount = document.getElementById('findingCount');
  const findingsList = document.getElementById('findingsList');
  const aiAuditBtn = document.getElementById('aiAuditBtn');
  const exportHtmlBtn = document.getElementById('exportHtmlBtn');
  const exportJsonBtn = document.getElementById('exportJsonBtn');

  const CIRCUMFERENCE = 2 * Math.PI * 40;
  let activeTabId = null;
  let lastResponse = null;
  let lastAiClauses = [];

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderResponse(res) {
    if (!res || !res.report) return;
    lastResponse = res;
    const report = res.report;
    const paused = !!res.paused;

    pauseBtn.classList.toggle('paused', paused);
    pauseBtn.textContent = paused ? '▶' : '⏸';
    pauseBtn.title = paused ? 'Resume on this site' : 'Pause on this site';

    if (paused) {
      gaugeFill.style.strokeDashoffset = CIRCUMFERENCE.toFixed(1);
      gaugeFill.style.stroke = '#64748b';
      scoreValue.textContent = '--';
      gradeLabel.textContent = 'Paused';
      gradeLabel.style.color = '#94a3b8';
      gradeLabel.style.background = 'rgba(148,163,184,0.16)';
      scoreMeta.textContent = 'DarkPattern X-Ray is paused on this domain. Click ▶ to resume.';
      xrayToggle.checked = false;
      honestToggle.checked = false;
      priceAlert.classList.add('hidden');
      behavioralBox.classList.add('hidden');
      findingsList.innerHTML = `<div class="empty-state">⏸ Protection paused on this site.</div>`;
      findingCount.textContent = '0';
      return;
    }

    const { effectiveScore, rawScore, grade } = report.score;
    const offset = CIRCUMFERENCE * (1 - effectiveScore / 100);
    gaugeFill.style.strokeDashoffset = offset.toFixed(1);
    gaugeFill.style.stroke = grade.color;

    scoreValue.textContent = effectiveScore;
    gradeLabel.textContent = grade.label;
    gradeLabel.style.color = grade.color;
    gradeLabel.style.background = `${grade.color}22`;

    if (report.honestMode && rawScore > 0) {
      scoreMeta.textContent = `Neutralized ${report.neutralizedCount} of ${report.totalFindings} tactics (was ${rawScore}/100).`;
    } else if (report.totalFindings > 0) {
      scoreMeta.textContent = `Found ${report.totalFindings} manipulative pattern${report.totalFindings === 1 ? '' : 's'} on this page.`;
    } else {
      scoreMeta.textContent = 'No dark patterns detected on this page.';
    }

    xrayToggle.checked = !!report.xrayEnabled;
    honestToggle.checked = !!report.honestMode;
    findingCount.textContent = report.totalFindings;

    if (report.priceSummary) {
      const ps = report.priceSummary;
      priceAlert.classList.remove('hidden');
      priceAlert.innerHTML =
        `<strong>True Price Alert:</strong> Advertised <strong>$${ps.advertised.toFixed(2)}</strong> → ` +
        `Actual <strong>$${ps.trueTotal.toFixed(2)}</strong> (+${ps.markupPercent}% from hidden fees & pre-checked add-ons).`;
    } else {
      priceAlert.classList.add('hidden');
    }

    const events = res.behavioralEvents || [];
    if (events.length > 0) {
      behavioralBox.classList.remove('hidden');
      behavioralBox.innerHTML =
        `<strong>🚨 Tier-2 Behavioral Traps (${events.length})</strong><ul>` +
        events.map((e) => `<li><strong>${escapeHtml(e.title)}:</strong> ${escapeHtml(e.detail)}</li>`).join('') +
        `</ul>`;
    } else {
      behavioralBox.classList.add('hidden');
    }

    findingsList.innerHTML = '';
    if (report.findings.length === 0) {
      findingsList.innerHTML = `<div class="empty-state">✨ Clean UI! No deceptive patterns detected on this tab.</div>`;
      return;
    }

    for (const f of report.findings) {
      const btn = document.createElement('button');
      btn.className = 'finding-item';
      btn.style.setProperty('--cat-color', f.color);
      btn.innerHTML =
        `<div class="finding-top">` +
        `<span class="finding-title">${escapeHtml(f.title)}</span>` +
        `<span class="finding-tag ${f.neutralized ? 'neutralized' : ''}">${f.neutralized ? '✓ Fixed' : escapeHtml(f.shortLabel)}</span>` +
        `</div>` +
        `<p class="finding-desc">${escapeHtml(f.explanation)}</p>`;
      btn.addEventListener('click', () => {
        sendTabMessage({ type: 'DPX_FOCUS_FINDING', findingId: f.id });
      });
      findingsList.appendChild(btn);
    }
  }

  function sendTabMessage(payload, cb) {
    if (activeTabId === null) return;
    chrome.tabs.sendMessage(activeTabId, payload, (response) => {
      if (chrome.runtime.lastError || !response || !response.ok) {
        scoreMeta.textContent = 'Open a standard webpage (or localhost:8080/demo/) and reload to scan.';
        findingsList.innerHTML = `<div class="empty-state">Chrome restricts extensions on internal browser pages. Try an e-commerce site or the included demo page!</div>`;
        return;
      }
      if (cb) cb(response);
      else renderResponse(response);
    });
  }

  function saveDomainPref(patch) {
    if (!lastResponse || !lastResponse.domain) return;
    chrome.runtime.sendMessage({ type: 'DPX_SET_DOMAIN_PREFS', domain: lastResponse.domain, patch });
  }

  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    const tab = tabs && tabs[0];
    if (!tab) return;
    activeTabId = tab.id;
    try {
      const u = new URL(tab.url || '');
      hostLabel.textContent = u.hostname || u.protocol.replace(':', '') + ' page';
    } catch (_) {
      hostLabel.textContent = 'Active tab';
    }
    sendTabMessage({ type: 'DPX_GET_REPORT' });
  });

  rescanBtn.addEventListener('click', () => {
    saveDomainPref({ paused: false });
    sendTabMessage({ type: 'DPX_SCAN', enableXray: true });
  });

  pauseBtn.addEventListener('click', () => {
    const nextPaused = !(lastResponse && lastResponse.paused);
    saveDomainPref({ paused: nextPaused });
    sendTabMessage({ type: 'DPX_SET_PAUSED', paused: nextPaused });
  });

  xrayToggle.addEventListener('change', () => {
    saveDomainPref({ xrayDefault: xrayToggle.checked });
    sendTabMessage({ type: 'DPX_TOGGLE_XRAY', enabled: xrayToggle.checked });
  });

  honestToggle.addEventListener('change', () => {
    saveDomainPref({ autoHonest: honestToggle.checked });
    sendTabMessage({ type: 'DPX_TOGGLE_HONEST', enabled: honestToggle.checked });
  });

  aiAuditBtn.addEventListener('click', () => {
    aiBox.classList.remove('hidden');
    aiBox.innerHTML = `<strong>🤖 Analyzing fine print…</strong>`;
    sendTabMessage({ type: 'DPX_EXTRACT_FINEPRINT' }, (extracted) => {
      chrome.runtime.sendMessage(
        { type: 'DPX_API_ANALYZE_FINEPRINT', domain: extracted.domain, text: extracted.text },
        (res) => {
          if (chrome.runtime.lastError || !res || !res.ok || !res.data) {
            aiBox.innerHTML = `<strong>⚠️ Local Backend Offline</strong><br/>Start <code>node backend/server.js</code> to enable Tier-3 AI Fine-Print Analysis.`;
            return;
          }
          const clauses = res.data.clauses || [];
          lastAiClauses = clauses;
          if (clauses.length === 0) {
            aiBox.innerHTML = `<strong>🤖 AI Fine-Print Audit (${escapeHtml(res.data.engine)})</strong><br/>No sneaky legal or auto-renewal traps found in page fine print.`;
            return;
          }
          aiBox.innerHTML =
            `<strong>🤖 AI Fine-Print Traps (${clauses.length} · ${escapeHtml(res.data.engine)})</strong><ul>` +
            clauses.map((c) => `<li><strong>${escapeHtml(c.title)}:</strong> ${escapeHtml(c.summary)}</li>`).join('') +
            `</ul>`;
        }
      );
    });
  });

  function getPayload() {
    if (!lastResponse || !lastResponse.report) return null;
    return window.DarkPatternReport.buildAuditPayload(lastResponse.report, {
      domain: lastResponse.domain,
      url: lastResponse.url,
      behavioralEvents: lastResponse.behavioralEvents || [],
      aiClauses: lastAiClauses
    });
  }

  exportHtmlBtn.addEventListener('click', () => {
    const payload = getPayload();
    if (payload) window.DarkPatternReport.openPrintableReport(payload);
  });

  exportJsonBtn.addEventListener('click', () => {
    const payload = getPayload();
    if (payload) window.DarkPatternReport.downloadJsonReport(payload);
  });
})();
