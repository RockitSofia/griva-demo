/*
  Общата логика на календара: дати по софийско време и примерните данни на демото,
  които се пазят само в браузъра (localStorage). Няма сървър и нищо не се изпраща.
  Използва се и от сайта (booking.js), и от панела на салона (admin.js).
*/
(function () {
  'use strict';
  var cfg = window.SALON;
  var TZ = 'Europe/Sofia';

  // английската страница (en/) е с <html lang="en">: там дните, месеците и „1st, 2nd“ са на английски
  var EN = document.documentElement.lang === 'en';
  var DAYS = EN ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
    : ['неделя', 'понеделник', 'вторник', 'сряда', 'четвъртък', 'петък', 'събота'];
  var DAYS_SHORT = EN ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : ['Нд', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  var MONTHS = EN ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
    : ['януари', 'февруари', 'март', 'април', 'май', 'юни', 'юли', 'август', 'септември', 'октомври', 'ноември', 'декември'];
  var MONTHS_SHORT = EN ? ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
    : ['яну', 'фев', 'мар', 'апр', 'май', 'юни', 'юли', 'авг', 'сеп', 'окт', 'ное', 'дек'];

  // ---------- дати ----------
  function sofiaNow() {
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
    }).formatToParts(new Date());
    var get = function (t) { return parts.filter(function (p) { return p.type === t; })[0].value; };
    return { date: get('year') + '-' + get('month') + '-' + get('day'), min: (Number(get('hour')) % 24) * 60 + Number(get('minute')) };
  }
  function parseISO(iso) { var p = iso.split('-').map(Number); return new Date(Date.UTC(p[0], p[1] - 1, p[2])); }
  function addDays(iso, n) { var d = parseISO(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function weekday(iso) { return parseISO(iso).getUTCDay(); }
  function fmtTime(min) { return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
  function fmtDay(iso) {
    var d = parseISO(iso);
    return EN ? DAYS[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()] : DAYS[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()];
  }
  function dayParts(iso) {
    var d = parseISO(iso);
    return { wd: DAYS_SHORT[d.getUTCDay()], wdLong: DAYS[d.getUTCDay()], day: d.getUTCDate(), mon: MONTHS_SHORT[d.getUTCMonth()], monLong: MONTHS[d.getUTCMonth()] };
  }
  function relDay(iso, now) {
    if (iso === now.date) return EN ? 'today' : 'днес';
    if (iso === addDays(now.date, 1)) return EN ? 'tomorrow' : 'утре';
    return null;
  }

  // Официалните празници с постоянна дата: салонът не работи и календарът ги показва като почивни дни.
  var HOLIDAYS = ['01-01', '03-03', '05-01', '05-06', '05-24', '09-06', '09-22', '12-24', '12-25', '12-26'];
  // работното време за дадена дата: [от, до] в минути или null за почивен ден
  function hoursOn(iso) { return HOLIDAYS.indexOf(iso.slice(5)) >= 0 ? null : cfg.demoHours[weekday(iso)]; }

  // Начални часове за даден ден и продължителност. Всеки елемент: { t, free, past }.
  function startsFor(day, minutes, data) {
    var out = [];
    if (!day || day.open == null) return out;
    var step = data.step || cfg.slotStep;
    var notice = data.notice != null ? data.notice : cfg.minNotice;
    for (var t = day.open; t + minutes <= day.close; t += step) {
      var past = day.date === data.now.date && t < data.now.min + notice;
      var clash = day.busy.some(function (b) { return t < b[1] && t + minutes > b[0]; });
      out.push({ t: t, free: !past && !clash, past: past });
    }
    return out;
  }

  // ---------- всяко десето подстригване ----------
  var LOY = cfg.loyalty || { every: 10, services: [] };
  // клиентът се познава по телефона (0850…), иначе по имейла
  function clientKey(phone, email) {
    var d = String(phone || '').replace(/\D/g, '');
    if (d.indexOf('00359') === 0) d = '0' + d.slice(5);
    else if (d.indexOf('359') === 0 && d.length === 12) d = '0' + d.slice(3);
    else if (d.length === 9 && /^[89]/.test(d)) d = '0' + d;
    if (d.length >= 9) return d;
    return String(email || '').trim().toLowerCase();
  }
  function countsService(name) { return LOY.services.indexOf(String(name || '')) >= 0; }
  function isFree(n) { return LOY.every > 0 && n > 0 && n % LOY.every === 0; }
  // 1-во, 2-ро, 7-мо, 10-то, 11-то, 21-во … (на английски: 1st, 2nd, 3rd, 4th, 11th …)
  function ord(n) {
    var t = n % 100, u = n % 10;
    if (EN) return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th');
    return n + '-' + (t >= 11 && t <= 19 ? 'то' : u === 1 ? 'во' : u === 2 ? 'ро' : u === 7 || u === 8 ? 'мо' : 'то');
  }

  // ---------- заявки ----------
  // В демото няма сървър: всяко действие се изпълнява от примерните данни в браузъра.
  function call(action, payload) {
    return Demo.handle(action, payload || {});
  }

  // ---------- ДЕМО: примерните данни ----------
  var Demo = (function () {
    var KEY = 'griva-demo-v1', PANEL_KEY = 'griva-panel';
    var PAST = 31;
    var STEP = cfg.slotStep || 30;
    var GAP = 21; // един клиент идва най-рано три седмици след предишния си час

    // Измислените клиенти са едни и същи на всяко устройство. Всеки има един телефон 0850 000 NNN:
    // код 085 не е раздаден в България, затова тези номера не звънят на никого.
    // С тримата от английската страница са 150: толкова трябват, за да се запълнят дните,
    // когато един клиент има най-много два часа за двата месеца, през поне три седмици.
    var ROSTER = 147;
    var WOMEN = ['Мария', 'Елена', 'Даниела', 'Росица', 'Десислава', 'Петя', 'Гергана', 'Виолета', 'Маргарита', 'Надежда',
      'Соня', 'Емилия', 'Румяна', 'Анна', 'Ваня', 'Цветелина', 'Теодора', 'Николина', 'Стефка', 'Калина',
      'Зорница', 'Милена', 'Албена', 'Антоанета', 'Биляна', 'Боряна', 'Валентина', 'Весела', 'Диана', 'Илияна',
      'Камелия', 'Катя', 'Кристина', 'Лиляна', 'Мариана', 'Михаела', 'Моника', 'Нели', 'Ралица', 'Светлана', 'Яна'];
    var MEN = ['Александър', 'Георги', 'Иван', 'Стоян', 'Николай', 'Симеон', 'Димитър', 'Васил', 'Красимир', 'Атанас',
      'Ангел', 'Илия', 'Даниел', 'Емил', 'Пламен', 'Румен', 'Любомир', 'Мирослав', 'Борислав', 'Радослав', 'Христо', 'Стефан', 'Ивайло'];
    var FAMILY = ['Иванов', 'Георгиев', 'Димитров', 'Петров', 'Николов', 'Стоянов', 'Христов', 'Тодоров', 'Илиев', 'Ангелов',
      'Василев', 'Атанасов', 'Маринов', 'Попов', 'Колев', 'Йорданов', 'Костов', 'Стефанов', 'Михайлов', 'Желев',
      'Кръстев', 'Русев', 'Савов', 'Цветков', 'Добрев', 'Пенев', 'Янков', 'Димов', 'Велев', 'Найденов',
      'Захариев', 'Борисов', 'Павлов', 'Асенов', 'Божилов', 'Кирилов', 'Лазаров', 'Генов', 'Симеонов', 'Тонев',
      'Кънчев', 'Вълчев', 'Минчев'];
    // записали се от английската страница: име, мъж ли е, от кой ден нататък (спрямо днес) идва
    var ENGLISH = [['Anna Rowe', false, -24], ['Oliver Hughes', true, -9], ['Sophie Marsh', false, 1]];
    var LATIN = { 'а': 'a', 'б': 'b', 'в': 'v', 'г': 'g', 'д': 'd', 'е': 'e', 'ж': 'zh', 'з': 'z', 'и': 'i', 'й': 'y', 'к': 'k',
      'л': 'l', 'м': 'm', 'н': 'n', 'о': 'o', 'п': 'p', 'р': 'r', 'с': 's', 'т': 't', 'у': 'u', 'ф': 'f', 'х': 'h', 'ц': 'ts',
      'ч': 'ch', 'ш': 'sh', 'щ': 'sht', 'ъ': 'a', 'ь': 'y', 'ю': 'yu', 'я': 'ya' };
    // детското подстригване се записва на името на родителя, с бележка за кого е („За сина ми, на 6.“)
    var KIDS = ['сина ми', 'дъщеря ми', 'внука ми', 'сина ми', 'дъщеря ми', 'внучката ми', 'племенника ми'];
    var NOTES = {
      'women-cut': ['Само краищата, моля.', 'Нося снимка на прическата.', 'Искам и бретон.'],
      'men-cut': ['Късо отстрани, отгоре по-дълго.', 'Както миналия път.'],
      'blow-dry': ['Косата ми е дълга до кръста.', 'Искам сешоар на вълни.'],
      'roots': ['Нося снимка на цвета.', 'Същият цвят като миналия път.'],
      'balayage': ['Нося снимка на цвета.', 'Досега съм се боядисвала вкъщи.'],
      'updo': ['За сватба, шаферка съм.', 'За семеен празник.']
    };
    // Колко често се тегли всяка услуга. Дългите услуги по-трудно намират място в деня, затова теглата им са по-високи:
    // записаните часове излизат около 30% дамско, 20% мъжко, 8% детско, 14% сешоар, 14% корени, 6% балеаж, 8% прическа.
    var WEIGHT = { 'women-cut': 28, 'men-cut': 16, 'kids-cut': 7, 'blow-dry': 13, 'roots': 16, 'balayage': 12, 'updo': 8 };
    var MEAN = 56; // средна дължина на един час в минути при това съотношение

    function load() {
      var today = sofiaNow().date, db = null;
      try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
      if (db && db.seedDate === today && db.events && db.clients) return db;
      // първо отваряне или нов ден: вчерашните данни и запазеният изглед на панела се махат, примерът се прави наново
      [KEY, PANEL_KEY].forEach(function (k) {
        try { localStorage.removeItem(k); sessionStorage.removeItem(k); } catch (e) {}
      });
      db = seed();
      save(db);
      return db;
    }
    function save(db) { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }

    // псевдослучайни числа: едни и същи за една и съща дата, на всяко устройство
    function rng(a) {
      return function () {
        a = (a + 1831565813) | 0;
        var t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }
    function latin(s) { return s.toLowerCase().split('').map(function (ch) { return LATIN[ch] != null ? LATIN[ch] : ch; }).join(''); }
    function hit(busy, a, b) { for (var i = 0; i < busy.length; i++) if (a < busy[i][1] && b > busy[i][0]) return busy[i]; return null; }

    function roster() {
      var list = [], w = 0, m = 0;
      var person = function (name, man, mail) {
        var i = list.length;
        var p = { i: i, name: name, man: man, phone: '0850 000 ' + (100 + i), email: i % 5 < 2 ? mail + '@example.com' : '',
          n: (i * 7 + 5) % 13, kid: 'За ' + KIDS[i % KIDS.length] + ', на ' + (4 + (i * 5) % 9) + '.', promo: i % 20 < 7, days: [] };
        list.push(p);
        return p;
      };
      for (var i = 0; i < ROSTER; i++) {
        var man = i % 4 === 3, first, fam;
        if (man) { first = MEN[(m * 7 + 2) % MEN.length]; fam = FAMILY[(m * 5 + 11) % FAMILY.length]; m++; }
        else { first = WOMEN[(w * 9 + 4) % WOMEN.length]; fam = FAMILY[(w * 6 + 1) % FAMILY.length] + 'а'; w++; }
        person(first + ' ' + fam, man, latin(first) + '.' + latin(fam));
      }
      ENGLISH.forEach(function (x) {
        var p = person(x[0], x[1], x[0].toLowerCase().replace(' ', '.'));
        p.en = true; p.held = true; p.from = x[2]; p.promo = false;
      });
      return list;
    }

    function pickService(r) {
      var total = 0, i;
      for (i = 0; i < cfg.services.length; i++) total += WEIGHT[cfg.services[i].id] || 5;
      r *= total;
      for (i = 0; i < cfg.services.length; i++) { r -= WEIGHT[cfg.services[i].id] || 5; if (r < 0) return cfg.services[i]; }
      return cfg.services[0];
    }

    // случаен свободен начален час (от тези, които сайтът предлага) за толкова минути
    function spot(R, h, busy, minutes) {
      var free = [], neat = [];
      for (var t = h[0]; t + minutes <= h[1]; t += STEP) {
        if (hit(busy, t, t + minutes)) continue;
        free.push(t);
        // по възможност без къс остатък до съседите, в който не се побира нищо
        var a = h[0], b = h[1];
        busy.forEach(function (x) { if (x[1] <= t && x[1] > a) a = x[1]; if (x[0] >= t + minutes && x[0] < b) b = x[0]; });
        if ((t === a || t - a >= 60) && (t + minutes === b || b - t - minutes >= 60)) neat.push(t);
      }
      if (neat.length) free = neat;
      return free.length ? free[Math.floor(R() * free.length)] : null;
    }

    // Реди часове през деня, докато се съберат около target минути. busy е заетото време, което се заобикаля.
    // Услуга, която не се побира, се пропуска: никога не се скъсява.
    function fill(R, h, busy, target) {
      var out = [], t = h[0], placed = 0;
      while (t < h[1] && target - placed >= 20) {
        var inside = hit(busy, t, t + 1);
        if (inside) { t = inside[1]; continue; }
        var room = h[1] - t;
        busy.forEach(function (b) { room -= Math.max(0, Math.min(b[1], h[1]) - Math.max(b[0], t)); });
        var q = Math.min(1, (target - placed) / Math.max(room, 1)), put = null;
        if (R() < STEP * q / (MEAN * (1 - q) + STEP * q)) {
          for (var k = 0; k < 3 && !put; k++) {
            var svc = pickService(R());
            if (svc.minutes <= target - placed + 20 && t + svc.minutes <= h[1] && !hit(busy, t, t + svc.minutes)) put = svc;
          }
        }
        if (put) {
          out.push({ start: t, svc: put }); placed += put.minutes; t += put.minutes;
          // след 45-минутна услуга следващият клиент идва веднага (в натоварен ден) или на кръгъл час
          if (t % STEP && R() > q) t += STEP - t % STEP;
        } else t += STEP - t % STEP;
      }
      return out;
    }

    function noteFor(e, k) {
      var svc = cfg.services.filter(function (s) { return s.name === e.service; })[0];
      if (svc && svc.id === 'updo' && /-0[56]-/.test(e.date)) return 'За абитуриентски бал.';
      var list = (svc && NOTES[svc.id]) || [];
      return list.length ? list[k % list.length] : '';
    }

    // Примерът: един месец назад и един месец напред в салон с един фризьор.
    // Всичко зависи само от днешната дата; само мястото на първата заявка зависи и от часа.
    function seed() {
      var now = sofiaNow(), today = now.date;
      var R = rng(Number(today.replace(/-/g, '')));
      var people = roster(), events = [], i;
      var hours = function (d) { return hoursOn(addDays(today, d)); };
      var svcOf = function (id) { return cfg.services.filter(function (s) { return s.id === id; })[0] || cfg.services[0]; };
      var first = cfg.services[0], mens = svcOf('men-cut'), kidsCut = svcOf('kids-cut');

      // работните дни от днес нататък
      var open = [];
      for (i = 0; i < cfg.daysAhead; i++) if (hours(i)) open.push(i);
      var near = open.slice(0, 3), later = open.filter(function (d) { return d > 0; });
      var dayA = later[0], dayB = later[1], dayWide = open[3];

      // „Обучение“: един следобед в делничен ден между 6 и 10 дни напред
      var train = null, shift = Math.floor(R() * 5);
      for (i = 0; i < 5 && train == null; i++) {
        var td = 6 + (shift + i) % 5, wd = weekday(addDays(today, td));
        if (wd >= 1 && wd <= 5 && wd !== 3 && hours(td)) train = td;
      }

      // клиентите с определена роля в примера не участват в случайното разпределяне
      var take = function (test) {
        var c = people.filter(function (p) { return !p.held && test(p); })[0];
        c.held = true;
        return c;
      };
      var tenth = take(function (p) { return !p.man && p.email; });   // следващото ѝ подстригване е десетото, безплатното
      var ninth = take(function (p) { return p.man; });               // следващото му е деветото
      var asks1 = take(function (p) { return !p.man && p.email; });   // заявка с бележка и имейл
      var asks2 = take(function (p) { return p.man && !p.email; });   // заявка без имейл, нов клиент
      tenth.n = 9; ninth.n = 8; asks1.n = 4; asks2.n = 0; asks2.promo = false;

      // запълване: минали дни около 70%, днес и следващите два работни дни около 60%, после намалява до 15% след три седмици
      var share = function (d) {
        if (d < 0) return 0.7 + R() * 0.05;
        if (near.indexOf(d) >= 0) return 0.58 + R() * 0.05;
        var from = near.length ? near[near.length - 1] : 0;
        if (d <= 21) return 0.5 - 0.35 * (d - from) / (21 - from) + (R() - 0.5) * 0.06;
        return 0.15 - 0.05 * (d - 21) / 9 + (R() - 0.5) * 0.04;
      };

      // Клиент за услугата в ден d: най-много два часа за двата месеца, през поне три седмици.
      // Мъжете идват за мъжко подстригване; детското се записва от родител.
      var choose = function (svc, d) {
        var kids = svc.id === 'kids-cut', man = svc.id === 'men-cut' || (kids && R() < 0.15);
        var en = kids ? null : people.filter(function (p) { return p.en && !p.days.length && d >= p.from && p.man === man; })[0];
        if (en) return en;
        var can = function (m) {
          return people.filter(function (p) {
            return !p.held && p.man === m && p.days.length < 2 && (!p.days.length || d - p.days[p.days.length - 1] >= GAP);
          });
        };
        var ok = can(man);
        if (!ok.length && kids) ok = can(!man);
        return ok.length ? ok[Math.floor(R() * ok.length)] : null;
      };
      var add = function (d, start, svc, c, status) {
        var e = { id: '', date: addDays(today, d), start: start, end: start + svc.minutes, kind: 'booking', status: status || 'confirmed',
          name: c.name, phone: c.phone, email: c.email, note: svc.id === 'kids-cut' ? c.kid : '', service: svc.name };
        if (c.en) e.lang = 'en';
        e.ckey = clientKey(e.phone, e.email);
        c.days.push(d);
        events.push(e);
        return e;
      };

      var slot1 = null, slot2 = null; // запазени места за двете заявки в следващия работен ден
      for (i = -PAST; i < cfg.daysAhead; i++) {
        var h = hours(i);
        if (!h) continue;
        var date = addDays(today, i), busy = [], plan = [], spare = i === 0 ? 25 : 0;
        // първо почивките и заетото време, после клиентите около тях
        if (weekday(date) === 3) busy.push([780, 840, 'Обедна почивка']);
        if (i === train) busy.push([840, 1080, 'Обучение']);
        var avail = h[1] - h[0];
        busy.forEach(function (b) {
          avail -= b[1] - b[0];
          events.push({ id: '', date: date, start: b[0], end: b[1], kind: 'block', title: b[2] });
        });
        var keep = function (minutes) { var s = spot(R, h, busy, minutes); if (s != null) busy.push([s, s + minutes]); return s; };
        if (i === dayA) {
          keep(2 * STEP + first.minutes); // остава свободно: така в следващия работен ден винаги има поне три часа за първата услуга
          var sa = keep(first.minutes);
          if (sa != null) plan.push({ start: sa, svc: first, who: tenth });
          slot1 = keep(first.minutes); slot2 = keep(mens.minutes);
          spare = 40;
        }
        if (i === dayB) {
          var sb = keep(mens.minutes);
          if (sb != null) plan.push({ start: sb, svc: mens, who: ninth });
        }
        if (i === dayWide) keep(180); // остава свободно: място за най-дългата услуга в близките дни
        var planned = 0;
        plan.forEach(function (p) { planned += p.svc.minutes; });
        plan.concat(fill(R, h, busy, share(i) * avail - planned - spare)).sort(function (a, b) { return a.start - b.start; }).forEach(function (p) {
          var c = p.who || choose(p.svc, i);
          // ако няма свободен мъж за мъжко подстригване, часът става детско (същите минути), записано от родител
          if (!c && p.svc === mens && kidsCut.minutes === mens.minutes) { p.svc = kidsCut; c = choose(kidsCut, i); }
          if (c) add(i, p.start, p.svc, c); // няма подходящ клиент: часът остава свободен
        });
      }

      // един клиент от последната седмица не е дошъл
      var week = addDays(today, -7);
      var late = events.filter(function (e) { return e.kind === 'booking' && e.date >= week && e.date < today && !e.note && !e.lang && e.end - e.start <= 60; });
      if (late.length) late[Math.floor(R() * late.length)].counted = 'noshow';

      // десетина часа са с бележка от клиента: пет минали и пет предстоящи
      var plain = events.filter(function (e) { return e.kind === 'booking' && !e.note && !e.lang && !e.counted; }), told = {};
      [plain.filter(function (e) { return e.date < today; }), plain.filter(function (e) { return e.date >= today; })].forEach(function (list) {
        var part = Math.floor(list.length / 5);
        for (var k = 0; k < 5 && part; k++) {
          var e = list[k * part + Math.floor(R() * part)];
          told[e.service] = (told[e.service] || 0) + 1;
          e.note = noteFor(e, told[e.service] - 1);
        }
      });

      // Две заявки чакат потвърждение. Едната е за днес, ако има свободен час поне два часа напред,
      // иначе и двете са за следващия работен ден.
      var t1 = null, h0 = hours(0);
      if (h0) {
        var mine = events.filter(function (e) { return e.date === today; }).map(function (e) { return [e.start, e.end]; });
        for (var t = h0[0]; t + first.minutes <= h0[1] && t1 == null; t += STEP) {
          if (t >= now.min + 120 && !hit(mine, t, t + first.minutes)) t1 = t;
        }
      }
      var ask = t1 != null ? add(0, t1, first, asks1, 'pending') : slot1 != null ? add(dayA, slot1, first, asks1, 'pending') : null;
      if (ask) ask.note = 'Искам да скъся около 5 см.';
      if (slot2 != null) add(dayA, slot2, mens, asks2, 'pending');

      // по дни, почивките преди клиентите за деня
      events.sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? -1 : 1;
        return (a.kind === 'block' ? 0 : 1) - (b.kind === 'block' ? 0 : 1) || a.start - b.start;
      });
      events.forEach(function (e, n) { e.id = 'demo-' + (n + 1); });
      return { seedDate: today, events: events, nextId: 1000, clients: seedClients(people, today) };
    }

    // Картоните на клиентите с броя подстригвания отпреди този месец.
    // Миналите часове от графика се добавят към него сами (settle), както в истинския панел.
    function seedClients(people, today) {
      var clients = {};
      people.forEach(function (p) {
        if (!p.n && !p.promo) return; // нов клиент без отметка за промоции още няма картон
        var key = clientKey(p.phone, p.email);
        // последното подстригване отпреди: поне месец преди днес и достатъчно преди първия записан час
        var last = -(33 + (p.i * 17) % 60);
        if (p.days.length && last > p.days[0] - GAP) last = p.days[0] - GAP - p.i % 10;
        var c = { key: key, name: p.name, phone: p.phone, email: p.email, n: p.n, last: p.n ? addDays(today, last) : '',
          free: LOY.every > 0 ? Math.floor(p.n / LOY.every) : 0 };
        if (p.promo) { c.promo = 'да'; c.promoWhen = addDays(today, -(9 + (p.i * 13) % 170)) + (p.i % 3 ? ', от сайта' : ', от панела'); }
        clients[key] = c;
      });
      return clients;
    }

    function bump(db, key, info, date, delta) {
      var c = db.clients[key] || (db.clients[key] = { key: key, name: '', phone: '', email: '', n: 0, last: '', free: 0 });
      if (info.name) c.name = info.name;
      if (info.phone) c.phone = info.phone;
      if (info.email) c.email = info.email;
      if (delta > 0) { c.n += 1; if (date && (!c.last || date > c.last)) c.last = date; if (isFree(c.n)) c.free += 1; }
      else if (c.n > 0) { if (isFree(c.n)) c.free = Math.max(0, c.free - 1); c.n -= 1; }
      return c;
    }
    function ended(e, now) { return e.date < now.date || (e.date === now.date && e.end <= now.min); }

    // потвърдените часове, чието време е минало, се броят (както в истинския панел)
    function settle(db) {
      var now = sofiaNow();
      db.events.forEach(function (e) {
        if (e.kind !== 'booking' || e.status !== 'confirmed' || e.counted || !ended(e, now)) return;
        var key = e.ckey || clientKey(e.phone, e.email);
        if (!key || !countsService(e.service)) { e.counted = 'no'; return; }
        var c = bump(db, key, e, e.date, 1);
        e.ckey = key; e.counted = '1'; e.visit = c.n;
      });
    }

    function clientOut(c) { return { key: c.key, name: c.name, phone: c.phone, email: c.email, n: c.n, last: c.last, free: c.free, next: c.n + 1, nextFree: isFree(c.n + 1), promo: c.promo === 'да', promoWhen: c.promoWhen || '' }; }

    function daysPayload(db) {
      var now = sofiaNow(), days = [];
      for (var i = 0; i < cfg.daysAhead; i++) {
        var date = addDays(now.date, i), h = hoursOn(date);
        var busy = db.events.filter(function (e) { return e.date === date; }).map(function (e) { return [e.start, e.end]; });
        days.push({ date: date, open: h ? h[0] : null, close: h ? h[1] : null, busy: busy });
      }
      return { ok: true, demo: true, now: now, step: cfg.slotStep, notice: cfg.minNotice, days: days };
    }

    function delay(v) { return new Promise(function (res) { setTimeout(function () { res(v); }, 350); }); }
    function err(code, message) { return delay({ ok: false, error: code, message: message }); }
    function checkPin(p) { return String(p.pin || '') === String(cfg.demoPin); }

    function handle(action, p) {
      var db = load();
      if (action === 'slots') return delay(daysPayload(db));

      if (action === 'book') {
        if (p.website) return delay({ ok: true, id: 'x' });
        var data = daysPayload(db);
        var day = data.days.filter(function (d) { return d.date === p.date; })[0];
        var minutes = Number(p.minutes) || 30;
        var ok = day && startsFor(day, minutes, data).some(function (s) { return s.t === Number(p.start) && s.free; });
        if (!ok) return err('taken', 'Този час вече е зает.');
        var pd = String(p.phone || '').replace(/\D/g, '');
        if (pd.length < 9 || pd.length > 15) return err('bad', 'Телефонът изглежда непълен. Провери цифрите.');
        var ev = {
          id: 'demo-' + (db.nextId++), date: p.date, start: Number(p.start), end: Number(p.start) + minutes, kind: 'booking',
          status: 'pending', name: p.name, phone: p.phone || '', email: p.email || '', note: p.note || '', service: p.service, created: Date.now(),
          fromSite: true // заявка от формата на сайта в този браузър: панелът я показва най-отгоре
        };
        if (p.lang === 'en') ev.lang = 'en';
        ev.ckey = clientKey(ev.phone, ev.email);
        // кое поред ще е подстригването: преброените + записаните преди него, които още не са преброени
        var visit = 0;
        if (ev.ckey && countsService(ev.service) && LOY.every > 0) {
          var cur = db.clients[ev.ckey];
          visit = (cur ? cur.n : 0) + 1;
          db.events.forEach(function (o) {
            if (o.kind !== 'booking' || o.ckey !== ev.ckey || o.counted || !countsService(o.service)) return;
            if (o.status !== 'pending' && o.status !== 'confirmed') return;
            if ((o.date + fmtTime(o.start)) < (ev.date + fmtTime(ev.start))) visit += 1;
          });
        }
        if (p.promo && ev.ckey) {
          var pc = db.clients[ev.ckey] || (db.clients[ev.ckey] = { key: ev.ckey, name: '', phone: '', email: '', n: 0, last: '', free: 0 });
          pc.name = ev.name; pc.phone = ev.phone; if (ev.email) pc.email = ev.email;
          if (pc.promo !== 'да') { pc.promo = 'да'; pc.promoWhen = sofiaNow().date + ', от сайта'; }
        }
        db.events.push(ev); save(db);
        return delay({ ok: true, id: ev.id, visit: visit || null, free: visit ? isFree(visit) : false, every: LOY.every });
      }

      if (action.indexOf('admin_') === 0 && !checkPin(p)) return err('pin', 'Грешен ПИН.');

      if (action === 'admin_login') return delay({ ok: true, demo: true });
      if (action === 'admin_list') {
        settle(db); save(db);
        var out = daysPayload(db), now = sofiaNow(), past = [];
        for (var k = PAST; k >= 1; k--) {
          var d0 = addDays(now.date, -k), h0 = hoursOn(d0);
          past.push({ date: d0, open: h0 ? h0[0] : null, close: h0 ? h0[1] : null, busy: [] });
        }
        out.days = past.concat(out.days);
        var ahead = {};
        out.events = db.events.filter(function (e) { return e.date >= past[0].date; }).map(function (e) { return Object.assign({}, e); })
          .sort(function (a, b) { return (a.date + fmtTime(a.start)).localeCompare(b.date + fmtTime(b.start)); });
        out.events.forEach(function (it) {
          if (it.kind !== 'booking') return;
          it.ckey = it.ckey || clientKey(it.phone, it.email);
          it.counts = countsService(it.service);
          var c = it.ckey ? db.clients[it.ckey] : null;
          it.total = c ? c.n : 0;
          it.promo = !!(c && c.promo === 'да');
          if (it.counted !== '1' && it.counts && it.ckey && it.counted !== 'noshow') { ahead[it.ckey] = (ahead[it.ckey] || 0) + 1; it.visit = it.total + ahead[it.ckey]; }
          it.free = !!(it.counts && it.visit && isFree(it.visit));
        });
        out.loyalty = LOY;
        return delay(out);
      }
      var idx = db.events.map(function (e) { return e.id; }).indexOf(p.id);
      if (action === 'admin_confirm') {
        if (idx < 0) return err('missing', 'Записът не е намерен.');
        db.events[idx].status = 'confirmed'; save(db);
        return delay({ ok: true, emailed: !!db.events[idx].email });
      }
      if (action === 'admin_visit') {
        if (idx < 0) return err('missing', 'Записът не е намерен.');
        var v = db.events[idx];
        if (!ended(v, sofiaNow())) return err('bad', 'Часът още не е минал.');
        var vkey = v.ckey || clientKey(v.phone, v.email);
        if (p.came) {
          if (v.counted === '1') return delay({ ok: true });
          v.status = 'confirmed';
          if (vkey && countsService(v.service)) { var vc = bump(db, vkey, v, v.date, 1); v.ckey = vkey; v.counted = '1'; v.visit = vc.n; save(db); return delay({ ok: true, visit: vc.n, free: isFree(vc.n) }); }
          v.counted = 'no'; save(db); return delay({ ok: true });
        }
        if (v.counted === '1' && vkey && db.clients[vkey]) bump(db, vkey, {}, '', -1);
        v.counted = 'noshow'; v.visit = null; save(db);
        return delay({ ok: true });
      }
      if (action === 'admin_clients') {
        var q = String(p.q || '').trim().toLowerCase();
        var qd = q.replace(/\D/g, '').replace(/^00359/, '0').replace(/^359/, '0');
        var all = Object.keys(db.clients).map(function (k) { return db.clients[k]; });
        var list = all.filter(function (c) {
          return !q || c.name.toLowerCase().indexOf(q) >= 0 || c.email.toLowerCase().indexOf(q) >= 0 || (qd.length >= 3 && c.key.indexOf(qd) >= 0);
        }).sort(function (a, b) { return (b.last || '').localeCompare(a.last || '') || b.n - a.n; });
        return delay({ ok: true, total: all.length, every: LOY.every, clients: list.slice(0, 50).map(clientOut) });
      }
      if (action === 'admin_client_set') {
        var n2 = Math.round(Number(p.n)), key2 = clientKey(p.key, p.key);
        if (!(n2 >= 0 && n2 <= 999) || !key2) return err('bad', 'Невалиден брой.');
        var c2 = db.clients[key2] || (db.clients[key2] = { key: key2, name: '', phone: /^\d+$/.test(key2) ? key2 : '', email: /@/.test(key2) ? key2 : '', n: 0, last: '', free: 0 });
        if (p.name) c2.name = String(p.name).slice(0, 60);
        c2.n = n2; save(db);
        return delay({ ok: true, client: clientOut(c2) });
      }
      if (action === 'admin_cancel') {
        if (idx < 0) return err('missing', 'Записът не е намерен.');
        db.events.splice(idx, 1); save(db);
        return delay({ ok: true });
      }
      if (action === 'admin_add') {
        var e2 = {
          id: 'demo-' + (db.nextId++), date: p.date, start: Number(p.start), end: Number(p.end), kind: p.kind === 'block' ? 'block' : 'booking',
          status: 'confirmed', name: p.name || '', phone: p.phone || '', email: p.email || '', note: p.note || '', service: p.service || '', title: p.title || ''
        };
        if (e2.kind === 'booking') e2.ckey = clientKey(e2.phone, '');
        db.events.push(e2); save(db);
        return delay({ ok: true, id: e2.id });
      }
      if (action === 'admin_client_promo') {
        var pk = clientKey(p.key, p.key), pcl = pk && db.clients[pk];
        if (!pcl) return err('missing', 'Няма такъв клиент.');
        var want = p.on ? 'да' : 'не';
        if (pcl.promo !== want) { pcl.promo = want; pcl.promoWhen = sofiaNow().date + ', от панела'; }
        save(db);
        return delay({ ok: true, client: clientOut(pcl) });
      }
      if (action === 'admin_promo') {
        var yes = Object.keys(db.clients).map(function (k) { return db.clients[k]; }).filter(function (c) { return c.promo === 'да'; });
        return delay({ ok: true, total: yes.length, emails: yes.filter(function (c) { return c.email; }).length,
          phones: yes.filter(function (c) { return c.phone; }).map(function (c) { return { name: c.name, phone: c.phone }; }), room: 75 });
      }
      if (action === 'admin_promo_send') {
        if (!String(p.subject || '').trim() || !String(p.text || '').trim()) return err('bad', 'Напиши тема и текст.');
        // в демото писмо не тръгва: връща се само до колко клиенти щеше да отиде
        if (p.test) return delay({ ok: true, demo: true, test: true, to: 'пощата на салона (в демото не тръгва истинско писмо)' });
        var sendTo = Object.keys(db.clients).filter(function (k) { return db.clients[k].promo === 'да' && db.clients[k].email; }).length;
        return delay({ ok: true, demo: true, sent: sendTo, failed: 0, left: 0, room: 75 });
      }
      if (action === 'admin_reset_demo') { localStorage.removeItem(KEY); return delay({ ok: true }); }
      return err('action', 'Непознато действие.');
    }

    // Още при зареждане: ако датата е нова, вчерашните данни се махат, преди панелът да покаже запазения си изглед.
    load();
    return { handle: handle };
  })();

  window.SalonSchedule = {
    cfg: cfg, call: call, isDemo: true, en: EN,
    sofiaNow: sofiaNow, addDays: addDays, weekday: weekday, fmtTime: fmtTime, fmtDay: fmtDay, dayParts: dayParts, relDay: relDay,
    startsFor: startsFor, DAYS: DAYS, MONTHS: MONTHS,
    clientKey: clientKey, ord: ord, isFree: isFree, countsService: countsService
  };
})();
