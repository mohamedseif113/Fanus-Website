/*
 * Orvane: applies saved appearance settings before the page is painted,
 * so there is no flash of the wrong theme or accent colour.
 */
(function () {
  var root = document.documentElement;
  var saved = {};

  try {
    saved = JSON.parse(localStorage.getItem('orvane-settings')) || {};
  } catch (e) {
    saved = {};
  }

  var theme = saved.theme || 'dark';
  if (theme === 'auto') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  root.setAttribute('data-theme', theme);
  root.setAttribute('data-accent', saved.accent || 'coral');

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.setAttribute('data-motion', saved.motion || (reduce ? 'off' : 'on'));
  root.classList.add('js');

  var lang = 'tr';
  try {
    lang = localStorage.getItem('fanus-lang') === 'en' ? 'en' : 'tr';
  } catch (err) {
    lang = 'tr';
  }
  root.setAttribute('lang', lang);
  if (lang === 'en') root.classList.add('lang-pending');
})();
