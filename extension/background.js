'use strict';

const BACKEND_BASE = 'http://localhost:8080';

function getBadgeColor(score, paused) {
  if (paused) return '#64748b';
  if (score >= 70) return '#e11d48';
  if (score >= 35) return '#d97706';
  if (score > 0) return '#eab308';
  return '#059669';
}

function updateTabBadge(tabId, score, paused) {
  if (typeof tabId !== 'number') return;
  const text = paused ? 'OFF' : String(Math.max(0, Math.min(100, Math.round(score || 0))));
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: getBadgeColor(score, paused) }).catch(() => {});
}

async function getDomainPrefs(domain) {
  const key = 'prefs:' + (domain || 'default');
  const res = await chrome.storage.local.get(key);
  return Object.assign({ autoHonest: false, xrayDefault: false, paused: false }, res[key] || {});
}

async function setDomainPrefs(domain, patch) {
  const key = 'prefs:' + (domain || 'default');
  const current = await getDomainPrefs(domain);
  const next = Object.assign({}, current, patch || {});
  await chrome.storage.local.set({ [key]: next });
  return next;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'DPX_UPDATE_BADGE') {
    const tabId = typeof msg.tabId === 'number' ? msg.tabId : sender.tab && sender.tab.id;
    updateTabBadge(tabId, msg.score, msg.paused);
    sendResponse({ ok: true });
    return true;
  }

  if (msg.type === 'DPX_GET_DOMAIN_PREFS') {
    getDomainPrefs(msg.domain).then((prefs) => sendResponse({ ok: true, prefs }));
    return true;
  }

  if (msg.type === 'DPX_SET_DOMAIN_PREFS') {
    setDomainPrefs(msg.domain, msg.patch).then((prefs) => sendResponse({ ok: true, prefs }));
    return true;
  }

  if (msg.type === 'DPX_API_ANALYZE_FINEPRINT') {
    fetch(`${BACKEND_BASE}/api/analyze-fineprint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: msg.text || '', domain: msg.domain || '' })
    })
      .then((r) => r.json())
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'DPX_API_SUBMIT_REGISTRY') {
    fetch(`${BACKEND_BASE}/api/registry/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(msg.payload || {})
    })
      .then((r) => r.json())
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});
