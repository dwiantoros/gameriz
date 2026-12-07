// Ingat Kartu: 16 kartu = 8 pasang simbol gaming. Buka dua kartu per langkah; cocok = tetap terbuka.
// Skor = jumlah langkah (makin sedikit makin baik). Kontrol: klik/ketuk, atau panah + Enter/spasi.
GZ.register(function (api) {
  var COLS = 4;
  var ROWS = 4;
  var G = 12;
  var ctx = api.ctx;
  var CW = (api.W - G * (COLS + 1)) / COLS;
  var CH = (api.H - G * (ROWS + 1)) / ROWS;
  var SYMBOLS = ['🎮', '👾', '🕹️', '🏆', '💎', '⚡', '🔥', '🎯'];
  var EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  var cards, picked, moves, wait, cursor, showCursor, time, done, endT;

  function reset() {
    var deck = SYMBOLS.concat(SYMBOLS);
    for (var i = deck.length - 1; i > 0; i--) {
      var j = (Math.random() * (i + 1)) | 0;
      var tmp = deck[i];
      deck[i] = deck[j];
      deck[j] = tmp;
    }
    cards = deck.map(function (s) { return { s: s, open: false, done: false, a: 0, shake: 0 }; });
    picked = [];
    moves = 0;
    wait = 0;
    cursor = 0;
    showCursor = false;
    time = 0;
    done = false;
    endT = 0;
    api.score(0);
    api.extra(api.L('Waktu', 'Time'), api.L('0 dtk', '0 s'));
  }

  function flip(i) {
    var c = cards[i];
    if (!c || c.open || c.done || wait > 0 || done) return;
    c.open = true;
    picked.push(i);
    api.sfx('flip');
    if (picked.length < 2) return;
    moves++;
    api.score(moves);
    var a = cards[picked[0]];
    var b = cards[picked[1]];
    if (a.s === b.s) {
      a.done = b.done = true;
      picked = [];
      api.sfx('point');
      if (cards.every(function (k) { return k.done; })) {
        done = true;
        endT = 0.6; // sempat melihat pasangan terakhir terbuka
      }
    } else {
      wait = 0.8;
      a.shake = b.shake = 0.3;
    }
  }

  function press(b) {
    showCursor = true;
    var r = (cursor / COLS) | 0;
    var c = cursor % COLS;
    if (b === 'left') c = (c + COLS - 1) % COLS;
    else if (b === 'right') c = (c + 1) % COLS;
    else if (b === 'up') r = (r + ROWS - 1) % ROWS;
    else if (b === 'down') r = (r + 1) % ROWS;
    else if (b === 'a') return flip(cursor);
    cursor = r * COLS + c;
  }

  function pointer(type, x, y) {
    if (type !== 'down') return;
    showCursor = false;
    var c = Math.floor((x - G / 2) / (CW + G));
    var r = Math.floor((y - G / 2) / (CH + G));
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
    cursor = r * COLS + c;
    flip(cursor);
  }

  function update(dt) {
    if (endT > 0 && (endT -= dt) <= 0) return api.over(moves, { win: true });
    if (!done) {
      time += dt;
      api.extra(api.L('Waktu', 'Time'), Math.floor(time) + api.L(' dtk', ' s'));
    }
    if (wait > 0 && (wait -= dt) <= 0) {
      picked.forEach(function (i) { cards[i].open = false; });
      picked = [];
    }
    cards.forEach(function (k) {
      var target = k.open || k.done ? 1 : 0;
      k.a += Math.sign(target - k.a) * Math.min(Math.abs(target - k.a), dt * 7);
      if (k.shake > 0) k.shake = Math.max(0, k.shake - dt);
    });
  }

  function rr(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function draw() {
    var g = ctx.createLinearGradient(0, 0, api.W, api.H);
    g.addColorStop(0, '#0c1d4a');
    g.addColorStop(1, '#0b0d17');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, api.W, api.H);
    cards.forEach(function (k, i) {
      var r = (i / COLS) | 0;
      var c = i % COLS;
      var x = G + c * (CW + G) + (k.shake ? Math.sin(k.shake * 60) * 3 : 0);
      var y = G + r * (CH + G);
      var sx = Math.abs(Math.cos(k.a * Math.PI));
      var face = k.a > 0.5;
      ctx.save();
      ctx.translate(x + CW / 2, y + CH / 2);
      ctx.scale(Math.max(0.02, sx), 1);
      if (face) {
        ctx.fillStyle = k.done ? '#ecfeff' : '#f8fafc';
        rr(-CW / 2, -CH / 2, CW, CH, 10);
        ctx.fill();
        ctx.strokeStyle = k.done ? '#22c55e' : '#38bdf8';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.font = Math.round(CW * 0.5) + 'px ' + EMOJI_FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#000';
        ctx.fillText(k.s, 0, 3);
      } else {
        var bg = ctx.createLinearGradient(-CW / 2, -CH / 2, CW / 2, CH / 2);
        bg.addColorStop(0, '#1d4ed8');
        bg.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = bg;
        rr(-CW / 2, -CH / 2, CW, CH, 10);
        ctx.fill();
        ctx.strokeStyle = 'rgba(56,189,248,0.6)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = 'rgba(56,189,248,0.35)';
        ctx.font = 'bold ' + Math.round(CW * 0.34) + 'px Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 2);
      }
      ctx.restore();
      if (showCursor && i === cursor) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3;
        rr(x - 4, y - 4, CW + 8, CH + 8, 13);
        ctx.stroke();
      }
    });
  }

  return { reset: reset, update: update, draw: draw, press: press, pointer: pointer };
});
