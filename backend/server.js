'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || '8080', 10);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(__dirname, 'data');
const REGISTRY_FILE = path.join(DATA_DIR, 'registry.json');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8'
};

// --- PII Sanitizer (Zero-PII before any AI analysis) ---

function sanitizePii(text) {
  return String(text || '')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[REDACTED_EMAIL]')
    .replace(/\b(?:\d[ -]*?){13,16}\b/g, '[REDACTED_CARD]')
    .replace(/\b(?:\+?\d{1,3}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[REDACTED_PHONE]');
}

// --- Tier-3 Fine-Print Analyzer (Gemini API + Smart Local Fallback) ---

function analyzeFinePrintLocal(sanitizedText) {
  const sentences = sanitizedText
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 18);

  const rules = [
    {
      id: 'auto_renew',
      title: 'Silent Auto-Renewal Trap',
      severity: 'high',
      regex: /(auto-?renew|automatically\s+(?:renews?|billed|charged)|recurring\s+(?:charge|billing|fee)|unless\s+(?:you\s+)?cancel)/i,
      summary: 'Automatically charges your payment method on a recurring cycle unless you remember to opt out.'
    },
    {
      id: 'cancel_window',
      title: 'Restrictive Cancellation Window',
      severity: 'high',
      regex: /(cancel(?:led|ed)?\s+(?:at\s+least\s+)?\d+\s+days?\s+(?:prior|before|in\s+advance)|written\s+notice|call\s+customer\s+support\s+to\s+cancel|phone\s+only\s+cancellation)/i,
      summary: 'Imposes artificial friction or advance-notice deadlines to make cancelling harder than signing up.'
    },
    {
      id: 'non_refundable',
      title: 'Strict Non-Refundable / No-Cancel Clause',
      severity: 'medium',
      regex: /(non-?refundable|all\s+sales\s+are\s+final|no\s+refunds?|forfeit\s+unused|cannot\s+be\s+cancelled\s+after)/i,
      summary: 'Blocks refunds even if fees or pre-checked add-ons were added unexpectedly.'
    },
    {
      id: 'hidden_surcharge',
      title: 'Hidden Mandatory Surcharges',
      severity: 'high',
      regex: /(mandatory\s+(?:\$|€|£|₹)?[\d.,]*\s*(?:resort|platform|service|booking|facility|convenience|processing)?\s*fee|excludes\s+mandatory|surcharge\s+applied\s+automatically)/i,
      summary: 'Adds unavoidable fees in fine print that are omitted from the headline advertised price.'
    },
    {
      id: 'forced_arbitration',
      title: 'Forced Arbitration / Class-Action Waiver',
      severity: 'medium',
      regex: /(binding\s+arbitration|waive\s+(?:your\s+)?right\s+to\s+(?:a\s+jury|participate\s+in\s+a\s+class\s+action)|class[- ]action\s+waiver)/i,
      summary: 'Limits your legal recourse in billing disputes by waiving jury trials or class actions.'
    },
    {
      id: 'data_sharing',
      title: 'Broad Third-Party Data Monetization',
      severity: 'medium',
      regex: /(\d+\s+(?:advertising\s+)?partners|device\s+fingerprinting|cross-?site\s+tracking|sell\s+(?:or\s+share\s+)?(?:your\s+)?personal\s+(?:data|information)|marketing\s+partners)/i,
      summary: 'Shares behavioral profiles or cross-site tracking data with numerous third-party advertisers.'
    }
  ];

  const clauses = [];
  const matchedIds = new Set();

  for (const sentence of sentences) {
    for (const rule of rules) {
      if (matchedIds.has(rule.id)) continue;
      if (rule.regex.test(sentence)) {
        matchedIds.add(rule.id);
        clauses.push({
          id: rule.id,
          title: rule.title,
          severity: rule.severity,
          summary: rule.summary,
          excerpt: sentence.slice(0, 190)
        });
      }
    }
  }

  const riskScore = Math.min(
    100,
    clauses.reduce((acc, c) => acc + (c.severity === 'high' ? 26 : 16), 0)
  );

  return {
    engine: 'local-nlp-clause-analyzer',
    riskScore,
    piiSanitized: true,
    plainEnglishVerdict:
      clauses.length === 0
        ? 'No major subscription, fee, or privacy traps detected in the supplied fine print.'
        : `Found ${clauses.length} consumer-risk clause${clauses.length === 1 ? '' : 's'} hidden in the fine print. Review cancellation & recurring billing terms before proceeding.`,
    clauses
  };
}

async function analyzeFinePrintWithGemini(sanitizedText) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const prompt = [
    'You are a consumer-protection UX & legal auditor for DarkPattern X-Ray.',
    'Analyze the following webpage fine print and extract deceptive or consumer-hostile clauses (auto-renewals, hidden mandatory fees, hard cancellation windows, non-refundable traps, forced arbitration, aggressive third-party tracking).',
    'Return ONLY valid JSON matching this schema:',
    '{"riskScore": 0-100, "plainEnglishVerdict": "1-2 sentence summary", "clauses": [{"id": "slug", "title": "short title", "severity": "high|medium|low", "summary": "plain english explanation", "excerpt": "short quote"}]}',
    '',
    'TEXT TO ANALYZE:',
    sanitizedText.slice(0, 5000)
  ].join('\n');

  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    })
  });

  if (!resp.ok) {
    throw new Error(`Gemini HTTP ${resp.status}`);
  }
  const data = await resp.json();
  const rawText = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
  if (!rawText) throw new Error('Empty Gemini response');

  const parsed = JSON.parse(rawText);
  return {
    engine: `gemini:${model}`,
    riskScore: Math.max(0, Math.min(100, Number(parsed.riskScore) || 0)),
    piiSanitized: true,
    plainEnglishVerdict: String(parsed.plainEnglishVerdict || ''),
    clauses: Array.isArray(parsed.clauses) ? parsed.clauses.slice(0, 8) : []
  };
}

