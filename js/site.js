/* Движение и малките интерактивни части: снимките в началото, „преди и след“, лентата с прически.
   Без JavaScript всичко си е видимо. */
(function () {
  'use strict';
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EN = document.documentElement.lang === 'en';
  var IMG = (document.documentElement.getAttribute('data-root') || '') + 'img/'; // английската страница е в en/, затова снимките са с ../

  // ---------- появяване при превъртане ----------
  var targets = Array.prototype.slice.call(document.querySelectorAll('[data-reveal], .frame, .band'));
  var groups = new Map();
  targets.forEach(function (el) {
    var host = el.closest('.salon-photos, section, footer, .band') || document.body; // снимките имат собствен ред, за да не чакат текста
    var n = groups.get(host) || 0;
    el.style.setProperty('--d', Math.min(n, 8) * 80 + 'ms');
    groups.set(host, n + 1);
  });
  document.querySelectorAll('.tally-row li').forEach(function (el, i) { el.style.setProperty('--n', i); });

  function show(el) { el.classList.add('is-in'); }
  if (!('IntersectionObserver' in window)) { targets.forEach(show); }
  else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        show(entry.target);
        io.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.06 });
    targets.forEach(function (el) { io.observe(el); });
    // предпазна мрежа: каквото е на екрана след зареждане, се показва
    window.addEventListener('load', function () {
      setTimeout(function () {
        targets.forEach(function (el) {
          var r = el.getBoundingClientRect();
          if (r.top < innerHeight && r.bottom > 0) show(el);
        });
      }, 2500);
    });
  }

  // ---------- снимките на залата в началото се сменят бавно ----------
  var slides = Array.prototype.slice.call(document.querySelectorAll('.hero-img'));
  if (slides.length > 1 && !reduce) {
    var cur = 0, timer = null;
    // по-късните снимки се зареждат веднага след първата
    slides.forEach(function (img) { img.loading = 'eager'; });
    function next() {
      var prev = slides[cur];
      cur = (cur + 1) % slides.length;
      var img = slides[cur];
      var go = function () {
        img.style.transition = 'none'; img.style.transform = 'none';
        void img.offsetWidth; // от начало, без мащабиране
        img.style.transition = ''; img.style.transform = '';
        img.classList.add('is-on');
        prev.classList.remove('is-on');
      };
      if (img.complete) go(); else img.addEventListener('load', go, { once: true });
    }
    function start() { if (!timer) timer = setInterval(next, 6500); }
    function stop() { clearInterval(timer); timer = null; }
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : start(); });
    start();
  }

  // ---------- преди и след ----------
  var tabs = Array.prototype.slice.call(document.querySelectorAll('.show-tab'));
  var plate = document.getElementById('plate');
  var before = document.getElementById('ba-before'), after = document.getElementById('ba-after');
  var desc = document.getElementById('show-desc');
  function pick(tab) {
    if (tab.getAttribute('aria-selected') === 'true') return;
    tabs.forEach(function (t) { t.setAttribute('aria-selected', String(t === tab)); t.tabIndex = t === tab ? 0 : -1; });
    var key = tab.dataset.ba;
    var swap = function () {
      before.src = IMG + key + '-predi.jpg'; before.alt = tab.dataset.beforeAlt;
      after.src = IMG + key + '-sled.jpg'; after.alt = tab.dataset.afterAlt;
      desc.textContent = tab.dataset.text;
      var done = 0, back = function () { if (++done === 2) plate.classList.remove('is-swapping'); };
      [before, after].forEach(function (im) { if (im.complete) back(); else im.addEventListener('load', back, { once: true }); });
    };
    if (reduce) { swap(); return; }
    plate.classList.add('is-swapping');
    setTimeout(swap, 380);
  }
  tabs.forEach(function (t, i) {
    t.tabIndex = i === 0 ? 0 : -1;
    t.addEventListener('click', function () { pick(t); });
    t.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      var n = tabs[(i + d + tabs.length) % tabs.length];
      n.focus(); pick(n);
    });
  });
  // следващите снимки да са готови, преди да ги поискат
  window.addEventListener('load', function () {
    tabs.forEach(function (t) { ['predi', 'sled'].forEach(function (s) { var im = new Image(); im.src = IMG + t.dataset.ba + '-' + s + '.jpg'; }); });
  });

  // ---------- ленти, които вървят сами наляво (прическите и отзивите) ----------
  // С мишката се влачат, на телефон се плъзгат с пръст, с клавиатурата се местят със стрелките.
  // Докато човек ги пипа или е с мишката върху тях, спират; тръгват пак малко след това.
  // loopWidth() е разстоянието до първото копие; при 0 лентата не се върти (например при намалено движение).
  function rollStrip(track, loopWidth, speed) {
    var half = 0, pos = 0, over = false, focused = false, touching = false, dragging = false, moved = false, holdUntil = 0, inView = false;
    var measure = function () { half = loopWidth() || 0; };
    var wrap = function () {
      if (!half) return;
      while (pos >= half) pos -= half;
      while (pos < 0) pos += half;
    };
    var apply = function () { wrap(); track.scrollLeft = pos; if (!half) pos = track.scrollLeft; };
    var hold = function (ms) { holdUntil = Math.max(holdUntil, performance.now() + ms); };
    measure();
    track.addEventListener('scroll', function () {
      // превъртане от човека (плъзгане, тъчпад, стрелки): следваме го и не пречим известно време
      if (Math.abs(track.scrollLeft - pos) <= 2) return;
      pos = track.scrollLeft;
      hold(1800);
      if (half && !touching && !dragging && (pos >= half || pos < 1)) { if (pos < 1) pos += half; apply(); }
    }, { passive: true });
    track.addEventListener('mouseenter', function () { over = true; });
    track.addEventListener('mouseleave', function () { over = false; });
    // спира само при фокус от клавиатурата, не след щракване с мишката
    track.addEventListener('focusin', function () { try { focused = track.matches(':focus-visible'); } catch (err) { focused = true; } });
    track.addEventListener('focusout', function () { focused = false; });
    track.addEventListener('touchstart', function () {
      touching = true;
      // в началото лентата не може да се плъзне назад: прескачаме на същото място в копието
      if (half && track.scrollLeft < track.clientWidth && track.scrollLeft + half + track.clientWidth <= track.scrollWidth) {
        pos = track.scrollLeft + half;
        track.scrollLeft = pos;
      }
    }, { passive: true });
    var endTouch = function () { touching = false; hold(2500); };
    track.addEventListener('touchend', endTouch, { passive: true });
    track.addEventListener('touchcancel', endTouch, { passive: true });
    // влачене с мишката
    var x0 = 0, p0 = 0;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      e.preventDefault(); // браузърът да не хваща снимката и да не маркира текст
      dragging = true; moved = false; x0 = e.clientX; p0 = pos;
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - x0;
      if (!moved && Math.abs(dx) > 4) { moved = true; track.classList.add('is-dragging'); }
      pos = p0 - dx;
      apply();
      if (half) p0 = pos + dx; // след прескачане в копието продължаваме от новото място
    });
    var endDrag = function () { if (!dragging) return; dragging = false; track.classList.remove('is-dragging'); hold(1500); };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    track.addEventListener('click', function (e) { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });
    track.querySelectorAll('img').forEach(function (im) { im.draggable = false; });
    window.addEventListener('resize', function () { measure(); apply(); });
    if (!half) return;
    track.classList.add('is-rolling');
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { inView = en[0].isIntersecting; }).observe(track);
    else inView = true;
    var last = 0;
    var tick = function (t) {
      if (last && inView && !document.hidden && !over && !focused && !touching && !dragging && t > holdUntil) {
        pos += speed * Math.min(64, t - last) / 1000;
        apply();
      }
      last = t;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  // ---------- лентата с прически ----------
  var row = document.getElementById('reel-row');
  if (row) {
    var frames = Array.prototype.slice.call(row.children);
    var firstClone = null;
    var period = function () { return firstClone ? firstClone.getBoundingClientRect().left - frames[0].getBoundingClientRect().left : 0; };
    if (!reduce && frames.length) {
      // копия на снимките след оригиналите, за да се върти лентата без скок
      var addSet = function () {
        frames.forEach(function (f) {
          var c = f.cloneNode(true);
          c.setAttribute('aria-hidden', 'true');
          c.classList.add('is-in');
          c.style.setProperty('--d', '0ms');
          c.querySelectorAll('[id]').forEach(function (el) { el.removeAttribute('id'); });
          row.appendChild(c);
          if (!firstClone) firstClone = c;
        });
      };
      addSet();
      for (var sets = 1; sets < 4 && row.scrollWidth < period() + row.clientWidth * 1.05; sets++) addSet();
      // оригиналите извън екрана се показват заедно с първите, за да не изскачат по време на движението
      if ('IntersectionObserver' in window) {
        var rowSeen = new IntersectionObserver(function (en) {
          if (!en[0].isIntersecting) return;
          frames.forEach(function (f) { f.classList.add('is-in'); });
          rowSeen.disconnect();
        }, { threshold: 0.06 });
        rowSeen.observe(row);
      }
    }
    rollStrip(row, period, 28);
    row.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      row.scrollBy({ left: d * row.clientWidth * 0.6, behavior: reduce ? 'auto' : 'smooth' });
    });
  }
  // ---------- отзивите ----------
  var cfg = window.SALON || {};
  var reviews = (cfg.reviews || []).filter(function (r) { return r && r.text; });
  var box = document.getElementById('otzivi'), list = document.getElementById('reviews-list'), track = document.getElementById('reviews-track');
  if (box && list && reviews.length) {
    var esc = function (t) { return String(t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
    var star = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z"/></svg>';
    var card = function (r, copy) {
      var n = Math.max(1, Math.min(5, Number(r.stars) || 5));
      // на английската страница излиза английският текст на отзива; отзив на другия език носи lang, за да го прочете четецът правилно
      var text = EN && r.textEn ? r.textEn : r.text, who = EN && r.nameEn ? r.nameEn : r.name;
      var other = (EN && r.textEn ? 'en' : r.lang || 'bg') !== (EN ? 'en' : 'bg') ? ' lang="' + (r.lang || 'bg') + '"' : '';
      return '<li class="review"' + (copy ? ' aria-hidden="true"' : '') + '>' +
        '<span class="review-stars" role="img" aria-label="' + n + (EN ? ' out of 5 stars' : ' от 5 звезди') + '">' + new Array(n + 1).join(star) + '</span>' +
        '<p class="review-text"' + other + '>' + esc(text) + '</p>' +
        '<p class="review-who">' + esc(who || (EN ? 'Client' : 'Клиент')) + (r.when ? '<span class="review-when">' + esc(r.when) + '</span>' : '') + '</p>' +
        '</li>';
    };
    box.hidden = false;
    var one = reviews.map(function (r) { return card(r, false); }).join('');
    list.innerHTML = one;
    // Лентата върви сама наляво (rollStrip по-горе).
    var loop = !reduce;
    if (loop) {
      // повтаряме отзивите, докато лентата стане по-широка от екрана, после я удвояваме, за да се върти без скок
      var base = one, copies = reviews.map(function (r) { return card(r, true); }).join('');
      var reps = 1;
      while (list.scrollWidth < track.clientWidth * 1.1 && reps < 8) { base += copies; list.innerHTML = base; reps++; }
      list.innerHTML = base + base.replace(/<li class="review">/g, '<li class="review" aria-hidden="true">');
    }
    rollStrip(track, function () { return loop ? list.scrollWidth / 2 : 0; }, 45);
  }
  // името горе и „Към началото“ долу връщат най-горе, без #top в адреса
  var cleanUrl = function () {
    if (location.hash && window.history && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
  };
  if (location.hash === '#top') cleanUrl();
  document.querySelectorAll('a[href="#top"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      cleanUrl();
    });
  });
  // BG / EN: при смяна на езика оставаш на същата секция. Гледа се какво е на екрана в момента,
  // не последната натисната връзка: най-горе на страницата другият език също се отваря най-горе.
  var here = function () {
    var line = innerHeight * 0.35, id = '';
    document.querySelectorAll('main section[id]').forEach(function (sec) { if (sec.getBoundingClientRect().top <= line) id = sec.id; });
    return id;
  };
  document.querySelectorAll('.lang-link, .lang-foot').forEach(function (a) {
    a.addEventListener('click', function () {
      var id = here();
      a.href = a.getAttribute('href').split('#')[0] + (id ? '#' + id : '');
    });
  });

  // снимките не се влачат извън сайта (Firefox не слуша CSS правилото)
  document.addEventListener('dragstart', function (e) {
    var t = e.target;
    if (t && (t.tagName === 'IMG' || (t.querySelector && t.querySelector('img')))) e.preventDefault();
  });
  // десният бутон (и задържането на телефон) не отваря „Запази изображението“ върху снимките;
  // върху текста всичко работи както обикновено
  document.addEventListener('contextmenu', function (e) {
    var t = e.target;
    if (t && (t.tagName === 'IMG' || t.tagName === 'PICTURE')) e.preventDefault();
  });
})();
