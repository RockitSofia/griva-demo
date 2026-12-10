/* Демо слой за сайта и за панела: лентата най-горе, кратките съобщения долу, „Отначало“
   и връзките, които в демото не водят никъде (телефон, Viber, имейл, профили, карта).
   Зарежда се след config.js и schedule.js. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var PREFIX = 'griva-';            // всичко, което демото пази на устройството, започва така
  var NOTE_KEY = 'griva-reset-note';
  var SHOW_MS = 5000;

  // ---------- къде сме: език и страница ----------
  function isEN() { return /^en/i.test(root.getAttribute('lang') || ''); }
  function isPanel() { return !!doc.querySelector('#login, #login-view') || /admin(\.html)?\/?$/i.test(location.pathname); }

  var SAY = {
    bg: {
      tel: 'В демото не се звъни. В твоя сайт този бутон набира телефона на салона.',
      viber: 'В демото Viber не се отваря. В твоя сайт този бутон отваря чат със салона.',
      mail: 'В демото не се пращат съобщения. В твоя сайт този бутон отваря писмо до салона.',
      social: 'Салонът е измислен и няма профил. В твоя сайт този бутон води към твоя профил.',
      map: 'Адресът е измислен. В твоя сайт този бутон отваря Google Maps с пътя до салона.',
      other: 'В демото тази връзка не води никъде.',
      ask: 'Да започна ли демото отначало? Заявките и клиентите, които добави, ще се изтрият.',
      fresh: 'Демото започна отначало.'
    },
    en: {
      tel: 'Nothing is dialled in the demo. On your site this button calls the salon.',
      viber: 'Viber does not open in the demo. On your site this button opens a chat with the salon.',
      mail: 'No messages are sent in the demo. On your site this button opens an email to the salon.',
      social: 'The salon is made up and has no profile. On your site this button opens your profile.',
      map: 'The address is made up. On your site this button opens Google Maps with directions.',
      other: 'This link goes nowhere in the demo.',
      ask: 'Start the demo over? The requests and clients you added will be deleted.',
      fresh: 'The demo has started over.'
    },
    // панелът е само на български; връзките там са към клиента, не към салона
    panel: {
      tel: 'В демото не се звъни. В истинския панел този бутон набира клиента.',
      viber: 'В демото Viber не се отваря. В истинския панел този бутон отваря чат с клиента.',
      mail: 'В демото не се пращат съобщения. В истинския панел този бутон отваря писмо до клиента.'
    }
  };
  function say(key) {
    var site = SAY[isEN() ? 'en' : 'bg'];
    if (isPanel() && SAY.panel[key]) return SAY.panel[key];
    return site[key] || site.other;
  }

  function whenBody(fn) {
    if (doc.body) fn();
    else doc.addEventListener('DOMContentLoaded', fn);
  }

  // ---------- съобщение долу на екрана ----------
  var box = null, hideTimer = 0, clearTimer = 0;

  // отворената картичка на клиент в панела е <dialog> над всичко останало:
  // докато е отворена, съобщението влиза в нея, иначе остава скрито зад нея
  function host() {
    var open = doc.querySelectorAll('dialog[open]'), i;
    for (i = open.length - 1; i >= 0; i--) {
      try { if (open[i].matches(':modal')) return open[i]; } catch (e) { return open[i]; }
    }
    return doc.body;
  }
  function place(el) {
    var h = host(), moved = el.parentNode !== h;
    if (moved) h.appendChild(el);
    if (!el.hasAttribute('popover')) return;
    try {
      var open = el.matches(':popover-open');
      // вътре в картичката се показва наново, за да застане над нея
      if (open && (moved || h !== doc.body)) { el.hidePopover(); open = false; }
      if (!open) el.showPopover();
    } catch (e) { el.removeAttribute('popover'); }
  }
  function region() {
    if (box) return box;
    box = doc.createElement('div');
    box.className = 'demo-toast';
    box.setAttribute('role', 'status');
    box.setAttribute('aria-live', 'polite');
    if (typeof box.showPopover === 'function') box.setAttribute('popover', 'manual');
    doc.body.appendChild(box);
    place(box);
    return box;
  }
  function hide() {
    clearTimeout(hideTimer); clearTimeout(clearTimer);
    if (!box) return;
    box.classList.remove('is-on');
    clearTimer = setTimeout(function () { box.textContent = ''; }, 400);
  }
  function show(text) {
    var el = region();
    clearTimeout(hideTimer); clearTimeout(clearTimer);
    place(el);
    // нов текстов възел всеки път: така екранният четец го прочита и когато текстът е същият
    while (el.firstChild) el.removeChild(el.firstChild);
    el.appendChild(doc.createTextNode(text));
    el.classList.add('is-on');
    hideTimer = setTimeout(hide, SHOW_MS);
  }
  function toast(text) {
    text = text == null ? '' : String(text);
    whenBody(function () { if (text) show(text); else hide(); });
  }

  // ---------- отначало ----------
  function wipe(name) {
    try {
      var store = window[name], keys = [], i, k;
      for (i = 0; i < store.length; i++) { k = store.key(i); if (k && k.indexOf(PREFIX) === 0) keys.push(k); }
      keys.forEach(function (key) { store.removeItem(key); });
    } catch (e) {}
  }
  function wipeAll() {
    wipe('localStorage'); wipe('sessionStorage');
    try { window.sessionStorage.setItem(NOTE_KEY, '1'); } catch (e) {}
  }
  // още веднъж на излизане: заявка, която е била на път, може да запише нещо след първото изчистване
  function onLeave() { window.removeEventListener('pagehide', onLeave); wipeAll(); }
  var left = false; // страницата е напусната с „Отначало“
  function startOver() {
    if (!window.confirm(say('ask'))) return;
    wipeAll();
    left = true;
    // полетата се изчистват, за да не върне браузърът името и телефона на предишния човек при „назад“
    Array.prototype.forEach.call(doc.forms, function (f) { try { f.reset(); } catch (e) {} });
    window.addEventListener('pagehide', onLeave);
    location.href = 'index.html'; // спрямо страницата: от en/ остава на английската, от панела отива на сайта
  }
  // „назад“ след „Отначало“: ако браузърът покаже запазената стара страница, тя се зарежда наново
  window.addEventListener('pageshow', function (e) { if (e.persisted && left) location.reload(); });
  function freshNote() {
    var flag = null;
    try { flag = window.sessionStorage.getItem(NOTE_KEY); if (flag) window.sessionStorage.removeItem(NOTE_KEY); } catch (e) {}
    if (flag) setTimeout(function () { toast(say('fresh')); }, 300);
  }

  // ---------- натискания: „Отначало“ и връзките, които не водят никъде ----------
  function kindOf(a) {
    var href = (a.getAttribute('href') || '').replace(/^\s+/, '').toLowerCase();
    if (href.indexOf('tel:') === 0) return 'tel';
    if (href.indexOf('viber:') === 0) return 'viber';
    if (href.indexOf('sms:') === 0 || href.indexOf('mailto:') === 0) return 'mail';
    if (a.hasAttribute('data-demo')) {
      var kind = a.getAttribute('data-demo');
      return kind === 'social' || kind === 'map' ? kind : 'other';
    }
    return '';
  }
  doc.addEventListener('click', function (e) {
    var t = e.target;
    if (t && t.nodeType !== 1) t = t.parentElement;
    if (!t || !t.closest) return;
    if (t.closest('[data-demo-reset]')) {
      e.preventDefault(); e.stopPropagation();
      startOver();
      return;
    }
    var a = t.closest('a');
    var kind = a ? kindOf(a) : '';
    if (!kind) return;
    e.preventDefault(); e.stopPropagation();
    toast(say(kind));
  }, true);

  // ---------- височината на лентата: началният екран я изважда от своята ----------
  var watched = false;
  function barHeight() {
    var bar = doc.getElementById('demo-bar'); // на панела няма лента
    var h = bar ? bar.getBoundingClientRect().height : 0;
    root.style.setProperty('--demo-bar-h', (Math.round(h * 100) / 100) + 'px');
    if (bar && !watched && window.ResizeObserver) {
      watched = true;
      new window.ResizeObserver(barHeight).observe(bar); // шрифтът идва по-късно и лентата може да стане на два реда
    }
  }
  window.addEventListener('resize', barHeight);
  window.addEventListener('load', barHeight);
  doc.addEventListener('DOMContentLoaded', barHeight);

  window.SalonDemo = {
    pin: String((window.SALON && window.SALON.demoPin) || '1234'),
    toast: toast,
    startOver: startOver
  };

  whenBody(function () {
    region();
    barHeight();
    freshNote();
  });
})();
