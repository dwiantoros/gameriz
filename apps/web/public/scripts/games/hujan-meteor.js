// Hujan Meteor: pesawat menembak otomatis; gerak kiri/kanan (tombol, mouse, atau geser jari).
// Meteor kecil +10, sedang +20, besar +40 (pecah jadi dua meteor sedang). Kapsul biru = perisai, kuning = tembakan ganda 8 detik.
// 3 nyawa; setelah terkena, pesawat kebal sesaat. Badai makin deras seiring waktu.
GZ.register(function (api) {
  var W = api.W;
  var H = api.H;
  var ctx = api.ctx;
  var SY = H - 70;
  var SIZES = { 1: { r: 12, hp: 1, pts: 10 }, 2: { r: 20, hp: 2, pts: 20 }, 3: { r: 30, hp: 4, pts: 40 } };
  var ship, bullets, rocks, caps, sparks, stars, t, spawnT, fireT, score, lives, shield, dbl, inv, targetX;

  function reset() {
    ship = { x: W / 2 };
    bullets = [];
    rocks = [];
    caps = [];
    sparks = [];
    stars = [];
    for (var i = 0; i < 60; i++) stars.push({ x: Math.random() * W, y: Math.random() * H, s: 0.3 + Math.random() * 1.4 });
    t = 0;
    spawnT = 0.6;
    fireT = 0;
    score = 0;
    lives = 3;
    shield = false;
    dbl = 0;
    inv = 0;
    targetX = null;
    hud();
  }
  function hud() {
    api.score(score);
    api.extra(api.L('Nyawa', 'Lives'), new Array(lives + 1).join('♥') + (shield ? ' 🛡' : ''));
  }

  function rock(size, x, y, vx) {
    var s = SIZES[size];
    var pts = [];
    for (var i = 0; i < 9; i++) pts.push(0.78 + Math.random() * 0.3);
    rocks.push({ size: size, x: x, y: y, r: s.r, hp: s.hp, vx: vx, vy: 70 + Math.random() * 70 + t * 1.6, rot: 0, vr: Math.random() * 2 - 1, pts: pts });
  }

  function boom(x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var v = 60 + Math.random() * 160;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.5 + Math.random() * 0.3, c: color });
    }
  }

  function pointer(type, x) {
    targetX = x;
  }

  function update(dt) {
    t += dt;
    inv = Math.max(0, inv - dt);
    dbl = Math.max(0, dbl - dt);
    stars.forEach(function (s) { s.y += s.s * 40 * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } });

    var mv = (api.held('right') ? 1 : 0) - (api.held('left') ? 1 : 0);
    if (mv) { ship.x += mv * 400 * dt; targetX = null; }
    else if (targetX !== null) ship.x += (targetX - ship.x) * Math.min(1, dt * 14);
    ship.x = Math.max(18, Math.min(W - 18, ship.x));

    if ((fireT -= dt) <= 0) {
      fireT = 0.2;
      if (dbl > 0) bullets.push({ x: ship.x - 10, y: SY - 6 }, { x: ship.x + 10, y: SY - 6 });
      else bullets.push({ x: ship.x, y: SY - 14 });
    }
    bullets.forEach(function (b) { b.y -= 640 * dt; });

    if ((spawnT -= dt) <= 0) {
      spawnT = Math.max(0.3, 1.05 - t * 0.012) * (0.6 + Math.random() * 0.8);
      var roll = Math.random();
      var size = roll < 0.45 ? 1 : roll < 0.8 ? 2 : 3;
      rock(size, 20 + Math.random() * (W - 40), -40, Math.random() * 60 - 30);
    }
    rocks.forEach(function (r) {
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.rot += r.vr * dt;
      if (r.x < r.r || r.x > W - r.r) r.vx = -r.vx;
    });

    // peluru vs meteor
    var born = [];
    bullets = bullets.filter(function (b) {
      if (b.y < -10) return false;
      for (var i = 0; i < rocks.length; i++) {
        var r = rocks[i];
        if (r.hp <= 0) continue;
        var dx = b.x - r.x;
        var dy = b.y - r.y;
        if (dx * dx + dy * dy > r.r * r.r) continue;
        r.hp--;
        if (r.hp <= 0) {
          score += SIZES[r.size].pts;
          api.sfx('point');
          boom(r.x, r.y, '#fb923c', 6 + r.size * 4);
          if (r.size === 3) born.push([2, r.x - 10, r.y, -70], [2, r.x + 10, r.y, 70]);
          if (Math.random() < 0.06) caps.push({ x: r.x, y: r.y, type: Math.random() < 0.5 ? 'shield' : 'double' });
        } else api.sfx('hit');
        return false;
      }
      return true;
    });
    rocks = rocks.filter(function (r) { return r.hp > 0 && r.y < H + 50; });
    born.forEach(function (a) { rock(a[0], a[1], a[2], a[3]); });

    // kapsul
    caps.forEach(function (c) { c.y += 120 * dt; });
    caps = caps.filter(function (c) {
      if (Math.abs(c.x - ship.x) < 24 && Math.abs(c.y - SY) < 24) {
        api.sfx('power');
        if (c.type === 'shield') shield = true;
        else dbl = 8;
        return false;
      }
      return c.y < H + 20;
    });

    // meteor vs pesawat
    if (!inv) {
      for (var i = 0; i < rocks.length; i++) {
        var r = rocks[i];
        var dx = r.x - ship.x;
        var dy = r.y - SY;
        if (dx * dx + dy * dy > (r.r + 12) * (r.r + 12)) continue;
        r.hp = 0;
        boom(r.x, r.y, '#f472b6', 14);
        if (shield) {
          shield = false;
          inv = 1;
          api.sfx('hit');
        } else {
          lives--;
          inv = 2;
          api.sfx('lose');
          if (lives <= 0) { hud(); return api.over(score); }
        }
        break;
      }
    }

    sparks.forEach(function (s) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; });
    sparks = sparks.filter(function (s) { return s.life > 0; });
    hud();
  }

  function draw() {
    ctx.fillStyle = '#05030f';
    ctx.fillRect(0, 0, W, H);
    var neb = ctx.createRadialGradient(W * 0.75, H * 0.2, 10, W * 0.75, H * 0.2, W * 0.8);
    neb.addColorStop(0, 'rgba(109, 40, 217, 0.35)');
    neb.addColorStop(1, 'rgba(109, 40, 217, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    stars.forEach(function (s) { ctx.globalAlpha = 0.3 + s.s * 0.4; ctx.fillRect(s.x, s.y, s.s, s.s); });
    ctx.globalAlpha = 1;

    rocks.forEach(function (r) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.rot);
      ctx.fillStyle = r.size === 3 ? '#a8a29e' : r.size === 2 ? '#8b8580' : '#78716c';
      ctx.beginPath();
      r.pts.forEach(function (k, i) {
        var a = (i / r.pts.length) * Math.PI * 2;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r.r * k, Math.sin(a) * r.r * k);
      });
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(r.r * 0.25, r.r * 0.2, r.r * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    ctx.fillStyle = '#fde047';
    bullets.forEach(function (b) { ctx.fillRect(b.x - 2, b.y - 8, 4, 12); });

    caps.forEach(function (c) {
      ctx.save();
      ctx.shadowBlur = 12;
      ctx.shadowColor = ctx.fillStyle = c.type === 'shield' ? '#38bdf8' : '#facc15';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#0b0d17';
      ctx.font = 'bold 11px Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.type === 'shield' ? 'S' : '2x', c.x, c.y + 1);
    });

    sparks.forEach(function (s) {
      ctx.globalAlpha = Math.max(0, s.life * 1.6);
      ctx.fillStyle = s.c;
      ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    });
    ctx.globalAlpha = 1;

    if (!inv || Math.floor(inv * 12) % 2 === 0) {
      ctx.save();
      ctx.translate(ship.x, SY);
      ctx.fillStyle = 'rgba(251, 146, 60, 0.8)';
      ctx.beginPath();
      ctx.moveTo(-6, 14);
      ctx.lineTo(0, 22 + Math.random() * 8);
      ctx.lineTo(6, 14);
      ctx.fill();
      ctx.shadowColor = '#ec4899';
      ctx.shadowBlur = 14;
      ctx.fillStyle = '#ec4899';
      ctx.beginPath();
      ctx.moveTo(0, -18);
      ctx.lineTo(16, 16);
      ctx.lineTo(0, 9);
      ctx.lineTo(-16, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fce7f3';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(5, 4);
      ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (shield) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ship.x, SY + 2, 26, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  return { reset: reset, update: update, draw: draw, pointer: pointer };
});
