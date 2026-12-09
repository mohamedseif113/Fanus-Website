/*
 * Switches the page between assets/lang/tr.js and assets/lang/en.js.
 */
(function () {
  var current = document.documentElement.getAttribute('lang') === 'en' ? 'en' : 'tr';
  var cache = window.FANUS_LANG || {};

  function get(dict, key) {
    if (!dict || !key) return '';
    return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : '';
  }

  window.fanusT = function (key) {
    return get(cache[current], key) || key;
  };

  function load(lang) {
    if (cache[lang]) return Promise.resolve(cache[lang]);
    return new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = 'assets/lang/' + lang + '.js';
      script.onload = function () {
        cache = window.FANUS_LANG || cache;
        if (cache[lang]) resolve(cache[lang]);
        else reject(new Error('Missing dictionary: ' + lang));
      };
      script.onerror = function () { reject(new Error('Could not load ' + lang)); };
      document.head.appendChild(script);
    });
  }

  function apply(dict) {
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var value = get(dict, el.getAttribute('data-i18n'));
      if (value) el.textContent = value;
    });

    document.querySelectorAll('[data-i18n-html]').forEach(function (el) {
      var value = get(dict, el.getAttribute('data-i18n-html'));
      if (value) el.innerHTML = value;
    });

    document.querySelectorAll('[data-i18n-alt]').forEach(function (el) {
      var value = get(dict, el.getAttribute('data-i18n-alt'));
      if (value) el.setAttribute('alt', value);
    });

    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) {
      var value = get(dict, el.getAttribute('data-i18n-aria'));
      if (value) el.setAttribute('aria-label', value);
    });

    document.querySelectorAll('[data-i18n-cursor]').forEach(function (el) {
      var value = get(dict, el.getAttribute('data-i18n-cursor'));
      if (value) el.setAttribute('data-cursor', value);
    });

    var activeTitle = document.querySelector('.reel__title');
    var previous = activeTitle ? activeTitle.textContent : '';
    var slides = document.querySelectorAll('.reel__slide');
    var activeIndex = 0;
    slides.forEach(function (slide, index) {
      if (slide.getAttribute('data-title') === previous) activeIndex = index;
      var title = get(dict, slide.getAttribute('data-i18n-slide-title'));
      var tags = get(dict, slide.getAttribute('data-i18n-slide-tags'));
      if (title) slide.setAttribute('data-title', title);
      if (tags) slide.setAttribute('data-tags', tags);
    });
    var active = slides[activeIndex];
    if (active) {
      var titleEl = document.querySelector('.reel__title');
      var tagsEl = document.querySelector('.reel__tags');
      if (titleEl) titleEl.textContent = active.getAttribute('data-title');
      if (tagsEl) tagsEl.textContent = active.getAttribute('data-tags');
    }

    if (dict.metaTitle) document.title = dict.metaTitle;
    var description = document.querySelector('meta[name="description"]');
    if (description && dict.metaDescription) description.setAttribute('content', dict.metaDescription);

    if (window.fanusRefreshType) window.fanusRefreshType();
    document.documentElement.classList.remove('lang-pending');
    document.dispatchEvent(new CustomEvent('fanus:lang'));
  }

  function markButtons() {
    document.querySelectorAll('[data-set-lang]').forEach(function (button) {
      var on = button.getAttribute('data-set-lang') === current;
      button.classList.toggle('is-active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setLang(lang) {
    return load(lang).then(function (dict) {
      current = lang;
      document.documentElement.setAttribute('lang', lang);
      try { localStorage.setItem('fanus-lang', lang); } catch (err) { /* ignore */ }
      apply(dict);
      markButtons();
    });
  }

  document.querySelectorAll('[data-set-lang]').forEach(function (button) {
    button.addEventListener('click', function () {
      var lang = button.getAttribute('data-set-lang');
      if (lang && lang !== current) setLang(lang);
    });
  });

  setLang(current);
})();
