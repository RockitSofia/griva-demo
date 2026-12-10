/* Записване на час: услуги, дни, часове, форма. Плюс свободните часове в началото и ценоразписът. */
(function () {
  'use strict';
  var S = window.SalonSchedule, cfg = window.SALON || S.cfg;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  var form = $('#booking');
  if (!form) return;
  var els = {
    svc: $('#svc-list'), days: $('#day-strip'), times: $('#time-grid'), timesNote: $('#time-note'),
    summary: $('#book-summary'), status: $('#book-status'), submit: $('#book-submit'),
    done: $('#book-done'), heroSlots: $('#hero-slots'), heroWhen: $('#hero-when'), prices: $('#price-rows')
  };
  var state = { data: null, service: cfg.services[0].id, date: null, start: null, sending: false };

  // ---------- текстове: български или английски (en/ е с <html lang="en">) ----------
  var EN = S.en;
  var PHONE = EN && cfg.phoneIntl ? cfg.phoneIntl : cfg.phone;
  var ROOT = document.documentElement.getAttribute('data-root') || ''; // английската страница е в en/, панелът е една папка нагоре
  var T = EN ? {
    min: 'min', book: 'Book', priceSoon: 'price to be confirmed', counts: 'counts towards the free 10th', countsN: 'counts towards the free ',
    week: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], closed: 'closed', full: 'full', closedLong: ', closed', fullLong: ', no available times', and: ' and ',
    noDays: 'No available days in the coming weeks. Call ', isTaken: ' is taken',
    freeTimes: function (rel, day) { return 'Available times ' + (rel ? rel + ', ' : 'on ') + day + '. Crossed-out times are taken.'; },
    noTimes: 'No available times on this day for this service.',
    pick: 'Pick a day and time', until: 'until ',
    heroFree: 'Available times', call: 'Call ', closedToday: 'Closed today. ',
    freeOn: function (rel, day) { return 'Available ' + (rel || 'on ' + day); },
    errTime: 'Pick a time in the calendar.', errFirst: 'Please enter your first name.', errLast: 'Please enter your surname.',
    errPhone: 'Please enter your phone number so we can call you to confirm.',
    errPhoneBad: 'The phone number looks incomplete. If it is not Bulgarian, add the country code, e.g. +44.',
    errEmail: 'The email address looks incomplete.', sending: 'Sending…',
    errTaken: 'Someone has just taken this time. Please pick another one.',
    errLimit: 'You already have a few requests in. Please call ' + PHONE + '.',
    errAny: 'Something went wrong. Try again or call ' + PHONE + '.',
    errNet: 'Could not reach the server. Try again or call ' + PHONE + '.',
    thanks: 'Thank you, ', got: function (day, time) { return 'Your request for ' + day + ' at ' + time + ' has been received. '; },
    how: function (phone, email) { return 'We will call you on ' + phone + ' to confirm.' + (email ? ' The confirmation will also go to ' + email + '.' : ''); },
    yours: 'The time is yours once we confirm it. If anything changes, call ',
    again: 'Book another appointment',
    demoSay: "This is what booking looks like for a client. Now see the same request in the salon's panel.",
    demoOpen: 'Open the salon panel',
    demoNote: 'Panel PIN: 1234. In the demo nobody will call you and no emails are sent. The request is kept only on this device. The panel is in Bulgarian.',
    loyFree: function (n) { return 'This will be your ' + n + ' haircut with us. It is free.'; },
    loy: function (n) { return 'This will be your <b>' + n + ' haircut</b> with us. '; },
    nextFree: 'The next one is free.', freeAt: function (n) { return 'Your ' + n + ' is free.'; },
    loading: 'Loading available times…', noLoad: 'The calendar did not load. Call ', noLoad2: ' and we will find you a time.', byPhone: 'Book by phone'
  } : {
    min: 'мин', book: 'Запази', priceSoon: 'цената предстои', counts: 'брои се за безплатното десето', countsN: 'брои се за безплатното ',
    week: ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Нд'], closed: 'почивка', full: 'пълно', closedLong: ', почивен ден', fullLong: ', няма свободни часове', and: ' и ',
    noDays: 'Няма свободни дни в следващите седмици. Обади се на ', isTaken: ' е зает',
    freeTimes: function (rel, day) { return 'Свободните часове ' + (rel ? rel + ', ' + day : inDay(day)) + '. Зачертаните са заети.'; },
    noTimes: 'В този ден няма свободен час за тази услуга.',
    pick: 'Избери ден и час', until: 'до ',
    heroFree: 'Свободни часове', call: 'Обади се на ', closedToday: 'Днес почиваме. ',
    freeOn: function (rel, day) { return 'Свободно ' + (rel || inDay(day)); },
    errTime: 'Избери час от календара.', errFirst: 'Напиши името си.', errLast: 'Напиши фамилията си.',
    errPhone: 'Напиши телефона си, за да ти се обадим и да потвърдим часа.',
    errPhoneBad: 'Телефонът изглежда непълен. Провери цифрите.',
    errEmail: 'Имейлът изглежда непълен.', sending: 'Изпращам…',
    errTaken: 'Някой току-що зае този час. Избери друг.',
    errLimit: null, errAny: 'Нещо се обърка. Опитай пак или се обади на ' + PHONE + '.',
    errNet: 'Няма връзка със сървъра. Опитай пак или се обади на ' + PHONE + '.',
    thanks: 'Благодарим, ', got: function (day, time) { return 'Заявката ти за ' + day + ', от ' + time + ' часа е получена. '; },
    how: function (phone, email) { return 'Ще ти се обадим на ' + phone + ', за да потвърдим.' + (email ? ' Потвърждението идва и на ' + email + '.' : ''); },
    yours: 'Часът е твой, след като го потвърдим. Ако нещо се промени, обади се на ',
    again: 'Запази още един час',
    demoSay: 'Така изглежда записването за клиента. Сега виж същата заявка в панела на салона.',
    demoOpen: 'Отвори панела на салона',
    demoNote: 'ПИН за панела: 1234. В демото никой няма да ти се обади и не се изпращат имейли. Заявката се пази само на това устройство.',
    loyFree: function (n) { return 'Това ще е твоето ' + n + ' подстригване при нас. Безплатно е.'; },
    loy: function (n) { return 'Това ще е твоето <b>' + n + ' подстригване</b> при нас. '; },
    nextFree: 'Следващото е безплатно.', freeAt: function () { return 'Всяко десето е безплатно.'; },
    loading: 'Зареждам свободните часове…', noLoad: 'Календарът не се зареди. Обади се на ', noLoad2: ' и ще ти намерим час.', byPhone: 'Запиши се по телефона'
  };
  // „в сряда“, но „във вторник“
  function inDay(day) { return (/^[вф]/i.test(day) ? 'във ' : 'в ') + day; }
  // името на услугата за показване; в календара и в броенето отива българското (s.name)
  function label(s) { return EN && s.en ? s.en : s.name; }

  function service() { return cfg.services.filter(function (s) { return s.id === state.service; })[0] || cfg.services[0]; }
  function priceText(s) { return s.price ? s.price + ' ' + cfg.currency : '—'; }
  function dayObj(date) { return state.data && state.data.days.filter(function (d) { return d.date === date; })[0]; }
  function freeOn(day) { return S.startsFor(day, service().minutes, state.data).filter(function (s) { return s.free; }); }

  // ---------- ценоразпис ----------
  // под услугите, които се броят за безплатното десето, пише го
  function noteFor(s) {
    var loy = cfg.loyalty || { services: [] };
    var counts = loy.services.indexOf(s.name) >= 0 && loy.every > 0;
    // при „всяко десето“ се пише с дума; при друго число остава цифрата
    var bits = [EN ? s.noteEn : s.note, counts ? (loy.every === 10 ? T.counts : T.countsN + S.ord(loy.every)) : ''].filter(Boolean);
    // всяка бележка е отделна част: на широк екран са на един ред с точка помежду им, на телефон са една под друга
    return bits.length ? '<span class="svc-note">' + bits.map(function (b) { return '<span class="svc-bit">' + esc(b) + '</span>'; }).join(' ') + '</span>' : '';
  }
  function renderPrices() {
    if (!els.prices) return;
    els.prices.innerHTML = cfg.services.map(function (s) {
      return '<tr>' +
        '<th scope="row"><span class="svc-name">' + esc(label(s)) + '</span>' + noteFor(s) + '</th>' +
        '<td class="nums">' + s.minutes + ' ' + T.min + '</td>' +
        '<td class="nums price' + (s.price ? '' : ' price-empty') + '">' + esc(priceText(s)) + (s.price ? '' : '<span class="sr-only">' + T.priceSoon + '</span>') + '</td>' +
        '<td class="row-action"><button type="button" class="button button-small" data-pick-service="' + esc(s.id) + '">' + T.book + '</button></td>' +
        '</tr>';
    }).join('');
    var missing = cfg.services.some(function (s) { return !s.price; });
    var note = $('#price-note');
    if (note) note.hidden = !missing;
  }

  // ---------- услуги ----------
  function renderServices() {
    els.svc.innerHTML = cfg.services.map(function (s) {
      return '<label class="svc-opt">' +
        '<input type="radio" name="service" value="' + esc(s.id) + '"' + (s.id === state.service ? ' checked' : '') + '>' +
        '<span class="svc-box"><span class="svc-name">' + esc(label(s)) + '</span>' +
        '<span class="svc-meta nums">' + s.minutes + ' ' + T.min + (s.price ? ' · ' + esc(priceText(s)) : '') + '</span></span>' +
        '</label>';
    }).join('');
  }

  // ---------- дни ----------
  // календар по седмици: понеделник до неделя, около месец напред
  function renderDays() {
    if (!state.data) return;
    var days = state.data.days;
    var lead = (S.weekday(days[0].date) + 6) % 7;
    var html = T.week.map(function (w) { return '<span class="day-head" aria-hidden="true">' + w + '</span>'; }).join('');
    for (var i = 0; i < lead; i++) html += '<span class="day-pad" aria-hidden="true"></span>';
    html += days.map(function (d) {
      var p = S.dayParts(d.date), rel = S.relDay(d.date, state.data.now);
      var closed = d.open == null, full = !closed && freeOn(d).length === 0;
      var tag = closed ? T.closed : full ? T.full : (rel || '');
      var dayLabel = S.fmtDay(d.date) + (closed ? T.closedLong : full ? T.fullLong : '');
      return '<label class="day-opt' + (closed || full ? ' is-off' : '') + (d.date === state.data.now.date ? ' is-today' : '') + '">' +
        '<input type="radio" name="day" value="' + d.date + '"' + (d.date === state.date ? ' checked' : '') + (closed || full ? ' disabled' : '') + ' aria-label="' + esc(dayLabel) + '">' +
        '<span class="day-box" aria-hidden="true"><span class="day-n nums">' + p.day + '</span><span class="day-tag">' + tag + '</span></span>' +
        '</label>';
    }).join('');
    els.days.innerHTML = html;
    var months = [];
    days.forEach(function (d) { var m = S.dayParts(d.date).monLong; if (months.indexOf(m) < 0) months.push(m); });
    var month = document.getElementById('pick-month');
    if (month) month.textContent = months.length > 1 ? months.slice(0, -1).join(', ') + T.and + months[months.length - 1] : months[0];
  }

  // ---------- часове ----------
  function renderTimes() {
    var day = dayObj(state.date);
    if (!day) { els.times.innerHTML = ''; els.timesNote.innerHTML = T.noDays + telLink() + '.'; return; }
    var list = S.startsFor(day, service().minutes, state.data).filter(function (s) { return !s.past; });
    var any = list.some(function (s) { return s.free; });
    els.times.innerHTML = list.map(function (s) {
      var t = S.fmtTime(s.t);
      if (!s.free) return '<span class="time-opt is-taken"><span aria-hidden="true">' + t + '</span><span class="sr-only">' + t + T.isTaken + '</span></span>';
      return '<label class="time-opt"><input type="radio" name="start" value="' + s.t + '"' + (s.t === state.start ? ' checked' : '') + '><span class="time-box nums">' + t + '</span></label>';
    }).join('');
    var rel = S.relDay(day.date, state.data.now);
    els.timesNote.textContent = any ? T.freeTimes(rel, S.fmtDay(day.date)) : T.noTimes;
    els.timesNote.classList.remove('is-error');
    // след „Изпрати“ без час: съобщението стои над часовете, докато човек избере час
    if (state.needTime && state.start == null && any) { els.timesNote.textContent = T.errTime; els.timesNote.classList.add('is-error'); }
  }

  function renderSummary() {
    var s = service();
    if (state.start == null || !state.date) {
      els.summary.innerHTML = '<span class="sum-main">' + T.pick + '</span><span class="sum-sub">' + esc(label(s)) + ' · ' + s.minutes + ' ' + T.min + '</span>';
      return;
    }
    els.summary.innerHTML = '<span class="sum-main">' + esc(cap(S.fmtDay(state.date))) + ', ' + S.fmtTime(state.start) + '</span>' +
      '<span class="sum-sub">' + esc(label(s)) + ' · ' + T.until + S.fmtTime(state.start + s.minutes) + (s.price ? ' · ' + esc(priceText(s)) : '') + '</span>';
  }
  function cap(str) { return str.charAt(0).toUpperCase() + str.slice(1); }
  function telLink() { return '<a class="link-plain nums" href="tel:' + esc(cfg.phoneLink) + '">' + esc(PHONE) + '</a>'; }

  // ---------- първата страница: свободни часове днес ----------
  function renderHero() {
    if (!els.heroSlots || !state.data) return;
    var first = cfg.services[0];
    var pick = null;
    state.data.days.some(function (d) {
      var free = S.startsFor(d, first.minutes, state.data).filter(function (s) { return s.free; });
      if (free.length) { pick = { day: d, free: free }; return true; }
      return false;
    });
    if (!pick) { els.heroWhen.textContent = T.heroFree; els.heroSlots.innerHTML = '<li class="hero-none">' + T.call + telLink() + '</li>'; heroReady(); return; }
    var rel = S.relDay(pick.day.date, state.data.now);
    var today = state.data.days[0];
    var prefix = (today && today.open == null && pick.day.date !== today.date) ? T.closedToday : '';
    els.heroWhen.textContent = prefix + T.freeOn(rel, S.fmtDay(pick.day.date));
    els.heroSlots.innerHTML = pick.free.slice(0, 4).map(function (s) {
      return '<li><a class="hero-slot nums" href="#zapazi" data-date="' + pick.day.date + '" data-start="' + s.t + '">' + S.fmtTime(s.t) + '</a></li>';
    }).join('');
    heroReady();
  }
  // свободните часове горе се показват наведнъж, когато дойдат (без „Виж календара“ преди тях)
  function heroReady() { var box = els.heroSlots && els.heroSlots.closest('.hero-live'); if (box) box.classList.add('is-ready'); }

  // ---------- избор ----------
  function chooseDefaultDay() {
    var keep = dayObj(state.date);
    if (keep && freeOn(keep).length) return;
    state.date = null;
    state.data.days.some(function (d) { if (freeOn(d).length) { state.date = d.date; return true; } return false; });
  }
  function validStart() {
    var day = dayObj(state.date);
    if (!day || state.start == null) return false;
    return S.startsFor(day, service().minutes, state.data).some(function (s) { return s.t === state.start && s.free; });
  }
  function renderAll() {
    // натискане преди да са дошли свободните часове: сменя се само услугата в обобщението
    if (!state.data) { renderSummary(); return; }
    chooseDefaultDay();
    if (!validStart()) state.start = null;
    renderDays(); renderTimes(); renderSummary(); renderHero();
  }

  form.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'service') { state.service = t.value; renderAll(); }
    else if (t.name === 'day') { state.date = t.value; state.start = null; renderTimes(); renderSummary(); }
    else if (t.name === 'start') { state.start = Number(t.value); state.needTime = false; renderTimes(); renderSummary(); setStatus(''); }
  });

  function preselect(date, start, serviceId) {
    if (serviceId) { state.service = serviceId; renderServices(); }
    if (date) state.date = date;
    state.start = start != null ? start : null;
    renderAll();
  }
  document.addEventListener('click', function (e) {
    var slot = e.target.closest('.hero-slot');
    if (slot && slot.dataset.date) {
      // след записване горе пак има свободни часове: докосването връща формата
      if (form.hidden) { els.done.hidden = true; form.hidden = false; setStatus(''); }
      state.needTime = false;
      preselect(slot.dataset.date, Number(slot.dataset.start), cfg.services[0].id);
      // В една колона (телефон, таблет) денят и часът вече са избрани: отиваме направо при избрания час и полето за име,
      // а не в началото на секцията, откъдето формата е два екрана надолу.
      var nameFld = form.elements.first.closest('.fld'), pickBox = form.querySelector('.book-pick');
      if (nameFld && pickBox && nameFld.getBoundingClientRect().top >= pickBox.getBoundingClientRect().bottom - 1 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.button) {
        e.preventDefault();
        // редът с избрания час е залепен горе; полето за име застава точно под него
        var y = nameFld.getBoundingClientRect().top + window.pageYOffset - els.summary.getBoundingClientRect().height - 16;
        window.scrollTo({ top: Math.max(0, y), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      }
    }
    var pickSvc = e.target.closest('[data-pick-service]');
    if (pickSvc) {
      preselect(null, null, pickSvc.dataset.pickService);
      document.getElementById('zapazi').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      var input = els.svc.querySelector('input:checked');
      if (input) input.focus({ preventScroll: true });
    }
  });

  // ---------- изпращане ----------
  // съобщенията с телефона на салона го показват като връзка, която набира
  function setStatus(msg, kind) {
    var parts = String(msg).split(PHONE);
    els.status.innerHTML = parts.map(esc).join(telLink());
    els.status.dataset.kind = kind || '';
  }
  function digits(s) { return String(s || '').replace(/\D/g, ''); }

  // грешка за конкретно поле: показва се точно под него, а не долу при бутона
  function fieldError(input, msg) {
    var id = 'err-' + input.name, p = document.getElementById(id);
    if (!p) {
      p = document.createElement('p'); p.className = 'fld-err'; p.id = id; p.setAttribute('role', 'alert');
      input.closest('.fld').insertAdjacentElement('afterend', p);
    }
    p.textContent = msg; p.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    var d = (input.getAttribute('aria-describedby') || '').split(' ').filter(Boolean);
    if (d.indexOf(id) < 0) { d.unshift(id); input.setAttribute('aria-describedby', d.join(' ')); }
    input.focus();
  }
  function clearFieldError(input) {
    var p = document.getElementById('err-' + input.name);
    if (p) p.hidden = true;
    input.removeAttribute('aria-invalid');
  }
  form.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid')) clearFieldError(e.target); });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.sending) return;
    var f = form.elements;
    var first = f.first.value.trim().replace(/\s+/g, ' '), last = f.last.value.trim().replace(/\s+/g, ' ');
    var name = (first + ' ' + last).trim(), phone = f.phone.value.trim(), email = f.email.value.trim();
    [f.first, f.last, f.phone, f.email].forEach(clearFieldError);
    setStatus('');
    if (state.start == null) {
      // съобщението стои и над часовете (там отива екранът), и под бутона
      setStatus(T.errTime, 'error');
      state.needTime = true; renderTimes();
      var firstTime = els.times.querySelector('input');
      if (firstTime) firstTime.focus({ preventScroll: true });
      els.timesNote.scrollIntoView({ behavior: 'auto', block: 'start' });
      return;
    }
    if (!first) { fieldError(f.first, T.errFirst); return; }
    if (!last) { fieldError(f.last, T.errLast); return; }
    if (!phone) { fieldError(f.phone, T.errPhone); return; }
    if (digits(phone).length < 9 || digits(phone).length > 15) { fieldError(f.phone, T.errPhoneBad); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fieldError(f.email, T.errEmail); return; }

    var s = service();
    var payload = {
      date: state.date, start: state.start, minutes: s.minutes, service: s.name,
      name: name, phone: phone, email: email, note: f.note.value.trim(), website: f.website.value, lang: EN ? 'en' : 'bg',
      promo: !!(f.promo && f.promo.checked)
    };
    var shown = { date: payload.date, start: payload.start, minutes: payload.minutes, service: payload.service, name: first, phone: phone, email: email };
    state.sending = true; els.submit.disabled = true; setStatus(T.sending);

    S.call('book', payload).then(function (res) {
      state.sending = false; els.submit.disabled = false;
      if (res && res.ok) { showDone(shown, res); return; }
      if (res && res.error === 'taken') {
        setStatus(T.errTaken, 'error');
        return load();
      }
      // съобщенията от сървъра са на български; на английската страница показваме наши
      if (res && res.error === 'bad') { setStatus(''); fieldError(f.phone, T.errPhoneBad); return; }
      if (EN) setStatus(res && res.error === 'limit' ? T.errLimit : T.errAny, 'error');
      else setStatus((res && res.message) || T.errAny, 'error');
    }).catch(function () {
      state.sending = false; els.submit.disabled = false;
      setStatus(T.errNet, 'error');
    });
  });

  // кое поред е подстригването: идва от системата за записване
  function loyaltyHtml(res) {
    var n = res && Number(res.visit), every = (res && Number(res.every)) || (cfg.loyalty && cfg.loyalty.every) || 10;
    if (!n) return '';
    if (res.free) return '<p class="done-loy is-free"><b>' + T.loyFree(S.ord(n)) + '</b></p>';
    var freeAt = Math.ceil(n / every) * every;
    var then = freeAt - n === 1 ? T.nextFree : T.freeAt(S.ord(freeAt));
    return '<p class="done-loy">' + T.loy(S.ord(n)) + then + '</p>';
  }

  function showDone(p, res) {
    els.done.innerHTML =
      '<h3 class="done-title" tabindex="-1">' + T.thanks + esc(p.name) + '.</h3>' +
      '<p class="lead">' + esc(T.got(S.fmtDay(p.date), S.fmtTime(p.start)) + T.how(p.phone, p.email)) + '</p>' +
      loyaltyHtml(res) +
      '<p>' + T.yours + '<a class="link-plain" href="tel:' + cfg.phoneLink + '">' + esc(PHONE) + '</a>.</p>' +
      '<div class="done-demo">' +
        '<p class="done-demo-say">' + T.demoSay + '</p>' +
        '<a class="button button-accent" href="' + esc(ROOT) + 'admin.html">' + T.demoOpen + '</a>' +
        '<p class="done-demo-note">' + T.demoNote + '</p>' +
      '</div>' +
      '<button type="button" class="button button-ink" id="book-again">' + T.again + '</button>';
    form.hidden = true; els.done.hidden = false;
    els.done.querySelector('.done-title').focus({ preventScroll: true });
    els.done.scrollIntoView({ behavior: 'auto', block: 'start' }); // целият екран застава горе, и когато заглавието е на два реда
    refreshHero(); // записаният час вече не се предлага в началото на страницата
    $('#book-again').addEventListener('click', function () {
      els.done.hidden = true; form.hidden = false; state.start = null; state.needTime = false; setStatus(''); load();
    });
  }

  // ---------- зареждане ----------
  // само свободните часове в началото (докато формата е скрита след записване)
  function refreshHero() {
    return S.call('slots').then(function (d) { if (d && d.ok) { state.data = d; if (form.hidden) renderHero(); else renderAll(); } }).catch(function () {});
  }
  // Страницата е отворена с #tseni, #kontakti…: браузърът отива там, преди календарът да се е появил,
  // а календарът после избутва всичко надолу. Връщаме секцията на мястото ѝ, ако човек още не е превъртал сам.
  var touched = false, anchored = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (type) {
    window.addEventListener(type, function () { touched = true; }, { passive: true, capture: true });
  });
  function keepAnchor() {
    if (anchored || touched) return;
    anchored = true;
    var id = location.hash.slice(1), target = null;
    try { target = id && id !== 'top' ? document.getElementById(decodeURIComponent(id)) : null; } catch (err) {}
    if (!target || target.id === 'zapazi') return;
    if (Math.abs(target.getBoundingClientRect().top) > innerHeight / 3) target.scrollIntoView({ behavior: 'auto', block: 'start' });
  }
  function load() {
    els.timesNote.classList.remove('is-error');
    els.timesNote.textContent = T.loading;
    return S.call('slots').then(function (data) {
      if (!data || !data.ok) throw new Error('bad');
      state.data = data;
      renderAll();
      keepAnchor();
    }).catch(function () {
      els.timesNote.innerHTML = T.noLoad + telLink() + T.noLoad2;
      if (els.heroWhen) els.heroWhen.textContent = T.byPhone;
      if (els.heroSlots) els.heroSlots.innerHTML = '<li><a class="hero-slot" href="tel:' + cfg.phoneLink + '">' + esc(PHONE) + '</a></li>';
      heroReady();
    });
  }

  renderPrices();
  renderServices();
  renderSummary();
  load();
  setTimeout(heroReady, 8000); // ако сървърът се бави много, показваме каквото има
  // връщане с „назад“ (например от панела): браузърът показва запазената страница, а часовете може вече да са други
  window.addEventListener('pageshow', function (e) { if (e.persisted && !state.sending) refreshHero(); });
  // опресняване на всеки 2 минути, за да е календарът актуален
  setInterval(function () { if (!state.sending && !document.hidden && !form.hidden) S.call('slots').then(function (d) { if (d && d.ok) { state.data = d; renderAll(); } }).catch(function () {}); }, 120000);
})();
