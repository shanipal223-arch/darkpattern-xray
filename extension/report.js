(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DarkPatternReport = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const REGULATORY_MAP = {
    urgency: 'FTC Section 5 (Deceptive Urgency) · EU DSA Art. 25',
    scarcity: 'FTC Endorsement & Unsubstantiated Claims · EU UCPD Annex I',
    confirmshaming: 'EU DSA Art. 25 (Subverting Autonomy) · OECD Dark Commercial Patterns',
    preselected: 'EU Consumer Rights Directive Art. 22 · GDPR Art. 7 (No Pre-Ticked Boxes)',
    hidden_fees: 'FTC Junk Fees Rule · EU Price Indication Directive',
    misdirection: 'GDPR Art. 4(11) & Art. 7 · EU DSA Art. 25 (Asymmetric Choice)',
    roach_motel: 'FTC Click-to-Cancel Rule · California ARL / EU DSA Art. 25'
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function buildAuditPayload(report, context) {
    const ctx = context || {};
    const behavioralEvents = Array.isArray(ctx.behavioralEvents) ? ctx.behavioralEvents : [];
    const aiClauses = Array.isArray(ctx.aiClauses) ? ctx.aiClauses : [];

    return {
      tool: 'DarkPattern X-Ray',
      version: '2.0.0',
      generatedAt: new Date().toISOString(),
      target: {
        domain: ctx.domain || (typeof location !== 'undefined' ? location.hostname || 'local-demo' : 'unknown'),
        url: ctx.url || (typeof location !== 'undefined' ? location.href : '')
      },
      summary: {
        rawManipulationScore: report.score.rawScore,
        effectiveManipulationScore: report.score.effectiveScore,
        grade: report.score.grade.label,
        honestModeActive: !!report.honestMode,
        totalPatternsDetected: report.totalFindings,
        patternsNeutralized: report.neutralizedCount,
        behavioralAlertsCount: behavioralEvents.length
      },
      priceTransparency: report.priceSummary || null,
      findings: (report.findings || []).map((f) => ({
        id: f.id,
        category: f.category,
        categoryLabel: f.categoryLabel,
        severity: f.severity,
        title: f.title,
        explanation: f.explanation,
        evidence: f.evidence,
        neutralized: !!f.neutralized,
        regulatoryReference: REGULATORY_MAP[f.category] || 'EU DSA Art. 25 / FTC Section 5'
      })),
      behavioralAlerts: behavioralEvents.map((e) => ({
        type: e.type,
        severity: e.severity,
        title: e.title,
        detail: e.detail,
        timestamp: e.timestamp
      })),
      aiFinePrintAudit: aiClauses
    };
  }

  function generatePrintableHtml(payload) {
    const s = payload.summary;
    const scoreColor =
      s.rawManipulationScore >= 70 ? '#dc2626' : s.rawManipulationScore >= 35 ? '#d97706' : '#059669';

    const priceBlock = payload.priceTransparency
      ? `<section class="card price-card">
          <h2>True Price Transparency Audit</h2>
          <div class="price-grid">
            <div><span>Advertised Price</span><strong>$${payload.priceTransparency.advertised.toFixed(2)}</strong></div>
            <div><span>Mandatory Hidden Fees</span><strong>+$${payload.priceTransparency.hiddenFeesTotal.toFixed(2)}</strong></div>
            <div><span>Pre-Checked Add-Ons</span><strong>+$${payload.priceTransparency.addonsTotal.toFixed(2)}</strong></div>
            <div><span>Actual Checkout Total</span><strong style="color:#dc2626;">$${payload.priceTransparency.trueTotal.toFixed(2)} (+${payload.priceTransparency.markupPercent}%)</strong></div>
          </div>
        </section>`
      : '';

    const findingsRows = payload.findings.length
      ? payload.findings
          .map(
            (f) => `<tr>
            <td><strong>${escapeHtml(f.categoryLabel)}</strong><br/><span class="sev sev-${escapeHtml(f.severity)}">${escapeHtml(f.severity)}</span></td>
            <td><strong>${escapeHtml(f.title)}</strong><br/><span class="muted">${escapeHtml(f.explanation)}</span></td>
            <td><code>${escapeHtml(f.evidence)}</code></td>
            <td>${escapeHtml(f.regulatoryReference)}</td>
            <td>${f.neutralized ? '<span class="ok">✓ Neutralized</span>' : '<span class="warn">Active</span>'}</td>
          </tr>`
          )
          .join('')
      : `<tr><td colspan="5" style="text-align:center;color:#64748b;">No deceptive UI patterns detected on this page.</td></tr>`;

    const behavioralBlock = payload.behavioralAlerts.length
      ? `<section class="card">
          <h2>Tier-2 Behavioral Traps Detected</h2>
          <ul>${payload.behavioralAlerts
            .map((b) => `<li><strong>${escapeHtml(b.title)}</strong> (${escapeHtml(b.severity)}): ${escapeHtml(b.detail)}</li>`)
            .join('')}</ul>
        </section>`
      : '';

    const aiBlock = payload.aiFinePrintAudit.length
      ? `<section class="card">
          <h2>Tier-3 Fine-Print &amp; Clause Risk Audit</h2>
          <ul>${payload.aiFinePrintAudit
            .map((c) => `<li><strong>${escapeHtml(c.title)}</strong> [${escapeHtml(c.severity)}]: ${escapeHtml(c.summary)} — <em>"${escapeHtml(c.excerpt)}"</em></li>`)
            .join('')}</ul>
        </section>`
      : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>DarkPattern X-Ray Compliance Audit — ${escapeHtml(payload.target.domain)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #f8fafc; margin: 0; padding: 28px; }
    .sheet { max-width: 960px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 28px 32px; box-shadow: 0 10px 30px rgba(15,23,42,0.06); }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 12px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #0284c7; }
    h1 { margin: 4px 0; font-size: 24px; }
    .meta { font-size: 12.5px; color: #475569; }
    .score-pill { text-align: center; padding: 12px 18px; border-radius: 12px; border: 2px solid ${scoreColor}; }
    .score-pill .num { font-size: 30px; font-weight: 900; color: ${scoreColor}; line-height: 1; }
    .score-pill .lbl { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #475569; margin-top: 4px; }
    .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px; margin-bottom: 18px; }
    .card h2 { font-size: 15px; margin: 0 0 10px; }
    .price-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; }
    .price-grid div { background: #f8fafc; padding: 10px; border-radius: 8px; border: 1px solid #e2e8f0; }
    .price-grid span { display: block; font-size: 11px; color: #64748b; }
    .price-grid strong { font-size: 17px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: #334155; }
    .muted { color: #475569; font-size: 11.5px; }
    code { background: #f1f5f9; padding: 2px 5px; border-radius: 4px; font-size: 11px; word-break: break-word; display: inline-block; }
    .sev { display: inline-block; margin-top: 3px; font-size: 10px; font-weight: 800; text-transform: uppercase; padding: 1px 6px; border-radius: 999px; }
    .sev-high { background: #fee2e2; color: #b91c1c; }
    .sev-medium { background: #fef3c7; color: #b45309; }
    .sev-low { background: #e0f2fe; color: #0369a1; }
    .ok { color: #059669; font-weight: 700; }
    .warn { color: #dc2626; font-weight: 700; }
    .actions { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 14px; }
    .print-btn { background: #0f172a; color: #fff; border: none; padding: 9px 16px; border-radius: 8px; font-weight: 700; cursor: pointer; }
    @media print { .actions { display: none; } body { background: #fff; padding: 0; } .sheet { border: none; box-shadow: none; } }
  </style>
</head>
<body>
  <div class="actions">
    <button class="print-btn" onclick="window.print()">🖨️ Print / Save as PDF</button>
  </div>
  <div class="sheet">
    <div class="top">
      <div>
        <div class="brand">◈ DarkPattern X-Ray · Compliance Audit Report</div>
        <h1>${escapeHtml(payload.target.domain)}</h1>
        <div class="meta">URL: ${escapeHtml(payload.target.url)}<br/>Generated: ${escapeHtml(payload.generatedAt)} · Patterns Found: ${s.totalPatternsDetected} · Honest Mode Neutralized: ${s.patternsNeutralized}</div>
      </div>
      <div class="score-pill">
        <div class="num">${s.rawManipulationScore}/100</div>
        <div class="lbl">${escapeHtml(s.grade)}</div>
      </div>
    </div>

    ${priceBlock}

    <section class="card">
      <h2>Detected Deceptive UI Patterns &amp; Regulatory Mapping</h2>
      <table>
        <thead>
          <tr><th>Category</th><th>Finding</th><th>Evidence</th><th>Regulatory Reference</th><th>Status</th></tr>
        </thead>
        <tbody>${findingsRows}</tbody>
      </table>
    </section>

    ${behavioralBlock}
    ${aiBlock}
  </div>
</body>
</html>`;
  }

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 250);
  }

  function openPrintableReport(payload) {
    const html = generatePrintableHtml(payload);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      downloadFile(`darkpattern-audit-${payload.target.domain}.html`, html, 'text/html;charset=utf-8');
    }
  }

  function downloadJsonReport(payload) {
    const json = JSON.stringify(payload, null, 2);
    downloadFile(`darkpattern-audit-${payload.target.domain}.json`, json, 'application/json');
  }

  return {
    REGULATORY_MAP,
    buildAuditPayload,
    generatePrintableHtml,
    openPrintableReport,
    downloadJsonReport
  };
});
