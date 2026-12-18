(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.DarkPatternObserver = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function parseTimerSeconds(text) {
    const m = String(text || '').match(/\b(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?\b/);
    if (!m) return null;
    if (m[3] !== undefined) {
      return parseInt(m[1], 10) * 3600 + parseInt(m[2], 10) * 60 + parseInt(m[3], 10);
    }
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function formatSeconds(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  class BehavioralObserver {
    constructor(options) {
      const opts = options || {};
      this.root = opts.root || document.body;
      this.onEvent = typeof opts.onEvent === 'function' ? opts.onEvent : function () {};
      this.onDomChange = typeof opts.onDomChange === 'function' ? opts.onDomChange : function () {};

      this.events = [];
      this._timerHistory = new WeakMap();
      this._seenModals = new WeakSet();
      this._mutationObserver = null;
      this._timerInterval = null;
      this._debounceId = null;
      this._running = false;
    }

    setRoot(rootElement) {
      this.root = rootElement || document.body;
      this.events = [];
      this._timerHistory = new WeakMap();
      this._seenModals = new WeakSet();
      if (this._running) {
        this.stop();
        this.start();
      }
    }

    start() {
      if (this._running) return;
      this._running = true;

      // 1. Watch DOM mutations (throttled) for dynamic popups / newly injected traps
      this._mutationObserver = new MutationObserver((mutations) => {
        let relevant = false;
        for (const mut of mutations) {
          const target = mut.target && mut.target.nodeType === 1 ? mut.target : mut.target && mut.target.parentElement;
          if (!target || target.closest('[data-dpx-ignore="true"]')) continue;

          if (mut.type === 'childList') {
            for (const node of mut.addedNodes) {
              if (node.nodeType === 1 && !node.closest('[data-dpx-ignore="true"]')) {
                relevant = true;
                this._inspectForNagModal(node);
              }
            }
          } else if (mut.type === 'attributes') {
            if (mut.attributeName === 'class' || mut.attributeName === 'style' || mut.attributeName === 'hidden') {
              relevant = true;
              this._inspectForNagModal(target);
            }
          }
        }

        if (relevant) {
          clearTimeout(this._debounceId);
          this._debounceId = setTimeout(() => {
            this.onDomChange();
          }, 450);
        }
      });

      this._mutationObserver.observe(this.root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'style', 'hidden']
      });

      // 2. Poll countdown timers every 750ms to catch artificial resets (e.g. 00:01 -> 01:59)
      this._timerInterval = setInterval(() => {
        this._checkTimerResets();
      }, 750);
    }

    stop() {
      this._running = false;
      if (this._mutationObserver) {
        this._mutationObserver.disconnect();
        this._mutationObserver = null;
      }
      if (this._timerInterval) {
        clearInterval(this._timerInterval);
        this._timerInterval = null;
      }
      clearTimeout(this._debounceId);
    }

    _recordEvent(evt) {
      const enriched = Object.assign(
        {
          id: 'beh-' + (this.events.length + 1),
          timestamp: new Date().toISOString()
        },
        evt
      );
      this.events.unshift(enriched);
      if (this.events.length > 20) this.events.pop();
      this.onEvent(enriched, this.events);
    }

    _checkTimerResets() {
      if (!this.root || !document.contains(this.root)) return;
      const candidates = this.root.querySelectorAll('[id*="timer" i], [id*="clock" i], [id*="countdown" i], [class*="timer" i], [class*="countdown" i], [class*="urgency" i]');
      for (const el of candidates) {
        if (el.closest('[data-dpx-ignore="true"]')) continue;
        const style = window.getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden') continue;

        const text = (el.innerText || el.textContent || '').trim();
        const secs = parseTimerSeconds(text);
        if (secs === null) continue;

        const prev = this._timerHistory.get(el);
        if (prev) {
          // If the countdown jumped UP by more than 10 seconds, it's a verified fake/resetting timer!
          if (secs - prev.lastSeconds >= 10 && !prev.flaggedReset) {
            prev.flaggedReset = true;
            this._recordEvent({
              type: 'fake_timer_reset',
              severity: 'critical',
              title: 'Proven Fake Timer Reset',
              detail: `Countdown jumped upward from ${formatSeconds(prev.lastSeconds)} → ${formatSeconds(secs)}, proving the deadline is fabricated.`,
              element: el
            });
          }
          prev.lastSeconds = secs;
        } else {
          this._timerHistory.set(el, { lastSeconds: secs, flaggedReset: false });
        }
      }
    }

    _inspectForNagModal(el) {
      if (!el || el.nodeType !== 1) return;
      if (el.closest('[data-dpx-ignore="true"]')) return;
      if (this._seenModals.has(el)) return;

      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) return;

      const isOverlay =
        (style.position === 'fixed' || style.position === 'absolute') &&
        (parseInt(style.zIndex, 10) >= 50 || el.getAttribute('role') === 'dialog' || el.hasAttribute('data-dpx-modal'));

      if (!isOverlay) return;
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
      if (text.length < 25) return;

      const nagRe = /(wait|before\s+you\s+go|don'?t\s+leave|last\s+chance|exclusive\s+offer|unlock|claim|subscribe|discount|no\s*,?\s*thanks)/i;
      if (!nagRe.test(text)) return;

      this._seenModals.add(el);
      this._recordEvent({
        type: 'nag_modal',
        severity: 'high',
        title: 'Intrusive Exit-Intent / Nagging Modal',
        detail: 'Dynamic interruption overlay triggered to block leaving or force an opt-in decision.',
        element: el
      });
    }

    getEvents() {
      return this.events.slice();
    }

    clearEvents() {
      this.events = [];
      this._timerHistory = new WeakMap();
      this._seenModals = new WeakSet();
    }
  }

  return {
    BehavioralObserver,
    parseTimerSeconds
  };
});
