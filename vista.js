(function () {
  'use strict';
  // Built into the TV. Browsers may treat these two addresses differently on a secure page, so try both.
  var HELPERS = ['http://localhost:12345', 'http://127.0.0.1:12345'], HELPER_PATH = '/scfs/cl/js/vizio-companion-lib.js';
  var KEYS = { 37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'ok', 8: 'back', 27: 'back', 461: 'back', 10009: 'back' };
  var cfg = window.VISTA_CONFIG, testing = /[?&]test=1/.test(location.search);
  var apps = cfg.apps.filter(function (a) { return a.show; });
  var tiles = [], at = 0, busy = false, noteTimer, launchTimer;

  function $(id) { return document.getElementById(id); }
  function load(key, fallback) { try { return localStorage.getItem('vista.' + key) || fallback; } catch (e) { return fallback; } }
  function save(key, value) { try { localStorage.setItem('vista.' + key, value); } catch (e) { /* Still works, just forgets. */ } }
  // Reports go only to the computer that served the page, and only during a test.
  function report(type, data) {
    if (!testing) return;
    try {
      var x = new XMLHttpRequest();
      x.open('POST', '/report', true);
      x.setRequestHeader('Content-Type', 'application/json');
      x.send(JSON.stringify({ type: type, data: data }));
    } catch (e) { /* Testing only. */ }
  }
  function note(text, ms) {
    clearTimeout(noteTimer);
    $('note').textContent = text;
    $('note').className = 'on';
    if (ms) noteTimer = setTimeout(function () { $('note').className = ''; }, ms);
  }

  function clock() {
    var d = new Date(), h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2);
    $('time').textContent = (cfg.clock24Hour ? ('0' + h).slice(-2) : h % 12 || 12) + ':' + m;
    $('date').textContent = d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    setTimeout(clock, 60000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
  }

  // Frosted glass: a tiny copy of the wallpaper, stretched once. Much cheaper than live blur.
  function frost(img) {
    try {
      var c = document.createElement('canvas'), W = innerWidth, H = innerHeight, box = $('dock').getBoundingClientRect();
      c.width = 32; c.height = 18;
      var s = Math.max(32 / img.naturalWidth, 18 / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
      c.getContext('2d').drawImage(img, (32 - w) / 2, (18 - h) / 2, w, h);
      $('glass').style.background = 'url(' + c.toDataURL() + ') ' + -box.left + 'px ' + -box.top + 'px / ' + W + 'px ' + H + 'px no-repeat';
    } catch (e) { /* The plain translucent dock stays. */ }
  }
  function wallpaper() {
    var img = $('wall');
    img.onload = function () { img.className = 'ready'; frost(img); report('wallpaper', { ok: true }); };
    img.onerror = function () { report('wallpaper', { ok: false }); };
    img.src = cfg.wallpaper;
  }

  function select(i) {
    tiles[at].classList.remove('on');
    at = Math.max(0, Math.min(tiles.length - 1, i));
    tiles[at].classList.add('on');
    save('last', apps[at].id);
  }
  function open() {
    var a = apps[at], tv = window.VIZIO;
    if (busy) return;
    if (!tv || typeof tv.launchApp !== 'function') {
      note(a.name + ' can only be opened on the TV', 4000);
      report('launch', { app: a.id, sent: false });
      return;
    }
    busy = true;
    tiles[at].classList.add('press');
    note('Opening ' + a.name);
    report('launch', { app: a.id, sent: true });
    launchTimer = setTimeout(function () { release(); note(a.name + ' did not open. Press OK to try again.', 6000); report('launchTimeout', { app: a.id }); }, 12000);
    try { tv.launchApp(a.space, a.app, null, function () {}); } catch (e) { clearTimeout(launchTimer); release(); note(a.name + ' did not open', 5000); report('launchError', { app: a.id, error: String(e) }); }
  }
  function release() { busy = false; tiles[at].classList.remove('press'); }

  function onKey(e) {
    var k = KEYS[e.keyCode];
    report('key', { name: k || e.key, code: e.keyCode });
    if (!k) return;
    e.preventDefault();
    if (busy) return;
    if (k === 'left') select(at - 1);
    else if (k === 'right') select(at + 1);
    else if (k === 'ok' && !e.repeat) open();
  }

  function helper() {
    document.addEventListener('VIZIO_LIBRARY_DID_LOAD', function () {
      var names = [];
      for (var n in window.VIZIO) if (/input|hdmi|source|tuner|ambient|previous/i.test(n)) names.push(n);
      report('helper', { ready: true, names: names });
    });
    (function attempt(i) {
      if (i >= HELPERS.length) { report('helper', { ready: false }); return; }
      var s = document.createElement('script');
      s.src = HELPERS[i] + HELPER_PATH;
      s.onerror = function () { attempt(i + 1); };
      document.body.appendChild(s);
    })(0);
  }

  apps.forEach(function (a) {
    var t = document.createElement('div'), m = document.createElement('span');
    t.className = 'tile ' + a.id; m.className = 'mark'; m.textContent = a.name;
    t.setAttribute('aria-label', a.name);
    t.appendChild(m); $('dock').appendChild(t); tiles.push(t);
  });
  var last = load('last', ''), start = 0;
  apps.forEach(function (a, i) { if (a.id === last) start = i; });
  select(start);
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { clearTimeout(launchTimer); release(); $('note').className = ''; } });
  window.focus(); document.body.focus();
  clock(); wallpaper(); helper();
  var opens = Number(load('opens', 0)) + 1; save('opens', opens);
  report('loaded', { opens: opens, restored: last, focus: document.hasFocus() });
})();
