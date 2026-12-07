// /game-online: layar beranda ala konsol. Tile di rail bisa dipilih dengan hover, fokus, tombol panah, atau stik (D-pad/analog);
// panel di bawahnya menampilkan game terpilih dan art latar berganti (crossfade). Enter / tombol A membuka game.
// Status bar: jam dan indikator stik tersambung.
// Juga: rekor tiap game dan "terakhir dimainkan" dari localStorage (ditulis oleh game-shell.js), dan filter tag daftar game.
(function () {
  'use strict';
  function load(k, fallback) {
    try {
      var v = localStorage.getItem(k);
      return v === null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }
  // /game-online (id) atau /en/games (en).
  var EN = document.documentElement.lang === 'en';
  function fmt(n) { return Number(n).toLocaleString(EN ? 'en-US' : 'id-ID'); }

  var consoleEl = document.querySelector('[data-console]');
  var rail = document.querySelector('[data-rail]');
  if (!consoleEl || !rail) return;
  var tiles = [].slice.call(rail.querySelectorAll('[data-tile]'));
  var $ = function (s) { return consoleEl.querySelector(s); };
  var stage = {
    tags: $('[data-stage-tags]'),
    name: $('[data-stage-name]'),
    tagline: $('[data-stage-tagline]'),
    best: $('[data-stage-best]'),
    play: $('[data-stage-play]'),
    playName: $('[data-stage-play-name]'),
    players: $('[data-stage-players]'),
    minutes: $('[data-stage-minutes]'),
    party: $('[data-stage-party]'),
  };
  var arts = [].slice.call(consoleEl.querySelectorAll('[data-bg-art]'));
  var blur = $('[data-bg-blur]');
  var artOn = 0;
  function setArt(slug) {
    var src = '/images/games/' + slug + '-1024.webp';
    if (arts[artOn].getAttribute('src') === src) return;
    var next = arts[1 - artOn];
    var show = function () {
      arts[artOn].classList.remove('is-on');
      next.classList.add('is-on');
      artOn = 1 - artOn;
      if (blur) blur.src = '/images/games/' + slug + '-256.webp';
    };
    next.onload = show;
    next.src = src;
    if (next.complete && next.naturalWidth) { next.onload = null; show(); }
  }
  var current = 0;

  function bestOf(tile) {
    var b = load('gz-best-' + tile.getAttribute('data-slug'), null);
    return b === null ? null : (EN ? 'Your best ' + tile.getAttribute('data-score-label').toLowerCase() + ': ' : tile.getAttribute('data-score-label') + ' terbaikmu: ') + fmt(b);
  }

  function select(i, focus) {
    if (i < 0 || i >= tiles.length) return;
    var prev = tiles[current];
    prev.removeAttribute('data-selected');
    var pa = prev.querySelector('a');
    pa.tabIndex = -1;
    pa.removeAttribute('aria-current');
    current = i;
    var t = tiles[i];
    var a = t.querySelector('a');
    t.setAttribute('data-selected', '');
    a.tabIndex = 0;
    a.setAttribute('aria-current', 'true');
    if (focus) a.focus({ preventScroll: true });
    // Gulir rail secara horizontal saja (scrollIntoView juga menggulir halaman, mengganggu saat halaman dibuka).
    var left = t.offsetLeft - (rail.clientWidth - t.offsetWidth) / 2;
    if (rail.scrollTo) rail.scrollTo({ left: left, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    else rail.scrollLeft = left;
    consoleEl.style.setProperty('--gc', t.getAttribute('data-color'));
    consoleEl.style.setProperty('--gc2', t.getAttribute('data-color2'));
    stage.tags.textContent = t.getAttribute('data-tags');
    stage.name.textContent = t.getAttribute('data-name');
    stage.tagline.textContent = t.getAttribute('data-tagline');
    stage.play.href = a.getAttribute('href');
    stage.playName.textContent = t.getAttribute('data-name');
    stage.players.textContent = t.getAttribute('data-players');
    stage.minutes.textContent = t.getAttribute('data-minutes');
    stage.party.hidden = !t.hasAttribute('data-party');
    setArt(t.getAttribute('data-slug'));
    var b = bestOf(t);
    stage.best.hidden = !b;
    stage.best.textContent = b || '';
    consoleEl.classList.remove('is-swap');
    void consoleEl.offsetWidth; // ulang animasi ganti game
    consoleEl.classList.add('is-swap');
  }

  tiles.forEach(function (t, i) {
    t.addEventListener('mouseenter', function () { if (matchMedia('(hover: hover)').matches) select(i, false); });
    t.querySelector('a').addEventListener('focus', function () { if (current !== i) select(i, false); });
  });
  rail.addEventListener('keydown', function (e) {
    var k = e.key;
    var next = k === 'ArrowRight' ? current + 1 : k === 'ArrowLeft' ? current - 1 : k === 'Home' ? 0 : k === 'End' ? tiles.length - 1 : null;
    if (next === null) return;
    e.preventDefault();
    select(Math.max(0, Math.min(tiles.length - 1, next)), true);
  });

  // Game terakhir dimainkan: diberi label dan langsung terpilih (seperti "lanjutkan" di menu konsol).
  var recent = load('gz-recent', []);
  if (Array.isArray(recent) && recent.length) {
    var idx = -1;
    tiles.forEach(function (t, i) { if (t.getAttribute('data-slug') === recent[0]) idx = i; });
    if (idx > -1) {
      tiles[idx].querySelector('[data-recent]').hidden = false;
      select(idx, false);
    }
  } else {
    var b0 = bestOf(tiles[0]);
    if (b0) { stage.best.hidden = false; stage.best.textContent = b0; }
  }

  // Rekor di kartu daftar game.
  [].forEach.call(document.querySelectorAll('[data-best]'), function (el) {
    var b = load('gz-best-' + el.getAttribute('data-best'), null);
    if (b === null) return;
    el.hidden = false;
    el.textContent = (EN ? 'Best ' + el.getAttribute('data-score-label').toLowerCase() : el.getAttribute('data-score-label') + ' terbaik') + ': ' + fmt(b);
  });

  // Stik: D-pad/analog kiri-kanan pindah game, A/X atau Start buka game.
  var prev = {};
  var polling = false;
  function poll() {
    var gps = navigator.getGamepads ? navigator.getGamepads() : [];
    var gp = null;
    for (var i = 0; i < gps.length; i++) if (gps[i]) { gp = gps[i]; break; }
    if (!gp) { polling = false; return; }
    var bt = function (n) { return !!(gp.buttons[n] && gp.buttons[n].pressed); };
    var now = { l: bt(14) || gp.axes[0] < -0.5, r: bt(15) || gp.axes[0] > 0.5, a: bt(0) || bt(2) || bt(9) };
    if (now.l && !prev.l) select(Math.max(0, current - 1), true);
    if (now.r && !prev.r) select(Math.min(tiles.length - 1, current + 1), true);
    if (now.a && !prev.a) location.href = tiles[current].querySelector('a').href;
    prev = now;
    requestAnimationFrame(poll);
  }
  var padIcon = $('[data-pad-status]');
  window.addEventListener('gamepaddisconnected', function () {
    var any = [].some.call(navigator.getGamepads ? navigator.getGamepads() : [], Boolean);
    if (!any && padIcon) padIcon.hidden = true;
  });
  window.addEventListener('gamepadconnected', function () {
    consoleEl.classList.add('has-pad');
    if (padIcon) padIcon.hidden = false;
    if (!polling) { polling = true; requestAnimationFrame(poll); }
  });

  // Jam di status bar (seperti menu konsol), diperbarui tiap menit.
  var clock = $('[data-clock]');
  function tick() {
    var d = new Date();
    clock.textContent = d.toLocaleTimeString(EN ? 'en-US' : 'id-ID', { hour: '2-digit', minute: '2-digit' });
    clock.setAttribute('datetime', d.toISOString());
    setTimeout(tick, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()));
  }
  if (clock) tick();

  // Filter tag di daftar semua game.
  var bar = document.querySelector('[data-game-filter]');
  if (bar) {
    var cards = [].slice.call(document.querySelectorAll('[data-game-card]'));
    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-tag]');
      if (!btn) return;
      var tag = btn.getAttribute('data-tag');
      [].forEach.call(bar.querySelectorAll('[data-tag]'), function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
      cards.forEach(function (c) { c.hidden = !!tag && (' ' + c.getAttribute('data-tags') + ' ').indexOf(' ' + tag + ' ') < 0; });
    });
  }
})();
