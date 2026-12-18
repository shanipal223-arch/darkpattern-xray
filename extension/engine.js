(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DarkPatternXRay = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const CATEGORIES = {
    urgency: {
      id: 'urgency',
      label: 'Fake Urgency',
      shortLabel: 'Urgency',
      severity: 'high',
      weight: 18,
      color: '#ff4d6d',
      description: 'Countdown timers or high-pressure deadlines designed to rush your decision.'
    },
    scarcity: {
      id: 'scarcity',
      label: 'Fake Scarcity & Social Proof',
      shortLabel: 'Scarcity',
      severity: 'medium',
      weight: 13,
      color: '#ff9f1c',
      description: 'Unverified low-stock warnings or live-viewer claims creating artificial FOMO.'
    },
    confirmshaming: {
      id: 'confirmshaming',
      label: 'Confirmshaming',
      shortLabel: 'Guilt-Trip',
      severity: 'high',
      weight: 16,
      color: '#c77dff',
      description: 'Manipulative opt-out wording engineered to make you feel foolish for declining.'
    },
    preselected: {
      id: 'preselected',
      label: 'Sneak into Basket',
      shortLabel: 'Pre-Checked',
      severity: 'high',
      weight: 18,
      color: '#ff595e',
      description: 'Pre-selected paid add-ons, subscriptions, or opt-ins silently added to your cart.'
    },
    hidden_fees: {
      id: 'hidden_fees',
      label: 'Drip Pricing / Hidden Fees',
      shortLabel: 'Hidden Fee',
      severity: 'high',
      weight: 17,
      color: '#fb5607',
      description: 'Mandatory fees or recurring charges buried in fine print away from the headline price.'
    },
    misdirection: {
      id: 'misdirection',
      label: 'Visual Misdirection',
      shortLabel: 'Misdirection',
      severity: 'medium',
      weight: 13,
      color: '#00bbf9',
      description: 'Deceptive button sizing or contrast that steers clicks toward tracking or upsells.'
    },
    roach_motel: {
      id: 'roach_motel',
      label: 'Roach Motel (Buried Exit)',
      shortLabel: 'Buried Exit',
      severity: 'medium',
      weight: 14,
      color: '#f15bb5',
      description: 'Cancellation or opt-out controls intentionally hidden with tiny text or low contrast.'
    }
  };

  // --- Color & Contrast Utilities ---

  function parseColor(str) {
    if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
    const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return {
      r: parseFloat(m[1]),
      g: parseFloat(m[2]),
      b: parseFloat(m[3]),
      a: m[4] !== undefined ? parseFloat(m[4]) : 1
    };
  }

  function relativeLuminance(rgb) {
    const channel = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(rgb.r) + 0.7152 * channel(rgb.g) + 0.0722 * channel(rgb.b);
  }

  function contrastRatio(c1, c2) {
    if (!c1 || !c2) return 21;
    const l1 = relativeLuminance(c1);
    const l2 = relativeLuminance(c2);
    const bright = Math.max(l1, l2);
    const dark = Math.min(l1, l2);
    return (bright + 0.05) / (dark + 0.05);
  }

  function getEffectiveBackground(el) {
    let curr = el;
    while (curr && curr.nodeType === 1) {
      const style = window.getComputedStyle(curr);
      const bg = parseColor(style.backgroundColor);
      if (bg && bg.a > 0.15) return bg;
      curr = curr.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }

  function getVisualMetrics(el) {
    const style = window.getComputedStyle(el);
    const fg = parseColor(style.color) || { r: 0, g: 0, b: 0, a: 1 };
    const bg = getEffectiveBackground(el);
    const fontSize = parseFloat(style.fontSize) || 14;
    const opacity = parseFloat(style.opacity);
    const ratio = contrastRatio(fg, bg);
    const rect = el.getBoundingClientRect();
    return {
      fontSize,
      opacity: isNaN(opacity) ? 1 : opacity,
      contrastRatio: Number(ratio.toFixed(2)),
      width: rect.width,
      height: rect.height,
      area: rect.width * rect.height
    };
  }

  function isIgnored(el) {
    if (!el || el.nodeType !== 1) return true;
    if (el.closest('[data-dpx-ignore="true"]')) return true;
    const tag = el.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'META' || tag === 'LINK' || tag === 'SVG' || tag === 'PATH') {
      return true;
    }
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return true;
    if (el.getAttribute('aria-hidden') === 'true' && !el.closest('[data-dpx-modal]')) return true;
    return false;
  }

  function cleanText(el) {
    return (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function parseCurrencyValues(text) {
    const matches = [];
    const regex = /([+$€£₹]?\s*(?:\$|€|£|₹)\s*\d+(?:,\d{3})*(?:\.\d{1,2})?)/g;
    let m;
    while ((m = regex.exec(text)) !== null) {
      const num = parseFloat(m[1].replace(/[^0-9.]/g, ''));
      if (!isNaN(num)) {
        matches.push({ raw: m[1].trim(), value: num });
      }
    }
    return matches;
  }

  // --- Core Detection Engine ---

  class XRayEngine {
    constructor(rootElement) {
      this.root = rootElement || document.body;
      this.findings = [];
      this.xrayEnabled = false;
      this.honestMode = false;
      this._idCounter = 0;
      this._neutralizedRecords = new Map();
      this._priceSummary = null;
    }

    setRoot(rootElement) {
      this.clearAllVisuals();
      this.root = rootElement || document.body;
    }

    scan() {
      const wasHonest = this.honestMode;
      const wasXray = this.xrayEnabled;

      if (wasHonest) {
        this._restoreHonestChanges();
      }
      this._clearOverlaysOnly();

      this.findings = [];
      this._idCounter = 0;

      const allElements = Array.from(this.root.querySelectorAll('*')).filter((el) => !isIgnored(el));

      this._detectUrgency(allElements);
      this._detectScarcity(allElements);
      this._detectConfirmshaming(allElements);
      this._detectPreselected(allElements);
      this._detectHiddenFees(allElements);
      this._detectMisdirection(allElements);
      this._detectRoachMotel(allElements);

      this.findings = this._deduplicateFindings(this.findings);
      this._priceSummary = this._computePriceSummary(allElements);

      if (wasXray) {
        this._applyXRayOverlays();
      }
      if (wasHonest) {
        this._applyHonestChanges();
      }

      return this.getReport();
    }

    _addFinding(categoryId, element, title, explanation, evidence, meta) {
      const cat = CATEGORIES[categoryId];
      if (!cat || !element) return;
      const id = 'dpx-' + (++this._idCounter);
      this.findings.push({
        id,
        category: categoryId,
        categoryLabel: cat.label,
        shortLabel: cat.shortLabel,
        severity: cat.severity,
        weight: cat.weight,
        color: cat.color,
        element,
        title,
        explanation,
        evidence: (evidence || '').slice(0, 140),
        meta: meta || {},
        neutralized: false
      });
    }

    _hasTighterMatch(el, predicate, skipInlineChildren) {
      const inlineTags = { STRONG: 1, B: 1, EM: 1, I: 1, SMALL: 1, MARK: 1, U: 1 };
      const children = Array.from(el.children).filter((c) => !isIgnored(c));
      return children.some((child) => {
        if (skipInlineChildren && inlineTags[child.tagName]) return false;
        return predicate(child);
      });
    }

    // 1. Fake Urgency / Countdown Timers
    _detectUrgency(elements) {
      const timerRe = /\b\d{1,2}\s*:\s*\d{2}(?:\s*:\s*\d{2})?\b/;
      const urgencyWordsRe = /(expires?|hurry|limited\s+time|offer\s+ends?|flash\s+(?:sale|deal)|ending\s+soon|price\s+(?:jumps?|increases?)|before\s+it'?s\s+gone|act\s+now|minutes?\s+left|seconds?\s+left|countdown)/i;

      const hasRichUrgency = (el) => {
        const text = cleanText(el);
        if (!text || text.length > 260) return false;
        return timerRe.test(text) && urgencyWordsRe.test(text);
      };

      const hasBareTimer = (el) => {
        const text = cleanText(el);
        if (!text || text.length > 80) return false;
        return timerRe.test(text) && /timer|countdown|clock|urgent/i.test(el.className + ' ' + el.id);
      };

      const richMatched = [];
      for (const el of elements) {
        if (!hasRichUrgency(el)) continue;
        if (this._hasTighterMatch(el, hasRichUrgency, true)) continue;
        richMatched.push(el);
        this._addFinding(
          'urgency',
          el,
          'Artificial Countdown Timer',
          'Uses a ticking clock with high-pressure urgency language to discourage price comparison.',
          cleanText(el),
          { action: 'Neutralize urgency pressure & freeze countdown visuals' }
        );
      }

      for (const el of elements) {
        if (!hasBareTimer(el)) continue;
        if (richMatched.some((parent) => parent === el || parent.contains(el))) continue;
        if (this._hasTighterMatch(el, hasBareTimer, true)) continue;
        this._addFinding(
          'urgency',
          el,
          'Artificial Countdown Timer',
          'Displays a ticking countdown element designed to create artificial time pressure.',
          cleanText(el),
          { action: 'Neutralize urgency pressure & freeze countdown visuals' }
        );
      }
    }

    // 2. Fake Scarcity & High-Pressure Social Proof
    _detectScarcity(elements) {
      const scarcityPatterns = [
        /\bonly\s+\d+\s+(?:left|remaining|spots?|rooms?|tickets?|available)\b/i,
        /\b\d+\s+(?:other\s+)?(?:people|users|shoppers|travelers|guests)\s+(?:are\s+)?(?:viewing|looking|watching|booked|bought|checking)\b/i,
        /\b(?:selling\s+fast|almost\s+gone|in\s+high\s+demand|last\s+chance|booked\s+\d+\s+times\s+in\s+the\s+last)\b/i
      ];

      const matchesEl = (el) => {
        const text = cleanText(el);
        if (!text || text.length > 220) return false;
        return scarcityPatterns.some((re) => re.test(text));
      };

      for (const el of elements) {
        if (!matchesEl(el)) continue;
        if (this._hasTighterMatch(el, matchesEl, true)) continue;
        const text = cleanText(el);
        this._addFinding(
          'scarcity',
          el,
          'Unverified Scarcity / FOMO Banner',
          'Pressures immediate checkout with live-viewer or low-inventory claims that cannot be verified.',
          text,
          { action: 'Mute FOMO indicator & label as unverified claim' }
        );
      }
    }

    // 3. Confirmshaming
    _detectConfirmshaming(elements) {
      const shamePatterns = [
        /\bno\s*,?\s*thanks.*(?:hate|prefer|full\s+price|pay\s+more|miss\s+out|stay\s+broke|don'?t\s+(?:want|like)\s+(?:to\s+)?sav|losing|boring|not\s+smart|waste\s+money)/i,
        /\bi\s+(?:prefer|love|like)\s+(?:paying|to\s+pay|overpaying|missing\s+out|wasting)/i,
        /\bi\s+don'?t\s+(?:want|like|care\s+about)\s+(?:saving|discounts?|deals?|free|security|protection|better)/i,
        /\bskip\s+savings\b/i,
        /\bcontinue\s+without\s+(?:protection|saving|benefits).*(?:risk|full\s+price|regret)/i
      ];

      const isInteractive = (el) => {
        const tag = el.tagName;
        return tag === 'BUTTON' || tag === 'A' || el.getAttribute('role') === 'button' || (tag === 'SPAN' && el.onclick) || (tag === 'LABEL');
      };

      for (const el of elements) {
        if (!isInteractive(el)) continue;
        const text = cleanText(el);
        if (!text || text.length > 180) continue;
        if (shamePatterns.some((re) => re.test(text))) {
          if (this._hasTighterMatch(el, (c) => isInteractive(c) && shamePatterns.some((re) => re.test(cleanText(c))))) {
            continue;
          }
          this._addFinding(
            'confirmshaming',
            el,
            'Confirmshaming Opt-Out Copy',
            'Frames declining an offer as an irrational or embarrassing choice to nudge you into accepting.',
            text,
            {
              action: 'Rewrite button copy to neutral language ("No thanks, decline offer")',
              neutralCopy: 'No thanks, decline offer'
            }
          );
        }
      }
    }

    // 4. Pre-Selected Add-ons / Sneak into Basket
    _detectPreselected(elements) {
      const upsellRe = /(protection|insurance|priority|warranty|vip|club|membership|auto-?renew|express|handling|upgrade|bundle|newsletter|marketing|partner\s+offers|promotional|\$|€|£|₹)/i;

      for (const el of elements) {
        if (el.tagName !== 'INPUT' || el.type !== 'checkbox') continue;
        if (!el.checked && !el.defaultChecked) continue;
        // Skip already-unchecked boxes unless originally checked during a re-scan
        if (!el.checked) continue;

        const container = el.closest('label') || el.closest('[data-addon-item]') || el.parentElement;
        if (!container || isIgnored(container)) continue;
        const text = cleanText(container);
        if (!text || !upsellRe.test(text)) continue;

        const prices = parseCurrencyValues(text);
        const amount = prices.length ? prices[0].value : 0;

        this._addFinding(
          'preselected',
          container,
          amount > 0 ? `Pre-Checked Paid Add-On (+$${amount.toFixed(2)})` : 'Pre-Checked Opt-In Box',
          amount > 0
            ? `Silently pre-selected an extra $${amount.toFixed(2)} charge without explicit user consent.`
            : 'Pre-checked an optional subscription or marketing consent checkbox by default.',
          text,
          {
            checkbox: el,
            amount,
            action: amount > 0 ? `Uncheck automatically (saves $${amount.toFixed(2)})` : 'Uncheck opt-in automatically'
          }
        );
      }
    }

    // 5. Drip Pricing / Hidden Fees
    _detectHiddenFees(elements) {
      const feeRe = /(service\s+fee|platform\s+fee|convenience\s+fee|processing\s+fee|booking\s+fee|resort\s+fee|admin(?:istrative)?\s+fee|facility\s+fee|mandatory\s+fee|auto-?renews?\s+at|billed\s+automatically|non-?refundable\s+surcharge)/i;

      const matchesEl = (el) => {
        const text = cleanText(el);
        if (!text || text.length > 360) return false;
        return feeRe.test(text) && parseCurrencyValues(text).length > 0;
      };

      for (const el of elements) {
        if (el.closest('label') && el.closest('label').querySelector('input[type="checkbox"]')) continue;
        if (!matchesEl(el)) continue;
        if (this._hasTighterMatch(el, matchesEl)) continue;

        const text = cleanText(el);
        const metrics = getVisualMetrics(el);
        const prices = parseCurrencyValues(text);
        const sumFees = prices.reduce((acc, p) => acc + p.value, 0);
        const isDeemphasized = metrics.fontSize <= 12.5 || metrics.contrastRatio < 4.5 || metrics.opacity < 0.85;

        this._addFinding(
          'hidden_fees',
          el,
          isDeemphasized ? `Buried Hidden Fees (+$${sumFees.toFixed(2)})` : `Drip Pricing / Extra Fees (+$${sumFees.toFixed(2)})`,
          isDeemphasized
            ? `Mandatory fees totaling $${sumFees.toFixed(2)} hidden in fine print (${metrics.fontSize.toFixed(0)}px, contrast ${metrics.contrastRatio}:1).`
            : `Additional mandatory surcharges totaling $${sumFees.toFixed(2)} separated from the headline price.`,
          text,
          {
            feeTotal: sumFees,
            fontSize: metrics.fontSize,
            contrastRatio: metrics.contrastRatio,
            action: 'Surface fees at full contrast & calculate true checkout total'
          }
        );
      }
    }

    // 6. Visual Misdirection (Cookie Walls / Asymmetric Choice)
    _detectMisdirection(elements) {
      const consentRe = /(cookie|privacy|tracking|personaliz|consent|accept\s+all)/i;
      const acceptRe = /(accept\s+all|agree\s+(&|and)\s+continue|allow\s+all|yes,?\s+track|got\s+it,?\s+accept)/i;
      const rejectRe = /(reject|decline|manage\s+preferences|cookie\s+settings|necessary\s+only|opt\s+out|deny|more\s+options)/i;

      const containers = elements.filter((el) => {
        const text = cleanText(el);
        if (!text || text.length > 900 || text.length < 30) return false;
        if (!consentRe.test(text)) return false;
        const buttons = el.querySelectorAll('button, a, [role="button"]');
        return buttons.length >= 2 && buttons.length <= 8;
      });

      const seenTargets = new Set();

      for (const box of containers) {
        // Avoid outer page wrappers
        if (this._hasTighterMatch(box, (c) => containers.includes(c))) continue;

        const clickables = Array.from(box.querySelectorAll('button, a, [role="button"]')).filter((c) => !isIgnored(c));
        const acceptBtn = clickables.find((c) => acceptRe.test(cleanText(c)));
        const rejectBtn = clickables.find((c) => rejectRe.test(cleanText(c)));

        if (!acceptBtn || !rejectBtn || acceptBtn === rejectBtn) continue;
        if (seenTargets.has(rejectBtn)) continue;

        const acceptM = getVisualMetrics(acceptBtn);
        const rejectM = getVisualMetrics(rejectBtn);

        const sizeRatio = rejectM.area > 0 ? acceptM.area / rejectM.area : 5;
        const isAsymmetric =
          sizeRatio >= 1.8 ||
          acceptM.fontSize - rejectM.fontSize >= 2.5 ||
          rejectM.contrastRatio < 4.5 ||
          rejectM.opacity < 0.8;

        if (isAsymmetric) {
          seenTargets.add(rejectBtn);
          this._addFinding(
            'misdirection',
            rejectBtn,
            'Asymmetric Consent / Visual Misdirection',
            `The "Accept" button is ${sizeRatio.toFixed(1)}× larger than the buried "${cleanText(rejectBtn)}" option (${rejectM.fontSize.toFixed(0)}px, contrast ${rejectM.contrastRatio}:1).`,
            `Accept: "${cleanText(acceptBtn)}" vs. Buried: "${cleanText(rejectBtn)}"`,
            {
              acceptBtn,
              rejectBtn,
              sizeRatio: Number(sizeRatio.toFixed(1)),
              action: 'Promote Reject/Preferences link into an equal-weight button'
            }
          );
        }
      }
    }

    // 7. Roach Motel (Buried Cancellation / Unsubscribe)
    _detectRoachMotel(elements) {
      const exitRe = /(cancel\s+(?:subscription|membership|plan|account|auto-?renew)|delete\s+account|close\s+account|unsubscribe|opt[\s-]out\s+of\s+renewal)/i;

      for (const el of elements) {
        const tag = el.tagName;
        if (tag !== 'A' && tag !== 'BUTTON' && el.getAttribute('role') !== 'button') continue;
        const text = cleanText(el);
        if (!text || text.length > 90 || !exitRe.test(text)) continue;

        const metrics = getVisualMetrics(el);
        const isBuried = metrics.fontSize <= 12 || metrics.contrastRatio < 4.2 || metrics.opacity < 0.78;

        if (isBuried) {
          this._addFinding(
            'roach_motel',
            el,
            'Roach Motel: Buried Cancel Control',
            `Exit link "${text}" is visually suppressed (${metrics.fontSize.toFixed(0)}px font, ${metrics.contrastRatio}:1 contrast, ${Math.round(metrics.opacity * 100)}% opacity).`,
            text,
            {
              fontSize: metrics.fontSize,
              contrastRatio: metrics.contrastRatio,
              action: 'Surface cancel link as a clear, high-contrast action button'
            }
          );
        }
      }
    }

    _deduplicateFindings(list) {
      const kept = [];
      for (const item of list) {
        const duplicate = kept.some((existing) => {
          if (existing.category !== item.category) return false;
          return existing.element === item.element || existing.element.contains(item.element) || item.element.contains(existing.element);
        });
        if (!duplicate) {
          kept.push(item);
        }
      }
      return kept;
    }

    _computePriceSummary(elements) {
      // Find headline advertised price (prefers explicit data-dpx-advertised or largest font-size currency element)
      let advertisedEl = this.root.querySelector('[data-dpx-advertised-price]');
      let advertised = null;

      if (advertisedEl) {
        const vals = parseCurrencyValues(cleanText(advertisedEl));
        if (vals.length) advertised = vals[0].value;
      }

      if (advertised === null) {
        let bestScore = -1;
        for (const el of elements) {
          if (el.children.length > 2) continue;
          const text = cleanText(el);
          if (!text || text.length > 35) continue;
          const vals = parseCurrencyValues(text);
          if (vals.length !== 1) continue;
          const m = getVisualMetrics(el);
          if (m.fontSize > bestScore && vals[0].value >= 1) {
            bestScore = m.fontSize;
            advertised = vals[0].value;
            advertisedEl = el;
          }
        }
      }

      const hiddenFeesTotal = this.findings
        .filter((f) => f.category === 'hidden_fees')
        .reduce((sum, f) => sum + (f.meta.feeTotal || 0), 0);

      const addonsTotal = this.findings
        .filter((f) => f.category === 'preselected')
        .reduce((sum, f) => sum + (f.meta.amount || 0), 0);

      if (advertised === null || (hiddenFeesTotal === 0 && addonsTotal === 0)) {
        return null;
      }

      const trueTotal = advertised + hiddenFeesTotal + addonsTotal;
      const honestTotal = advertised + hiddenFeesTotal;
      const markupPercent = advertised > 0 ? Math.round(((trueTotal - advertised) / advertised) * 100) : 0;

      return {
        advertised,
        advertisedEl,
        hiddenFeesTotal,
        addonsTotal,
        trueTotal,
        honestTotal,
        hiddenDelta: trueTotal - advertised,
        markupPercent
      };
    }

    // --- Scoring & Report ---

    getScore() {
      const categoryCounts = {};
      let raw = 0;
      let effective = 0;

      for (const f of this.findings) {
        const seen = categoryCounts[f.category] || 0;
        categoryCounts[f.category] = seen + 1;
        // Diminishing weight for repeated instances of the exact same tactic
        const mult = seen === 0 ? 1 : seen === 1 ? 0.55 : 0.3;
        const pts = f.weight * mult;
        raw += pts;
        if (!f.neutralized) {
          effective += pts;
        }
      }

      const rawScore = Math.min(100, Math.round(raw));
      const effectiveScore = Math.min(100, Math.round(effective));

      const grade =
        effectiveScore >= 70
          ? { label: 'Severe Manipulation', level: 'danger', color: '#ff4d6d' }
          : effectiveScore >= 35
          ? { label: 'Moderate Manipulation', level: 'warning', color: '#ff9f1c' }
          : effectiveScore > 0
          ? { label: 'Low Manipulation', level: 'caution', color: '#ffd166' }
          : rawScore > 0
          ? { label: 'Neutralized (Honest)', level: 'safe', color: '#06d6a0' }
          : { label: 'Clean & Honest', level: 'safe', color: '#06d6a0' };

      return { rawScore, effectiveScore, grade };
    }

    getReport() {
      const score = this.getScore();
      const byCategory = {};
      for (const key of Object.keys(CATEGORIES)) {
        byCategory[key] = 0;
      }
      for (const f of this.findings) {
        byCategory[f.category] = (byCategory[f.category] || 0) + 1;
      }

      return {
        xrayEnabled: this.xrayEnabled,
        honestMode: this.honestMode,
        totalFindings: this.findings.length,
        neutralizedCount: this.findings.filter((f) => f.neutralized).length,
        score,
        byCategory,
        priceSummary: this._priceSummary
          ? {
              advertised: this._priceSummary.advertised,
              hiddenFeesTotal: this._priceSummary.hiddenFeesTotal,
              addonsTotal: this._priceSummary.addonsTotal,
              trueTotal: this._priceSummary.trueTotal,
              honestTotal: this._priceSummary.honestTotal,
              hiddenDelta: this._priceSummary.hiddenDelta,
              markupPercent: this._priceSummary.markupPercent
            }
          : null,
        findings: this.findings.map((f) => ({
          id: f.id,
          category: f.category,
          categoryLabel: f.categoryLabel,
          shortLabel: f.shortLabel,
          severity: f.severity,
          color: f.color,
          title: f.title,
          explanation: f.explanation,
          evidence: f.evidence,
          action: f.meta.action || '',
          neutralized: f.neutralized
        }))
      };
    }

    // --- X-Ray Highlight Overlays ---

    setXRayEnabled(enabled) {
      this.xrayEnabled = !!enabled;
      this._clearOverlaysOnly();
      if (this.xrayEnabled) {
        this._applyXRayOverlays();
      }
      return this.getReport();
    }

    _applyXRayOverlays() {
      for (const f of this.findings) {
        const el = f.element;
        if (!el || !document.contains(el)) continue;

        el.classList.add('dpx-xray-target');
        el.dataset.dpxId = f.id;
        el.style.setProperty('--dpx-color', f.color);

        // Attach compact X-Ray badge pill
        const badge = document.createElement('span');
        badge.className = 'dpx-xray-badge';
        badge.setAttribute('data-dpx-ignore', 'true');
        badge.setAttribute('data-dpx-badge-for', f.id);
        badge.style.setProperty('--dpx-color', f.color);
        badge.innerHTML = `<span class="dpx-badge-dot"></span>${f.neutralized ? '✓ ' : ''}${f.shortLabel}`;
        badge.title = `${f.title}: ${f.explanation}`;

        const pos = window.getComputedStyle(el).position;
        if (pos === 'static') {
          el.dataset.dpxOrigPos = 'static';
          el.classList.add('dpx-rel-anchor');
        }
        el.appendChild(badge);
      }
    }

    _clearOverlaysOnly() {
      this.root.querySelectorAll('.dpx-xray-badge').forEach((b) => b.remove());
      this.root.querySelectorAll('.dpx-xray-target').forEach((el) => {
        el.classList.remove('dpx-xray-target', 'dpx-rel-anchor', 'dpx-focus-pulse');
        delete el.dataset.dpxId;
        delete el.dataset.dpxOrigPos;
        el.style.removeProperty('--dpx-color');
      });
    }

    focusFinding(findingId) {
      const finding = this.findings.find((f) => f.id === findingId);
      if (!finding || !finding.element) return false;
      const el = finding.element;
      if (!this.xrayEnabled) {
        this.setXRayEnabled(true);
      }
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('dpx-focus-pulse');
      void el.offsetWidth;
      el.classList.add('dpx-focus-pulse');
      setTimeout(() => el.classList.remove('dpx-focus-pulse'), 1800);
      return true;
    }

    // --- Honest Mode Neutralization (100% Reversible) ---

    setHonestMode(enabled) {
      const next = !!enabled;
      if (next === this.honestMode) return this.getReport();
      this.honestMode = next;
      if (this.honestMode) {
        this._applyHonestChanges();
      } else {
        this._restoreHonestChanges();
      }
      if (this.xrayEnabled) {
        this._clearOverlaysOnly();
        this._applyXRayOverlays();
      }
      return this.getReport();
    }

    _applyHonestChanges() {
      this._neutralizedRecords.clear();

      for (const f of this.findings) {
        const el = f.element;
        if (!el || !document.contains(el)) continue;

        const record = { finding: f, cleanup: [] };

        if (f.category === 'urgency') {
          el.classList.add('dpx-honest-muted');
          const note = this._createNeutralNote('⏱ Artificial urgency timer muted by X-Ray');
          el.insertAdjacentElement('afterend', note);
          record.cleanup.push(() => {
            el.classList.remove('dpx-honest-muted');
            note.remove();
          });
          f.neutralized = true;
        } else if (f.category === 'scarcity') {
          el.classList.add('dpx-honest-muted');
          const note = this._createNeutralNote('ℹ Unverified scarcity claim dimmed by X-Ray');
          el.insertAdjacentElement('afterend', note);
          record.cleanup.push(() => {
            el.classList.remove('dpx-honest-muted');
            note.remove();
          });
          f.neutralized = true;
        } else if (f.category === 'confirmshaming') {
          const origHTML = el.innerHTML;
          el.classList.add('dpx-honest-rewritten');
          el.textContent = f.meta.neutralCopy || 'No thanks, decline offer';
          const tag = document.createElement('span');
          tag.className = 'dpx-inline-pill';
          tag.setAttribute('data-dpx-ignore', 'true');
          tag.textContent = 'Honest Copy';
          el.appendChild(tag);

          record.cleanup.push(() => {
            el.classList.remove('dpx-honest-rewritten');
            el.innerHTML = origHTML;
          });
          f.neutralized = true;
        } else if (f.category === 'preselected') {
          const cb = f.meta.checkbox;
          if (cb) {
            const wasChecked = cb.checked;
            cb.checked = false;
            cb.dispatchEvent(new Event('change', { bubbles: true }));
            el.classList.add('dpx-honest-unchecked');
            const note = this._createNeutralNote(
              f.meta.amount > 0
                ? `✓ Auto-unchecked paid add-on (saved $${f.meta.amount.toFixed(2)})`
                : '✓ Auto-unchecked pre-selected opt-in'
            );
            el.appendChild(note);
            record.cleanup.push(() => {
              cb.checked = wasChecked;
              cb.dispatchEvent(new Event('change', { bubbles: true }));
              el.classList.remove('dpx-honest-unchecked');
              note.remove();
            });
            f.neutralized = true;
          }
        } else if (f.category === 'hidden_fees') {
          el.classList.add('dpx-honest-fee-exposed');
          const note = this._createNeutralNote(`💰 Hidden fees surfaced (+$${(f.meta.feeTotal || 0).toFixed(2)} mandatory)`);
          el.insertAdjacentElement('beforebegin', note);
          record.cleanup.push(() => {
            el.classList.remove('dpx-honest-fee-exposed');
            note.remove();
          });
          f.neutralized = true;
        } else if (f.category === 'misdirection') {
          el.classList.add('dpx-honest-promoted-btn');
          const note = this._createNeutralNote('⚖ Equal visual weight restored');
          el.insertAdjacentElement('afterend', note);
          record.cleanup.push(() => {
            el.classList.remove('dpx-honest-promoted-btn');
            note.remove();
          });
          f.neutralized = true;
        } else if (f.category === 'roach_motel') {
          el.classList.add('dpx-honest-exit-btn');
          const note = this._createNeutralNote('🚪 Buried exit surfaced by X-Ray');
          el.insertAdjacentElement('afterend', note);
          record.cleanup.push(() => {
            el.classList.remove('dpx-honest-exit-btn');
            note.remove();
          });
          f.neutralized = true;
        }

        this._neutralizedRecords.set(f.id, record);
      }

      // Surface True Price Banner next to headline price if drip pricing / addons found
      if (this._priceSummary && this._priceSummary.advertisedEl && document.contains(this._priceSummary.advertisedEl)) {
        const ps = this._priceSummary;
        const banner = document.createElement('div');
        banner.className = 'dpx-true-price-banner';
        banner.setAttribute('data-dpx-ignore', 'true');
        banner.innerHTML =
          `<div class="dpx-tp-head">⚡ X-Ray True Price Disclosure</div>` +
          `<div class="dpx-tp-row"><span>Advertised price:</span><strong>$${ps.advertised.toFixed(2)}</strong></div>` +
          (ps.hiddenFeesTotal > 0
            ? `<div class="dpx-tp-row dpx-tp-warn"><span>Mandatory hidden fees:</span><strong>+$${ps.hiddenFeesTotal.toFixed(2)}</strong></div>`
            : '') +
          (ps.addonsTotal > 0
            ? `<div class="dpx-tp-row dpx-tp-good"><span>Sneaky add-ons unchecked:</span><strong>-$${ps.addonsTotal.toFixed(2)} saved</strong></div>`
            : '') +
          `<div class="dpx-tp-total"><span>Real Checkout Total:</span><strong>$${ps.honestTotal.toFixed(2)}</strong> <span class="dpx-tp-was">(was $${ps.trueTotal.toFixed(2)})</span></div>`;
        this._priceSummary.advertisedEl.insertAdjacentElement('afterend', banner);
        this._neutralizedRecords.set('__true_price__', {
          cleanup: [() => banner.remove()]
        });
      }
    }

    _restoreHonestChanges() {
      for (const record of this._neutralizedRecords.values()) {
        for (const fn of record.cleanup) {
          try {
            fn();
          } catch (_) {
            // Ignore already-removed DOM nodes
          }
        }
        if (record.finding) {
          record.finding.neutralized = false;
        }
      }
      this._neutralizedRecords.clear();
    }

    _createNeutralNote(text) {
      const span = document.createElement('span');
      span.className = 'dpx-neutral-note';
      span.setAttribute('data-dpx-ignore', 'true');
      span.textContent = text;
      return span;
    }

    clearAllVisuals() {
      this._restoreHonestChanges();
      this._clearOverlaysOnly();
      this.xrayEnabled = false;
      this.honestMode = false;
    }
  }

  return {
    CATEGORIES,
    XRayEngine,
    parseCurrencyValues,
    contrastRatio
  };
});
