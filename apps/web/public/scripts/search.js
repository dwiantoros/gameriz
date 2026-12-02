// Search page (/cari, /en/search): Pagefind UI in the page's language. An external file instead of an inline
// script, so the site's Content-Security-Policy never needs 'unsafe-inline' for this page.
(function () {
  function init() {
    if (!window.PagefindUI) return;
    var ui = new window.PagefindUI({ element: '#search', showSubResults: false, showImages: true, resetStyles: false });
    var q = new URLSearchParams(location.search).get('q');
    if (q) ui.triggerSearch(q.slice(0, 200));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
