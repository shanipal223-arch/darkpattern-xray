# ◈ DarkPattern X-Ray (v2 — Full System)

**A real-time, 3-tier psychological manipulation shield and transparency platform for the web.**

DarkPattern X-Ray detects deceptive UI patterns ("dark patterns") across live webpages using **DOM/WCAG contrast heuristics (Tier 1)**, **behavioral mutation & timer-reset tracking (Tier 2)**, and **PII-sanitized AI fine-print auditing (Tier 3)**—then neutralizes them in one click with **Honest Mode** and exports FTC / EU DSA compliance audit reports.

---

## Full Architecture

```text
darkpattern-xray/
├── extension/              # Loadable Chrome Extension (Manifest V3)
│   ├── manifest.json       # MV3 permissions, background service worker, content scripts
│   ├── engine.js           # Tier-1 DOM, copy heuristics, WCAG contrast & reversible Honest Mode
│   ├── observer.js         # Tier-2 Behavioral detector (resetting timers & exit-intent nag modals)
│   ├── report.js           # Compliance Audit Report generator (Printable PDF/HTML & JSON)
│   ├── background.js       # Dynamic toolbar score badge, per-domain preferences & API relay
│   ├── content.js / .css   # Page bridge, X-Ray bounding boxes, laser beam & Honest Mode UI
│   ├── popup.html/.css/.js # Extension HUD with Pause, AI Fine-Print & Export controls
│   └── icons/              # 16, 48, 128 PNG icons
├── backend/                # Zero-dependency Node.js backend + static host
│   ├── server.js           # API Gateway: /api/analyze-fineprint, /api/registry, /api/health
│   └── data/registry.json  # Persisted Crowdsourced Domain Trust Registry
└── demo/                   # Flagship 4-Tab Interactive Demo Playground
    ├── index.html          # Live Target Site + Custom Lab + AI Fine-Print + Trust Registry
    ├── demo.css
    └── demo.js
```

---

## Quick Start (One Command)

Run the full backend + demo server (requires Node.js 18+ — zero `npm install` needed):

```bash
node backend/server.js
```

Then open **[http://localhost:8080/demo/](http://localhost:8080/demo/)**.

### Optional: Enable Live Gemini API for Tier-3 Fine-Print Auditing
By default, `/api/analyze-fineprint` runs a fast local NLP legal-clause analyzer (so it works 100% offline). To upgrade Tier-3 to live Gemini analysis:

```powershell
$env:GEMINI_API_KEY="your-key-here"
node backend/server.js
```

### Load as a Real Chrome Extension
1. Open `chrome://extensions` in Chrome or Edge.
2. Enable **Developer mode**.
3. Click **Load unpacked** and select `darkpattern-xray/extension`.
4. Browse any e-commerce/travel/SaaS site—watch the live **Manipulation Score badge** appear right on the Chrome toolbar icon!

---

## 90-Second Hackathon Stage Demo Flow
1. **Tier-1 Instant X-Ray:** Open `http://localhost:8080/demo/` — watch the laser scan flag 9 deceptive tactics on **LuxeDealz** (`100/100 Severe Manipulation`) and expose the `+180%` markup (`$49.00 → $137.46`).
2. **Tier-2 Proven Fake Timer & Exit-Intent Trap:** Click **⏩ Test Fake Reset** (sets timer to `00:02` → resets to `01:59` → Tier-2 catches it red-handed!), then click **🚪 Exit-Intent Trap**.
3. **One-Click Honest Mode:** Toggle **🛡️ Honest Mode** ON — fake timer freezes, exit modal vanishes, 3 pre-checked add-ons uncheck (checkout total drops `$137.46 → $92.49`), confirmshaming button rewrites itself, buried cookie/cancel links grow into high-contrast buttons, and Score drops `100 → 0`.
4. **Tier-3 AI Fine-Print Auditor:** Switch to **🤖 AI Fine-Print** — show automatic PII redaction + plain-English risk cards for silent auto-renewal, 14-day cancellation traps, and forced arbitration.
5. **Compliance Report & Trust Registry:** Click **📄 Audit Report** to open a printable FTC / EU DSA compliance report, then click **📤 Publish** to submit the anonymized scan to the **🏆 Trust Registry** leaderboard live.
