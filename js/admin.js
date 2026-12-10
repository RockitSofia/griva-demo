/* Панел на салона (демо): заявки за потвърждение, календар по месеци, часовете за деня с картичка на клиента,
   ръчно добавяне, клиенти и броят на подстригванията им. */
(function () {
  'use strict';
  var S = window.SalonSchedule, cfg = S.cfg;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var PIN_KEY = 'griva-pin', CACHE_KEY = 'griva-panel';
  var state = { pin: null, data: null, day: null, month: null, busy: false, cachedAt: null, confirmed: null, calFocus: null, clientsRes: null, clientsQ: '', clientsAll: false };
  var mq = function (q) { return window.matchMedia ? window.matchMedia(q) : { matches: false }; };
  var SMOOTH = mq('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  var FINE = mq('(hover: hover) and (pointer: fine)').matches; // мишка: курсорът може да влезе сам в поле
  var PHONE = mq('(max-width: 47.99em)');
  function focusOn(el) { if (!el) return; try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); } }
  function idle() { var a = document.activeElement; return !a || a === document.body; } // фокусът не е никъде
  // резултатът от действие не остава под ръба на екрана или под залепения ред горе
  function reveal(el) {
    if (!el || !el.getClientRects().length) return;
    var r = el.getBoundingClientRect();
    if (r.bottom > window.innerHeight - 8 || r.top < 64) el.scrollIntoView({ behavior: SMOOTH, block: 'nearest' });
  }

  // Списъците се пренаписват само когато има промяна, а фокусът от клавиатурата остава на същия бутон.
  var KEYS = ['open', 'day', 'confirm', 'cancel', 'del', 'goto', 'add', 'fix', 'promo', 'noshow', 'came', 'close'];
  function alike(box, key) { return [].filter.call(box.querySelectorAll(key.sel), function (x) { return x.getAttribute(key.attr) === key.val; }); }
  function focusKey(box) {
    var el = document.activeElement, attr = null, i;
    if (!el || el === box || !box.contains(el)) return null;
    for (i = 0; i < KEYS.length && !attr; i++) if (el.hasAttribute('data-' + KEYS[i])) attr = 'data-' + KEYS[i];
    if (!attr && el.tagName === 'A') attr = 'href';
    if (!attr) return null;
    var key = { sel: attr === 'href' ? 'a' : '[' + attr + ']', attr: attr, val: el.getAttribute(attr) };
    key.n = alike(box, key).indexOf(el);
    return key;
  }
  function setHtml(box, html) {
    if (box.__html === html) return;
    var key = focusKey(box);
    box.innerHTML = html; box.__html = html;
    if (!key) return;
    var same = alike(box, key), el = same[key.n] || same[0];
    if (el && !el.disabled) focusOn(el);
  }
  function stale(box) { box.__html = null; } // съдържанието е пипано на ръка: следващият път се пренаписва

  // ---------- вход ----------
  // Браузър с блокирани бисквитки или пълна памет хвърля грешка при всяко пипане на паметта:
  // тогава ПИН-ът се помни само докато страницата е отворена и панелът пак работи.
  var memPin = null;
  var NO_STORE = 'Този браузър не пази данните на демото (блокирани бисквитки или пълна памет), затова заявката от сайта няма да се види тук. Отвори демото в обикновен раздел.';
  function storageOk() { try { var k = PIN_KEY + '-probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } }
  function storedPin() { try { return localStorage.getItem(PIN_KEY) || sessionStorage.getItem(PIN_KEY) || memPin; } catch (e) { return memPin; } }
  function forget() {
    memPin = null;
    ['localStorage', 'sessionStorage'].forEach(function (n) { try { window[n].removeItem(PIN_KEY); window[n].removeItem(CACHE_KEY); } catch (e) {} });
  }
  function savePin(pin, remember) {
    forget();
    memPin = pin;
    try { (remember ? localStorage : sessionStorage).setItem(PIN_KEY, pin); } catch (e) {}
  }
  // в демото ПИН-ът е попълнен предварително и остава само да се натисне „Влез“
  function readyLogin() {
    var pin = S.isDemo ? String(cfg.demoPin || (window.SalonDemo && window.SalonDemo.pin) || '') : '';
    $('pin').value = pin;
    if (!storageOk()) $('login-msg').textContent = NO_STORE;
    if (pin) $('login').focus(); else $('pin').focus();
  }
  function logout() {
    forget();
    state.pin = null; state.data = null; state.promo = null; state.cachedAt = null;
    pendingStatus(null); closeSheet();
    $('app-view').hidden = true; $('login-view').hidden = false; readyLogin();
  }

  // Последните данни от сървъра стоят там, където е и ПИН-ът (на телефона с „Запомни ме“).
  // При следващото отваряне графикът излиза веднага от тях, а пресните се дозареждат отзад.
  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY) || sessionStorage.getItem(CACHE_KEY) || 'null') || {}; } catch (e) { return {}; }
  }
  function saveCache(field, value) {
    try {
      var store = localStorage.getItem(PIN_KEY) ? localStorage : sessionStorage.getItem(PIN_KEY) ? sessionStorage : null;
      if (!store) return;
      var c = readCache();
      c[field] = value;
      if (field === 'list') c.when = S.sofiaNow();
      store.setItem(CACHE_KEY, JSON.stringify(c));
    } catch (e) { /* пълна памет: просто не пазим */ }
  }

  // грешка под самото поле (както във формата на сайта)
  function fieldError(input, text) {
    var id = 'err-' + input.form.id + '-' + input.name, el = document.getElementById(id);
    if (!el) {
      el = document.createElement('span'); el.className = 'fld-err'; el.id = id; el.setAttribute('role', 'alert');
      input.insertAdjacentElement('afterend', el);
    }
    el.textContent = text; el.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    var d = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (d.indexOf(id) < 0) { d.unshift(id); input.setAttribute('aria-describedby', d.join(' ')); }
    input.focus();
  }
  function clearFieldError(input) {
    var el = input.form && document.getElementById('err-' + input.form.id + '-' + input.name);
    if (el) el.hidden = true;
    input.removeAttribute('aria-invalid');
  }
  function clearErrors(form) { Array.prototype.forEach.call(form.elements, function (el) { if (el.name) clearFieldError(el); }); }
  ['login-form', 'add-form', 'promo-form'].forEach(function (id) {
    var form = $(id);
    if (!form) return;
    form.addEventListener('input', function (e) { if (e.target.name) clearFieldError(e.target); });
    form.addEventListener('change', function (e) { if (e.target.name) clearFieldError(e.target); });
  });

  $('login-demo').hidden = !S.isDemo;
  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var pin = $('pin').value.trim();
    clearErrors($('login-form'));
    if (!pin) { $('login-msg').textContent = storageOk() ? '' : NO_STORE; fieldError($('pin'), 'Напиши ПИН-а.'); return; }
    $('login-msg').textContent = 'Проверявам…';
    // графикът проверява и ПИН-а: една заявка вместо две, затова се отваря по-бързо
    S.call('admin_list', { pin: pin }).then(function (res) {
      if (!res.ok) {
        $('login-msg').textContent = '';
        if (res.error === 'pin') fieldError($('pin'), res.message || 'Грешен ПИН.'); else $('login-msg').textContent = res.message || 'Не стана. Опитай пак.';
        return;
      }
      savePin(pin, $('remember').checked);
      $('login-msg').textContent = '';
      start(pin, res);
    }).catch(function () { $('login-msg').textContent = storageOk() ? 'Не стана. Опитай пак.' : NO_STORE; });
  });
  $('logout').addEventListener('click', logout);

  function start(pin, fresh) {
    state.pin = pin;
    $('login-view').hidden = true; $('app-view').hidden = false;
    $('demo-banner').hidden = !S.isDemo;
    fillServices();
    if (!storageOk()) notice(NO_STORE);
    // в демото примерното писмо е написано: „Изпрати“ работи от първото натискане
    if (S.isDemo) { var pf = $('promo-form').elements; if (!pf.subject.value) pf.subject.value = pf.subject.placeholder; if (!pf.text.value) pf.text.value = pf.text.placeholder; }
    var c = readCache();
    // демото се подновява всеки ден: запазеното от друг ден не се показва
    if (S.isDemo && !(c.when && c.when.date === S.sofiaNow().date)) c = {};
    if (fresh) {
      show(fresh); saveCache('list', fresh); stamp();
    } else {
      // запазеният график излиза веднага (до седмица назад), после се сменя с пресния
      if (c.list && c.when && c.when.date >= S.addDays(S.sofiaNow().date, -7)) show(c.list, c.when);
      load();
    }
    if (c.clients) showClients(c.clients, '');
    if (c.promo) showPromo(c.promo);
    loadClients('');
    loadPromo();
  }

  // ---------- данни ----------
  // В почивен ден без записи (неделя) графикът се отваря на следващия работен ден, а не на празен „Почивен ден“.
  function openingDay(res) {
    var today = res.now.date, days = res.days || [], i;
    var mine = days.filter(function (d) { return d.date === today; })[0];
    if (!mine || mine.open != null) return today;
    if ((res.events || []).some(function (e) { return e.date === today; })) return today;
    for (i = 0; i < days.length; i++) if (days[i].date > today && days[i].open != null) return days[i].date;
    return today;
  }
  function show(res, cachedAt) {
    if (cachedAt) res.now = S.sofiaNow(); // запазени данни: „днес“ и „мина ли часът“ са по сегашния час
    // панелът е останал отворен през полунощ: примерът е направен наново за новия ден,
    // затова „Потвърдено…“ от вчера се маха и графикът се отваря на новото „днес“
    if (state.data && state.data.now && res.now && res.now.date !== state.data.now.date) { pendingStatus(null); state.day = null; state.month = null; state.calFocus = null; }
    state.data = res; state.cachedAt = cachedAt || null;
    var first = !state.day;
    if (first) state.day = openingDay(res);
    if (!state.month) state.month = state.day.slice(0, 7);
    fillDates();
    if (first) setDate(state.day); // формата за добавяне започва от деня, който се вижда
    render();
  }
  // Кратък резултат от действие („Отменено.“, „Изтрито.“): вижда се на всяка ширина за няколко секунди.
  // Показва го демо слоят долу на екрана. Без него остава в горната лента, докато мине времето му.
  var noteUntil = 0;
  function notice(text) {
    var demo = window.SalonDemo;
    if (demo && typeof demo.toast === 'function') { demo.toast(text); return; }
    noteUntil = Date.now() + 4000;
    $('updated').textContent = text;
    setTimeout(function () { if (state.pin && Date.now() >= noteUntil) stamp(); }, 4100);
  }
  function quiet() { return Date.now() < noteUntil; } // в лентата още стои резултат: „Обновено“ не го заменя
  function stamp() { if (!quiet()) $('updated').textContent = 'Обновено ' + S.fmtTime(S.sofiaNow().min); }
  function load() {
    if (!quiet()) $('updated').textContent = state.data ? 'Обновявам…' : 'Зареждам…';
    return S.call('admin_list', { pin: state.pin }).then(function (res) {
      if (!res.ok) {
        if (res.error === 'pin') { logout(); $('login-msg').textContent = 'ПИН-ът вече не е валиден. Влез отново.'; return false; }
        $('updated').textContent = res.message || 'Грешка'; return false;
      }
      show(res); saveCache('list', res); stamp();
      return true;
    }).catch(function () {
      var w = state.cachedAt;
      $('updated').textContent = w
        ? 'Няма връзка. Графикът е от ' + (w.date === S.sofiaNow().date ? '' : shortDate(w.date) + ', ') + S.fmtTime(w.min) + '.'
        : 'Няма връзка. Опитай „Обнови“.';
      return false;
    });
  }

  // след натискане бутонът казва какво става, а картата не приема второ натискане
  function busy(btn, text) {
    var box = btn.closest('.req, .sheet-inner') || btn.parentNode, list = btn.closest('#pending-list, #sheet-body');
    if (list) stale(list);
    [].forEach.call(box.querySelectorAll('button:not([data-close])'), function (b) { b.disabled = true; });
    btn.textContent = text; btn.setAttribute('aria-busy', 'true');
  }
  // действието не стана: бутоните се връщат както бяха
  function redraw() {
    ['pending-list', 'sheet-body'].forEach(function (id) { stale($(id)); });
    if (state.data && state.pin) render();
  }

  function act(action, payload, okMsg) {
    if (state.busy) return Promise.resolve();
    state.busy = true;
    return S.call(action, Object.assign({ pin: state.pin }, payload)).then(function (res) {
      state.busy = false;
      if (!res.ok) { redraw(); alert(res.message || 'Не стана. Опитай пак.'); return res; }
      if (okMsg) notice(okMsg);
      loadClients($('client-search').elements.q.value.trim());
      return load().then(function () { return res; });
    }).catch(function () { state.busy = false; redraw(); alert('Няма връзка със сървъра.'); });
  }

  // ---------- изглед ----------
  function shortDay(iso) { var p = S.dayParts(iso); return p.wd + ', ' + p.day + ' ' + p.mon; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function digits(s) { return String(s || '').replace(/[^\d+]/g, ''); }
  function shortDate(iso) { var p = S.dayParts(iso); return p.day + ' ' + p.mon; }
  function over(ev) { var now = state.data.now; return ev.date < now.date || (ev.date === now.date && ev.end <= now.min); }
  function loyalty() { return (state.data && state.data.loyalty) || cfg.loyalty || { every: 10, services: [] }; }
  function countsSvc(name) { return loyalty().services.indexOf(name) >= 0; }
  function haircuts(n) { return n === 1 ? 'подстригване' : 'подстригвания'; }
  // „7-мо подстригване“ или „10-то подстригване · безплатно“
  function visitBadge(ev) {
    if (ev.kind !== 'booking' || !ev.counts || !ev.visit || ev.counted === 'noshow') return '';
    return '<span class="loy' + (ev.free ? ' is-free' : '') + '">' + S.ord(ev.visit) + ' подстригване' + (ev.free ? ' · безплатно' : '') + '</span>';
  }

  function contactButtons(ev) {
    var out = '';
    if (ev.phone) out += '<a class="btn btn-call" href="tel:' + esc(digits(ev.phone)) + '"><span class="ct-k">Обади се</span> <span class="ct-v nums">' + esc(ev.phone) + '</span></a>';
    if (ev.email) {
      var subj = encodeURIComponent('Часът ти · ' + cfg.salon);
      var body = encodeURIComponent('Здравей, ' + (ev.name || '') + '!\n\nПотвърждаваме часа ти: ' + S.fmtDay(ev.date) + ' от ' + S.fmtTime(ev.start) + ' ч.\n\n' + cfg.salon + ', ' + cfg.address + ', ' + cfg.city + '\nТел. ' + cfg.phone);
      out += '<a class="btn btn-quiet" href="mailto:' + esc(ev.email) + '?subject=' + subj + '&body=' + body + '"><span class="ct-k">Пиши</span> <span class="ct-v">' + mailHtml(ev.email) + '</span></a>';
    }
    return out;
  }
  // дълъг имейл се пренася пред „@“, а не по средата на дума
  function mailHtml(m) { return esc(m).replace('@', '<wbr>@'); }

  // какво стана след „Потвърди“: стои под заглавието „Чакат потвърждение“ и се вижда и на телефон
  function pendingStatus(ev) {
    var el = $('pending-status');
    state.confirmed = ev ? ev.id : null;
    if (!ev) { el.innerHTML = ''; return; }
    el.innerHTML = '<span class="ps-main">Потвърдено. Часът на ' + esc(ev.name || 'клиента') + ' е в графика за ' + esc(S.fmtDay(ev.date)) + '.</span> ' +
      '<button class="btn btn-primary" type="button" data-goto="' + esc(ev.date) + '" data-see="' + esc(ev.id) + '">Виж деня</button> ' +
      '<span class="ps-note">' + (ev.email
        ? 'В истинския сайт клиентът получава имейл с деня, часа и адреса на салона, а вечерта преди часа и напомняне.'
        : 'Клиентът не е оставил имейл. В истинския сайт му потвърждаваш по телефона.') + '</span> ' +
      '<span class="ps-note">Опитай още: в „<a href="#add-panel">Добави в графика</a>“ записваш клиент без час или отбелязваш почивка.</span>';
    var r = el.getBoundingClientRect();
    if (r.top < 64 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: SMOOTH, block: 'center' });
    // с клавиатура следващата стъпка е „Виж деня“, а не бутон в следващата заявка
    if (!/^(INPUT|SELECT|TEXTAREA)$/.test((document.activeElement || {}).tagName || '')) focusOn(el.querySelector('[data-goto]'));
  }

  function render() {
    var events = state.data.events || [];
    // съобщението за потвърден час изчезва, ако часът вече го няма
    if (state.confirmed && !events.some(function (e) { return e.id === state.confirmed; })) pendingStatus(null);
    // чакащи: заявките, направени от сайта на това устройство, са най-отгоре
    var pending = events.filter(function (e) { return e.kind === 'booking' && e.status === 'pending' && !over(e); });
    pending = pending.filter(function (e) { return e.fromSite; }).concat(pending.filter(function (e) { return !e.fromSite; }));
    $('pending-count').textContent = pending.length ? pending.length : '';
    $('jump-n').textContent = pending.length ? pending.length : '';
    setHtml($('pending-list'), pending.length ? pending.map(function (ev) {
      return '<li class="req' + (ev.fromSite ? ' is-own' : '') + '">' +
        (ev.fromSite ? '<p class="req-own">Твоята заявка от сайта</p>' : '') +
        '<p class="req-when">' + esc(cap(shortDay(ev.date))) + ' · ' + S.fmtTime(ev.start) + '–' + S.fmtTime(ev.end) + '</p>' +
        '<p class="req-who">' + esc(ev.name) + langBadge(ev) + ' <span class="req-svc">' + esc(ev.service) + '</span></p>' +
        (visitBadge(ev) ? '<p>' + visitBadge(ev) + '</p>' : '') +
        (ev.note ? '<p class="req-note">„' + esc(ev.note) + '“</p>' : '') +
        '<div class="req-contact">' + contactButtons(ev) + '</div>' +
        '<div class="req-actions">' +
        '<button class="btn btn-primary" type="button" data-confirm="' + esc(ev.id) + '">Потвърди</button>' +
        '<button class="btn btn-quiet" type="button" data-cancel="' + esc(ev.id) + '">Откажи</button>' +
        '<button class="btn btn-quiet" type="button" data-goto="' + ev.date + '" data-see="' + esc(ev.id) + '">Виж деня</button>' +
        '<button class="link-btn del-btn" type="button" data-del="' + esc(ev.id) + '">Изтрий</button>' +
        '</div></li>';
    }).join('') : '<li class="empty">Няма заявки, които чакат потвърждение.</li>');
    $('pending-hint').hidden = !pending.length; // няма кого да потвърдиш: указанието не стои над празен списък

    renderCal();
    renderDay();
    if (state.clientsQ) drawClients(); // търсачката показва и хората с предстоящ час
    if ($('ev-sheet').open && state.sheet) {
      var still = events.filter(function (e) { return e.id === state.sheet; })[0];
      if (still) setHtml($('sheet-body'), sheetHtml(still)); else closeSheet();
    }
  }

  function langBadge(ev) {
    return ev.lang === 'en' ? ' <span class="lang-badge" title="Клиентът се записа от английската страница. Обади се на английски.">EN</span>' : '';
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  // ---------- календар за месеца ----------
  function renderCal() {
    var data = state.data, now = data.now, ym = state.month;
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    var dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    var lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // понеделник първи
    var byDate = {}, evBy = {};
    data.days.forEach(function (d) { byDate[d.date] = d; });
    (data.events || []).forEach(function (e) { (evBy[e.date] = evBy[e.date] || []).push(e); });
    var cells = [];
    // с Tab се влиза в календара веднъж; между дните се ходи със стрелките
    var stop = state.calFocus && state.calFocus.slice(0, 7) === ym ? state.calFocus : state.day.slice(0, 7) === ym ? state.day : now.date.slice(0, 7) === ym ? now.date : null;
    for (var i = 0; i < lead; i++) cells.push('<span class="cal-pad" aria-hidden="true"></span>');
    for (var d = 1; d <= dim; d++) {
      var iso = ym + '-' + pad2(d), day = byDate[iso], evs = evBy[iso] || [];
      var clients = evs.filter(function (e) { return e.kind === 'booking' && e.counted !== 'noshow'; }).length;
      var pend = evs.some(function (e) { return e.kind === 'booking' && e.status === 'pending' && !over(e); });
      var blocked = evs.some(function (e) { return e.kind !== 'booking'; });
      var closed = day && day.open == null;
      if (!stop && day) stop = iso;
      var cls = 'cal-day' + (!day ? ' is-out' : '') + (closed ? ' is-closed' : '') + (iso < now.date ? ' is-past' : '') +
        (iso === now.date ? ' is-today' : '') + (iso === state.day ? ' is-sel' : '');
      var label = cap(S.fmtDay(iso)) + ': ' + (!day ? 'графикът не стига до този ден' : closed && !clients ? 'почивен ден'
        : clients ? clients + (clients === 1 ? ' клиент' : ' клиенти') : 'няма записани') +
        (pend ? ', чака потвърждение' : '') + (blocked ? ', има заето време' : '');
      cells.push('<button type="button" class="' + cls + '" data-day="' + iso + '"' + (day ? ' tabindex="' + (iso === stop ? 0 : -1) + '"' : ' disabled') +
        ' aria-label="' + esc(label) + '" aria-pressed="' + (iso === state.day) + '">' +
        '<span class="cd-n nums">' + d + '</span>' +
        (clients ? '<span class="cd-c nums">' + clients + '</span>' : closed ? '<span class="cd-x">почивка</span>' : '') +
        (pend ? '<span class="cd-p"></span>' : '') + (blocked ? '<span class="cd-b"></span>' : '') + '</button>');
    }
    setHtml($('cal-grid'), cells.join(''));
    $('cal-h').textContent = cap(S.dayParts(ym + '-01').monLong) + ' ' + y;
    var firstM = data.days[0].date.slice(0, 7), lastM = data.days[data.days.length - 1].date.slice(0, 7);
    $('prev-month').disabled = ym <= firstM;
    $('next-month').disabled = ym >= lastM;
  }

  function pickDay(iso, scroll) {
    state.day = iso; state.month = iso.slice(0, 7); state.calFocus = null;
    renderCal(); renderDay();
    setDate(iso); // „Добави в графика“ записва в деня, който се вижда
    if (scroll) {
      var top = $('day-panel').getBoundingClientRect().top;
      if (top > window.innerHeight * 0.55 || top < 0) $('day-panel').scrollIntoView({ behavior: SMOOTH, block: 'start' });
    }
  }
  // към деня; за днес: към чертата „сега“, когато тя е далеч под заглавието
  function showDay(toNow) {
    var panel = $('day-panel'), line = toNow ? $('now-line') : null;
    if (line && line.getBoundingClientRect().top - panel.getBoundingClientRect().top > window.innerHeight * 0.6) line.scrollIntoView({ behavior: SMOOTH, block: 'center' });
    else panel.scrollIntoView({ behavior: SMOOTH, block: 'start' });
  }
  $('cal-grid').addEventListener('keydown', function (e) {
    var t = e.target.closest('.cal-day');
    if (!t || !state.data) return;
    var cur = t.dataset.day, step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key], iso = null;
    if (step) iso = S.addDays(cur, step);
    else if (e.key === 'Home') iso = cur.slice(0, 8) + pad2(1);
    else if (e.key === 'End') iso = cur.slice(0, 8) + pad2(new Date(Date.UTC(Number(cur.slice(0, 4)), Number(cur.slice(5, 7)), 0)).getUTCDate());
    if (!iso) return;
    e.preventDefault();
    var days = state.data.days;
    if (iso < days[0].date) iso = days[0].date;
    if (iso > days[days.length - 1].date) iso = days[days.length - 1].date;
    state.calFocus = iso; state.month = iso.slice(0, 7);
    renderCal();
    var b = $('cal-grid').querySelector('[data-day="' + iso + '"]');
    if (b) b.focus();
  });

  function renderDay() {
    var data = state.data, iso = state.day;
    var p = S.dayParts(iso), rel = S.relDay(iso, data.now);
    $('day-h').textContent = cap(p.wdLong) + ', ' + p.day + ' ' + p.monLong + (rel ? ' (' + rel + ')' : '');
    var day = data.days.filter(function (d) { return d.date === iso; })[0];
    var events = (data.events || []).filter(function (e) { return e.date === iso; }).sort(function (a, b) { return a.start - b.start; });
    var booked = events.filter(function (e) { return e.kind === 'booking' && e.counted !== 'noshow'; });
    var open = day && day.open != null;
    var people = booked.length + (booked.length === 1 ? ' клиент' : ' клиенти');
    $('day-meta').textContent = !day ? 'Графикът не стига до този ден.' : open
      ? 'Работно време ' + S.fmtTime(day.open) + '–' + S.fmtTime(day.close) + ' · ' + people
      : booked.length ? 'Почивен ден · ' + people : 'Почивен ден.';

    // днес: черта „сега“ между миналото и предстоящото и етикет „следващ час“ на първия час след нея
    var now = data.now, today = iso === now.date, nowAt = -1, next = null;
    if (today) events.some(function (e) { if (e.kind === 'booking' && e.counted !== 'noshow' && e.start >= now.min) { next = e.id; return true; } return false; });
    var items = [];
    var put = function (html, end) { if (today && nowAt < 0 && end > now.min) nowAt = items.length; items.push(html); };
    var cursor = open ? day.open : null;
    events.forEach(function (ev) {
      if (cursor != null && ev.start > cursor) put(gap(cursor, ev.start), ev.start);
      put(eventRow(ev, ev.id === next), ev.end);
      if (cursor != null) cursor = Math.max(cursor, ev.end);
    });
    if (open && cursor < day.close) put(gap(cursor, day.close), day.close);
    if (today && items.length) items.splice(nowAt < 0 ? items.length : nowAt, 0, '<li class="now-line" id="now-line"><span class="nums">сега ' + S.fmtTime(now.min) + '</span></li>');
    if (!items.length) items.push('<li class="empty">Нищо записано.</li>');
    setHtml($('timeline'), items.join(''));
    $('day-hint').hidden = !events.length; // няма час за натискане: няма и подсказка

    var first = data.days[0].date, last = data.days[data.days.length - 1].date;
    $('prev-day').disabled = iso <= first;
    $('next-day').disabled = iso >= last;
  }

  function gap(a, b) {
    var past = state.day < state.data.now.date || (state.day === state.data.now.date && b <= state.data.now.min);
    return '<li class="slot-free' + (past ? ' is-past' : '') + '"><span class="t nums">' + S.fmtTime(a) + '–' + S.fmtTime(b) + '</span><span>свободно</span>' +
      '<button class="link-btn" type="button" data-add="' + state.day + '|' + a + '">' + (past ? 'Добави клиент без час' : 'Добави') + '</button></li>';
  }

  function statusOf(ev) {
    var booking = ev.kind === 'booking', done = booking && over(ev), noshow = ev.counted === 'noshow';
    return {
      done: done, noshow: noshow,
      kind: !booking ? 'is-block' : noshow ? 'is-noshow' : ev.status === 'pending' ? 'is-pending' : 'is-confirmed',
      // думите се отнасят за часа, не за човека: до име на жена „потвърден“ само би звучало грешно
      label: !booking ? 'заето'
        : noshow ? 'не дойде'
        : ev.status === 'pending' ? (done ? 'непотвърден час' : 'чака потвърждение')
        : done ? 'дойде' : 'потвърден час'
    };
  }

  // редът в графика е бутон: отваря картичката на клиента
  function eventRow(ev, isNext) {
    var booking = ev.kind === 'booking', st = statusOf(ev);
    var tags = (booking && ev.fromSite ? '<span class="ev-own">Твоята заявка от сайта</span>' : '') + (isNext ? '<span class="ev-next">следващ час</span>' : '');
    var title = booking ? esc(ev.name || 'Без име') + langBadge(ev) + ' <span class="ev-svc">' + esc(ev.service) + '</span>' : esc(ev.title || 'Заето');
    return '<li><button type="button" class="ev ' + st.kind + '" data-open="' + esc(ev.id) + '">' +
      '<span class="t nums">' + S.fmtTime(ev.start) + '–' + S.fmtTime(ev.end) + '</span>' +
      '<span class="ev-body">' + (tags ? '<span class="ev-tags">' + tags + '</span>' : '') +
      '<span class="ev-title">' + title + '</span>' +
      '<span class="ev-label">' + st.label + (ev.note ? ' · „' + esc(ev.note) + '“' : '') + '</span>' +
      (visitBadge(ev) ? '<span class="ev-loy">' + visitBadge(ev) + '</span>' : '') + '</span>' +
      '<span class="ev-go" aria-hidden="true">›</span></button></li>';
  }

  // ---------- картичка на клиента ----------
  function intlPhone(p) {
    var d = String(p || '').replace(/[^\d+]/g, '');
    if (d.indexOf('+') === 0) return d;
    if (d.indexOf('00') === 0) return '+' + d.slice(2);
    if (d.indexOf('359') === 0) return '+' + d;
    if (d.indexOf('0') === 0) return '+359' + d.slice(1);
    return d;
  }
  function tallyHtml(visit) {
    // след десетото квадратчетата продължават: 11 до 20, 21 до 30
    var every = loyalty().every || 10, pos = ((visit - 1) % every) + 1, base = visit - pos, out = '';
    for (var i = 1; i <= every; i++) out += '<li class="' + (i < pos ? 'is-done' : i === pos ? 'is-now' : '') + '">' + (base + i) + '</li>';
    return '<ol class="sh-tally" aria-hidden="true">' + out + '</ol>';
  }
  function sheetHtml(ev) {
    var booking = ev.kind === 'booking', st = statusOf(ev);
    var out = '<div class="sh-head"><p class="sh-when">' + esc(cap(shortDay(ev.date))) + ' · <span class="nums">' + S.fmtTime(ev.start) + '–' + S.fmtTime(ev.end) + '</span></p>' +
      '<button class="btn btn-quiet sh-close" type="button" data-close aria-label="Затвори"><svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true"><path d="M3 3l12 12M15 3L3 15" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></div>';
    if (!booking) {
      return out + '<h2 class="sh-name" id="sheet-name">' + esc(ev.title || 'Заето') + '</h2>' +
        '<p class="sh-sub">Заето време, добавено от панела.</p>' +
        (ev.kind === 'block' ? '<div class="sh-actions"><button class="btn btn-quiet" type="button" data-cancel="' + esc(ev.id) + '">Махни</button></div>' : '');
    }
    out += '<h2 class="sh-name" id="sheet-name">' + esc(ev.name || 'Без име') + langBadge(ev) + '</h2>' +
      '<p class="sh-sub"><span class="sh-st ' + st.kind + '">' + st.label + '</span> ' + esc(ev.service) + '</p>';

    // контакт
    var contact = '';
    if (ev.phone) {
      contact += '<a class="btn btn-call" href="tel:' + esc(intlPhone(ev.phone)) + '">Обади се</a>' +
        '<a class="btn btn-quiet" href="viber://chat?number=' + encodeURIComponent(intlPhone(ev.phone)) + '">Viber</a>';
    }
    if (ev.email) contact += '<a class="btn btn-quiet" href="mailto:' + esc(ev.email) + '">Пиши</a>';
    if (contact) out += '<div class="sh-contact">' + contact + '</div>';

    var facts = [
      ['Телефон', ev.phone ? '<a href="tel:' + esc(intlPhone(ev.phone)) + '" class="nums">' + esc(ev.phone) + '</a>' : '<span class="muted">не е оставен</span>'],
      ['Имейл', ev.email ? '<a href="mailto:' + esc(ev.email) + '">' + mailHtml(ev.email) + '</a>' : '<span class="muted">не е оставен</span>']
    ];
    if (ev.note) facts.push(['Бележка', '„' + esc(ev.note) + '“']);
    if (ev.lang === 'en') facts.push(['Език', 'английски: клиентът се записа от английската страница']);
    if (ev.ckey) facts.push(['Промоции', ev.promo ? 'иска да получава' : '<span class="muted">не иска</span>']);
    out += '<dl class="sh-facts">' + facts.map(function (f) { return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl>';

    // кое поред е подстригването
    var every = loyalty().every || 10, loy = '';
    if (st.noshow) loy = '<p>Клиентът не дойде, затова този час не се брои.</p>';
    else if (!ev.counts) loy = '<p>' + esc(ev.service) + ' не се брои за десетото подстригване.</p>';
    else if (!ev.ckey) loy = '<p>Без телефон и имейл подстригването не се брои.</p>';
    else if (ev.visit) {
      var nextFree = Math.ceil(ev.visit / every) * every;
      loy = '<p class="sh-visit">' + (st.done && ev.counted === '1' ? 'Беше ' : 'Това е ') + '<b>' + S.ord(ev.visit) + ' подстригване</b>' + (ev.free ? ' · <b class="is-free">безплатно</b>' : '') + '</p>' +
        tallyHtml(ev.visit) +
        '<p class="sh-sub">Досега: ' + (ev.total || 0) + ' ' + haircuts(ev.total || 0) + '.' +
        (ev.free ? '' : ' Безплатно ще е ' + S.ord(nextFree) + '.') + '</p>';
    }
    if (loy) out += '<div class="sh-loy">' + loy + '</div>';

    // действия
    var acts = '';
    if (!st.done) {
      if (ev.status === 'pending') acts += '<button class="btn btn-primary" type="button" data-confirm="' + esc(ev.id) + '">Потвърди</button>';
      acts += '<button class="btn btn-quiet" type="button" data-cancel="' + esc(ev.id) + '">' + (ev.status === 'pending' ? 'Откажи' : 'Откажи часа') + '</button>';
    } else {
      acts += st.noshow || ev.status === 'pending'
        ? '<button class="btn btn-quiet" type="button" data-came="' + esc(ev.id) + '">Дойде</button>'
        : '<button class="btn btn-quiet" type="button" data-noshow="' + esc(ev.id) + '">Не дойде</button>';
    }
    out += '<div class="sh-actions">' + acts + '</div>';
    // „Изтрий“ маха записа, без да уведомява клиента (за пробни заявки). Преброено подстригване не се трие, за да не се разминава броят.
    if (ev.counted !== '1') out += '<p class="sh-del"><button class="link-btn del-btn" type="button" data-del="' + esc(ev.id) + '">Изтрий ' + (ev.status === 'pending' ? 'заявката' : 'часа') + '</button></p>';
    return out;
  }
  function openSheet(id) {
    var ev = ((state.data && state.data.events) || []).filter(function (x) { return x.id === id; })[0];
    if (!ev) return;
    state.sheet = id;
    stale($('sheet-body')); setHtml($('sheet-body'), sheetHtml(ev));
    var dlg = $('ev-sheet');
    if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute('open', '');
    dlg.scrollTop = 0; // картичката е една за всички: не се отваря превъртяна от предишния клиент
  }
  function closeSheet() {
    var dlg = $('ev-sheet');
    state.sheet = null;
    if (dlg.close) { if (dlg.open) dlg.close(); } else dlg.removeAttribute('open');
  }
  $('ev-sheet').addEventListener('click', function (e) { if (e.target === this) closeSheet(); });
  $('ev-sheet').addEventListener('close', function () { state.sheet = null; });

  // ---------- действия ----------
  document.addEventListener('click', function (e) {
    var t = e.target.closest('button');
    if (!t || t.disabled) return;
    var events = (state.data && state.data.events) || [];
    if (t.dataset.open) { openSheet(t.dataset.open); return; }
    if (t.hasAttribute('data-close')) { closeSheet(); return; }
    if (t.dataset.day) { pickDay(t.dataset.day, true); return; }
    // картичката се затваря чак след като действието е прието: при „Отказ“ на въпроса тя остава отворена
    var inSheet = !!t.closest('#ev-sheet');
    var find = function (id) { return events.filter(function (x) { return x.id === id; })[0]; };
    var when = function (x) { return ' (' + shortDay(x.date) + ', ' + S.fmtTime(x.start) + ')'; };
    // заявката или часът са изчезнали от екрана: с клавиатура продължаваш от заглавието на списъка или на деня
    var toList = function () { if (!idle()) return; var h = $(inSheet ? 'day-h' : 'pending-h'); h.setAttribute('tabindex', '-1'); focusOn(h); };

    if (t.dataset.confirm) {
      if (state.busy) return;
      var cv = find(t.dataset.confirm);
      busy(t, 'Потвърждавам…');
      // в демото не тръгва имейл: казваме какво става в истинския сайт
      act('admin_confirm', { id: t.dataset.confirm }).then(function (res) {
        if (!res || !res.ok) return;
        if (inSheet) closeSheet();
        // „Потвърдено.“ го казва редът под заглавието; ако часът липсва в списъка, излиза като кратко съобщение
        if (cv) pendingStatus(cv); else notice('Потвърдено.');
      });
    }
    if (t.dataset.cancel) {
      if (state.busy) return;
      var ev = find(t.dataset.cancel), booking = !!ev && ev.kind === 'booking';
      // системният въпрос има бутони „OK“ и „Отказ“: последното изречение казва кой от двата отказва часа
      var ask = booking
        ? 'Да откажа ли часа на ' + (ev.name || 'клиента') + when(ev) + '? Часът ще се освободи за други клиенти.' +
          (ev.email ? ' В истинския панел клиентът получава имейл за отказа, но е добре и да му се обадиш.' : ' Клиентът не е оставил имейл, затова му се обади.') +
          '\n\nНатисни „OK“, за да откажеш часа.'
        : 'Да махна ли „' + ((ev && ev.title) || 'Заето') + '“' + (ev ? when(ev) : '') + ' от графика?';
      if (!confirm(ask)) return;
      if (inSheet) closeSheet(); else busy(t, 'Отказвам…');
      act('admin_cancel', { id: t.dataset.cancel, notify: true }, booking ? 'Часът е отказан.' : 'Махнато от графика.').then(toList);
    }
    if (t.dataset.del) {
      if (state.busy) return;
      var dv = find(t.dataset.del);
      var what = dv ? (dv.status === 'pending' ? 'заявката на ' : 'часа на ') + (dv.name || 'клиента') + when(dv) : 'този запис';
      var off = dv && dv.status === 'pending' ? 'Откажи' : 'Откажи часа';
      var real = !dv || over(dv) || !(dv.email || dv.phone) ? ''
        : dv.email ? '\n\nВ истинския панел при „' + off + '“ клиентът получава имейл за отказа, а при „Изтрий“ не получава.'
        : '\n\nКлиентът не е оставил имейл. Ако часът е уговорен, обади се на клиента.';
      if (!confirm('Да изтрия ли ' + what + '? Записът се маха от графика и никой не получава имейл.' + real)) return;
      if (inSheet) closeSheet(); else busy(t, 'Изтривам…');
      act('admin_cancel', { id: t.dataset.del, notify: false }, 'Изтрито.').then(toList);
    }
    if (t.dataset.noshow) {
      if (state.busy) return;
      var ns = find(t.dataset.noshow);
      if (!confirm((ns && ns.name ? ns.name : 'Клиентът') + ' не дойде ли? Часът се отбелязва като пропуснат и не се брои.')) return;
      if (inSheet) closeSheet();
      act('admin_visit', { id: t.dataset.noshow, came: false }, 'Отбелязано: не дойде.');
    }
    if (t.dataset.came) {
      if (state.busy) return;
      if (inSheet) closeSheet();
      act('admin_visit', { id: t.dataset.came, came: true }).then(function (res) {
        if (res && res.ok) notice(res.visit ? 'Преброено: ' + S.ord(res.visit) + ' подстригване' + (res.free ? ', безплатно.' : '.') : 'Отбелязано: дойде.');
      });
    }
    if (t.dataset.fix) {
      var cur = t.dataset.n, nm = t.dataset.name || 'този клиент';
      var v2 = prompt('Колко подстригвания има ' + nm + ' досега?', cur);
      if (v2 == null || !String(v2).trim()) return; // празно поле е отказ, а не нула
      var n2 = Number(String(v2).trim());
      if (!(n2 >= 0 && n2 <= 999) || Math.round(n2) !== n2) { alert('Напиши цяло число.'); return; }
      S.call('admin_client_set', { pin: state.pin, key: t.dataset.fix, n: n2 }).then(function (res) {
        if (!res || !res.ok) { alert((res && res.message) || 'Не стана.'); return; }
        loadClients($('client-search').elements.q.value.trim());
        load();
      });
    }
    if (t.dataset.promo) {
      var on = t.dataset.on === '1', pname = t.dataset.name || '';
      if (on && !confirm((pname ? pname + '\n\n' : '') + 'Клиентът съгласен ли е да получава промоции и съобщения от салона?')) return;
      S.call('admin_client_promo', { pin: state.pin, key: t.dataset.promo, on: on }).then(function (res) {
        if (!res || !res.ok) { alert((res && res.message) || 'Не стана.'); return; }
        loadClients($('client-search').elements.q.value.trim());
        loadPromo();
        load();
      });
    }
    if (t.dataset.goto) {
      pickDay(t.dataset.goto, false);
      // целта е самият час: ако не се вижда заедно със заглавието на деня, екранът отива до него
      var seeRow = rowOf(t.dataset.see);
      if (seeRow) { seeDayRow(seeRow); focusOn(seeRow); }
      else {
        showDay(false);
        // с клавиатура продължаваш от деня, а не от бутона, който остана горе
        $('day-h').setAttribute('tabindex', '-1'); focusOn($('day-h'));
      }
    }
    if (t.dataset.add) {
      var parts = t.dataset.add.split('|');
      var f = $('add-form').elements;
      setDate(parts[0]); setTime(f.start, Number(parts[1])); syncEnd();
      clearErrors($('add-form')); addDone('');
      // показва се цялата част заедно със заглавието ѝ; на телефон клавиатурата не изскача сама върху формата
      $('add-panel').scrollIntoView({ behavior: SMOOTH, block: 'start' });
      if (FINE) focusOn(f.kind.value === 'block' ? f.title : f.first);
    }
  });

  // редът на един час в графика за деня
  function rowOf(id) {
    return id ? [].filter.call($('timeline').querySelectorAll('[data-open]'), function (b) { return b.getAttribute('data-open') === id; })[0] || null : null;
  }
  // Показва реда: когато се събира на екрана заедно със заглавието на деня, денят застава горе;
  // иначе редът идва в средата. За няколко секунди е ограден, за да се намери с един поглед.
  var seenTimer = 0;
  function seeDayRow(row) {
    var panel = $('day-panel'), top = panel.getBoundingClientRect().top, r = row.getBoundingClientRect();
    if (r.bottom - top <= window.innerHeight - 96) panel.scrollIntoView({ behavior: SMOOTH, block: 'start' });
    else row.scrollIntoView({ behavior: SMOOTH, block: 'center' });
    [].forEach.call($('timeline').querySelectorAll('.is-seen'), function (b) { b.classList.remove('is-seen'); });
    row.classList.add('is-seen');
    clearTimeout(seenTimer);
    seenTimer = setTimeout(function () { row.classList.remove('is-seen'); }, 4000);
  }
  function shift(n) {
    var days = state.data.days.map(function (d) { return d.date; });
    var i = days.indexOf(state.day) + n;
    if (i >= 0 && i < days.length) pickDay(days[i], false);
  }
  function shiftMonth(n) {
    var y = Number(state.month.slice(0, 4)), m = Number(state.month.slice(5, 7)) - 1 + n;
    var d = new Date(Date.UTC(y, m, 1));
    state.month = d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1); state.calFocus = null;
    renderCal();
  }
  $('prev-month').addEventListener('click', function () { shiftMonth(-1); });
  $('next-month').addEventListener('click', function () { shiftMonth(1); });
  $('prev-day').addEventListener('click', function () { shift(-1); });
  $('next-day').addEventListener('click', function () { shift(1); });
  $('today').addEventListener('click', function () { pickDay(state.data.now.date, false); showDay(true); });
  // „Обнови“: докато зарежда, бутонът е зает; на телефон накрая съобщението долу казва, че е станало (там часът в лентата не се вижда)
  $('refresh').addEventListener('click', function () {
    var b = this;
    if (b.disabled) return;
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    var done = function (ok) {
      b.disabled = false; b.removeAttribute('aria-busy');
      if (idle()) focusOn(b);
      // успехът се казва долу само когато часът в лентата не се вижда (телефон); грешката се казва винаги
      if (state.pin && (!ok || !$('updated').getClientRects().length)) notice(ok ? 'Обновено ' + S.fmtTime(S.sofiaNow().min) + '.' : $('updated').textContent || 'Не стана. Опитай пак.');
    };
    loadClients($('client-search').elements.q.value.trim()); loadPromo();
    load().then(done, function () { done(false); });
  });
  // лентата с частите: отива до частта, без да сменя адреса; „Днес“ връща графика на днешния ден
  $('jump').addEventListener('click', function (e) {
    var a = e.target.closest('a'), sec = a && $(a.getAttribute('href').slice(1));
    if (!sec) return;
    e.preventDefault();
    if (a.hasAttribute('data-today') && state.data) { pickDay(state.data.now.date, false); showDay(true); }
    else sec.scrollIntoView({ behavior: SMOOTH, block: 'start' });
    var h = sec.querySelector('h2');
    if (h) { h.setAttribute('tabindex', '-1'); focusOn(h); }
  });
  // редът показва в коя част си: последната, чието начало е минало под него
  var jumpTick = 0;
  function markJump() {
    jumpTick = 0;
    var links = $('jump').querySelectorAll('a'), cur = null, i, sec;
    if (!state.pin || !$('jump').getClientRects().length) return;
    for (i = 0; i < links.length; i++) {
      sec = $(links[i].getAttribute('href').slice(1));
      if (sec && sec.getBoundingClientRect().top <= 96) cur = links[i];
    }
    // краят на страницата: последната част е твърде къса, за да стигне горе
    if (window.innerHeight + window.pageYOffset >= document.documentElement.scrollHeight - 2) cur = links[links.length - 1];
    for (i = 0; i < links.length; i++) {
      if (links[i] === cur) links[i].setAttribute('aria-current', 'true'); else links[i].removeAttribute('aria-current');
    }
  }
  function markSoon() { if (!jumpTick) jumpTick = (window.requestAnimationFrame || setTimeout)(markJump); }
  window.addEventListener('scroll', markSoon, { passive: true });
  window.addEventListener('resize', markSoon);
  // „Започни отначало“ е бутон с data-demo-reset: демо скриптът изчиства всичко и връща към сайта

  // ---------- ръчно добавяне ----------
  // часовете са падащи списъци по 15 минути, 24-часов формат (без AM/PM)
  function timeOptions(sel) {
    var out = '';
    for (var m = 7 * 60; m <= 22 * 60; m += 15) out += '<option value="' + m + '">' + S.fmtTime(m) + '</option>';
    sel.innerHTML = out;
  }
  function setTime(sel, min) {
    if (![].some.call(sel.options, function (o) { return Number(o.value) === min; })) {
      var o = document.createElement('option'); o.value = min; o.textContent = S.fmtTime(min);
      var after = [].filter.call(sel.options, function (x) { return Number(x.value) > min; })[0];
      sel.insertBefore(o, after || null);
    }
    sel.value = String(min);
  }
  function fillServices() {
    $('add-service').innerHTML = cfg.services.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + ' · ' + s.minutes + ' мин</option>'; }).join('');
    var f = $('add-form').elements, now = S.sofiaNow();
    timeOptions(f.start); timeOptions(f.end);
    fillDates();
    var round = Math.min(Math.max(Math.floor(now.min / 15) * 15, 7 * 60), 22 * 60);
    setTime(f.start, round); syncEnd();
  }
  // „Ден“ е списък с думи („Вт, 8 дек (днес)“) от две седмици назад до последния ден, който графикът показва
  function fillDates() {
    var sel = $('add-form').elements.date, now = S.sofiaNow(), keep = sel.value, closed = {}, out = '', i, iso, rel;
    ((state.data && state.data.days) || []).forEach(function (d) { if (d.open == null) closed[d.date] = true; });
    for (i = -14; i < cfg.daysAhead; i++) {
      iso = S.addDays(now.date, i); rel = S.relDay(iso, now);
      out += '<option value="' + iso + '">' + esc(cap(shortDay(iso)) + (rel ? ' (' + rel + ')' : '') + (closed[iso] ? ' · почивен' : '')) + '</option>';
    }
    if (sel.__html !== out) { sel.innerHTML = out; sel.__html = out; }
    setDate(keep || state.day || now.date);
  }
  function setDate(iso) {
    var sel = $('add-form').elements.date;
    if (![].some.call(sel.options, function (o) { return o.value === iso; })) {
      var o = document.createElement('option'); o.value = iso; o.textContent = cap(shortDay(iso));
      var after = [].filter.call(sel.options, function (x) { return x.value > iso; })[0];
      sel.insertBefore(o, after || null);
    }
    sel.value = iso;
  }
  // „До“ върви след „От“: един час по-късно, освен ако вече е избран по-късен край; по-ранните часове не се избират
  var endPicked = false;
  function syncEnd() {
    var f = $('add-form').elements, start = toMin(f.start.value), end = toMin(f.end.value);
    if (start == null) return;
    if (!endPicked || end == null || end <= start) setTime(f.end, Math.min(start + 60, 23 * 60 + 45));
    [].forEach.call(f.end.options, function (o) { o.disabled = Number(o.value) <= start; });
  }
  $('add-form').elements.start.addEventListener('change', syncEnd);
  $('add-form').elements.end.addEventListener('change', function () { endPicked = true; });
  // съобщението под „Добави“ и връзката към новия ред
  function addDone(text, id) {
    var see = $('add-see');
    $('add-msg').textContent = text || '';
    see.hidden = !id;
    if (id) see.setAttribute('data-see', id); else see.removeAttribute('data-see');
    if (text) reveal(id ? see : $('add-msg'));
  }
  // щом започне следващ запис, старото „Добавено.“ се маха
  ['input', 'change'].forEach(function (type) {
    $('add-form').addEventListener(type, function () { if ($('add-msg').textContent || !$('add-see').hidden) addDone(''); });
  });
  $('add-see').addEventListener('click', function () {
    var id = this.getAttribute('data-see'), row = id ? $('timeline').querySelector('[data-open="' + id + '"]') : null;
    if (row) { row.scrollIntoView({ behavior: SMOOTH, block: 'center' }); focusOn(row); } else showDay(false);
  });
  $('add-form').addEventListener('change', function (e) {
    if (e.target.name !== 'kind') return;
    var block = e.target.value === 'block';
    clearErrors($('add-form')); // грешката е била за другия вид запис
    document.querySelector('.kind-booking').hidden = block;
    document.querySelector('.kind-block').hidden = !block;
  });
  function toMin(v) { return v === '' || v == null || isNaN(Number(v)) ? null : Number(v); }

  // при въведен телефон: колко подстригвания има клиентът
  var peekTimer = null;
  function peek() {
    clearTimeout(peekTimer);
    var f = $('add-form').elements, out = $('add-client');
    var key = S.clientKey(f.phone.value, '');
    out.classList.remove('is-free');
    if (key.length < 9) { out.textContent = ''; return; }
    peekTimer = setTimeout(function () {
      S.call('admin_clients', { pin: state.pin, q: key }).then(function (res) {
        if (!res || !res.ok || S.clientKey(f.phone.value, '') !== key) return;
        var c = res.clients.filter(function (x) { return x.key === key; })[0];
        var svc = cfg.services.filter(function (s) { return s.id === f.service.value; })[0] || cfg.services[0];
        var next = c ? c.next : 1, free = S.isFree(next) && countsSvc(svc.name);
        if (c && c.name && !f.first.value.trim() && !f.last.value.trim()) {
          var nm = String(c.name).trim().split(/\s+/);
          f.first.value = nm[0] || ''; f.last.value = nm.slice(1).join(' ');
        }
        out.innerHTML = (c ? esc(c.name || 'Клиентът') + ' има ' + c.n + ' ' + haircuts(c.n) + '. ' : 'Нов клиент. ') +
          (countsSvc(svc.name) ? 'Това ще е <b>' + S.ord(next) + ' подстригване' + (free ? ' · безплатно' : '') + '</b>.' : esc(svc.name) + ' не се брои за десетото подстригване.');
        out.classList.toggle('is-free', free);
      }).catch(function () {});
    }, 350);
  }
  $('add-form').elements.phone.addEventListener('input', peek);
  $('add-service').addEventListener('change', peek);

  $('add-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target.elements, btn = e.target.querySelector('button[type="submit"]');
    var kind = f.kind.value, start = toMin(f.start.value);
    if (state.busy) return;
    clearErrors(e.target); addDone('');
    if (!f.date.value) { fieldError(f.date, 'Избери ден.'); return; }
    if (start == null) { fieldError(f.start, 'Избери начален час.'); return; }
    var payload = { kind: kind, date: f.date.value, start: start }, counted = false;
    if (kind === 'booking') {
      var svc = cfg.services.filter(function (s) { return s.id === f.service.value; })[0] || cfg.services[0];
      var first = f.first.value.trim().replace(/\s+/g, ' '), last = f.last.value.trim().replace(/\s+/g, ' ');
      if (!first) { fieldError(f.first, 'Напиши името на клиента.'); return; }
      if (!last) { fieldError(f.last, 'Напиши фамилията на клиента.'); return; }
      var phone = f.phone.value.trim(), phoneDigits = phone.replace(/\D/g, '').length;
      if (!phone) { fieldError(f.phone, 'Напиши телефона на клиента.'); return; }
      if (phoneDigits < 9 || phoneDigits > 15) { fieldError(f.phone, 'Телефонът изглежда непълен. Провери цифрите.'); return; }
      payload.end = start + svc.minutes; payload.service = svc.name; payload.name = first + ' ' + last; payload.phone = phone;
      var now = S.sofiaNow();
      payload.past = payload.date < now.date || (payload.date === now.date && payload.end <= now.min);
      counted = payload.past && countsSvc(svc.name); // минал час с подстригване се брои веднага
    } else {
      var end = toMin(f.end.value);
      if (end == null || end <= start) { fieldError(f.end, 'Часът „До“ трябва да е след „От“.'); return; }
      payload.end = end; payload.title = f.title.value.trim() || 'Заето';
    }
    // в това време вече има нещо: панелът пита, преди да запише втори човек в същия час
    var span = function (x) { return S.fmtTime(x.start) + '–' + S.fmtTime(x.end); };
    var clash = ((state.data && state.data.events) || []).filter(function (x) {
      return x.date === payload.date && x.counted !== 'noshow' && x.start < payload.end && x.end > payload.start;
    }).sort(function (a, b) { return a.start - b.start; });
    var taken = clash.filter(function (x) { return x.kind === 'booking'; }), held = clash.filter(function (x) { return x.kind !== 'booking'; });
    var ask = '';
    if (kind === 'booking' && taken.length) {
      ask = 'В това време вече има час: ' + (taken[0].name || 'клиент без име') + ' (' + span(taken[0]) + ')' +
        (taken.length > 1 ? ' и още ' + (taken.length - 1) : '') + '. Да добавя ли и този клиент?';
    } else if (kind === 'booking' && held.length) {
      ask = 'В това време е отбелязано „' + (held[0].title || 'Заето') + '“ (' + span(held[0]) + '). Да добавя ли клиента все пак?';
    } else if (kind !== 'booking' && taken.length) {
      ask = 'В това време има записани часове: ' + taken.length + '. Те остават в графика. Да отбележа ли заето все пак?';
    }
    if (ask && !confirm(ask)) { fieldError(f.start, 'В това време вече има запис. Избери друг час.'); return; }
    addDone('Записвам…');
    btn.disabled = true; btn.textContent = 'Записвам…';
    act('admin_add', payload).then(function (res) {
      btn.disabled = false; btn.textContent = 'Добави';
      if (idle()) focusOn(btn);
      if (res && res.ok) {
        var day = (state.data.days || []).filter(function (d) { return d.date === payload.date; })[0];
        f.first.value = ''; f.last.value = ''; f.phone.value = ''; f.title.value = ''; $('add-client').textContent = '';
        endPicked = false;
        // следващият запис започва след този, а не върху него
        setTime(f.start, Math.min(payload.end, 22 * 60)); syncEnd();
        pickDay(payload.date, false);
        // новият ред е над формата: връзката „Виж го в деня“ води до него
        addDone(counted ? 'Добавено и преброено.' : day && day.open == null ? 'Добавено. Този ден е почивен.' : 'Добавено.', res.id);
      } else addDone('');
    });
  });

  // ---------- клиенти ----------
  function clientRow(c) {
    return '<li class="client">' +
      '<div class="client-main"><p class="client-name">' + esc(c.name || 'Без име') + '</p>' +
      '<p class="client-meta nums">' + (c.phone ? telLink(c.phone) : esc(c.email || c.key)) + (c.last ? ' · последно ' + esc(shortDate(c.last)) : '') + '</p></div>' +
      '<p class="client-n nums"><b>' + c.n + '</b> ' + haircuts(c.n) + '</p>' +
      '<p class="client-next' + (c.nextFree ? ' is-free' : '') + '">Следващото: <span class="nowrap">' + S.ord(c.next) + (c.nextFree ? ' · безплатно' : '') + '</span></p>' +
      '<div class="client-acts"><button class="link-btn" type="button" data-fix="' + esc(c.key) + '" data-n="' + c.n + '" data-name="' + esc(c.name) + '">Поправи броя</button>' +
      '<button class="link-btn" type="button" data-promo="' + esc(c.key) + '" data-on="' + (c.promo ? '0' : '1') + '" data-name="' + esc(c.name) + '">' +
      (c.promo ? 'Махни от промоциите' : 'Добави в промоциите') + '</button>' +
      (c.promo ? '<p class="client-promo"><span>Иска промоции</span></p>' : '') + '</div></li>';
  }
  function telLink(p) { return '<a class="client-tel" href="tel:' + esc(intlPhone(p)) + '">' + esc(p) + '</a>'; }
  // Търсачката намира и хората с предстоящ час, които още нямат преброено подстригване (например току-що записалите се от сайта).
  function bookedRows(q, have) {
    var ql = q.toLowerCase(), qd = q.replace(/\D/g, ''), seen = {}, out = [];
    // един и същ номер, написан с +359 или с 0 отпред, е един и същ клиент
    var qn = qd.replace(/^00359/, '0').replace(/^359/, '0');
    ((state.data && state.data.events) || []).forEach(function (e) {
      if (e.kind !== 'booking' || e.counted === 'noshow' || over(e)) return;
      var key = e.ckey || (e.name + '|' + e.phone);
      if (have[key] || seen[key]) return;
      var hit = String(e.name || '').toLowerCase().indexOf(ql) >= 0 || String(e.email || '').toLowerCase().indexOf(ql) >= 0 ||
        (qd.length >= 3 && (String(e.phone || '').replace(/\D/g, '').indexOf(qd) >= 0 || S.clientKey(e.phone, '').indexOf(qn) >= 0));
      if (!hit) return;
      seen[key] = true; out.push(e);
    });
    return out;
  }
  function bookedRow(e) {
    var n = e.total || 0;
    return '<li class="client">' +
      '<div class="client-main"><p class="client-name">' + esc(e.name || 'Без име') + '</p>' +
      '<p class="client-meta nums">' + (e.phone ? telLink(e.phone) : esc(e.email || '')) + ' · има час на ' + esc(shortDay(e.date)) + ', ' + S.fmtTime(e.start) + '</p></div>' +
      '<p class="client-n nums"><b>' + n + '</b> ' + haircuts(n) + '</p>' +
      '<p class="client-next">' + (e.status === 'pending' ? 'Часът чака потвърждение' : 'Часът е потвърден') + '</p>' +
      '<div class="client-acts"><button class="link-btn" type="button" data-open="' + esc(e.id) + '">Виж часа</button></div></li>';
  }
  var clientsReq = 0;
  function showClients(res, q) {
    q = q || '';
    if (q !== state.clientsQ) state.clientsAll = false;
    state.clientsRes = res; state.clientsQ = q;
    drawClients();
  }
  // На телефон списъкът показва първите 8 и бутон за останалите; редът под него казва колко от всички се виждат.
  function drawClients() {
    var res = state.clientsRes, q = state.clientsQ, have = {};
    if (!res) return;
    var rows = res.clients.map(function (c) { have[c.key] = true; return clientRow(c); });
    if (q && state.data) rows = rows.concat(bookedRows(q, have).map(bookedRow));
    var shown = PHONE.matches && !state.clientsAll && rows.length > 8 ? 8 : rows.length, left = rows.length - shown;
    $('clients-total').textContent = q ? rows.length + ' от ' + res.total : res.total || '';
    setHtml($('clients-list'), rows.length
      ? rows.map(function (r, i) { return i < shown ? r : r.replace('<li class="client"', '<li class="client" hidden'); }).join('')
      : '<li class="empty">' + (q ? 'Няма клиент с такова име или телефон.' : 'Още няма преброени подстригвания.') + '</li>');
    var note = q
      ? (left ? 'Показани са ' + shown + ' от ' + rows.length + ' намерени.' : res.clients.length >= 50 ? 'Показани са първите ' + rows.length + '. Напиши още букви от името.' : '')
      : (shown < res.total ? 'Показани са ' + shown + ' от ' + res.total + '.' + (left ? '' : ' Останалите намираш с търсачката.') : '');
    $('clients-note').textContent = note; $('clients-note').hidden = !note;
    $('clients-more').textContent = left ? 'Покажи още ' + left : ''; $('clients-more').hidden = !left;
  }
  $('clients-more').addEventListener('click', function () {
    var at = [].filter.call($('clients-list').children, function (li) { return !li.hidden; }).length;
    state.clientsAll = true; drawClients();
    var li = $('clients-list').children[at];
    if (li) focusOn(li.querySelector('a, button'));
  });
  if (PHONE.addEventListener) PHONE.addEventListener('change', drawClients); else if (PHONE.addListener) PHONE.addListener(drawClients);
  function loadClients(q) {
    var mine = ++clientsReq;
    return S.call('admin_clients', { pin: state.pin, q: q || '' }).then(function (res) {
      if (mine !== clientsReq || !res || !res.ok) return;
      showClients(res, q);
      if (!q) saveCache('clients', res);
    }).catch(function () {});
  }
  var searchTimer = null;
  $('client-search').addEventListener('submit', function (e) { e.preventDefault(); loadClients(e.target.elements.q.value.trim()); });
  $('client-search').elements.q.addEventListener('input', function (e) {
    clearTimeout(searchTimer);
    var q = e.target.value.trim();
    searchTimer = setTimeout(function () { loadClients(q); }, 300);
  });

  // ---------- писмо до клиентите (промоции) ----------
  function promoMsg(text) { $('promo-msg').textContent = text || ''; if (text) reveal($('promo-msg')); }
  function loadPromo() {
    return S.call('admin_promo', { pin: state.pin }).then(function (res) {
      if (!res || !res.ok) return;
      showPromo(res);
      saveCache('promo', res);
    }).catch(function () {});
  }
  function showPromo(res) {
    state.promo = res;
    $('promo-count').textContent = res.total || '';
    $('promo-info').textContent = !res.total
      ? 'Още никой не е отметнал, че иска промоции. Отметката е във формата за записване на сайта.'
      : res.total + (res.total === 1 ? ' клиент иска да получава' : ' клиенти искат да получават') + ' промоции, ' + res.emails + ' от тях с имейл.' +
        (S.isDemo ? '' : ' Днес могат да тръгнат още ' + res.room + ' писма.'); // в демото писма не тръгват
    $('promo-send').disabled = !res.emails;
    $('promo-send').textContent = res.emails ? 'Изпрати на ' + res.emails : 'Изпрати';
    $('promo-phones-n').textContent = res.phones.length ? '(' + res.phones.length + ')' : '(0)';
    setHtml($('promo-phones'), res.phones.length ? res.phones.map(function (c) {
      return '<li><span>' + esc(c.name || 'Без име') + '</span> <a class="nums" href="tel:' + esc(c.phone.replace(/[^\d+]/g, '')) + '">' + esc(c.phone) + '</a></li>';
    }).join('') : '<li class="empty">Няма.</li>');
    $('promo-copy').hidden = !res.phones.length;
  }
  var promoArmed = 0;
  function promoSend(test) {
    var f = $('promo-form'), subject = f.elements.subject.value.trim(), text = f.elements.text.value.trim();
    clearErrors(f); promoMsg('');
    if (!subject) { fieldError(f.elements.subject, 'Напиши тема на писмото.'); return; }
    if (!text) { fieldError(f.elements.text, 'Напиши текста на писмото.'); return; }
    $('promo-send').disabled = true; $('promo-test').disabled = true;
    promoMsg('Момент…');
    // бутонът е бил изключен, докато писмото тръгва: фокусът от клавиатурата се връща на него
    var back = function () { var b = $(test ? 'promo-test' : 'promo-send'); if (idle() && !b.disabled) focusOn(b); };
    S.call('admin_promo_send', { pin: state.pin, subject: subject, text: text, test: !!test }).then(function (res) {
      $('promo-test').disabled = false;
      if (!res || !res.ok) { promoMsg((res && res.message) || 'Не стана. Опитай пак.'); loadPromo().then(back); return; }
      // демо: нищо не се изпраща, казваме какво става в истинския панел
      var n = res.sent || 0;
      if (res.test) promoMsg('В демото пробата не тръгва. В истинския панел пробното писмо идва в пощата на салона, за да го видиш преди клиентите.');
      else promoMsg('В демото писмото не тръгва. В истинския панел щеше да отиде до ' + n + (n === 1 ? ' клиент.' : ' клиенти.'));
      loadPromo().then(back);
    }).catch(function () { $('promo-test').disabled = false; promoMsg('Няма връзка със сървъра.'); loadPromo().then(back); });
  }
  $('promo-test').addEventListener('click', function () { promoArmed = 0; promoSend(true); });
  $('promo-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var n = (state.promo && state.promo.emails) || 0;
    if (!n) return;
    var pf = $('promo-form');
    clearErrors(pf); promoMsg(''); // старият резултат не остава под нова грешка
    if (!pf.elements.subject.value.trim()) { fieldError(pf.elements.subject, 'Напиши тема на писмото.'); return; }
    if (!pf.elements.text.value.trim()) { fieldError(pf.elements.text, 'Напиши текста на писмото.'); return; }
    if (Date.now() - promoArmed > 8000) {
      promoArmed = Date.now();
      // надписът остава къс, за да не се премести бутонът: второто натискане е на същото място
      $('promo-send').textContent = 'Да, изпрати на ' + n;
      promoMsg('Натисни още веднъж, за да потвърдиш. В истинския панел тогава писмото тръгва до ' + n + (n === 1 ? ' клиент.' : ' клиенти.'));
      // времето за потвърждение изтече: бутонът и редът под него се връщат заедно
      setTimeout(function () { if (promoArmed && Date.now() - promoArmed >= 8000) { promoArmed = 0; promoMsg(''); loadPromo(); } }, 8100);
      return;
    }
    promoArmed = 0;
    promoSend(false);
  });
  $('promo-copy').addEventListener('click', function () {
    var list = ((state.promo && state.promo.phones) || []).map(function (c) { return c.phone; });
    if (!list.length) return;
    // резултатът излиза като кратко съобщение долу на екрана: редът под бутоните може да е извън екрана
    var done = function () {
      var say = list.length === 1 ? 'Копиран е 1 телефон.' : 'Копирани са ' + list.length + ' телефона.';
      if (window.SalonDemo && typeof window.SalonDemo.toast === 'function') notice(say); else promoMsg(say);
    };
    if (navigator.clipboard) navigator.clipboard.writeText(list.join('\n')).then(done, function () { prompt('Копирай телефоните:', list.join(', ')); });
    else prompt('Копирай телефоните:', list.join(', '));
  });

  // ---------- старт ----------
  var saved = storedPin();
  if (saved) start(saved); else readyLogin();
  setInterval(function () { if (state.pin && !document.hidden && !state.busy) load(); }, 60000);
  // връщане от сайта (друг раздел или „назад“): новата заявка излиза веднага, без да се чака минута
  function comeBack() { if (state.pin && !document.hidden && !state.busy) load(); }
  document.addEventListener('visibilitychange', comeBack);
  window.addEventListener('pageshow', function (e) { if (e.persisted) comeBack(); });
})();
