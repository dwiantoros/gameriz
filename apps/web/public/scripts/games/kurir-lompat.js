// Kurir Lompat: endless runner di atap gedung. Lompat (tahan = lebih tinggi), lompat ganda di udara.
// Skor = jarak (meter) + 25 per paket. Kecepatan naik perlahan. Menabrak rintangan/dinding atau jatuh ke celah = selesai.
GZ.register(function (api) {
  var W = api.W;
  var H = api.H;
  var ctx = api.ctx;
  var PX = 120;
  var PW = 24;
  var PH = 36;
  var GRAV = 2300;
  var JUMP = -700;
  var p, roofs, items, speed, dist, bonus, t, holding, far;

  function addRoof() {
    var last = roofs[roofs.length - 1];
    var gap = 70 + Math.random() * Math.min(160, 40 + speed * 0.22);
    var y = Math.max(220, Math.min(300, last.y + (Math.random() * 90 - 45)));
    var w = 260 + Math.random() * 380;
    var roof = { x: last.x + last.w + gap, y: y, w: w };
    roofs.push(roof);
    // Rintangan di atap (tidak di tepi, agar pendaratan selalu mungkin).
    var n = w > 420 ? 2 : Math.random() < 0.7 ? 1 : 0;
    for (var i = 0; i < n; i++) {
      var tall = Math.random() < 0.35;
      var ox = roof.x + 120 + (i + Math.random() * 0.6) * ((w - 200) / Math.max(1, n));
      items.push({ kind: 'box', x: ox, y: y - (tall ? 46 : 28), w: tall ? 14 : 28, h: tall ? 46 : 28, tall: tall });
    }
    if (Math.random() < 0.6) items.push({ kind: 'pkg', x: roof.x + w * (0.3 + Math.random() * 0.4), y: y - 90 - Math.random() * 50, w: 18, h: 16 });
  }

  function reset() {
    p = { y: 260 - PH, vy: 0, jumps: 0, ground: true, hold: 0, run: 0 };
    roofs = [{ x: -40, y: 260, w: 900 }];
    items = [];
    speed = 310;
    dist = 0;
    bonus = 0;
    t = 0;
    holding = false;
    far = [];
    for (var i = 0; i < 14; i++) far.push({ x: i * 60, w: 40 + Math.random() * 30, h: 60 + Math.random() * 110 });
    while (roofs[roofs.length - 1].x < W * 2) addRoof();
    api.score(0);
    api.extra(api.L('Jarak', 'Distance'), '0 m');
  }

  function jump() {
    if (p.jumps >= 2) return;
    p.vy = p.jumps === 0 ? JUMP : JUMP * 0.85;
    p.jumps++;
    p.ground = false;
    p.hold = 0;
    api.sfx('jump');
  }
  function press(b) {
    if (b === 'a' || b === 'up') { holding = true; jump(); }
  }
  function release(b) {
    if (b === 'a' || b === 'up') holding = false;
  }
  function pointer(type) {
    if (type === 'down') { holding = true; jump(); }
    else if (type === 'up') holding = false;
  }

  function hits(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function update(dt) {
    t += dt;
    speed = Math.min(720, 310 + t * 9);
    var dx = speed * dt;
    dist += dx;
    roofs.forEach(function (r) { r.x -= dx; });
    items.forEach(function (it) { it.x -= dx; });
    far.forEach(function (b) {
      b.x -= dx * 0.25;
      if (b.x + b.w < 0) { b.x += 14 * 60; b.h = 60 + Math.random() * 110; }
    });
    roofs = roofs.filter(function (r) { return r.x + r.w > -50; });
    items = items.filter(function (it) { return it.x + it.w > -50 && !it.gone; });
    while (roofs[roofs.length - 1].x < W * 2) addRoof();

    // fisika: tahan tombol saat naik = gravitasi lebih ringan (lompatan lebih tinggi)
    var held = holding || api.held('a') || api.held('up');
    if (held && p.vy < 0 && p.hold < 0.2) { p.hold += dt; p.vy += GRAV * 0.45 * dt; }
    else p.vy += GRAV * dt;
    var prevBottom = p.y + PH;
    p.y += p.vy * dt;
    p.ground = false;
    for (var i = 0; i < roofs.length; i++) {
      var r = roofs[i];
      var over = PX + PW > r.x + 4 && PX < r.x + r.w - 4;
      if (!over) continue;
      if (p.vy >= 0 && prevBottom <= r.y + 2 && p.y + PH >= r.y) {
        p.y = r.y - PH;
        p.vy = 0;
        p.jumps = 0;
        p.ground = true;
      } else if (p.y + PH > r.y + 8 && PX + PW - r.x < 30) {
        api.sfx('lose'); // menabrak dinding gedung
        return api.over(score());
      }
    }
    if (p.ground) p.run += dt * speed * 0.05;

    var box = { x: PX + 3, y: p.y + 3, w: PW - 6, h: PH - 4 };
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (!hits(box, it)) continue;
      if (it.kind === 'pkg') {
        it.gone = true;
        bonus += 25;
        api.sfx('coin');
      } else {
        api.sfx('lose');
        return api.over(score());
      }
    }
    if (p.y > H + 40) {
      api.sfx('lose');
      return api.over(score());
    }
    api.score(score());
    api.extra(api.L('Jarak', 'Distance'), Math.floor(dist / 10) + ' m');
  }
  function score() { return Math.floor(dist / 10) + bonus; }

  function draw() {
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0b1026');
    g.addColorStop(1, '#173a4a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fef3c7';
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.arc(W - 90, 70, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    // gedung jauh (parallax)
    ctx.fillStyle = '#16233d';
    far.forEach(function (b) { ctx.fillRect(b.x, H - 60 - b.h, b.w, b.h + 60); });

    roofs.forEach(function (r) {
      ctx.fillStyle = '#0a0f1c';
      ctx.fillRect(r.x, r.y, r.w, H - r.y);
      ctx.fillStyle = '#334155';
      ctx.fillRect(r.x - 3, r.y, r.w + 6, 6);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.55)';
      for (var wx = r.x + 18; wx < r.x + r.w - 20; wx += 34)
        for (var wy = r.y + 26; wy < H; wy += 30) if (((wx * 7 + wy * 3) | 0) % 5 < 2) ctx.fillRect(wx, wy, 10, 12);
    });

    items.forEach(function (it) {
      if (it.kind === 'pkg') {
        ctx.fillStyle = '#d97706';
        ctx.fillRect(it.x, it.y + Math.sin(t * 5 + it.x) * 3, it.w, it.h);
        ctx.fillStyle = '#fde68a';
        ctx.fillRect(it.x + it.w / 2 - 2, it.y + Math.sin(t * 5 + it.x) * 3, 4, it.h);
      } else if (it.tall) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(it.x + 5, it.y, 4, it.h);
        ctx.fillRect(it.x, it.y + 8, it.w, 4);
        ctx.fillStyle = Math.floor(t * 3) % 2 ? '#ef4444' : '#7f1d1d';
        ctx.beginPath();
        ctx.arc(it.x + 7, it.y, 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#92400e';
        ctx.fillRect(it.x, it.y, it.w, it.h);
        ctx.strokeStyle = '#451a03';
        ctx.lineWidth = 2;
        ctx.strokeRect(it.x + 1, it.y + 1, it.w - 2, it.h - 2);
        ctx.beginPath();
        ctx.moveTo(it.x, it.y);
        ctx.lineTo(it.x + it.w, it.y + it.h);
        ctx.stroke();
      }
    });

    // kurir
    var x = PX;
    var y = p.y;
    var leg = p.ground ? Math.sin(p.run) * 7 : 4;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + 8, y + 26);
    ctx.lineTo(x + 8 - leg, y + PH);
    ctx.moveTo(x + 16, y + 26);
    ctx.lineTo(x + 16 + leg, y + PH);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(x + 3, y + 10, 18, 18);
    ctx.fillStyle = '#92400e';
    ctx.fillRect(x - 5, y + 12, 10, 12); // tas paket
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(x + 13, y + 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f766e';
    ctx.fillRect(x + 6, y - 2, 15, 4); // topi
    ctx.fillRect(x + 16, y, 8, 3);
  }

  return { reset: reset, update: update, draw: draw, press: press, release: release, pointer: pointer };
});
