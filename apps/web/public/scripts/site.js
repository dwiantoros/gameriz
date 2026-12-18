// Loaded only on pages with ads or embeds (PRD: no JavaScript otherwise).
(function () {
  // ADS-7: lazy-load manual ad units about one screen before they are reached (fast scrollers on mobile
  // otherwise see empty slots, which hurts viewability and fill). Units hidden by the
  // device rule (CSS) are never requested.
  var units = [].slice.call(document.querySelectorAll('.ad ins.adsbygoogle'));
  // push({}) fills the first unprocessed <ins> in the document, not the one that came into view, so each unit is
  // named with `element`. Units hidden by the device rule are removed: otherwise AdSense (Auto Ads included) can
  // pick one up, render it at zero width and leave the visible unit below it empty.
  function load(el) {
    if (el.getAttribute('data-loaded')) return;
    el.setAttribute('data-loaded', '1');
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({ element: el });
    } catch (e) {}
  }
  var visible = units.filter(function (el) {
    if (el.parentNode.offsetParent !== null) return true;
    el.parentNode.parentNode && el.parentNode.parentNode.removeChild(el.parentNode);
    return false;
  });
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            io.unobserve(e.target);
            load(e.target);
          }
        });
      },
      { rootMargin: '800px 0px' }
    );
    visible.forEach(function (el) {
      io.observe(el);
    });
  } else {
    visible.forEach(load);
  }

  // Click-to-load embeds: nothing from YouTube/TikTok/Instagram loads until the reader asks.
  document.addEventListener('click', function (ev) {
    var btn = ev.target.closest && ev.target.closest('.embed__play');
    if (!btn) return;
    var box = btn.closest('.embed');
    var provider = box.getAttribute('data-embed-provider');
    if (provider === 'youtube') {
      var id = box.getAttribute('data-embed-id') || '';
      if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
      var frame = document.createElement('iframe');
      frame.src = 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1';
      frame.title = document.documentElement.lang === 'en' ? 'YouTube video' : 'Video YouTube';
      frame.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture';
      frame.allowFullscreen = true;
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      box.innerHTML = '';
      box.appendChild(frame);
      return;
    }
    var url = box.getAttribute('data-embed-url') || '';
    // Only the provider's own https pages (the build already checks this; this is a second line of defense).
    var host = '';
    try {
      var u = new URL(url);
      host = u.protocol === 'https:' ? u.hostname : '';
    } catch (e) {}
    var domain = provider === 'tiktok' ? 'tiktok.com' : provider === 'instagram' ? 'instagram.com' : '';
    if (!domain || !(host === domain || host.slice(-domain.length - 1) === '.' + domain)) return;
    var bq = document.createElement('blockquote');
    var s = document.createElement('script');
    s.async = true;
    if (provider === 'tiktok') {
      bq.className = 'tiktok-embed';
      bq.setAttribute('cite', url);
      var m = url.match(/video\/(\d+)/);
      if (m) bq.setAttribute('data-video-id', m[1]);
      bq.innerHTML = '<section></section>';
      s.src = 'https://www.tiktok.com/embed.js';
    } else {
      bq.className = 'instagram-media';
      bq.setAttribute('data-instgrm-permalink', url);
      s.src = 'https://www.instagram.com/embed.js';
    }
    box.innerHTML = '';
    box.classList.add('embed--loaded');
    box.appendChild(bq);
    box.appendChild(s);
  });
})();
