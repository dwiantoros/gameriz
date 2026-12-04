// Pemutar game /game-online/{slug}: satu shell untuk semua game. Game sendiri ada di /scripts/games/{slug}.js dan
// mendaftar lewat GZ.register(function (api) { return { reset, update, draw, press, release, pointer, swipe } }).
//
// Shell mengurus: loop requestAnimationFrame, skala kanvas (HiDPI), input (keyboard, tombol sentuh, swipe, pointer,
// gamepad), HUD skor/rekor, overlay mulai/jeda/selesai, suara (WebAudio), layar penuh, jeda otomatis saat tab
// disembunyikan, rekor + "terakhir dimainkan" di localStorage, dan gerbang email:
// setelah data-gate detik bermain (total semua game di browser ini), game dijeda dan meminta email (POST /api/game-email).
//
// Iklan langsung (sponsor, diatur di CMS): popup [data-ov="ad"] muncul saat pemain menekan "Main lagi" setelah setiap
// data-every kali game over (dan minimal AD_GAP detik bermain sejak popup terakhir), tombol lewati aktif setelah data-skip
// detik. Tidak pernah memotong ronde yang sedang berjalan. Tayang (≥50% terlihat selama 1 detik) dan klik dikirim ke
// POST /api/ad-event. Slot dengan data-ends (YYYY-MM-DD, WIB) yang sudah lewat disembunyikan.
(function () {
  'use strict';
  var root = document.querySelector('[data-player]');
  if (!root) return;

  // ---------- storage (localStorage bisa diblokir: mode privat Safari, cookie diblokir)
  function load(k, fallback) {
    try {
      var v = localStorage.getItem(k);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }
  function save(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) {}
  }

  var ds = root.dataset;
  var slug = ds.slug;
  var W = +ds.w;
  var H = +ds.h;
  var GATE = +ds.gate || 300;
  var lower = ds.lower === '1';
  var canvas = root.querySelector('[data-canvas]');
  var ctx = canvas.getContext('2d');
  var $ = function (s) { return root.querySelector(s); };
  var hudScore = $('[data-hud-score]');
  var hudBest = $('[data-hud-best]');
  var hudExtraWrap = $('[data-hud-extra-wrap]');
  var hudExtraLabel = $('[data-hud-extra-label]');
  var hudExtra = $('[data-hud-extra]');
  var overlays = {};
  [].forEach.call(root.querySelectorAll('[data-ov]'), function (el) { overlays[el.getAttribute('data-ov')] = el; });

  var KEY_BEST = 'gz-best-' + slug;
  var best = load(KEY_BEST, null);
  var played = +load('gz-play', 0) || 0; // detik, total semua game
  var emailOk = !!load('gz-email', false);
  var muted = !!load('gz-mute', false);

  var state = 'idle'; // idle | run | pause | over | gate | ad
  var gatedFrom = null; // state sebelum gerbang email muncul ('idle' = sebelum mulai, 'run' = di tengah main)
  var score = 0;
  var game = null;
  var held = {};

  function fmt(n) { return n === null || n === undefined ? '-' : Number(n).toLocaleString('id-ID'); }
  hudBest.textContent = fmt(best);

  // ---------- kanvas HiDPI: ukuran logis W x H tetap, piksel nyata mengikuti lebar tampilan
  var scale = 1;
  function resize() {
    var r = canvas.getBoundingClientRect();
    if (!r.width) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    scale = (r.width / W) * dpr;
    canvas.width = Math.round(W * scale);
    canvas.height = Math.round(H * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (game) game.draw();
  }
  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);

  // ---------- suara: bunyi pendek sintetis (tanpa file audio)
  var audio = null;
  var SFX = {
    point: [660, 0.07, 'square', 880],
    coin: [880, 0.12, 'square', 1320],
    hit: [220, 0.06, 'square', 180],
    jump: [330, 0.12, 'triangle', 620],
    flip: [520, 0.05, 'triangle', 520],
    power: [440, 0.25, 'sawtooth', 990],
    lose: [300, 0.3, 'sawtooth', 90],
    over: [392, 0.5, 'triangle', 98],
    win: [523, 0.45, 'triangle', 1046],
  };
  function sfx(name) {
    if (muted || !SFX[name]) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === 'suspended') audio.resume();
      var s = SFX[name];
      var t = audio.currentTime;
      var o = audio.createOscillator();
      var g = audio.createGain();
      o.type = s[2];
      o.frequency.setValueAtTime(s[0], t);
      o.frequency.exponentialRampToValueAtTime(s[3], t + s[1]);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + s[1]);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + s[1] + 0.02);
    } catch (e) {}
  }
  var soundBtn = $('[data-act="sound"]');
  function setMuted(m) {
    muted = m;
    save('gz-mute', m);
    soundBtn.setAttribute('aria-pressed', String(!m));
    soundBtn.classList.toggle('is-off', m);
  }
  setMuted(muted);

  // ---------- overlay & status
  function show(name) {
    for (var k in overlays) overlays[k].hidden = k !== name;
    root.setAttribute('data-state', state);
  }

  function setScore(n) {
    score = n;
    hudScore.textContent = fmt(n);
  }

  var api = {
    W: W,
    H: H,
    ctx: ctx,
    held: function (b) { return !!held[b]; },
    score: setScore,
    getScore: function () { return score; },
    extra: function (label, value) {
      hudExtraWrap.hidden = false;
      hudExtraLabel.textContent = label;
      hudExtra.textContent = value;
    },
    sfx: sfx,
    over: function (finalScore, opts) { finish(finalScore === undefined ? score : finalScore, opts || {}); },
    running: function () { return state === 'run'; },
  };

  // ---------- alur permainan
  function remember() {
    var recent = load('gz-recent', []);
    if (!Array.isArray(recent)) recent = [];
    recent = [slug].concat(recent.filter(function (s) { return s !== slug; })).slice(0, 8);
    save('gz-recent', recent);
  }

  function needGate() { return !emailOk && played >= GATE; }

  // ---------- iklan sponsor
  function expired(el) {
    var end = el && el.getAttribute('data-ends');
    return !!end && Date.now() > Date.parse(end + 'T23:59:59+07:00');
  }
  function adEvent(el, slot, ev) {
    var body = JSON.stringify({ slot: slot, ev: ev, campaign: (el && el.getAttribute('data-campaign')) || '' });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/ad-event', body)) return;
    } catch (e) {}
    try { fetch('/api/ad-event', { method: 'POST', body: body, keepalive: true }); } catch (e) {}
  }
  [].forEach.call(document.querySelectorAll('[data-sponsor]'), function (el) {
    if (!expired(el)) return;
    var aside = el.closest('.gp-aside');
    el.remove();
    if (aside && !aside.children.length) {
      aside.remove();
      var stage = document.querySelector('.gp-stage--aside');
      if (stage) stage.classList.remove('gp-stage--aside');
    }
  });
  // Tayang terlihat: minimal separuh iklan di layar selama 1 detik, sekali per muat halaman.
  var views = document.querySelectorAll('[data-sp-view]');
  if (views.length && 'IntersectionObserver' in window) {
    var timers = new Map();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var el = en.target;
        if (en.isIntersecting && el.offsetWidth) {
          if (!timers.has(el)) timers.set(el, setTimeout(function () {
            io.unobserve(el);
            adEvent(el, el.getAttribute('data-sp-view'), 'view');
          }, 1000));
        } else if (timers.has(el)) {
          clearTimeout(timers.get(el));
          timers.delete(el);
        }
      });
    }, { threshold: 0.5 });
    [].forEach.call(views, function (el) { io.observe(el); });
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-sp-click]');
    if (a) adEvent(a.closest('[data-campaign]'), a.getAttribute('data-sp-click'), 'click');
  });

  var adOv = overlays.ad || null;
  if (adOv && expired(adOv)) {
    adOv.remove();
    delete overlays.ad;
    adOv = null;
  }
  var AD_EVERY = adOv ? Math.max(1, +adOv.getAttribute('data-every') || 3) : 0;
  var AD_SKIP = adOv ? Math.max(3, +adOv.getAttribute('data-skip') || 5) : 0;
  var AD_GAP = 60; // detik bermain minimal antar-popup
  var roundsSinceAd = 0;
  var lastAdAt = -Infinity;
  var adDue = false;
  var adTimer = null;
  function queueAd() {
    if (!adOv) return;
    roundsSinceAd++;
    if (roundsSinceAd < AD_EVERY || played - lastAdAt < AD_GAP) return;
    adDue = true;
    var img = adOv.querySelector('img[data-src]');
    if (img && !img.src) img.src = img.getAttribute('data-src'); // muat lebih dulu, saat pemain melihat skor
  }
  function openAd() {
    adDue = false;
    roundsSinceAd = 0;
    lastAdAt = played;
    state = 'ad';
    held = {};
    show('ad');
    adEvent(adOv, 'game_popup', 'view');
    var btn = adOv.querySelector('[data-act="ad-skip"]');
    var left = AD_SKIP;
    btn.disabled = true;
    btn.innerHTML = 'Lewati dalam <b data-ad-count>' + left + '</b>';
    clearInterval(adTimer);
    adTimer = setInterval(function () {
      if (document.hidden) return; // hitungan berhenti saat tab disembunyikan
      left--;
      if (left > 0) {
        btn.querySelector('[data-ad-count]').textContent = left;
        return;
      }
      clearInterval(adTimer);
      btn.disabled = false;
      btn.textContent = 'Lanjut main ›';
      if (state === 'ad') btn.focus({ preventScroll: true });
    }, 1000);
  }
  function closeAd() {
    if (state !== 'ad' || adOv.querySelector('[data-act="ad-skip"]').disabled) return;
    clearInterval(adTimer);
    state = 'idle';
    start();
  }

  function start() {
    if (!game || state === 'ad') return;
    if (needGate()) return openGate('idle');
    if (adDue) return openAd();
    game.reset();
    setScore(score);
    state = 'run';
    show(null);
    remember();
    canvas.focus({ preventScroll: true });
    // Pastikan seluruh pemutar terlihat saat mulai (di HP judul halaman bisa mendorongnya ke bawah layar).
    var r = root.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight) root.scrollIntoView({ block: 'start', behavior: 'smooth' }); // scroll-margin-top di CSS = tinggi header
    last = 0;
  }

  function pause() {
    if (state !== 'run') return;
    state = 'pause';
    held = {};
    show('pause');
  }

  function resume() {
    if (state !== 'pause') return;
    if (needGate()) return openGate('run');
    state = 'run';
    show(null);
    canvas.focus({ preventScroll: true });
    last = 0;
  }

  function finish(final, opts) {
    if (state !== 'run') return;
    state = 'over';
    held = {};
    setScore(final);
    // Skor 0 tidak dihitung rekor untuk game "makin tinggi makin baik".
    var better = best === null ? lower || final > 0 : lower ? final < best : final > best;
    if (opts.noRecord) better = false;
    if (better) {
      best = final;
      save(KEY_BEST, best);
      hudBest.textContent = fmt(best);
    }
    sfx(opts.win ? 'win' : 'over');
    queueAd();
    $('[data-ov="over"] .gp-ov__kicker').textContent = opts.win ? 'Selesai!' : 'Game over';
    $('[data-over-score]').textContent = fmt(final);
    $('[data-over-best]').textContent = better ? 'Rekor baru! 🎉' : best === null ? 'Coba lagi, kamu pasti bisa!' : 'Rekor kamu: ' + fmt(best);
    var share = $('[data-act="share"]');
    var text = ds.scoreLabel + ' ' + fmt(final) + ' di ' + ds.name + '! Bisa kalahkan? Main gratis: ' + ds.url + '?utm_source=whatsapp&utm_medium=share';
    share.href = 'https://wa.me/?text=' + encodeURIComponent(text);
    share.setAttribute('data-text', text);
    show('over');
    var btn = $('[data-ov="over"] [data-act="restart"]');
    setTimeout(function () { if (state === 'over') btn.focus({ preventScroll: true }); }, 400);
  }

  // ---------- gerbang email
  var gateForm = $('[data-gate-form]');
  var gateMsg = $('[data-gate-msg]');
  function openGate(from) {
    gatedFrom = from;
    state = 'gate';
    held = {};
    show('gate');
    setTimeout(function () { gateForm.email.focus({ preventScroll: true }); }, 50);
  }
  function passGate() {
    emailOk = true;
    adDue = false; // baru saja mengisi email: jangan langsung disambut iklan
    var from = gatedFrom;
    gatedFrom = null;
    if (from === 'run') {
      state = 'pause';
      resume();
    } else {
      state = 'idle';
      start();
    }
  }
  gateForm.addEventListener('submit', function (e) {
    e.preventDefault();
    var email = gateForm.email.value.trim();
    gateMsg.textContent = '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 254) {
      gateMsg.textContent = 'Tulis alamat email yang valid, misalnya nama@gmail.com.';
      gateForm.email.focus();
      return;
    }
    if (!gateForm.consent.checked) {
      gateMsg.textContent = 'Centang persetujuan dulu untuk lanjut main.';
      return;
    }
    var btn = gateForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Menyimpan…';
    fetch('/api/game-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: email, consent: true, game: slug, seconds: Math.round(played), website: gateForm.website.value }),
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (body) { return { status: r.status, body: body }; });
      })
      .then(function (r) {
        if (r.status >= 200 && r.status < 300) {
          save('gz-email', true);
          passGate();
        } else if (r.status >= 400 && r.status < 500) {
          gateMsg.textContent = (r.body && r.body.error) || 'Email belum bisa disimpan. Coba lagi.';
        } else {
          // Server bermasalah: jangan hukum pemain. Lanjut main di sesi ini, minta lagi lain kali.
          passGate();
        }
      })
      .catch(function () { passGate(); })
      .then(function () {
        btn.disabled = false;
        btn.textContent = 'Lanjut main';
      });
  });

  // ---------- tombol di UI
  function fullscreen() {
    var doc = document;
    var fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (fsEl) return (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc);
    if (root.classList.contains('gp--full')) {
      root.classList.remove('gp--full');
      document.documentElement.classList.remove('gp-lock');
      return;
    }
    var req = root.requestFullscreen || root.webkitRequestFullscreen;
    if (req) {
      var p = req.call(root);
      if (p && p.catch) p.catch(fallbackFull);
    } else fallbackFull();
  }
  function fallbackFull() {
    // iPhone Safari tidak mendukung fullscreen elemen: tampilkan pemutar menutupi layar.
    root.classList.add('gp--full');
    document.documentElement.classList.add('gp-lock');
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'start') start();
    else if (act === 'resume') resume();
    else if (act === 'restart') { state = 'idle'; start(); }
    else if (act === 'pause') (state === 'run' ? pause : resume)();
    else if (act === 'sound') setMuted(!muted);
    else if (act === 'fullscreen') fullscreen();
    else if (act === 'ad-skip') closeAd();
    else if (act === 'share' && navigator.share) {
      e.preventDefault();
      navigator.share({ title: ds.name, text: b.getAttribute('data-text') || ds.name, url: ds.url }).catch(function () {});
    }
  });

  // ---------- input: keyboard
  var KEYMAP = {
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    Space: 'a', Enter: 'a', KeyU: 'a',
  };
  function press(b) {
    if (state !== 'run' || !game) return;
    if (!held[b]) {
      held[b] = true;
      if (game.press) game.press(b);
    }
  }
  function release(b) {
    if (!held[b]) return;
    held[b] = false;
    if (game && game.release && state === 'run') game.release(b);
  }
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    var inPlayer = root.contains(t);
    var code = e.code;
    if (state === 'ad') {
      if (code === 'Escape') closeAd();
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (state === 'run') { pause(); e.preventDefault(); }
      else if (state === 'pause' && code === 'KeyP') resume();
      return;
    }
    if (code === 'KeyM' && inPlayer) return setMuted(!muted);
    if (code === 'KeyF' && inPlayer) return fullscreen();
    if ((state === 'idle' || state === 'over') && (code === 'Space' || code === 'Enter') && inPlayer && !(t && t.closest && t.closest('a,button'))) {
      e.preventDefault();
      state = 'idle';
      return start();
    }
    var b = KEYMAP[code];
    if (!b || state !== 'run') return;
    e.preventDefault(); // panah/spasi tidak menggulir halaman selama main
    if (!e.repeat) press(b);
  });
  document.addEventListener('keyup', function (e) {
    var b = KEYMAP[e.code];
    if (b) release(b);
  });

  // ---------- input: tombol sentuh di bawah layar
  var pad = $('[data-pad]');
  if (pad) {
    pad.addEventListener('pointerdown', function (e) {
      var b = e.target.closest('[data-btn]');
      if (!b) return;
      e.preventDefault();
      if (state === 'idle' || state === 'over') { state = 'idle'; start(); return; }
      if (b.setPointerCapture) b.setPointerCapture(e.pointerId);
      b.classList.add('is-down');
      press(b.getAttribute('data-btn'));
    });
    var up = function (e) {
      var b = e.target.closest('[data-btn]');
      if (!b) return;
      b.classList.remove('is-down');
      release(b.getAttribute('data-btn'));
    };
    pad.addEventListener('pointerup', up);
    pad.addEventListener('pointercancel', up);
    pad.addEventListener('lostpointercapture', up);
    pad.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  // ---------- input: pointer & swipe di kanvas
  var swipe = null;
  function pos(e) {
    var r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * W) / r.width, y: ((e.clientY - r.top) * H) / r.height };
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (state === 'idle' || state === 'over') return;
    if (state !== 'run') return;
    e.preventDefault();
    canvas.focus({ preventScroll: true });
    if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    var p = pos(e);
    swipe = { x: p.x, y: p.y, t: Date.now() };
    if (game.pointer) game.pointer('down', p.x, p.y);
  });
  canvas.addEventListener('pointermove', function (e) {
    if (state !== 'run' || !game.pointer) return;
    if (e.pointerType === 'mouse' || swipe) {
      var p = pos(e);
      game.pointer(swipe ? 'drag' : 'move', p.x, p.y);
    }
  });
  function endPointer(e) {
    if (!swipe) return;
    var p = pos(e);
    var dx = p.x - swipe.x;
    var dy = p.y - swipe.y;
    var dist = Math.max(Math.abs(dx), Math.abs(dy));
    if (state === 'run' && game.swipe && dist > Math.min(W, H) * 0.06 && Date.now() - swipe.t < 700) {
      var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      if (game.press) game.press(dir);
      if (game.release) game.release(dir);
    }
    if (state === 'run' && game.pointer) game.pointer('up', p.x, p.y);
    swipe = null;
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', function () { swipe = null; });

  // ---------- input: gamepad (D-pad/analog = arah, A/X = aksi, Start = jeda)
  var padPrev = {};
  function pollGamepad() {
    var gps = navigator.getGamepads ? navigator.getGamepads() : [];
    var gp = null;
    for (var i = 0; i < gps.length; i++) if (gps[i]) { gp = gps[i]; break; }
    if (!gp) return;
    var bt = function (n) { return !!(gp.buttons[n] && gp.buttons[n].pressed); };
    var ax = function (n) { return gp.axes[n] || 0; };
    var now = {
      up: bt(12) || ax(1) < -0.5,
      down: bt(13) || ax(1) > 0.5,
      left: bt(14) || ax(0) < -0.5,
      right: bt(15) || ax(0) > 0.5,
      a: bt(0) || bt(2),
      start: bt(9),
    };
    for (var k in now) {
      if (now[k] && !padPrev[k]) {
        if (state === 'ad') { if (k === 'a' || k === 'start') closeAd(); }
        else if (k === 'start') (state === 'run' ? pause : state === 'pause' ? resume : start)();
        else if (k === 'a' && (state === 'idle' || state === 'over')) { state = 'idle'; start(); }
        else if (k === 'a' && state === 'pause') resume();
        else press(k);
      } else if (!now[k] && padPrev[k] && k !== 'start') release(k);
    }
    padPrev = now;
  }
  var gamepads = 0;
  window.addEventListener('gamepadconnected', function () { gamepads++; });
  window.addEventListener('gamepaddisconnected', function () { gamepads = Math.max(0, gamepads - 1); });

  // ---------- jeda otomatis
  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);

  // ---------- loop
  var last = 0;
  var unsaved = 0;
  function frame(t) {
    requestAnimationFrame(frame);
    if (gamepads) pollGamepad();
    if (state !== 'run' || !game) { last = 0; return; }
    var dt = last ? Math.min((t - last) / 1000, 0.05) : 1 / 60;
    last = t;
    played += dt;
    unsaved += dt;
    if (unsaved >= 2) { save('gz-play', Math.round(played)); unsaved = 0; }
    if (needGate()) {
      save('gz-play', Math.round(played));
      return openGate('run');
    }
    game.update(dt);
    if (state === 'run' || state === 'over') game.draw();
  }

  // ---------- pendaftaran game
  window.GZ = {
    register: function (factory) {
      var g = factory(api);
      g.reset(); // sebelum draw pertama: resize() menggambar ulang game
      game = g;
      setScore(0);
      resize();
      game.draw();
      show('start');
      requestAnimationFrame(frame);
    },
  };
})();
