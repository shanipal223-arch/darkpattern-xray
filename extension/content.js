(function () {
  'use strict';

  if (window.__dpxContentInitialized) return;
  window.__dpxContentInitialized = true;
  document.documentElement.dataset.dpxExtension = 'active';

  const { XRayEngine } = window.DarkPatternXRay;
  const { BehavioralObserver } = window.DarkPatternObserver;

  const engine = new XRayEngine(document.body);
  let hasScanned = false;
  let isPaused = false;
  let dismissedModals = [];
  const domain = location.hostname || 'local-file';

  const observer = new BehavioralObserver({
    root: document.body,
    onEvent: (evt) => {
      if (evt.type === 'nag_modal' && engine.honestMode && evt.element) {
        dismissModalReversibly(evt.element);
      }
      pushBadge();
    },
    onDomChange: () => {
      if (isPaused) return;
      engine.scan();
      pushBadge();
    }
  });

  function dismissModalReversibly(el) {
    if (!el || dismissedModals.some((m) => m.el === el)) return;
    const prevDisplay = el.style.display;
    el.style.setProperty('display', 'none', 'important');
    dismissedModals.push({ el, prevDisplay });
  }

  function restoreDismissedModals() {
    for (const item of dismissedModals) {
      try {
        item.el.style.display = item.prevDisplay || '';
      } catch (_) {}
    }
    dismissedModals = [];
  }

  function triggerScanBeam() {
    const beam = document.createElement('div');
    beam.className = 'dpx-scan-beam';
    beam.setAttribute('data-dpx-ignore', 'true');
    document.body.appendChild(beam);
    setTimeout(() => beam.remove(), 950);
  }

  function pushBadge() {
    if (typeof chrome === 'undefined' || !chrome.runtime || !chrome.runtime.sendMessage) return;
    const report = engine.getReport();
    const score = Math.min(100, report.score.effectiveScore + (engine.honestMode ? 0 : observer.getEvents().length * 10));
    chrome.runtime.sendMessage({
      type: 'DPX_UPDATE_BADGE',
      score,
      paused: isPaused
    }, () => void chrome.runtime.lastError);
  }

  function buildFullResponse() {
    return {
      ok: true,
      paused: isPaused,
      domain,
      url: location.href,
      report: engine.getReport(),
      behavioralEvents: observer.getEvents().map((e) => ({
        id: e.id,
        type: e.type,
        severity: e.severity,
        title: e.title,
        detail: e.detail,
        timestamp: e.timestamp
      }))
    };
  }

  function extractFinePrintText() {
    const snippets = [];
    const legalRe = /(auto-?renew|cancel|refund|arbitration|mandatory|surcharge|fee|billing|terms|privacy|partners|third[- ]party|subscription|days\s+prior|automatically\s+charged)/i;
    const nodes = document.body.querySelectorAll('p, li, small, footer, [class*="terms" i], [class*="fine" i], [class*="legal" i]');
    for (const el of nodes) {
      if (el.closest('[data-dpx-ignore="true"]')) continue;
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
      if (text.length >= 25 && text.length <= 1200 && legalRe.test(text)) {
        snippets.push(text);
      }
      if (snippets.join('\n').length > 3500) break;
    }
    return snippets.join('\n\n');
  }

  function ensureScanned() {
    if (!hasScanned && !isPaused) {
      engine.scan();
      hasScanned = true;
      pushBadge();
    }
  }

  // Initialize from saved per-domain preferences
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
    chrome.runtime.sendMessage({ type: 'DPX_GET_DOMAIN_PREFS', domain }, (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        ensureScanned();
        observer.start();
        return;
      }
      const prefs = res.prefs || {};
      isPaused = !!prefs.paused;
      if (isPaused) {
        pushBadge();
        return;
      }
      engine.scan();
      hasScanned = true;
      if (prefs.xrayDefault) engine.setXRayEnabled(true);
      if (prefs.autoHonest) engine.setHonestMode(true);
      observer.start();
      pushBadge();
    });

    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.type) return;

      if (msg.type === 'DPX_GET_REPORT') {
        ensureScanned();
        sendResponse(buildFullResponse());
        return true;
      }

      if (msg.type === 'DPX_SCAN') {
        if (isPaused) {
          isPaused = false;
          observer.start();
        }
        triggerScanBeam();
        engine.scan();
        hasScanned = true;
        if (msg.enableXray !== false) engine.setXRayEnabled(true);
        pushBadge();
        sendResponse(buildFullResponse());
        return true;
      }

      if (msg.type === 'DPX_TOGGLE_XRAY') {
        if (isPaused) {
          sendResponse(buildFullResponse());
          return true;
        }
        ensureScanned();
        engine.setXRayEnabled(!!msg.enabled);
        pushBadge();
        sendResponse(buildFullResponse());
        return true;
      }

      if (msg.type === 'DPX_TOGGLE_HONEST') {
        if (isPaused) {
          sendResponse(buildFullResponse());
          return true;
        }
        ensureScanned();
        engine.setHonestMode(!!msg.enabled);
        if (msg.enabled) {
          for (const evt of observer.getEvents()) {
            if (evt.type === 'nag_modal' && evt.element) dismissModalReversibly(evt.element);
          }
        } else {
          restoreDismissedModals();
        }
        pushBadge();
        sendResponse(buildFullResponse());
        return true;
      }

      if (msg.type === 'DPX_SET_PAUSED') {
        isPaused = !!msg.paused;
        if (isPaused) {
          observer.stop();
          restoreDismissedModals();
          engine.clearAllVisuals();
        } else {
          engine.scan();
          hasScanned = true;
          observer.start();
        }
        pushBadge();
        sendResponse(buildFullResponse());
        return true;
      }

      if (msg.type === 'DPX_FOCUS_FINDING') {
        ensureScanned();
        engine.focusFinding(msg.findingId);
        sendResponse(buildFullResponse());
        return true;
      }

      if (msg.type === 'DPX_EXTRACT_FINEPRINT') {
        sendResponse({ ok: true, domain, text: extractFinePrintText() });
        return true;
      }
    });
  }
})();
