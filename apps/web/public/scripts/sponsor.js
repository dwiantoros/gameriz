// Iklan langsung (sponsor): dimuat hanya di halaman yang punya materi iklan langsung (slot manual "Iklan langsung" dan
// slot game). Tiga tugas:
//  1. Materi dengan data-ends (YYYY-MM-DD, WIB) yang sudah lewat disembunyikan, walau build berikutnya belum jalan.
//  2. Tayang terlihat: [data-sp-view] minimal separuh di layar selama 1 detik, sekali per muat halaman (standar IAB).
//  3. Klik pada [data-sp-click].
// Keduanya dikirim ke POST /api/ad-event (Worker situs) dengan sendBeacon. Tidak ada data pengunjung yang dikirim.
(function () {
  'use strict';
  if (window.gzAd) return;

  function send(el, slot, ev) {
    var holder = el && el.closest ? el.closest('[data-campaign]') : null;
    var body = JSON.stringify({ slot: slot, ev: ev, campaign: (holder && holder.getAttribute('data-campaign')) || '' });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon('/api/ad-event', body)) return;
    } catch (e) {}
    try { fetch('/api/ad-event', { method: 'POST', body: body, keepalive: true }); } catch (e) {}
  }
  function expired(el) {
    var end = el && el.getAttribute('data-ends');
    return !!end && Date.now() > Date.parse(end + 'T23:59:59+07:00');
  }
  window.gzAd = { send: send, expired: expired };

  [].forEach.call(document.querySelectorAll('[data-sponsor][data-ends]'), function (el) {
    if (!expired(el)) return;
    var aside = el.closest('.gp-aside');
    el.remove();
    if (aside && !aside.children.length) {
      aside.remove();
      var stage = document.querySelector('.gp-stage--aside');
      if (stage) stage.classList.remove('gp-stage--aside');
    }
  });

  var views = document.querySelectorAll('[data-sp-view]');
  if (views.length && 'IntersectionObserver' in window) {
    var timers = new Map();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var el = en.target;
        if (en.isIntersecting && el.offsetWidth) {
          if (!timers.has(el)) timers.set(el, setTimeout(function () {
            io.unobserve(el);
            send(el, el.getAttribute('data-sp-view'), 'view');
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
    if (a) send(a, a.getAttribute('data-sp-click'), 'click');
  });
})();
