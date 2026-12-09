/*
 * Orvane — main script
 * Plain JavaScript, no build step. Uses Lenis (MIT) for smooth scrolling.
 *
 * 1. Settings (theme, accent, motion)
 * 2. Page transitions and the hero reel
 * 3. Smooth scroll and the scroll loop
 * 4. Header and menu
 * 5. Text splitting and reveals
 * 6. Scroll effects (growing reel, deck, growing images, showcase,
 *    horizontal steps, parallax, statement, marquee)
 * 7. Cursor, image follower, magnetic buttons
 * 8. Counters, clock, copy e-mail, share links, back to top
 * 9. Work filter, contact form
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function motionOn() {
    return root.getAttribute('data-motion') === 'on';
  }

  function clamp(v, min, max) {
    return Math.min(max, Math.max(min, v));
  }

  /* 1. Settings ------------------------------------------------------- */

  var STORE = 'orvane-settings';

  function readSettings() {
    try {
      return JSON.parse(localStorage.getItem(STORE)) || {};
    } catch (e) {
      return {};
    }
  }

  function saveSettings(patch) {
    var s = readSettings();
    Object.keys(patch).forEach(function (k) { s[k] = patch[k]; });
    try {
      localStorage.setItem(STORE, JSON.stringify(s));
    } catch (e) { /* storage blocked: settings last for this page only */ }
    return s;
  }

  function applyTheme(choice) {
    var theme = choice;
    if (choice === 'auto') {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    root.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#121019' : '#f3f1f7');
  }

  function syncPressed() {
    var s = readSettings();
    var current = {
      theme: s.theme || 'dark',
      accent: root.getAttribute('data-accent'),
      motion: root.getAttribute('data-motion')
    };
    ['theme', 'accent', 'motion'].forEach(function (key) {
      document.querySelectorAll('[data-set-' + key + ']').forEach(function (btn) {
        btn.setAttribute('aria-pressed', btn.getAttribute('data-set-' + key) === current[key] ? 'true' : 'false');
      });
    });
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest('[data-set-theme], [data-set-accent], [data-set-motion]');
    if (!btn) return;
    if (btn.hasAttribute('data-set-theme')) {
      var t = btn.getAttribute('data-set-theme');
      saveSettings({ theme: t });
      applyTheme(t);
    } else if (btn.hasAttribute('data-set-accent')) {
      var a = btn.getAttribute('data-set-accent');
      saveSettings({ accent: a });
      root.setAttribute('data-accent', a);
    } else {
      var m = btn.getAttribute('data-set-motion');
      saveSettings({ motion: m });
      root.setAttribute('data-motion', m);
      if (m === 'off') {
        stopSmooth();
        resetEffects();
      } else {
        startSmooth();
        sizeHscrolls();
      }
      if (reelState.restart) reelState.restart();
    }
    syncPressed();
  });

  syncPressed();

  /* 2. Page transitions and the hero reel ---------------------------- */

  var curtain = document.querySelector('.curtain');

  function pageReady() {
    body.classList.add('is-loaded');
  }

  // Coming from another page of the template: lift the curtain
  var fromTransition = false;
  try {
    fromTransition = sessionStorage.getItem('orvane-transition') === '1';
    sessionStorage.removeItem('orvane-transition');
  } catch (e) { /* ignore */ }

  if (fromTransition && curtain && motionOn()) {
    curtain.classList.add('is-covering');
    requestAnimationFrame(function () {
      curtain.classList.remove('is-covering');
      curtain.classList.add('is-out');
      setTimeout(function () { curtain.classList.remove('is-out'); }, 900);
    });
  }

  // Draws an image as vertical slats that rise one after another over a stage
  function slatIn(stage, src, n, duration, step, done) {
    var layer = document.createElement('div');
    layer.className = 'reel__layer';
    layer.style.setProperty('--dur', duration + 's');
    layer.style.setProperty('--step', step + 's');
    for (var k = 0; k < n; k++) {
      var slat = document.createElement('span');
      var inner = document.createElement('i');
      slat.className = 'reel__slat';
      slat.style.setProperty('--k', k);
      slat.style.setProperty('--n', n);
      inner.style.backgroundImage = 'url("' + src + '")';
      slat.appendChild(inner);
      layer.appendChild(slat);
    }
    stage.appendChild(layer);
    layer.getBoundingClientRect();
    layer.classList.add('is-in');
    setTimeout(function () {
      if (done) done();
    }, (duration + step * (n - 1)) * 1000 + 30);
    return layer;
  }

  /*
   * Reel: each change of project is drawn as vertical slats that rise one
   * after another. On load the reel flicks through a few projects before
   * settling on the first one, then advances on its own every few seconds.
   */
  var reel = document.querySelector('.reel');
  var reelState = { index: 0, timer: null, paused: false, visible: true, busy: false };

  function initReel() {
    if (!reel) {
      pageReady();
      return;
    }

    var stage = reel.querySelector('[data-reel]');
    var base = reel.querySelector('.reel__base');
    var slides = Array.prototype.slice.call(reel.querySelectorAll('.reel__slide'));
    var nowIndex = reel.querySelector('.reel__index');
    var nowTitle = reel.querySelector('.reel__title');
    var nowTags = reel.querySelector('.reel__tags');
    var progress = reel.querySelector('.reel__progress');
    var pauseBtn = reel.querySelector('.reel__pause');
    var slideTime = 5000;
    var video = stage.querySelector('.reel__video');

    if (!video && slides.some(isVideoSlide)) {
      video = document.createElement('video');
      video.className = 'reel__video';
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.setAttribute('muted', '');
      video.setAttribute('playsinline', '');
      video.setAttribute('aria-hidden', 'true');
      stage.appendChild(video);
    }

    function isVideoSlide(slide) {
      if (!slide) return false;
      if (slide.getAttribute('data-type') === 'video') return true;
      return /\.(mp4|webm|ogg)(\?.*)?$/i.test(slide.getAttribute('data-src') || '');
    }

    function slatCount() {
      return window.innerWidth < 700 ? 3 : 5;
    }

    function showImage(src, duration, step, done) {
      return slatIn(stage, src, slatCount(), duration, step, done);
    }

    function showVideo(src, duration, done) {
      if (!video) {
        if (done) done();
        return;
      }
      stage.appendChild(video);
      video.classList.remove('is-in', 'is-active');
      video.style.setProperty('--dur', duration + 's');
      if (video.getAttribute('src') !== src) {
        video.setAttribute('src', src);
      }
      try { video.currentTime = 0; } catch (e) { /* ignore */ }
      if (!reelState.paused && reelState.visible && !document.hidden) {
        var playPromise = video.play();
        if (playPromise && playPromise.catch) playPromise.catch(function () {});
      }
      video.getBoundingClientRect();
      video.classList.add('is-in');
      setTimeout(function () {
        video.classList.add('is-active');
        var layers = stage.querySelectorAll('.reel__layer');
        for (var l = 0; l < layers.length; l++) layers[l].remove();
        if (done) done();
      }, duration * 1000 + 30);
    }

    function syncVideoPlayback() {
      if (!video || !isVideoSlide(slides[reelState.index])) return;
      if (reelState.paused || !reelState.visible || document.hidden) {
        video.pause();
      } else {
        var playPromise = video.play();
        if (playPromise && playPromise.catch) playPromise.catch(function () {});
      }
    }

    function caption(i) {
      var slide = slides[i];
      nowIndex.textContent = String(i + 1).padStart(2, '0');
      nowTitle.textContent = slide.getAttribute('data-title');
      nowTags.textContent = slide.getAttribute('data-tags');
    }

    function restartProgress() {
      progress.classList.remove('is-running');
      progress.getBoundingClientRect();
      if (motionOn()) progress.classList.add('is-running');
    }

    function goTo(i) {
      if (reelState.busy) return;
      reelState.busy = true;
      reelState.index = (i + slides.length) % slides.length;
      var slide = slides[reelState.index];
      var src = slide.getAttribute('data-src');
      caption(reelState.index);
      if (isVideoSlide(slide)) {
        showVideo(src, 1.1, function () {
          reelState.busy = false;
        });
      } else {
        showImage(src, 1.1, 0.07, function () {
          base.removeAttribute('srcset');
          base.src = src;
          base.alt = slide.getAttribute('data-title') + ': ' + slide.getAttribute('data-tags');
          if (video) {
            video.classList.remove('is-in', 'is-active');
            video.pause();
          }
          // Keep only the newest layer once the base image carries the picture
          var layers = stage.querySelectorAll('.reel__layer');
          for (var l = 0; l < layers.length - 1; l++) layers[l].remove();
          reelState.busy = false;
        });
      }
      restartProgress();
      schedule();
    }

    function schedule() {
      clearTimeout(reelState.timer);
      syncVideoPlayback();
      if (!motionOn() || reelState.paused || !reelState.visible || document.hidden) return;
      reelState.timer = setTimeout(function () { goTo(reelState.index + 1); }, slideTime);
    }

    pauseBtn.addEventListener('click', function () {
      reelState.paused = !reelState.paused;
      reel.classList.toggle('is-paused', reelState.paused);
      pauseBtn.setAttribute('aria-pressed', reelState.paused ? 'true' : 'false');
      pauseBtn.setAttribute('aria-label', reelState.paused ? (window.fanusT ? window.fanusT('hero.play') : 'Play the project reel') : (window.fanusT ? window.fanusT('hero.pause') : 'Pause the project reel'));
      if (reelState.paused) {
        clearTimeout(reelState.timer);
        syncVideoPlayback();
      } else {
        goTo(reelState.index + 1);
      }
    });

    new IntersectionObserver(function (entries) {
      reelState.visible = entries[0].isIntersecting;
      reel.classList.toggle('is-paused', reelState.paused || !reelState.visible);
      if (reelState.visible) restartProgress();
      schedule();
    }).observe(reel);

    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) restartProgress();
      schedule();
    });

    reelState.restart = function () {
      restartProgress();
      schedule();
    };

    if (!motionOn() || fromTransition) {
      pageReady();
      restartProgress();
      schedule();
      return;
    }

    // Intro: flick through three projects quickly, then land on the first
    var flick = [3, 2, 1];
    var preload = slides.map(function (slide) {
      var src = slide.getAttribute('data-src');
      if (isVideoSlide(slide)) {
        if (video && !video.getAttribute('src')) {
          video.setAttribute('src', src);
        }
        return Promise.resolve();
      }
      var img = new Image();
      img.src = src;
      return img.decode ? img.decode().catch(function () {}) : Promise.resolve();
    });
    var waited = Promise.race([
      Promise.all(preload),
      new Promise(function (resolve) { setTimeout(resolve, 1600); })
    ]);

    reel.classList.add('is-intro');
    waited.then(function () {
      flick.forEach(function (i, n) {
        setTimeout(function () {
          showImage(slides[i].getAttribute('data-src'), 0.6, 0.04);
        }, n * 280);
      });
      setTimeout(function () {
        pageReady();
        showImage(slides[0].getAttribute('data-src'), 1.1, 0.07, function () {
          reel.classList.remove('is-intro');
          var layers = stage.querySelectorAll('.reel__layer');
          for (var l = 0; l < layers.length - 1; l++) layers[l].remove();
          restartProgress();
          schedule();
        });
      }, flick.length * 280 + 120);
    });
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[href]');
    if (!link || !curtain || !motionOn()) return;
    var href = link.getAttribute('href');
    if (e.metaKey || e.ctrlKey || e.shiftKey || link.target === '_blank') return;
    if (!href || href.charAt(0) === '#' || /^(mailto:|tel:|https?:)/.test(href)) return;
    e.preventDefault();
    try { sessionStorage.setItem('orvane-transition', '1'); } catch (err) { /* ignore */ }
    curtain.classList.add('is-in');
    setTimeout(function () { window.location.href = href; }, 650);
  });

  // Back/forward cache: never show a page still covered by the curtain
  window.addEventListener('pageshow', function (e) {
    if (e.persisted && curtain) curtain.className = 'curtain';
  });

  /* 3. Smooth scroll and the scroll loop ------------------------------ */

  var lenis = null;
  var lastY = window.scrollY;
  var velocity = 0;

  function startSmooth() {
    if (lenis || typeof Lenis === 'undefined' || !motionOn()) return;
    lenis = new Lenis({ lerp: 0.1, smoothWheel: true });
  }

  function stopSmooth() {
    if (!lenis) return;
    lenis.destroy();
    lenis = null;
  }

  startSmooth();

  function loop(time) {
    if (lenis) lenis.raf(time);
    var y = window.scrollY;
    velocity = y - lastY;
    lastY = y;
    if (motionOn()) updateEffects(y);
    updateHeader(y);
    requestAnimationFrame(loop);
  }

  /* 4. Header and menu ------------------------------------------------ */

  var header = document.querySelector('.site-header');
  var menu = document.getElementById('menu');
  var toggle = document.querySelector('.menu-toggle');
  var toggleText = toggle ? toggle.querySelector('.menu-toggle__text') : null;
  var headerY = 0;

  function updateHeader(y) {
    if (!header || body.classList.contains('menu-open')) return;
    if (y > headerY + 6 && y > 200) header.classList.add('is-hidden');
    else if (y < headerY - 6 || y < 200) header.classList.remove('is-hidden');
    headerY = y;

    // Light header text while it sits over a photo or a dark band
    var mid = header.offsetHeight / 2;
    var tone = '';
    document.querySelectorAll('[data-header]').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.top > mid || r.bottom < mid) return;
      if (el === hero) {
        if (motionOn() && heroExpanded > 0.9) tone = 'light';
        return;
      }
      tone = el.getAttribute('data-header');
    });
    header.classList.toggle('is-light', tone === 'light');
    header.classList.toggle('is-inverted', tone === 'invert');
    header.classList.toggle('is-on-accent', tone === 'accent');
    header.classList.toggle('is-dark', tone === 'dark');
  }

  function openMenu() {
    menu.hidden = false;
    body.classList.add('menu-open');
    toggle.setAttribute('aria-expanded', 'true');
    toggleText.textContent = window.fanusT ? window.fanusT('nav.close') : 'Close';
    if (lenis) lenis.stop();
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { menu.classList.add('is-open'); });
    });
    var first = menu.querySelector('a');
    if (first) setTimeout(function () { first.focus(); }, 300);
  }

  function closeMenu() {
    menu.classList.remove('is-open');
    body.classList.remove('menu-open');
    toggle.setAttribute('aria-expanded', 'false');
    toggleText.textContent = window.fanusT ? window.fanusT('nav.menu') : 'Menu';
    if (lenis) lenis.start();
    setTimeout(function () {
      if (!menu.classList.contains('is-open')) menu.hidden = true;
    }, 800);
  }

  if (toggle && menu) {
    toggle.addEventListener('click', function () {
      if (menu.classList.contains('is-open')) closeMenu();
      else openMenu();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) {
        closeMenu();
        toggle.focus();
      }
    });
  }

  /* 5. Text splitting and reveals ------------------------------------- */

  // Wraps every word of a heading in a mask; inline elements such as <em> are kept.
  function splitWords(el) {
    var index = 0;
    function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(' '));
              return;
            }
            var outer = document.createElement('span');
            var inner = document.createElement('span');
            outer.className = 'split-word';
            outer.style.setProperty('--i', index++);
            inner.textContent = part;
            outer.appendChild(inner);
            frag.appendChild(outer);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          walk(child);
        }
      });
    }
    walk(el);
  }

  document.querySelectorAll('.js-split').forEach(splitWords);

  // Statements: every word gets its own opacity driven by scroll
  var statements = [];
  function collectStatement(el) {
    var statementWords = [];
    statements.push({ el: el, words: statementWords });
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var frag = document.createDocumentFragment();
          child.textContent.split(/(\s+)/).forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(' '));
              return;
            }
            var w = document.createElement('span');
            w.className = 'word';
            w.textContent = part;
            frag.appendChild(w);
            statementWords.push(w);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.className !== 'word') {
          walk(child);
        }
      });
    })(el);
  }
  document.querySelectorAll('.js-words').forEach(collectStatement);

  window.fanusRefreshType = function () {
    document.querySelectorAll('.js-split').forEach(splitWords);
    statements.length = 0;
    document.querySelectorAll('.js-words').forEach(collectStatement);
  };

  document.addEventListener('fanus:lang', function () {
    if (!toggleText || !menu) return;
    toggleText.textContent = menu.classList.contains('is-open')
      ? window.fanusT('nav.close')
      : window.fanusT('nav.menu');
  });

  var revealObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-in');
        revealObserver.unobserve(entry.target);
      }
    });
  }, { rootMargin: '0px 0px -12% 0px' });

  document.querySelectorAll('.js-split, [data-reveal], .card, .stat').forEach(function (el) {
    revealObserver.observe(el);
  });

  /* 6. Scroll effects ------------------------------------------------- */

  var hero = document.querySelector('.hero');
  var heroSlot = hero ? hero.querySelector('.hero__slot') : null;
  var parallaxEls = Array.prototype.slice.call(document.querySelectorAll('[data-parallax]'));
  var grows = Array.prototype.slice.call(document.querySelectorAll('[data-grow]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.show__panel'));
  var hscrolls = Array.prototype.slice.call(document.querySelectorAll('.hscroll'));
  var cards = Array.prototype.slice.call(document.querySelectorAll('.deck .card'));
  var marquees = Array.prototype.slice.call(document.querySelectorAll('[data-marquee]')).map(function (el) {
    return { el: el, x: 0 };
  });
  var marqueeDir = -1;
  var heroExpanded = 0;

  // Each marquee needs two copies of its content for a seamless loop
  marquees.forEach(function (m) {
    var copy = m.el.firstElementChild.cloneNode(true);
    copy.setAttribute('aria-hidden', 'true');
    copy.querySelectorAll('a, button').forEach(function (el) { el.setAttribute('tabindex', '-1'); });
    copy.querySelectorAll('[fetchpriority]').forEach(function (el) { el.removeAttribute('fetchpriority'); });
    m.el.appendChild(copy);
  });

  function updateEffects(y) {
    var vh = window.innerHeight;

    // Hero reel grows from its slot to the whole screen
    placeReel(true);

    // Project deck: a card shrinks and dims while the next one slides over it
    cards.forEach(function (card, i) {
      var next = cards[i + 1];
      if (!next) return;
      var top = parseFloat(getComputedStyle(card).top) || 0;
      var nt = next.getBoundingClientRect().top;
      card.style.setProperty('--cover', clamp((vh - nt) / (vh - top), 0, 1).toFixed(3));
    });

    // Parallax images inside their frames
    parallaxEls.forEach(function (img) {
      var box = img.parentElement.getBoundingClientRect();
      if (box.bottom < 0 || box.top > vh) return;
      // The image is taller than its frame; it may travel up to that extra height
      var travel = Math.min((parseFloat(img.getAttribute('data-parallax')) || 0.1) * 100, 100 - 100 / (img.offsetHeight / box.height));
      var progress = clamp((vh - box.top) / (vh + box.height), 0, 1);
      img.style.setProperty('--py', (-progress * travel).toFixed(2) + '%');
    });

    // Growing images open up from a rounded frame to the full width
    grows.forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      el.style.setProperty('--g', clamp((r.top + r.height * 0.15) / (vh * 0.85), 0, 1).toFixed(3));
    });

    // Showcase panels: the image opens from a window to the full screen
    panels.forEach(function (panel) {
      var r = panel.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      panel.style.setProperty('--sp', clamp((vh - r.top) / (vh * 1.1), 0, 1).toFixed(3));
    });

    // Horizontal steps slide sideways while their section is pinned
    hscrolls.forEach(function (h) {
      if (!h.travel) return;
      var r = h.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      var p = clamp(-r.top / (r.height - vh), 0, 1);
      h.track.style.setProperty('--hx', (-p * h.travel).toFixed(1) + 'px');
    });

    // Statement words light up one by one
    statements.forEach(function (st) {
      var s = st.el.getBoundingClientRect();
      if (s.bottom < 0 || s.top > vh) return;
      var sp = clamp((vh * 0.85 - s.top) / (s.height + vh * 0.35), 0, 1);
      var lit = sp * st.words.length * 1.1;
      st.words.forEach(function (w, i) {
        w.style.setProperty('--o', (0.5 + 0.5 * clamp(lit - i, 0, 1)).toFixed(2));
      });
    });

    // Marquees follow scroll direction and speed up with scroll velocity
    if (velocity > 0.5) marqueeDir = -1;
    else if (velocity < -0.5) marqueeDir = 1;
    marquees.forEach(function (m) {
      var box = m.el.getBoundingClientRect();
      if (box.bottom < 0 || box.top > vh) return;
      var half = m.el.scrollWidth / 2;
      m.x += marqueeDir * (1 + Math.min(Math.abs(velocity) * 0.25, 10));
      if (m.x <= -half) m.x += half;
      if (m.x > 0) m.x -= half;
      m.el.style.transform = 'translate3d(' + m.x.toFixed(2) + 'px,0,0)';
    });
  }

  // Sets the reel rectangle: its slot at rest, the full screen when the hero is scrolled
  function placeReel(withScroll) {
    if (!hero || !heroSlot) return;
    var vw = document.documentElement.clientWidth;
    var vh = window.innerHeight;
    var slot = heroSlot.getBoundingClientRect();
    var sticky = heroSlot.parentElement.getBoundingClientRect();
    var e = 0;
    if (withScroll) {
      var r = hero.getBoundingClientRect();
      var p = clamp(-r.top / (r.height - vh), 0, 1);
      e = 1 - Math.pow(1 - clamp(p / 0.8, 0, 1), 3);
    }
    heroExpanded = e;
    var x = slot.left - sticky.left;
    var y = slot.top - sticky.top;
    hero.style.setProperty('--rx', (x * (1 - e)).toFixed(1) + 'px');
    hero.style.setProperty('--ry', (y * (1 - e)).toFixed(1) + 'px');
    hero.style.setProperty('--rw', (slot.width + (vw - slot.width) * e).toFixed(1) + 'px');
    hero.style.setProperty('--rh', (slot.height + (sticky.height - slot.height) * e).toFixed(1) + 'px');
    hero.style.setProperty('--rr', (20 * (1 - e)).toFixed(1) + 'px');
    hero.style.setProperty('--copy-y', (-e * vh * 0.15).toFixed(1) + 'px');
    hero.style.setProperty('--copy-o', clamp(1 - e * 1.5, 0, 1).toFixed(3));
    hero.style.setProperty('--zoom', (1.08 - 0.08 * e).toFixed(3));
  }

  // Pinned horizontal sections are as tall as their track is wide
  function sizeHscrolls() {
    hscrolls.forEach(function (h) {
      h.track = h.querySelector('.hscroll__track');
      var vw = document.documentElement.clientWidth;
      if (!motionOn() || vw <= 700) {
        h.travel = 0;
        h.style.height = '';
        h.track.style.removeProperty('--hx');
        return;
      }
      h.travel = Math.max(0, h.track.scrollWidth - vw);
      h.style.height = (window.innerHeight + h.travel) + 'px';
    });
  }

  window.addEventListener('resize', function () {
    if (!motionOn()) placeReel(false);
    sizeHscrolls();
  });

  function resetEffects() {
    placeReel(false);
    parallaxEls.forEach(function (img) { img.style.removeProperty('--py'); });
    cards.forEach(function (card) { card.style.removeProperty('--cover'); });
    statements.forEach(function (st) {
      st.words.forEach(function (w) { w.style.removeProperty('--o'); });
    });
    grows.forEach(function (el) { el.style.removeProperty('--g'); });
    panels.forEach(function (el) { el.style.removeProperty('--sp'); });
    sizeHscrolls();
    marquees.forEach(function (m) { m.el.style.transform = ''; });
  }

  placeReel(false);
  sizeHscrolls();
  initReel();
  requestAnimationFrame(loop);

  /* Portraits that open in slats once the page is ready (Home 3) */
  document.querySelectorAll('[data-slat-in]').forEach(function (box) {
    var image = box.querySelector('img');
    if (!motionOn()) {
      box.classList.add('is-done');
      return;
    }
    function run() {
      slatIn(box, image.currentSrc || image.src, 4, 1.2, 0.09, function () {
        box.classList.add('is-done');
        var layer = box.querySelector('.reel__layer');
        if (layer) layer.remove();
      });
    }
    if (image.complete) setTimeout(run, 150);
    else image.addEventListener('load', run);
  });

  /* Testimonials: arrows change the quote; the portrait changes in slats */
  (function initQuotes() {
    var box = document.querySelector('.quotes');
    if (!box) return;
    var media = box.querySelector('[data-slats]');
    var base = media.querySelector('.quotes__base');
    var quotes = Array.prototype.slice.call(box.querySelectorAll('.quote'));
    var count = box.querySelector('.quotes__count span');
    var current = 0;
    var busy = false;

    function show(i) {
      if (busy) return;
      var next = (i + quotes.length) % quotes.length;
      var q = quotes[next];
      quotes[current].hidden = true;
      quotes[current].classList.remove('is-active', 'is-entering');
      q.hidden = false;
      q.classList.add('is-active', 'is-entering');
      count.textContent = String(next + 1).padStart(2, '0');
      current = next;
      if (!motionOn()) {
        base.src = q.getAttribute('data-img');
        base.alt = q.getAttribute('data-alt');
        return;
      }
      busy = true;
      slatIn(media, q.getAttribute('data-img'), 4, 0.9, 0.06, function () {
        base.src = q.getAttribute('data-img');
        base.alt = q.getAttribute('data-alt');
        var layers = media.querySelectorAll('.reel__layer');
        for (var l = 0; l < layers.length - 1; l++) layers[l].remove();
        busy = false;
      });
    }

    box.querySelectorAll('[data-quote]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        show(current + parseInt(btn.getAttribute('data-quote'), 10));
      });
    });
  })();

  /* 7. Cursor, image follower, magnetic buttons ----------------------- */

  var cursor = document.querySelector('.cursor');
  var follower = document.querySelector('.follower');
  var mouse = { x: -100, y: -100 };
  var cur = { x: -100, y: -100 };
  var fol = { x: -100, y: -100 };

  if (finePointer) {
    root.classList.add('has-cursor');

    window.addEventListener('mousemove', function (e) {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      if (cursor && !cursor.classList.contains('is-moving')) {
        cur.x = mouse.x;
        cur.y = mouse.y;
        cursor.classList.add('is-moving');
      }
    }, { passive: true });

    document.addEventListener('mouseover', function (e) {
      var target = e.target.closest('[data-cursor]');
      if (!cursor) return;
      if (target) {
        cursor.querySelector('.cursor__label').textContent = target.getAttribute('data-cursor');
        cursor.classList.add('is-big');
      } else {
        cursor.classList.remove('is-big');
      }
      cursor.classList.toggle('is-hidden', !!e.target.closest('.menu, input, textarea'));
    });

    // Services: an image follows the pointer over each row
    document.querySelectorAll('[data-follow]').forEach(function (row) {
      row.addEventListener('mouseenter', function () {
        if (!follower) return;
        follower.querySelector('img').src = row.getAttribute('data-follow');
        follower.classList.add('is-visible');
      });
      row.addEventListener('mouseleave', function () {
        if (follower) follower.classList.remove('is-visible');
      });
    });

    // Magnetic buttons pull gently towards the pointer
    document.querySelectorAll('[data-magnetic]').forEach(function (btn) {
      btn.addEventListener('mousemove', function (e) {
        if (!motionOn()) return;
        var b = btn.getBoundingClientRect();
        var dx = e.clientX - (b.left + b.width / 2);
        var dy = e.clientY - (b.top + b.height / 2);
        btn.style.transform = 'translate(' + (dx * 0.25).toFixed(1) + 'px,' + (dy * 0.35).toFixed(1) + 'px)';
      });
      btn.addEventListener('mouseleave', function () {
        btn.style.transform = '';
      });
    });

    (function follow() {
      cur.x += (mouse.x - cur.x) * 0.25;
      cur.y += (mouse.y - cur.y) * 0.25;
      fol.x += (mouse.x - fol.x) * 0.12;
      fol.y += (mouse.y - fol.y) * 0.12;
      if (cursor) cursor.style.transform = 'translate3d(' + cur.x + 'px,' + cur.y + 'px,0)';
      if (follower) follower.style.transform = 'translate3d(' + fol.x + 'px,' + fol.y + 'px,0)';
      requestAnimationFrame(follow);
    })();
  }

  /* 8. Counters, clock, copy e-mail, share links, back to top --------- */

  var counterObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      counterObserver.unobserve(entry.target);
      if (!motionOn()) return;
      var el = entry.target;
      var end = parseInt(el.getAttribute('data-count'), 10);
      var start = performance.now();
      (function tick(now) {
        var p = clamp((now - start) / 1400, 0, 1);
        el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3)));
        if (p < 1) requestAnimationFrame(tick);
      })(start);
    });
  }, { threshold: 0.6 });

  document.querySelectorAll('[data-count]').forEach(function (el) {
    counterObserver.observe(el);
  });

  document.querySelectorAll('.js-clock').forEach(function (el) {
    var fmt = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: el.getAttribute('data-tz') || undefined
    });
    (function update() {
      el.textContent = fmt.format(new Date());
      setTimeout(update, 15000);
    })();
  });

  var toast = document.querySelector('.toast');
  var toastTimer;

  function showToast(text) {
    if (!toast) return;
    toast.textContent = text;
    toast.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-visible'); }, 2200);
  }

  document.querySelectorAll('.js-copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-copy');
      if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(function () {
          showToast(btn.getAttribute('data-copied') || 'E-mail copied to clipboard');
        }, function () {
          showToast(text);
        });
      } else {
        showToast(text);
      }
    });
  });

  // Share links get the address of the page they are on
  document.querySelectorAll('.js-share').forEach(function (link) {
    if (!/^https?:$/.test(location.protocol)) return;
    link.href = link.href.split('?')[0] + '?url=' + encodeURIComponent(location.href.split('#')[0]);
  });

  document.querySelectorAll('.js-top').forEach(function (btn) {
    btn.addEventListener('click', function () {
      if (lenis) lenis.scrollTo(0, { duration: 1.6 });
      else window.scrollTo({ top: 0, behavior: motionOn() ? 'smooth' : 'auto' });
    });
  });
  /* 9. Work filter, contact form ------------------------------------- */

  document.querySelectorAll('[data-filters]').forEach(function (bar) {
    var grid = document.getElementById(bar.getAttribute('data-filters'));
    if (!grid) return;
    var tiles = Array.prototype.slice.call(grid.querySelectorAll('[data-cat]'));
    var status = bar.parentElement.querySelector('.filters__status');

    bar.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-filter]');
      if (!btn) return;
      var cat = btn.getAttribute('data-filter');
      bar.querySelectorAll('[data-filter]').forEach(function (b) {
        b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
      });
      var shown = 0;
      tiles.forEach(function (tile) {
        var match = cat === 'all' || tile.getAttribute('data-cat').split(' ').indexOf(cat) > -1;
        tile.hidden = !match;
        tile.classList.remove('is-entering');
        if (match) {
          shown++;
          tile.classList.add('is-in');
          tile.getBoundingClientRect();
          tile.classList.add('is-entering');
        }
      });
      grid.classList.toggle('is-filtered', cat !== 'all');
      if (status) status.textContent = shown + (shown === 1 ? ' project' : ' projects') + ' shown';
    });
  });

  // Contact form: sent in the background to assets/php/contact.php
  document.querySelectorAll('.js-form').forEach(function (form) {
    var status = form.querySelector('.form__status');
    var button = form.querySelector('[type="submit"]');

    function say(text, isError) {
      status.textContent = text;
      status.classList.toggle('is-error', !!isError);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      // Live preview only: forms marked data-demo never send anything
      if (form.hasAttribute('data-demo')) {
        form.reset();
        say('Demo: nothing was sent. In your copy the form e-mails you.');
        return;
      }
      button.disabled = true;
      say('Sending…');
      fetch(form.getAttribute('action'), {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' }
      }).then(function (res) {
        return res.json().catch(function () { return { ok: false }; });
      }).then(function (data) {
        if (data.ok) {
          form.reset();
          say(data.message || 'Thank you. We will reply within two working days.');
        } else {
          say(data.message || 'Something went wrong. Please write to us directly.', true);
        }
      }).catch(function () {
        say('The message could not be sent. Please check your connection or write to us directly.', true);
      }).then(function () {
        button.disabled = false;
      });
    });
  });
})();
