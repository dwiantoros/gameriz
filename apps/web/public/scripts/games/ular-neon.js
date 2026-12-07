// Ular Neon: ular di grid 20x20. Orb +10 (ular memanjang), koin emas +50 (hilang setelah 6 detik).
// Setiap 5 orb kecepatan naik. Menabrak dinding atau tubuh sendiri = selesai.
GZ.register(function (api) {
  var N = 20;
  var C = api.W / N;
  var ctx = api.ctx;
  var snake, dir, queue, food, coin, step, acc, eaten, score, pulse;

  function free() {
    for (;;) {
      var p = { x: (Math.random() * N) | 0, y: (Math.random() * N) | 0 };
      var hit = snake.some(function (s) { return s.x === p.x && s.y === p.y; }) || (food && food.x === p.x && food.y === p.y);
      if (!hit) return p;
    }
  }

  function reset() {
    snake = [{ x: 6, y: 10 }, { x: 5, y: 10 }, { x: 4, y: 10 }];
    dir = { x: 1, y: 0 };
    queue = [];
    food = null;
    food = free();
    coin = null;
    step = 0.13;
    acc = 0;
    eaten = 0;
    score = 0;
    pulse = 0;
    api.score(0);
    api.extra(api.L('Panjang', 'Length'), snake.length);
  }

  var DIRS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  function press(b) {
    var d = DIRS[b];
    if (!d) return;
    var lastDir = queue.length ? queue[queue.length - 1] : dir;
    if (d.x === -lastDir.x && d.y === -lastDir.y) return; // tidak bisa putar balik langsung
    if (d.x === lastDir.x && d.y === lastDir.y) return;
    if (queue.length < 2) queue.push(d);
  }

  function tick() {
    if (queue.length) dir = queue.shift();
    var h = { x: snake[0].x + dir.x, y: snake[0].y + dir.y };
    var growing = food.x === h.x && food.y === h.y;
    var body = growing ? snake : snake.slice(0, -1);
    if (h.x < 0 || h.y < 0 || h.x >= N || h.y >= N || body.some(function (s) { return s.x === h.x && s.y === h.y; })) {
      api.sfx('lose');
      api.over(score);
      return;
    }
    snake.unshift(h);
    if (growing) {
      score += 10;
      eaten++;
      api.sfx('point');
      food = free();
      if (eaten % 5 === 0) step = Math.max(0.065, step - 0.01);
      if (!coin && Math.random() < 0.3) coin = { p: free(), t: 6 };
    } else snake.pop();
    if (coin && coin.p.x === h.x && coin.p.y === h.y) {
      score += 50;
      api.sfx('coin');
      coin = null;
    }
    api.score(score);
    api.extra(api.L('Panjang', 'Length'), snake.length);
  }

  function update(dt) {
    pulse += dt;
    if (coin && (coin.t -= dt) <= 0) coin = null;
    acc += dt;
    while (acc >= step && api.running()) {
      acc -= step;
      tick();
    }
  }

  function glowCircle(x, y, r, color) {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function draw() {
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, api.W, api.H);
    ctx.strokeStyle = 'rgba(34, 211, 165, 0.07)';
    ctx.lineWidth = 1;
    for (var i = 1; i < N; i++) {
      ctx.beginPath();
      ctx.moveTo(i * C, 0);
      ctx.lineTo(i * C, api.H);
      ctx.moveTo(0, i * C);
      ctx.lineTo(api.W, i * C);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(34, 211, 165, 0.5)';
    ctx.lineWidth = 2;
    ctx.strokeRect(1, 1, api.W - 2, api.H - 2);

    glowCircle(food.x * C + C / 2, food.y * C + C / 2, C * 0.3 + Math.sin(pulse * 6) * 1.2, '#6ee7b7');
    if (coin && (coin.t > 2 || Math.floor(coin.t * 6) % 2 === 0)) {
      glowCircle(coin.p.x * C + C / 2, coin.p.y * C + C / 2, C * 0.38, '#facc15');
      ctx.fillStyle = '#a16207';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', coin.p.x * C + C / 2, coin.p.y * C + C / 2 + 1);
    }

    ctx.save();
    ctx.shadowColor = '#22d3a5';
    ctx.shadowBlur = 12;
    for (var s = snake.length - 1; s >= 0; s--) {
      var seg = snake[s];
      var k = 1 - (s / snake.length) * 0.55;
      ctx.fillStyle = s === 0 ? '#a7f3d0' : 'rgba(34, 211, 165, ' + k + ')';
      var pad = s === 0 ? 1 : 2;
      ctx.fillRect(seg.x * C + pad, seg.y * C + pad, C - pad * 2, C - pad * 2);
    }
    ctx.restore();
    // mata
    var h = snake[0];
    ctx.fillStyle = '#052e2b';
    var ex = dir.y !== 0 ? [0.3, 0.7] : [dir.x > 0 ? 0.68 : 0.32, dir.x > 0 ? 0.68 : 0.32];
    var ey = dir.x !== 0 ? [0.3, 0.7] : [dir.y > 0 ? 0.68 : 0.32, dir.y > 0 ? 0.68 : 0.32];
    for (var e = 0; e < 2; e++) ctx.fillRect(h.x * C + ex[e] * C - 2, h.y * C + ey[e] * C - 2, 4, 4);
  }

  return { reset: reset, update: update, draw: draw, press: press, swipe: true };
});