// --- Crowdsourced Domain Trust Registry ---

const SEED_REGISTRY = [
  {
    domain: 'luxedealz-flash.example',
    avgScore: 95,
    totalScans: 42,
    avgMarkupPercent: 180,
    topTactics: ['Fake Urgency', 'Sneak into Basket', 'Hidden Fees', 'Confirmshaming'],
    lastUpdated: '2026-12-15T18:00:00.000Z'
  },
  {
    domain: 'skyhopper-air.example',
    avgScore: 84,
    totalScans: 31,
    avgMarkupPercent: 115,
    topTactics: ['Hidden Fees', 'Sneak into Basket', 'Fake Scarcity'],
    lastUpdated: '2026-12-15T17:15:00.000Z'
  },
  {
    domain: 'megastream-vip.example',
    avgScore: 76,
    totalScans: 19,
    avgMarkupPercent: 45,
    topTactics: ['Roach Motel', 'Confirmshaming', 'Auto-Renewal'],
    lastUpdated: '2026-12-15T16:40:00.000Z'
  },
  {
    domain: 'cloudsuite-pro.example',
    avgScore: 68,
    totalScans: 24,
    avgMarkupPercent: 62,
    topTactics: ['Fake Urgency', 'Roach Motel', 'Pre-Checked Add-On'],
    lastUpdated: '2026-12-15T15:20:00.000Z'
  },
  {
    domain: 'openbooks-org.example',
    avgScore: 8,
    totalScans: 18,
    avgMarkupPercent: 0,
    topTactics: [],
    lastUpdated: '2026-12-15T14:10:00.000Z'
  },
  {
    domain: 'fairgoods-store.example',
    avgScore: 0,
    totalScans: 27,
    avgMarkupPercent: 0,
    topTactics: [],
    lastUpdated: '2026-12-15T13:05:00.000Z'
  }
];

function computeTrustGrade(score) {
  if (score <= 10) return 'A+';
  if (score <= 25) return 'A';
  if (score <= 45) return 'B';
  if (score <= 65) return 'C';
  if (score <= 80) return 'D';
  return 'F';
}

function loadRegistry() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(REGISTRY_FILE)) {
      fs.writeFileSync(REGISTRY_FILE, JSON.stringify(SEED_REGISTRY, null, 2));
      return SEED_REGISTRY.slice();
    }
    const data = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
    return Array.isArray(data) ? data : SEED_REGISTRY.slice();
  } catch (_) {
    return SEED_REGISTRY.slice();
  }
}

