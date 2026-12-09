/* منصة حفظ المنهاج: الواجهة. بلا مكتبات؛ كل الشاشات تُرسم من هنا. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $('#view');
  var AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); }); }   // الأرقام: 1234 (طلب أمين)
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem('hm.' + k) || 'null');
      localStorage.setItem('hm.' + k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function dObj(iso) { return new Date(iso + 'T12:00:00Z'); }
  function addDays(iso, n) { var d = dObj(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function dayName(iso) { return DAYS[dObj(iso).getUTCDay()]; }
  function dateTxt(iso) { var d = dObj(iso); return ar(d.getUTCDate()) + ' ' + MONTHS[d.getUTCMonth()]; }
  function pagesTxt(p) { var a = ar(p[0]), b = ar(p[p.length - 1]); return 'ص ' + (p.length === 1 ? a : p.length === 2 ? a + ' و' + b : a + ' إلى ' + b); }

  var D = null;          // البيانات الثابتة: المحتوى والأوراد
  var ME = null;         // بيانات الطالب من الخادم
  var S = { tab: 'home', w: null, idx: 0, span: 1, level: 'full', mode: 'item', sview: 'text', focus: null, quiz: null, rankTrack: '' };

  /* ---------- الوضع الداكن ---------- */
  var root = document.documentElement, themeBtn = $('#themeBtn');
  function isDark() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
  function themeLabel() { themeBtn.textContent = isDark() ? 'الوضع الفاتح' : 'الوضع الداكن'; }
  themeBtn.addEventListener('click', function () { var n = isDark() ? 'light' : 'dark'; root.setAttribute('data-theme', n); try { localStorage.setItem('hm.theme', n); } catch (e) {} themeLabel(); });
  themeLabel();

  /* ---------- أدوات عامة ---------- */
  var toastT;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2600); }
  function sheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').hidden = false; var c = $('.sheet-card'); c.setAttribute('tabindex', '-1'); c.focus({ preventScroll: true }); }
  function closeSheet() { $('#sheet').hidden = true; $('#sheetBody').innerHTML = ''; }
  $('#sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  function today() { return (ME && ME.today) || new Date().toISOString().slice(0, 10); }
  /* يوم الإغلاق: الاختبار يُغلق الساعة 6 من فجر ما بعد آخر أيامه، فما قبل السادسة يُعدّ من أمس (الخادم يرسله) */
  function cday() { return (ME && ME.cday) || today(); }
  function closeTxt(last) { return 'الساعة 6 من فجر ' + dayName(addDays(last, 1)); }
  function ward(n) { return D.wards.find(function (w) { return w.n === n; }); }
  function chapter(n) { return D.chapters.find(function (c) { return c.n === n; }); }
  /* اسم الورد عند الطالب: بابه وصفحاته (طلب أمين ٣٠ نوفمبر)، ورقمه ثانوي */
  function wPages(w) { return w.pt || pagesTxt(w.pages); }
  function wName(w) { return chapter(w.ch).title + '، ' + wPages(w); }
  function wSmall(w) { return '<small>' + esc(chapter(w.ch).name) + ' (الورد ' + ar(w.n) + ')</small>'; }
  function wardItems(n) { return D.items.filter(function (i) { return i.ward === n; }); }
  function done(n) { return ME && ME.completions && ME.completions[n]; }
  function opened(w) { return w.date <= today(); }
  function todayWard() { return D.wards.find(function (w) { return Rules.on(w, today()); }); }   // الورد القائم اليوم (له يومان من الورد ٨)
  /* يوم المراجعة الشاملة: يوم بلا ورد قائم (الأحد، يوم الاختبار). وكان الجمعة قبل الجدول الجديد */
  function fullDay() { return !todayWard(); }
  function wDays(w) { return dayName(w.date) + (w.end ? ' و' + dayName(w.end) : '') + '<br>' + dateTxt(w.date); }
  function memorizedItems() { return D.items.filter(function (i) { return done(i.ward); }); }

  /* ---------- نص الحفظ: الدرجات الثلاث ---------- */
  var MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/;
  var NONJOIN = 'اأإآٱدذرزوؤءةى';
  function firstOf(w) {
    var m = w.match(/^([«(\[﴿"]*)([\s\S]*?)([»)\]﴾،.:؛؟!"]*)$/);
    if (!m) return w;
    var pre = m[1], core = m[2], post = m[3];
    if (!core || /^[٠-٩]+$/.test(core) || core.length < 2) return w;
    var out = core[0], i = 1;
    while (i < core.length && MARKS.test(core[i])) { out += core[i]; i++; }
    if (i >= core.length) return w;
    return pre + out + (NONJOIN.indexOf(core[0]) < 0 ? 'ـ' : '') + post;
  }
  function parts(text) {
    // يفصل الآيات المقتبسة ﴿…﴾ داخل الحديث لتُعرض بخط الآيات ولونها
    var out = [], re = /﴿[^﴾]*﴾/g, last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push({ q: false, t: text.slice(last, m.index) });
      out.push({ q: true, t: m[0] });
      last = m.index + m[0].length;
    }
    if (last < text.length) out.push({ q: false, t: text.slice(last) });
    return out;
  }
  function fmt(text, level) {
    return parts(text).map(function (p) {
      var t = level === 'first' ? p.t.split(/(\s+)/).map(function (x) { return /^\s*$/.test(x) ? x : firstOf(x); }).join('') : p.t;   // يحفظ فواصل الأسطر
      return p.q ? '<span class="q">' + esc(t) + '</span>' : esc(t);
    }).join('');
  }
  function segments(text) {
    // الحديث الطويل يُقسم مقاطع للتكرار، دون قطع آية
    if (text.length < 280) return [text];
    var out = [], cur = '', depth = 0;
    var toks = text.split(/(\s+)/);
    toks.forEach(function (t) {
      cur += t;
      if (t.indexOf('﴿') >= 0) depth++;
      if (t.indexOf('﴾') >= 0) depth = Math.max(0, depth - 1);
      if (!depth && cur.length > 150 && /[،.؟:]»?$/.test(t)) { out.push(cur.trim()); cur = ''; }
    });
    if (cur.trim()) { if (cur.trim().length < 50 && out.length) out[out.length - 1] += ' ' + cur.trim(); else out.push(cur.trim()); }
    return out;
  }
  function lineHTML(label, html, cls, level, key) {
    var hide = level === 'hide' && !(S.revealed && S.revealed[key]);
    return '<div class="line"><span class="lb">' + label + '</span><div class="tx ' + (cls || '') + (hide ? ' hide' : '') + '" data-reveal="' + key + '"' +
      (hide ? ' role="button" tabindex="0" aria-label="مخفي، المس للإظهار"' : '') + '>' + html + '</div></div>';
  }
  function itemBody(it, level, segIdx, gk) {
    var g = gk ? String(gk) : '';
    if (it.type === 'ayah') {
      var hide = level === 'hide' && !(S.revealed && S.revealed['q' + g]);
      return '<p class="quran-intro">' + esc(it.intro) + '</p>' +
        '<p class="quran' + (hide ? ' hide' : '') + '" data-reveal="q' + g + '"' + (hide ? ' role="button" tabindex="0" aria-label="مخفي، المس للإظهار"' : '') + '>﴿' + fmt(it.text, level) + '﴾</p>' +
        '<p class="quran-ref">' + esc(it.ref_text) + '</p>';
    }
    if (it.type === 'note') return lineHTML('فائدة', fmt(it.text, level), '', level, 'n' + g);
    var segs = segments(it.matn), matn = segs.length > 1 && segIdx != null ? segs[segIdx] : it.matn;
    var lead = segIdx ? '' : (it.lead ? '<span class="lead">' + esc(it.lead) + '</span> ' : '');
    return lineHTML('الراوي', fmt(it.narrator, level), '', level, 'r' + g) +
      lineHTML('الحديث', lead + fmt(matn, level), 'matn', level, 'm' + g) +
      lineHTML('المصدر', fmt(it.source, level), '', level, 's' + g);
  }
  function itemLabel(it) {
    if (it.type === 'ayah') return 'آية';
    if (it.type === 'note') return 'فائدة';
    return 'الحديث ' + ar(it.no);
  }

  /* ---------- التكرار المتباعد ---------- */
  // سلّم ثابت قصير يناسب مسابقة أسابيع قليلة (البحث: الفاصل الأمثل قرابة خُمس المدة إلى الاختبار)
  var INT = [1, 2, 4, 7, 7];
  function dueBy(d) {                                       // كل بطاقة تعود مرة أخيرة قبل الاختبار بيومين
    var last = addDays(D.test_date, -2);
    return d > last && today() < last ? last : d;
  }
  var srs = ls('srs') || {};
  var syncT;
  function saveSrs() { ls('srs', srs); clearTimeout(syncT); syncT = setTimeout(function () { Api.call('srs', { srs: srs }).catch(function () {}); }, 2500); }
  /* سلسلة الأيام المتتالية: كل يوم راجع فيه الطالب أو أنجز وردًا */
  function markDay() {
    var d = srs['@days'] || [];
    if (d.indexOf(today()) < 0) { d.push(today()); srs['@days'] = d.slice(-60); saveSrs(); }
  }
  function streak() {
    var d = srs['@days'] || [], n = 0, x = today();
    if (d.indexOf(x) < 0) x = addDays(x, -1);                 // من لم يراجع اليوم بعدُ تبقى سلسلته حتى آخر يومه
    while (d.indexOf(x) >= 0) { n++; x = addDays(x, -1); }
    return n;
  }
  function daysWord(n) { return n === 1 ? 'يوم' : n === 2 ? 'يومان' : n <= 10 ? 'أيام' : 'يومًا'; }
  function srsInit(n, rating) {
    wardItems(n).forEach(function (it) {
      if (srs[it.id]) return;
      var lvl = rating === 'excellent' ? 1 : 0;
      srs[it.id] = { lvl: lvl, due: dueBy(addDays(today(), INT[lvl])), last: today() };
    });
    saveSrs();
  }
  function srsGrade(id, ok) {
    var r = srs[id] || { lvl: 0 };
    r.lvl = ok ? Math.min(r.lvl + 1, INT.length - 1) : 0;
    if (!ok) r.lap = (r.lap || 0) + 1;
    r.due = dueBy(addDays(today(), ok ? INT[r.lvl] : 1));
    r.last = today();
    srs[id] = r; saveSrs();
  }
  function dueItems() {
    var mem = memorizedItems();
    if (fullDay()) return mem;                             // يوم المراجعة الشاملة: كل المحفوظ
    var due = mem.filter(function (i) { return !srs[i.id] || srs[i.id].due <= today(); });
    due.sort(function (a, b) {                              // يتقدّم ما يُرجَّح نسيانه
      var x = srs[a.id] || { due: '', lvl: 0 }, y = srs[b.id] || { due: '', lvl: 0 };
      return (x.due < y.due ? -1 : x.due > y.due ? 1 : 0) || x.lvl - y.lvl;
    });
    return due.slice(0, 5);
  }

  /* ---------- الرئيسية ---------- */
  function statusChip(w) {
    var st = Rules.status(w, today(), done(w.n));
    return { ontime: '<span class="chip ok">تم، 10 نقاط</span>', late: '<span class="chip late">متأخر، 5 نقاط</span>', missed: '<span class="chip miss">فاتك</span>', today: '<span class="chip today">اليوم</span>', upcoming: '<span class="chip">قادم</span>' }[st];
  }
  function totalPoints() { return (ME && ME.total) || 0; }
  /* أيام الاستدراك (D.catchup): إجازة بلا ورد جديد، والفائت فيها بعشر نقاط. فرصة استثنائية تُبرز في الرئيسية */
  function inCatch(t) { var c = D.catchup; return !!c && t >= c.from && t <= c.to; }
  function catchState() {
    var c = D.catchup, list = D.wards.filter(function (w) { return w.date < c.from && !w.tba; });
    var mine = list.filter(function (w) { var d = done(w.n); return !d || String(d.date) >= c.from; });
    return { all: mine, left: mine.filter(function (w) { return !done(w.n); }), got: mine.filter(function (w) { return done(w.n); }) };
  }
  function catchHero() {
    var c = D.catchup, t = today(), cs = catchState(), daysLeft = Math.round((dObj(c.to) - dObj(t)) / 864e5);
    var h = '<div class="hero-task"><span class="small">أيام الاستدراك: الجمعة والسبت والأحد</span>';
    if (!cs.all.length) h += '<h2>ما فاتك شيء، ما شاء الله</h2><p>استرح في هذه الإجازة، وراجع محفوظك. ونعود للمقررات ' + dayName(c.resume) + ' ' + dateTxt(c.resume) + ' إن شاء الله.</p></div>';
    else if (!cs.left.length) h += '<h2>أتممت استدراكك كاملًا 🎉</h2><p>استدركت ' + ar(cs.got.length) + ' ' + (cs.got.length === 1 ? 'وردًا' : cs.got.length === 2 ? 'وردين' : 'أوراد') + ' بعشر نقاط كاملة. استرح وراجع، ونعود للمقررات ' + dayName(c.resume) + ' إن شاء الله.</p></div>';
    else {
      h += '<h2>استدرك ما فاتك بعشر نقاط كاملة</h2><p>فرصة استثنائية: لا ورد جديد في هذه الأيام، وكل ورد فاتك تنجزه فيها يُحسب كأنك أنجزته في يومه.</p></div>';
      h += '<div class="catch-box"><div class="row small"><span>استدركت ' + ar(cs.got.length) + ' من ' + ar(cs.all.length) + '</span><span>' + (daysLeft <= 0 ? 'اليوم آخر الأيام' : daysLeft === 1 ? 'بقي يومان' : 'بقيت ثلاثة أيام') + '</span></div>' +
        '<div class="bar"><span style="width:' + Math.round(100 * cs.got.length / cs.all.length) + '%"></span></div>' +
        '<p class="small">يمكنك أن تكسب ' + ar(cs.left.length * 10) + ' نقطة أخرى قبل نهاية الأحد.</p></div>';
    }
    return { html: h, next: cs.left[0] };
  }
  function renderHome() {
    var t = today(), tw = todayWard(), ct = inCatch(t);
    var doneN = D.wards.filter(function (w) { return done(w.n); }).length;
    var missed = D.wards.filter(function (w) { return Rules.status(w, t, done(w.n)) === 'missed'; });
    var phrase = D.phrases.length ? D.phrases[Math.floor(dObj(t).getTime() / 864e5) % D.phrases.length] : '';
    var h = '';
    if (Api.demo) h += '<p class="demo-flag">نسخة تجريبية: البيانات هنا للتجربة فقط' + (D.unverified ? '، وفيها نص لم يُعتمد بعد' : '') + '.</p>';
    if (ME.admin) h += '<a class="admin-link" href="admin.html"><span aria-hidden="true">🛠</span><b>لوحة الإدارة</b><small>من أنجز ومن لم ينجز، والنِّسَب، والرسائل</small><i aria-hidden="true">←</i></a>';
    var stk = streak(), c;
    h += '<section class="card today-card hero">';
    h += '<div class="hero-top"><b>السلام عليكم، ' + esc(ME.student.name) + '</b><span>' + esc(ar(ME.student.track)) + '، ' + dayName(t) + ' ' + dateTxt(t) + '</span><button class="hero-edit" type="button" data-act="profile">✏️ تعديل بياناتي</button></div>';
    var ch = ct ? catchHero() : null;
    if (ch) h += ch.html;
    else h += '<div class="hero-task"><span class="small">المطلوب منك اليوم</span>';
    if (ch) {}
    else if (tw) { c = chapter(tw.ch); h += '<h2>احفظ ' + wName(tw) + '</h2><p>' + esc(c.name) + '</p>' + (tw.end ? '<p class="hero-days">' + (t === tw.end ? '⏳ اليوم الثاني والأخير للورد، وبعده يُحسب بخمس نقاط.' : 'لك فيه يومان: اليوم و' + dayName(tw.end) + '، وإنجازه فيهما بعشر نقاط.') + '</p>' : ''); }
    else { var next = D.wards.find(function (w) { return w.date > t; }); h += '<h2>' + (next ? 'راجع ما حفظت' : 'أتممت أوراد الحزمة') + '</h2><p>' + (next ? (next.tba ? 'لا ورد جديد اليوم، ويُعلن جدول الأوراد القادمة قريبًا إن شاء الله.' : 'لا ورد جديد اليوم. الورد القادم ' + dayName(next.date) + ' ' + dateTxt(next.date) + '.') : 'راجع محفوظك استعدادًا للاختبار.') + '</p>'; }
    if (!ch) h += '</div>';
    if (phrase) h += '<blockquote class="hero-quote">' + esc(phrase) + '</blockquote>';
    if (ch && ch.next) h += '<div class="nav2"><a class="btn" href="#session-' + ch.next.n + '">ابدأ: ' + wName(ch.next) + '</a><button class="btn done-btn" type="button" data-act="done" data-n="' + ch.next.n + '">✓ أنجزته</button></div>';
    else if (tw && !done(tw.n)) h += '<div class="nav2"><a class="btn" href="#session">ابدأ الحفظ الآن</a><button class="btn done-btn" type="button" data-act="done" data-n="' + tw.n + '">✓ تم الإنجاز</button></div>';
    else if (tw) h += '<p class="done-line">✓ أنجزت ورد ' + (tw.end ? 'اليومين' : 'اليوم') + '، ' + RATE[done(tw.n).rating] + '</p><div class="nav2"><a class="btn" href="#review">ابدأ المراجعة الآن</a><a class="btn hero-2" href="#session">افتح الورد</a></div>';
    else h += '<a class="btn wide" href="#review">ابدأ المراجعة الآن</a>';
    h += packProgress(doneN);
    if (stk > 1) h += '<span class="streak-chip">🔥 ' + ar(stk) + ' ' + daysWord(stk) + ' متتالية في الحفظ والمراجعة</span>';
    h += '</section>';
    h += testCard();
    h += appCard();
    h += testReviewCard() + adminReviewCard();
    if (missed.length) {
      h += '<section class="card' + (ct ? ' catch-list' : '') + '"><h2>' + (ct ? 'استدرك ما فاتك <span class="chip today">10 نقاط لكل ورد</span>' : 'أوراد فاتتك') + '</h2><ul class="sched">' + missed.map(function (w) {
        return '<li><span class="d">' + wDays(w) + '</span><span class="t">' + wName(w) + wSmall(w) + '</span><span class="mini-acts"><a class="btn soft" href="#session-' + w.n + '">افتح</a><button class="btn done-btn" type="button" data-act="done" data-n="' + w.n + '" aria-label="تم إنجاز ' + wName(w) + '">✓</button></span></li>';
      }).join('') + '</ul></section>';
    }
    h += renderRankCard();
    h += '<section class="card"><h2>جدول الحفظ</h2><ul class="sched">' + D.wards.map(function (w) {
      var c = chapter(w.ch), isT = Rules.on(w, t);
      return '<li class="' + (isT ? 'is-today' : '') + '"><span class="d">' + (w.tba ? 'يُعلن<br>قريبًا' : wDays(w)) + '</span><span class="t">' +
        (opened(w) ? '<a href="#session-' + w.n + '" style="color:inherit;text-decoration:none">' : '') + wName(w) + (opened(w) ? '</a>' : '') +
        wSmall(w) + '</span>' + statusChip(w) + '</li>';
    }).join('') + '</ul><p class="muted small">اختبار كل أسبوع يُفتح السبت ويُغلق الساعة 6 من فجر الاثنين. والاختبار الختامي للحزمة يُعلن موعده لاحقًا إن شاء الله.</p></section>';
    view.innerHTML = h;
  }
  /* ---------- أيقونة المنصة في شاشة الجوال (قرار أمين ٣٠ نوفمبر) ----------
     داخل تيليجرام: ميزته الرسمية (Bot API 8.0). أندرويد يضيفها بتأكيد واحد، والآيفون يفتح صفحة تيليجرام للإضافة
     (ويحتاج «Main Mini App» مفعّلًا في إعداد البوت، ME.app من الخادم). وفي متصفح يدعم التثبيت: نافذة التثبيت نفسها. */
  var APP = { mode: '', ev: null };
  function tgApp() { var w = window.Telegram && Telegram.WebApp; return w && w.initData ? w : null; }
  function appCheck() {
    if (Api.demo) { if (/[?&]app\b/.test(location.search)) APP.mode = 'tg'; return; }
    var w = tgApp(); if (!w || APP.mode || !w.isVersionAtLeast || !w.isVersionAtLeast('8.0') || !w.checkHomeScreenStatus) return;
    if (!/^(android|android_x|ios)$/.test(w.platform)) return;
    if (w.platform === 'ios' && !(ME && ME.app)) return;
    try {
      w.checkHomeScreenStatus(function (st) {
        if (st === 'unsupported' || st === 'added') return;
        APP.mode = 'tg'; if (S.tab === 'home' && !ls('appOff')) render();
      });
      w.onEvent('homeScreenAdded', function () { appDone(); });
    } catch (e) {}
  }
  function appDone() { APP.mode = ''; ls('appOff', 1); toast('صارت المنصة في شاشة جوالك'); if (S.tab === 'home') render(); }
  window.addEventListener('beforeinstallprompt', function (e) { if (tgApp()) return; e.preventDefault(); APP.ev = e; APP.mode = 'pwa'; if (D && ME && S.tab === 'home' && !ls('appOff')) render(); });
  window.addEventListener('appinstalled', function () { appDone(); });
  function appAdd() {
    if (APP.mode === 'pwa' && APP.ev) { APP.ev.prompt(); APP.ev = null; APP.mode = ''; return; }
    var w = tgApp(); if (!w) return;
    try { w.addToHomeScreen(); } catch (e) { toast('تعذّرت الإضافة من هذا الجهاز.'); }
    if (w.platform === 'ios') { ls('appOff', 1); }   // الآيفون لا يخبرنا بالنتيجة
  }
  function appCard() {
    if (!APP.mode || ls('appOff')) return '';
    return '<section class="card app-card"><img src="icons/icon-192.png" alt="" width="52" height="52"><div class="app-t"><b>أضف المنصة إلى شاشة جوالك</b><span>تفتحها بلمسة واحدة كأي تطبيق.</span></div>' +
      '<div class="app-b"><button class="btn" type="button" data-act="app-add">أضفها الآن</button><button class="btn ghost" type="button" data-act="app-off">لاحقًا</button></div></section>';
  }
  /* شريط ختم الحزمة: كم ورد أُنجز، وكم بقي، ومتى الختم */
  function packProgress(doneN) {
    var all = D.wards.length, left = all - doneN, last = D.wards[all - 1], pct = Math.round(100 * doneN / all);
    return '<div class="progress pack-prog"><div class="row small"><span><b>ختم الحزمة الأولى</b>: ' + ar(doneN) + ' من ' + ar(all) + ' وردًا</span><span>' + ar(totalPoints()) + ' نقطة</span></div>' +
      '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + all + '" aria-valuenow="' + doneN + '" aria-label="ختم الحزمة الأولى"><span style="width:' + pct + '%"></span></div>' +
      '<p class="small pack-left">' + (left > 0 ? 'بقي لك ' + ar(left) + ' ' + (left === 1 ? 'ورد' : left === 2 ? 'وردان' : left <= 10 ? 'أوراد' : 'وردًا') + '، وآخر أوراد الحزمة ' + dayName(Rules.end(last)) + ' ' + dateTxt(Rules.end(last)) + '.' : 'أتممت أوراد الحزمة الأولى كلها، ما شاء الله.') + '</p></div>';
  }
  function renderRankCard() {
    var r = ME.rank, tr = S.rankTrack;
    var h = '<section class="card" id="rankCard"><div class="row"><h2>الترتيب</h2><div class="seg" role="group" aria-label="تصفية بالمسار">' +
      ['', 'إثمار ١', 'إثمار ٢', 'إثمار ٣'].map(function (t) { return '<button type="button" data-act="rank" data-track="' + t + '" aria-pressed="' + (tr === t) + '">' + (ar(t) || 'الكل') + '</button>'; }).join('') + '</div></div>';
    h += '<p class="muted small">أول عشرة في قسم ' + (ME.student.gender === 'أنثى' ? 'الطالبات' : 'الطلاب') + '.</p>';
    h += '<ol class="rank">' + r.top.map(function (x, i) {
      return '<li class="' + (x.me ? 'me' : '') + '"><span class="p">' + ar(i + 1) + '</span><span>' + esc(x.name) + (x.me ? ' (أنت)' : '') + '</span><span class="pts">' + ar(x.points) + '</span></li>';
    }).join('') + '</ol>';
    h += '<div class="mypos"><span>موضعك: ' + ar(r.me.pos) + ' من ' + ar(r.me.of) + '</span><span>' + ar(r.me.points) + ' نقطة</span></div></section>';
    return h;
  }

  /* ---------- جلسة الورد ---------- */
  function visited(n) { return ls('v' + n) || []; }
  function markVisited(n, id) { var v = visited(n); if (v.indexOf(id) < 0) { v.push(id); ls('v' + n, v); } }
  var counts = ls('cnt') || {}, targets = ls('tgt') || {};
  function wardCount(n) { return wardItems(n).reduce(function (a, i) { return a + (counts[i.id] || 0); }, 0); }

  /* درجات الحفظ الثلاث بأسماء تشرح نفسها، مرتّبة كخطوات */
  var LEVELS = [
    ['full', 'اقرأ', 'النص كاملًا أمامك: اقرأه وكرّره حتى تألفه.'],
    ['first', 'بالتلميح', 'يظهر أول حرف من كل كلمة، وتستحضر أنت بقيتها.'],
    ['hide', 'سمّع غيبًا', 'النص مخفي: سمّع من حفظك، والمس أي سطر لتتحقق منه.']
  ];
  function renderSession() {
    var n = S.w || (todayWard() && todayWard().n) || (D.wards.filter(opened).slice(-1)[0] || D.wards[0]).n;
    S.w = n;
    var w = ward(n), c = chapter(w.ch), items = wardItems(n);
    if (!opened(w)) { view.innerHTML = '<section class="card"><h2>' + wName(w) + '</h2><p>يُفتح هذا الورد يوم ' + dayName(w.date) + ' ' + dateTxt(w.date) + '.</p><a class="btn" href="#home">الرئيسية</a></section>'; return; }
    if (!items.length) { view.innerHTML = '<section class="card"><h2>' + wName(w) + '</h2><p>نص هذا الورد قيد المراجعة، ويظهر هنا قريبًا بإذن الله.</p></section>'; return; }
    S.idx = Math.min(S.idx, items.length - 1);
    S.span = Math.max(1, Math.min(S.span || 1, 3, items.length - S.idx));
    // الإعدادات الثابتة (طلب أمين ٢٩ نوفمبر): من اختار إعداداته مرة يدخل الحفظ مباشرة، وصوت الورد يعمل ويتكرر
    if (!S.ready && S.prefSet && !S.forceSetup) { S.ready = true; autoWardAudio(n); }
    if (!S.ready) return renderSetup(n, w, c, items);
    var h = '';
    if (S.focus) h += '<div class="focusbar"><span>جلسة تركيز</span><span class="clock" id="clock">' + clockTxt() + '</span><button type="button" data-act="focus-stop">إنهاء</button></div>';
    var scopeName = { item: '', ward: 'الورد كاملًا', chapter: 'الباب كاملًا', book: 'المتن كاملًا' }[S.mode];
    h += '<div class="sess-top hide-in-focus"><div class="sess-title"><span class="crumb">' + esc(c.name) + '، الورد ' + ar(n) + '</span><h1>' + wName(w) + (scopeName ? '<small>، ' + scopeName + '</small>' : '') + '</h1></div>' +
      '<div class="sess-acts">' + (w.audio ? '<button class="tool-btn" type="button" data-act="rec" data-watch="0" data-w="' + n + '"><span aria-hidden="true">🎧</span>صوت الورد</button>' : hasRec(c) ? '<button class="tool-btn" type="button" data-act="rec" data-watch="0"><span aria-hidden="true">🎧</span>التسجيل</button>' : '') +
      '<button class="tool-btn" type="button" data-act="setup"><span aria-hidden="true">⚙</span>الأدوات</button></div></div>';
    h += '<div class="switch hide-in-focus" role="tablist" aria-label="طريقة العرض">' +
      '<button type="button" role="tab" data-act="sview" data-v="text" aria-selected="' + (S.sview !== 'page') + '">النص</button>' +
      '<button type="button" role="tab" data-act="sview" data-v="page" aria-selected="' + (S.sview === 'page') + '">صفحة الكتاب</button><i aria-hidden="true"></i></div>';
    if (S.sview === 'page') h += renderPages(w);
    else if (S.mode === 'item') h += renderItemMode(n, items);
    else h += renderFull(S.mode, n);
    h += sessionBar(n, items);
    view.innerHTML = h;
    if (S.sview === 'page') return initPages(w);
    if (S.mode === 'item') { for (var k = 0; k < S.span; k++) markVisited(n, items[S.idx + k].id); bindSwipe(); }
  }
  /* قبل الحفظ: الأدوات كلها ظاهرة، يختار الطالب ما يريد ثم يبدأ */
  var prefs = ls('prefs') || {};
  if (prefs.mode) S.mode = prefs.mode; if (prefs.level) S.level = prefs.level;
  S.sview = prefs.sview || 'page';                 // الأصل: صورة الورد كاملة من الكتاب
  S.focusPick = prefs.focus || 0; S.prefSet = !!prefs.set; S.autoAudio = prefs.auto !== false;
  function savePrefs() { ls('prefs', { mode: S.mode, level: S.level, sview: S.sview, focus: S.focusPick, set: S.prefSet, auto: S.autoAudio }); }
  /* صوت الورد: يبدأ عند دخول الحفظ ويتكرر، إن اختار الطالب ذلك */
  function autoWardAudio(n) { var w = ward(n); if (S.autoAudio && w && w.audio && !(String(PL.key).indexOf('w' + n) === 0 && PL.a && !PL.a.paused)) setTimeout(function () { playRec(w.ch, false, n); }, 0); }
  function wardTarget(items) { var v = targets[items[0].id] || 0; return items.every(function (i) { return (targets[i.id] || 0) === v; }) ? v : -1; }
  function renderSetup(n, w, c, items) {
    var lv = LEVELS.filter(function (l) { return l[0] === S.level; })[0], tg = wardTarget(items), pg = S.sview === 'page';
    var h = '<div class="sess-top"><div class="sess-title"><span class="crumb">' + esc(c.name) + '، الورد ' + ar(n) + '</span><h1>' + wName(w) + '</h1></div></div>';
    h += '<section class="card setup"><div><h2>' + (S.prefSet ? 'إعدادات الحفظ' : 'اختر إعدادات الحفظ مرة واحدة') + '</h2><p class="muted small">' + (S.prefSet ? 'غيّر ما شئت ثم احفظ، فتبقى إعداداتك الجديدة ثابتة.' : 'تبقى ثابتة كل مرة تدخل الحفظ، فتبدأ مباشرة. وتغيّرها متى شئت من زر «الأدوات».') + '</p></div>';
    h += '<div class="set-row"><p class="lbl">من أين تحفظ؟</p><div class="switch" role="tablist" aria-label="طريقة العرض">' +
      '<button type="button" role="tab" data-act="sview" data-v="text" aria-selected="' + !pg + '">النص مكتوبًا</button>' +
      '<button type="button" role="tab" data-act="sview" data-v="page" aria-selected="' + pg + '">صفحة الكتاب</button><i aria-hidden="true"></i></div></div>';
    if (!pg) {
      h += '<div class="set-row"><p class="lbl">ماذا تعرض؟</p><div class="seg" role="group" aria-label="ماذا تعرض">' + [['item', 'عنصرًا عنصرًا'], ['ward', 'الورد كاملًا'], ['chapter', 'الباب كاملًا'], ['book', 'المتن كاملًا']].map(function (m) {
        return '<button type="button" data-act="mode" data-mode="' + m[0] + '" aria-pressed="' + (S.mode === m[0]) + '">' + m[1] + '</button>';
      }).join('') + '</div><p class="step-hint">' + { item: 'للحفظ والتكرار، عنصرًا بعد عنصر.', ward: 'لقراءة الورد متصلًا.', chapter: 'ما فُتح من الباب متصلًا.', book: 'كل ما فُتح من المتن.' }[S.mode] + '</p></div>';
      if (S.mode === 'item') {
        h += '<div class="set-row"><p class="lbl">مرحلة الحفظ</p><div class="steps" role="group" aria-label="مرحلة الحفظ">' + LEVELS.map(function (l, i) {
          return '<button type="button" data-act="level" data-level="' + l[0] + '" aria-pressed="' + (S.level === l[0]) + '"><b>' + ar(i + 1) + '</b>' + l[1] + '</button>';
        }).join('') + '</div><p class="step-hint">' + lv[2] + '</p></div>';
        h += '<div class="set-row"><p class="lbl">كم مرة تكرّر كل عنصر؟</p><div class="seg" role="group" aria-label="هدف التكرار">' + [0, 3, 5, 10, 20].map(function (v) {
          return '<button type="button" data-act="tgt-all" data-v="' + v + '" aria-pressed="' + (tg === v) + '">' + (v ? ar(v) + ' مرات' : 'بلا هدف') + '</button>';
        }).join('') + '</div></div>';
        h += '<div class="set-row"><p class="lbl">جلسة تركيز</p><div class="seg" role="group" aria-label="مدة التركيز">' + [0, 15, 25, 40].map(function (m) {
          return '<button type="button" data-act="focus-pick" data-m="' + m + '" aria-pressed="' + (S.focusPick === m) + '">' + (m ? ar(m) + ' دقيقة' : 'بلا مؤقّت') + '</button>';
        }).join('') + '</div><p class="step-hint">يختفي كل شيء إلا ما تحفظه حتى ينتهي الوقت.</p></div>';
      }
    }
    if (w.audio) h += '<div class="set-row"><p class="lbl">صوت الورد</p><div class="seg" role="group" aria-label="صوت الورد"><button type="button" data-act="auto-audio" data-v="1" aria-pressed="' + S.autoAudio + '">يعمل تلقائيًّا ويتكرر</button><button type="button" data-act="auto-audio" data-v="0" aria-pressed="' + !S.autoAudio + '">أشغّله بنفسي</button></div><p class="step-hint">تسمع ورد اليوم وحده مكرّرًا وأنت تنظر في صفحته، وتوقفه من الشريط في أعلى الصفحة.</p></div>';
    if (hasRec(c)) h += '<div class="set-row"><p class="lbl">التسجيل الصوتي للباب</p><div class="nav2"><button class="btn soft" type="button" data-act="rec" data-watch="0">🎧 استمع بالصوت</button><button class="btn soft" type="button" data-act="rec" data-watch="1">▶ شاهد المقطع</button></div><p class="step-hint">يبقى يعمل وأنت تحفظ، وتتحكم فيه من الشريط في أعلى الصفحة.</p></div>';
    h += '<button class="link-btn" type="button" data-act="fc-start" data-deck="ward" data-n="' + n + '">🃏 أو راجع بطاقات هذا الورد</button></section>';
    h += '<div class="sbar go-bar"><button class="btn wide go-btn" type="button" data-act="setup-go">' + (S.prefSet ? 'احفظ الإعدادات وابدأ ←' : 'ثبّت إعداداتي وابدأ الحفظ ←') + '</button></div>';
    view.innerHTML = h;
  }
  var RATE = { excellent: 'ممتاز', good: 'جيد', weak: 'يحتاج مراجعة' };
  function renderItemMode(n, items) {
    var group = items.slice(S.idx, S.idx + S.span), seen = visited(n), lv = LEVELS.filter(function (l) { return l[0] === S.level; })[0];
    var h = '<div class="steps hide-in-focus" role="group" aria-label="مرحلة الحفظ">' + LEVELS.map(function (l, i) {
      return '<button type="button" data-act="level" data-level="' + l[0] + '" aria-pressed="' + (S.level === l[0]) + '"><b>' + ar(i + 1) + '</b>' + l[1] + '</button>';
    }).join('') + '</div><p class="step-hint hide-in-focus">' + lv[2] + '</p>';
    h += '<div class="swipe-wrap"><section class="card item-card slide-' + (S.dir || 'none') + '" id="itemCard">';
    group.forEach(function (it, k) {
      if (k) h += '<hr class="joint">';
      h += '<div class="item-meta"><span class="chip-k">' + itemLabel(it) + '</span><span>' + ar(S.idx + k + 1) + ' من ' + ar(items.length) + '</span></div>';
      h += itemBody(it, S.level, null, k);
    });
    var nx = items[S.idx + S.span];
    h += '<div class="span-row hide-in-focus">' +
      (nx && S.span < 3 ? '<button type="button" class="link-btn" data-act="span" data-d="1">＋ أضف ' + (nx.type === 'ayah' ? 'الآية التالية' : nx.type === 'note' ? 'الفائدة التالية' : 'الحديث التالي') + ' إلى العرض</button>' : '') +
      (S.span > 1 ? '<button type="button" class="link-btn" data-act="span" data-d="-1">− أزل الأخير</button>' : '') + '</div>';
    h += '</section></div>';
    h += '<div class="dots hide-in-focus" aria-label="عناصر الورد">' + items.map(function (x, i) {
      var cur = i >= S.idx && i < S.idx + S.span;
      return '<button type="button" data-act="goto" data-i="' + i + '" class="' + (cur ? 'cur' : seen.indexOf(x.id) >= 0 ? 'seen' : '') + '" aria-label="العنصر ' + ar(i + 1) + '"></button>';
    }).join('') + '</div><p class="swipe-tip hide-in-focus">اسحب البطاقة يمينًا ويسارًا للتنقّل</p>';
    return h;
  }
  function sessionBar(n, items) {
    var d = done(n), h = '<div class="sbar">';
    if (S.mode === 'item' && S.sview !== 'page') {
      var group = items.slice(S.idx, S.idx + S.span), id = group[0].id, cnt = counts[id] || 0, tgt = targets[id] || 0;
      h += '<div class="sbar-row"><button class="nav-b" type="button" data-act="prev" aria-label="السابق"' + (S.idx ? '' : ' disabled') + '>→</button>' +
        '<button class="tap" type="button" data-act="count"><span>كرّرت</span><b class="num">' + ar(cnt) + (tgt ? '<small> من ' + ar(tgt) + '</small>' : '') + '</b></button>' +
        '<button class="nav-b" type="button" data-act="next" aria-label="التالي"' + (S.idx + S.span < items.length ? '' : ' disabled') + '>←</button></div>';
    }
    h += d ? '<button class="done-chip" type="button" data-act="done" data-n="' + n + '">✓ أنجزت هذا الورد ' + (d.points === 10 ? '(10 نقاط)' : '(' + ar(d.points) + ' نقاط)') + '، ' + RATE[d.rating] + '<small>تعديل</small></button>'
      : '<button class="btn done-btn wide" type="button" data-act="done" data-n="' + n + '">✓ تم الإنجاز</button>';
    return h + '</div>';
  }
  function renderFull(mode, n) {
    var w = ward(n), list;
    if (mode === 'ward') list = wardItems(n);
    else if (mode === 'chapter') list = D.items.filter(function (i) { return i.ch === w.ch && opened(ward(i.ward)); });
    else list = D.items.filter(function (i) { return opened(ward(i.ward)); });
    var h = '<div class="full-list">', lastCh = 0;
    list.forEach(function (it) {
      if (it.ch !== lastCh && mode !== 'ward') { var c = chapter(it.ch); h += '<p class="ch-title">' + esc(c.title) + '<br>' + esc(c.heading || c.name) + '</p>'; lastCh = it.ch; }
      h += '<section class="card flat"><div class="item-meta"><span class="chip-k">' + itemLabel(it) + '</span><span>' + pagesTxt([it.page]) + '</span></div>' + itemBody(it, 'full', null) + '</section>';
    });
    if (mode === 'ward') list.forEach(function (it) { markVisited(n, it.id); });
    return h + '</div>';
  }
  /* صفحة الكتاب: صفحات الحزمة كلها، تبدأ عند صفحة الورد، وتُسحب يمينًا ويسارًا */
  var PACK = [16, 40];
  function pageSrc(p) { return 'pages/p' + ('00' + p).slice(-3) + '.png'; }
  function renderPages(w) {
    var h = '<div class="pages" id="pages" tabindex="0" aria-label="صفحات الكتاب">';
    for (var p = PACK[0]; p <= PACK[1]; p++) {
      var mine = w.pages.indexOf(p) >= 0;
      h += '<figure class="pg' + (mine ? ' mine' : '') + '" data-p="' + p + '"><button type="button" data-act="zoom" data-p="' + p + '" aria-label="تكبير الصفحة ' + ar(p) + '"><img src="' + pageSrc(p) + '" alt="صفحة ' + ar(p) + ' من الكتاب" loading="' + (Math.abs(p - w.pages[0]) < 2 ? 'eager' : 'lazy') + '" width="1713" height="2540"></button>' +
        '<figcaption>' + (mine ? '<b>من ورد اليوم</b>، ' : '') + 'صفحة ' + ar(p) + '</figcaption></figure>';
    }
    h += '</div><div class="pg-tools"><button class="btn ghost" type="button" data-act="pg" data-d="-1">→ السابقة</button><span class="num" id="pgNo"></span><button class="btn ghost" type="button" data-act="pg" data-d="1">التالية ←</button></div>';
    h += '<p class="muted small center">المس الصفحة لتكبيرها.</p><a class="btn soft wide" href="pack1.pdf" download="حزمة-حفظ-المنهاج-1.pdf">⬇ تنزيل ملف الحزمة كاملًا (PDF)</a>';
    return h;
  }
  function initPages(w) {
    var box = $('#pages'); if (!box) return;
    var first = box.querySelector('[data-p="' + (S.pg || w.pages[0]) + '"]');
    if (first) box.scrollLeft = first.offsetLeft - box.offsetLeft - (box.clientWidth - first.clientWidth) / 2;
    var upd = function () {
      var mid = box.getBoundingClientRect().left + box.clientWidth / 2, best = null, bd = 1e9;
      box.querySelectorAll('.pg').forEach(function (f) { var r = f.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - mid); if (d < bd) { bd = d; best = f; } });
      if (best) { S.pg = +best.dataset.p; $('#pgNo').textContent = 'صفحة ' + ar(S.pg) + ' من ' + ar(PACK[1]); }
    };
    box.addEventListener('scroll', function () { clearTimeout(box._t); box._t = setTimeout(upd, 80); }, { passive: true });
    upd();
  }
  function zoomPage(p) {
    var z = document.createElement('div'); z.className = 'zoom'; z.setAttribute('role', 'dialog'); z.setAttribute('aria-label', 'صفحة ' + ar(p));
    z.innerHTML = '<div class="zoom-bar"><button type="button" data-z="out" aria-label="تصغير">−</button><span>صفحة ' + ar(p) + '</span><button type="button" data-z="in" aria-label="تكبير">＋</button><button type="button" data-z="x" aria-label="إغلاق">✕</button></div><div class="zoom-box"><img src="' + pageSrc(p) + '" alt="صفحة ' + ar(p) + '"></div>';
    document.body.appendChild(z);
    var sc = 1, img = z.querySelector('img'), box = z.querySelector('.zoom-box');
    function set(v) { sc = Math.max(1, Math.min(3, v)); img.style.width = (sc * 100) + '%'; }
    z.addEventListener('click', function (e) {
      var b = e.target.closest('[data-z]'); if (!b) return;
      if (b.dataset.z === 'x') return z.remove();
      set(sc + (b.dataset.z === 'in' ? 0.5 : -0.5));
    });
    img.addEventListener('dblclick', function () { set(sc > 1 ? 1 : 2); });
    document.addEventListener('keydown', function esc1(e) { if (e.key === 'Escape') { z.remove(); document.removeEventListener('keydown', esc1); } });
    box.focus && box.focus();
  }
  /* السحب للتنقّل بين العناصر: يمينًا للتالي (كتقليب كتاب عربي) ويسارًا للسابق */
  function bindSwipe() {
    var el = $('#itemCard'); if (!el) return;
    var x0 = null, y0 = 0, dx = 0, axis = null, t0 = 0, pid = null;
    el.addEventListener('pointerdown', function (e) { if (e.button || e.target.closest('button,input,a')) return; x0 = e.clientX; y0 = e.clientY; dx = 0; axis = null; t0 = performance.now(); pid = e.pointerId; });
    el.addEventListener('pointermove', function (e) {
      if (x0 === null || e.pointerId !== pid) return;
      var x = e.clientX - x0, y = e.clientY - y0;
      if (!axis) { if (Math.hypot(x, y) < 10) return; axis = Math.abs(x) > Math.abs(y) ? 'x' : 'y'; if (axis === 'x') { try { el.setPointerCapture(pid); } catch (er) {} el.style.transition = 'none'; } }
      if (axis !== 'x') return;
      dx = x; el.style.transform = 'translateX(' + dx * 0.9 + 'px)'; el.style.opacity = String(1 - Math.min(0.35, Math.abs(dx) / 600));
    });
    function end() {
      if (x0 === null) return; x0 = null;
      if (axis !== 'x') return;
      el.dataset.dragged = '1'; setTimeout(function () { delete el.dataset.dragged; }, 60);
      var far = Math.abs(dx) > el.offsetWidth * 0.28 || (Math.abs(dx) > 40 && Math.abs(dx) / (performance.now() - t0) > 0.5);
      var items = wardItems(S.w), can = dx > 0 ? S.idx + S.span < items.length : S.idx > 0;
      if (far && can) return step(dx > 0 ? 1 : -1);
      el.style.transition = 'transform .22s ease, opacity .22s ease'; el.style.transform = ''; el.style.opacity = '';
      if (far && !can) toast(dx > 0 ? 'هذا آخر الورد' : 'هذا أول الورد');
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', function (e) { if (el.dataset.dragged) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  function step(d) {
    var items = wardItems(S.w);
    S.idx = Math.max(0, Math.min(items.length - 1, S.idx + d * (d > 0 ? S.span : 1)));
    S.span = Math.min(S.span, items.length - S.idx); S.dir = d > 0 ? 'next' : 'prev';
    render(); S.dir = null;
    var card = $('#itemCard'); if (card && card.getBoundingClientRect().top < 0) card.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /* ---------- «تم الإنجاز»: خطوتان قصيرتان ---------- */
  function doneFlow(n) {
    var w = ward(n), d = done(n);
    if (d) return rateSheet(n, true);
    sheet('<div class="ask"><span class="ask-ico" aria-hidden="true">📖</span><h2>هل سمّعت ' + wName(w) + '؟</h2><p class="muted">' + esc(chapter(w.ch).name) + '</p></div>' +
      '<div class="stack"><button class="btn done-btn wide" type="button" data-act="done-yes" data-n="' + n + '">نعم، سمّعته</button><button class="btn ghost wide" type="button" data-act="close">ليس بعد</button></div>');
  }
  function rateSheet(n, edit) {
    sheet('<div class="ask"><h2>' + (edit ? 'عدّل تقييم تسميعك' : 'كيف كان تسميعك؟') + '</h2><p class="muted">قيّم نفسك بصدق، فالتقييم يرتّب مراجعتك القادمة.</p></div><div class="rates">' +
      [['excellent', 'ممتاز', 'بلا خطأ'], ['good', 'جيد', 'أخطاء يسيرة'], ['weak', 'يحتاج مراجعة', 'تعثّرت كثيرًا']].map(function (r) {
        return '<button class="rate r-' + r[0] + '" type="button" data-act="rate" data-n="' + n + '" data-r="' + r[0] + '"><b>' + r[1] + '</b><span>' + r[2] + '</span></button>';
      }).join('') + '</div><button class="btn ghost" type="button" data-act="close">إلغاء</button>');
  }
  /* تعديل البيانات: الاسم والمسار متى شاء، والجنس مرة واحدة (يحدد قسم الترتيب). الخادم يتحقق من كل ذلك أيضًا */
  function profileSheet() {
    var st = ME.student, once = !!st.gonce;
    function chips(act, list, cur, off) {
      return '<div class="seg pf-seg" role="group">' + list.map(function (v) {
        return '<button type="button" data-act="' + act + '" data-v="' + v + '" aria-pressed="' + (v === cur) + '"' + (off ? ' disabled' : '') + '>' + esc(ar(v)) + '</button>';
      }).join('') + '</div>';
    }
    sheet('<h2>بياناتي</h2><p class="muted small">نقاطك وتقدّمك لا تتغير بالتعديل.</p><div class="pf">' +
      '<label class="pf-row"><span class="lbl">الاسم كما يظهر لزملائك في الترتيب</span><input id="pfName" type="text" maxlength="40" autocomplete="off" value="' + esc(st.name) + '"></label>' +
      '<div class="pf-row"><span class="lbl">المسار</span>' + chips('pf-track', ['إثمار ١', 'إثمار ٢', 'إثمار ٣'], st.track) + '</div>' +
      '<div class="pf-row"><span class="lbl">الجنس</span>' + chips('pf-gender', ['ذكر', 'أنثى'], st.gender, once) +
      '<p class="pf-note" id="pfNote">' + (once ? 'غيّرت الجنس من قبل، فلا يتغير إلا عن طريق إدارة المسابقة.' : 'الجنس يُغيَّر مرة واحدة فقط، لأنه يحدد قسمك في الترتيب.') + '</p></div></div>' +
      '<div class="stack"><button class="btn wide" type="button" data-act="pf-save">حفظ</button><button class="btn ghost wide" type="button" data-act="close">إلغاء</button>' +
      (APP.mode ? '<button class="btn soft wide" type="button" data-act="app-add">أضف المنصة إلى شاشة جوالك</button>' : '') + '</div>' +
      '<p class="pf-note">إن ظهر لك اسم غيرك، فأنت تفتح رابط شخص آخر. اخرج واطلب رابطك من البوت بالأمر /link. وإن كنت داخل تيليجرام فالمنصة تعرفك بحساب تيليجرام المفتوح.</p>' +
      '<button class="link-btn danger wide" type="button" data-act="logout">لست هذا الطالب؟ اخرج من هذا الحساب</button>');
  }
  /* نافذة التكريم: هدية من أتم الأوراد الستة كاملة في وقتها (مرة واحدة) */
  function honorSheet(h) {
    sheet('<div class="honor"><div class="honor-gift" aria-hidden="true">🎁</div>' +
      '<p class="honor-kicker">تكريم خاص</p><h2>أتممت الأوراد الستة كاملة في وقتها</h2>' +
      '<p class="pts-big">+ ' + ar(h.points) + ' <small>نقاط هدية</small></p>' +
      '<p class="muted">أُضيفت إلى رصيدك، ومجموعك الآن ' + ar(ME.total) + ' نقطة. بارك الله فيك وزادك من فضله.</p></div>' +
      '<button class="btn wide" type="button" data-act="honor-ok">تم، جزاك الله خيرًا</button>');
  }
  function maybeHonor() {
    if (!ME || !ME.honor || S.honorShown || S.tab === 'test') return;
    S.honorShown = 1;
    setTimeout(function () {
      if (!ME || !ME.honor || S.tab === 'test' || !$('#sheet').hidden) { S.honorShown = 0; return; }
      honorSheet(ME.honor);
    }, 400);
  }
  function pfPick(b) {
    b.parentNode.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
    var sv = document.querySelector('[data-act="pf-save"]'); if (sv) { delete sv.dataset.sure; sv.textContent = 'حفظ'; }
  }
  function pfVal(act) { var x = document.querySelector('[data-act="' + act + '"][aria-pressed="true"]'); return x ? x.dataset.v : ''; }
  function doneSuccess(n, wasDone) {
    var d = done(n);
    if (wasDone) { closeSheet(); toast('عُدّل التقييم'); return; }
    var cl = '';
    if (inCatch(today()) && ward(n).date < D.catchup.from) { var cs = catchState(); cl = cs.left.length ? '<p class="catch-note">استدراك موفّق! بقي لك ' + ar(cs.left.length) + ' ' + (cs.left.length === 1 ? 'ورد' : cs.left.length === 2 ? 'وردان' : 'أوراد') + '، بعشر نقاط لكل منها حتى نهاية الأحد.</p>' : '<p class="catch-note">🎉 أتممت استدراك كل ما فاتك، بارك الله فيك.</p>'; }
    sheet('<div class="ask win"><div class="fc-ring" aria-hidden="true">✓</div><h2>تقبّل الله منك</h2><p class="pts-big">' + ar(d.points) + ' <small>نقاط</small></p><p class="muted">أُضيفت إلى رصيدك، ومجموعك الآن ' + ar(totalPoints()) + ' نقطة.</p>' + cl + '</div>' +
      '<div class="stack"><a class="btn wide" href="#review" data-act="close">ابدأ مراجعة اليوم</a><button class="btn ghost wide" type="button" data-act="close">حسنًا</button></div>');
    try { navigator.vibrate && navigator.vibrate(30); } catch (e) {}
  }

  /* مؤقّت التركيز */
  var focusTimer;
  function clockTxt() { if (!S.focus) return ''; var s = Math.max(0, Math.round((S.focus.end - Date.now()) / 1000)); return ar(String(Math.floor(s / 60)).padStart(2, '0')) + ':' + ar(String(s % 60).padStart(2, '0')); }
  function startFocus(min) {
    S.focus = { end: Date.now() + min * 60000 }; S.mode = 'item'; S.sview = 'text'; document.body.classList.add('focus'); closeSheet(); render();
    clearInterval(focusTimer);
    focusTimer = setInterval(function () {
      var el = $('#clock'); if (el) el.textContent = clockTxt();
      if (Date.now() >= S.focus.end) { stopFocus(); try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} sheet('<h2>انتهى وقت التركيز</h2><p>أحسنت. إن أتممت حفظ الورد فاضغط «تم الإنجاز».</p><button class="btn wide" type="button" data-act="close">حسنًا</button>'); }
    }, 1000);
  }
  function stopFocus() { clearInterval(focusTimer); S.focus = null; document.body.classList.remove('focus'); render(); }

  /* ---------- المراجعة والاختبار المستمر ---------- */
  function renderReview() {
    if (S.fc) return renderCards();
    if (S.quiz) return renderQuiz();
    var mem = memorizedItems(), fri = fullDay() && mem.length > 0, dt = deckToday();
    var h = '<div class="hello"><h1>المراجعة</h1><p class="muted">بطاقات تذكّر: ترى أول النص، فتسمّعه في نفسك، ثم تقلب البطاقة لترى الجواب وتقيّم نفسك.</p></div>';
    h += '<section class="card fc-hero"><div class="fc-hero-txt"><span class="small">' + (fri ? 'المراجعة الشاملة' : 'مراجعة اليوم') + '</span><b>' + (dt.length ? ar(dt.length) + ' ' + cardsWord(dt.length) : (mem.length ? 'لا بطاقات مستحقة' : 'لم تحفظ بعد')) + '</b>' +
      '<span class="small">' + (dt.length ? (fri ? 'كل ما حفظت، بمؤقّت ومؤشر تقدّم.' : 'يبدأ الأضعف أولًا، ثم ما حان موعده.') : (mem.length ? 'أحسنت، عُد غدًا. ويمكنك التدرّب بالبطاقات أدناه.' : 'تبدأ مراجعتك بعد أن تُنجز أول ورد، وتستطيع التدرّب الآن ببطاقات الورد.')) + '</span></div>' +
      '<div class="fc-pile" aria-hidden="true"><i></i><i></i><i></i></div>' + (streak() ? '<span class="streak-chip">🔥 ' + ar(streak()) + ' ' + daysWord(streak()) + ' متتالية</span>' : '') +
      (dt.length ? '<button class="btn wide fc-go" type="button" data-act="fc-start" data-deck="today">ابدأ البطاقات</button>' : '') + '</section>';
    var w = currentWard(), wc = w ? deckWard(w.n).length : 0;
    h += '<div class="decks">' +
      deckTile('ward', '📖', w ? 'بطاقات ' + wName(w) : 'بطاقات الورد', w ? ar(wc) + ' ' + cardsWord(wc) + '، للتدرّب أثناء الحفظ' : 'لا ورد مفتوح بعد', !w) +
      deckTile('pick', '🗂️', 'اختر ما تراجعه', 'بحسب الباب والصفحات', !D.wards.some(function (x) { return opened(x) && wardItems(x.n).length; })) +
      deckTile('all', '🔀', 'كل محفوظي', mem.length ? 'بطاقات عشوائية من كل ما حفظت' : 'بعد أول ورد تنجزه', !mem.length) +
      deckTile('quiz', '✍️', 'اختبار سريع', 'الراوي والمصدر والكلمة الناقصة', !mem.length) + '</div>';
    if (mem.length) h += '<section class="card flat"><div class="row"><span class="muted small">محفوظك حتى الآن</span><b class="num">' + ar(mem.length) + ' ' + (mem.length > 10 ? 'عنصرًا' : 'عناصر') + '</b></div></section>';
    view.innerHTML = h;
  }
  function deckTile(deck, icon, title, sub, off) {
    return '<button class="deck" type="button" data-act="' + (deck === 'quiz' ? 'quiz-start' : 'fc-start') + '" data-deck="' + deck + '"' + (off ? ' disabled' : '') + '><i aria-hidden="true">' + icon + '</i><b>' + title + '</b><span>' + sub + '</span></button>';
  }
  function cardsWord(n) { return n === 1 ? 'بطاقة' : n === 2 ? 'بطاقتان' : n <= 10 ? 'بطاقات' : 'بطاقة'; }
  function currentWard() {
    return todayWard() || D.wards.filter(function (x) { return opened(x) && wardItems(x.n).length; }).slice(-1)[0] || null;
  }

  /* ---------- بطاقات التذكّر ----------
     وجه البطاقة: أول النص (أو المتن لسؤال الراوي والمصدر)، وظهرها: النص كاملًا.
     يقيّم الطالب نفسه بعد القلب: لم أتذكر / بصعوبة / تذكرت، فيتحدد موعد عودة البطاقة. */
  function cueWords(text, n) { var w = text.split(' '); return w.length <= n ? text : w.slice(0, n).join(' ') + ' …'; }
  function cardsFor(it) { return [{ key: it.id, it: it, kind: 'text' }]; }   // الحديث كتلة واحدة: راويه ومتنه ومصدره
  function flat(items) { var out = []; items.forEach(function (it) { out = out.concat(cardsFor(it)); }); out.forEach(function (c, i) { c.ord = i; }); return out; }
  // سجلّ البطاقة، وبطاقة «الراوي والمصدر» ترث سجلّ حديثها حتى تُقيَّم أول مرة
  function rec(key) { return srs[key] || (/:rs$/.test(key) ? srs[key.slice(0, -3)] : null); }
  function srsOrder(a, b) {
    // الأضعف أولًا: الأدنى درجة، ثم الأكثر تعثّرًا، ثم الأقدم موعدًا
    var x = rec(a.key) || { due: '', lvl: 0 }, y = rec(b.key) || { due: '', lvl: 0 };
    return x.lvl - y.lvl || (y.lap || 0) - (x.lap || 0) || (x.due < y.due ? -1 : x.due > y.due ? 1 : 0) || a.ord - b.ord;
  }
  function deckToday() {
    // المحفوظ، ومعه ما أضافه الطالب من أخطاء اختباره (t) ولو لم يُنجز ورده
    var cards = flat(D.items.filter(function (i) { return done(i.ward) || (srs[i.id] && srs[i.id].t); }));
    if (fullDay()) return cards.sort(srsOrder);
    return cards.filter(function (c) { var r = rec(c.key); return !r || r.due <= today(); }).sort(srsOrder).slice(0, 12);
  }
  function deckWard(n) { return flat(wardItems(n)); }
  function frontHTML(c) {
    var it = c.it, lead = it.lead ? '<span class="lead">' + esc(it.lead) + '</span> ' : '';
    if (it.type === 'ayah') return '<span class="fc-k">آية</span><p class="fc-intro">' + esc(it.intro) + '</p><p class="quran fc-cue">﴿' + fmt(cueWords(it.text, 3), 'full') + '﴾</p><p class="fc-ask">أكمل الآية</p>';
    if (it.type === 'note') return '<span class="fc-k">فائدة</span><div class="tx fc-cue">' + fmt(cueWords(it.text, 5), 'full') + '</div><p class="fc-ask">أكمل الفائدة</p>';
    return '<span class="fc-k">الحديث ' + ar(it.no) + '</span><p class="fc-intro">' + esc(chapter(it.ch).name) + '</p><div class="tx matn fc-cue">' + lead + fmt(cueWords(it.matn, 3), 'full') + '</div><p class="fc-ask">سمّع الحديث كاملًا: راويه ومتنه ومصدره</p>';
  }
  function backHTML(c) {
    var it = c.it;
    return '<span class="fc-k">' + itemLabel(it) + '، ' + pagesTxt([it.page]) + '</span>' + itemBody(it, 'full', null);
  }
  function dueDays(key, g) {
    var d = dueBy(addDays(today(), nextDays(key, g)));
    return Math.max(1, Math.round((new Date(d) - new Date(today())) / 864e5));
  }
  function daysTxt(n) { return n === 1 ? 'غدًا' : n === 2 ? 'بعد يومين' : 'بعد ' + ar(n) + (n <= 10 ? ' أيام' : ' يومًا'); }
  function nextDays(key, g) {
    var r = rec(key) || { lvl: 0 };
    if (g === 0) return 1;
    if (g === 1) return INT[r.lvl];                            // بأخطاء يسيرة: يبقى في درجته
    return INT[Math.min(r.lvl + 1, INT.length - 1)];
  }
  function gradeCard(c, g) {
    if (!done(c.it.ward) && !(srs[c.key] && srs[c.key].t)) return;                              // تدريب قبل إنجاز الورد: لا يغيّر مواعيد المراجعة
    var r = Object.assign({ lvl: 0 }, rec(c.key)), d = nextDays(c.key, g);
    if (g === 0) { r.lvl = 0; r.lap = (r.lap || 0) + 1; } else if (g === 2) r.lvl = Math.min(r.lvl + 1, INT.length - 1);
    r.due = dueBy(addDays(today(), d)); r.last = today();
    srs[c.key] = r; saveSrs();
  }
  function startCards(deck, n) {
    var list, title;
    if (deck === 'today') { list = deckToday(); title = fullDay() ? 'المراجعة الشاملة' : 'مراجعة اليوم'; }
    else if (deck === 'ward') { var w = n ? ward(n) : currentWard(); list = deckWard(w.n); title = 'بطاقات ' + wName(w); }
    else { list = shuffle(flat(memorizedItems())).slice(0, 20); title = 'كل محفوظي'; }
    if (!list.length) return toast('لا بطاقات هنا بعد');
    S.fc = { list: list.map(function (c) { return { key: c.key, it: c.it, kind: c.kind, rep: 0 }; }), i: 0, flipped: false, title: title, tally: [0, 0, 0], weak: [], t0: Date.now(), timer: deck === 'today' && fullDay() };
    clearInterval(fcClock); if (S.fc.timer) fcClock = setInterval(function () { var el = $('#fcTime'); if (el && S.fc) el.textContent = elapsed(S.fc.t0); else if (!S.fc) clearInterval(fcClock); }, 1000);
    if (S.tab !== 'review') location.hash = '#review'; else render();
    window.scrollTo(0, 0);
  }
  var fcClock;
  function elapsed(t0) { var s = Math.round((Date.now() - t0) / 1000); return ar(String(Math.floor(s / 60)).padStart(2, '0')) + ':' + ar(String(s % 60).padStart(2, '0')); }
  function renderCards() {
    var F = S.fc, c = F.list[F.i];
    if (!c) return renderCardsDone();
    var practice = !done(c.it.ward);
    var h = '<div class="fc-top"><button class="icon-btn" type="button" data-act="fc-end" aria-label="إنهاء البطاقات">✕</button>' +
      '<div class="fc-prog" role="progressbar" aria-valuemin="0" aria-valuemax="' + F.list.length + '" aria-valuenow="' + F.i + '"><i style="width:' + Math.round(F.i / F.list.length * 100) + '%"></i></div>' +
      '<span class="num small">' + ar(F.i + 1) + ' من ' + ar(F.list.length) + '</span></div>';
    h += '<p class="fc-title">' + esc(F.title) + (practice ? '، تدريب' : '') + (F.timer ? '<span class="fc-time">⏱ <b id="fcTime" class="num">' + elapsed(F.t0) + '</b></span>' : '') + '</p>';
    h += '<div class="fc-stage"><div class="fc fc-enter' + (F.flipped ? ' flipped' : '') + '" id="fc" role="button" tabindex="0" aria-label="بطاقة، المس لقلبها">' +
      '<div class="fc-in"><div class="fc-face fc-front"' + (F.flipped ? ' inert' : '') + '>' + frontHTML(c) + '<div class="fc-hintbox" hidden></div><p class="fc-hint">المس البطاقة لقلبها</p></div>' +
      '<div class="fc-face fc-back" aria-live="polite"' + (F.flipped ? '' : ' inert') + '>' + backHTML(c) + '</div></div>' +
      '<span class="fc-tag fc-tag-ok" aria-hidden="true">عرفتها</span><span class="fc-tag fc-tag-no" aria-hidden="true">لم أعرفها</span></div></div>';
    h += '<div id="fcCtl">' + cardControls(c) + '</div>';
    view.innerHTML = h;
    bindCard();
  }
  function cardControls(c) {
    if (!S.fc.flipped) return '<button class="btn wide" type="button" data-act="fc-flip">سمّعت، اقلب البطاقة</button>' +
      (S.fc.hinted ? '' : '<button class="btn ghost wide fc-hintbtn" type="button" data-act="fc-hint">تلميح: أوائل الكلمات</button>');
    var practice = !done(c.it.ward);
    return '<p class="fc-q">قارن بما سمّعت: كيف كان؟</p><div class="fc-grade">' +
      [[2, 'عرفتها'], [1, 'بأخطاء يسيرة'], [0, 'لم أعرفها']].filter(function (g) { return !(g[0] === 2 && S.fc.hinted); }).map(function (g) {
        return '<button class="g' + g[0] + '" type="button" data-act="fc-grade" data-g="' + g[0] + '">' + g[1] + (practice ? '' : '<small>' + daysTxt(dueDays(c.key, g[0])) + '</small>') + '</button>';
      }).join('') + '</div><p class="fc-hint2">' + (S.fc.hinted ? 'استعنت بالتلميح، فأعلى تقييم «بأخطاء يسيرة».' : 'أو اسحب البطاقة: يمينًا «عرفتها»، ويسارًا «لم أعرفها»') + '</p>';
  }
  function flipCard(to) {
    var el = $('#fc'); if (!el || !S.fc) return;
    S.fc.flipped = to == null ? !S.fc.flipped : to;
    el.classList.remove('fc-enter');
    el.classList.toggle('flipped', S.fc.flipped);
    $('.fc-front').inert = S.fc.flipped; $('.fc-back').inert = !S.fc.flipped;
    $('#fcCtl').innerHTML = cardControls(S.fc.list[S.fc.i]);
    if (S.fc.flipped) { var b = $('.fc-back'); if (b && b.getBoundingClientRect().top < 60) el.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  }
  function hintText(c) {
    var it = c.it;
    if (it.type === 'hadith') return fmt(it.narrator, 'first') + '<br>' + fmt(it.matn, 'first') + '<br>' + fmt(it.source, 'first');
    return fmt(it.text, 'first');
  }
  function showHint() {
    var F = S.fc, c = F.list[F.i], box = $('.fc-hintbox'); if (!box) return;
    F.hinted = true;
    box.innerHTML = hintText(c); box.className = 'fc-hintbox ' + (c.it.type === 'ayah' ? 'quran' : 'tx'); box.hidden = false;
    $('#fcCtl').innerHTML = cardControls(c);
  }
  function gradeAndNext(g, dir) {
    var F = S.fc, c = F.list[F.i], el = $('#fc');
    gradeCard(c, g); F.tally[g]++; markDay();
    if (g < 2 && F.weak.indexOf(c) < 0) F.weak.push(c);
    if (g === 0 && c.rep < 2) { c.rep++; F.list.push(c); }      // ما لم يُتذكر يعود في آخر الجلسة
    var go = function () { F.i++; F.flipped = false; F.hinted = false; renderCards(); window.scrollTo(0, 0); };
    if (el && !reduceMotion()) {
      el.style.transition = 'transform .28s ease-in, opacity .28s ease-in';
      el.style.transform = 'translateX(' + (dir || (g === 2 ? 1 : g === 0 ? -1 : 0)) * 130 + '%) rotate(' + (dir || (g === 2 ? 1 : -1)) * 14 + 'deg)';
      el.style.opacity = '0';
      setTimeout(go, 240);
    } else go();
  }
  function reduceMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches; }
  function bindCard() {
    var el = $('#fc'); if (!el) return;
    var x0 = null, y0 = 0, dx = 0, pid = null, dragging = false, t0 = 0;
    var ok = $('.fc-tag-ok'), no = $('.fc-tag-no');
    el.addEventListener('pointerdown', function (e) { if (e.button) return; t0 = performance.now(); x0 = e.clientX; y0 = e.clientY; dx = 0; pid = e.pointerId; dragging = false; });
    el.addEventListener('pointermove', function (e) {
      if (x0 === null || e.pointerId !== pid || !S.fc.flipped) return;
      dx = e.clientX - x0;
      if (!dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(e.clientY - y0)) { dragging = true; try { el.setPointerCapture(pid); } catch (er) {} el.style.transition = 'none'; }
      if (!dragging) return;
      el.style.transform = 'translateX(' + dx + 'px) rotate(' + dx / 22 + 'deg)';
      ok.style.opacity = S.fc.hinted ? 0 : Math.max(0, Math.min(1, dx / 100)); no.style.opacity = Math.max(0, Math.min(1, -dx / 100));
    });
    function end(e) {
      if (x0 === null || (e && e.pointerId !== pid)) return;
      var wasDrag = dragging; x0 = null; dragging = false;
      if (!wasDrag) return;
      var far = Math.abs(dx) > el.offsetWidth * 0.35 || (Math.abs(dx) > 40 && Math.abs(dx) / (performance.now() - t0) > 0.5);
      if (far && dx > 0 && !S.fc.hinted) return gradeAndNext(2, 1);
      if (far && dx < 0) return gradeAndNext(0, -1);
      el.style.transition = 'transform .25s ease-out'; el.style.transform = ''; ok.style.opacity = 0; no.style.opacity = 0;
      el.dataset.dragged = '1'; setTimeout(function () { delete el.dataset.dragged; }, 50);
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    el.addEventListener('click', function (e) { if (el.dataset.dragged || e.target.closest('a')) return; flipCard(); });
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flipCard(); } });
  }
  function renderCardsDone() {
    var F = S.fc, t = F.tally, total = t[0] + t[1] + t[2];
    clearInterval(fcClock);
    var st = streak();
    var h = '<section class="card fc-done"><div class="fc-ring" aria-hidden="true">✓</div><h2>أتممت ' + esc(F.title) + '</h2>' +
      (F.timer ? '<p class="muted">في ' + elapsed(F.t0) + ' دقيقة</p>' : '') + (st > 1 ? '<p class="streak">🔥 ' + ar(st) + ' ' + daysWord(st) + ' متتالية</p>' : '') +
      '<div class="fc-sum"><div class="s2"><b>' + ar(t[2]) + '</b><span>عرفتها</span></div><div class="s1"><b>' + ar(t[1]) + '</b><span>بأخطاء يسيرة</span></div><div class="s0"><b>' + ar(t[0]) + '</b><span>لم أعرفها</span></div></div>' +
      '<p class="muted small">' + (t[0] + t[1] ? 'ما تعثّرت فيه يعود إليك قريبًا، فالتكرار المتباعد يثبّته.' : 'ما شاء الله، عرفت البطاقات كلها.') + '</p>' +
      (F.weak.length ? '<button class="btn soft wide" type="button" data-act="fc-weak">أعد ما تعثّرت فيه (' + ar(F.weak.length) + ')</button>' : '') +
      '<button class="btn wide" type="button" data-act="fc-end">العودة إلى المراجعة</button></section>';
    view.innerHTML = h;
    if (total) toast('أحسنت، ' + ar(total) + ' ' + cardsWord(total));
  }
  function shuffle(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function makeQuestion() {
    var mem = shuffle(memorizedItems()), it = mem[0], had = D.items.filter(function (i) { return i.type === 'hadith'; });
    var kinds = it.type === 'hadith' ? ['narrator', 'source', 'cloze', 'cloze', 'complete'] : ['cloze', 'cloze', 'complete'];
    var k = kinds[Math.floor(Math.random() * kinds.length)];
    function mcq(field) {
      var right = it[field], pool = shuffle(had.map(function (h) { return h[field]; }).filter(function (x, i, a) { return x !== right && a.indexOf(x) === i; })).slice(0, 3);
      return shuffle([right].concat(pool));
    }
    if (k === 'cloze') { var cz = makeCloze(it); if (cz) return cz; k = 'complete'; }
    if (k === 'narrator') return { it: it, k: k, q: 'من الراوي؟', show: it.lead + ' ' + it.matn, opts: mcq('narrator'), right: it.narrator };
    if (k === 'source') return { it: it, k: k, q: 'ما المصدر؟', show: it.narrator + ' ' + it.matn, opts: mcq('source'), right: it.source };
    var text = it.type === 'ayah' ? it.text : it.type === 'note' ? it.text : it.matn, words = text.split(' '), cut = Math.max(3, Math.min(8, Math.floor(words.length / 3)));
    return { it: it, k: k, q: it.type === 'ayah' ? 'أكمل الآية' : 'أكمل', show: words.slice(0, cut).join(' ') + ' …', rest: text, intro: it.type === 'ayah' ? it.intro : it.type === 'hadith' ? it.narrator + ' ' + (it.lead || '') : '' };
  }
  /* أكمل الكلمة الناقصة: كلمة من النص تُخفى، وأربعة خيارات */
  function bare(w) { return w.replace(/[^ء-يٱ-ۓ]/g, ''); }
  function makeCloze(it) {
    var text = it.type === 'hadith' ? it.matn : it.text, words = text.split(' ');
    var cand = words.map(function (w, i) { return i; }).filter(function (i) { return i > 0 && bare(words[i]).length >= 3 && !/[﴿﴾]/.test(words[i]); });
    if (!cand.length) return null;
    var i = cand[Math.floor(Math.random() * cand.length)], word = words[i].replace(/^[«(\[]+|[»)\]،.:؛؟!]+$/g, '');
    var pool = [];
    D.items.forEach(function (x) { if (x.type !== it.type) return; (x.type === 'hadith' ? x.matn : x.text).split(' ').forEach(function (w) {
      w = w.replace(/^[«(\[]+|[»)\]،.:؛؟!]+$/g, ''); if (bare(w).length >= 3 && bare(w) !== bare(word) && !/[﴿﴾]/.test(w) && pool.indexOf(w) < 0) pool.push(w); }); });
    pool.sort(function (a, b) { return Math.abs(bare(a).length - bare(word).length) - Math.abs(bare(b).length - bare(word).length); });
    var opts = shuffle([word].concat(shuffle(pool.slice(0, 12)).slice(0, 3)));
    var a = Math.max(0, i - 7), b = Math.min(words.length, i + 6);
    var show = (a ? '… ' : '') + words.slice(a, i).join(' ') + ' \u2063 ' + words.slice(i + 1, b).join(' ') + (b < words.length ? ' …' : '');
    return { it: it, k: 'cloze', q: 'أكمل الكلمة الناقصة', show: show, opts: opts, right: word, quran: it.type === 'ayah', intro: it.type === 'ayah' ? it.intro : it.type === 'hadith' ? 'الحديث ' + ar(it.no) : '' };
  }
  function renderQuiz() {
    var Q = S.quiz.cur, h = '<div class="row"><h1>اختبار مستمر</h1><span class="muted num">صواب ' + ar(S.quiz.right) + ' من ' + ar(S.quiz.n) + '</span></div>';
    h += '<section class="card item-card"><p class="quiz-q">' + Q.q + '</p>';
    if (Q.opts) {
      if (Q.k === 'cloze' && Q.intro) h += '<p class="muted small">' + esc(Q.intro) + '</p>';
      var blank = Q.answered ? '<span class="blank ok">' + esc(Q.right) + '</span>' : '<span class="blank" aria-label="كلمة ناقصة"></span>';
      h += (Q.quran ? '<p class="quran">' + fmt(Q.show, 'full').replace('\u2063', blank) + '</p>' : '<div class="tx matn">' + fmt(Q.show, 'full').replace('\u2063', blank) + '</div>') + '<div class="opts' + (Q.k === 'cloze' ? ' opts-2' : '') + '">' + Q.opts.map(function (o, i) {
        var cls = Q.answered ? (o === Q.right ? 'right' : (i === Q.picked ? 'wrong' : '')) : '';
        return '<button type="button" class="' + cls + (Q.quran ? ' qopt' : '') + '" data-act="pick" data-i="' + i + '"' + (Q.answered ? ' disabled' : '') + '>' + fmt(o, 'full') + '</button>';
      }).join('') + '</div>';
    } else {
      if (Q.intro) h += '<p class="muted small">' + esc(Q.intro) + '</p>';
      h += Q.it.type === 'ayah' ? '<p class="quran">﴿' + fmt(Q.answered ? Q.rest : Q.show, 'full') + '﴾</p>' : '<div class="tx matn">' + fmt(Q.answered ? Q.rest : Q.show, 'full') + '</div>';
      h += Q.answered ? '' : '<button class="btn wide" type="button" data-act="quiz-show">أكملتها في نفسي، أظهر النص</button>';
      if (Q.answered && Q.self == null) h += '<div class="grade"><button class="btn soft" type="button" data-act="self" data-ok="0">أخطأت</button><button class="btn" type="button" data-act="self" data-ok="1">أصبت</button></div>';
    }
    h += '</section>';
    if (Q.answered && (Q.opts || Q.self != null)) h += '<button class="btn wide" type="button" data-act="quiz-next">التالي</button>';
    h += '<button class="btn ghost" type="button" data-act="quiz-end">إنهاء الاختبار</button>';
    view.innerHTML = h;
  }
  function quizResult(ok) {
    S.quiz.n++; if (ok) S.quiz.right++; markDay();
    if (!ok) srsGrade(S.quiz.cur.it.id, false);     // الخطأ يعيد العنصر إلى المراجعة غدًا
  }

  /* ---------- الاختبار الأسبوعي ----------
     الأسئلة من الخادم بلا إجابات، والتصحيح هناك. الإجابات تُحفظ في الجهاز فورًا، وفي الخادم كل قليل،
     ويُسلَّم الاختبار تلقائيًّا إذا انتهى وقته. */
  function testDef(n) { return (D.tests || []).find(function (t) { return t.n === n; }); }
  function testState(n) { return ((ME && ME.tests) || []).find(function (t) { return t.n === n; }); }
  /* الاختبارات المتاحة الآن: اختبار الأسبوع في نافذته، والفائت المفتوح من جديد معه بدرجة أقل (قرار أمين ٩ ديسمبر) */
  function testsNow() {
    return (D.tests || []).map(function (t) { return { def: t, st: testState(t.n) || { state: 'open' } }; }).filter(function (x) {
      return (today() >= x.def.date && cday() <= (x.def.close || x.def.date)) || (x.st.late && (x.st.state === 'open' || x.st.state === 'running'));
    }).sort(function (a, b) { return (a.st.late ? 1 : 0) - (b.st.late ? 1 : 0) || a.def.n - b.def.n; });
  }
  function testToday() { var l = testsNow(); return l.filter(function (x) { return x.def.n === S.testN; })[0] || l[0] || null; }
  function lateTxt(d, st) { return st.late && st.factor < 1 ? 'ودرجته الآن ' + ar(Math.round(d.points * st.factor)) + ' من ' + ar(d.points) + ' لأنه بعد موعده' : 'ودرجته ' + ar(d.points) + ' نقطة'; }
  function closeOf(d, st) { return st.late ? st.close : d.close; }
  function openTxt(hhmm) { var h = +String(hhmm).split(':')[0], m = String(hhmm).split(':')[1]; return 'الساعة ' + ((h % 12) || 12) + (m !== '00' ? ':' + m : '') + (h >= 12 ? ' مساءً' : ' صباحًا'); }
  function mmssLeft(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return ar(String(Math.floor(s / 60)).padStart(2, '0')) + ':' + ar(String(s % 60).padStart(2, '0')); }
  function testCard() { return testsNow().map(testCardOf).join(''); }
  function testCardOf(x) {
    var d = x.def, st = x.st, cnt = st.count || d.count, h = '<section class="card test-card"><div class="tc-head"><span class="tc-ico" aria-hidden="true">' + (st.late ? '🔁' : '📝') + '</span><div><b>' + esc(d.title) + '</b><small>' + (st.late ? 'فاتك في موعده، وهو مفتوح لك الآن. ' : '') + 'في الأوراد ' + ar(d.wards[0]) + ' إلى ' + ar(d.wards[d.wards.length - 1]) + '</small></div></div>';
    if (st.state === 'done') h += '<p class="tc-score"><b>' + ar(st.score) + '</b> من ' + ar(d.points) + '</p><p class="muted small center">أجبت ' + ar(st.right) + ' من ' + ar(st.total) + ' إجابة صحيحة، وأُضيفت درجتك إلى نقاطك.</p>';
    else if (st.state === 'running') h += '<p>بدأت الاختبار، وبقي من وقته <b class="num">' + mmssLeft(S.test && S.test.n === d.n ? S.test.limit - S.test.used : st.left) + '</b>.</p><button class="btn wide" type="button" data-act="test-resume" data-n="' + d.n + '">أكمل الاختبار</button>';
    else if (st.state === 'soon' && Date.now() < (ME._at || 0) + st.wait) {
      h += '<p>يُفتح الاختبار اليوم ' + openTxt(d.open) + '، إن شاء الله.</p><ul class="tc-rules"><li>' + ar(cnt) + ' سؤالًا متنوعة</li><li>' + ar(d.minutes) + ' دقيقة</li><li>محاولة واحدة، ودرجته ' + ar(d.points) + ' نقطة</li></ul>';
      clearTimeout(testCard.t); testCard.t = setTimeout(function () { if (S.tab === 'home') render(); }, Math.min(6 * 3600000, (ME._at || 0) + st.wait - Date.now() + 1000));
    }
    else if (!st.approved) h += '<p class="muted">يُنشر الاختبار هنا اليوم بعد قليل، إن شاء الله.</p>';
    else h += '<ul class="tc-rules"><li>' + ar(cnt) + ' سؤالًا متنوعة</li><li>' + ar(d.minutes) + ' دقيقة</li><li>محاولة واحدة، ' + lateTxt(d, st) + '</li>' + (closeOf(d, st) ? '<li>مفتوح حتى ' + closeTxt(closeOf(d, st)) + '</li>' : '') + '</ul><button class="btn wide" type="button" data-act="test-intro" data-n="' + d.n + '">ابدأ الاختبار</button>';
    return h + '</section>';
  }
  function testIntro(n) {
    var d = testDef(n), ts = testState(n) || {}, cnt = ts.count || d.count;
    S.testN = n;
    sheet('<div class="ask"><span class="ask-ico" aria-hidden="true">📝</span><h2>' + esc(d.title) + '</h2></div><ul class="tc-rules">' +
      '<li>' + ar(cnt) + ' سؤالًا في الأوراد ' + ar(d.wards[0]) + ' إلى ' + ar(d.wards[d.wards.length - 1]) + '.</li>' +
      '<li>المدة ' + ar(d.minutes) + ' دقيقة، ' + lateTxt(d, ts) + '.</li>' + (closeOf(d, ts) ? '<li>يُغلق الاختبار ' + closeTxt(closeOf(d, ts)) + '.</li>' : '') +
      '<li>محاولة واحدة فقط، ويُسلَّم الاختبار تلقائيًّا إذا انتهى الوقت.</li>' +
      '<li>تتنقل بين الأسئلة وتغيّر إجابتك متى شئت قبل التسليم.</li></ul>' +
      '<p class="muted small">اختبر نفسك بلا كتاب ولا مساعدة، فالأمانة قبل النقاط.</p>' +
      '<div class="stack"><button class="btn wide" type="button" data-act="test-go" data-n="' + n + '">ابدأ الآن</button><button class="btn ghost wide" type="button" data-act="close">ليس الآن</button></div>');
  }
  var testTimer, testSaveT;
  function testKey(n) { return 'test' + n + '.' + who(); }
  function loadTest(n) {
    view.innerHTML = '<p class="muted" style="text-align:center;padding-top:20vh">جارٍ فتح الاختبار…</p>';
    if (S.testLoading) return;
    S.testLoading = true;
    return Api.call('test.start', { n: n }).then(function (res) {
      S.testLoading = false;
      if (res.state === 'done') { ME.tests = (ME.tests || []).map(function (t) { return t.n === n ? Object.assign({}, t, { state: 'done', score: res.score, right: res.right, total: res.total }) : t; }); S.test = null; location.hash = '#home'; return; }
      // ترتيب الأسئلة: داخل كل درجة صعوبة بترتيب خاص بالطالب، وكذلك الخيارات
      var R = TestGen.rng(res.seed * 31 + n), byLvl = {};
      res.questions.forEach(function (q) { (byLvl[q.level] = byLvl[q.level] || []).push(q); });
      var qs = [];
      Object.keys(byLvl).sort().forEach(function (l) { qs = qs.concat(TestGen.shuffle(byLvl[l], R)); });
      qs.forEach(function (q) { if (q.opts) q.ord = TestGen.shuffle(q.opts.map(function (o, i) { return i; }), R); });
      var local = ls(testKey(n)) || {};
      // الوقت المحسوب: ما بقي فيه الطالب في صفحة الاختبار فقط (قرار أمين)
      S.test = { n: n, qs: qs, i: 0, ans: Object.assign({}, res.answers || {}, local), used: Math.max(res.used || 0, ls(testKey(n) + 'u') || 0), limit: res.limit, tick: Date.now(), saved: Date.now(), dirty: false };
      clearInterval(testTimer);
      testTimer = setInterval(testTick, 1000);
      ME.tests = (ME.tests || []).map(function (t) { return t.n === n ? Object.assign({}, t, { state: 'running', left: res.limit - S.test.used }) : t; });
      if (S.tab === 'test') renderTest();
    }).catch(function (err) {
      S.testLoading = false; S.test = null;
      if (S.tab !== 'test') return toast(err.message);
      var auth = err && err.code === 'auth';
      view.innerHTML = '<section class="card" style="margin-top:12vh;text-align:center"><h2>تعذّر فتح الاختبار</h2><p>' + esc(err.message || 'تحقق من اتصالك.') + '</p>' +
        (auth ? '<p class="muted small">أغلق المنصة إغلاقًا كاملًا، ثم افتحها من زر البوت من جديد. ووقت الاختبار لا يُحسب إلا وأنت في صفحته.</p>'
              : '<p class="muted small">ووقت الاختبار لا يُحسب إلا وأنت في صفحته، فلا يضيع عليك شيء.</p><button class="btn wide" type="button" data-act="test-retry" data-n="' + n + '">حاول مرة أخرى</button>') +
        '<a class="btn ghost wide" href="#home">الصفحة الرئيسية</a></section>';
    });
  }
  function testTick() {
    var T = S.test; if (!T) return clearInterval(testTimer);
    var now = Date.now();
    if (S.tab === 'test' && !document.hidden && !T.sending) { T.used += Math.min(2000, Math.max(0, now - T.tick)); ls(testKey(T.n) + 'u', T.used); }
    T.tick = now;
    if (now - T.saved > 60000 && S.tab === 'test' && !document.hidden) { T.dirty = true; saveTest(); }
    var left = T.limit - T.used, el = $('#testClock');
    if (el) { el.textContent = mmssLeft(left); el.parentNode.classList.toggle('low', left < 120000); }
    if (left <= 0 && !T.sending) submitTest(true);
  }
  function setAns(id, v) {
    var T = S.test; T.ans[id] = v; ls(testKey(T.n), T.ans); T.dirty = true;
    clearTimeout(testSaveT); testSaveT = setTimeout(saveTest, 8000);
  }
  function saveTest() {
    var T = S.test; if (!T || !T.dirty) return;
    T.dirty = false; T.saved = Date.now();
    Api.call('test.save', { n: T.n, answers: T.ans, used: Math.round(T.used) }).catch(function () { if (S.test) S.test.dirty = true; });
  }
  function answered(q, a) { return q.kind === 'order' ? !!(a && a.length === q.parts.length) : a !== undefined && a !== null; }
  function renderTest() {
    var T = S.test; if (!T) return;
    var q = T.qs[T.i], a = T.ans[q.id], d = testDef(T.n), nAns = T.qs.filter(function (x) { return answered(x, T.ans[x.id]); }).length;
    var h = '<div class="test-bar"><span>' + esc(d.title) + '</span><span class="tb-clock">⏱ <b id="testClock" class="num">' + mmssLeft(T.limit - T.used) + '</b></span></div>';
    h += '<div class="row small muted"><span>السؤال ' + ar(T.i + 1) + ' من ' + ar(T.qs.length) + '</span><span>أجبت ' + ar(nAns) + '</span></div>';
    h += '<section class="card item-card test-q"><p class="quiz-q">' + esc(q.q) + '</p>';
    if (q.intro) h += '<p class="muted small">' + esc(q.intro) + '</p>';
    var showHTML = q.show ? fmt(q.show, 'full').replace('\u2063', '<span class="blank" aria-label="كلمة ناقصة"></span>') : '';
    if (showHTML) h += q.quran ? '<p class="quran">' + showHTML + '</p>' : '<div class="tx matn">' + showHTML + '</div>';
    if (q.kind === 'order') {
      var seq = a || [];
      h += '<p class="lbl">ترتيبك</p><ol class="ord-ans">' + (seq.length ? seq.map(function (pi, k) {
        return '<li><button type="button" class="' + (q.quran ? 'qopt' : '') + '" data-act="ord-del" data-k="' + k + '" aria-label="أزل هذا الجزء">' + fmt(q.parts[pi], 'full') + '</button></li>';
      }).join('') : '<li class="ord-empty">المس الأجزاء أدناه بترتيبها الصحيح</li>') + '</ol>';
      var rest = q.parts.map(function (p, i) { return i; }).filter(function (i) { return seq.indexOf(i) < 0; });
      if (rest.length) h += '<p class="lbl">الأجزاء الباقية</p><div class="opts ord-pool">' + rest.map(function (i) { return '<button type="button" class="' + (q.quran ? 'qopt' : '') + '" data-act="ord-add" data-p="' + i + '">' + fmt(q.parts[i], 'full') + '</button>'; }).join('') + '</div>';
      if (seq.length) h += '<button class="link-btn" type="button" data-act="ord-reset">أعد الترتيب من البداية</button>';
    } else {
      h += '<div class="opts' + (q.kind === 'cloze' ? ' opts-2' : '') + '">' + q.ord.map(function (oi) {
        return '<button type="button" class="' + (q.quran ? 'qopt' : '') + (a === oi ? ' picked' : '') + '" aria-pressed="' + (a === oi) + '" data-act="t-pick" data-o="' + oi + '">' + fmt(q.opts[oi], 'full') + '</button>';
      }).join('') + '</div>';
    }
    h += '</section>';
    h += '<div class="dots test-dots" aria-label="الأسئلة">' + T.qs.map(function (x, i) {
      return '<button type="button" data-act="t-go" data-i="' + i + '" class="' + (i === T.i ? 'cur' : answered(x, T.ans[x.id]) ? 'seen' : '') + '" aria-label="السؤال ' + ar(i + 1) + '"></button>';
    }).join('') + '</div>';
    var last = T.i === T.qs.length - 1;
    h += '<div class="sbar test-sbar"><div class="nav2"><button class="btn ghost" type="button" data-act="t-step" data-d="-1"' + (T.i ? '' : ' disabled') + '>→ السابق</button>' +
      (last ? '<button class="btn done-btn" type="button" data-act="t-submit">سلّم الاختبار</button>' : '<button class="btn" type="button" data-act="t-step" data-d="1">التالي ←</button>') + '</div>' +
      (last ? '' : '<button class="link-btn" type="button" data-act="t-submit">سلّم الاختبار الآن</button>') + '</div>';
    view.innerHTML = h;
  }
  function submitAsk() {
    var T = S.test, left = T.qs.filter(function (x) { return !answered(x, T.ans[x.id]); }).length;
    sheet('<div class="ask"><h2>تسليم الاختبار</h2><p>' + (left ? 'بقي ' + (left === 1 ? 'سؤال واحد' : left === 2 ? 'سؤالان' : '<b>' + ar(left) + '</b> ' + (left <= 10 ? 'أسئلة' : 'سؤالًا')) + ' بلا إجابة.' : 'أجبت عن الأسئلة كلها.') + '</p><p class="muted">بعد التسليم لا يمكن تعديل إجاباتك.</p></div>' +
      '<div class="stack"><button class="btn done-btn wide" type="button" data-act="t-send">سلّم الآن</button><button class="btn ghost wide" type="button" data-act="close">ارجع إلى الأسئلة</button></div>');
  }
  function submitTest(auto) {
    var T = S.test; if (!T || T.sending) return;
    T.sending = true; clearTimeout(testSaveT);
    if (auto) sheet('<div class="ask"><h2>انتهى الوقت</h2><p class="muted">نسلّم إجاباتك الآن…</p></div>');
    else { var sb = $('[data-act="t-send"]'); if (sb) { sb.disabled = true; sb.classList.add('busy'); } }
    Api.call('test.submit', { n: T.n, answers: T.ans, used: Math.round(T.used) }).then(function (res) {
      var d = testDef(T.n), r = res.result; delete res.result;
      ME = res; ME._at = Date.now(); wrote = true; saveBoot(); ls(testKey(T.n), null); ls(testKey(T.n) + 'u', null);
      clearInterval(testTimer); S.test = null; document.body.classList.remove('in-test');
      sheet('<div class="ask win"><div class="fc-ring" aria-hidden="true">✓</div><h2>سلّمت الاختبار، بارك الله فيك</h2><p class="pts-big">' + ar(r.score) + ' <small>من ' + ar(d.points) + '</small></p><p class="muted">أجبت ' + ar(r.right) + ' من ' + ar(r.total) + ' إجابة صحيحة. ومجموع نقاطك الآن ' + ar(totalPoints()) + ' نقطة.</p></div>' +
        '<button class="btn wide" type="button" data-act="close">حسنًا</button>');
      location.hash = '#home';
    }).catch(function (err) {
      T.sending = false;
      if (auto) { closeSheet(); toast('تعذّر التسليم، تحقق من اتصالك. سنعيد المحاولة.'); setTimeout(function () { if (S.test) submitTest(true); }, 5000); }
      else { toast(err.message); var sb2 = $('[data-act="t-send"]'); if (sb2) { sb2.disabled = false; sb2.classList.remove('busy'); } }
    });
  }
  document.addEventListener('visibilitychange', function () { if (!S.test) return; if (document.hidden) { S.test.dirty = true; saveTest(); } else S.test.tick = Date.now(); });

  /* ---------- الإحصاءات ---------- */
  /* ---------- مراجعة الاختبار بعد إغلاقه (طلب أمين ٢٩ نوفمبر) ----------
     كل سؤال بإجابتك والإجابة الصحيحة، وزر يضيف ما أخطأت فيه إلى مراجعة اليوم */
  function testsDone() {
    return (D.tests || []).map(function (d) { return { def: d, st: testState(d.n) }; }).filter(function (x) { return x.st && x.st.state === 'done'; });
  }
  function reviewOpen(d) { return cday() > (d.close || d.date); }
  /* المدير يعاين المراجعة كما تظهر للطالب، ولو لم يختبر */
  function adminReviewCard() {
    if (!ME.admin) return '';
    var d = (D.tests || []).filter(function (t) { return reviewOpen(t); }).slice(-1)[0], st = d && testState(d.n);
    if (!d || (st && st.state === 'done')) return '';
    return '<section class="card test-card"><div class="tc-head"><span class="tc-ico" aria-hidden="true">🔎</span><div><b>راجع ' + esc(d.title) + '</b><small>معاينة للإدارة بإجابات نموذجية، لا تظهر للطلاب</small></div></div>' +
      '<p class="muted small">هكذا تظهر هذه البطاقة لمن اختبر: ينظر إجاباته والإجابات الصحيحة، ويضيف ما أخطأ فيه إلى مراجعته.</p><a class="btn wide" href="#treview-' + d.n + '">راجع أخطائي (معاينة)</a></section>';
  }
  function testReviewCard() {   // في الرئيسية: آخر اختبار أُغلق خلال أسبوع ولم تُضَف أخطاؤه بعد
    var x = testsDone().filter(function (x) { return reviewOpen(x.def) && today() <= addDays(x.def.close || x.def.date, 7) && !ls('trev' + x.def.n); }).slice(-1)[0];
    if (!x) return '';
    return '<section class="card test-card"><div class="tc-head"><span class="tc-ico" aria-hidden="true">🔎</span><div><b>راجع ' + esc(x.def.title) + '</b><small>درجتك ' + ar(x.st.score) + ' من ' + ar(x.def.points) + '</small></div></div>' +
      '<p class="muted small">انظر إجاباتك والإجابات الصحيحة، وأضف ما أخطأت فيه إلى مراجعتك.</p><a class="btn wide" href="#treview-' + x.def.n + '">راجع أخطائي</a></section>';
  }
  function testsStatsCard() {
    var list = testsDone(); if (!list.length) return '';
    return '<section class="card"><h2>اختباراتك</h2><ul class="sched">' + list.map(function (x) {
      return '<li><span class="t">' + esc(x.def.title) + '<small>' + ar(x.st.right) + ' من ' + ar(x.st.total) + ' إجابة صحيحة</small></span><span class="chip ok">' + ar(x.st.score) + ' من ' + ar(x.def.points) + '</span>' +
        (reviewOpen(x.def) ? '<a class="btn soft" href="#treview-' + x.def.n + '">راجعه</a>' : '<span class="muted small">مراجعته بعد إغلاقه</span>') + '</li>';
    }).join('') + '</ul></section>';
  }
  function renderTReview() {
    var n = S.trevN, d = testDef(n), R = S.trev && S.trev.n === n ? S.trev : null;
    if (!d) { location.hash = '#stats'; return; }
    if (!R) {
      view.innerHTML = '<section class="card"><p class="muted">جارٍ تحميل مراجعة الاختبار…</p></section>';
      var tst = testState(n);
      Api.call('test.review', { n: n, preview: !!(ME.admin && !(tst && tst.state === 'done')) }).then(function (res) { S.trev = res; S.trevOnly = true; if (S.trevN === n) render(); })
        .catch(function (err) { toast(err.message); location.hash = '#stats'; });
      return;
    }
    var wrong = R.questions.filter(function (q) { return !q.ok; }), list = S.trevOnly && wrong.length ? wrong : R.questions;
    var added = !R.preview && ls('trev' + n);
    var h = (R.preview ? '<p class="demo-flag">معاينة للإدارة: الإجابات هنا نموذجية، وزر الإضافة لا يغيّر مراجعتك.</p>' : '') + '<div class="hello"><h1>مراجعة ' + esc(d.title) + '</h1><p class="muted">درجتك ' + ar(R.score) + ' من ' + ar(R.points) + '، وأصبت ' + ar(R.right) + ' من ' + ar(R.total) + '.</p></div>';
    h += '<div class="seg" role="group" aria-label="عرض الأسئلة"><button type="button" data-act="trev-only" data-v="1" aria-pressed="' + !!S.trevOnly + '">أخطائي (' + ar(wrong.length) + ')</button><button type="button" data-act="trev-only" data-v="0" aria-pressed="' + !S.trevOnly + '">كل الأسئلة</button></div>';
    if (!wrong.length) h += '<section class="card"><p>أجبت عن الأسئلة كلها إجابة صحيحة، ما شاء الله.</p></section>';
    h += list.map(function (q) {
      var k = R.questions.indexOf(q) + 1, x = '<section class="card item-card trev-q ' + (q.ok ? 'is-ok' : 'is-bad') + '"><p class="small muted">السؤال ' + ar(k) + ' <span class="chip ' + (q.ok ? 'ok' : 'miss') + '">' + (q.ok ? 'صحيح' : 'خطأ') + '</span></p><p class="quiz-q">' + esc(q.q) + '</p>';
      if (q.intro) x += '<p class="muted small">' + esc(q.intro) + '</p>';
      var sh = q.show ? fmt(q.show, 'full').replace('⁣', '<span class="blank" aria-label="كلمة ناقصة"></span>') : '';
      if (sh) x += q.quran ? '<p class="quran">' + sh + '</p>' : '<div class="tx matn">' + sh + '</div>';
      if (q.kind === 'order') {
        x += '<p class="lbl">الترتيب الصحيح</p><ol class="ord-ans">' + q.a.map(function (pi) { return '<li><span class="' + (q.quran ? 'qopt' : '') + '">' + fmt(q.parts[pi], 'full') + '</span></li>'; }).join('') + '</ol>';
        if (!q.ok) x += '<p class="lbl">ترتيبك</p><ol class="ord-ans mine">' + ((q.mine || []).length ? q.mine.map(function (pi) { return '<li><span>' + fmt(q.parts[pi], 'full') + '</span></li>'; }).join('') : '<li class="ord-empty">لم تُجب</li>') + '</ol>';
      } else {
        x += '<div class="opts trev-opts">' + q.opts.map(function (o, i) {
          var c = i === q.a ? 'right' : i === q.mine ? 'wrong' : '';
          return '<div class="trev-opt ' + c + (q.quran ? ' qopt' : '') + '">' + (c === 'right' ? '<b aria-hidden="true">✓</b>' : c === 'wrong' ? '<b aria-hidden="true">✗</b>' : '') + fmt(o, 'full') + (c === 'wrong' ? '<small>إجابتك</small>' : c === 'right' && q.mine === i ? '<small>إجابتك</small>' : '') + '</div>';
        }).join('') + '</div>';
        if (q.mine == null) x += '<p class="muted small">لم تُجب عن هذا السؤال.</p>';
      }
      return x + '</section>';
    }).join('');
    var addable = trevItems(R).length;
    if (addable) h += '<div class="sbar go-bar"><button class="btn wide go-btn" type="button" data-act="trev-add"' + (added ? ' disabled' : '') + '>' + (added ? '✓ أُضيفت أخطاؤك إلى المراجعة' : 'أضف أخطائي إلى المراجعة (' + ar(addable) + ')') + '</button></div>';
    h += '<a class="btn ghost wide" href="#stats">رجوع إلى الإحصاءات</a>';
    view.innerHTML = h;
  }
  function trevItems(R) {   // عناصر الأسئلة الخاطئة، بلا تكرار، مما في المحتوى
    var seen = {};
    return R.questions.filter(function (q) { return !q.ok && q.item; }).map(function (q) { return q.item; })
      .filter(function (id) { if (seen[id] || !D.items.some(function (i) { return i.id === id; })) return false; seen[id] = 1; return true; });
  }
  function trevAdd() {
    if (S.trev.preview) { toast('هذه معاينة، فلم يُضف شيء إلى مراجعتك'); return; }
    var ids = trevItems(S.trev), t = today();
    ids.forEach(function (id) { var r = srs[id] || { lvl: 0 }; r.lvl = 0; r.lap = (r.lap || 0) + 1; r.due = t; r.last = t; r.t = 1; srs[id] = r; });
    saveSrs(); ls('trev' + S.trev.n, 1);
    toast('أُضيف ' + ar(ids.length) + ' ' + (ids.length === 1 ? 'عنصر' : ids.length === 2 ? 'عنصران' : ids.length <= 10 ? 'عناصر' : 'عنصرًا') + ' إلى مراجعة اليوم');
    render();
  }
  function renderStats() {
    if (S.trevN) return renderTReview();
    var comps = D.wards.map(function (w) { return done(w.n); }).filter(Boolean);
    var onTime = comps.filter(function (c) { return c.points === 10; }).length;
    var h = '<div class="hello"><h1>الإحصاءات</h1><p class="muted">سيرك ونقاطك.</p></div>';
    h += '<div class="stat-grid">' +
      '<div class="stat"><b>' + ar(totalPoints()) + '</b><span>مجموع نقاطك</span></div>' +
      '<div class="stat"><b>' + ar(ME.rank.me.pos) + '</b><span>موضعك في الترتيب</span></div>' +
      '<div class="stat"><b>' + ar(comps.length) + ' من ' + ar(D.wards.length) + '</b><span>الأوراد المنجزة</span></div>' +
      '<div class="stat"><b>' + ar(onTime) + '</b><span>بعشر نقاط</span></div>' +
      '<div class="stat"><b>' + ar(memorizedItems().length) + '</b><span>العناصر المحفوظة</span></div>' +
      '<div class="stat"><b>🔥 ' + ar(streak()) + '</b><span>أيام متتالية</span></div>' +
      '<div class="stat"><b>' + ar(Object.keys(counts).reduce(function (a, k) { return a + counts[k]; }, 0)) + '</b><span>مجموع التكرار</span></div>' +
      '<div class="stat"><b>' + ar(Object.keys(srs).filter(function (k) { return k[0] !== '@' && srs[k].lvl >= 3; }).length) + '</b><span>عناصر ثبتت (أسبوع فأكثر)</span></div></div>';
    h += testsStatsCard();
    h += '<section class="card"><h2>نقاط الأوراد</h2><ul class="sched">' + D.wards.filter(function (w) { return opened(w); }).map(function (w) {
      var d = done(w.n);
      return '<li><span class="d">' + dateTxt(w.date) + '</span><span class="t">' + wName(w) + (d ? '<small>تقييمك: ' + RATE[d.rating] + '</small>' : '') + '</span>' + statusChip(w) + '</li>';
    }).join('') + '</ul><p class="muted small">النقاط: الورد في يومه 10، والمتأخر 5، والاختبار الأسبوعي حتى 50.</p></section>';
    var tdone = ((ME && ME.tests) || []).filter(function (t) { return t.state === 'done'; });
    if (tdone.length) h += '<section class="card"><h2>الاختبارات</h2><ul class="sched">' + tdone.map(function (t) {
      var d = testDef(t.n) || { title: 'الاختبار ' + ar(t.n), points: 50, date: '' };
      return '<li><span class="d">' + (d.date ? dateTxt(d.date) : '') + '</span><span class="t">' + esc(d.title) + '<small>' + ar(t.right) + ' من ' + ar(t.total) + ' صوابًا</small></span><span class="chip ok">' + ar(t.score) + ' من ' + ar(d.points) + '</span></li>';
    }).join('') + '</ul></section>';
    h += renderRankCard();
    view.innerHTML = h;
  }

  /* ---------- التوجيه والأحداث ---------- */
  function setTab(tab) {
    S.tab = tab;
    document.querySelectorAll('.tabs a').forEach(function (a) { if (a.dataset.tab === tab) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  }
  /* تصحيحات المحتوى من لوحة الإدارة (ME.fx من الخادم): تُطبَّق على نسخة من العناصر الأصلية، فتظهر فورًا */
  function applyFx() {
    // مواعيد الاختبار من الخادم (تغيّرها الإدارة، ومعها الفتح الخاص للطالب)
    ((ME && ME.tests) || []).forEach(function (t) { var d = (D.tests || []).find(function (x) { return x.n === t.n; }); if (d && t.date) d.date = t.date; if (d && t.close) d.close = t.close; });
    var fx = ME && ME.fx; if (!D || !D.items || !fx || JSON.stringify(fx.items || {}) === applyFx.last) return;
    applyFx.last = JSON.stringify(fx.items || {});
    if (!D._base) D._base = D.items;
    D.items = D._base.map(function (it) { var f = fx.items[it.id]; if (!f) return it; var o = Object.assign({}, it); Object.keys(f).forEach(function (k) { o[k] = f[k]; }); return o; });
  }
  /* حدود صوت الورد المصحَّحة: يُشغَّل من تسجيل الباب بين البداية والنهاية */
  function audioFix(n) { var o = ME && ME.fx && ME.fx.audio && ME.fx.audio[String(n)], w = ward(n); return o && w && w.clip ? { src: 'audio/ch' + w.clip.ch + '.m4a', start: o.start, end: o.end } : null; }
  function render() {
    applyFx();
    S.revealed = {};
    if (S.tab === 'home') renderHome();
    else if (S.tab === 'session') renderSession();
    else if (S.tab === 'review') renderReview();
    else if (S.tab === 'test') { if (S.test && S.testN && S.test.n !== S.testN) { saveTest(); S.test = null; } if (S.test) renderTest(); else { var tt = testToday(); if (tt) loadTest(tt.def.n); else location.hash = '#home'; } }
    else renderStats();
  }
  function route() {
    var h = (location.hash || '#home').slice(1), m = h.match(/^session-(\d+)$/), trv = h.match(/^treview-(\d+)$/);
    S.trevN = trv ? +trv[1] : null;
    if (trv) h = 'stats';
    if (h !== 'test' && S.test) { S.test.dirty = true; saveTest(); }
    document.body.classList.toggle('in-test', h === 'test');
    if (h === 'test') setTab('test');
    else if (m) { if (S.w !== +m[1]) { S.w = +m[1]; S.idx = 0; S.span = 1; S.pg = 0; S.ready = false; } if (S.tab !== 'session') S.ready = false; setTab('session'); }
    else if (['home', 'session', 'review', 'stats'].indexOf(h) >= 0) { if (h === 'session' && S.tab !== 'session') { S.w = null; S.idx = 0; S.span = 1; S.pg = 0; S.ready = false; } setTab(h); }
    else setTab('home');
    if (S.tab !== 'session' && S.focus) stopFocus();
    if (S.tab !== 'review') { S.fc = null; S.quiz = null; }
    view.classList.remove('enter'); render(); void view.offsetWidth; view.classList.add('enter'); clearTimeout(route.t); route.t = setTimeout(function () { view.classList.remove('enter'); }, 700);
    window.scrollTo(0, 0);
    maybeHonor();
  }
  window.addEventListener('hashchange', route);

  function reveal(el) { var k = el.getAttribute('data-reveal'); S.revealed[k] = true; el.classList.remove('hide'); el.removeAttribute('role'); el.removeAttribute('aria-label'); }
  document.addEventListener('click', function (e) {
    var r = e.target.closest('[data-reveal].hide'); if (r) { reveal(r); return; }
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var a = b.dataset.act, items = S.w ? wardItems(S.w) : [];
    if (a === 'close') { closeSheet(); if (b.tagName === 'A') return; }
    else if (a === 'level') { S.level = b.dataset.level; savePrefs(); render(); }
    else if (a === 'mode') { S.mode = b.dataset.mode; S.sview = 'text'; savePrefs(); closeSheet(); render(); }
    else if (a === 'next' || a === 'prev') step(a === 'next' ? 1 : -1);
    else if (a === 'goto') { var gi = +b.dataset.i; S.dir = gi > S.idx ? 'next' : 'prev'; S.idx = gi; S.span = 1; render(); S.dir = null; }
    else if (a === 'span') { S.span = Math.max(1, Math.min(3, S.span + (+b.dataset.d))); render(); }
    else if (a === 'sview') { S.sview = b.dataset.v; savePrefs(); render(); }
    else if (a === 'pg') { var bx = $('#pages'), cur = bx && bx.querySelector('[data-p="' + ((S.pg || 16) + (+b.dataset.d)) + '"]'); if (cur) cur.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); }
    else if (a === 'zoom') zoomPage(+b.dataset.p);
    else if (a === 'count') {
      items.slice(S.idx, S.idx + S.span).forEach(function (x) { counts[x.id] = (counts[x.id] || 0) + 1; });
      var id = items[S.idx].id; ls('cnt', counts);
      if (targets[id] && counts[id] === targets[id]) toast('بلغت هدفك في التكرار');
      var tb = $('.sbar .tap b'); if (tb) { tb.innerHTML = ar(counts[id]) + (targets[id] ? '<small> من ' + ar(targets[id]) + '</small>' : ''); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
    }
    else if (a === 'setup') { if (S.focus) stopFocus(); S.ready = false; S.forceSetup = true; render(); window.scrollTo(0, 0); }
    else if (a === 'auto-audio') { S.autoAudio = b.dataset.v === '1'; savePrefs(); render(); }
    else if (a === 'setup-go') { var first = !S.forceSetup; S.forceSetup = false; S.prefSet = true; savePrefs(); S.ready = true; if (first) autoWardAudio(S.w); if (S.focusPick && S.mode === 'item' && S.sview !== 'page') startFocus(S.focusPick); else render(); window.scrollTo(0, 0); }
    else if (a === 'focus-pick') { S.focusPick = +b.dataset.m; savePrefs(); render(); }
    else if (a === 'tgt-all') { var tv = +b.dataset.v; items.forEach(function (x) { if (tv) targets[x.id] = tv; else delete targets[x.id]; }); ls('tgt', targets); render(); }
    else if (a === 'rec') playRec(ward(S.w).ch, b.dataset.watch === '1', b.dataset.w ? +b.dataset.w : 0);
    else if (a === 'pl-play') { if (PL.a.paused) PL.a.play().catch(plFail); else PL.a.pause(); }
    else if (a === 'pl-back') PL.a.currentTime = Math.max(0, PL.a.currentTime - 10);
    else if (a === 'pl-view') { PL.watch = !PL.watch; plPaint(); if (!PL.watch) PL.a.play().catch(function () {}); }
    else if (a === 'pl-close') plClose();
    else if (a === 'done') doneFlow(+b.dataset.n);
    else if (a === 'done-yes') rateSheet(+b.dataset.n, false);
    else if (a === 'focus') {
      sheet('<h2>جلسة تركيز</h2><p class="muted">يختفي كل شيء إلا العنصر الذي تحفظه حتى ينتهي الوقت.</p><div class="seg" role="group" aria-label="المدة">' + [15, 25, 40].map(function (m) { return '<button type="button" data-act="focus-go" data-m="' + m + '" aria-pressed="' + (m === 25) + '">' + ar(m) + ' دقيقة</button>'; }).join('') + '</div><button class="btn ghost" type="button" data-act="close">إلغاء</button>');
    }
    else if (a === 'focus-go') startFocus(+b.dataset.m);
    else if (a === 'focus-stop') stopFocus();
    else if (a === 'rate') {
      var n = +b.dataset.n, wasDone = !!done(n), rating = b.dataset.r;
      document.querySelectorAll('.rates button').forEach(function (x) { x.disabled = true; }); b.classList.add('busy');
      Api.call('complete', { w: n, rating: rating }).then(function (res) {
        ME = res; wrote = true; saveBoot(); if (!wasDone) { srsInit(n, rating); markDay(); }
        if (S.focus) stopFocus();
        render(); doneSuccess(n, wasDone);
      }).catch(function (err) { document.querySelectorAll('.rates button').forEach(function (x) { x.disabled = false; }); b.classList.remove('busy'); toast(err.message); });
    }
    else if (a === 'honor-ok') {
      var hk = ME.honor && ME.honor.key;
      ME.honor = null; saveBoot(); closeSheet();
      if (hk) Api.call('honor.seen', { key: hk }).catch(function () {});
      toast('بارك الله فيك، وزادك من فضله');
      render();
    }
    else if (a === 'logout') {
      try { localStorage.removeItem('hm.token'); localStorage.removeItem('hm.boot'); } catch (e) {}
      location.hash = '#home'; location.reload();
    }
    else if (a === 'app-add') { closeSheet(); appAdd(); }
    else if (a === 'app-off') { ls('appOff', 1); toast('تجد الزر دائمًا في «تعديل بياناتي»'); render(); }
    else if (a === 'profile') profileSheet();
    else if (a === 'trev-only') { S.trevOnly = b.dataset.v === '1'; render(); }
    else if (a === 'trev-add') trevAdd();
    else if (a === 'pf-track' || a === 'pf-gender') pfPick(b);
    else if (a === 'pf-save') {
      var pf = { name: ($('#pfName').value || '').trim(), track: pfVal('pf-track'), gender: pfVal('pf-gender') };
      if (pf.gender !== ME.student.gender && !b.dataset.sure) {
        b.dataset.sure = '1'; b.textContent = 'تأكيد: غيّر الجنس واحفظ';
        $('#pfNote').textContent = 'ستنتقل إلى ترتيب ' + (pf.gender === 'أنثى' ? 'الطالبات' : 'الطلاب') + '، ولا يتغير الجنس بعد ذلك. اضغط التأكيد إن كنت متأكدًا.';
        $('#pfNote').classList.add('warn'); return;
      }
      b.disabled = true; b.classList.add('busy');
      Api.call('profile', pf).then(function (res) {
        ME = res; wrote = true; saveBoot(); closeSheet(); render(); toast('حُفظت بياناتك');
      }).catch(function (err) { b.disabled = false; b.classList.remove('busy'); toast(err.message); });
    }
    else if (a === 'rank') {
      S.rankTrack = b.dataset.track;
      Api.call('rank', { track: S.rankTrack }).then(function (res) { ME.rank = res.rank; var card = $('#rankCard'); if (card) card.outerHTML = renderRankCard(); }).catch(function (err) { toast(err.message); });
    }
    else if (a === 'fc-start') {
      if (b.dataset.deck === 'pick') {
        sheet('<h2>ماذا تراجع؟</h2><div class="stack">' + D.wards.filter(function (x) { return opened(x) && wardItems(x.n).length; }).map(function (x) {
          return '<button class="btn soft wide" type="button" data-act="fc-start" data-deck="ward" data-n="' + x.n + '">' + wName(x) + (done(x.n) ? ' ✓' : '') + '</button>';
        }).join('') + '</div><button class="btn ghost" type="button" data-act="close">إلغاء</button>');
      } else { closeSheet(); startCards(b.dataset.deck, +b.dataset.n || S.w || 0); }
    }
    else if (a === 'fc-flip') flipCard(true);
    else if (a === 'fc-hint') showHint();
    else if (a === 'fc-grade') gradeAndNext(+b.dataset.g);
    else if (a === 'fc-weak') { var wk = S.fc.weak; S.fc = { list: wk.map(function (c) { return { key: c.key, it: c.it, kind: c.kind, rep: 0 }; }), i: 0, flipped: false, title: 'ما تعثّرت فيه', tally: [0, 0, 0], weak: [] }; render(); window.scrollTo(0, 0); }
    else if (a === 'fc-end') { S.fc = null; clearInterval(fcClock); render(); }
    else if (a === 'test-intro') testIntro(+b.dataset.n);
    else if (a === 'test-resume') { S.testN = +b.dataset.n; if (location.hash === '#test') render(); else location.hash = '#test'; }
    else if (a === 'test-retry') { S.testN = +b.dataset.n; loadTest(S.testN); }
    else if (a === 'test-go') { closeSheet(); if (location.hash === '#test') render(); else location.hash = '#test'; }
    else if (a === 't-pick') { var tq = S.test.qs[S.test.i]; setAns(tq.id, +b.dataset.o); renderTest(); }
    else if (a === 'ord-add' || a === 'ord-del' || a === 'ord-reset') {
      var oq = S.test.qs[S.test.i], seq = (S.test.ans[oq.id] || []).slice();
      if (a === 'ord-add') seq.push(+b.dataset.p); else if (a === 'ord-del') seq.splice(+b.dataset.k, 1); else seq = [];
      setAns(oq.id, seq); renderTest();
    }
    else if (a === 't-step') { S.test.i = Math.max(0, Math.min(S.test.qs.length - 1, S.test.i + (+b.dataset.d))); renderTest(); window.scrollTo(0, 0); }
    else if (a === 't-go') { S.test.i = +b.dataset.i; renderTest(); window.scrollTo(0, 0); }
    else if (a === 't-submit') submitAsk();
    else if (a === 't-send') submitTest(false);
    else if (a === 'quiz-start') { S.quiz = { n: 0, right: 0, cur: makeQuestion() }; render(); }
    else if (a === 'pick') { var Q = S.quiz.cur; Q.picked = +b.dataset.i; Q.answered = true; quizResult(Q.opts[Q.picked] === Q.right); render(); }
    else if (a === 'quiz-show') { S.quiz.cur.answered = true; render(); }
    else if (a === 'self') { S.quiz.cur.self = b.dataset.ok === '1'; quizResult(S.quiz.cur.self); render(); }
    else if (a === 'quiz-next') { S.quiz.cur = makeQuestion(); render(); }
    else if (a === 'quiz-end') { toast('صواب ' + ar(S.quiz.right) + ' من ' + ar(S.quiz.n)); S.quiz = null; render(); }
  });
  document.addEventListener('keydown', function (e) {
    if (S.fc && S.tab === 'review' && $('#fc')) {         // لوحة المفاتيح: المسافة تقلب، و١ ٢ ٣ تقيّم
      if (S.fc.flipped && /^[123]$/.test(e.key) && !(e.key === '3' && S.fc.hinted)) { gradeAndNext(+e.key - 1); return; }
      if (e.key === ' ' && !/^(BUTTON|INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); flipCard(); return; }
    }
    var r = e.target.closest && e.target.closest('[data-reveal].hide');
    if (r && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); reveal(r); }
  });
  document.addEventListener('change', function (e) {
    if (e.target.id === 'tgt' && S.w) {
      var id = wardItems(S.w)[S.idx].id, v = parseInt(String(e.target.value).replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); }), 10);
      if (v > 0) targets[id] = v; else delete targets[id];
      ls('tgt', targets); toast(v > 0 ? 'هدفك ' + ar(v) + ' تكرارات' : 'أُلغي الهدف'); render();
    }
  });

  /* ---------- التسجيل الصوتي للكتاب ----------
     الاستماع: ملف الصوت على موقعنا (درايف يمنع تشغيل ملفاته داخل المواقع)، ويبقى يعمل أثناء الحفظ.
     المشاهدة: مشغّل درايف نفسه داخل الصفحة. */
  var PL = { ch: 0, watch: false, a: null, drag: false, key: '', wn: 0 };
  function mmss(x) { x = Math.max(0, Math.floor(x || 0)); return Math.floor(x / 60) + ':' + String(x % 60).padStart(2, '0'); }
  function hasRec(c) { return !!(c && c.video && (c.video.audio || c.video.embed)); }
  function plBuild() {
    var box = $('#player');
    box.innerHTML = '<div class="pl-video"></div>' +
      '<div class="pl-bar"><button type="button" class="pl-main" data-act="pl-play" aria-label="تشغيل">▶</button>' +
      '<div class="pl-info"><b id="plTitle"></b><div class="pl-seek"><input type="range" id="plSeek" min="0" max="1000" value="0" aria-label="موضع التشغيل"><span class="pl-time" id="plTime"></span></div><a class="pl-err" id="plErr" target="_blank" rel="noopener" hidden>تعذّر التشغيل. افتحه في درايف</a></div>' +
      '<button type="button" class="pl-btn" data-act="pl-back" aria-label="ارجع عشر ثوانٍ">↺ 10</button>' +
      '<button type="button" class="pl-btn" data-act="pl-view" id="plView"></button>' +
      '<button type="button" class="pl-btn pl-x" data-act="pl-close" aria-label="إيقاف التسجيل وإغلاقه">✕</button></div>' +
      '<audio preload="none"></audio>';
    var v = PL.a = box.querySelector('audio'), sk = $('#plSeek');
    function tick() {
      var d = v.duration || 0;
      if (!PL.drag) sk.value = d ? Math.round(1000 * v.currentTime / d) : 0;
      $('#plTime').innerHTML = '<span dir="ltr">' + mmss(v.currentTime) + '</span>' + (d ? ' من <span dir="ltr">' + mmss(d) + '</span>' : '');
    }
    v.addEventListener('timeupdate', function () { var r = PL.range; if (r && v.currentTime >= r.end) { v.currentTime = r.start; if (!PL.wn) v.pause(); } tick(); });
    v.addEventListener('loadedmetadata', function () { var r = PL.range; if (r && (v.currentTime < r.start || v.currentTime > r.end)) v.currentTime = r.start; tick(); });
    v.addEventListener('play', plPaint); v.addEventListener('pause', plPaint); v.addEventListener('ended', plPaint);
    v.addEventListener('waiting', function () { box.classList.add('loading'); }); v.addEventListener('playing', function () { box.classList.remove('loading'); $('#plErr').hidden = true; });
    v.addEventListener('error', plFail);
    sk.addEventListener('input', function () { PL.drag = true; var d = v.duration || 0; if (d) $('#plTime').innerHTML = '<span dir="ltr">' + mmss(d * sk.value / 1000) + '</span> من <span dir="ltr">' + mmss(d) + '</span>'; });
    sk.addEventListener('change', function () { PL.drag = false; if (v.duration) v.currentTime = v.duration * sk.value / 1000; });
    if ('mediaSession' in navigator) {
      try {
        navigator.mediaSession.setActionHandler('play', function () { v.play(); });
        navigator.mediaSession.setActionHandler('pause', function () { v.pause(); });
        navigator.mediaSession.setActionHandler('seekbackward', function () { v.currentTime = Math.max(0, v.currentTime - 10); });
        navigator.mediaSession.setActionHandler('seekforward', function () { v.currentTime = Math.min(v.duration || 0, v.currentTime + 10); });
      } catch (e) {}
    }
  }
  function plFail() { var c = chapter(PL.ch); $('#player').classList.remove('loading'); var e = $('#plErr'); if (e && c && c.video) { e.href = c.video.view; e.hidden = false; } }
  function plPaint() {
    var box = $('#player'), v = PL.a, c = chapter(PL.ch); if (!v || !c) return;
    var canListen = !!c.video.audio;
    if (!canListen) PL.watch = true;
    box.classList.toggle('watch', PL.watch);
    var fr = box.querySelector('.pl-video');
    if (PL.watch) { if (!fr.firstChild) { v.pause(); fr.innerHTML = '<iframe src="' + esc(c.video.embed) + '" allow="autoplay; fullscreen" allowfullscreen title="مقطع ' + esc(c.title) + '"></iframe>'; } }
    else if (fr.firstChild) fr.innerHTML = '';
    var pb = box.querySelector('.pl-main'), on = !v.paused && !v.ended;
    pb.textContent = on ? '❚❚' : '▶'; pb.setAttribute('aria-label', on ? 'إيقاف مؤقت' : 'تشغيل');
    var vb = $('#plView'); vb.textContent = PL.watch ? '🎧 صوت فقط' : '▶ شاهد'; vb.hidden = !canListen;
    $('#plTitle').textContent = PL.watch ? 'مقطع ' + c.title : PL.wn ? 'صوت: ' + wName(ward(PL.wn)) + ' 🔁' : 'التسجيل الصوتي: ' + c.title;
  }
  /* wn: رقم الورد لتشغيل صوته وحده مكرّرًا (من الجدول الجديد)، أو ٠ لتسجيل الباب كاملًا */
  function playRec(chN, watch, wn) {
    var c = chapter(chN), wa = wn && ward(wn) && ward(wn).audio; if (!hasRec(c) && !wa) return;
    if (!PL.a) plBuild();
    var box = $('#player'), v = PL.a, key = wa ? 'w' + wn : 'c' + chN;
    var af = wa ? audioFix(wn) : null;   // حدود مصحَّحة من الإدارة
    if (af) key += ':' + af.start + '-' + af.end;
    if (PL.key !== key) { PL.key = key; PL.ch = chN; PL.wn = wa ? wn : 0; PL.range = af; box.querySelector('.pl-video').innerHTML = ''; v.pause(); var src = af ? af.src : wa || (c.video && c.video.audio); if (src) v.src = src; else v.removeAttribute('src'); if (af) v.currentTime = af.start; $('#plErr').hidden = true; }
    v.loop = !!PL.wn && !af;   // مع الحدود المصحَّحة يتكرر بإرجاعه إلى البداية (timeupdate)
    PL.watch = watch; box.hidden = false; plPaint();
    if (!PL.watch) { box.classList.add('loading'); v.play().catch(function () { box.classList.remove('loading'); }); }
    try { if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: 'التسجيل الصوتي: ' + c.title, artist: 'حفظ المنهاج', artwork: [{ src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' }] }); } catch (e) {}
  }
  function plClose() { var v = PL.a; if (v) { v.pause(); v.removeAttribute('src'); v.load(); } $('#player .pl-video').innerHTML = ''; PL.ch = 0; PL.key = ''; PL.wn = 0; PL.range = null; $('#player').hidden = true; }

  /* ---------- البدء ---------- */
  function gate(msg) {
    var bot = (window.HM_CONFIG || {}).bot;
    view.innerHTML = '<div class="gate"><h1>حفظ المنهاج</h1><p>' + msg + '</p>' + (bot ? '<a class="btn" href="https://t.me/' + esc(bot) + '">افتح البوت</a>' : '') + '</div>';
    document.querySelector('.tabs').hidden = true;
  }
  /* سرعة الفتح: آخر بيانات الطالب محفوظة في جهازه فتظهر الصفحة فورًا، ثم تُحدَّث من الخادم في الخلفية */
  var wrote = false;   // إن سجّل الطالب إنجازًا قبل وصول التحديث فلا نكتب فوقه بيانات أقدم
  function who() {
    if (Api.demo) return 'demo';
    try { var u = Telegram.WebApp.initDataUnsafe.user; if (u && u.id) return 'tg' + u.id; } catch (e) {}
    var a = Api.Auth.get(); return a && a.token ? 'tk' + String(a.token).split('.')[0] : '';
  }
  /* جهاز يدخله أكثر من طالب: بيانات الأول لا تبقى ولا تُرفع إلى حساب الثاني (sid رقم الطالب من الخادم) */
  function mineOnly(sid) {
    if (Api.demo || !sid) return;
    var prev = ls('owner');
    if (prev && prev !== sid) { srs = {}; counts = {}; targets = {}; ['srs', 'cnt', 'tgt'].forEach(function (k) { try { localStorage.removeItem('hm.' + k); } catch (e) {} }); }
    if (prev !== sid) ls('owner', sid);
  }
  function deviceDay() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function saveBoot() { try { ls('boot', { who: who(), me: ME }); } catch (e) {} }
  function start() {
    Api.Auth.init();
    try { if (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData) { Telegram.WebApp.ready(); Telegram.WebApp.expand(); } } catch (e) {}
    if (!Api.Auth.has()) return gate('ادخل إلى المنصة من بوت المسابقة في تيليجرام، فهو يعطيك رابطك الشخصي.');
    var id = who(), cb = Api.demo ? null : ls('boot'), cd = ls('content');
    var quick = !!(cb && cd && id && cb.who === id && cb.me && cb.me.today === (Api.demo ? '' : deviceDay()));
    if (quick) { D = cd; window.HM_DATA = D; ME = cb.me; route(); }
    else view.innerHTML = '<p class="muted" style="text-align:center;padding-top:20vh">جارٍ التحميل…</p>';
    var pc = fetch('content.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (data) { window.HM_DATA = data; return data; });
    var pb = Api.demo ? pc.then(function () { return Api.call('boot'); }) : Api.call('boot');   // المحتوى والبيانات معًا لا واحدًا بعد واحد
    Promise.all([pc, pb]).then(function (res) {
      D = res[0]; ls('content', D); mineOnly(res[1].sid);
      if (!wrote) { ME = res[1]; ME._at = Date.now(); saveBoot(); maybeHonor(); appCheck(); }
      if (ME.srs && !Object.keys(srs).length) { srs = ME.srs; ls('srs', srs); }
      if (!quick) route();
      else if (S.tab === 'home' || S.tab === 'stats' || (S.tab === 'session' && !S.ready) || (S.tab === 'test' && !S.test)) render();
    }).catch(function (err) {
      if (err && err.code === 'auth') { ls('boot', null); gate(esc(err.message || 'افتح المنصة من البوت.')); }
      else if (!quick) gate('تعذّر التحميل. تحقق من اتصالك ثم أعد فتح الصفحة.');
      else toast('تعذّر تحديث بياناتك الآن. تحقق من اتصالك.');
    });
  }
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});
  start();
})();
