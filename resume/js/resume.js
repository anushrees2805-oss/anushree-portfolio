/* Anushree Sahu — road-trip resume
   The page is one long road: it starts at the study table and passes every
   stop on the way to the postcard at the end. The car follows the scroll. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- seeded randomness so the collage looks the same on every visit ---------- */
  function rng(seed) { var s = 0; for (var i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) | 0; return function () { s = (s * 1664525 + 1013904223) | 0; return ((s >>> 0) % 10000) / 10000; }; }
  var pick = function (r, a) { return a[Math.floor(r() * a.length)]; };

  /* scattered tilt on tags + interest cards */
  $$('.ltag, .like').forEach(function (el, i) { var r = rng('t' + i + el.textContent); el.style.setProperty('--rot', ((r() - .5) * 8).toFixed(1) + 'deg'); });

  /* torn paper edges: the paper is a clipped layer behind the content so the shadow survives */
  $$('.torn').forEach(function (el, k) {
    var r = rng('torn' + k), top = [], bot = [];
    for (var x = 0; x <= 100; x += 2.5) { top.push(x + '% ' + (r() * 9).toFixed(1) + 'px'); bot.unshift(x + '% calc(100% - ' + (r() * 9).toFixed(1) + 'px)'); }
    el.style.setProperty('--torn', 'polygon(' + top.concat(bot).join(',') + ')');
  });

  /* ---------- the road ---------- */
  var trip = $('#trip'), svg = $('#road'), car = $('#car'), puffs = $('#puffs');
  var paths = $$('path', svg), done = $('.road__done', svg);
  var stops = $$('.stop'), finish = $('.finish');
  var pins = [$('#startPin')].concat(stops.map(function (s) { return $('.pin', s); }), [$('#finishPin')]);
  var NAMES = ['Parked at the study table', 'Stop 01 · Hello', 'Stop 02 · Education', 'Stop 03 · Software', 'Stop 04 · Soft skills', 'Stop 05 · Core skills', 'Stop 06 · Experience', 'Stop 07 · Languages & interests', 'Arrived · Let\'s work together'];
  var geo = null, curLen = 0, lastLen = 0, lastPuff = 0, scale = 1, face = 1, wasMoving = true, carSvg = car.querySelector('svg');

  function abs(el) { var b = el.getBoundingClientRect(), t = trip.getBoundingClientRect(); return { x: b.left - t.left + b.width / 2, y: b.top - t.top + b.height / 2 }; }

  function build() {
    var W = trip.clientWidth, H = trip.scrollHeight, small = W < 820;
    scale = small ? 0.5 : (W < 1100 ? 0.78 : 0.9);
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.style.height = H + 'px';
    var P = pins.map(abs);
    if (small) P.forEach(function (p, i) { if (i > 0) p.x += (i % 2 ? -8 : 8); });
    var d = 'M' + P[0].x.toFixed(1) + ' ' + P[0].y.toFixed(1);
    for (var i = 1; i < P.length; i++) {
      var a = P[i - 1], b = P[i], k = (b.y - a.y) * 0.5;
      d += ' C' + a.x.toFixed(1) + ' ' + (a.y + k).toFixed(1) + ',' + b.x.toFixed(1) + ' ' + (b.y - k).toFixed(1) + ',' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
    }
    paths.forEach(function (p) { p.setAttribute('d', d); });
    var path = paths[0], total = path.getTotalLength(), n = Math.ceil(total / 6), pts = [], maxY = -1e9;
    for (var j = 0; j <= n; j++) { var L = total * j / n, q = path.getPointAtLength(L); maxY = Math.max(maxY, q.y); pts.push({ L: L, x: q.x, y: q.y, my: maxY }); }
    // length along the road at each stop
    var stopL = P.map(function (p) { var best = 0, bd = 1e12; pts.forEach(function (s) { var dd = (s.x - p.x) * (s.x - p.x) + (s.y - p.y) * (s.y - p.y); if (dd < bd) { bd = dd; best = s.L; } }); return best; });
    done.style.strokeDasharray = total + ' ' + total;
    geo = { total: total, pts: pts, stopL: stopL, P: P };
  }

  function lenForY(y) { // first point on the road that reaches this height
    var a = geo.pts, lo = 0, hi = a.length - 1;
    if (y <= a[0].y) return 0;
    if (y >= a[hi].my) return geo.total;
    while (lo < hi) { var m = (lo + hi) >> 1; if (a[m].my < y) lo = m + 1; else hi = m; }
    return a[lo].L;
  }
  function at(L) { var a = geo.pts, i = Math.max(0, Math.min(a.length - 1, Math.round(L / geo.total * (a.length - 1)))); return a[i]; }

  /* ---------- stops, odometer ---------- */
  var odoKm = $('#odoKm'), odoAt = $('#odoAt'), dots = $('#odoDots'), lastAt = -1;
  NAMES.forEach(function (nm, i) {
    var li = document.createElement('li'), b = document.createElement('button');
    b.type = 'button'; b.setAttribute('aria-label', 'Drive to ' + nm.replace(/^.*· /, ''));
    b.addEventListener('click', function () { stopTrip(); driveTo(i); });
    li.appendChild(b); dots.appendChild(li);
  });
  var dotBtns = $$('button', dots);
  function sectionFor(i) { return i === 0 ? null : (i <= stops.length ? stops[i - 1] : finish); }

  function updateStops() {
    var reach = innerHeight * 0.42, here = 0;
    geo.stopL.forEach(function (L, i) {
      if (curLen >= L - 8) here = i;
      var sec = sectionFor(i);
      if (sec && curLen >= L - reach) sec.classList.add('is-on');
      dotBtns[i].classList.toggle('is-done', curLen >= L - 8);
    });
    if (here !== lastAt) { lastAt = here; odoAt.textContent = NAMES[here]; }
    odoKm.textContent = 'km ' + (curLen / geo.total * 12.6).toFixed(1).padStart(4, '0');
  }


  /* ---------- engine sound: a soft two-stroke putter, only while the auto is moving ----------
     Browsers only allow sound after a tap or click, so it switches on with the first one. */
  var sndBtn = $('#sndBtn'), actx = null, eng = null, soundPref = true, lastEng = 0;
  try { soundPref = localStorage.getItem('as-resume-sound') !== 'off'; } catch (e) {}
  function sndLabel() {
    var live = actx && actx.state === 'running';
    sndBtn.classList.toggle('is-off', !soundPref);
    sndBtn.classList.toggle('is-wait', soundPref && !live);
    sndBtn.setAttribute('aria-pressed', soundPref && live ? 'true' : 'false');
    $('.snd__txt', sndBtn).textContent = !soundPref ? 'Sound off' : (live ? 'Sound on' : 'Tap for sound');
  }
  function makeEngine() {
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    actx = new AC();
    var master = actx.createGain(); master.gain.value = 0; master.connect(actx.destination);
    var lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 480; lp.Q.value = 0.7; lp.connect(master);
    var chug = actx.createGain(); chug.gain.value = 0.55; chug.connect(lp);
    var o1 = actx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 46; o1.connect(chug);
    var o2 = actx.createOscillator(); o2.type = 'square'; o2.frequency.value = 92;
    var g2 = actx.createGain(); g2.gain.value = 0.18; o2.connect(g2); g2.connect(chug);
    var len = actx.sampleRate * 2, buf = actx.createBuffer(1, len, actx.sampleRate), d = buf.getChannelData(0), last = 0;
    for (var i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.2; }
    var nz = actx.createBufferSource(); nz.buffer = buf; nz.loop = true;
    var bp = actx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 170; bp.Q.value = 0.8;
    var ng = actx.createGain(); ng.gain.value = 0.55; nz.connect(bp); bp.connect(ng); ng.connect(chug);
    var lfo = actx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 8;
    var lg = actx.createGain(); lg.gain.value = 0.42; lfo.connect(lg); lg.connect(chug.gain);
    [o1, o2, nz, lfo].forEach(function (n) { n.start(); });
    eng = { master: master, o1: o1, o2: o2, lfo: lfo, lp: lp };
  }
  function unlock() {
    if (!soundPref) return;
    if (!actx) makeEngine();
    if (actx && actx.state !== 'running') actx.resume().then(sndLabel, sndLabel); else sndLabel();
  }
  function engine(speed, now) {
    if (!eng || actx.state !== 'running' || now - lastEng < 45) return;
    lastEng = now;
    var t = actx.currentTime, s = Math.min(Math.abs(speed), 40);
    var vol = (!soundPref || document.hidden || s < 0.5) ? 0 : 0.035 + Math.min(1, s / 18) * 0.1;
    eng.master.gain.setTargetAtTime(vol, t, vol ? 0.08 : 0.25);
    eng.o1.frequency.setTargetAtTime(42 + s * 0.9, t, 0.15);
    eng.o2.frequency.setTargetAtTime(84 + s * 1.8, t, 0.15);
    eng.lfo.frequency.setTargetAtTime(7 + s * 0.22, t, 0.15);
    eng.lp.frequency.setTargetAtTime(380 + s * 11, t, 0.15);
  }
  sndBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    var live = actx && actx.state === 'running';
    if (soundPref && !live) { unlock(); return; }
    soundPref = !soundPref;
    try { localStorage.setItem('as-resume-sound', soundPref ? 'on' : 'off'); } catch (er) {}
    if (soundPref) unlock(); else if (eng) eng.master.gain.setTargetAtTime(0, actx.currentTime, 0.1);
    sndLabel();
  });
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { addEventListener(ev, unlock, { passive: true }); });
  document.addEventListener('visibilitychange', function () { if (eng) { lastEng = 0; engine(0, 1e12); lastEng = 0; } });
  sndLabel();

  /* ---------- the drive ---------- */
  function frame(t) {
    if (geo) {
      var target = lenForY(scrollY + innerHeight * 0.56 - (trip.getBoundingClientRect().top + scrollY));
      var diff = target - curLen;
      curLen += REDUCED ? diff : diff * 0.085;
      if (Math.abs(diff) < 0.3) curLen = target;
      var p = at(curLen), p0 = at(curLen - 5), p1 = at(curLen + 5);
      var ang = Math.atan2(p1.y - p0.y, p1.x - p0.x) * 180 / Math.PI + 90;
      car.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px) rotate(' + ang.toFixed(1) + 'deg) scale(' + scale + ')';
      done.style.strokeDashoffset = (geo.total - curLen).toFixed(1);
      var v = curLen - lastLen; lastLen = curLen;
      engine(v, t);
      var moving = Math.abs(v) > 0.6;
      if (moving !== wasMoving) { wasMoving = moving; car.classList.toggle('is-moving', moving); }
      if (!REDUCED && Math.abs(v) > 1.5 && t - lastPuff > 70) { lastPuff = t; puff(p, ang, v > 0); }
      updateStops();
    }
    requestAnimationFrame(frame);
  }
  function puff(p, ang, fwd) {
    var a = (ang - 90) * Math.PI / 180, back = (fwd ? -1 : 1) * 60 * scale, el = document.createElement('span');
    el.className = 'puff';
    el.style.left = (p.x + Math.cos(a) * back + (Math.random() - .5) * 8) + 'px';
    el.style.top = (p.y + Math.sin(a) * back + (Math.random() - .5) * 8) + 'px';
    puffs.appendChild(el); setTimeout(function () { el.remove(); }, 950);
  }

  /* ---------- "take the road trip": drives itself, stop by stop ---------- */
  var btn = $('#tripBtn'), playing = false, anim = null, wait = null;
  function scrollYFor(i) { var y = geo.P[i].y + (trip.getBoundingClientRect().top + scrollY); return Math.max(0, y - innerHeight * 0.56); }
  function ease(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function glide(toY, cb) {
    var from = scrollY, dist = toY - from, dur = REDUCED ? 1 : Math.max(900, Math.min(2600, Math.abs(dist) / 0.7)), t0 = performance.now();
    cancelAnimationFrame(anim);
    (function step(now) {
      var k = Math.min(1, (now - t0) / dur); scrollTo(0, from + dist * ease(k));
      if (k < 1) anim = requestAnimationFrame(step); else if (cb) cb();
    })(t0);
  }
  function driveTo(i) { glide(scrollYFor(i)); }
  function nextStop() { var i = 0; geo.stopL.forEach(function (L, k) { if (curLen >= L - 30) i = k + 1; }); return i; }
  function run(i) {
    if (!playing) return;
    if (i >= geo.P.length) { stopTrip(); return; }
    glide(scrollYFor(i), function () { wait = setTimeout(function () { run(i + 1); }, i === 0 ? 600 : 2300); });
  }
  function startTrip() { playing = true; btn.classList.add('is-playing'); $('.btn__ico', btn).textContent = '❚❚'; $('.btn__txt', btn).textContent = 'Pause the trip'; var i = nextStop(); run(i >= geo.P.length ? 0 : i); }
  function stopTrip() { playing = false; cancelAnimationFrame(anim); clearTimeout(wait); btn.classList.remove('is-playing'); $('.btn__ico', btn).textContent = '▶'; $('.btn__txt', btn).textContent = curLen > 10 ? 'Keep driving' : 'Take the road trip'; }
  btn.addEventListener('click', function () { playing ? stopTrip() : startTrip(); });
  ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { addEventListener(ev, function (e) { if (playing && !(e.type === 'keydown' && e.target === btn)) stopTrip(); }, { passive: true }); });

  /* fallback: if a card is well inside the screen, show it even if the car is still catching up */
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) e.target.classList.add('is-on'); }); }, { threshold: 0.35 });
    stops.concat([finish]).forEach(function (s) { io.observe(s); });
  }

  /* ---------- build once fonts + images have settled, and on resize ---------- */
  var rt;
  function rebuild() { build(); var t = lenForY(scrollY + innerHeight * 0.56 - (trip.getBoundingClientRect().top + scrollY)); if (!lastLen) { curLen = lastLen = t; } }
  addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(rebuild, 150); });
  if ('ResizeObserver' in window) new ResizeObserver(function () { clearTimeout(rt); rt = setTimeout(rebuild, 150); }).observe(trip);
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(function () { rebuild(); requestAnimationFrame(frame); });
  addEventListener('load', rebuild);
})();