function saveRegistry(entries) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(REGISTRY_FILE, JSON.stringify(entries, null, 2));
}

function enrichRegistryEntry(e) {
  return Object.assign({}, e, { trustGrade: computeTrustGrade(e.avgScore) });
}

function recordRegistryScan(payload) {
  const domain = String(payload.domain || 'unknown-site').toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 80) || 'unknown-site';
  const score = Math.max(0, Math.min(100, Number(payload.rawScore) || 0));
  const markup = Math.max(0, Math.min(999, Number(payload.markupPercent) || 0));
  const tactics = Array.isArray(payload.tactics) ? payload.tactics.map(String).slice(0, 5) : [];

  const entries = loadRegistry();
  const existing = entries.find((e) => e.domain === domain);

  if (existing) {
    const n = existing.totalScans;
    existing.avgScore = Math.round((existing.avgScore * n + score) / (n + 1));
    existing.avgMarkupPercent = Math.round((existing.avgMarkupPercent * n + markup) / (n + 1));
    existing.totalScans = n + 1;
    if (tactics.length) {
      const merged = Array.from(new Set(tactics.concat(existing.topTactics || [])));
      existing.topTactics = merged.slice(0, 4);
    }
    existing.lastUpdated = new Date().toISOString();
  } else {
    entries.push({
      domain,
      avgScore: score,
      totalScans: 1,
      avgMarkupPercent: markup,
      topTactics: tactics.slice(0, 4),
      lastUpdated: new Date().toISOString()
    });
  }

  saveRegistry(entries);
  return entries.map(enrichRegistryEntry);
}

// --- HTTP Helpers ---

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 250_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(reqPath, res) {
  if (reqPath === '/' || reqPath === '') {
    res.writeHead(302, { Location: '/demo/' });
    res.end();
    return;
  }

  let safeRel = decodeURIComponent(reqPath.split('?')[0]);
  if (safeRel.endsWith('/')) safeRel += 'index.html';

  const fullPath = path.resolve(ROOT_DIR, '.' + safeRel);
  if (!fullPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(fullPath, (err, stats) => {
    if (err || !stats.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

// --- Main Server ---

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  const urlPath = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && urlPath === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      service: 'DarkPattern X-Ray Backend',
      version: '2.0.0',
      aiMode: process.env.GEMINI_API_KEY ? 'gemini' : 'local-nlp-clause-analyzer'
    });
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/analyze-fineprint') {
    try {
      const body = await readJsonBody(req);
      const sanitized = sanitizePii(body.text || '');
      let result = null;
      if (process.env.GEMINI_API_KEY) {
        try {
          result = await analyzeFinePrintWithGemini(sanitized);
        } catch (err) {
          console.warn('[AI] Gemini call failed, falling back to local analyzer:', err.message);
        }
      }
      if (!result) {
        result = analyzeFinePrintLocal(sanitized);
      }
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  if (req.method === 'GET' && (urlPath === '/api/registry' || urlPath === '/api/leaderboard')) {
    const entries = loadRegistry().map(enrichRegistryEntry);
    const sorted = entries.sort((a, b) => b.avgScore - a.avgScore);
    sendJson(res, 200, {
      ok: true,
      totalDomains: sorted.length,
      totalScans: sorted.reduce((sum, e) => sum + e.totalScans, 0),
      domains: sorted
    });
    return;
  }

  if (req.method === 'POST' && urlPath === '/api/registry/report') {
    try {
      const body = await readJsonBody(req);
      const updated = recordRegistryScan(body).sort((a, b) => b.avgScore - a.avgScore);
      sendJson(res, 200, { ok: true, domains: updated });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  if (req.method === 'GET') {
    serveStatic(urlPath, res);
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Route not found' });
});

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`DarkPattern X-Ray full server running at http://localhost:${PORT}/demo/`);
    console.log(`AI Analyzer mode: ${process.env.GEMINI_API_KEY ? 'Gemini API' : 'Local NLP Clause Analyzer (set GEMINI_API_KEY to enable Gemini)'}`);
  });
}

module.exports = {
  server,
  sanitizePii,
  analyzeFinePrintLocal,
  recordRegistryScan,
  loadRegistry
};
