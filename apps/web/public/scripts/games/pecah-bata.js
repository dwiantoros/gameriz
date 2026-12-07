// Pecah Bata: papan memantulkan bola ke susunan bata. Bata biasa +10, bata gelap (2 pukulan) +25.
// Power-up: papan lebar 12 detik, nyawa tambahan. 3 nyawa; bersihkan semua bata = naik level (bola lebih cepat).
GZ.register(function (api) {
  var W = api.W;
  var H = api.H;
  var ctx = api.ctx;
  var COLS = 8;
  var BW = 52;
  var BH = 18;
  var GAP = 4;
  var LEFT = (W - (COLS * BW + (COLS - 1) * GAP)) / 2;
  var TOP = 70;
  var PY = H - 40;
  var COLORS = ['#ef4444', '#f97316', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#ec4899'];
  var paddle, ball, bricks, drops, lives, level, score, wideT, targetX, flash;

  // Susunan bata: 1 = biasa, 2 = gelap (2 pukulan), 0 = kosong.
  var LAYOUTS = [
    ['11111111', '11111111', '11111111', '11111111', '11111111'],
    ['00011000', '00111100', '01111110', '11122111', '11111111', '01111110'],
    ['21212121', '12121212', '21212121', '00000000', '11111111', '11111111'],
    ['11000011', '21100112', '11111111', '00122100', '11111111', '22000022'],
  ];
  function layout(lv) {
    if (lv <= LAYOUTS.length) return LAYOUTS[lv - 1];
    var rows = [];
    var n = Math.min(8, 5 + Math.floor(lv / 3));
    for (var r = 0; r < n; r++) {
      var row = '';
      for (var c = 0; c < COLS / 2; c++) row += Math.random() < 0.15 ? '0' : Math.random() < 0.25 + lv * 0.02 ? '2' : '1';
      rows.push(row + row.split('').reverse().join('')); // simetris
    }
    return rows;
  }

  function build() {
    bricks = [];
    layout(level).forEach(function (row, r) {
      row.split('').forEach(function (ch, c) {
        if (ch === '0') return;
        bricks.push({ x: LEFT + c * (BW + GAP), y: TOP + r * (BH + GAP), hp: +ch, max: +ch, color: COLORS[r % COLORS.length] });
      });
    });
  }

  function attach() {
    ball = { x: paddle.x, y: PY - 8, vx: 0, vy: 0, r: 7, stuck: true };
  }
  function speed() { return 320 + (level - 1) * 28; }
  function launch() {
    if (!ball.stuck) return;
    var a = (Math.random() * 0.6 - 0.3);
    ball.vx = speed() * Math.sin(a);
    ball.vy = -speed() * Math.cos(a);
    ball.stuck = false;
    api.sfx('flip');
  }

  function hud() {
    api.score(score);
    api.extra(api.L('Nyawa · Level', 'Lives · Level'), lives + ' · ' + level);
  }

  function reset() {
    paddle = { x: W / 2, w: 84 };
    targetX = null;
    lives = 3;
    level = 1;
    score = 0;
    wideT = 0;
    flash = 0;
    drops = [];
    build();
    attach();
    hud();
  }

  function press(b) {
    if (b === 'a' || b === 'up') launch();
  }
  function pointer(type, x) {
    targetX = x;
    if (type === 'up' && ball.stuck) launch();
  }

  function hitBrick(br) {
    br.hp--;
    if (br.hp > 0) {
      api.sfx('hit');
      return;
    }
    score += br.max === 2 ? 25 : 10;
    api.sfx('point');
    if (Math.random() < 0.12) drops.push({ x: br.x + BW / 2, y: br.y + BH / 2, type: Math.random() < 0.7 ? 'wide' : 'life' });
  }

  function step(dt) {
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    if (ball.x < ball.r) { ball.x = ball.r; ball.vx = Math.abs(ball.vx); }
    if (ball.x > W - ball.r) { ball.x = W - ball.r; ball.vx = -Math.abs(ball.vx); }
    if (ball.y < ball.r) { ball.y = ball.r; ball.vy = Math.abs(ball.vy); }
    // papan
    var pw = paddle.w;
    if (ball.vy > 0 && ball.y + ball.r >= PY && ball.y + ball.r <= PY + 14 && Math.abs(ball.x - paddle.x) <= pw / 2 + ball.r) {
      var hit = Math.max(-1, Math.min(1, (ball.x - paddle.x) / (pw / 2)));
      var ang = hit * 1.05; // maks ±60°
      var s = speed();
      ball.vx = s * Math.sin(ang);
      ball.vy = -s * Math.cos(ang);
      ball.y = PY - ball.r;
      api.sfx('hit');
    }
    // bata: satu tabrakan per sub-langkah, pantul di sisi dengan penetrasi terkecil
    for (var i = 0; i < bricks.length; i++) {
      var br = bricks[i];
      if (br.hp <= 0) continue;
      var nx = Math.max(br.x, Math.min(ball.x, br.x + BW));
      var ny = Math.max(br.y, Math.min(ball.y, br.y + BH));
      var dx = ball.x - nx;
      var dy = ball.y - ny;
      if (dx * dx + dy * dy > ball.r * ball.r) continue;
      var penX = Math.min(Math.abs(ball.x + ball.r - br.x), Math.abs(br.x + BW - (ball.x - ball.r)));
      var penY = Math.min(Math.abs(ball.y + ball.r - br.y), Math.abs(br.y + BH - (ball.y - ball.r)));
      if (penX < penY) ball.vx = ball.x < br.x + BW / 2 ? -Math.abs(ball.vx) : Math.abs(ball.vx);
      else ball.vy = ball.y < br.y + BH / 2 ? -Math.abs(ball.vy) : Math.abs(ball.vy);
      hitBrick(br);
      break;
    }
  }

  function update(dt) {
    flash = Math.max(0, flash - dt);
    if (wideT > 0 && (wideT -= dt) <= 0) paddle.w = 84;
    var mv = (api.held('right') ? 1 : 0) - (api.held('left') ? 1 : 0);
    if (mv) { paddle.x += mv * 460 * dt; targetX = null; }
    else if (targetX !== null) paddle.x += (targetX - paddle.x) * Math.min(1, dt * 18);
    paddle.x = Math.max(paddle.w / 2, Math.min(W - paddle.w / 2, paddle.x));

    if (ball.stuck) {
      ball.x = paddle.x;
      ball.y = PY - ball.r;
    } else {
      var n = Math.ceil((speed() * dt) / 4);
      for (var i = 0; i < n; i++) step(dt / n);
    }

    drops.forEach(function (d) { d.y += 150 * dt; });
    drops = drops.filter(function (d) {
      if (d.y > PY - 6 && d.y < PY + 16 && Math.abs(d.x - paddle.x) < paddle.w / 2 + 10) {
        api.sfx('power');
        if (d.type === 'wide') { paddle.w = 130; wideT = 12; }
        else lives = Math.min(5, lives + 1);
        return false;
      }
      return d.y < H + 20;
    });

    bricks = bricks.filter(function (b) { return b.hp > 0; });
    if (!bricks.length) {
      level++;
      score += 100;
      api.sfx('win');
      drops = [];
      flash = 0.6;
      build();
      attach();
    }
    if (ball.y - ball.r > H) {
      lives--;
      api.sfx('lose');
      if (lives <= 0) { hud(); return api.over(score); }
      paddle.w = 84;
      wideT = 0;
      attach();
    }
    hud();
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
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#1c0a0a');
    g.addColorStop(1, '#0b0d17');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    if (flash > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + flash * 0.3 + ')';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('LEVEL ' + level, 18, 24);
    ctx.textAlign = 'right';
    ctx.fillText(new Array(lives + 1).join('♥ '), W - 14, 24);

    bricks.forEach(function (b) {
      ctx.fillStyle = b.hp === 2 ? '#334155' : b.color;
      rr(b.x, b.y, BW, BH, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(b.x + 3, b.y + 3, BW - 6, 3);
      if (b.max === 2 && b.hp === 1) {
        ctx.strokeStyle = 'rgba(0,0,0,0.5)';
        ctx.beginPath();
        ctx.moveTo(b.x + 14, b.y + 2);
        ctx.lineTo(b.x + 22, b.y + 11);
        ctx.lineTo(b.x + 18, b.y + 16);
        ctx.stroke();
      }
    });

    drops.forEach(function (d) {
      ctx.fillStyle = d.type === 'wide' ? '#38bdf8' : '#f43f5e';
      rr(d.x - 13, d.y - 9, 26, 18, 9);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.type === 'wide' ? '↔' : '♥', d.x, d.y + 1);
    });

    ctx.save();
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#f97316';
    rr(paddle.x - paddle.w / 2, PY, paddle.w, 12, 6);
    ctx.fill();
    ctx.shadowColor = '#fff';
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (ball.stuck) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.font = '600 14px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(api.L('Spasi / ketuk untuk meluncurkan bola', 'Space / tap to launch the ball'), W / 2, PY - 60);
    }
  }

  return { reset: reset, update: update, draw: draw, press: press, pointer: pointer };
});
