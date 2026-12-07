// Gabung Angka: papan 4x4. Geser = semua petak meluncur; dua petak sama yang bertemu bergabung (nilai x2, masuk skor).
// Setiap geseran yang mengubah papan memunculkan petak 2 (90%) atau 4. U / tombol aksi = batalkan satu langkah.
GZ.register(function (api) {
  var N = 4;
  var ctx = api.ctx;
  var PAD = 12;
  var CELL = (api.W - PAD * (N + 1)) / N;
  var grid, score, undo, pop, maxTile;

  function empty() {
    var out = [];
    for (var i = 0; i < N * N; i++) if (!grid[i]) out.push(i);
    return out;
  }
  function spawn() {
    var e = empty();
    if (!e.length) return;
    var i = e[(Math.random() * e.length) | 0];
    grid[i] = Math.random() < 0.9 ? 2 : 4;
    pop[i] = 0.12;
  }
  function hud() {
    maxTile = Math.max.apply(null, grid);
    api.score(score);
    api.extra(api.L('Petak terbesar', 'Biggest tile'), maxTile);
  }

  function reset() {
    grid = [];
    pop = [];
    for (var i = 0; i < N * N; i++) { grid[i] = 0; pop[i] = 0; }
    score = 0;
    undo = null;
    spawn();
    spawn();
    hud();
  }

  // Indeks sel per baris searah geseran: elemen pertama = sisi tujuan.
  function lines(dir) {
    var out = [];
    for (var a = 0; a < N; a++) {
      var line = [];
      for (var b = 0; b < N; b++) {
        if (dir === 'left') line.push(a * N + b);
        else if (dir === 'right') line.push(a * N + (N - 1 - b));
        else if (dir === 'up') line.push(b * N + a);
        else line.push((N - 1 - b) * N + a);
      }
      out.push(line);
    }
    return out;
  }

  function canMove() {
    if (empty().length) return true;
    for (var r = 0; r < N; r++)
      for (var c = 0; c < N; c++) {
        var v = grid[r * N + c];
        if ((c < N - 1 && grid[r * N + c + 1] === v) || (r < N - 1 && grid[(r + 1) * N + c] === v)) return true;
      }
    return false;
  }

  function move(dir) {
    var before = grid.slice();
    var gained = 0;
    lines(dir).forEach(function (line) {
      var vals = line.map(function (i) { return grid[i]; }).filter(Boolean);
      var out = [];
      var merged = [];
      for (var k = 0; k < vals.length; k++) {
        if (k + 1 < vals.length && vals[k] === vals[k + 1]) {
          out.push(vals[k] * 2);
          merged.push(out.length - 1);
          gained += vals[k] * 2;
          k++;
        } else out.push(vals[k]);
      }
      line.forEach(function (idx, k2) {
        grid[idx] = out[k2] || 0;
        if (merged.indexOf(k2) > -1) pop[idx] = 0.16;
      });
    });
    var changed = grid.some(function (v, i) { return v !== before[i]; });
    if (!changed) return;
    undo = { grid: before, score: score };
    score += gained;
    api.sfx(gained ? 'point' : 'flip');
    spawn();
    hud();
    if (!canMove()) api.over(score);
  }

  function press(b) {
    if (b === 'a') {
      if (!undo) return;
      grid = undo.grid;
      score = undo.score;
      undo = null;
      api.sfx('hit');
      hud();
      return;
    }
    if (b === 'up' || b === 'down' || b === 'left' || b === 'right') move(b);
  }

  function update(dt) {
    for (var i = 0; i < pop.length; i++) if (pop[i] > 0) pop[i] = Math.max(0, pop[i] - dt);
  }

  var COLORS = {
    2: ['#ede9fe', '#3b0764'], 4: ['#ddd6fe', '#3b0764'], 8: ['#c4b5fd', '#3b0764'], 16: ['#a78bfa', '#fff'],
    32: ['#8b5cf6', '#fff'], 64: ['#7c3aed', '#fff'], 128: ['#facc15', '#422006'], 256: ['#f59e0b', '#fff'],
    512: ['#f97316', '#fff'], 1024: ['#ef4444', '#fff'], 2048: ['#22c55e', '#fff'],
  };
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
    ctx.fillStyle = '#1e1b4b';
    ctx.fillRect(0, 0, api.W, api.H);
    for (var i = 0; i < N * N; i++) {
      var r = (i / N) | 0;
      var c = i % N;
      var x = PAD + c * (CELL + PAD);
      var y = PAD + r * (CELL + PAD);
      ctx.fillStyle = 'rgba(255,255,255,0.07)';
      rr(x, y, CELL, CELL, 10);
      ctx.fill();
      var v = grid[i];
      if (!v) continue;
      var s = 1 + Math.sin((pop[i] / 0.16) * Math.PI) * 0.1;
      var col = COLORS[v] || ['#0f172a', '#facc15'];
      var cs = CELL * s;
      ctx.save();
      if (v >= 128) { ctx.shadowColor = col[0]; ctx.shadowBlur = 18; }
      ctx.fillStyle = col[0];
      rr(x + (CELL - cs) / 2, y + (CELL - cs) / 2, cs, cs, 10);
      ctx.fill();
      ctx.restore();
      var digits = String(v).length;
      ctx.fillStyle = col[1];
      ctx.font = 'bold ' + (digits < 3 ? 38 : digits < 4 ? 32 : 25) * s + 'px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(v, x + CELL / 2, y + CELL / 2 + 2);
    }
  }

  return { reset: reset, update: update, draw: draw, press: press, swipe: true };
});
