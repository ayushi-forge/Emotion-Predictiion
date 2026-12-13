/* ==========================================================
   Undertone — front end for the FastAPI emotion model
   Talks to:  GET /health   POST /predict
   ========================================================== */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const EMOTIONS = {
    sadness:  { label: 'Sadness',  emoji: '😢' },
    joy:      { label: 'Joy',      emoji: '😄' },
    love:     { label: 'Love',     emoji: '❤️' },
    anger:    { label: 'Anger',    emoji: '😠' },
    fear:     { label: 'Fear',     emoji: '😨' },
    surprise: { label: 'Surprise', emoji: '😲' },
  };
  const ORDER = ['sadness', 'joy', 'love', 'anger', 'fear', 'surprise'];

  const SAMPLES = [
    'I finally got the job. I can’t stop smiling.',
    'I miss how things used to be.',
    'You lied to me again. I’m done.',
    'Something just moved in the dark downstairs.',
    'I never thought you’d actually show up!',
    'I’d choose you every single morning.',
  ];

  /* ------------------------------------------------------
     1. Mood field: the animated background
     Each emotion gets its own palette and its own way of
     moving, so the page itself "feels" the result.
     ------------------------------------------------------ */
  const Field = (() => {
    const canvas = $('#field');
    const ctx = canvas.getContext('2d');
    const SCALE = 0.6; // soft gradients don't need full resolution
    let w = 0, h = 0;

    const THEMES = {
      idle:     { base: '#EEF0F5', blobs: ['#C9CFE8', '#E2D9F0', '#D3E6EE'], m: { speed: .35, amp: .05,  jitter: 0,    pulse: 0,   gravity: 0,   spread: 1,    bounce: 0   } },
      sadness:  { base: '#E8EEF9', blobs: ['#7FA2E6', '#A9C2F0', '#6F8FD6'], m: { speed: .14, amp: .03,  jitter: 0,    pulse: 0,   gravity: .22, spread: .9,   bounce: 0   } },
      joy:      { base: '#FFF6DC', blobs: ['#FFD04D', '#FFB05A', '#FFE79A'], m: { speed: .9,  amp: .09,  jitter: 0,    pulse: 0,   gravity: 0,   spread: 1.1,  bounce: .07 } },
      love:     { base: '#FFEAF1', blobs: ['#FF7FA8', '#FFB0C8', '#F4668F'], m: { speed: .35, amp: .05,  jitter: 0,    pulse: .22, gravity: 0,   spread: .95,  bounce: 0   } },
      anger:    { base: '#FFE9E5', blobs: ['#F5705F', '#FF9A6B', '#E5584A'], m: { speed: 1.1, amp: .06,  jitter: .011, pulse: .04, gravity: 0,   spread: 1,    bounce: 0   } },
      fear:     { base: '#EFE9FA', blobs: ['#8E6FE0', '#B9A2F0', '#7C8CF0'], m: { speed: .6,  amp: .03,  jitter: .006, pulse: 0,   gravity: 0,   spread: .72,  bounce: 0   } },
      surprise: { base: '#E3F7F3', blobs: ['#37CDB8', '#86E6D8', '#4DB7EA'], m: { speed: .5,  amp: .06,  jitter: 0,    pulse: 0,   gravity: 0,   spread: 1.25, bounce: 0   } },
    };

    const hex = (s) => {
      const n = parseInt(s.slice(1), 16);
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const rgba = (c, a) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

    const BLOBS = [
      { bx: .18, by: .22, r: .46, ph: 0.0 },
      { bx: .80, by: .28, r: .40, ph: 1.7 },
      { bx: .52, by: .72, r: .44, ph: 3.1 },
      { bx: .10, by: .85, r: .32, ph: 4.4 },
      { bx: .90, by: .88, r: .36, ph: 5.9 },
    ];

    const start = THEMES.idle;
    const cur = {
      base: hex(start.base),
      cols: BLOBS.map((_, i) => hex(start.blobs[i % 3])),
      m: { ...start.m },
    };
    let target = start;
    let t = 0;        // slow "drift" clock (scaled by mood speed)
    let rt = 0;       // real-time clock for pulses and jitter
    let energy = 0;   // rises while typing / thinking
    let burst = 0;    // one-shot swell when a result lands
    let raf = 0;
    let last = performance.now();

    const lerp = (a, b, k) => a + (b - a) * k;

    function resize() {
      w = Math.max(1, Math.round(window.innerWidth * SCALE));
      h = Math.max(1, Math.round(window.innerHeight * SCALE));
      canvas.width = w;
      canvas.height = h;
      draw();
    }

    function step(dt) {
      const k = 1 - Math.exp(-dt * 2.6);
      const tb = hex(target.base);
      for (let i = 0; i < 3; i++) cur.base[i] = lerp(cur.base[i], tb[i], k);
      BLOBS.forEach((_, i) => {
        const tc = hex(target.blobs[i % 3]);
        for (let j = 0; j < 3; j++) cur.cols[i][j] = lerp(cur.cols[i][j], tc[j], k);
      });
      for (const key in cur.m) cur.m[key] = lerp(cur.m[key], target.m[key], k);
      energy *= Math.exp(-dt * 1.2);
      burst *= Math.exp(-dt * 1.5);
      rt += dt;
      t += dt * cur.m.speed * (1 + energy * 1.4);
    }

    function draw() {
      const m = cur.m;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(cur.base, 1);
      ctx.fillRect(0, 0, w, h);

      const S = Math.max(w, h);
      BLOBS.forEach((b, i) => {
        const a = t * (0.6 + i * 0.13) + b.ph;
        let x = b.bx + Math.sin(a * 1.1) * m.amp + Math.cos(a * 0.7) * m.amp * 0.6;
        let y = b.by + Math.cos(a * 0.9) * m.amp + Math.sin(a * 0.5) * m.amp * 0.6;

        x = 0.5 + (x - 0.5) * m.spread;
        y = 0.5 + (y - 0.5) * m.spread;
        y += m.gravity * (0.25 + i * 0.08);
        y -= Math.abs(Math.sin(a * 2.4)) * m.bounce;

        if (m.jitter > 0.0005) {
          x += (Math.sin(rt * 37 + i * 5) + Math.sin(rt * 53 + i)) * 0.5 * m.jitter;
          y += (Math.cos(rt * 41 + i * 3) + Math.cos(rt * 61 + i * 2)) * 0.5 * m.jitter;
        }

        const beat = m.pulse * Math.pow(Math.max(0, Math.sin(rt * 5.2 + i * 0.3)), 6);
        const r = b.r * S * (1 + beat + burst * 0.35);

        const cx = x * w, cy = y * h;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, rgba(cur.cols[i], 0.72));
        g.addColorStop(1, rgba(cur.cols[i], 0));
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
    }

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(dt);
      draw();
      raf = requestAnimationFrame(frame);
    }

    function setTheme(name, { swell = 0 } = {}) {
      target = THEMES[name] || THEMES.idle;
      burst = Math.max(burst, swell);
      if (reduce) {
        cur.base = hex(target.base);
        cur.cols = BLOBS.map((_, i) => hex(target.blobs[i % 3]));
        cur.m = { ...target.m };
        draw();
      }
    }

    function nudge(amount = 0.3) { energy = Math.min(1, energy + amount); }

    window.addEventListener('resize', resize);
    resize();
    if (!reduce) raf = requestAnimationFrame(frame);

    return { setTheme, nudge };
  })();

  /* ------------------------------------------------------
     2. Small helpers
     ------------------------------------------------------ */
  const tweenHandles = new WeakMap();
  function tween(key, from, to, duration, onUpdate) {
    cancelAnimationFrame(tweenHandles.get(key));
    if (reduce) { onUpdate(to); return; }
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      onUpdate(from + (to - from) * eased);
      if (p < 1) tweenHandles.set(key, requestAnimationFrame(tick));
    };
    tweenHandles.set(key, requestAnimationFrame(tick));
  }

  async function fetchJSON(url, opts = {}, timeout = 60000) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, { ...opts, signal: ctrl.signal });
      let data = null;
      try { data = await res.json(); } catch (_) { /* no body */ }
      if (!res.ok) {
        const err = new Error('HTTP ' + res.status);
        err.status = res.status;
        err.data = data;
        throw err;
      }
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ------------------------------------------------------
     3. Server status (Render's free tier sleeps, so we
        say what is happening instead of leaving a blank)
     ------------------------------------------------------ */
  const statusEl = $('#status');
  const statusText = $('#statusText');
  const STATUS_TEXT = {
    waking: 'Waking the server…',
    loading: 'Loading the model…',
    ready: 'Model ready',
    offline: 'Server unreachable',
  };
  function setStatus(state) {
    statusEl.dataset.state = state;
    statusText.textContent = STATUS_TEXT[state];
  }

  let polling = false;
  async function pollHealth() {
    if (polling) return;
    polling = true;
    setStatus('waking');
    for (let i = 0; i < 80; i++) {
      try {
        const data = await fetchJSON('/health', {}, 8000);
        if (data && data.model_loaded) { setStatus('ready'); polling = false; return; }
        setStatus('loading');
      } catch (_) {
        setStatus('waking');
      }
      await sleep(Math.min(4000, 1200 + i * 300));
    }
    setStatus('offline');
    polling = false;
  }

  /* ------------------------------------------------------
     4. Score rows
     ------------------------------------------------------ */
  const scoresEl = $('#scores');
  const rows = ORDER.map((key) => {
    const li = document.createElement('li');
    li.className = 'row';
    li.dataset.k = key;
    li.innerHTML =
      '<span class="e" aria-hidden="true"></span>' +
      '<span class="n"></span>' +
      '<span class="track"><i></i></span>' +
      '<span class="p">–</span>';
    $('.e', li).textContent = EMOTIONS[key].emoji;
    $('.n', li).textContent = EMOTIONS[key].label;
    scoresEl.appendChild(li);
    return { key, el: li, fill: $('i', li), pct: $('.p', li), cur: 0 };
  });
  const rowByKey = Object.fromEntries(rows.map((r) => [r.key, r]));

  // Re-order rows by score and glide them to their new positions (FLIP)
  function sortRows(order) {
    const first = new Map(rows.map((r) => [r.el, r.el.getBoundingClientRect().top]));
    order.forEach((key) => scoresEl.appendChild(rowByKey[key].el));
    if (reduce) return;
    rows.forEach((r) => {
      const dy = first.get(r.el) - r.el.getBoundingClientRect().top;
      if (dy) {
        r.el.animate(
          [{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
          { duration: 750, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }
        );
      }
    });
  }

  function showScores(probs, top) {
    scoresEl.classList.remove('is-stale');
    const order = [...ORDER].sort((a, b) => (probs[b] || 0) - (probs[a] || 0));
    sortRows(order);
    order.forEach((key, idx) => {
      const r = rowByKey[key];
      const p = Math.max(0, Math.min(1, probs[key] || 0));
      r.fill.style.transitionDelay = idx * 70 + 'ms';
      r.fill.style.setProperty('--v', p.toFixed(4));
      r.el.classList.toggle('top', key === top);
      tween(r, r.cur, p * 100, 900, (v) => {
        r.cur = v;
        r.pct.textContent = v.toFixed(1) + '%';
      });
    });
  }

  /* ------------------------------------------------------
     5. Verdict (the big word)
     ------------------------------------------------------ */
  const body = document.body;
  const verdict = $('#verdict');
  const emojiEl = $('#emoji');
  const wordEl = $('#word');
  const confEl = $('#conf');
  const noteEl = $('#note');

  function setWord(text) {
    wordEl.textContent = '';
    wordEl.setAttribute('aria-label', text);
    [...text].forEach((ch, i) => {
      const s = document.createElement('span');
      s.textContent = ch === ' ' ? '\u00A0' : ch;
      s.style.setProperty('--i', i);
      s.setAttribute('aria-hidden', 'true');
      wordEl.appendChild(s);
    });
  }

  function playEmoji() {
    emojiEl.classList.remove('play');
    void emojiEl.offsetWidth; // restart the animation
    emojiEl.classList.add('play');
  }

  function describe(probs, top) {
    const sorted = [...ORDER].sort((a, b) => probs[b] - probs[a]);
    const second = sorted[0] === top ? sorted[1] : sorted[0];
    const conf = probs[top];
    const name = EMOTIONS[top].label.toLowerCase();
    const other = EMOTIONS[second].label.toLowerCase();
    if (conf >= 0.85) return 'Clear signal.';
    if (conf >= 0.6) return `Leaning ${name}, with some ${other}.`;
    return `Mixed read. ${EMOTIONS[top].label} edges out ${other}.`;
  }

  function showIdle() {
    verdict.dataset.state = 'idle';
    verdict.dataset.emotion = 'idle';
    body.dataset.emotion = 'idle';
    emojiEl.textContent = '💭';
    emojiEl.classList.remove('play');
    setWord('Say something');
    confEl.hidden = true;
    noteEl.textContent = 'Write a sentence on the left and the six scores fill in here.';
    Field.setTheme('idle');
  }

  function showLoading() {
    verdict.dataset.state = 'loading';
    emojiEl.textContent = '🧠';
    playEmoji();
    setWord('Reading');
    confEl.hidden = true;
    noteEl.textContent = 'Scoring your sentence…';
    scoresEl.classList.add('is-stale');
    Field.nudge(1);
  }

  function showError(message) {
    verdict.dataset.state = 'error';
    emojiEl.textContent = '⚠️';
    playEmoji();
    setWord('No result');
    confEl.hidden = true;
    noteEl.textContent = message;
    scoresEl.classList.remove('is-stale');
  }

  function showResult(result) {
    const key = result.predicted_emotion;
    const e = EMOTIONS[key] || { label: key, emoji: '🤔' };
    const probs = result.all_probabilities;

    verdict.dataset.state = 'result';
    verdict.dataset.emotion = key;
    body.dataset.emotion = key;

    emojiEl.textContent = e.emoji;
    playEmoji();
    setWord(e.label);

    confEl.hidden = false;
    tween(confEl, 0, result.confidence * 100, 1000, (v) => {
      confEl.textContent = v.toFixed(1) + '%';
    });
    noteEl.textContent = describe(probs, key);

    showScores(probs, key);
    Field.setTheme(key, { swell: key === 'surprise' ? 1 : 0.35 });
  }

  /* ------------------------------------------------------
     6. Input, samples, history
     ------------------------------------------------------ */
  const form = $('#form');
  const ta = $('#text');
  const countEl = $('#count');
  const goBtn = $('#go');
  const goLabel = $('#goLabel');
  const chipsEl = $('#samples');
  const historyWrap = $('#historyWrap');
  const historyEl = $('#history');

  let busy = false;
  let typingToken = 0;

  function syncInput() {
    countEl.textContent = ta.value.length;
    goBtn.disabled = busy || ta.value.trim().length === 0;
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 224) + 'px';
  }

  function setBusy(state) {
    busy = state;
    goBtn.setAttribute('aria-busy', String(state));
    goLabel.textContent = state ? 'Reading…' : 'Read emotion';
    chipsEl.querySelectorAll('button').forEach((b) => { b.disabled = state; });
    syncInput();
  }

  ta.addEventListener('input', () => {
    typingToken++; // cancel any sample being typed out
    Field.nudge(0.18);
    syncInput();
  });

  ta.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  SAMPLES.forEach((text) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = text;
    b.addEventListener('click', async () => {
      if (busy) return;
      const token = ++typingToken;
      ta.value = '';
      if (reduce) {
        ta.value = text;
        syncInput();
      } else {
        for (const ch of text) {
          if (token !== typingToken) return;
          ta.value += ch;
          Field.nudge(0.06);
          syncInput();
          await sleep(16);
        }
      }
      if (token === typingToken) form.requestSubmit();
    });
    chipsEl.appendChild(b);
  });

  const history = [];
  function renderHistory(animateFirst) {
    historyEl.textContent = '';
    history.forEach((item, idx) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'h-item' + (animateFirst && idx === 0 ? ' enter' : '');
      const em = document.createElement('span');
      em.textContent = EMOTIONS[item.predicted_emotion].emoji;
      em.setAttribute('aria-hidden', 'true');
      const tx = document.createElement('span');
      tx.className = 'h-text';
      tx.textContent = item.text;
      const pc = document.createElement('span');
      pc.className = 'h-pct';
      pc.textContent = (item.confidence * 100).toFixed(0) + '%';
      btn.append(em, tx, pc);
      btn.setAttribute('aria-label',
        `${EMOTIONS[item.predicted_emotion].label}, ${(item.confidence * 100).toFixed(0)} percent: ${item.text}`);
      btn.addEventListener('click', () => {
        if (busy) return;
        ta.value = item.text;
        syncInput();
        showResult(item);
      });
      li.appendChild(btn);
      historyEl.appendChild(li);
    });
    historyWrap.hidden = history.length === 0;
  }

  /* ------------------------------------------------------
     7. Predict
     ------------------------------------------------------ */
  function explain(err) {
    if (err.status === 422) return 'The text needs to be between 1 and 2,000 characters.';
    if (err.status === 503) return 'The model is still loading. Try again in a few seconds.';
    if (err.name === 'AbortError') return 'The server took too long to answer. Try again.';
    return 'Can’t reach the server. Check your connection and try again.';
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = ta.value.trim();
    if (!text || busy) return;

    if (!/[a-z0-9]/i.test(text)) {
      showError('Add some words. Symbols alone can’t be read.');
      return;
    }

    setBusy(true);
    showLoading();
    if (window.matchMedia('(max-width: 900px)').matches) {
      verdict.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'nearest' });
    }

    const slowTimer = setTimeout(() => {
      noteEl.textContent = 'The server is waking up. The first read can take up to a minute.';
    }, 4000);

    try {
      const result = await fetchJSON('/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      }, 90000);

      clearTimeout(slowTimer);
      setStatus('ready');
      showResult(result);

      history.unshift(result);
      if (history.length > 5) history.pop();
      renderHistory(true);
    } catch (err) {
      clearTimeout(slowTimer);
      showError(explain(err));
      if (!err.status || err.status === 503) pollHealth();
    } finally {
      setBusy(false);
    }
  });

  /* ------------------------------------------------------
     8. Go
     ------------------------------------------------------ */
  showIdle();
  syncInput();
  pollHealth();
})();
