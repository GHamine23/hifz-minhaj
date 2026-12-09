/* لوحة الإدارة: متابعة المنجزين، والنِّسَب، والرسائل إلى فئات الطلاب. للمديرين فقط (يتحقق الخادم). */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $('#view'), AR = '٠١٢٣٤٥٦٧٨٩';
  function ar(n) { return String(n).replace(/[٠-٩]/g, function (d) { return AR.indexOf(d); }); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function dObj(iso) { return new Date(iso + 'T12:00:00Z'); }
  function dateTxt(iso) { var d = dObj(iso); return DAYS[d.getUTCDay()] + ' ' + ar(d.getUTCDate()) + ' ' + MONTHS[d.getUTCMonth()]; }
  function addDays(iso, n) { var d = dObj(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function shortDate(iso) { var d = dObj(iso); return ar(d.getUTCDate()) + ' ' + MONTHS[d.getUTCMonth()]; }
  var RATE = { excellent: 'ممتاز', good: 'جيد', weak: 'يحتاج مراجعة' };
  var TRACKS = ['إثمار ١', 'إثمار ٢', 'إثمار ٣'];

  /* الوضع الداكن */
  var root = document.documentElement, themeBtn = $('#themeBtn');
  function isDark() { var t = root.getAttribute('data-theme'); return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches; }
  function themeLabel() { themeBtn.textContent = isDark() ? 'الوضع الفاتح' : 'الوضع الداكن'; }
  themeBtn.addEventListener('click', function () { var n = isDark() ? 'light' : 'dark'; root.setAttribute('data-theme', n); try { localStorage.setItem('hm.theme', n); } catch (e) {} themeLabel(); });
  themeLabel();

  var toastT;
  function toast(msg) { var t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 2800); }
  function sheet(html) { $('#sheetBody').innerHTML = html; $('#sheet').hidden = false; var c = $('.sheet-card'); c.setAttribute('tabindex', '-1'); c.focus({ preventScroll: true }); }
  function closeSheet() { $('#sheet').hidden = true; $('#sheetBody').innerHTML = ''; }
  $('#sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') closeSheet(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  var A = null;   // بيانات الإدارة من الخادم
  var S = { tab: 'today', ward: null, track: '', gender: '', q: '', seg: 'not_today', mtrack: '', mgender: '', text: '' };

  /* ---------- حساب الحالات (مطابق لقواعد الخادم) ---------- */
  function wardsBefore(st) { return A.wards.filter(function (w) { return Rules.end(w) < st.today; }); }
  function wardToday(st) { return A.wards.filter(function (w) { return Rules.on(w, st.today); })[0]; }
  function comp(st, n) { return st.comp && st.comp[n]; }
  function missedOf(st) { return wardsBefore(st).filter(function (w) { return !comp(st, w.n); }); }
  function doneCount(st) { return Object.keys(st.comp || {}).length; }
  var SEGS = {
    all: ['الكل', 'كل المسجّلين', function () { return true; }],
    not_today: ['لم ينجز اليوم', 'عليه ورد اليوم ولم يسجّله بعد', function (st) { var w = wardToday(st); return !!w && !comp(st, w.n); }],
    laggards: ['المقصّرون', 'فاته ورد أو أكثر لم ينجزه حتى الآن', function (st) { return missedOf(st).length > 0; }],
    distinguished: ['المتميزون', 'أنجز كل أوراده في أيامها', function (st) { var b = wardsBefore(st); return b.length > 0 && b.every(function (w) { var c = comp(st, w.n); return c && c.p === 10; }); }],
    inactive: ['غائبون', 'لم يفتح المنصة منذ ثلاثة أيام أو أكثر', function (st) { return !st.seen || String(st.seen).slice(0, 10) <= addDays(st.today, -3); }],
    no_test: ['لم يدخل الاختبار', 'الاختبار مفتوح ولم يبدأه', function (st) { var t = (A.tests || []).filter(function (x) { return st.today >= x.date && st.today <= (x.close || x.date); })[0]; return !!t && !(st.att || {})[t.n]; }]
  };
  function recipients() {
    return A.students.filter(function (st) {
      return !st.blocked && SEGS[S.seg][2](st) && (!S.mtrack || st.track === S.mtrack) && (!S.mgender || st.gender === S.mgender);
    });
  }
  function filtered(list) {
    return list.filter(function (st) { return (!S.track || st.track === S.track) && (!S.gender || st.gender === S.gender); });
  }
  function chips(name, cur, opts) {
    return '<div class="seg" role="group">' + opts.map(function (o) {
      return '<button type="button" data-act="f" data-k="' + name + '" data-v="' + o[0] + '" aria-pressed="' + (cur === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function filterBar(tk, gk) {
    return '<div class="filters">' + chips(tk, S[tk], [['', 'كل المسارات']].concat(TRACKS.map(function (t) { return [t, ar(t)]; }))) +
      chips(gk, S[gk], [['', 'الكل'], ['ذكر', 'الطلاب'], ['أنثى', 'الطالبات']]) + '</div>';
  }
  function pct(a, b) { return b ? Math.round(100 * a / b) : 0; }

  /* ---------- اليوم ---------- */
  function openedWards() { return A.wards.filter(function (w) { return w.date <= A.today; }); }
  function renderToday() {
    var ow = openedWards(), w = S.ward ? A.wards.filter(function (x) { return x.n === S.ward; })[0] : (ow.filter(function (x) { return Rules.on(x, A.today); })[0] || ow[ow.length - 1]);
    var gifts = A.students.filter(function (st) { return st.honor; }).length;
    var h = '<div class="hello"><h1>' + dateTxt(A.today) + '</h1><p class="muted">' + ar(A.students.length) + ' مسجّلًا في المسابقة' + (gifts ? '، ومنهم <b>' + ar(gifts) + '</b> أتموا الأوراد الستة في وقتها ونالوا هدية التكريم.' : '.') + '</p></div>';
    if (!w) return view.innerHTML = h + '<section class="card"><p>لم يُفتح أي ورد بعد.</p></section>';
    S.ward = w.n;
    h += '<div class="wchips" role="group" aria-label="اختر الورد">' + ow.slice().reverse().map(function (x) {
      return '<button type="button" data-act="ward" data-n="' + x.n + '" aria-pressed="' + (x.n === w.n) + '"><b>الورد ' + ar(x.n) + '</b><span>' + shortDate(x.date) + '</span></button>';
    }).join('') + '</div>';
    h += filterBar('track', 'gender');
    var list = filtered(A.students), yes = list.filter(function (st) { return comp(st, w.n); }), no = list.filter(function (st) { return !comp(st, w.n); });
    var p = pct(yes.length, list.length);
    h += '<section class="card kpi"><div class="ring" style="--p:' + p + '"><b>' + ar(p) + '٪</b></div><div class="kpi-txt"><span class="muted small">الورد ' + ar(w.n) + '، ' + dateTxt(w.date) + '</span>' +
      '<p><b class="ok-t">' + ar(yes.length) + '</b> أنجز، و<b class="miss-t">' + ar(no.length) + '</b> لم ينجز</p>' +
      '<span class="muted small">' + ar(yes.filter(function (st) { return comp(st, w.n).p === 10; }).length) + ' في يومه، و' + ar(yes.filter(function (st) { return comp(st, w.n).p !== 10; }).length) + ' متأخرًا</span></div></section>';
    h += '<div class="two">' + listCard('أنجز', 'ok', yes, function (st) { var c = comp(st, w.n); return (c.p === 10 ? 'في يومه' : 'متأخر') + '، ' + (RATE[c.r] || ''); }) +
      listCard('لم ينجز', 'miss', no, function (st) { var m = missedOf(st).length; return m ? 'فاته ' + ar(m) + (m === 1 ? ' ورد' : ' أوراد') : 'لا فائت'; }) + '</div>';
    view.innerHTML = h;
  }
  function listCard(title, cls, list, sub) {
    return '<section class="card plist"><h2 class="' + cls + '-t">' + title + ' <span class="cnt">' + ar(list.length) + '</span></h2>' +
      (list.length ? '<ul>' + list.map(function (st) {
        return '<li><button type="button" data-act="student" data-id="' + esc(st.id) + '"><span class="nm">' + esc(st.name) + '</span><span class="mt">' + esc(ar(st.track)) + '، ' + (st.gender === 'أنثى' ? 'طالبة' : 'طالب') + '</span><span class="sb">' + sub(st) + '</span></button></li>';
      }).join('') + '</ul>' : '<p class="muted small">لا أحد.</p>') + '</section>';
  }

  /* ---------- الطلاب ---------- */
  function renderStudents() {
    var h = '<div class="hello"><h1>الطلاب</h1><p class="muted">اضغط أي طالب لترى أوراده كلها.</p></div>';
    h += '<input class="search" type="search" id="q" placeholder="ابحث بالاسم" value="' + esc(S.q) + '" aria-label="ابحث بالاسم">';
    h += filterBar('track', 'gender');
    var list = filtered(A.students).filter(function (st) { return !S.q || String(st.name).indexOf(S.q) >= 0; })
      .sort(function (a, b) { return b.points - a.points || String(a.name).localeCompare(String(b.name), 'ar'); });
    h += '<p class="muted small">' + ar(list.length) + ' طالبًا</p><section class="card slist"><ul>' + list.map(function (st, i) {
      var m = missedOf(st).length;
      return '<li><button type="button" data-act="student" data-id="' + esc(st.id) + '"><span class="pos">' + ar(i + 1) + '</span><span class="nm">' + esc(st.name) + '<small>' + esc(ar(st.track)) + '، ' + (st.gender === 'أنثى' ? 'طالبة' : 'طالب') + (st.seen ? '، آخر دخول ' + shortDate(String(st.seen).slice(0, 10)) : '') + '</small></span>' +
        '<span class="pts">' + ar(st.points) + '<small>نقطة</small></span>' + (st.honor ? '<span class="chip gift">🎁 +' + ar(st.bonus) + '</span>' : '') + (m ? '<span class="chip miss">فاته ' + ar(m) + '</span>' : '<span class="chip ok">منتظم</span>') + '</button></li>';
    }).join('') + '</ul></section>';
    view.innerHTML = h;
    var q = $('#q'); if (q && S.qFocus) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  function studentSheet(id) {
    var st = A.students.filter(function (x) { return String(x.id) === String(id); })[0]; if (!st) return;
    var rows = A.wards.filter(function (w) { return w.date <= st.today; }).map(function (w) {
      var c = comp(st, w.n), stt = c ? (c.p === 10 ? '<span class="chip ok">تم، 10</span>' : '<span class="chip late">متأخر ' + ar(c.p) + '</span>') : (Rules.on(w, st.today) ? '<span class="chip today">اليوم</span>' : '<span class="chip miss">فاته</span>');
      return '<li><span class="d">' + shortDate(w.date) + '</span><span class="t">الورد ' + ar(w.n) + (c ? '<small>' + (RATE[c.r] || '') + '، سجّله ' + shortDate(String(c.d).slice(0, 10)) + '</small>' : '') + '</span>' + stt + '</li>';
    }).join('') + Object.keys(st.tests || {}).map(function (n) {
      return '<li><span class="d">اختبار</span><span class="t">الاختبار ' + ar(n) + '</span><span class="chip ok">' + ar(st.tests[n]) + ' نقطة</span></li>';
    }).join('');
    sheet('<h2>' + esc(st.name) + '</h2><p class="muted">' + esc(ar(st.track)) + '، ' + (st.gender === 'أنثى' ? 'طالبة' : 'طالب') + '، ' + ar(st.points) + ' نقطة' + (st.honor ? ' (منها ' + ar(st.bonus) + ' هدية التكريم 🎁)' : '') + (st.seen ? '، آخر دخول ' + shortDate(String(st.seen).slice(0, 10)) : '') + '</p><ul class="sched">' + rows + '</ul><button class="btn ghost" type="button" data-act="close">إغلاق</button>');
  }

  /* ---------- النِّسَب ---------- */
  function bar(label, a, b, sub) {
    var p = pct(a, b);
    return '<div class="hbar"><div class="hb-l"><span>' + label + '</span><b>' + ar(p) + '٪</b></div><div class="hb-t"><i style="width:' + p + '%"></i></div><span class="muted small">' + (sub || (ar(a) + ' من ' + ar(b))) + '</span></div>';
  }
  function renderRates() {
    var ow = openedWards(), h = '<div class="hello"><h1>النِّسَب</h1><p class="muted">نسبة إنجاز الأوراد التي فُتحت حتى اليوم.</p></div>';
    h += filterBar('track', 'gender');
    var list = filtered(A.students);
    var slots = 0, got = 0, ontime = 0;
    list.forEach(function (st) { wardsBefore(st).concat(wardToday(st) ? [wardToday(st)] : []).forEach(function (w) { slots++; var c = comp(st, w.n); if (c) { got++; if (c.p === 10) ontime++; } }); });
    h += '<div class="stat-grid"><div class="stat"><b>' + ar(pct(got, slots)) + '٪</b><span>نسبة الإنجاز العامة</span></div><div class="stat"><b>' + ar(pct(ontime, got)) + '٪</b><span>من المنجَز كان في يومه</span></div>' +
      '<div class="stat"><b>' + ar(list.filter(SEGS.laggards[2]).length) + '</b><span>مقصّرون</span></div><div class="stat"><b>' + ar(list.filter(SEGS.distinguished[2]).length) + '</b><span>متميزون</span></div></div>';
    h += '<section class="card"><h2>حسب المسار</h2>' + TRACKS.map(function (t) {
      var l = list.filter(function (st) { return st.track === t; }), s = 0, g = 0;
      l.forEach(function (st) { wardsBefore(st).concat(wardToday(st) ? [wardToday(st)] : []).forEach(function (w) { s++; if (comp(st, w.n)) g++; }); });
      return bar(ar(t), g, s, ar(l.length) + ' طالبًا');
    }).join('') + '</section>';
    h += '<section class="card"><h2>حسب الورد</h2>' + ow.map(function (w) {
      var l = list, g = l.filter(function (st) { return comp(st, w.n); }).length;
      return bar('الورد ' + ar(w.n) + '، ' + shortDate(w.date), g, l.length);
    }).join('') + '</section>';
    view.innerHTML = h;
  }

  /* ---------- الرسائل ---------- */
  function renderMsg() {
    var r = recipients();
    var h = '<div class="hello"><h1>رسالة إلى فئة</h1><p class="muted">تصل من البوت إلى كل من في الفئة، ومعها زر «افتح المنصة».</p></div>';
    h += '<section class="card"><p class="lbl">الفئة</p><div class="opt-grid">' + Object.keys(SEGS).map(function (k) {
      var n = A.students.filter(function (st) { return !st.blocked && SEGS[k][2](st); }).length;
      return '<button type="button" class="opt" data-act="seg" data-k="' + k + '" aria-pressed="' + (S.seg === k) + '"><b>' + SEGS[k][0] + ' <span class="cnt">' + ar(n) + '</span></b><span>' + SEGS[k][1] + '</span></button>';
    }).join('') + '</div><p class="lbl">وتضييقها (اختياري)</p>' + filterBar('mtrack', 'mgender') + '</section>';
    h += '<section class="card"><label class="lbl" for="mtext">نص الرسالة</label><textarea id="mtext" rows="6" maxlength="3500" placeholder="اكتب رسالتك هنا…">' + esc(S.text) + '</textarea>' +
      '<div class="row small muted"><span id="mcount">' + ar(S.text.length) + ' / 3500</span><span>نص عادي بلا تنسيق</span></div></section>';
    h += '<section class="card recv"><div class="row"><b>ستصل إلى ' + ar(r.length) + (r.length === 1 ? ' طالب' : ' طالبًا') + '</b>' + (r.length ? '<button type="button" class="link-btn" data-act="who">من هم؟</button>' : '') + '</div>' +
      '<button class="btn wide" type="button" data-act="preview"' + (r.length && S.text.trim() ? '' : ' disabled') + '>معاينة ثم إرسال</button></section>';
    if (A.broadcasts && A.broadcasts.length) {
      h += '<section class="card"><h2>سجل الرسائل</h2><ul class="log">' + A.broadcasts.map(function (b) {
        return '<li><div class="row small"><b>' + esc(SEGS[b.segment] ? SEGS[b.segment][0] : b.segment) + (b.track ? '، ' + esc(ar(b.track)) : '') + (b.gender ? '، ' + esc(b.gender) : '') + '</b><span class="muted">' + esc(fmtTs(b.ts)) + '</span></div><p class="small">' + esc(String(b.text || '').slice(0, 140)) + '</p><p class="muted small">وصلت ' + ar(b.sent || 0) + ' من ' + ar(b.count || 0) + (Number(b.failed) ? '، وتعذّر ' + ar(b.failed) : '') + '</p></li>';
      }).join('') + '</ul></section>';
    }
    view.innerHTML = h;
  }
  function fmtTs(ts) { var d = new Date(ts); if (isNaN(d)) return String(ts || ''); return ar(d.getDate()) + ' ' + MONTHS[d.getMonth()] + '، ' + ar(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')); }

  /* ---------- الاختبار: توليد الأسئلة ومراجعتها واعتمادها ----------
     المسودة في جهاز المدير حتى يعتمدها، فتُحفظ في الخادم بإجاباتها، وتُفتح للطلاب في يوم الاختبار. */
  var LEVEL = { 1: 'سهل', 2: 'متوسط', 3: 'صعب' };
  function draftKey(n) { return 'hm.draft' + n; }
  function getDraft(n) { try { return JSON.parse(localStorage.getItem(draftKey(n)) || 'null'); } catch (e) { return null; } }
  function setDraft(n, q) { try { if (q) localStorage.setItem(draftKey(n), JSON.stringify(q)); else localStorage.removeItem(draftKey(n)); } catch (e) {} }
  function items() { return (window.HM_DATA && window.HM_DATA.items) || []; }
  function qHTML(q, i, editable) {
    var h = '<li class="tq"><div class="tq-top"><b class="num">' + ar(i + 1) + '</b><span class="chip">' + esc(TestGen.LABEL[q.kind]) + '</span><span class="chip lv' + q.level + '">' + LEVEL[q.level] + '</span>' + (q.ward ? '<span class="muted small">الورد ' + ar(q.ward) + '</span>' : '') +
      (editable ? '<span class="tq-acts">' + (q.kind !== 'custom' ? '<button type="button" class="link-btn" data-act="tq-replace" data-i="' + i + '">↻ استبدل</button>' : '') +
        '<button type="button" class="link-btn" data-act="tq-edit-q" data-i="' + i + '">✎ عدّل</button><button type="button" class="link-btn del" data-act="tq-del" data-i="' + i + '">🗑 احذف</button></span>' : '') + '</div>';
    h += '<p class="tq-q">' + esc(q.q) + (q.intro ? ' <span class="muted small">(' + esc(q.intro) + ')</span>' : '') + '</p>';
    if (q.show) h += '<div class="tq-show' + (q.quran ? ' quran' : '') + '">' + TestGen.html(q.show) + '</div>';
    if (q.kind === 'order') {
      h += '<p class="muted small">الأجزاء كما تظهر للطالب، والرقم ترتيبها الصحيح:</p><ol class="tq-opts">' + q.parts.map(function (p, k) {
        return '<li><span class="ordn">' + ar(q.a.indexOf(k) + 1) + '</span><span class="' + (q.quran ? 'quran' : '') + '">' + TestGen.html(p) + '</span></li>';
      }).join('') + '</ol>';
    } else {
      h += '<ol class="tq-opts">' + q.opts.map(function (o, k) {
        return '<li class="' + (k === q.a ? 'right' : '') + '"><span class="ordn">' + (k === q.a ? '✓' : '') + '</span><span class="' + (q.quran ? 'quran' : '') + '">' + TestGen.html(o) + '</span></li>';
      }).join('') + '</ol>';
    }
    return h + '</li>';
  }
  function openTxt(hhmm) { var h = +String(hhmm).split(':')[0], m = String(hhmm).split(':')[1]; return 'الساعة ' + ar((h % 12) || 12) + (m !== '00' ? ':' + m : '') + (h >= 12 ? ' مساءً' : ' صباحًا'); }

  /* ---------- معاينة الاختبار كما يراه الطالب ----------
     في جهاز المدير فقط: لا يُرسل شيء إلى الخادم، ولا تُحسب محاولة. وفي آخرها الدرجة، ثم مراجعة كل سؤال بإجابته الصحيحة. */
  function startPreview(n) {
    var t = testOf(n), qs = (S.editing === n ? getDraft(n) : null) || t.questions || getDraft(n); if (!qs) return;
    var R = TestGen.rng(Date.now()), byLvl = {}, list = [];
    qs.forEach(function (q) { (byLvl[q.level] = byLvl[q.level] || []).push(q); });
    Object.keys(byLvl).sort().forEach(function (l) { list = list.concat(TestGen.shuffle(byLvl[l], R)); });
    S.pv = { n: n, def: t.def, qs: list.map(function (q) { return Object.assign({}, q, { ord: q.opts ? TestGen.shuffle(q.opts.map(function (o, i) { return i; }), R) : null }); }), i: 0, ans: {}, done: false, t0: Date.now() };
    clearInterval(S.pvT); S.pvT = setInterval(function () { var el = $('#pvClock'); if (el && S.pv && !S.pv.done) el.textContent = clock(S.pv.def.minutes * 60000 - (Date.now() - S.pv.t0)); else if (!S.pv) clearInterval(S.pvT); }, 1000);
    renderPreview(); window.scrollTo(0, 0);
  }
  function clock(ms) { var x = Math.max(0, Math.ceil(ms / 1000)); return ar(String(Math.floor(x / 60)).padStart(2, '0')) + ':' + ar(String(x % 60).padStart(2, '0')); }
  function pvRight(q, a) { return q.kind === 'order' ? !!a && a.join() === q.a.join() : a === q.a; }
  function pvAnswered(q, a) { return q.kind === 'order' ? !!(a && a.length === q.parts.length) : a !== undefined; }
  function renderPreview() {
    var P = S.pv, q = P.qs[P.i], a = P.ans[q.id], done = P.done, nAns = P.qs.filter(function (x) { return pvAnswered(x, P.ans[x.id]); }).length;
    var cls = function (x) { return q.quran ? 'qopt' + (x ? ' ' + x : '') : (x || ''); };
    var h = '<p class="demo-flag">معاينة: لا تُحسب محاولة ولا يُرسل شيء</p>';
    h += '<div class="test-bar"><span>' + esc(P.def.title) + '</span>' + (done ? '<span>مراجعة الإجابات</span>' : '<span class="tb-clock">⏱ <b id="pvClock" class="num">' + clock(P.def.minutes * 60000 - (Date.now() - P.t0)) + '</b></span>') + '</div>';
    h += '<div class="row small muted"><span>السؤال ' + ar(P.i + 1) + ' من ' + ar(P.qs.length) + '، ' + esc(TestGen.LABEL[q.kind]) + '، ' + LEVEL[q.level] + '</span><span>' + (done ? (pvRight(q, a) ? '<b class="ok-t">صحيحة</b>' : '<b class="miss-t">' + (pvAnswered(q, a) ? 'خاطئة' : 'بلا إجابة') + '</b>') : 'أجبت ' + ar(nAns)) + '</span></div>';
    h += '<section class="card item-card test-q"><p class="quiz-q">' + esc(q.q) + '</p>';
    if (q.intro) h += '<p class="muted small">' + esc(q.intro) + '</p>';
    if (q.show) h += q.quran ? '<p class="quran">' + TestGen.html(q.show) + '</p>' : '<div class="tx matn">' + TestGen.html(q.show) + '</div>';
    if (q.kind === 'order') {
      var seq = a || [];
      h += '<p class="lbl">' + (done ? 'ترتيبك' : 'ترتيبك') + '</p><ol class="ord-ans">' + (seq.length ? seq.map(function (pi, k) {
        return '<li><button type="button" class="' + cls(done ? (q.a[k] === pi ? 'right' : 'wrong') : '') + '" data-act="pv-del" data-k="' + k + '"' + (done ? ' disabled' : '') + '>' + TestGen.html(q.parts[pi]) + '</button></li>';
      }).join('') : '<li class="ord-empty">المس الأجزاء أدناه بترتيبها الصحيح</li>') + '</ol>';
      if (done) h += '<p class="lbl">الترتيب الصحيح</p><ol class="ord-ans">' + q.a.map(function (pi) { return '<li><button type="button" class="' + cls('right') + '" disabled>' + TestGen.html(q.parts[pi]) + '</button></li>'; }).join('') + '</ol>';
      else {
        var rest = q.parts.map(function (p, i) { return i; }).filter(function (i) { return seq.indexOf(i) < 0; });
        if (rest.length) h += '<p class="lbl">الأجزاء الباقية</p><div class="opts ord-pool">' + rest.map(function (i) { return '<button type="button" class="' + cls('') + '" data-act="pv-add" data-p="' + i + '">' + TestGen.html(q.parts[i]) + '</button>'; }).join('') + '</div>';
        if (seq.length) h += '<button class="link-btn" type="button" data-act="pv-reset">أعد الترتيب من البداية</button>';
      }
    } else {
      h += '<div class="opts' + (q.kind === 'cloze' ? ' opts-2' : '') + '">' + q.ord.map(function (oi) {
        var c = done ? (oi === q.a ? 'right' : oi === a ? 'wrong' : '') : (a === oi ? 'picked' : '');
        return '<button type="button" class="' + cls(c) + '" aria-pressed="' + (a === oi) + '" data-act="pv-pick" data-o="' + oi + '"' + (done ? ' disabled' : '') + '>' + TestGen.html(q.opts[oi]) + '</button>';
      }).join('') + '</div>';
    }
    h += '</section><div class="dots test-dots">' + P.qs.map(function (x, i) {
      var st = i === P.i ? 'cur' : done ? (pvRight(x, P.ans[x.id]) ? 'pv-ok' : 'pv-no') : pvAnswered(x, P.ans[x.id]) ? 'seen' : '';
      return '<button type="button" data-act="pv-go" data-i="' + i + '" class="' + st + '" aria-label="السؤال ' + ar(i + 1) + '"></button>';
    }).join('') + '</div>';
    var last = P.i === P.qs.length - 1;
    h += '<div class="nav2"><button class="btn ghost" type="button" data-act="pv-step" data-d="-1"' + (P.i ? '' : ' disabled') + '>→ السابق</button>' +
      (last && !done ? '<button class="btn done-btn" type="button" data-act="pv-finish">أنهِ المعاينة وصحّحها</button>' : '<button class="btn" type="button" data-act="pv-step" data-d="1"' + (last ? ' disabled' : '') + '>التالي ←</button>') + '</div>';
    if (!done && !last) h += '<button class="link-btn" type="button" data-act="pv-finish">أنهِ المعاينة الآن وصحّحها</button>';
    h += '<button class="btn ghost wide" type="button" data-act="pv-exit">الخروج من المعاينة</button>';
    view.innerHTML = h;
  }
  function finishPreview() {
    var P = S.pv; P.done = true; P.i = 0;
    var right = P.qs.filter(function (q) { return pvRight(q, P.ans[q.id]); }).length, score = Math.round(right * P.def.points / P.qs.length);
    sheet('<div class="ask win"><h2>نتيجة المعاينة</h2><p class="pts-big">' + ar(score) + ' <small>من ' + ar(P.def.points) + '</small></p><p class="muted">' + ar(right) + ' من ' + ar(P.qs.length) + ' صحيحة، في ' + clock(Date.now() - P.t0) + ' دقيقة. والآن تراجع كل سؤال بإجابته الصحيحة.</p></div><button class="btn wide" type="button" data-act="close">راجع الإجابات</button>');
    renderPreview(); window.scrollTo(0, 0);
  }

  function renderTest() {
    if (S.pv) return renderPreview();
    if (!S.tests) { view.innerHTML = '<p class="muted" style="text-align:center;padding-top:20vh">جارٍ التحميل…</p>'; loadTests(); return; }
    var h = '<div class="hello"><h1>الاختبار الأسبوعي</h1><p class="muted">تولّد المنصة الأسئلة من أوراد الأسبوع، فتراجعها وتستبدل ما لا يعجبك، ثم تعتمدها فتُفتح للطلاب في يومها.</p></div>';
    S.tests.forEach(function (t) {
      var d = t.def;
      var editing = S.editing === t.n && t.questions;
      h += '<section class="card"><div class="row"><h2>' + esc(d.title) + '</h2><span class="chip ' + (t.questions && !(t.meta && t.meta.auto && !t.started) ? 'ok' : 'late') + '">' + (editing ? 'تعديل' : t.questions ? (t.meta && t.meta.auto && !t.started ? 'بانتظار مراجعتك' : 'روجع واعتُمد') : 'لم يُعتمد') + '</span></div>' +
        '<p class="muted small">' + dateTxt(d.date) + (d.open ? '، من ' + openTxt(d.open) : '، طوال اليوم') + (d.close ? ' حتى الساعة 6 من فجر ' + dateTxt(addDays(d.close, 1)) : '') + ' بتوقيت بلد الطالب. ' + ar(d.count) + ' سؤالًا في ' + ar(d.minutes) + ' دقيقة، من ' + ar(d.points) + ' نقطة، في الأوراد ' + ar(d.wards[0]) + ' إلى ' + ar(d.wards[d.wards.length - 1]) + '. محاولة واحدة.</p>';
      if (!editing) h += testCtlHTML(t);
      if (t.questions && !editing) {
        h += '<div class="stat-grid"><div class="stat"><b>' + ar(t.started) + '</b><span>بدأ</span></div><div class="stat"><b>' + ar(t.submitted) + '</b><span>سلّم</span></div><div class="stat"><b>' + ar(t.avg) + '</b><span>متوسط الدرجة من ' + ar(d.points) + '</span></div></div>';
        if (t.meta && t.meta.ts) h += '<p class="muted small">' + (t.meta.auto ? 'اعتمدته المنصة تلقائيًّا ' : 'اعتُمد ') + esc(fmtTs(String(t.meta.ts).replace(' ', 'T') + ':00+03:00')) + ' (بتوقيت الرياض)' + (t.meta.versions > 1 ? '، وهذا تعديله رقم ' + ar(t.meta.versions - 1) : '') + '.</p>';
        if (t.meta && t.meta.auto && !t.started) h += '<p class="catch-note">ولّدت المنصة هذه الأسئلة، ولم يراجعها أحد من الإدارة بعد. راجعها في القائمة أدناه، وعدّل ما يلزم، ثم اضغط «راجعتها، اعتمدها». وإن لم تُراجع قبل موعده يُفتح بها كما هي، ويصل أمين تنبيه.</p>';
        h += '<button class="btn soft wide" type="button" data-act="pv-start" data-n="' + t.n + '">👁 عاين الاختبار كما يراه الطالب</button>';
        if (t.meta && t.meta.auto && !t.started) h += '<button class="btn done-btn wide" type="button" data-act="tq-approve" data-asis="1" data-n="' + t.n + '">✓ راجعتها، اعتمدها كما هي</button>';
        h += '<button class="btn wide" type="button" data-act="tq-edit" data-n="' + t.n + '">✏️ عدّل الأسئلة</button>';
        h += '<p class="muted small">التعديل ممكن في كل وقت: من بدأ الاختبار يكمل بأسئلته ويُصحَّح بها، والأسئلة المعدّلة لمن يبدأ بعد اعتمادها.</p>';
        if (!t.started) h += '<button class="btn ghost" type="button" data-act="tq-withdraw" data-n="' + t.n + '">سحب الاعتماد (لا يُفتح للطلاب حتى تعتمده)</button>';
        h += '</section><section class="card"><h2>الأسئلة المعتمدة</h2><ol class="tqs">' + t.questions.map(function (q, i) { return qHTML(q, i, false); }).join('') + '</ol></section>';
        return;
      }
      var dr = getDraft(t.n);
      if (!dr) { h += '<button class="btn wide" type="button" data-act="tq-gen" data-n="' + t.n + '">ولّد الأسئلة</button></section>'; return; }
      var kinds = {}; dr.forEach(function (q) { kinds[q.kind] = (kinds[q.kind] || 0) + 1; });
      if (editing) h += '<p class="catch-note">تعدّل الآن نسخة من الأسئلة المعتمدة، ويبقى المعتمد ظاهرًا للطلاب حتى تضغط «اعتمد التعديل».</p>';
      h += '<p class="small">عدد الأسئلة: <b>' + ar(dr.length) + '</b>. مسودة في جهازك: ' + Object.keys(kinds).map(function (k) { return esc(TestGen.LABEL[k]) + ' ' + ar(kinds[k]); }).join('، ') + '.</p>' +
        '<button class="btn soft wide" type="button" data-act="pv-start" data-n="' + t.n + '">👁 عاين الاختبار كما يراه الطالب</button>' +
        '<div class="nav2"><button class="btn ghost" type="button" data-act="tq-regen" data-n="' + t.n + '">ولّد كلها من جديد</button><button class="btn" type="button" data-act="tq-approve-ask" data-n="' + t.n + '">' + (editing ? 'اعتمد التعديل' : 'اعتمد الأسئلة') + '</button></div>' +
        (editing ? '<button class="btn ghost wide" type="button" data-act="tq-edit-cancel">إلغاء التعديل</button>' : '') + '</section>';
      h += '<section class="card"><h2>راجع الأسئلة</h2><p class="muted small">الإجابة الصحيحة معلَّمة بـ ✓. وما لا يعجبك اضغط «استبدل» فيأتيك سؤال من نوعه.</p><ol class="tqs">' + dr.map(function (q, i) { return qHTML(q, i, true); }).join('') + '</ol>' +
        '<button class="btn soft wide" type="button" data-act="tq-add">＋ أضف سؤالًا</button>' +
        '<button class="btn wide" type="button" data-act="tq-approve-ask" data-n="' + t.n + '">' + (editing ? 'اعتمد التعديل' : 'اعتمد الأسئلة') + '</button></section>';
    });
    view.innerHTML = h;
  }
  /* ---------- تعديل سؤال، وإضافته، وحذفه (في المسودة) ---------- */
  function draftTest() { return S.tests.filter(function (t) { return (!t.questions || S.editing === t.n) && getDraft(t.n); })[0]; }
  var BLANK = '____';
  function eqSheet() {
    var E = S.eq, q = E.q, h = '<h2>' + (E.isNew ? 'سؤال جديد' : 'تعديل السؤال ' + ar(E.i + 1)) + ' <span class="chip">' + esc(TestGen.LABEL[q.kind] || '') + '</span></h2><div class="eq">';
    h += '<label class="lbl">نص السؤال<input id="eqQ" type="text" maxlength="300" value="' + esc(q.q) + '"></label>';
    h += '<label class="lbl">سطر توضيحي (اختياري)<input id="eqI" type="text" maxlength="400" value="' + esc(q.intro || '') + '"></label>';
    h += '<label class="lbl">النص المعروض للطالب (اختياري)' + (q.kind === 'cloze' || q.kind === 'exact' ? '، ومكان الناقص ' + BLANK : '') + '<textarea id="eqS" rows="3" maxlength="2500">' + esc(String(q.show || '').replace('\u2063', BLANK)) + '</textarea></label>';
    h += '<div class="lbl">الصعوبة</div><div class="seg" role="group">' + [[1, 'سهل'], [2, 'متوسط'], [3, 'صعب']].map(function (l) { return '<button type="button" data-act="eq-lv" data-v="' + l[0] + '" aria-pressed="' + (q.level === l[0]) + '">' + l[1] + '</button>'; }).join('') + '</div>';
    if (q.kind === 'order') {
      h += '<div class="lbl">الأجزاء بترتيبها الصحيح (تظهر للطالب مخلوطة)</div>' + E.parts.map(function (p, k) {
        return '<div class="eq-row"><b class="num">' + ar(k + 1) + '</b><input type="text" data-eqp="' + k + '" maxlength="800" value="' + esc(p) + '">' + (E.parts.length > 3 ? '<button type="button" class="icon-btn" data-act="eq-delp" data-k="' + k + '" aria-label="احذف">✕</button>' : '') + '</div>';
      }).join('') + (E.parts.length < 6 ? '<button type="button" class="link-btn" data-act="eq-addp">＋ جزء</button>' : '');
    } else {
      h += '<div class="lbl">الخيارات، واختر الصحيح بالدائرة</div>' + q.opts.map(function (o, k) {
        return '<div class="eq-row"><input type="radio" name="eqA" value="' + k + '"' + (q.a === k ? ' checked' : '') + ' aria-label="الصحيح"><input type="text" data-eqo="' + k + '" maxlength="800" value="' + esc(o) + '">' + (q.opts.length > 2 ? '<button type="button" class="icon-btn" data-act="eq-delo" data-k="' + k + '" aria-label="احذف">✕</button>' : '') + '</div>';
      }).join('') + (q.opts.length < 6 ? '<button type="button" class="link-btn" data-act="eq-addo">＋ خيار</button>' : '');
    }
    h += '</div><div class="nav2"><button class="btn ghost" type="button" data-act="close">إلغاء</button><button class="btn" type="button" data-act="eq-save">حفظ السؤال</button></div>';
    sheet(h);
  }
  function eqCollect() {
    var E = S.eq, q = E.q, v = function (id) { var el = $('#' + id); return el ? el.value : ''; };
    q.q = v('eqQ'); q.intro = v('eqI'); q.show = v('eqS').replace(BLANK, '\u2063');
    if (q.kind === 'order') E.parts = E.parts.map(function (p, k) { var el = document.querySelector('[data-eqp="' + k + '"]'); return el ? el.value : p; });
    else {
      q.opts = q.opts.map(function (o, k) { var el = document.querySelector('[data-eqo="' + k + '"]'); return el ? el.value : o; });
      var r = document.querySelector('input[name=eqA]:checked'); if (r) q.a = +r.value;
    }
  }
  function eqOpen(i, q, isNew) {
    q = JSON.parse(JSON.stringify(q));
    var parts = q.kind === 'order' ? q.a.map(function (pi) { return q.parts[pi]; }) : null;
    S.eq = { i: i, q: q, parts: parts, isNew: !!isNew }; eqSheet();
  }
  function eqSave() {
    eqCollect();
    var E = S.eq, q = E.q, t = draftTest(), dr = getDraft(t.n);
    q.q = q.q.trim(); q.intro = q.intro.trim(); q.show = q.show.trim();
    if (!q.q) return toast('اكتب نص السؤال.');
    if (q.kind === 'order') {
      var ps = E.parts.map(function (p) { return p.trim(); });
      if (ps.length < 3 || ps.some(function (p) { return !p; })) return toast('اكتب الأجزاء كلها (ثلاثة على الأقل).');
      var idx = ps.map(function (p, k) { return k; }), sh, R = TestGen.rng(Date.now());
      do { sh = TestGen.shuffle(idx, R); } while (sh.every(function (x, k) { return x === k; }));
      q.parts = sh.map(function (k) { return ps[k]; }); q.a = idx.map(function (k) { return sh.indexOf(k); });
    } else {
      q.opts = q.opts.map(function (o) { return o.trim(); });
      if (q.opts.some(function (o) { return !o; })) return toast('اكتب الخيارات كلها، أو احذف الفارغ منها.');
      if (!(q.a >= 0 && q.a < q.opts.length)) return toast('اختر الإجابة الصحيحة.');
    }
    if (E.isNew) dr.push(q); else dr[E.i] = q;
    setDraft(t.n, dr); S.eq = null; closeSheet(); renderTest();
    var li = document.querySelectorAll('.tqs .tq')[E.isNew ? dr.length - 1 : E.i]; if (li) { li.scrollIntoView({ block: 'center' }); li.classList.add('flash'); }
    toast(E.isNew ? 'أُضيف السؤال' : 'حُفظ التعديل');
  }
  function addSheet() {
    sheet('<h2>أضف سؤالًا</h2><p class="muted small">سؤال تولّده المنصة من نوع تختاره (من عنصر لم يُسأل عنه إن أمكن)، أو سؤال تكتبه أنت.</p><div class="opt-grid">' +
      TestGen.ADDABLE.map(function (k) { return '<button type="button" class="opt" data-act="tq-add-kind" data-k="' + k + '"><b>' + esc(TestGen.LABEL[k]) + '</b></button>'; }).join('') +
      '<button type="button" class="opt" data-act="tq-add-custom"><b>✍️ سؤال تكتبه أنت</b><span>اختيار من متعدد</span></button></div><button class="btn ghost" type="button" data-act="close">إلغاء</button>');
  }

  /* ---------- نتائج الاختبار بالتفصيل (طلب أمين ٢٩ نوفمبر) ---------- */
  function renderTStats() {
    var ts = (A.tests || []).filter(function (t) { return t.date <= A.today; });
    if (!ts.length) { view.innerHTML = '<section class="card"><p class="muted">لم يُفتح أي اختبار بعد.</p></section>'; return; }
    var n = S.tsn || ts[ts.length - 1].n, d = ts.filter(function (t) { return t.n === n; })[0] || ts[ts.length - 1];
    var h = '<div class="hello"><h1>نتائج الاختبار</h1><p class="muted">تُحسب عند فتح هذه الصفحة، وتتحدّث كل عشر دقائق.</p></div>';
    h += '<div class="seg" role="group" aria-label="الاختبار">' + ts.map(function (t) { return '<button type="button" data-act="tsn" data-n="' + t.n + '" aria-pressed="' + (t.n === d.n) + '">' + esc(t.title) + '</button>'; }).join('') + '</div>';
    var R = S.tstats && S.tstats.n === d.n ? S.tstats : null;
    if (!R) {
      view.innerHTML = h + '<p class="muted" style="text-align:center;padding-top:10vh">جارٍ حساب النتائج…</p>';
      Api.call('admin.test.stats', { n: d.n }).then(function (res) { S.tstats = res; if (S.tab === 'tstats') renderTStats(); }).catch(function (err) { toast(err.message || 'تعذّر التحميل'); });
      return;
    }
    h += '<div class="stat-grid"><div class="stat"><b>' + ar(R.submitted) + '</b><span>سلّم من ' + ar(R.registered) + ' مسجّلًا</span></div><div class="stat"><b>' + ar(R.avg) + '</b><span>المتوسط من ' + ar(d.points) + '</span></div>' +
      '<div class="stat"><b>' + ar(R.median) + '</b><span>الوسيط</span></div><div class="stat"><b>' + ar(R.full) + '</b><span>الدرجة الكاملة</span></div>' +
      '<div class="stat"><b>' + ar(R.minutes) + '</b><span>متوسط الدقائق المستعملة</span></div><div class="stat"><b>' + ar(R.missing.length) + '</b><span>لم يدخله</span></div></div>';
    var step = d.points / 5, lbl = ['أقل من ' + ar(step), ar(step) + ' إلى ' + ar(2 * step - 1), ar(2 * step) + ' إلى ' + ar(3 * step - 1), ar(3 * step) + ' إلى ' + ar(4 * step - 1), ar(4 * step) + ' إلى ' + ar(d.points - 1), 'الدرجة الكاملة'];
    h += '<section class="card"><h2>توزيع الدرجات</h2>' + R.bins.map(function (c, i) { return bar(lbl[i], c, R.submitted, ar(c) + ' طالبًا'); }).join('') + '</section>';
    h += '<section class="card"><h2>حسب المسار والجنس</h2>' + R.groups.sort(function (a, b) { return a.g < b.g ? -1 : 1; }).map(function (g) { return bar(esc(ar(g.g)) + '، ' + ar(g.n) + ' طالبًا', g.avg, d.points, 'المتوسط ' + ar(g.avg) + ' من ' + ar(d.points)); }).join('') + '</section>';
    h += '<section class="card"><h2>الأسئلة من الأصعب إلى الأسهل</h2><p class="muted small">نسبة من أجاب إجابة صحيحة، ومن ترك السؤال بلا إجابة.</p>' + R.questions.map(function (q, i) {
      return bar(ar(i + 1) + '. ' + esc(q.q) + (q.show ? '<small class="muted"> ' + esc(q.show.replace(/⁣/g, '___')) + '</small>' : ''), q.ok, q.n, 'أصاب ' + ar(q.ok) + ' من ' + ar(q.n) + (q.skip ? '، وتركه ' + ar(q.skip) : ''));
    }).join('') + '</section>';
    var miss = R.missing.filter(function (m) { return (!S.track || m.track === S.track) && (!S.gender || m.gender === S.gender); });
    h += '<section class="card"><h2>لم يدخل الاختبار (' + ar(R.missing.length) + ')</h2>' + filterBar('track', 'gender') +
      '<details><summary>اعرض القائمة (' + ar(miss.length) + ')</summary><ul class="sched">' + miss.map(function (m) { return '<li><span class="t">' + esc(m.name) + '<small>' + esc(ar(m.track)) + '، ' + (m.gender === 'أنثى' ? 'طالبة' : 'طالب') + '</small></span></li>'; }).join('') + '</ul></details></section>';
    view.innerHTML = h;
  }
  /* ---------- المحتوى: مراجعة الأوراد وصوتها وتصحيحها (قرار أمين ٣٠ نوفمبر) ----------
     التصحيحات في ورقة fixes بالجدول، وتظهر للطلاب فورًا. نص الآية لا يُعدَّل لأنه من ملف المصحف المعتمد. */
  var FIELDS = { hadith: [['narrator', 'الراوي'], ['lead', 'ما قبل المتن'], ['matn', 'المتن'], ['source', 'المصدر']], note: [['text', 'نص الفائدة']], ayah: [['intro', 'المقدمة'], ['ref_text', 'المرجع']] };
  function cItems(n) {
    var fx = (A.fx && A.fx.items) || {};
    return (window.HM_DATA._raw || window.HM_DATA.items || []).filter(function (i) { return i.ward === n; }).map(function (it) { var f = fx[it.id], o = Object.assign({}, it); if (f) Object.keys(f).forEach(function (k) { o[k] = f[k]; }); o._fixed = !!f; return o; });
  }
  function fixItems(items) { var fx = (A && A.fx && A.fx.items) || {}; return items.map(function (it) { var f = fx[it.id], o = Object.assign({}, it); if (f) Object.keys(f).forEach(function (k) { o[k] = f[k]; }); return o; }); }
  function cWard(n) { return A.wards.filter(function (w) { return w.n === n; })[0]; }
  function cBounds(w) { var o = A.fx && A.fx.audio && A.fx.audio[String(w.n)]; return o ? { ch: w.clip.ch, start: o.start, end: o.end, fixed: true } : w.clip; }
  function itemLbl(it) { return it.type === 'hadith' ? 'الحديث ' + ar(it.no) : it.type === 'note' ? 'فائدة' : 'آية ' + esc(it.ref_text || ''); }
  function renderContent() {
    if (!window.HM_DATA) { view.innerHTML = '<p class="muted" style="text-align:center;padding-top:20vh">جارٍ التحميل…</p>'; loadTests().then(function () { if (S.tab === 'content') renderContent(); }); return; }
    var n = S.cw || (A.wards.filter(function (w) { return Rules.on(w, A.today); })[0] || A.wards[0]).n, w = cWard(n), its = cItems(n);
    var h = '<div class="hello"><h1>المحتوى</h1><p class="muted">راجع كل ورد بجانب صفحته واسمع صوته، وصحّح ما فيه من خطأ. يظهر التصحيح للطلاب فورًا، ويُسجَّل باسمك.</p></div>';
    h += '<input type="search" class="t-q" id="cQ" placeholder="ابحث عن نص في المحتوى كله (بتشكيل أو بدونه)" value="' + esc(S.cq || '') + '" aria-label="بحث في نصوص المحتوى">';
    if (cNorm(S.cq).length >= 2) {
      var hits = cSearch(S.cq);
      h += '<section class="card"><p class="lbl">' + (hits.length ? 'نتائج البحث: ' + ar(hits.length) : 'لا نتائج') + '</p><ul class="sched">' + hits.slice(0, 40).map(function (x) {
        return '<li><span class="t">' + itemLbl(x.it) + '<small>ص ' + ar(x.it.page) + '، ' + esc(x.f) + '</small><small>' + esc(x.ctx) + '</small></span><span class="mini-acts"><button class="btn ghost" type="button" data-act="c-goto" data-n="' + x.it.ward + '" data-id="' + esc(x.it.id) + '">موضعه</button><button class="btn soft" type="button" data-act="c-edit" data-id="' + esc(x.it.id) + '">عدّل</button></span></li>';
      }).join('') + '</ul>' + (hits.length > 40 ? '<p class="muted small">تظهر أول 40 نتيجة، فزد كلمات البحث.</p>' : '') + '</section>';
    }
    h += '<div class="seg c-wards" role="group" aria-label="الورد">' + A.wards.map(function (x) { return '<button type="button" data-act="cw" data-n="' + x.n + '" aria-pressed="' + (x.n === n) + '">' + ar(x.n) + '</button>'; }).join('') + '</div>';
    h += '<section class="card"><div class="row"><h2>الورد ' + ar(n) + '</h2><span class="muted small">ص ' + w.pages.map(ar).join(' و') + '، ' + dateTxt(w.date) + (w.end ? ' و' + dateTxt(w.end).split(' ')[0] : '') + '</span></div>';
    h += '<div class="c-pages">' + w.pages.map(function (p) { return '<button type="button" data-act="cpage" data-p="' + p + '"><img src="pages/p' + String(p).padStart(3, '0') + '.png" alt="صفحة ' + ar(p) + '" loading="lazy"><span>ص ' + ar(p) + '</span></button>'; }).join('') + '</div>';
    var ch = (A.chapters || []).filter(function (c) { return c.n === w.ch; })[0];
    if (w.clip) {
      var b = cBounds(w);
      h += '<div class="c-audio"><p class="lbl">صوت الورد' + (b.fixed ? ' <span class="chip late">حدوده مصحَّحة</span>' : '') + '</p>' +
        '<audio id="cAud" controls preload="none" src="' + (b.fixed ? 'audio/ch' + w.clip.ch + '.m4a#t=' + b.start + ',' + b.end : 'audio/w' + n + '.m4a') + '"></audio>' +
        '<p class="muted small">مقطوع من تسجيل الباب. إن بدأ قبل أول الورد أو انتهى قبل آخره فاضبط الحدود بالثواني:</p>' +
        '<div class="c-bounds"><label>البداية <input type="number" id="cS" step="0.1" min="0" value="' + b.start + '"></label><label>النهاية <input type="number" id="cE" step="0.1" min="0" value="' + b.end + '"></label></div>' +
        '<div class="nav2"><button class="btn soft" type="button" data-act="c-hear" data-k="s">▶ اسمع البداية</button><button class="btn soft" type="button" data-act="c-hear" data-k="e">▶ اسمع النهاية</button></div>' +
        '<button class="btn wide" type="button" data-act="c-bsave">احفظ حدود الصوت</button><audio id="cProbe" preload="none" src="audio/ch' + w.clip.ch + '.m4a"></audio></div>';
    } else h += '<div class="c-audio"><p class="lbl">تسجيل الباب كاملًا</p><audio controls preload="none" src="audio/ch' + w.ch + '.m4a"></audio></div>';
    h += '</section>';
    h += its.map(function (it) {
      var body = it.type === 'hadith' ? '<p class="c-f"><b>' + esc(it.narrator) + '</b></p><p class="c-f">' + (it.lead ? esc(it.lead) + ' ' : '') + esc(it.matn) + '</p><p class="c-f muted">' + esc(it.source) + '</p>'
        : it.type === 'note' ? '<p class="c-f">' + esc(it.text) + '</p>' : '<p class="c-f muted">' + esc(it.intro) + '</p><p class="c-f c-q">' + esc(it.text) + '</p>';
      return '<section class="card c-item"><div class="row"><b>' + itemLbl(it) + (it._fixed ? ' <span class="chip late">مصحَّح</span>' : '') + '</b><span class="muted small">ص ' + ar(it.page) + '</span></div>' + body +
        '<button class="btn ghost" type="button" data-act="c-edit" data-id="' + esc(it.id) + '">✏️ عدّل</button></section>';
    }).join('');
    var lg = S.clog || [];
    h += '<section class="card"><details><summary>سجل التصحيحات' + (lg.length ? ' (' + ar(lg.length) + ')' : '') + '</summary>' + (lg.length ? '<ul class="sched">' + lg.map(function (l, i) {
      return '<li><span class="t">' + esc(l.item) + '، ' + esc(l.field) + '<small>' + esc(l.by) + '، ' + esc(l.ts) + '</small><small>قبل: ' + esc(String(l.old).slice(0, 80)) + '</small><small>بعد: ' + esc(String(l['new']).slice(0, 80)) + '</small></span><button class="btn ghost" type="button" data-act="c-undo" data-i="' + i + '">تراجع</button></li>';
    }).join('') + '</ul>' : '<p class="muted small">لا تصحيحات بعد.</p>') + '</details></section>';
    view.innerHTML = h;
    if (!S.clog) Api.call('admin.content').then(function (res) { A.fx = res.fixes; S.clog = res.log; if (S.tab === 'content') renderContent(); }).catch(function () {});
  }
  /* البحث بلا تشكيل، ومع توحيد صور الألف والياء والتاء، فيُوجد النص كيفما كُتب */
  function cNorm(s) { return String(s || '').replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064A0-9٠-٩ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  var CF = { narrator: 'الراوي', lead: 'ما قبل المتن', matn: 'المتن', source: 'المصدر', text: 'النص', intro: 'المقدمة', ref_text: 'المرجع' };
  function cSearch(q) {
    var k = cNorm(q), out = [];
    A.wards.forEach(function (w) { cItems(w.n).forEach(function (it) {
      Object.keys(CF).some(function (f) {
        if (!it[f]) return false;
        var t = cNorm(it[f]), p = t.indexOf(k); if (p < 0) return false;
        out.push({ it: it, f: CF[f], ctx: (p > 25 ? '… ' : '') + t.slice(Math.max(0, p - 25), p + k.length + 40) }); return true;
      });
    }); });
    return out;
  }
  function cFind(id) { var it = (window.HM_DATA._raw || window.HM_DATA.items || []).filter(function (i) { return i.id === id; })[0]; return it ? cItems(it.ward).filter(function (x) { return x.id === id; })[0] : null; }
  function cEdit(id) {
    var it = cFind(id); if (!it) return;
    sheet('<h2>تصحيح ' + itemLbl(it) + '</h2>' + (it.type === 'ayah' ? '<p class="muted small">نص الآية من ملف المصحف المعتمد فلا يُعدَّل هنا. وإن رأيت فيه خطأ فأخبر صاحب المنصة.</p>' : '') +
      FIELDS[it.type].map(function (f) { return '<label class="c-lbl">' + f[1] + '<textarea data-f="' + f[0] + '" rows="' + (f[0] === 'matn' || f[0] === 'text' ? 7 : 2) + '">' + esc(it[f[0]] || '') + '</textarea></label>'; }).join('') +
      '<div class="stack"><button class="btn wide" type="button" data-act="c-save" data-id="' + esc(id) + '">احفظ التصحيح</button><button class="btn ghost wide" type="button" data-act="close">إلغاء</button></div>');
  }
  function cSave(id, b) {
    var it = cFind(id), vals = {}, old = {};
    document.querySelectorAll('#sheetBody textarea[data-f]').forEach(function (t) { vals[t.dataset.f] = t.value; old[t.dataset.f] = it[t.dataset.f] || ''; });
    b.disabled = true;
    Api.call('admin.content.save', { item: id, type: it.type, values: vals, old: old }).then(function (res) { A.fx = res.fixes; S.clog = res.log; closeSheet(); toast('حُفظ التصحيح، ويظهر للطلاب الآن'); renderContent(); })
      .catch(function (err) { b.disabled = false; toast(err.message); });
  }
  function cHear(k) {
    var a = $('#cProbe'), s = +$('#cS').value, e = +$('#cE').value, from = k === 's' ? s : Math.max(s, e - 8), to = k === 's' ? s + 8 : e;
    var main = $('#cAud'); if (main) main.pause();
    clearInterval(cHear.t);
    function go() {
      a.currentTime = from;
      a.play().catch(function () {});
      cHear.t = setInterval(function () { if (a.currentTime >= to) { a.pause(); clearInterval(cHear.t); } }, 150);
    }
    if (a.readyState >= 1) go(); else { a.addEventListener('loadedmetadata', go, { once: true }); a.load(); }
  }
  /* مواعيد الاختبار وفتحه لطلاب بأعيانهم (طلب أمين ٣٠ نوفمبر) */
  function stName(id) { var st = A.students.filter(function (x) { return String(x.id) === String(id); })[0]; return st ? st.name + '، ' + ar(st.track) : 'طالب ' + id; }
  function testCtlHTML(t) {
    var d = t.def, n = t.n, ex = t.ext || {}, keys = Object.keys(ex), open = A.today >= d.date && A.today <= (d.close || d.date);
    var h = '<details class="t-ctl"' + (S.ctlOpen === n ? ' open' : '') + '><summary>⏱ مواعيد الاختبار وفتحه لطلاب بأعيانهم</summary>';
    h += '<p class="small">الآن: ' + (open ? '<b class="ok-t">مفتوح</b>' : A.today < d.date ? 'لم يُفتح بعد' : '<b>مغلق</b>') + '، من ' + dateTxt(d.date) + ' إلى الساعة 6 من فجر ' + dateTxt(addDays(d.close || d.date, 1)) + ' بتوقيت كل طالب' + (t.custom ? ' (معدّل من الإدارة)' : '') + '.</p>';
    h += '<div class="c-bounds"><label>يُفتح <input type="date" id="tD' + n + '" value="' + d.date + '"></label><label>يُغلق <input type="date" id="tC' + n + '" value="' + (d.close || d.date) + '"></label></div>';
    h += '<div class="nav2"><button class="btn soft" type="button" data-act="tw-save" data-n="' + n + '">احفظ المواعيد</button>' + (open ? '<button class="btn ghost" type="button" data-act="tw-close" data-n="' + n + '">أغلقه الآن</button>' : '<button class="btn ghost" type="button" data-act="tw-open" data-n="' + n + '">افتحه من اليوم</button>') + '</div>';
    if (t.custom) h += '<button class="link-btn" type="button" data-act="tw-reset" data-n="' + n + '">أعده إلى موعده في الجدول</button>';
    h += '<p class="lbl" style="margin-top:12px">فتح خاص لطلاب بأعيانهم</p><p class="muted small">لمن فاته الاختبار بعذر: يُفتح له وحده بين اليومين، ومحاولة واحدة كغيره.</p>';
    h += '<input type="search" class="t-q" id="tQ' + n + '" placeholder="ابحث باسم الطالب" value="' + esc(S.tq || '') + '">';
    var q = (S.tq || '').trim();
    if (q && S.ctlOpen === n) h += '<div class="t-pick">' + A.students.filter(function (st) { return st.name.indexOf(q) >= 0; }).slice(0, 12).map(function (st) {
      var did = st.att && st.att[n]; return '<label><input type="checkbox" data-sid="' + esc(st.id) + '"' + (did ? ' disabled' : '') + '> ' + esc(st.name) + '<small> ' + esc(ar(st.track)) + (did ? '، دخله' : '') + '</small></label>';
    }).join('') + '</div>';
    h += '<div class="c-bounds"><label>من <input type="date" id="tF' + n + '" value="' + A.today + '"></label><label>إلى <input type="date" id="tT' + n + '" value="' + addDays(A.today, 1) + '"></label></div>';
    h += '<button class="btn soft wide" type="button" data-act="tx-add" data-n="' + n + '">افتحه للمختارين</button>';
    if (keys.length) h += '<ul class="sched">' + keys.map(function (k) { return '<li><span class="t">' + esc(stName(k)) + '<small>من ' + dateTxt(ex[k].from) + ' إلى ' + dateTxt(ex[k].to) + '</small></span><button class="btn ghost" type="button" data-act="tx-del" data-n="' + n + '" data-sid="' + esc(k) + '">إلغاء</button></li>'; }).join('') + '</ul>';
    return h + '</details>';
  }
  function tCall(body, msg) {
    S.ctlOpen = body.n;
    Api.call(body.a, body).then(function (res) { S.tests = res.tests; S.tstats = null; toast(msg); renderTest(); }).catch(function (err) { toast(err.message); });
  }
  function loadTests() {
    var pre = window.HM_DATA ? Promise.resolve() : fetch('content.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { window.HM_DATA = d; d._raw = d.items; d.items = fixItems(d.items); });
    return pre.then(function () { return Api.call('admin.test'); }).then(function (res) { S.tests = res.tests; if (S.tab === 'test') renderTest(); })
      .catch(function (err) { toast(err.message || 'تعذّر التحميل'); });
  }
  function testOf(n) { return S.tests.filter(function (t) { return t.n === n; })[0]; }

  /* ---------- التوجيه والأحداث ---------- */
  function render() {
    document.querySelectorAll('#atabs button').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)); });
    if (S.tab === 'today') renderToday();
    else if (S.tab === 'students') renderStudents();
    else if (S.tab === 'rates') renderRates();
    else if (S.tab === 'test') renderTest();
    else if (S.tab === 'tstats') renderTStats();
    else if (S.tab === 'content') renderContent();
    else renderMsg();
  }
  document.addEventListener('input', function (e) {
    if (e.target.id === 'cQ') { S.cq = e.target.value; var cp = e.target.selectionStart; renderContent(); var ce = $('#cQ'); if (ce) { ce.focus(); try { ce.setSelectionRange(cp, cp); } catch (x) {} } return; }
    if (/^tQ\d+$/.test(e.target.id)) { S.tq = e.target.value; S.ctlOpen = +e.target.id.slice(2); var pos = e.target.selectionStart; renderTest(); var el = $('#' + e.target.id); if (el) { el.focus(); try { el.setSelectionRange(pos, pos); } catch (x) {} } return; }
    if (e.target.id === 'q') { S.q = e.target.value.trim(); S.qFocus = true; renderStudents(); S.qFocus = false; }
    if (e.target.id === 'mtext') {
      S.text = e.target.value; $('#mcount').textContent = ar(S.text.length) + ' / 3500';
      var pb = $('[data-act=preview]'); if (pb) pb.disabled = !(recipients().length && S.text.trim());
    }
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('#atabs button'); if (t) { S.tab = t.dataset.tab; render(); window.scrollTo(0, 0); return; }
    var b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    var a = b.dataset.act;
    if (a === 'close') { closeSheet(); S.eq = null; }
    else if (a === 'f') { S[b.dataset.k] = b.dataset.v; render(); }
    else if (a === 'tsn') { S.tsn = +b.dataset.n; render(); }
    else if (a === 'tw-save') { var nn = +b.dataset.n; tCall({ a: 'admin.test.window', n: nn, date: $('#tD' + nn).value, close: $('#tC' + nn).value }, 'حُفظت مواعيد الاختبار'); }
    else if (a === 'tw-close') { var nc = +b.dataset.n, dc = testOf(nc).def, y = addDays(A.today, -1); tCall({ a: 'admin.test.window', n: nc, date: dc.date < y ? dc.date : y, close: y }, 'أُغلق الاختبار'); }
    else if (a === 'tw-open') { var no = +b.dataset.n, dn = testOf(no).def; tCall({ a: 'admin.test.window', n: no, date: A.today, close: (dn.close || dn.date) > A.today ? (dn.close || dn.date) : A.today }, 'فُتح الاختبار من اليوم'); }
    else if (a === 'tw-reset') tCall({ a: 'admin.test.window', n: +b.dataset.n, reset: true }, 'عاد الاختبار إلى موعده');
    else if (a === 'tx-add') {
      var nx = +b.dataset.n, ids = [].map.call(document.querySelectorAll('.t-pick input:checked'), function (x) { return x.dataset.sid; });
      if (!ids.length) { toast('اختر طالبًا من نتائج البحث'); return; }
      tCall({ a: 'admin.test.ext', n: nx, students: ids, from: $('#tF' + nx).value, to: $('#tT' + nx).value }, 'فُتح الاختبار للمختارين');
    }
    else if (a === 'tx-del') tCall({ a: 'admin.test.ext', n: +b.dataset.n, students: [b.dataset.sid], remove: true }, 'أُلغي الفتح الخاص');
    else if (a === 'cw') { S.cw = +b.dataset.n; render(); window.scrollTo(0, 0); }
    else if (a === 'cpage') sheet('<img src="pages/p' + String(b.dataset.p).padStart(3, '0') + '.png" alt="صفحة ' + ar(b.dataset.p) + '" style="width:100%;height:auto;border-radius:12px"><button class="btn ghost wide" type="button" data-act="close">إغلاق</button>');
    else if (a === 'c-edit') cEdit(b.dataset.id);
    else if (a === 'c-goto') { S.cw = +b.dataset.n; S.cq = ''; render(); var tg = document.querySelector('.c-item [data-id="' + b.dataset.id + '"]'); if (tg) tg.closest('.c-item').scrollIntoView({ block: 'center' }); }
    else if (a === 'c-save') cSave(b.dataset.id, b);
    else if (a === 'c-hear') cHear(b.dataset.k);
    else if (a === 'c-bsave') {
      var cw = cWard(S.cw || (A.wards.filter(function (w) { return Rules.on(w, A.today); })[0] || A.wards[0]).n);
      b.disabled = true;
      Api.call('admin.content.audio', { ward: cw.n, start: +$('#cS').value, end: +$('#cE').value }).then(function (res) { A.fx = res.fixes; S.clog = res.log; toast('حُفظت حدود الصوت، وتعمل في المنصة الآن'); renderContent(); })
        .catch(function (err) { b.disabled = false; toast(err.message); });
    }
    else if (a === 'c-undo') {
      var l = S.clog[+b.dataset.i], it = cFind(l.item); if (!it) return;
      var v = {}, o = {}; v[l.field] = l.old; o[l.field] = it[l.field] || '';
      Api.call('admin.content.save', { item: l.item, type: it.type, values: v, old: o }).then(function (res) { A.fx = res.fixes; S.clog = res.log; toast('تراجعت عن التصحيح'); renderContent(); }).catch(function (err) { toast(err.message); });
    }
    else if (a === 'ward') { S.ward = +b.dataset.n; render(); }
    else if (a === 'student') studentSheet(b.dataset.id);
    else if (a === 'seg') { S.seg = b.dataset.k; render(); }
    else if (a === 'who') {
      var r = recipients();
      sheet('<h2>المستلمون (' + ar(r.length) + ')</h2><ul class="names">' + r.map(function (st) { return '<li>' + esc(st.name) + '<small>' + esc(ar(st.track)) + '</small></li>'; }).join('') + '</ul><button class="btn ghost" type="button" data-act="close">إغلاق</button>');
    }
    else if (a === 'preview') {
      var rr = recipients();
      sheet('<h2>تأكيد الإرسال</h2><p>سترسل هذه الرسالة من البوت إلى <b>' + ar(rr.length) + '</b> ' + (rr.length === 1 ? 'طالب' : 'طالبًا') + ' (' + esc(SEGS[S.seg][0]) + (S.mtrack ? '، ' + esc(ar(S.mtrack)) : '') + (S.mgender ? '، ' + (S.mgender === 'أنثى' ? 'الطالبات' : 'الطلاب') : '') + ').</p>' +
        '<div class="tgmsg"><p>' + esc(S.text.trim()).replace(/\n/g, '<br>') + '</p><span class="tgbtn">افتح المنصة</span></div>' +
        '<p class="muted small">لا يمكن سحب الرسالة بعد إرسالها.</p><div class="nav2"><button class="btn ghost" type="button" data-act="close">رجوع</button><button class="btn" type="button" data-act="send" data-n="' + rr.length + '">أرسل الآن</button></div>');
    }
    else if (a === 'pv-start') startPreview(+b.dataset.n);
    else if (a === 'tq-edit-q') { var dt = draftTest(); eqOpen(+b.dataset.i, getDraft(dt.n)[+b.dataset.i]); }
    else if (a === 'eq-lv') { eqCollect(); S.eq.q.level = +b.dataset.v; eqSheet(); }
    else if (a === 'eq-addo') { eqCollect(); S.eq.q.opts.push(''); eqSheet(); }
    else if (a === 'eq-delo') { eqCollect(); var dk = +b.dataset.k; S.eq.q.opts.splice(dk, 1); if (S.eq.q.a === dk) S.eq.q.a = 0; else if (S.eq.q.a > dk) S.eq.q.a--; eqSheet(); }
    else if (a === 'eq-addp') { eqCollect(); S.eq.parts.push(''); eqSheet(); }
    else if (a === 'eq-delp') { eqCollect(); S.eq.parts.splice(+b.dataset.k, 1); eqSheet(); }
    else if (a === 'eq-save') eqSave();
    else if (a === 'tq-del') {
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'تأكيد الحذف'; return; }
      var t3 = draftTest(), d3 = getDraft(t3.n);
      if (d3.length <= 5) return toast('لا يقل الاختبار عن 5 أسئلة.');
      d3.splice(+b.dataset.i, 1); setDraft(t3.n, d3); renderTest(); toast('حُذف السؤال');
    }
    else if (a === 'tq-add') addSheet();
    else if (a === 'tq-add-kind') {
      var t4 = draftTest(), d4 = getDraft(t4.n);
      if (d4.length >= 60) return toast('لا يزيد الاختبار عن 60 سؤالًا.');
      var nq = TestGen.add(t4.def, items(), d4, b.dataset.k, Date.now());
      if (!nq) return toast('لا يتوفر سؤال من هذا النوع الآن.');
      d4.push(nq); setDraft(t4.n, d4); closeSheet(); renderTest();
      var l4 = document.querySelectorAll('.tqs .tq'); if (l4.length) { l4[l4.length - 1].scrollIntoView({ block: 'center' }); l4[l4.length - 1].classList.add('flash'); }
      toast('أُضيف السؤال');
    }
    else if (a === 'tq-add-custom') { var t5 = draftTest(), d5 = getDraft(t5.n); eqOpen(d5.length, TestGen.blank(d5), true); }
    else if (a === 'tq-edit') { var en = +b.dataset.n; setDraft(en, JSON.parse(JSON.stringify(testOf(en).questions))); S.editing = en; renderTest(); window.scrollTo(0, 0); }
    else if (a === 'tq-edit-cancel') { S.editing = null; renderTest(); window.scrollTo(0, 0); }
    else if (a === 'pv-pick') { S.pv.ans[S.pv.qs[S.pv.i].id] = +b.dataset.o; renderPreview(); }
    else if (a === 'pv-add' || a === 'pv-del' || a === 'pv-reset') {
      var pq = S.pv.qs[S.pv.i], sq = (S.pv.ans[pq.id] || []).slice();
      if (a === 'pv-add') sq.push(+b.dataset.p); else if (a === 'pv-del') sq.splice(+b.dataset.k, 1); else sq = [];
      S.pv.ans[pq.id] = sq; renderPreview();
    }
    else if (a === 'pv-step') { S.pv.i = Math.max(0, Math.min(S.pv.qs.length - 1, S.pv.i + (+b.dataset.d))); renderPreview(); window.scrollTo(0, 0); }
    else if (a === 'pv-go') { S.pv.i = +b.dataset.i; renderPreview(); window.scrollTo(0, 0); }
    else if (a === 'pv-finish') finishPreview();
    else if (a === 'pv-exit') { S.pv = null; clearInterval(S.pvT); renderTest(); window.scrollTo(0, 0); }
    else if (a === 'tq-gen' || a === 'tq-regen') {
      var tn = +b.dataset.n;
      if (a === 'tq-regen' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'تأكيد: استبدل كل الأسئلة'; return; }
      setDraft(tn, TestGen.generate(testOf(tn).def, items(), Date.now())); renderTest();
    }
    else if (a === 'tq-replace') {
      var t0 = S.tests.filter(function (t) { return (!t.questions || S.editing === t.n) && getDraft(t.n); })[0], dq = getDraft(t0.n), qi = +b.dataset.i;
      setDraft(t0.n, TestGen.replace(t0.def, items(), dq, qi, Date.now())); renderTest();
      var li = document.querySelectorAll('.tqs .tq')[qi]; if (li) { li.scrollIntoView({ block: 'center' }); li.classList.add('flash'); }
    }
    else if (a === 'tq-approve-ask') {
      var tt = testOf(+b.dataset.n);
      sheet('<h2>اعتماد ' + esc(tt.def.title) + '</h2><p>يُفتح للطلاب ' + dateTxt(tt.def.date) + (tt.def.open ? ' ' + openTxt(tt.def.open) : '') + (tt.def.close ? '، ويُغلق الساعة 6 من فجر ' + dateTxt(addDays(tt.def.close, 1)) : '') + '، ويرونه في الصفحة الرئيسية للمنصة.</p><p class="muted small">ويمكنك سحب الاعتماد وتعديل الأسئلة ما لم يبدأه أحد.</p>' +
        '<div class="nav2"><button class="btn ghost" type="button" data-act="close">رجوع</button><button class="btn" type="button" data-act="tq-approve" data-n="' + tt.n + '">اعتمد</button></div>');
    }
    else if (a === 'tq-approve' || a === 'tq-withdraw') {
      var n2 = +b.dataset.n;
      if (a === 'tq-withdraw' && !b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'تأكيد: اسحب الاعتماد'; return; }
      b.disabled = true;
      var body = { n: n2 }; if (a === 'tq-approve') body.questions = b.dataset.asis ? testOf(n2).questions : getDraft(n2);
      Api.call('admin.' + (a === 'tq-approve' ? 'test.approve' : 'test.withdraw'), body).then(function (res) {
        if (a === 'tq-withdraw') { var was = testOf(n2).questions; if (was && !getDraft(n2)) setDraft(n2, was); }
        S.tests = res.tests; S.editing = null; closeSheet(); renderTest(); window.scrollTo(0, 0);
        toast(a === 'tq-approve' ? 'اعتُمد الاختبار' : 'سُحب الاعتماد، والأسئلة في مسودتك');
      }).catch(function (err) { b.disabled = false; toast(err.message); });
    }
    else if (a === 'send') {
      b.disabled = true; b.textContent = 'جارٍ الإرسال…';
      Api.call('admin.send', { segment: S.seg, track: S.mtrack, gender: S.mgender, text: S.text.trim(), expect: +b.dataset.n }).then(function (res) {
        sheet('<div class="ask win"><div class="fc-ring" aria-hidden="true">✓</div><h2>أُرسلت الرسالة</h2><p>وصلت إلى ' + ar(res.sent) + (res.failed ? '، وتعذّر ' + ar(res.failed) : '') + (res.blocked ? '، وحظر البوتَ ' + ar(res.blocked) : '') + '.</p></div><button class="btn wide" type="button" data-act="close">حسنًا</button>');
        S.text = ''; return load(true);
      }).catch(function (err) { b.disabled = false; b.textContent = 'أرسل الآن'; toast(err.message); });
    }
  });

  function gate(msg) { view.innerHTML = '<div class="gate"><h1>لوحة الإدارة</h1><p>' + msg + '</p></div>'; }
  function load(quiet) {
    if (!quiet) view.innerHTML = '<p class="muted" style="text-align:center;padding-top:20vh">جارٍ التحميل…</p>';
    var pre = !window.HM_DATA ? fetch('content.json', { cache: 'no-cache' }).then(function (r) { return r.json(); }).then(function (d) { window.HM_DATA = d; }) : Promise.resolve();
    return pre.then(function () { return Api.call('admin'); }).then(function (res) { A = res; $('#atabs').hidden = false; render(); })
      .catch(function (err) { gate(esc(err && err.code === 'auth' ? err.message : 'تعذّر التحميل. تحقق من اتصالك ثم أعد فتح الصفحة.')); });
  }
  Api.Auth.init();
  try { if (window.Telegram && Telegram.WebApp && Telegram.WebApp.initData) { Telegram.WebApp.ready(); Telegram.WebApp.expand(); } } catch (e) {}
  if (!Api.Auth.has()) gate('افتح هذه الصفحة من البوت بالأمر /admin');
  else load();
})();
