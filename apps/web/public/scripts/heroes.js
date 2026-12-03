// /hero-ml filter: search by name/skill, filter by role and lane. The grid is fully rendered in HTML;
// this only hides cards. State lives in the URL (?role=Mage&lane=Mid&q=...) so a filtered view can be shared.
(function () {
  var bar = document.querySelector('[data-hero-filter]');
  if (!bar) return;
  var cards = [].slice.call(document.querySelectorAll('[data-hero]'));
  // Search text = the card's own text (name, roles, lanes, specialties, skill names).
  var texts = cards.map(function (c) { return c.textContent.replace(/\s+/g, ' ').toLowerCase(); });
  var q = bar.querySelector('[data-hero-q]');
  var countEl = document.querySelector('[data-hero-count]');
  var empty = document.querySelector('[data-hero-empty]');
  var state = { role: '', lane: '', q: '' };

  var params = new URLSearchParams(location.search);
  state.role = params.get('role') || '';
  state.lane = params.get('lane') || '';
  state.q = (params.get('q') || '').trim();
  if (state.q) q.value = state.q;

  function press(attr, value) {
    [].forEach.call(bar.querySelectorAll('[data-' + attr + ']'), function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-' + attr) === value));
    });
  }

  function apply(push) {
    var needle = state.q.toLowerCase();
    var shown = 0;
    cards.forEach(function (c, i) {
      var ok =
        (!state.role || (' ' + c.getAttribute('data-roles') + ' ').indexOf(' ' + state.role + ' ') > -1) &&
        (!state.lane || (' ' + c.getAttribute('data-lanes') + ' ').indexOf(' ' + state.lane + ' ') > -1) &&
        (!needle || texts[i].indexOf(needle) > -1);
      c.hidden = !ok;
      if (ok) shown++;
    });
    countEl.textContent = shown;
    empty.hidden = shown > 0;
    press('role', state.role);
    press('lane', state.lane);
    if (push) {
      var p = new URLSearchParams();
      if (state.role) p.set('role', state.role);
      if (state.lane) p.set('lane', state.lane);
      if (state.q) p.set('q', state.q);
      var s = p.toString();
      history.replaceState(null, '', location.pathname + (s ? '?' + s : ''));
    }
  }

  bar.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-role')) state.role = b.getAttribute('data-role');
    else if (b.hasAttribute('data-lane')) state.lane = b.getAttribute('data-lane');
    apply(true);
  });
  var t;
  q.addEventListener('input', function () {
    clearTimeout(t);
    t = setTimeout(function () {
      state.q = q.value.trim();
      apply(true);
    }, 120);
  });
  apply(false);
})();
